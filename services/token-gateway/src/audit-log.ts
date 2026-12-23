// audit-log.ts — hash-chained, append-only audit of checks.
// Pattern follows Speculum's immutable log: each entry carries the SHA-256
// of the entry before it, so an edited or deleted entry breaks the chain
// and shows itself. NO user data: no sub, no token, no identity. Client
// name, outcome, and timestamp only. Optional JSONL file persistence
// (AURA_AUDIT_LOG_PATH, outside repo); chain verified on load.
import { createHash, randomUUID } from "node:crypto";
import { appendFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export type AuditOutcome = "valid" | "expired" | "revoked" | "forged" | "rate_limited" | "deletion_receipt" | "revocation" | "key_rotation" | "honeypot" | "ban" | "unban";
export interface AuditEvent { at: string; clientName: string; outcome: AuditOutcome; detail?: string; }
export interface AuditEntry extends AuditEvent {
  index: number; entryId: string; prevHash: string; entryHash: string;
}
export const GENESIS_HASH = "0".repeat(64);

function hashEntry(e: Omit<AuditEntry, "entryHash">): string {
  return createHash("sha256").update(JSON.stringify([
    e.index, e.entryId, e.at, e.clientName, e.outcome, e.detail ?? "", e.prevHash,
  ])).digest("hex");
}

export class HashChainedAuditLog {
  private entries: AuditEntry[] = [];
  private filePath?: string;
  constructor(filePath?: string) { this.filePath = filePath;
    if (filePath && existsSync(filePath)) {
      for (const line of readFileSync(filePath, "utf8").split("\n")) {
        if (line.trim()) this.entries.push(JSON.parse(line) as AuditEntry);
      }
      if (!this.verify()) throw new Error("audit log chain is broken: evidence may have been tampered with");
    }
  }
  append(event: AuditEvent): AuditEntry {
    const base: Omit<AuditEntry, "entryHash"> = {
      ...event, index: this.entries.length, entryId: randomUUID(),
      prevHash: this.entries.length ? this.entries[this.entries.length - 1].entryHash : GENESIS_HASH,
    };
    const entry: AuditEntry = { ...base, entryHash: hashEntry(base) };
    this.entries.push(entry);
    if (this.filePath) {
      mkdirSync(dirname(this.filePath), { recursive: true });
      appendFileSync(this.filePath, JSON.stringify(entry) + "\n", { mode: 0o600 });
    }
    return entry;
  }
  verify(): boolean {
    let prev = GENESIS_HASH;
    for (const e of this.entries) {
      if (e.prevHash !== prev) return false;
      const { entryHash, ...rest } = e;
      if (hashEntry(rest) !== entryHash) return false;
      prev = entryHash;
    }
    return true;
  }
  get length(): number { return this.entries.length; }
  all(): readonly AuditEntry[] { return this.entries; }
  /** Test hook: direct access so tamper tests can corrupt an entry. */
  _entriesForTest(): AuditEntry[] { return this.entries; }
}

let defaultLog: HashChainedAuditLog | null = null;
export function getDefaultAuditLog(): HashChainedAuditLog {
  if (!defaultLog) defaultLog = new HashChainedAuditLog(process.env.AURA_AUDIT_LOG_PATH || undefined);
  return defaultLog;
}
export function logCheck(event: AuditEvent): AuditEntry {
  return getDefaultAuditLog().append(event);
}
