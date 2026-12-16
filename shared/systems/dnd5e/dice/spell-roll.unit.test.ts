import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { evaluate } from '@shared/dice/roll';

import { type RollSheet, SheetRollError, rollSheetOf, sheetRoll, sheetRules } from './sheet-roll';
import { type RollSpell, spellcastingOf } from './spell-roll';

const classes = getClassCatalog();

const FIRE_BOLT: RollSpell = {
  key: 'dnd5e:srd-5.1:spell:fire-bolt',
  name: 'Fire Bolt',
  level: 0,
  prepared: false,
};
const RAY: RollSpell = {
  key: 'dnd5e:srd-5.1:spell:ray-of-sickness',
  name: 'Ray of Sickness',
  level: 1,
  prepared: true,
};
const HOMEBREW: RollSpell = {
  key: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001',
  name: 'Moonlit Bolt',
  level: 2,
  prepared: true,
};
const ON_SHEET = new Map([FIRE_BOLT, RAY, HOMEBREW].map((spell) => [spell.key, spell]));

const sheet = (over: Partial<Parameters<typeof rollSheetOf>[0]> = {}): RollSheet =>
  rollSheetOf({
    edition: '2014',
    level: 5,
    class: 'Wizard',
    attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 },
    savingThrowProficiencies: {},
    skills: {},
    initiative: 0,
    ...over,
  });

const casting = (rollSheet: RollSheet) => spellcastingOf(rollSheet, sheetRules(rollSheet, classes));

const roll = (
  rollSheet: RollSheet,
  spell: RollSpell,
  { faces = [10], spells = ON_SHEET }: { faces?: number[]; spells?: Map<string, RollSpell> } = {},
) => {
  const prepared = sheetRoll(rollSheet, `spell:${spell.key}:attack`, {
    classes,
    spells: (key) => spells.get(key) ?? null,
  });
  return {
    prepared,
    result: evaluate(prepared.formula, {
      type: prepared.type,
      mode: 'normal',
      resolve: prepared.resolve,
      random: faceSource(...faces),
      ...(prepared.critThreshold && { critThreshold: prepared.critThreshold }),
    }),
  };
};

const tags = (result: ReturnType<typeof roll>['result']) =>
  result.parts.flatMap((part) => (part.kind === 'tag' ? [`${part.tag} ${part.value}`] : []));

const refused = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof SheetRollError) return error.code;
    throw error;
  }
  return null;
};

describe('conjuração da ficha (FICHA-11: calculada, o valor salvo vale como fixo)', () => {
  it('mago 2014 nível 5, INT 16: ataque +6 (INT 3 + prof 3) e CD 14', () => {
    expect(casting(sheet())).toEqual({
      ability: 'INT',
      abilityFromClass: true,
      attack: {
        total: 6,
        parts: [
          { tag: 'INT', label: 'attributes.INT', value: 3 },
          { tag: 'PROF', label: 'characterHeader.proficiencyBonus', value: 3 },
        ],
        fixed: false,
        automatic: 6,
      },
      dc: { total: 14, fixed: false, automatic: 14 },
      prepares: true,
    });
  });

  it('clérigo 2024 nível 1, SAB 14: o atributo vem da classe da edição; ataque +4, CD 12', () => {
    const cleric = sheet({
      edition: '2024',
      level: 1,
      class: 'Cleric',
      attributes: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 14, CHA: 10 },
    });
    expect(casting(cleric)).toMatchObject({
      ability: 'WIS',
      attack: { total: 4 },
      dc: { total: 12 },
    });
  });

  it('o atributo salvo na ficha vence o da classe', () => {
    expect(casting(sheet({ spellcastingAbility: 'CHA' }))).toMatchObject({
      ability: 'CHA',
      abilityFromClass: false,
      attack: { total: 3 },
      dc: { total: 11 },
    });
  });

  it('ataque e CD salvos na ficha valem como fixos, cada um por si', () => {
    const fixed = casting(sheet({ spellAttackBonus: 9 }));
    expect(fixed?.attack).toEqual({
      total: 9,
      parts: [{ tag: 'SPELL_ATTACK', label: 'rolls.parts.sheetSpellAttack', value: 9 }],
      fixed: true,
      automatic: 6,
    });
    expect(fixed?.dc).toEqual({ total: 14, fixed: false, automatic: 14 });
    expect(casting(sheet({ spellSaveDc: 17 }))?.dc).toEqual({
      total: 17,
      fixed: true,
      automatic: 14,
    });
  });

  it('ficha sem edição não segue a classe (decisão 9 do mapa de classes): só com o atributo salvo', () => {
    expect(casting(sheet({ edition: undefined }))).toBeNull();
    expect(casting(sheet({ edition: undefined, spellcastingAbility: 'INT' }))).toMatchObject({
      attack: { total: 6 },
      // Nor does it say anything about preparing: the class isn't followed
      prepares: false,
    });
  });

  it('sem classe que conjura e sem atributo salvo, não há conjuração: nenhum número sem base', () => {
    expect(casting(sheet({ class: 'Fighter' }))).toBeNull();
    expect(casting(sheet({ class: '' }))).toBeNull();
  });
});

