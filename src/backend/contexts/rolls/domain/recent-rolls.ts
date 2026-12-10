import type { PrivateRoll } from './roll-views';

interface Options {
  /** How long an answer can be asked for again. */
  ttlMs: number;
  /** The most answers held at once; the oldest go first. */
  max: number;
  /** Tests inject a clock; the default is `Date.now`. */
  now?: () => number;
}

/**
 * The last answers of this server instance, by who asked and the id they gave the request, so a
 * dropped connection doesn't lose a roll the party already saw and a repeated request doesn't roll
 * twice. In memory and for minutes, like the rate limit: rolls are still stored nowhere, and
 * another instance doesn't know these. So a miss never proves that nothing was rolled.
 */
export class RecentRolls {
  private readonly held = new Map<string, { at: number; answer: Promise<PrivateRoll> }>();
  private readonly now: () => number;

  constructor(private readonly options: Options) {
    this.now = options.now ?? Date.now;
  }

  get size() {
    return this.held.size;
  }

  /** The answer to this request, its error if it is still on its way and fails, or null. */
  find(actorId: string, requestId: string): Promise<PrivateRoll> | null {
    const entry = this.held.get(keyOf(actorId, requestId));
    if (!entry || this.now() - entry.at > this.options.ttlMs) return null;
    return entry.answer;
  }

  /** Rolls once per request: a repeat gets the first answer. A failed one isn't kept. */
  once(actorId: string, requestId: string, roll: () => Promise<PrivateRoll>): Promise<PrivateRoll> {
    const before = this.find(actorId, requestId);
    if (before) return before;
    const key = keyOf(actorId, requestId);
    const answer = roll();
    this.held.delete(key);
    this.held.set(key, { at: this.now(), answer });
    answer.catch(() => {
      if (this.held.get(key)?.answer === answer) this.held.delete(key);
    });
    this.sweep();
    return answer;
  }

  /** Insertion order is age order, so the old ones are all at the front. */
  private sweep() {
    for (const [key, { at }] of this.held) {
      if (this.held.size <= this.options.max && this.now() - at <= this.options.ttlMs) return;
      this.held.delete(key);
    }
  }
}

const keyOf = (actorId: string, requestId: string) => `${actorId}:${requestId}`;
