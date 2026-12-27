import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { getModifier, getProficiencyBonus } from './calculations';

const score = () => fc.integer({ min: -100, max: 100 });

describe('getModifier (propriedades)', () => {
  it('nunca diminui quando o atributo sobe', async () => {
    await fc.assert(
      fc.property(score(), score(), (a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        expect(getModifier(low)).toBeLessThanOrEqual(getModifier(high));
      }),
    );
  });

  it('dois pontos de atributo valem um de modificador', async () => {
    await fc.assert(
      fc.property(score(), (s) => {
        expect(getModifier(s + 2)).toBe(getModifier(s) + 1);
      }),
    );
  });
});

// Only for levels 1 to 20: outside them the formula keeps going (level 0 gives +1, 25 gives +8).
describe('getProficiencyBonus (propriedades, níveis 1 a 20)', () => {
  it('fica entre +2 e +6', async () => {
    await fc.assert(
      fc.property(level(), (l) => {
        const bonus = getProficiencyBonus(l);
        expect(bonus).toBeGreaterThanOrEqual(2);
        expect(bonus).toBeLessThanOrEqual(6);
      }),
    );
  });

  it('nunca diminui quando o nível sobe', async () => {
    await fc.assert(
      fc.property(level(), level(), (a, b) => {
        const [low, high] = a <= b ? [a, b] : [b, a];
        expect(getProficiencyBonus(low)).toBeLessThanOrEqual(getProficiencyBonus(high));
      }),
    );
  });
});