describe('quem prepara, pelos dados da classe (não por nome fixo)', () => {
  const CASTERS = ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard'];

  it.each(['2014', '2024'] as const)(
    '%s: prepara quem o classes.json diz que prepara',
    (edition) => {
      for (const id of CASTERS) {
        const content = classes.resources(edition, id);
        expect(content?.spellcasting, `${edition} ${id}`).toBeDefined();
        const caster = sheet({ edition, class: id, level: 5 });
        expect(casting(caster)?.prepares, `${edition} ${id}`).toBe(
          Boolean(content?.spellcasting?.prepared),
        );
      }
    },
  );

  it('o que os dados dizem hoje: em 2014 bardo, patrulheiro, feiticeiro e bruxo só conhecem; em 2024 todos preparam', () => {
    const preparing = (edition: '2014' | '2024') =>
      CASTERS.filter((id) => casting(sheet({ edition, class: id, level: 5 }))?.prepares);
    expect(preparing('2014')).toEqual(['cleric', 'druid', 'paladin', 'wizard']);
    expect(preparing('2024')).toEqual(CASTERS);
  });

  it('nome escrito à mão ("Clériga 5") vale como a classe', () => {
    expect(
      casting(sheet({ class: 'Clériga 5', attributes: { ...sheet().attributes, WIS: 16 } })),
    ).toMatchObject({ ability: 'WIS', prepares: true });
  });

  it('classe que o app não conhece: só com o atributo salvo, e sem dizer nada de preparar', () => {
    expect(casting(sheet({ class: 'Hexblade' }))).toBeNull();
    const own = sheet({ class: 'Hexblade', spellcastingAbility: 'CHA' });
    expect(casting(own)).toMatchObject({ ability: 'CHA', prepares: false });
    const unprepared = { ...RAY, prepared: false };
    expect(
      roll(own, unprepared, { spells: new Map([[RAY.key, unprepared]]) }).prepared.warnings,
    ).toEqual([]);
  });

  it('multiclasse no texto ("Mago/Clérigo"): o atributo não sai de uma classe só, nem o aviso de preparar', () => {
    const multi = sheet({ class: 'Mago/Clérigo' });
    expect(casting(multi)).toBeNull();
    expect(refused(() => roll(multi, FIRE_BOLT))).toBe('no-spellcasting-ability');
    const saved = sheet({ class: 'Wizard / Cleric', spellcastingAbility: 'WIS' });
    expect(casting(saved)).toMatchObject({ ability: 'WIS', prepares: false });
    const unprepared = { ...RAY, prepared: false };
    expect(
      roll(saved, unprepared, { spells: new Map([[RAY.key, unprepared]]) }).prepared.warnings,
    ).toEqual([]);
  });
});

describe('ataque de magia: spell:<chave>:attack', () => {
  it('1d20 + INT + PROF, com o nome da magia como rótulo', () => {
    const { prepared, result } = roll(sheet(), FIRE_BOLT, { faces: [11] });
    expect(prepared.type).toBe('attack');
    expect(prepared.subject).toEqual({ kind: 'attack' });
    expect(prepared.action).toEqual({ label: 'Fire Bolt' });
    expect(tags(result)).toEqual(['INT 3', 'PROF 3']);
    expect(result.total).toBe(17);
  });

  it('com o ataque salvo na ficha, soma o número da ficha', () => {
    const { result } = roll(sheet({ spellAttackBonus: 9 }), FIRE_BOLT, { faces: [11] });
    expect(tags(result)).toEqual(['SPELL_ATTACK 9']);
    expect(result.total).toBe(20);
  });

  it('a homebrew rola pelo mesmo caminho', () => {
    expect(roll(sheet(), HOMEBREW, { faces: [5] }).result.total).toBe(11);
  });

  it('20 natural é crítico; 19 não é, nem para o Campeão (a faixa é só de arma)', () => {
    expect(roll(sheet(), FIRE_BOLT, { faces: [20] }).result.markers?.critical).toBe(true);
    const champion = sheet({
      class: 'Fighter',
      subclass: 'Champion',
      level: 15,
      spellcastingAbility: 'INT',
    });
    const attack = roll(champion, FIRE_BOLT, { faces: [19] });
    expect(attack.prepared.critThreshold).toBeUndefined();
    expect(attack.prepared.critRange).toBeUndefined();
    expect(attack.result.markers?.critical).toBe(false);
  });

  it('magia de nível sem marcar preparada rola com aviso; o truque não avisa', () => {
    const unprepared = { ...RAY, prepared: false };
    const spells = new Map([[RAY.key, unprepared]]);
    expect(roll(sheet(), unprepared, { spells }).prepared.warnings).toEqual([
      { code: 'spell-not-prepared' },
    ]);
    expect(roll(sheet(), RAY).prepared.warnings).toEqual([]);
    expect(roll(sheet(), FIRE_BOLT).prepared.warnings).toEqual([]);
  });

  it('quem só conhece magias (feiticeiro 2014) não recebe aviso de preparada; em 2024 recebe', () => {
    const unprepared = { ...RAY, prepared: false };
    const spells = new Map([[RAY.key, unprepared]]);
    const sorcerer = sheet({ class: 'Sorcerer', attributes: { ...sheet().attributes, CHA: 16 } });
    expect(casting(sorcerer)?.prepares).toBe(false);
    expect(roll(sorcerer, unprepared, { spells }).prepared.warnings).toEqual([]);
    const sorcerer2024 = sheet({ class: 'Sorcerer', edition: '2024' });
    expect(casting(sorcerer2024)?.prepares).toBe(true);
    expect(roll(sorcerer2024, unprepared, { spells }).prepared.warnings).toEqual([
      { code: 'spell-not-prepared' },
    ]);
  });

  it('magia que a ficha não tem: spell-not-known', () => {
    expect(refused(() => roll(sheet(), FIRE_BOLT, { spells: new Map() }))).toBe('spell-not-known');
  });

  it('homebrew com dado estragado não rola: spell-data-invalid', () => {
    const broken = { ...HOMEBREW, invalid: true };
    expect(
      refused(() => roll(sheet(), broken, { spells: new Map([[HOMEBREW.key, broken]]) })),
    ).toBe('spell-data-invalid');
  });

  it('ficha sem conjuração não rola: no-spellcasting-ability', () => {
    expect(refused(() => roll(sheet({ class: 'Fighter' }), FIRE_BOLT))).toBe(
      'no-spellcasting-ability',
    );
  });

  it.each([
    'spell:fire-bolt:attack',
    'spell:dnd5e:srd-5.1:spell:fire-bolt:damage',
    'spell:dnd5e:srd-5.1:item:dagger:attack',
    'spell:dnd5e:srd-5.1:spell:Fire Bolt:attack',
  ])('%s não é um ataque de magia: unknown-roll', (what) => {
    expect(
      refused(() =>
        sheetRoll(sheet(), what, { classes, spells: (key) => ON_SHEET.get(key) ?? null }),
      ),
    ).toBe('unknown-roll');
  });
});

