import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { getSpellCatalog } from '@backend/contexts/spells/infrastructure/srd-spells';

import { DiceError } from '@shared/dice/errors';

import { rollText } from './action-roll';
import {
  type RollSheet,
  SheetRollError,
  evaluatePrepared,
  rollSheetOf,
  sheetRoll,
  sheetRules,
} from './sheet-roll';
import {
  type RollSpell,
  castLevels,
  pactSlotLevel,
  readSpellWhat,
  spellLineWhat,
} from './spell-roll';

// The damage and healing of a spell in the Battle (M5 of R401): from the spell's served
// `mechanics`, at the slot level picked, or the character's level for a cantrip. Nothing is spent.

const classes = getClassCatalog();

/** The spell as the sheet's list serves it: the SRD files, `mechanics` included. */
async function srd(key: string, prepared = true): Promise<RollSpell> {
  const [spell] = await getSpellCatalog().findByKeys([key]);
  if (!spell) throw new Error(`no spell ${key}`);
  return {
    key,
    name: spell.name,
    level: spell.level,
    prepared,
    ...(spell.mechanics && { mechanics: spell.mechanics }),
  };
}

const sheet = (over: Partial<Parameters<typeof rollSheetOf>[0]> = {}): RollSheet =>
  rollSheetOf({
    edition: '2014',
    level: 5,
    class: 'Wizard',
    attributes: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 16, CHA: 10 },
    savingThrowProficiencies: {},
    skills: {},
    initiative: 0,
    ...over,
  });

const prepare = (rollSheet: RollSheet, what: string, spell: RollSpell) =>
  sheetRoll(rollSheet, what, {
    classes,
    spells: (key) => (key === spell.key ? spell : null),
  });

const refused = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof SheetRollError) return error.code;
    throw error;
  }
  return null;
};

const FIREBALL_2014 = 'dnd5e:srd-5.1:spell:fireball';
const FIREBALL_2024 = 'dnd5e:srd-5.2:spell:fireball';
const FIRE_BOLT = 'dnd5e:srd-5.1:spell:fire-bolt';
const CURE_2014 = 'dnd5e:srd-5.1:spell:cure-wounds';
const CURE_2024 = 'dnd5e:srd-5.2:spell:cure-wounds';
const GUIDING_BOLT = 'dnd5e:srd-5.1:spell:guiding-bolt';
const MAGIC_MISSILE = 'dnd5e:srd-5.1:spell:magic-missile';
const ICE_STORM = 'dnd5e:srd-5.2:spell:ice-storm';
const SHIELD = 'dnd5e:srd-5.1:spell:shield';
const HEAL = 'dnd5e:srd-5.1:spell:heal';

describe('o que a rolagem de magia pede: spell:<chave>:<tipo>:<linha>:<espaço>', () => {
  it('lê o ataque, o dano e a cura, com a linha e o nível do espaço', () => {
    expect(readSpellWhat(`spell:${FIREBALL_2014}:attack`)).toEqual({
      key: FIREBALL_2014,
      kind: 'attack',
    });
    expect(readSpellWhat(spellLineWhat(FIREBALL_2014, 'damage', 0, 5))).toEqual({
      key: FIREBALL_2014,
      kind: 'damage',
      line: 0,
      slotLevel: 5,
    });
    expect(
      readSpellWhat('spell:dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001:healing:3:9'),
    ).toEqual({
      key: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000001',
      kind: 'healing',
      line: 3,
      slotLevel: 9,
    });
  });

  it.each([
    `spell:${FIREBALL_2014}:damage`,
    `spell:${FIREBALL_2014}:damage:0`,
    `spell:${FIREBALL_2014}:damage:0:10`,
    `spell:${FIREBALL_2014}:damage:-1:3`,
    `spell:${FIREBALL_2014}:temporary:0:3`,
    'spell:fireball:damage:0:3',
  ])('%s não é uma rolagem de magia', (what) => {
    expect(readSpellWhat(what)).toBeNull();
    expect(refused(() => prepare(sheet(), what, { key: FIREBALL_2014 } as RollSpell))).toBe(
      'unknown-roll',
    );
  });
});

