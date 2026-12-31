import { describe, expect, it } from 'vitest';

import { spellKey } from '@shared/content/content-key';

import { DnD5eCharacter } from '../domain/entity/DnD5eCharacter';
import { Attributes } from '../domain/value-object/Attributes';
import { HealthPoints } from '../domain/value-object/HealthPoints';
import {
  characterUpdatesSchema,
  charactersQuerySchema,
  createCharacterSchema,
  localeQuerySchema,
  spellKeySchema,
  toggleSpellSchema,
} from './characters.schemas';

// What the sheet sends back on save: the GET payload (toJSON) after edits, through JSON.
const sheetPayload = () =>
  JSON.parse(
    JSON.stringify(
      new DnD5eCharacter({
        id: 'char-1',
        name: 'Hero',
        ownerUsername: 'owner-1',
        attributes: new Attributes({ STR: 10, DEX: 14, CON: 12, INT: 8, WIS: 13, CHA: 15 }),
        hp: new HealthPoints(8, 12),
        level: 3,
        classStr: 'Rogue',
        race: 'Elf',
        skills: { STEALTH: { isProficient: true, expertise: true } } as never,
        savingThrowProficiencies: { DEX: true, INT: true },
        spellSlots: { '1': { max: 2, used: 1 } },
        accentColor: '#ff4444',
      }).toJSON(),
    ),
  ) as Record<string, unknown>;

describe('characterUpdatesSchema', () => {
  it('takes whether the AC is calculated, only as a boolean', () => {
    expect(characterUpdatesSchema.parse({ acAutomatic: false }).acAutomatic).toBe(false);
    expect(characterUpdatesSchema.parse({ ac: 15 }).acAutomatic).toBeUndefined();
    expect(characterUpdatesSchema.safeParse({ acAutomatic: 'true' }).success).toBe(false);
  });

  it('keeps the null that clears a manual spell number, and leaves an absent one out', () => {
    expect(characterUpdatesSchema.parse({ spellAttackBonus: null, spellSaveDc: 15 })).toMatchObject(
      {
        spellAttackBonus: null,
        spellSaveDc: 15,
      },
    );
    expect(characterUpdatesSchema.parse({ name: 'x' }).spellAttackBonus).toBeUndefined();
    expect(characterUpdatesSchema.safeParse({ spellSaveDc: 101 }).success).toBe(false);
    expect(characterUpdatesSchema.safeParse({ spellAttackBonus: 1.5 }).success).toBe(false);
  });

  // The column's CHECK takes only these: anything else was a 500
  it.each(['#663399', '#ABC'])('aceita a cor %s', (accentColor) => {
    expect(characterUpdatesSchema.parse({ accentColor }).accentColor).toBe(accentColor);
  });

  it.each(['red', '#12345', '#66339g', '663399', '#663399\n', ''])(
    'recusa %j como cor',
    (accentColor) => {
      expect(characterUpdatesSchema.safeParse({ accentColor }).success).toBe(false);
    },
  );

  it('aceita o payload real da ficha e descarta campos que não são editáveis', () => {
    const updates = characterUpdatesSchema.parse(sheetPayload());

    expect(updates).toMatchObject({
      name: 'Hero',
      level: 3,
      class: 'Rogue',
      hpCurrent: 8,
      hpMax: 12,
      skills: { STEALTH: { isProficient: true, expertise: true } },
      spellSlots: { '1': { max: 2, used: 1 } },
    });
    expect(updates).not.toHaveProperty('id');
    expect(updates).not.toHaveProperty('ownerUsername');
    expect(updates).not.toHaveProperty('system');
  });

  it('trata null como campo não enviado', () => {
    const updates = characterUpdatesSchema.parse({
      subclass: null,
      spellcastingAbility: null,
      hitDice: null,
    });
    expect(updates).toEqual({});
  });

  it('a Inspiração é um booleano', () => {
    expect(characterUpdatesSchema.parse({ inspiration: false }).inspiration).toBe(false);
    expect(characterUpdatesSchema.safeParse({ inspiration: 'true' }).success).toBe(false);
  });

  describe('dados de vida', () => {
    const parse = (hitDice: unknown) => characterUpdatesSchema.safeParse({ hitDice });

    it('aceita o dado e os gastos, com ou sem dado', () => {
      expect(parse({ die: 'd8', spent: 2 }).data).toEqual({ hitDice: { die: 'd8', spent: 2 } });
      expect(parse({ spent: 0 }).data).toEqual({ hitDice: { spent: 0 } });
      expect(parse({ die: null, spent: 1 }).data).toEqual({ hitDice: { spent: 1 } });
    });

    it('aceita o formato antigo, de uma aba aberta ou da fila offline de antes', () => {
      expect(parse({ total: '5d10', current: 3 }).data).toEqual({
        hitDice: { total: '5d10', current: 3 },
      });
      expect(parse({ total: '', current: 0 }).success).toBe(true);
    });

    it.each([
      ['dado desconhecido', { die: 'd20', spent: 1 }],
      ['gastos negativos', { die: 'd8', spent: -1 }],
      ['gastos não inteiros', { spent: 1.5 }],
      ['gastos acima do limite', { spent: 1_001 }],
      ['total gigante', { total: 'x'.repeat(21), current: 1 }],
      ['restantes negativos', { total: '1d8', current: -1 }],
      ['nenhum dos dois formatos', {}],
    ])('rejeita %s', (_label, hitDice) => {
      expect(parse(hitDice).success).toBe(false);
    });
  });

  it('aceita atributos parciais', () => {
    expect(characterUpdatesSchema.parse({ attributes: { STR: 18 } }).attributes).toEqual({
      STR: 18,
    });
  });

  it.each([
    ['nível fora de 1..20', { level: 21 }],
    ['nível não inteiro', { level: 2.5 }],
    ['atributo desconhecido', { attributes: { LUCK: 10 } }],
    ['perícia desconhecida', { skills: { FLYING: { isProficient: true } } }],
    ['tipo errado', { name: 42 }],
    ['avatar com esquema perigoso', { avatarUrl: 'javascript:alert(1)' }],
    ['nome gigante', { name: 'x'.repeat(101) }],
    ['death saves acima de 3', { deathSaves: { successes: 4, failures: 0 } }],
    ['nível de slot inválido', { spellSlots: { '10': { max: 1, used: 0 } } }],
  ])('rejeita %s', (_label, updates) => {
    expect(characterUpdatesSchema.safeParse(updates).success).toBe(false);
  });

  it('aceita ações salvas e geradas ocultas, e recusa uma forma errada (#365)', () => {
    const action = {
      id: '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30',
      name: 'Unarmed',
      attack: { v: 1, formula: '1d20 + PROF + STR' },
    };
    const hidden = ['gen:dnd5e:srd-5.1:item:dagger:thrown'];
    expect(characterUpdatesSchema.parse({ actions: [action], hiddenActions: hidden })).toEqual({
      actions: [action],
      hiddenActions: hidden,
    });
    expect(characterUpdatesSchema.safeParse({ actions: [{ ...action, id: 'x' }] }).success).toBe(
      false,
    );
    expect(characterUpdatesSchema.safeParse({ hiddenActions: ['dagger'] }).success).toBe(false);
  });

  it('deixa a regra de HP máximo para o domínio', () => {
    expect(characterUpdatesSchema.safeParse({ hpMax: 0 }).success).toBe(true);
  });
});

