import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  HIT_DIE_OPTIONS,
  type HitDice,
  type LegacyHitDice,
  hitDiceRemaining,
  readHitDice,
} from './hit-dice';

/** Any number storage or the network may hand over. */
const anyNumber = () =>
  fc.oneof(fc.integer({ min: -50, max: 50 }), fc.double(), fc.constantFrom(NaN, Infinity, -0));

const die = () => fc.oneof(fc.constantFrom(...HIT_DIE_OPTIONS), fc.constantFrom('d4', 'd20', ''));

/** Hit dice in either stored shape, broken or missing, typed loosely as they come from storage. */
const rawHitDice = () =>
  fc.oneof(
    fc.constantFrom(null, undefined),
    fc.record({
      die: fc.option(die(), { nil: undefined }),
      spent: fc.option(anyNumber(), { nil: undefined }),
    }),
    fc.record({
      total: fc.oneof(
        fc.tuple(fc.nat(20), die()).map(([n, d]) => `${n}${d}`),
        fc.string({ maxLength: 6 }),
      ),
      current: anyNumber(),
    }),
  ) as fc.Arbitrary<HitDice | LegacyHitDice | null | undefined>;

describe('readHitDice (propriedades)', () => {
  it('ler de novo o que já foi lido não muda nada', async () => {
    await fc.assert(
      fc.property(rawHitDice(), level(), (raw, l) => {
        const once = readHitDice(raw, l);
        expect(readHitDice(once, l)).toEqual(once);
      }),
    );
  });

  it('os dados que sobram ficam entre 0 e o nível', async () => {
    await fc.assert(
      fc.property(rawHitDice(), level(), (raw, l) => {
        const left = hitDiceRemaining(raw, l);
        expect(left).toBeGreaterThanOrEqual(0);
        expect(left).toBeLessThanOrEqual(l);
      }),
    );
  });
});
