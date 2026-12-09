/** Whether a request may go on, and when the caller may try again if not. */
export type RateLimitResult = { ok: true } | { ok: false; retryAfterMs: number };

interface LimiterOptions {
  /** How many requests one key may make in a window. */
  limit: number;
  windowMs: number;
  /** Tests inject a clock; the default is `Date.now`. */
  now?: () => number;
}

/**
 * A best-effort, in-memory limit per server instance (rolls design, section 7): it holds the
 * times of each key's accepted requests within the last window. It does not stop abuse spread
 * across instances; a limit with storage would be its own piece of work. A refused request does
 * not count. Keys with no request left in the window are dropped once per window, so the map does
 * not grow with everyone who ever rolled.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;
  private lastSweep = -Infinity;

  constructor({ limit, windowMs, now = Date.now }: LimiterOptions) {
    if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`limit ${limit}`);
    if (!(windowMs > 0)) throw new RangeError(`windowMs ${windowMs}`);
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
  }

  /** Keys currently held (for tests). */
  get size() {
    return this.hits.size;
  }

  take(key: string): RateLimitResult {
    const now = this.now();
    const since = now - this.windowMs;
    if (now - this.lastSweep >= this.windowMs) {
      this.lastSweep = now;
      for (const [other, times] of this.hits) {
        if (times[times.length - 1] <= since) this.hits.delete(other);
      }
    }

    const times = (this.hits.get(key) ?? []).filter((time) => time > since);
    if (times.length >= this.limit) {
      return { ok: false, retryAfterMs: times[0] + this.windowMs - now };
    }
    times.push(now);
    this.hits.set(key, times);
    return { ok: true };
  }
}
