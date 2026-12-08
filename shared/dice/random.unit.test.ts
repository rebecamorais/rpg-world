import { queueSource, seededSource } from '@tests/helpers/dice-random';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { cryptoRandom, rollDie } from './random';

const TWO_32 = 2 ** 32;

describe('rollDie: rejeição sem viés de módulo', () => {
  it('um valor no limite de rejeição é descartado e o próximo vale', () => {
    // floor(2^32 / 6) * 6 = 4294967292: from here on, a 6 would be more likely than a 1
    const source = queueSource([4294967292, 4294967295, 7]);
    expect(rollDie(6, source)).toBe(2);
    expect(source.remaining()).toBe(0);
  });

  it('o último valor abaixo do limite ainda vale', () => {
    expect(rollDie(6, queueSource([4294967291]))).toBe(6);
    expect(rollDie(6, queueSource([0]))).toBe(1);
  });

  it('d2 não rejeita nada; d100 rejeita a partir de 4294967200', () => {
    expect(rollDie(2, queueSource([TWO_32 - 1]))).toBe(2);
    expect(rollDie(2, queueSource([0]))).toBe(1);
    expect(rollDie(100, queueSource([4294967199]))).toBe(100);
    const source = queueSource([4294967200, 41]);
    expect(rollDie(100, source)).toBe(42);
    expect(source.remaining()).toBe(0);
  });

  it('recusa uma fonte que não devolve um inteiro de 32 bits', () => {
    for (const bad of [-1, TWO_32, 1.5, Number.NaN]) {
      expect(() => rollDie(6, queueSource([bad]))).toThrow(
        new RangeError(`random source gave ${bad}, not a 32-bit unsigned integer`),
      );
    }
  });
});

describe('cryptoRandom', () => {
  afterEach(() => vi.restoreAllMocks());

  it('usa crypto.getRandomValues', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    const value = cryptoRandom.uint32();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBeInstanceOf(Uint32Array);
    expect(Number.isInteger(value) && value >= 0 && value < TWO_32).toBe(true);
  });

  it('o padrão de rollDie é o cryptoRandom', () => {
    const spy = vi.spyOn(globalThis.crypto, 'getRandomValues');
    const face = rollDie(20);
    expect(spy).toHaveBeenCalled();
    expect(face).toBeGreaterThanOrEqual(1);
    expect(face).toBeLessThanOrEqual(20);
  });
});

/*
 * Distribution: a seeded generator, so the test is deterministic and cannot fail by chance in CI.
 * Pearson's chi-square against the uniform distribution; the bound is the 99.9th percentile for
 * the degrees of freedom (d6: 20.52, d20: 43.82, d100: 148.23), which a biased die far exceeds.
 */
describe('rollDie: distribuição', () => {
  const ROLLS = 60_000;
  const chiSquare = (faces: number, roll: () => number) => {
    const counts = new Array<number>(faces).fill(0);
    for (let i = 0; i < ROLLS; i++) counts[roll() - 1] += 1;
    const expected = ROLLS / faces;
    return counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
  };

  it.each([
    [6, 20.52],
    [20, 43.82],
    [100, 148.23],
  ])('d%i fica uniforme', (faces, bound) => {
    const source = seededSource(20261208);
    expect(chiSquare(faces, () => rollDie(faces, source))).toBeLessThan(bound);
  });

  it('um d6 viciado reprova no mesmo limiar', () => {
    // A seven-sided die read as a d6 (the 7 counts as a 1): the 1 comes up twice as often
    const source = seededSource(20261208);
    expect(chiSquare(6, () => ((source.uint32() % 7) % 6) + 1)).toBeGreaterThan(20.52);
  });
});
