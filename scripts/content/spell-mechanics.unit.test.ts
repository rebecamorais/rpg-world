import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import type { SpellData } from '@shared/systems/dnd5e/content/spell.schema';

import { type FiveToolsSpell, mainDamageType, toSpellMechanics } from './5etools-spells';
import { diceLeftOut, hasRollSigns, mechanicsFromText } from './spell-mechanics';
import { pdfSpells } from './srd-pdf-spells';

const read = (level: number, text: string, id = 'test') =>
  mechanicsFromText('srd-5.2', { id, level }, text);

describe('mecânica lida do texto do SRD', () => {
  it.each([
    [
      '2014',
      'A target takes 8d6 fire damage on a failed save, or half as much damage on a successful one. When you cast this spell using a spell slot of 4th level or higher, the damage increases by 1d6 for each slot level above 3rd.',
    ],
    [
      '2024',
      'taking 8d6 Fire damage on a failed save or half as much damage on a successful one. The damage increases by 1d6 for each spell slot level above 3.',
    ],
  ])('lê a frase do livro de %s', (_, damage) => {
    expect(read(3, `Each creature makes a Dexterity saving throw. ${damage}`)).toEqual({
      save: { ability: 'DEX', onSuccess: 'half' },
      effects: [
        {
          kind: 'damage',
          damageType: 'fire',
          formula: '8d6',
          scaling: { by: 'slot', every: 1, add: '1d6' },
        },
      ],
    });
  });

  it('a metade de um dano posterior não é a do primeiro', () => {
    const save = read(
      9,
      'It must make a Constitution saving throw or take 2d6 Thunder damage. Turn 3. It takes 10d6 Lightning damage, or half as much damage on a successful save.',
    ).save;
    expect(save).toEqual({ ability: 'CON', onSuccess: 'none' });
  });

  it('um dano "at the end of its next turn" não entra no acerto', () => {
    expect(
      read(
        2,
        'Make a ranged spell attack. The target takes 4d4 Acid damage and 2d4 Acid damage at the end of its next turn.',
      ).effects,
    ).toEqual([{ kind: 'damage', damageType: 'acid', formula: '4d4' }]);
  });

  it('para no que o bloco não guardaria calado', () => {
    expect(() =>
      read(1, 'Make a ranged spell attack. It must succeed on a Dexterity saving throw.'),
    ).toThrow('srd-5.2 test: an attack and a save');
    expect(() => read(0, 'On a failed Dexterity saving throw it takes 1d8 Fire damage.')).toThrow(
      'a cantrip that does not grow',
    );
    expect(() =>
      read(2, 'It takes 1d8 Fire damage. The damage increases by 1d8 for each slot level above 3.'),
    ).toThrow('grows from level 3, not 2');
    expect(() => read(1, 'Nothing here takes damage.')).toThrow('srd-5.2 test');
  });

  it('acusa um dado do texto que não está no bloco, a não ser que o bloco avise', () => {
    const text = 'It takes 2d6 Fire damage, and later 3d6 more.';
    const mechanics = read(1, text);
    expect(diceLeftOut('srd-5.2', 'test', mechanics, text)).toEqual(['3d6']);
    const owned = { ...mechanics, partial: ['later-effect' as const] };
    expect(diceLeftOut('srd-5.2', 'test', owned, text)).toEqual([]);
    expect(diceLeftOut('srd-5.2', 'bane', mechanics, 'It takes 2d6, minus 1d4.')).toEqual([]);
  });

  it.each([
    ['Roll a d4', true],
    ['regains 1 Hit Point', true],
    ['make a Wisdom saving throw', true],
    ['You touch a door. It opens.', false],
  ])('"%s" tem sinal de rolagem: %s', (text, expected) => {
    expect(hasRollSigns(text)).toBe(expected);
  });
});

describe('importação da mecânica do 5etools', () => {
  const bolt: FiveToolsSpell = {
    name: 'Test Bolt',
    source: 'XPHB',
    srd52: true,
    level: 1,
    school: 'V',
    time: [{ number: 1, unit: 'action' }],
    range: { type: 'point' },
    components: { v: true },
    duration: [{ type: 'instant' }],
    entries: [
      'Make a ranged spell attack. On a hit, the target takes {@damage 4d6} Radiant damage.',
    ],
    entriesHigherLevel: [
      {
        type: 'entries',
        entries: [
          'The damage increases by {@scaledamage 4d6|1-9|1d6} for each spell slot level above 1.',
        ],
      },
    ],
    damageInflict: ['radiant'],
    spellAttack: ['R'],
  };
  const nothingOut = { leftOut: {}, checked: {} };
  const convert = (patch: Partial<FiveToolsSpell> = {}, coverage: object = nothingOut) =>
    toSpellMechanics('srd-5.2', { ...bolt, ...patch }, { ...nothingOut, ...coverage });

  it('o texto e as marcas do 5etools dizem o mesmo', () => {
    expect(convert().mechanics).toMatchObject({
      attack: 'ranged',
      effects: [{ formula: '4d6', scaling: { by: 'slot', every: 1, add: '1d6' } }],
    });
  });

  it.each([
    ['o ataque', { spellAttack: ['M'] }, 'attack'],
    ['o tipo de dano', { damageInflict: ['fire'] }, 'damage type'],
    [
      'a escala',
      {
        entriesHigherLevel: [
          {
            type: 'entries',
            entries: [
              'The damage increases by {@scaledamage 8d6|1-9|1d6} for each spell slot level above 1.',
            ],
          },
        ],
      },
      'slot growth',
    ],
  ])('para quando %s não bate com a marca', (_, patch, what) => {
    expect(() => convert(patch)).toThrow(`srd-5.2 test-bolt: ${what}`);
  });

  it('não dá mecânica a uma magia fora com motivo nem a uma sem rolagem', () => {
    expect(convert({}, { leftOut: { 'test-bolt': 'ongoing' } })).toEqual({});
    expect(convert({ entries: ['It glows.'], entriesHigherLevel: undefined })).toEqual({});
  });
});

