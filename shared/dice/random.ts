/** Where the dice get their randomness: one uniform 32-bit unsigned integer at a time. */
export interface RandomSource {
  uint32(): number;
}

const TWO_32 = 2 ** 32;

/**
 * The default source: `crypto.getRandomValues`, global in Node 20+ and in the browser. Tests
 * inject their own source instead.
 */
export const cryptoRandom: RandomSource = {
  uint32: () => crypto.getRandomValues(new Uint32Array(1))[0],
};

/**
 * One die of `faces` faces, from 1 to `faces`, with no modulo bias: a value at or above the
 * largest multiple of `faces` that fits in 32 bits is thrown away and the source is asked again.
 */
export function rollDie(faces: number, source: RandomSource = cryptoRandom): number {
  const limit = Math.floor(TWO_32 / faces) * faces;
  for (;;) {
    const value = source.uint32();
    if (!Number.isInteger(value) || value < 0 || value >= TWO_32) {
      throw new RangeError(`random source gave ${value}, not a 32-bit unsigned integer`);
    }
    if (value < limit) return (value % faces) + 1;
  }
}