describe('createCharacterSchema', () => {
  it('aceita o payload do formulário e ignora ownerUsername enviado pelo cliente', () => {
    expect(
      createCharacterSchema.parse({ name: 'Hero', system: 'DnD_5e', ownerUsername: 'someone' }),
    ).toEqual({ name: 'Hero', system: 'dnd5e' });
  });

  it.each(['DnD_5e', 'dnd5e', 'dnd_5e'])(
    'accepts the system %s and keeps it as dnd5e',
    (system) => {
      expect(createCharacterSchema.parse({ name: 'Arani', system }).system).toBe('dnd5e');
    },
  );

  it('rejects a system the app does not have', () => {
    expect(
      createCharacterSchema.safeParse({ name: 'Arani', system: 'pathfinder_2e' }).success,
    ).toBe(false);
  });

  it('still accepts a character without a system', () => {
    expect(createCharacterSchema.parse({ name: 'Arani' }).system).toBeUndefined();
  });

  it('rejeita sistema não suportado', () => {
    expect(createCharacterSchema.safeParse({ name: 'Hero', system: 'GURPS' }).success).toBe(false);
  });
});

describe('toggleSpellSchema', () => {
  it('exige a chave da magia e ação conhecida', () => {
    const id = 'dnd5e:srd-5.1:spell:fireball';
    expect(toggleSpellSchema.parse({ id, action: 'learn' })).toEqual({ id, action: 'learn' });
    expect(toggleSpellSchema.safeParse({ id: 'fireball', action: 'learn' }).success).toBe(false);
    expect(toggleSpellSchema.safeParse({ id: crypto.randomUUID(), action: 'learn' }).success).toBe(
      false,
    );
    expect(toggleSpellSchema.safeParse({ id, action: 'drop' }).success).toBe(false);
  });
});