describe('dano pelo espaço escolhido (SRD 5.1 p. 100, SRD 5.2.1 p. 104)', () => {
  it.each([
    [FIREBALL_2014, 3, '8d6'],
    [FIREBALL_2014, 5, '10d6'],
    [FIREBALL_2024, 9, '14d6'],
  ])('%s no espaço %i: %s, nada somado', async (key, slot, text) => {
    const prepared = prepare(sheet(), spellLineWhat(key, 'damage', 0, slot), await srd(key));
    expect(prepared).toMatchObject({ type: 'damage', subject: { kind: 'damage' } });
    expect(prepared.action).toEqual({ label: 'Fireball' });
    expect(rollText(prepared)).toBe(text);
  });

  it('rola os dados do espaço: Bola de Fogo no 4º, 9d6 que somam o que caiu', async () => {
    const spell = await srd(FIREBALL_2014);
    const prepared = prepare(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 0, 4), spell);
    const result = evaluatePrepared(prepared, 'normal', faceSource(1, 2, 3, 4, 5, 6, 1, 2, 3));
    expect(result.total).toBe(27);
    expect(result.parts).toHaveLength(1);
  });

  it('espaço abaixo do nível da magia, ou acima do 9: spell-slot-invalid', async () => {
    const spell = await srd(FIREBALL_2014);
    for (const slot of [0, 1, 2]) {
      expect(
        refused(() => prepare(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 0, slot), spell)),
      ).toBe('spell-slot-invalid');
    }
  });

  it('cada linha cresce por si: Tempestade Glacial de 2024 no 6º, concussão 4d10 e frio 4d6', async () => {
    const spell = await srd(ICE_STORM);
    expect(rollText(prepare(sheet(), spellLineWhat(ICE_STORM, 'damage', 0, 6), spell))).toBe(
      '4d10',
    );
    expect(rollText(prepare(sheet(), spellLineWhat(ICE_STORM, 'damage', 1, 6), spell))).toBe('4d6');
  });

  it('Mísseis Mágicos: um dardo por rolagem, 1d4+1, o número já na fórmula', async () => {
    const spell = await srd(MAGIC_MISSILE);
    expect(rollText(prepare(sheet(), spellLineWhat(MAGIC_MISSILE, 'damage', 0, 3), spell))).toBe(
      '1d4+1',
    );
  });
});

describe('truque pelo nível do personagem (SRD 5.2.1 p. 25)', () => {
  it.each([
    [1, '1d10'],
    [4, '1d10'],
    [5, '2d10'],
    [11, '3d10'],
    [17, '4d10'],
    [20, '4d10'],
  ])('Raio de Fogo no nível %i: %s', async (level, text) => {
    const spell = await srd(FIRE_BOLT);
    expect(
      rollText(prepare(sheet({ level }), spellLineWhat(FIRE_BOLT, 'damage', 0, 0), spell)),
    ).toBe(text);
  });

  it('truque não leva espaço: qualquer outro nível é recusado', async () => {
    const spell = await srd(FIRE_BOLT);
    expect(refused(() => prepare(sheet(), spellLineWhat(FIRE_BOLT, 'damage', 0, 1), spell))).toBe(
      'spell-slot-invalid',
    );
  });
});

