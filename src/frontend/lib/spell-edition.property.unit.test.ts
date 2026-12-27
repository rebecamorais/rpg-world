import { foreignSpellKey, spellKeyOf } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { inferEdition } from './spell-edition';

/** A list of keys and the same keys in another order. */
const reordered = <T>(items: fc.Arbitrary<T[]>) =>
  items.chain((list) =>
    fc.tuple(
      fc.constant(list),
      fc.shuffledSubarray(list, { minLength: list.length, maxLength: list.length }),
    ),
  );

const anyKey = () => fc.oneof(spellKeyOf(), foreignSpellKey());

describe('inferEdition (propriedades)', () => {
  it('a ordem das magias não muda a edição', async () => {
    await fc.assert(
      fc.property(reordered(fc.array(anyKey(), { maxLength: 30 })), ([keys, shuffled]) => {
        expect(inferEdition(shuffled)).toBe(inferEdition(keys));
      }),
    );
  });

  it('sem magia de nenhuma edição, fica em 2024', async () => {
    await fc.assert(
      fc.property(fc.array(foreignSpellKey(), { maxLength: 10 }), (keys) => {
        expect(inferEdition(keys)).toBe('2024');
      }),
    );
  });

  it('com empate entre as edições, fica em 2024', async () => {
    const tie = fc
      .integer({ min: 1, max: 10 })
      .chain((n) =>
        fc.tuple(
          fc.array(spellKeyOf('2014'), { minLength: n, maxLength: n }),
          fc.array(spellKeyOf('2024'), { minLength: n, maxLength: n }),
          fc.array(foreignSpellKey(), { maxLength: 5 }),
        ),
      )
      .chain((parts) => {
        const all = parts.flat();
        return fc.shuffledSubarray(all, { minLength: all.length, maxLength: all.length });
      });
    await fc.assert(
      fc.property(tie, (keys) => {
        expect(inferEdition(keys)).toBe('2024');
      }),
    );
  });
});
