// store.ts — 6-digit codes for surfaces with no browser (games, Discord, TV).
// REAL in-process: codes stored only as SHA-256 hashes, bound to boolean
// claims (never identity), 60-second TTL, burn on first redeem attempt
// success. Production multi-replica needs Redis behind this interface.
import { createHash, randomInt } from "node:crypto";
export interface CodeClaims { isHuman: boolean; over13: boolean; over18: boolean; region: "US" | "EU" | "OTHER"; }
interface Entry { claims: CodeClaims; sub: string; expiresAt: number; }
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
export class CodeStore {
  private codes = new Map<string, Entry>();
  readonly ttlSeconds: number;
  constructor(ttlSeconds: number = 60) { this.ttlSeconds = ttlSeconds; }
  generate(sub: string, claims: CodeClaims, now: number = Date.now()): { code: string; expiresInSeconds: number } {
    let code = "";
    do { code = String(randomInt(0, 1_000_000)).padStart(6, "0"); } while (this.codes.has(hash(code)));
    this.codes.set(hash(code), { claims, sub, expiresAt: now + this.ttlSeconds * 1000 });
    return { code, expiresInSeconds: this.ttlSeconds };
  }
  redeem(code: string, now: number = Date.now()): (CodeClaims & { sub: string }) | null {
    const key = hash(code);
    const entry = this.codes.get(key);
    if (!entry) return null;
    this.codes.delete(key); // burns on use, even if expired
    if (entry.expiresAt <= now) return null;
    return { ...entry.claims, sub: entry.sub };
  }
  get size(): number { return this.codes.size; }
}
const defaultStore = new CodeStore();
export function getDefaultCodeStore(): CodeStore { return defaultStore; }
