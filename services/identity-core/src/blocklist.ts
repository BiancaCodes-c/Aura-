// blocklist.ts — revoked token subjects (subs). That's all it holds.
// We don't need to know WHO a sub is to block them; no identity exists here.
// REAL locally: in-memory map + optional JSON file (AURA_BLOCKLIST_PATH,
// outside repo). Production swap is Redis behind this same interface.
// Entries expire with the token they revoke, so the list cannot grow forever.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
export interface BlocklistEntry {
  sub: string; revokedAt: number; expiresAt: number;
  operator: string; reason: string;
}
export class Blocklist {
  private entries = new Map<string, BlocklistEntry>();
  add(entry: BlocklistEntry): void { this.entries.set(entry.sub, entry); }
  isBlocked(sub: string, now: number = Date.now()): boolean {
    const e = this.entries.get(sub);
    if (!e) return false;
    if (e.expiresAt <= now) { this.entries.delete(sub); return false; }
    return true;
  }
  get size(): number { return this.entries.size; }
  sweep(now: number = Date.now()): number {
    let dropped = 0;
    for (const [sub, e] of this.entries) if (e.expiresAt <= now) { this.entries.delete(sub); dropped++; }
    return dropped;
  }
  saveToFile(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify([...this.entries.values()]), { mode: 0o600 });
  }
  static loadFromFile(path: string): Blocklist {
    const list = new Blocklist();
    for (const e of JSON.parse(readFileSync(path, "utf8")) as BlocklistEntry[]) list.entries.set(e.sub, e);
    return list;
  }
}
let defaultList: Blocklist | null = null;
export function getDefaultBlocklist(): Blocklist {
  if (defaultList) return defaultList;
  const path = process.env.AURA_BLOCKLIST_PATH;
  if (path) { try { defaultList = Blocklist.loadFromFile(path); return defaultList; } catch { defaultList = new Blocklist(); return defaultList; } }
  defaultList = new Blocklist(); return defaultList;
}
export async function addToBlocklist(sub: string,
  opts: { operator?: string; reason?: string; expiresAt?: number } = {}): Promise<void> {
  getDefaultBlocklist().add({ sub, revokedAt: Date.now(),
    expiresAt: opts.expiresAt ?? Date.now() + 30 * 24 * 60 * 60 * 1000,
    operator: opts.operator ?? "unspecified", reason: opts.reason ?? "revoked" });
  const path = process.env.AURA_BLOCKLIST_PATH;
  if (path) getDefaultBlocklist().saveToFile(path);
}
export async function isBlocked(sub: string): Promise<boolean> {
  return getDefaultBlocklist().isBlocked(sub);
}