describe('cura, com o modificador do atributo de conjuração (addAbility)', () => {
  it('Curar Ferimentos de 2014 no 1º: 1d8 + SAB do clérigo, o atributo como parte com nome', async () => {
    const cleric = sheet({ class: 'Cleric' });
    const prepared = prepare(
      cleric,
      spellLineWhat(CURE_2014, 'healing', 0, 1),
      await srd(CURE_2014),
    );
    expect(rollText(prepared)).toBe('1d8+3');
    const result = evaluatePrepared(prepared, 'normal', faceSource(5));
    expect(result.total).toBe(8);
    expect(result.parts.at(-1)).toMatchObject({
      kind: 'tag',
      tag: 'WIS',
      label: 'attributes.WIS',
      value: 3,
    });
  });

  it('Curar Ferimentos de 2024 no 3º: 6d8 + o atributo, uma vez só', async () => {
    const cleric = sheet({ class: 'Cleric', edition: '2024' });
    const prepared = prepare(
      cleric,
      spellLineWhat(CURE_2024, 'healing', 0, 3),
      await srd(CURE_2024),
    );
    expect(rollText(prepared)).toBe('6d8+3');
  });

  it('Cura Completa: 70, +10 por espaço acima do 6º, sem dado nenhum', async () => {
    const prepared = prepare(sheet(), spellLineWhat(HEAL, 'healing', 0, 8), await srd(HEAL));
    expect(rollText(prepared)).toBe('90');
    expect(evaluatePrepared(prepared, 'normal').total).toBe(90);
  });

  it('o atributo é o da ficha: o salvo vence o da classe', async () => {
    const spell = await srd(CURE_2014);
    const what = spellLineWhat(CURE_2014, 'healing', 0, 1);
    expect(
      rollText(prepare(sheet({ class: 'Cleric', spellcastingAbility: 'CHA' }), what, spell)),
    ).toBe('1d8');
  });

  it('sem atributo de conjuração, a linha que soma o atributo não rola; a que não soma, sim', async () => {
    const fighter = sheet({ class: 'Fighter' });
    const cure = await srd(CURE_2014);
    expect(refused(() => prepare(fighter, spellLineWhat(CURE_2014, 'healing', 0, 1), cure))).toBe(
      'no-spellcasting-ability',
    );
    // A manual attack alone gives no ability to add either
    const manual = sheet({ class: 'Fighter', spellAttackBonus: 7 });
    expect(refused(() => prepare(manual, spellLineWhat(CURE_2014, 'healing', 0, 1), cure))).toBe(
      'no-spellcasting-ability',
    );
    const fireball = await srd(FIREBALL_2014);
    expect(rollText(prepare(fighter, spellLineWhat(FIREBALL_2014, 'damage', 0, 3), fireball))).toBe(
      '8d6',
    );
  });
});

describe('crítico: só no dano de uma magia de ataque (SRD 5.1 p. 96, SRD 5.2.1 p. 16)', () => {
  it('Raio Guiador: o crítico dobra os dados, não o que é somado', async () => {
    const prepared = prepare(
      sheet(),
      spellLineWhat(GUIDING_BOLT, 'damage', 0, 2),
      await srd(GUIDING_BOLT),
    );
    expect(prepared.noCritical).toBeUndefined();
    expect(rollText(prepared, { critical: true })).toBe('10d6');
    const result = evaluatePrepared(prepared, 'critical', faceSource(...Array(10).fill(1)));
    expect(result.total).toBe(10);
  });

  it.each([
    ['salvaguarda (Bola de Fogo)', FIREBALL_2014, 'damage', 3],
    ['cura (Curar Ferimentos)', CURE_2014, 'healing', 1],
    ['dardos que sempre acertam (Mísseis Mágicos)', MAGIC_MISSILE, 'damage', 1],
  ] as const)(
    '%s não tem crítico: recusado como modo que não serve',
    async (_, key, kind, slot) => {
      const prepared = prepare(
        sheet({ class: 'Cleric' }),
        spellLineWhat(key, kind, 0, slot),
        await srd(key),
      );
      expect(prepared.noCritical).toBe(true);
      expect(() => evaluatePrepared(prepared, 'critical')).toThrow(DiceError);
      expect(() => evaluatePrepared(prepared, 'critical')).toThrow(/mode-not-allowed/);
      expect(evaluatePrepared(prepared, 'normal').type).toBe('damage');
    },
  );
});

describe('cura numa magia com ataque (homebrew): nem assim é crítica', () => {
  it('o crítico vale só para o dano', () => {
    const spell: RollSpell = {
      key: 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000002',
      name: 'Life Leech',
      level: 1,
      prepared: true,
      mechanics: {
        attack: 'melee',
        effects: [
          { kind: 'damage', damageType: 'necrotic', formula: '2d6' },
          { kind: 'healing', formula: '1d6' },
        ],
      },
    };
    expect(
      prepare(sheet(), spellLineWhat(spell.key, 'damage', 0, 1), spell).noCritical,
    ).toBeUndefined();
    expect(prepare(sheet(), spellLineWhat(spell.key, 'healing', 1, 1), spell).noCritical).toBe(
      true,
    );
  });
});