describe('localeQuerySchema', () => {
  it('usa en por padrão', () => {
    expect(localeQuerySchema.parse({})).toEqual({ locale: 'en' });
    expect(localeQuerySchema.parse({ locale: '' })).toEqual({ locale: 'en' });
    expect(localeQuerySchema.parse({ locale: 'pt' })).toEqual({ locale: 'pt' });
  });
});

describe('spellKeySchema', () => {
  it.each([
    'fireball',
    'dnd5e:srd-5.1:item:rope',
    'dnd5e:srd 5.1:spell:x',
    'e2e00000-0000-4000-8000-000000000001',
  ])('recusa %s', (key) => {
    expect(spellKeySchema.safeParse(key).success).toBe(false);
  });

  it('aceita uma chave de magia e recusa uma longa demais', () => {
    expect(spellKeySchema.safeParse(spellKey('srd-5.1', 'fireball')).success).toBe(true);
    expect(spellKeySchema.safeParse(spellKey('srd-5.1', 'a'.repeat(200))).success).toBe(false);
  });
});

describe('fichas de inimigo (kind)', () => {
  it('createCharacterSchema aceita kind npc e recusa outro valor', () => {
    expect(createCharacterSchema.parse({ name: 'Goblin', kind: 'npc' }).kind).toBe('npc');
    expect(createCharacterSchema.safeParse({ name: 'Goblin', kind: 'boss' }).success).toBe(false);
  });

  it('o update não muda kind', () => {
    expect(characterUpdatesSchema.parse({ name: 'X', kind: 'npc' })).not.toHaveProperty('kind');
  });

  it('a lista é de pc sem ?kind e de npc com ?kind=npc', () => {
    expect(charactersQuerySchema.parse({}).kind).toBe('pc');
    expect(charactersQuerySchema.parse({ kind: 'npc' }).kind).toBe('npc');
    expect(charactersQuerySchema.safeParse({ kind: 'x' }).success).toBe(false);
  });
});

describe('edition e resources no update', () => {
  const parse = (updates: unknown) => characterUpdatesSchema.safeParse(updates).success;

  it('aceita edição e uso de uma caixinha', () => {
    expect(parse({ edition: '2024', resources: { 'class:monk:ki': { used: 2 } } })).toBe(true);
    expect(parse({ resources: { 'subclass:barbarian/berserker:frenzy': { used: 0 } } })).toBe(true);
    expect(
      parse({ resources: { 'custom:3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e': { used: 0 } } }),
    ).toBe(true);
  });

  it('recusa edição desconhecida, chave inválida e uso negativo', () => {
    expect(parse({ edition: '2025' })).toBe(false);
    expect(parse({ resources: { Monk: { used: 0 } } })).toBe(false);
    expect(parse({ resources: { 'class:Monk:ki': { used: 0 } } })).toBe(false);
    expect(parse({ resources: { foo: { used: 0 } } })).toBe(false);
    expect(parse({ resources: { 'class:monk:ki;drop': { used: 0 } } })).toBe(false);
    expect(parse({ resources: { 'class:monk:ki': { used: -1 } } })).toBe(false);
  });

  it('aceita hidden, overrides e custom dentro dos limites', () => {
    const ok = {
      used: 1,
      hidden: true,
      overrides: {
        max: 1000,
        recovery: [
          { rest: 'short', amount: 'all' },
          { rest: 'long', amount: 2, fromLevel: 5 },
        ],
        color: 'red',
        name: 'x'.repeat(100),
        description: 'y'.repeat(2000),
      },
      custom: {
        name: 'Bênção',
        max: 3,
        recovery: [{ rest: 'long', amount: 'all' }],
        source: 'manual',
      },
    };
    expect(parse({ resources: { 'class:monk:ki': ok } })).toBe(true);
  });

  it('caixinha própria aceita descrição até 5000 caracteres e recusa origem desconhecida', () => {
    const KEY = 'custom:3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e';
    const own = (extra: object) => ({
      resources: {
        [KEY]: {
          used: 0,
          custom: { name: 'Anel', max: 1, recovery: [], source: 'item', ...extra },
        },
      },
    });

    expect(parse(own({ description: 'y'.repeat(5000) }))).toBe(true);
    expect(parse(own({ description: 'y'.repeat(5001) }))).toBe(false);
    expect(parse(own({ source: 'potion' }))).toBe(false);
  });

  it('aceita 100 caixinhas por pedido e recusa 101', () => {
    const boxes = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`class:monk:r${i}`, { used: 0 }]));
    expect(parse({ resources: boxes(100) })).toBe(true);
    expect(parse({ resources: boxes(101) })).toBe(false);
  });

  it('recusa valores acima dos limites', () => {
    const box = (overrides: object) => ({ resources: { 'class:monk:ki': { used: 0, overrides } } });
    expect(parse(box({ max: 1001 }))).toBe(false);
    expect(parse(box({ max: -1 }))).toBe(false);
    expect(parse(box({ name: 'x'.repeat(101) }))).toBe(false);
    expect(parse(box({ description: 'y'.repeat(5001) }))).toBe(false);
    expect(parse(box({ color: 'z'.repeat(33) }))).toBe(false);
    const long = { rest: 'long', amount: 'all' };
    expect(parse(box({ recovery: [long, long, long, long, long] }))).toBe(false);
  });
});

