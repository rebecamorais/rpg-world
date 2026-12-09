import { describe, expect, it } from 'vitest';

import { magicSystemOf } from './magic-system';

const SLOTS = { '1': { max: 2, used: 1 } };

describe('magicSystemOf', () => {
  it.each([
    ['o sistema escolhido vale, mesmo vazio', { spellcastingSystem: 'slots' as const }, 'slots'],
    [
      'o escolhido vale sobre o que está salvo',
      { spellcastingSystem: 'slots' as const, spellPoints: { current: 3, max: 6 } },
      'slots',
    ],
    ['sem escolha, pontos salvos', { spellPoints: { current: 0, max: 6 } }, 'points'],
    [
      'pontos atuais sem máximo ainda são algo salvo',
      { spellPoints: { current: 2, max: 0 } },
      'points',
    ],
    ['sem escolha, espaços salvos', { spellSlots: SLOTS }, 'slots'],
    [
      'pontos e espaços sem escolha: pontos, como antes',
      { spellPoints: { current: 3, max: 6 }, spellSlots: SLOTS },
      'points',
    ],
    ['níveis zerados não contam', { spellSlots: { '1': { max: 0, used: 0 } } }, null],
    ['nada salvo', {}, null],
  ])('%s', (_, sheet, expected) => {
    expect(magicSystemOf(sheet)).toBe(expected);
  });
});
