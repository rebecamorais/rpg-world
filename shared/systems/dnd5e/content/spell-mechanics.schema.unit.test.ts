import { describe, expect, it } from 'vitest';

import { homebrewSpellInputSchema } from '../homebrew/homebrew-spell';
import { spellMechanicsSchema } from './spell-mechanics.schema';
import { spellDataSchema } from './spell.schema';

const FIREBALL = {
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
const FIRE_BOLT = {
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
const CURE = { effects: [{ kind: 'healing', formula: '2d8', addAbility: true }] };

const messages = (mechanics: unknown) =>
  spellMechanicsSchema.safeParse(mechanics).error?.issues.map((issue) => issue.message) ?? [];
const withEffect = (patch: object) => ({
  ...FIREBALL,
  effects: [{ ...FIREBALL.effects[0], ...patch }],
});

describe('schema da mecânica de magia', () => {
  it.each([
    ['dano com salvaguarda', FIREBALL],
    ['truque com ataque', FIRE_BOLT],
    ['cura com o atributo', CURE],
    ['número fixo (Heal)', { effects: [{ kind: 'healing', formula: '70' }] }],
    ['só a salvaguarda', { save: { ability: 'WIS', onSuccess: 'none' }, effects: [] }],
    [
      'projéteis por espaço',
      {
        projectiles: { count: 3, scaling: { by: 'slot', every: 1, add: 1 } },
        effects: [{ kind: 'damage', damageType: 'force', formula: '1d4 + 1' }],
      },
    ],
    ['repetida e incompleta', { ...FIREBALL, repeats: true, partial: ['later-effect'] }],
  ])('aceita %s', (_, mechanics) => {
    expect(messages(mechanics)).toEqual([]);
  });

  it.each(['', '8d7', '1d6 + INT', '8d6 - 1', '-1d6', '(1d6)', '1d6 * 2', '0', '101d6', '1000'])(
    'recusa a fórmula "%s", fora do que o motor soma',
    (formula) => {
      expect(messages(withEffect({ formula }))).toContain('formula');
      expect(messages(withEffect({ scaling: { by: 'slot', every: 1, add: formula } }))).toContain(
        'formula',
      );
    },
  );

  it.each([
    ['tipo de dano inventado', withEffect({ damageType: 'love' })],
    ['dano sem tipo', withEffect({ damageType: undefined })],
    ['cura com tipo de dano', { effects: [{ ...CURE.effects[0], damageType: 'fire' }] }],
    ['atributo inventado', { ...FIREBALL, save: { ability: 'LUK', onSuccess: 'half' } }],
    ['ataque inventado', { ...FIRE_BOLT, attack: 'thrown' }],
    ['a cada três níveis', withEffect({ scaling: { by: 'slot', every: 3, add: '1d6' } })],
    [
      'truque sem um dos níveis',
      withEffect({ scaling: { by: 'character', at: { '5': '2d6', '11': '3d6' } } }),
    ],
    [
      'truque com um nível fora de 5, 11 e 17',
      withEffect({
        scaling: { by: 'character', at: { '5': '2d6', '11': '3d6', '17': '4d6', '20': '5d6' } },
      }),
    ],
    ['motivo inventado', { ...FIREBALL, partial: ['because'] }],
    ['motivo repetido', { ...FIREBALL, partial: ['later-effect', 'later-effect'] }],
    ['lista de motivos vazia', { ...FIREBALL, partial: [] }],
    ['campo fora do schema', { ...FIREBALL, targets: 3 }],
    ['zero projéteis', { ...FIRE_BOLT, projectiles: { count: 0 } }],
  ])('recusa %s', (_, mechanics) => {
    expect(spellMechanicsSchema.safeParse(mechanics).success).toBe(false);
  });

  it('recusa um bloco que se contradiz', () => {
    expect(messages({ ...FIREBALL, attack: 'ranged' })).toEqual(['attack-or-save']);
    expect(messages({ effects: [] })).toEqual(['empty']);
    expect(messages({ ...FIREBALL, effects: [] })).toEqual(['half-without-damage']);
    expect(messages({ ...CURE, save: FIREBALL.save })).toEqual(['half-without-damage']);
    expect(messages({ attack: 'melee', projectiles: { count: 2 }, effects: [] })).toEqual([
      'projectiles-without-effect',
    ]);
  });

  it('recusa uma escala que passa do limite de dados num espaço de 9º nível', () => {
    const grows = (every: 1 | 2, add: string) =>
      messages(withEffect({ formula: '20d6', scaling: { by: 'slot', every, add } }));
    expect(grows(1, '10d6')).toEqual([]);
    expect(grows(1, '11d6')).toEqual(['scaling-too-big']);
    expect(grows(2, '20d6')).toEqual([]);
    expect(grows(2, '21d6')).toEqual(['scaling-too-big']);
  });

  it.each([
    ['1d8', '1d8 + 1', []],
    ['2d6 + 3', '1d6 + 1', []],
    ['1d8', '1d6 + 1', []],
    ['1d8 + 900', '1d8 + 13', ['scaling-too-big']],
  ])('%s, com mais %s por nível, conta os termos já somados', (formula, add, expected) => {
    expect(messages(withEffect({ formula, scaling: { by: 'slot', every: 1, add } }))).toEqual(
      expected,
    );
  });

  it('limita os projéteis depois de crescer', () => {
    const grows = (count: number, every: 1 | 2, add: number) =>
      messages({ ...FIRE_BOLT, projectiles: { count, scaling: { by: 'slot', every, add } } });
    expect(grows(3, 1, 1)).toEqual([]);
    expect(grows(4, 1, 2)).toEqual([]);
    expect(grows(5, 1, 2)).toEqual(['too-many-projectiles']);
    expect(grows(16, 2, 1)).toEqual([]);
    expect(grows(17, 2, 1)).toEqual(['too-many-projectiles']);
  });
});

describe.each([
  [
    'SRD',
    (level: number, mechanics?: unknown) =>
      spellDataSchema.safeParse({
        id: 'test',
        level,
        school: 'evocation',
        classes: [],
        components: ['V'],
        castingTime: 'action',
        castingValue: 1,
        rangeUnit: 'feet',
        rangeValue: 60,
        durationUnit: 'instantaneous',
        durationValue: null,
        concentration: false,
        ritual: false,
        isScaling: false,
        materialCost: 0,
        damageType: null,
        spellCategory: null,
        bgStyleId: null,
        ...(mechanics !== undefined && { mechanics }),
      }),
  ],
  [
    'homebrew',
    (level: number, mechanics?: unknown) =>
      homebrewSpellInputSchema.safeParse({
        name: 'Test',
        edition: '2024',
        level,
        school: 'evocation',
        classes: [],
        components: ['V'],
        castingTime: 'action',
        castingValue: 1,
        rangeUnit: 'feet',
        rangeValue: 60,
        durationUnit: 'instantaneous',
        concentration: false,
        ritual: false,
        description: 'Text.',
        ...(mechanics !== undefined && { mechanics }),
      }),
  ],
] as const)('a mesma mecânica na magia %s', (_, parse) => {
  it('é opcional e passa sem mudar nada', () => {
    expect(parse(3).data).not.toHaveProperty('mechanics');
    expect(parse(3, FIREBALL).data?.mechanics).toEqual(FIREBALL);
  });

  it('um bloco estragado recusa a magia', () => {
    expect(parse(3, { ...FIREBALL, effects: [{ kind: 'damage', formula: '8d6' }] }).success).toBe(
      false,
    );
    expect(parse(3, null).success).toBe(false);
  });

  it('truque cresce pelo personagem, magia de nível pelo espaço', () => {
    expect(parse(0, FIRE_BOLT).success).toBe(true);
    expect(parse(1, FIRE_BOLT).error?.issues[0]).toMatchObject({
      path: ['mechanics'],
      message: 'scaling-level',
    });
    expect(parse(0, FIREBALL).error?.issues[0]?.message).toBe('scaling-level');
    const darts = {
      projectiles: { count: 3, scaling: { by: 'slot', every: 1, add: 1 } },
      effects: CURE.effects,
    };
    expect(parse(1, darts).success).toBe(true);
    expect(parse(0, darts).success).toBe(false);
  });
});