describe('proficiências e idiomas no update', () => {
  const parse = (updates: unknown) => characterUpdatesSchema.safeParse(updates);

  it('aceita ids das listas, texto próprio e as desligadas', () => {
    const proficiencies = {
      armor: { added: ['heavy'], off: ['shield'] },
      weapons: { added: ['martial', 'hand-crossbow'] },
      tools: { added: ['lute'], own: ['Kit de navegação estelar'] },
      languages: { added: ['elvish', 'deep-speech'], own: ['Língua dos Corvos'], off: ['druidic'] },
    };
    const result = parse({ proficiencies });

    expect(result.success).toBe(true);
    expect(result.data?.proficiencies).toEqual(proficiencies);
    expect(parse({ proficiencies: {} }).success).toBe(true);
  });

  it('recusa nome traduzido no lugar do id', () => {
    expect(parse({ proficiencies: { languages: { added: ['Élfico'] } } }).success).toBe(false);
    expect(parse({ proficiencies: { languages: { added: ['klingon'] } } }).success).toBe(false);
    expect(parse({ proficiencies: { armor: { added: ['Pesada'] } } }).success).toBe(false);
    expect(parse({ proficiencies: { tools: { added: ['Alaúde'] } } }).success).toBe(false);
  });

  it('recusa texto próprio vazio ou longo demais, e listas grandes demais', () => {
    expect(parse({ proficiencies: { tools: { own: [''] } } }).success).toBe(false);
    expect(parse({ proficiencies: { tools: { own: ['x'.repeat(101)] } } }).success).toBe(false);
    const many = Array.from({ length: 51 }, (_, i) => `item-${i}`);
    expect(parse({ proficiencies: { tools: { added: many } } }).success).toBe(false);
  });
});

describe('níveis por classe no update', () => {
  const parse = (classLevels: unknown) => characterUpdatesSchema.safeParse({ classLevels });
  const own = 'custom:0193c0de-0000-7000-8000-000000000000';
  const rogue = { classId: 'rogue', level: 3 };

  it('aceita duas classes ou mais, uma de fora do SRD com nome, e null para juntar', () => {
    const levels = [
      { ...rogue, subclass: 'Ladrão' },
      { classId: own, name: 'Artífice', level: 2 },
      { classId: 'wizard', level: 5 },
    ];
    expect(parse(levels).data?.classLevels).toEqual(levels);
    expect(parse(null).data).toEqual({ classLevels: null });
    expect(characterUpdatesSchema.parse({})).toEqual({});
  });

  it.each([
    ['uma classe só', [rogue]],
    ['a mesma classe duas vezes', [rogue, rogue]],
    ['mais de 20 níveis', [rogue, { classId: 'wizard', level: 18 }]],
    ['nível zero', [rogue, { classId: 'wizard', level: 0 }]],
    ['classe desconhecida', [rogue, { classId: 'artificer', level: 1 }]],
    ['classe própria sem nome', [rogue, { classId: own, level: 1 }]],
    ['nome numa classe do SRD', [rogue, { classId: 'wizard', name: 'x', level: 1 }]],
  ])('recusa %s', (_, levels) => {
    expect(parse(levels).success).toBe(false);
  });
});
