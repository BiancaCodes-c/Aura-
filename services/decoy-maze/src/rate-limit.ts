// rate-limit.ts — slow the maze-walkers down. Token bucket per source,
// stricter inside the maze: burst 3, refill 1 per 10 seconds.
export interface RateLimitDecision { allowed: boolean; retryAfterSeconds?: number; }
export class TokenBucket {
  private buckets = new Map<string, { tokens: number; updatedAt: number }>();
  readonly capacity: number; readonly refillMs: number;
  constructor(capacity: number = 3, refillMs: number = 10_000) { this.capacity = capacity; this.refillMs = refillMs; }
  check(key: string, now: number = Date.now()): RateLimitDecision {
    const bucket = this.buckets.get(key) ?? { tokens: this.capacity, updatedAt: now };
    const refill = Math.floor((now - bucket.updatedAt) / this.refillMs);
    if (refill > 0) { bucket.tokens = Math.min(this.capacity, bucket.tokens + refill); bucket.updatedAt = now; }
    if (bucket.tokens <= 0) {
      this.buckets.set(key, bucket);
      return { allowed: false, retryAfterSeconds: Math.ceil(this.refillMs / 1000) };
    }
    bucket.tokens--;
    this.buckets.set(key, bucket);
    return { allowed: true };
  }
}
const defaultBucket = new TokenBucket();
export function rateLimit(key: string): RateLimitDecision { return defaultBucket.check(key); }