describe('o que não rola', () => {
  it('magia sem mecânica (Escudo): o dano não existe, só o ataque, como antes', async () => {
    const shield = await srd(SHIELD);
    expect(shield.mechanics).toBeUndefined();
    expect(refused(() => prepare(sheet(), spellLineWhat(SHIELD, 'damage', 0, 1), shield))).toBe(
      'spell-no-mechanics',
    );
    expect(prepare(sheet(), `spell:${SHIELD}:attack`, shield).type).toBe('attack');
  });

  it('linha que não existe, ou de outro tipo: spell-no-mechanics', async () => {
    const fireball = await srd(FIREBALL_2014);
    expect(
      refused(() => prepare(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 1, 3), fireball)),
    ).toBe('spell-no-mechanics');
    expect(
      refused(() => prepare(sheet(), spellLineWhat(FIREBALL_2014, 'healing', 0, 3), fireball)),
    ).toBe('spell-no-mechanics');
  });

  it('homebrew estragada não rola, nem com um bloco: spell-data-invalid', async () => {
    const broken = { ...(await srd(FIREBALL_2014)), invalid: true };
    expect(
      refused(() => prepare(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 0, 3), broken)),
    ).toBe('spell-data-invalid');
  });

  it('magia que a ficha não tem: spell-not-known', () => {
    expect(
      refused(() =>
        sheetRoll(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 0, 3), {
          classes,
          spells: () => null,
        }),
      ),
    ).toBe('spell-not-known');
  });

  it('não preparada, numa classe que prepara: rola com o aviso, como o ataque', async () => {
    const spell = await srd(FIREBALL_2014, false);
    expect(prepare(sheet(), spellLineWhat(FIREBALL_2014, 'damage', 0, 3), spell).warnings).toEqual([
      { code: 'spell-not-prepared' },
    ]);
  });
});

describe('níveis de espaço oferecidos', () => {
  it('os níveis da ficha a partir do da magia, em ordem e sem repetir', () => {
    expect(castLevels(1, [3, 1, 2, 3])).toEqual([1, 2, 3]);
    expect(castLevels(3, [1, 2, 5, 3])).toEqual([3, 5]);
    expect(castLevels(8, [9, 8])).toEqual([8, 9]);
  });

  it('sem nenhum espaço que sirva: do nível da magia ao 9 (rolar não gasta: R400)', () => {
    expect(castLevels(7, [])).toEqual([7, 8, 9]);
    expect(castLevels(3, [1, 2])).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(castLevels(9, [])).toEqual([9]);
  });

  it('truque, ou nível que não é de magia: nenhum espaço', () => {
    expect(castLevels(0, [1, 2])).toEqual([]);
    expect(castLevels(10, [])).toEqual([]);
    expect(castLevels(1.5, [2])).toEqual([]);
  });

  it('níveis estragados da ficha ficam fora', () => {
    expect(castLevels(1, [0, 10, 2.5, Number.NaN, 4])).toEqual([4]);
  });
});

describe('o espaço de Pacto do bruxo (SRD 5.1 p. 47, SRD 5.2.1 p. 71)', () => {
  const pact = (over: Partial<Parameters<typeof rollSheetOf>[0]>) => {
    const warlock = sheet({ class: 'Warlock', ...over });
    return pactSlotLevel(warlock, sheetRules(warlock, classes));
  };

  it.each(['2014', '2024'] as const)('%s: nível 1 no 1, 3 no 5, 5 do 9 em diante', (edition) => {
    expect(pact({ edition, level: 1 })).toBe(1);
    expect(pact({ edition, level: 5 })).toBe(3);
    expect(pact({ edition, level: 9 })).toBe(5);
    expect(pact({ edition, level: 20 })).toBe(5);
  });

  it('quem não é bruxo, a ficha sem edição e a multiclasse no texto: nenhum', () => {
    expect(pactSlotLevel(sheet(), sheetRules(sheet(), classes))).toBeNull();
    expect(pact({ edition: undefined })).toBeNull();
    expect(pact({ class: 'Bruxo/Mago' })).toBeNull();
  });

  it('o bruxo no 5 conjura Bênção de Pacto no 3: o espaço do pacto está entre os oferecidos', () => {
    expect(castLevels(1, [pact({ level: 5 }) ?? 0])).toEqual([3]);
  });
});