describe('magias no texto do PDF do SRD', () => {
  const PDF = [
    '=== SRD 5.2.1 PAGE 131 ===',
    'Fireball',
    'Level 3 Evocation (Sorcerer, Wizard)',
    'Casting Time: Action',
    'Duration: Instantaneous',
    'Half as much damage on a suc-',
    'cessful one, in a 20-foot-',
    'radius Sphere.',
    'Otherworldly Steed',
    'Large Celestial, Fey, or Fiend (Your Choice), Neutral',
    'Hit: 1d8',
    '=== page 132 ===',
    'System Reference Document 5.2.1 132',
    'Fire Bolt',
    'Evocation Cantrip (Sorcerer, Wizard)',
    'Duration: Instantaneous',
    'It takes 1d10 Fire damage.',
    'Flame\t\r  Strike',
    '5th-­‐‑level evocation',
    'Duration: Instantaneous',
    'It burns.',
  ].join('\n');

  it('acha a página, o nível e o texto, sem a ficha de criatura no meio', () => {
    const found = pdfSpells(PDF, ['Fireball', 'Fire Bolt', 'Flame Strike', 'Light']);
    expect(Object.fromEntries(found)).toEqual({
      Fireball: {
        page: 131,
        level: 3,
        text: expect.stringMatching(/successful one, in a 20-footradius Sphere\.$/),
      },
      'Fire Bolt': {
        page: 132,
        level: 0,
        text: expect.stringContaining('It takes 1d10 Fire damage.'),
      },
      'Flame Strike': { page: 132, level: 5, text: expect.stringContaining('It burns.') },
    });
  });
});

describe('o tipo de dano da magia concorda com a mecânica', () => {
  const fire = { kind: 'damage', damageType: 'fire', formula: '1d6' } as const;
  const cold = { kind: 'damage', damageType: 'cold', formula: '1d6' } as const;

  it('o tipo curado fica quando é de uma linha de dano; senão, o da primeira linha', () => {
    expect(mainDamageType('srd-5.2', 'x', 'cold', { effects: [fire, cold] })).toBe('cold');
    expect(mainDamageType('srd-5.2', 'x', null, { effects: [fire, cold] })).toBe('fire');
    expect(mainDamageType('srd-5.2', 'x', 'acid', { effects: [fire] })).toBe('fire');
  });

  it('sem linha de dano (dano só depois, ou condicional), o tipo curado fica', () => {
    expect(
      mainDamageType('srd-5.2', 'x', 'psychic', { effects: [], partial: ['later-effect'] }),
    ).toBe('psychic');
    expect(mainDamageType('srd-5.2', 'x', 'psychic', undefined)).toBe('psychic');
  });

  it('Raio do Enfraquecimento do 5.1 não causa dano: sem tipo', () => {
    expect(mainDamageType('srd-5.1', 'ray-of-enfeeblement', 'force', undefined)).toBeNull();
  });

  describe.each(['srd-5.1', 'srd-5.2'] as const)('nos arquivos de %s', (source) => {
    const spells = JSON.parse(
      readFileSync(
        path.join(import.meta.dirname, `../../content/dnd5e/${source}/spells.json`),
        'utf8',
      ),
    ) as SpellData[];

    it('com dano na mecânica, o tipo da magia é um dos das linhas de dano', () => {
      const wrong = spells.filter(({ mechanics, damageType }) => {
        const types = (mechanics?.effects ?? []).flatMap((e) =>
          e.kind === 'damage' ? [e.damageType] : [],
        );
        return types.length > 0 && !(damageType && (types as string[]).includes(damageType));
      });
      expect(wrong.map(({ id }) => id)).toEqual([]);
    });

    it('com tipo e sem linha de dano, a mecânica diz por que (dano depois ou condicional)', () => {
      const wrong = spells.filter(({ mechanics, damageType }) => {
        if (!damageType || !mechanics) return false;
        const hasDamage = mechanics.effects.some((e) => e.kind === 'damage');
        const explained = mechanics.partial?.some(
          (r) => r === 'later-effect' || r === 'conditional-effect',
        );
        return !hasDamage && !explained;
      });
      expect(wrong.map(({ id }) => id)).toEqual([]);
    });
  });
});
