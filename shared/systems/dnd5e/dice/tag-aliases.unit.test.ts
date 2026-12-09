import { describe, expect, it } from 'vitest';

import { toCanonical, toLocalized } from './tag-aliases';

describe('toLocalized: a fórmula canônica como a tela mostra', () => {
  it('em pt, cada tag vira o primeiro alias, em maiúsculas', () => {
    expect(toLocalized('1d20 + PROF + DEX + STR + WIS + CHA + LEVEL', 'pt-BR')).toBe(
      '1d20 + PROF + DES + FOR + SAB + CAR + NÍVEL',
    );
  });

  it('em en fica como está', () => {
    expect(toLocalized('1d20 + PROF + DEX', 'en')).toBe('1d20 + PROF + DEX');
  });

  it('volta à canônica pelo toCanonical', () => {
    const canonical = '2d6 + DEX + CON + INT + LEVEL - 1';
    expect(toCanonical(toLocalized(canonical, 'pt'), 'pt')).toBe(canonical);
  });
});
