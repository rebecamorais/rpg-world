import { describe, expect, it } from 'vitest';

import type { SpellMechanics } from '../content/spell-mechanics.schema';
import { resolveSpellMechanics } from './spell-mechanics';

const FIREBALL: SpellMechanics = {
  save: { ability: 'DEX', onSuccess: 'half' },
  effects: [
    {
      kind: 'damage',
      damageType: 'fire',
      formula: '8d6',
      scaling: { by: 'slot', every: 1, add: '1d6' },
    },
  ],
};

const formulas = (mechanics: SpellMechanics, spellLevel: number, slotLevel?: number) =>
  resolveSpellMechanics(mechanics, { spellLevel, slotLevel, characterLevel: 20 }).effects.map(
    ({ formula }) => formula,
  );

/** A levelled spell's one healing line, growing by slot. */
const line = (formula: string, add: string, every: 1 | 2 = 1): SpellMechanics => ({
  effects: [{ kind: 'healing', formula, scaling: { by: 'slot', every, add } }],
});

describe('mecânica da magia no nível em que é conjurada', () => {
  it('sem espaço dito, vale o nível da magia; o espaço maior soma os dados', () => {
    expect(formulas(FIREBALL, 3)).toEqual(['8d6']);
    expect(formulas(FIREBALL, 3, 3)).toEqual(['8d6']);
    expect(formulas(FIREBALL, 3, 5)).toEqual(['10d6']);
    expect(formulas(FIREBALL, 3, 9)).toEqual(['14d6']);
  });

  it('a cada dois níveis, o nível que sobra não conta', () => {
    const weapon = line('1d8', '1d8', 2);
    expect([2, 3, 4, 5, 6, 9].flatMap((slot) => formulas(weapon, 2, slot))).toEqual([
      '1d8',
      '1d8',
      '2d8',
      '2d8',
      '3d8',
      '4d8',
    ]);
  });

  it('junta dados iguais e números, e acrescenta o que a base não tem', () => {
    expect(formulas(line('10d6 + 40', '3d6'), 6, 8)).toEqual(['16d6 + 40']);
    expect(formulas(line('70', '10'), 6, 9)).toEqual(['100']);
    expect(formulas(line('1d8', '1d4 + 2'), 1, 3)).toEqual(['1d8 + 2d4 + 4']);
    expect(formulas(line('2d6 + 1', '1d8 + 1'), 1, 2)).toEqual(['2d6 + 2 + 1d8']);
    expect(formulas(line('5', '1d4'), 1, 2)).toEqual(['5 + 1d4']);
  });

  it('a fórmula sai no texto do motor, mesmo escrita de outro jeito', () => {
    expect(formulas({ effects: [{ kind: 'healing', formula: 'D8+3' }] }, 1, 4)).toEqual([
      '1d8 + 3',
    ]);
  });

  it('cada linha cresce por si', () => {
    const iceStorm: SpellMechanics = {
      save: { ability: 'DEX', onSuccess: 'half' },
      effects: [
        {
          kind: 'damage',
          damageType: 'bludgeoning',
          formula: '2d8',
          scaling: { by: 'slot', every: 1, add: '1d8' },
        },
        { kind: 'damage', damageType: 'cold', formula: '4d6' },
      ],
    };
    expect(formulas(iceStorm, 4, 6)).toEqual(['4d8', '4d6']);
  });

  it('o truque cresce nos níveis 5, 11 e 17 do personagem', () => {
    const bolt: SpellMechanics = {
      attack: 'ranged',
      effects: [
        {
          kind: 'damage',
          damageType: 'fire',
          formula: '1d10',
          scaling: { by: 'character', at: { '5': '2d10', '11': '3d10', '17': '4d10' } },
        },
      ],
    };
    const at = (characterLevel: number) =>
      resolveSpellMechanics(bolt, { spellLevel: 0, characterLevel }).effects[0].formula;
    expect([1, 4, 5, 10, 11, 16, 17, 20].map(at)).toEqual([
      '1d10',
      '1d10',
      '2d10',
      '2d10',
      '3d10',
      '3d10',
      '4d10',
      '4d10',
    ]);
  });

  it('conta os projéteis: um sem eles, por espaço ou pelo personagem', () => {
    const effects: SpellMechanics['effects'] = [
      { kind: 'damage', damageType: 'force', formula: '1d4 + 1' },
    ];
    const count = (
      projectiles: SpellMechanics['projectiles'],
      cast: Parameters<typeof resolveSpellMechanics>[1],
    ) => resolveSpellMechanics({ projectiles, effects }, cast).projectiles;
    expect(count(undefined, { spellLevel: 1, characterLevel: 1 })).toBe(1);
    expect(count({ count: 3 }, { spellLevel: 1, slotLevel: 4, characterLevel: 1 })).toBe(3);
    const darts = { count: 3, scaling: { by: 'slot', every: 1, add: 1 } } as const;
    expect(count(darts, { spellLevel: 1, slotLevel: 4, characterLevel: 1 })).toBe(6);
    const pairs = { count: 3, scaling: { by: 'slot', every: 2, add: 2 } } as const;
    expect(count(pairs, { spellLevel: 1, slotLevel: 4, characterLevel: 1 })).toBe(5);
    const beams = {
      count: 1,
      scaling: { by: 'character', at: { '5': 2, '11': 3, '17': 4 } },
    } as const;
    expect(
      [4, 5, 11, 17].map((characterLevel) => count(beams, { spellLevel: 0, characterLevel })),
    ).toEqual([1, 2, 3, 4]);
  });

  it('leva o resto do bloco como está, e diz o que falta', () => {
    expect(
      resolveSpellMechanics(
        { ...FIREBALL, repeats: true, partial: ['later-effect'] },
        { spellLevel: 3, characterLevel: 5 },
      ),
    ).toEqual({
      save: { ability: 'DEX', onSuccess: 'half' },
      projectiles: 1,
      effects: [{ kind: 'damage', damageType: 'fire', formula: '8d6', addAbility: false }],
      repeats: true,
      partial: ['later-effect'],
    });
    expect(
      resolveSpellMechanics(
        { attack: 'melee', effects: [{ kind: 'healing', formula: '1d8', addAbility: true }] },
        { spellLevel: 1, characterLevel: 1 },
      ),
    ).toEqual({
      attack: 'melee',
      projectiles: 1,
      effects: [{ kind: 'healing', damageType: null, formula: '1d8', addAbility: true }],
      repeats: false,
    });
  });

  it('não muda o bloco recebido', () => {
    const before = structuredClone(FIREBALL);
    formulas(FIREBALL, 3, 9);
    expect(FIREBALL).toEqual(before);
  });

  it.each([
    ['menor que o da magia', 3, 2],
    ['acima do 9º', 3, 10],
    ['num truque', 0, 1],
  ])('recusa um espaço %s', (_, spellLevel, slotLevel) => {
    expect(() =>
      resolveSpellMechanics({ effects: [] }, { spellLevel, slotLevel, characterLevel: 1 }),
    ).toThrow(`a level ${spellLevel} spell can't be cast with a level ${slotLevel} slot`);
  });

  it.each([
    [NaN, undefined, 1],
    [1.5, 2, 1],
    [-1, undefined, 1],
    [-1, 1, 1],
    [1, NaN, 1],
    [1, 2.5, 1],
    [0, undefined, NaN],
    [0, undefined, 4.5],
    [0, undefined, 0],
    [0, undefined, -5],
  ])(
    'recusa o que não é nível: magia %s, espaço %s, personagem %s',
    (spellLevel, slotLevel, characterLevel) => {
      expect(() =>
        resolveSpellMechanics({ effects: [] }, { spellLevel, slotLevel, characterLevel }),
      ).toThrow(RangeError);
    },
  );
});