describe('automatic or manual (FICHA-11)', () => {
  it('a manual number wins and keeps the automatic one beside it, each on its own', () => {
    const manual = casting(sheet({ spellAttackBonus: 9 }));

    expect(manual?.attack).toMatchObject({ total: 9, fixed: true, automatic: 6 });
    expect(manual?.dc).toEqual({ total: 14, fixed: false, automatic: 14 });
    expect(casting(sheet({ spellSaveDc: 17 }))).toMatchObject({
      attack: { total: 6, fixed: false },
      dc: { total: 17, fixed: true, automatic: 14 },
    });
  });

  it('a manual zero is a number, not an empty field', () => {
    expect(casting(sheet({ spellAttackBonus: 0 }))?.attack).toMatchObject({
      total: 0,
      fixed: true,
    });
  });

  it('a manual attack rolls on a sheet with no ability to cast with, and no DC is made up', () => {
    const fighter = sheet({ class: 'Fighter', spellAttackBonus: 7 });

    expect(casting(fighter)).toMatchObject({
      ability: null,
      attack: { total: 7, fixed: true, automatic: null },
      dc: null,
    });
    expect(roll(fighter, FIRE_BOLT).result.total).toBe(17);
  });

  it('a manual DC alone gives nothing to roll', () => {
    const fighter = sheet({ class: 'Fighter', spellSaveDc: 15 });

    expect(casting(fighter)).toMatchObject({ attack: null, dc: { total: 15, fixed: true } });
    expect(() => roll(fighter, FIRE_BOLT)).toThrow(SheetRollError);
  });
});

describe('a class that only casts later (SRD 5.1: Paladin and Ranger, from level 2)', () => {
  it.each(['Paladin', 'Ranger'])(
    '2014 %s: nothing at level 1, the numbers from level 2',
    (name) => {
      expect(casting(sheet({ class: name, level: 1 }))).toBeNull();
      expect(casting(sheet({ class: name, level: 2 }))).not.toBeNull();
    },
  );

  it.each(['Paladin', 'Ranger'])('2024 %s casts from level 1', (name) => {
    expect(casting(sheet({ class: name, level: 1, edition: '2024' }))).not.toBeNull();
  });

  it.each(['2014', '2024'] as const)(
    'the %s Warlock casts from level 1 with Pact Magic',
    (edition) => {
      expect(casting(sheet({ class: 'Warlock', level: 1, edition }))?.ability).toBe('CHA');
    },
  );

  it('what the person saved still counts at level 1', () => {
    const paladin = { class: 'Paladin', level: 1 };

    expect(casting(sheet({ ...paladin, spellcastingAbility: 'CHA' }))?.attack?.total).toBe(2);
    // Nothing automatic is made up beside it: the class gives no number yet
    expect(casting(sheet({ ...paladin, spellAttackBonus: 5 }))).toMatchObject({
      ability: null,
      attack: { total: 5, fixed: true, automatic: null },
      dc: null,
    });
  });
});
