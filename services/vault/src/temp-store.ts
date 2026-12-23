// temp-store.ts — ONLY place ID material may pause, already dying:
// 60-second TTL ceiling, dropped at mint.
// REAL: AES-256-GCM in memory, per-process ephemeral key, TTL on read+sweep.
// SIMULATED vs production: in-process memory, not Redis. Restart destroys
// everything (fails safe). Production: Redis TTL + envelope encryption,
// same interface.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
export const MAX_TTL_SECONDS = 60;
interface Entry { iv: Buffer; tag: Buffer; ciphertext: Buffer; expiresAt: number; }
export class TempStore {
  private entries = new Map<string, Entry>();
  private key = randomBytes(32);
  readonly ttlSeconds: number;
  constructor(ttlSeconds: number = MAX_TTL_SECONDS) {
    if (ttlSeconds > MAX_TTL_SECONDS) throw new Error(`temp-store TTL may not exceed ${MAX_TTL_SECONDS}s (retention policy)`);
    this.ttlSeconds = ttlSeconds;
  }
  put(key: string, plaintext: string, now: number = Date.now()): void {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    this.entries.set(key, { iv, tag: cipher.getAuthTag(), ciphertext, expiresAt: now + this.ttlSeconds * 1000 });
  }
  get(key: string, now: number = Date.now()): string | null {
    const e = this.entries.get(key);
    if (!e) return null;
    if (e.expiresAt <= now) { this.entries.delete(key); return null; }
    const decipher = createDecipheriv("aes-256-gcm", this.key, e.iv);
    decipher.setAuthTag(e.tag);
    return Buffer.concat([decipher.update(e.ciphertext), decipher.final()]).toString("utf8");
  }
  drop(key: string): boolean { return this.entries.delete(key); }
  has(key: string, now: number = Date.now()): boolean {
    const e = this.entries.get(key);
    if (!e) return false;
    if (e.expiresAt <= now) { this.entries.delete(key); return false; }
    return true;
  }
  get size(): number { return this.entries.size; }
  sweep(now: number = Date.now()): number {
    let removed = 0;
    for (const [key, e] of this.entries) if (e.expiresAt <= now) { this.entries.delete(key); removed++; }
    return removed;
  }
}
const defaultStore = new TempStore(
  Math.min(Number(process.env.RAW_ID_RETENTION_SECONDS ?? MAX_TTL_SECONDS), MAX_TTL_SECONDS));
export function getDefaultTempStore(): TempStore { return defaultStore; }
export async function putTemp(key: string, payload: string): Promise<void> { defaultStore.put(key, payload); }
export async function dropTemp(key: string): Promise<void> { defaultStore.drop(key); }
