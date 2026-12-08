import type { RandomSource } from '@shared/dice/random';

/*
 * Random sources for tests of the dice engine: a queue of fixed values and a seeded generator,
 * so every roll in a test is the same on every run.
 */

/** Gives these 32-bit values in order and fails when they run out (a roll took more than expected). */
export function queueSource(values: readonly number[]): RandomSource & { remaining(): number } {
  const pending = [...values];
  return {
    uint32() {
      const next = pending.shift();
      if (next === undefined) throw new Error('queueSource: no more values');
      return next;
    },
    remaining: () => pending.length,
  };
}

/**
 * A queue that makes each die land on the given face, in order: face `r` is the 32-bit value
 * `r - 1`, which no die rejects and which lands on `r` for any die of `r` faces or more.
 */
export const faceSource = (...faces: number[]) => queueSource(faces.map((face) => face - 1));

/** A seeded xorshift32 generator: deterministic, good enough to check the dice's distribution. */
export function seededSource(seed: number): RandomSource {
  let state = seed >>> 0 || 1;
  return {
    uint32() {
      state ^= state << 13;
      state >>>= 0;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
      return state;
    },
  };
}
