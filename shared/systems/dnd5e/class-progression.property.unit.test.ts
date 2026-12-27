import { anyLevel, casterProgression } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { slotMaximums } from './class-progression';

/** Slots of a spell level, 0 where the row stops. */
const at = (row: number[], spellLevel: number) => row[spellLevel] ?? 0;

describe('slotMaximums (propriedades)', () => {
  it('cada linha tem menos ou o mesmo número de espaços a cada nível de magia', async () => {
    await fc.assert(
      fc.property(casterProgression(), anyLevel(), (progression, l) => {
        const row = slotMaximums(progression, l);
        for (let i = 1; i < row.length; i++) expect(row[i]).toBeLessThanOrEqual(row[i - 1]);
      }),
    );
  });

  it('nenhum espaço some quando o nível sobe', async () => {
    await fc.assert(
      fc.property(casterProgression(), anyLevel(), anyLevel(), (progression, a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        const before = slotMaximums(progression, low);
        const after = slotMaximums(progression, high);
        expect(after.length).toBeGreaterThanOrEqual(before.length);
        before.forEach((slots, i) => expect(at(after, i)).toBeGreaterThanOrEqual(slots));
      }),
    );
  });

  it('meio conjurador nunca tem mais espaços que o conjurador completo do mesmo nível', async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom<'half' | 'half-round-up'>('half', 'half-round-up'),
        anyLevel(),
        (half, l) => {
          const full = slotMaximums('full', l);
          const partial = slotMaximums(half, l);
          expect(partial.length).toBeLessThanOrEqual(full.length);
          partial.forEach((slots, i) => expect(slots).toBeLessThanOrEqual(at(full, i)));
        },
      ),
    );
  });

  it('acima do nível 20 é igual ao nível 20', async () => {
    await fc.assert(
      fc.property(casterProgression(), fc.integer({ min: 21, max: 10_000 }), (progression, l) => {
        expect(slotMaximums(progression, l)).toEqual(slotMaximums(progression, 20));
      }),
    );
  });
});
