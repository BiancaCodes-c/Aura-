// rate-limit.ts — sliding window per API key. Default 100 req/min.
// REAL in-process. Production multi-replica needs a shared store (Redis)
// behind this interface; a single small deploy is correct as-is.
export interface RateLimitDecision { allowed: boolean; retryAfterSeconds?: number; remaining: number; }
export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();
  readonly limit: number; readonly windowMs: number;
  constructor(limit: number = 100, windowMs: number = 60_000) { this.limit = limit; this.windowMs = windowMs; }
  check(key: string, now: number = Date.now()): RateLimitDecision {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { allowed: false, remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + this.windowMs - now) / 1000)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, remaining: this.limit - recent.length };
  }
  reset(key?: string): void { if (key) this.hits.delete(key); else this.hits.clear(); }
}
const defaultLimiter = new SlidingWindowRateLimiter(
  Number(process.env.AURA_RATE_LIMIT_PER_MIN ?? 100));
export function getDefaultRateLimiter(): SlidingWindowRateLimiter { return defaultLimiter; }
export function rateLimit(apiKey: string): RateLimitDecision { return defaultLimiter.check(apiKey); }
