// ban.ts — temporary ban after 5 honeypot hits, with a human door back.
// Design signature: report, don't act forever. A ban is time-boxed
// (default 1 hour), every ban is audit-logged by the gateway, and a named
// human operator can lift it at any time with unban(). Real clients never
// touch the maze, so a ban should be rare and always reviewable.
export const BAN_THRESHOLD = 5;
export const BAN_DURATION_MS = 60 * 60 * 1000;
interface Record { hits: number; bannedUntil: number | null; }
export class BanList {
  private records = new Map<string, Record>();
  readonly threshold: number; readonly durationMs: number;
  constructor(threshold: number = BAN_THRESHOLD, durationMs: number = BAN_DURATION_MS) {
    this.threshold = threshold; this.durationMs = durationMs;
  }
  recordHit(fingerprint: string, now: number = Date.now()): { banned: boolean; hits: number; bannedUntil: number | null } {
    const rec = this.records.get(fingerprint) ?? { hits: 0, bannedUntil: null };
    rec.hits++;
    if (rec.hits >= this.threshold && (rec.bannedUntil === null || rec.bannedUntil <= now)) {
      rec.bannedUntil = now + this.durationMs;
    }
    this.records.set(fingerprint, rec);
    return { banned: this.isBanned(fingerprint, now), hits: rec.hits, bannedUntil: rec.bannedUntil };
  }
  isBanned(fingerprint: string, now: number = Date.now()): boolean {
    const rec = this.records.get(fingerprint);
    return !!rec && rec.bannedUntil !== null && rec.bannedUntil > now;
  }
  /** Named human lifts a ban. Operator name is required and returned for audit. */
  unban(fingerprint: string, operator: string): { lifted: boolean; operator: string } {
    if (!operator) throw new Error("unban requires a named human operator");
    const existed = this.records.delete(fingerprint);
    return { lifted: existed, operator };
  }
  get size(): number { return this.records.size; }
}
const defaultBanList = new BanList();
export function getDefaultBanList(): BanList { return defaultBanList; }
export async function recordHit(fingerprint: string) { return defaultBanList.recordHit(fingerprint); }
