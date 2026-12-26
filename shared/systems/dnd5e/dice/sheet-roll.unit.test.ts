import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { evaluate } from '@shared/dice/roll';

import type { WeaponItem } from '../actions/generated-actions';
import type { SavedAction } from '../actions/saved-actions';
import type { ClassId } from '../class-match';
import type { AttributeKey } from '../types';
import { attackBonus, battleActions, damageText } from './action-roll';
import {
  type RollSheet,
  SheetRollError,
  checkDisplay,
  rollSheetOf,
  sheetRoll,
  sheetRules,
} from './sheet-roll';

const classes = getClassCatalog();

const DAGGER: WeaponItem = {
  key: 'dnd5e:srd-5.2:item:dagger',
  id: 'dagger',
  damage: { dice: '1d4', type: 'piercing' },
  versatile: null,
  properties: ['F', 'L', 'T'],
};
const LONGSWORD: WeaponItem = {
  key: 'dnd5e:srd-5.2:item:longsword',
  id: 'longsword',
  damage: { dice: '1d8', type: 'slashing' },
  versatile: '1d10',
  properties: ['V'],
};
const GREATSWORD_2014: WeaponItem = {
  key: 'dnd5e:srd-5.1:item:greatsword',
  id: 'greatsword',
  damage: { dice: '2d6', type: 'slashing' },
  versatile: null,
  properties: ['H', '2H'],
};
const GREATSWORD: WeaponItem = { ...GREATSWORD_2014, key: 'dnd5e:srd-5.2:item:greatsword' };
const LONGBOW: WeaponItem = {
  key: 'dnd5e:srd-5.2:item:longbow',
  id: 'longbow',
  damage: { dice: '1d8', type: 'piercing' },
  versatile: null,
  properties: ['A', 'H', '2H'],
};
const GREATCLUB: WeaponItem = {
  key: 'dnd5e:srd-5.1:item:greatclub',
  id: 'greatclub',
  damage: { dice: '1d8', type: 'bludgeoning' },
  versatile: null,
  properties: ['2H'],
};
const QUARTERSTAFF: WeaponItem = {
  key: 'dnd5e:srd-5.2:item:quarterstaff',
  id: 'quarterstaff',
  damage: { dice: '1d6', type: 'bludgeoning' },
  versatile: '1d8',
  properties: ['V'],
};
/** An equipped item that is not a weapon (no damage), e.g. a trinket a saved action names. */
const TRINKET: WeaponItem = {
  key: 'dnd5e:srd-5.2:item:trinket',
  id: 'trinket',
  damage: null,
  versatile: null,
  properties: [],
};
const CATALOG = new Map(
  [DAGGER, LONGSWORD, GREATSWORD_2014, GREATSWORD, LONGBOW, GREATCLUB, QUARTERSTAFF, TRINKET].map(
    (item) => [item.key, item],
  ),
);
const items = (ref: string) => CATALOG.get(ref) ?? null;

const sheet = (over: Partial<Parameters<typeof rollSheetOf>[0]> = {}): RollSheet =>
  rollSheetOf({
    edition: '2024',
    level: 1,
    class: '',
    attributes: { STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 8, CHA: 10 },
    savingThrowProficiencies: {},
    skills: {},
    initiative: 0,
    ...over,
  });

const equipped = (...refs: string[]) => refs.map((ref) => ({ ref, equipped: true }));

const prepare = (rollSheet: RollSheet, what: string, stacks = equipped(DAGGER.key)) =>
  sheetRoll(rollSheet, what, { classes, stacks, items });

const roll = (
  rollSheet: RollSheet,
  what: string,
  {
    faces = [10],
    mode = 'normal',
    stacks = equipped(DAGGER.key),
  }: {
    faces?: number[];
    mode?: 'normal' | 'critical';
    stacks?: { ref: string; equipped: boolean }[];
  } = {},
) => {
  const prepared = prepare(rollSheet, what, stacks);
  return {
    prepared,
    result: evaluate(prepared.formula, {
      type: prepared.type,
      mode,
      resolve: prepared.resolve,
      random: faceSource(...faces),
      ...(prepared.critThreshold && { critThreshold: prepared.critThreshold }),
    }),
  };
};

const tags = (result: ReturnType<typeof roll>['result']) =>
  result.parts.flatMap((part) => (part.kind === 'tag' ? [`${part.tag} ${part.value}`] : []));

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof SheetRollError) return error.code;
    throw error;
  }
  return 'no error';
};

const dagger = `action:gen:${DAGGER.key}:melee`;
const fighter = { class: 'fighter', level: 3 };

describe('sheetRoll: ações', () => {
  it('acerto da adaga com proficiência: d20 + PROF + o maior de FOR e DES (acuidade, F13)', () => {
    const { prepared, result } = roll(sheet(fighter), `${dagger}:attack`);
    expect(prepared.type).toBe('attack');
    expect(prepared.what).toBe(`${dagger}:attack`);
    expect(tags(result)).toEqual(['PROF 2', 'DEX 3']);
    expect(prepared.warnings).toEqual([]);
  });

  it.each(['2014', '2024'] as const)(
    'monge %s: o bordão rola com DES (Artes Marciais); outra classe, com FOR',
    (edition) => {
      const staff = `action:gen:${QUARTERSTAFF.key}:melee:attack`;
      const stacks = equipped(QUARTERSTAFF.key);
      const monk = roll(sheet({ edition, class: 'Monge' }), staff, { stacks });
      expect(tags(monk.result)).toEqual(['PROF 2', 'DEX 3']);
      const other = roll(sheet({ edition, class: 'fighter' }), staff, { stacks });
      expect(tags(other.result)).toEqual(['PROF 2', 'STR 0']);
    },
  );

  // SRD 5.1 and 5.2.1, Martial Arts: a level 1 Monk feature, so any Monk level gives it
  it.each(['2014', '2024'] as const)(
    '%s: Monge como segunda classe também tem Artes Marciais; sem Monge entre as classes, não',
    (edition) => {
      const staff = `action:gen:${QUARTERSTAFF.key}:melee:attack`;
      const tagsOf = (...classLevels: { classId: ClassId; level: number }[]) => {
        const multiclass = sheet({
          edition,
          class: classLevels.map(({ classId }) => classId).join(' / '),
          level: 4,
          classLevels,
        });
        return tags(roll(multiclass, staff, { stacks: equipped(QUARTERSTAFF.key) }).result);
      };
      const fighter3 = { classId: 'fighter', level: 3 } as const;
      expect(tagsOf(fighter3, { classId: 'monk', level: 1 })).toEqual(['PROF 2', 'DEX 3']);
      expect(tagsOf(fighter3, { classId: 'wizard', level: 1 })).toEqual(['PROF 2', 'STR 0']);
    },
  );

  // docs/INDEX.md: a sheet without edition follows 2014, where a Two-Handed club isn't a monk weapon
  it('monge sem edição segue 2014: DES no bordão, FOR na clava grande', () => {
    const attackOf = (edition: '2024' | undefined, { key }: WeaponItem) => {
      const what = `action:gen:${key}:melee:attack`;
      return tags(
        roll(sheet({ edition, class: 'Monge' }), what, { stacks: equipped(key) }).result,
      ).at(-1);
    };
    expect(attackOf(undefined, QUARTERSTAFF)).toBe('DEX 3');
    expect(attackOf(undefined, GREATCLUB)).toBe('STR 0');
    expect(attackOf('2024', GREATCLUB)).toBe('DEX 3');
  });

  it('sem proficiência: sem PROF e com o aviso', () => {
    const { prepared, result } = roll(sheet(), `${dagger}:attack`);
    expect(tags(result)).toEqual(['DEX 3']);
    expect(prepared.warnings).toEqual([{ code: 'weapon-not-proficient' }]);
  });

  it('arma mágica: o bônus soma sem sintonização e vira aviso com ela, no acerto e no dano', () => {
    const magic = (fields: Partial<WeaponItem>) => {
      const item = { ...DAGGER, ...fields };
      const sources = { stacks: equipped(item.key), items: () => item };
      const rules = sheetRules(sheet(fighter), classes);
      const [action] = battleActions(sheet(fighter), rules, sources);
      return {
        attack: attackBonus(sheet(fighter), action, rules, sources),
        damage: damageText(sheet(fighter), `${dagger}:damage:0`, rules, sources),
        warnings: ['attack', 'damage:0'].map(
          (rolled) =>
            sheetRoll(sheet(fighter), `${dagger}:${rolled}`, { classes, ...sources }).warnings,
        ),
      };
    };
    expect(magic({ weaponBonus: 1 })).toEqual({ attack: 6, damage: '1d4+4', warnings: [[], []] });
    const warning = { code: 'weapon-bonus-not-applied', bonus: 2 };
    expect(magic({ weaponBonus: 2, attunement: true })).toEqual({
      attack: 5,
      damage: '1d4+3',
      warnings: [[warning], [warning]],
    });
  });

  it('attackBonus é o que a rolagem soma ao dado', () => {
    const sources = { stacks: equipped(DAGGER.key), items };
    for (const s of [sheet(fighter), sheet()]) {
      const rules = sheetRules(s, classes);
      const action = battleActions(s, rules, sources).find((a) => `action:${a.id}` === dagger)!;
      const { result } = roll(s, `${dagger}:attack`, { faces: [10] });
      expect(attackBonus(s, action, rules, sources)).toBe(result.total - 10);
    }
  });

  it('attackBonus de uma ação sem acerto é null, para a Batalha não mostrar número', () => {
    const burn: SavedAction = {
      id: 'burn',
      name: 'Queimar',
      damage: [{ v: 1, formula: '1d6', type: 'fire' }],
    };
    const s = sheet({ actions: [burn] });
    const rules = sheetRules(s, classes);
    const sources = { stacks: [], items };
    const [action] = battleActions(s, rules, sources);
    expect(action.id).toBe('burn');
    expect(attackBonus(s, action, rules, sources)).toBeNull();
  });

  it('damageText: os dados e o que a ficha soma; no crítico, só os dados dobram', () => {
    const line = `${dagger}:damage:0`;
    const textOf = (dex: number, critical = false) => {
      const s = sheet({ attributes: { STR: 1, DEX: dex, CON: 10, INT: 10, WIS: 10, CHA: 10 } });
      const sources = { stacks: equipped(DAGGER.key), items };
      return damageText(s, line, sheetRules(s, classes), sources, { critical });
    };
    expect(textOf(16)).toBe('1d4+3');
    expect(textOf(16, true)).toBe('2d4+3');
    expect(textOf(10)).toBe('1d4');
    expect(textOf(8)).toBe('1d4−1');
  });

  it('damageText de uma fórmula salva: vários dados, subtração e sem dado nenhum', () => {
    const textOf = (formula: string) => {
      const saved: SavedAction = {
        id: 'text',
        name: 'Text',
        damage: [{ v: 1, formula, type: 'fire' }],
      };
      const s = sheet({ ...fighter, actions: [saved] });
      const sources = { stacks: [], items };
      return damageText(s, 'action:text:damage:0', sheetRules(s, classes), sources);
    };
    expect(textOf('2d6 + 1d8 + 1')).toBe('2d6+1d8+1');
    expect(textOf('2d6 - 1d4 - 3')).toBe('2d6−1d4−3');
    expect(textOf('-1d4 + 2d6')).toBe('−1d4+2d6');
    expect(textOf('1 + DEX')).toBe('4');
    expect(textOf('1 - 3')).toBe('−2');
  });

  it('acuidade escolhe na hora: com FOR maior, FOR', () => {
    const strong = sheet({ ...fighter, attributes: { ...sheet().attributes, STR: 18 } });
    expect(tags(roll(strong, `${dagger}:attack`).result)).toEqual(['PROF 2', 'STR 4']);
  });

  it('dano: linha 0 e a versátil na linha 1; linha que não existe é desconhecida', () => {
    const sword = `action:gen:${LONGSWORD.key}:melee`;
    const stacks = equipped(LONGSWORD.key);
    const one = roll(sheet(fighter), `${sword}:damage:0`, { faces: [5], stacks });
    expect(one.prepared.type).toBe('damage');
    expect(one.result.total).toBe(5);
    const two = roll(sheet(fighter), `${sword}:damage:1`, { faces: [9], stacks });
    expect(two.result.parts[0]).toMatchObject({ faces: 10 });
    expect(codeOf(() => prepare(sheet(fighter), `${sword}:damage:2`, stacks))).toBe('unknown-roll');
  });

  it('crítico no dano dobra só os dados', () => {
    const { result } = roll(sheet(fighter), `${dagger}:damage:0`, {
      faces: [2, 3],
      mode: 'critical',
    });
    expect(result.parts[0]).toMatchObject({ count: 2, rolls: [2, 3] });
    expect(result.total).toBe(2 + 3 + 3);
  });

  it('ação salva com fórmula própria rola só a fórmula escrita', () => {
    const saved: SavedAction = {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Golpe certeiro',
      itemRef: DAGGER.key,
      attack: { v: 1, formula: '1d20 + 5', ability: 'STR' },
      damage: [{ v: 1, formula: '2d4 + 1', type: 'piercing' }],
    };
    const { prepared, result } = roll(
      sheet({ ...fighter, actions: [saved] }),
      `action:${saved.id}:attack`,
    );
    expect(result.total).toBe(15);
    expect(prepared.action).toEqual({ label: 'Golpe certeiro', itemRef: DAGGER.key });
  });

  it('o rótulo da ação gerada não vem de lugar nenhum: o cliente monta o nome gerado', () => {
    expect(prepare(sheet(fighter), `${dagger}:attack`).action).toEqual({});
  });

  it('Campeão nível 3: faixa 19 nas geradas e na salva com arma; a faixa vai na resposta', () => {
    const champion = sheet({ ...fighter, subclass: 'Champion' });
    const attack = roll(champion, `${dagger}:attack`, { faces: [19] });
    expect(attack.prepared.critThreshold).toBe(19);
    expect(attack.prepared.critRange).toEqual({ from: 19, rule: 'improved-critical' });
    expect(attack.result.markers?.critical).toBe(true);
    const saved: SavedAction = {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'Estocada',
      itemRef: DAGGER.key,
      attack: { v: 1, formula: '1d20 + 4' },
    };
    const withSaved = sheet({ ...fighter, subclass: 'Champion', actions: [saved] });
    expect(prepare(withSaved, `action:${saved.id}:attack`).critThreshold).toBe(19);
  });

  it('Campeão 2014 nível 15: Crítico Superior, 18', () => {
    const champion = sheet({ ...fighter, level: 15, edition: '2014', subclass: 'Champion' });
    expect(prepare(champion, `${dagger}:attack`).critRange).toEqual({
      from: 18,
      rule: 'superior-critical',
    });
  });

  it('salva sem item numa ficha de Campeão: faixa 20 e o aviso; marcada desarmada: faixa 19', () => {
    const punch: SavedAction = {
      id: '00000000-0000-4000-8000-000000000003',
      name: 'Soco',
      attack: { v: 1, formula: '1d20 + PROF + STR' },
    };
    const champion = sheet({ ...fighter, subclass: 'Champion', actions: [punch] });
    const plain = prepare(champion, `action:${punch.id}:attack`);
    expect(plain.critThreshold).toBeUndefined();
    expect(plain.warnings).toEqual([{ code: 'crit-range-not-applied', from: 19 }]);
    for (const edition of ['2014', '2024'] as const) {
      const unarmed = sheet({
        ...fighter,
        edition,
        subclass: 'Champion',
        actions: [{ ...punch, unarmed: true }],
      });
      const marked = prepare(unarmed, `action:${punch.id}:attack`);
      expect(marked.critThreshold).toBe(19);
      expect(marked.warnings).toEqual([]);
    }
  });

  it('pesada em 2014: aviso só para criatura Pequena', () => {
    const stacks = equipped(GREATSWORD_2014.key);
    const what = `action:gen:${GREATSWORD_2014.key}:melee:attack`;
    const human = sheet({ ...fighter, edition: '2014', race: 'Humano' });
    expect(prepare(human, what, stacks).warnings).toEqual([]);
    const gnome = sheet({ ...fighter, edition: '2014', race: 'Gnomo' });
    expect(prepare(gnome, what, stacks).warnings).toEqual([
      { code: 'weapon-property-not-applied', property: 'H' },
    ]);
  });

  it('pesada em 2024: corpo a corpo com FOR abaixo de 13, à distância com DES abaixo de 13', () => {
    const melee = `action:gen:${GREATSWORD.key}:melee:attack`;
    const ranged = `action:gen:${LONGBOW.key}:ranged:attack`;
    const stacks = equipped(GREATSWORD.key, LONGBOW.key);
    const weak = sheet({ ...fighter, attributes: { ...sheet().attributes, STR: 12, DEX: 16 } });
    expect(prepare(weak, melee, stacks).warnings).toEqual([
      { code: 'weapon-property-not-applied', property: 'H' },
    ]);
    expect(prepare(weak, ranged, stacks).warnings).toEqual([]);
    const clumsy = sheet({ ...fighter, attributes: { ...sheet().attributes, STR: 13, DEX: 12 } });
    expect(prepare(clumsy, melee, stacks).warnings).toEqual([]);
    expect(prepare(clumsy, ranged, stacks).warnings).toEqual([
      { code: 'weapon-property-not-applied', property: 'H' },
    ]);
  });

  it('pesada em 2024: uma homebrew vale pelo tipo que diz ser, na ação gerada e na salva', () => {
    const key = 'dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b';
    const strong = sheet({ ...fighter, attributes: { ...sheet().attributes, STR: 16, DEX: 10 } });
    const saved: SavedAction = {
      id: '00000000-0000-4000-8000-000000000006',
      name: 'Pedrada',
      itemRef: key,
      attack: { v: 1, formula: '1d20 + STR' },
    };
    const warned = (weaponKind: 'melee' | 'ranged' | undefined, id: string) => {
      const boulder: WeaponItem = {
        key,
        id: key.split(':')[3],
        damage: { dice: '2d8', type: 'bludgeoning' },
        versatile: null,
        properties: ['H', 'T'],
        weaponCategory: 'martial',
        weaponKind,
      };
      return (
        sheetRoll({ ...strong, actions: [saved] }, `action:${id}:attack`, {
          classes,
          stacks: equipped(key),
          items: () => boulder,
        }).warnings.length > 0
      );
    };
    expect(warned('ranged', `gen:${key}:ranged`)).toBe(true);
    expect(warned('ranged', saved.id)).toBe(true);
    for (const id of [`gen:${key}:melee`, `gen:${key}:thrown`, saved.id]) {
      expect(warned('melee', id), id).toBe(false);
      expect(warned(undefined, id), id).toBe(false);
    }
  });

  it('o dano não tem aviso de propriedade nem de proficiência', () => {
    const weak = sheet({ attributes: { ...sheet().attributes, STR: 8 } });
    const what = `action:gen:${GREATSWORD.key}:melee:damage:0`;
    expect(prepare(weak, what, equipped(GREATSWORD.key)).warnings).toEqual([]);
  });

  it('id na ficha mas fora da Batalha: item não equipado; id que não existe: desconhecido', () => {
    const notEquipped = [{ ref: DAGGER.key, equipped: false }];
    expect(codeOf(() => prepare(sheet(), `${dagger}:attack`, notEquipped))).toBe(
      'item-not-equipped',
    );
    // Another character's dagger: the id is well formed, the item exists, but not on this sheet
    expect(codeOf(() => prepare(sheet(), `${dagger}:attack`, []))).toBe('item-not-equipped');
    const hidden = sheet({ hiddenActions: [`gen:${DAGGER.key}:melee`] });
    expect(codeOf(() => prepare(hidden, `${dagger}:attack`))).toBe('item-not-equipped');
    const saved: SavedAction = {
      id: '00000000-0000-4000-8000-000000000004',
      name: 'Com a espada guardada',
      itemRef: LONGSWORD.key,
      attack: { v: 1, formula: '1d20 + 3' },
    };
    expect(codeOf(() => prepare(sheet({ actions: [saved] }), `action:${saved.id}:attack`))).toBe(
      'item-not-equipped',
    );
    expect(codeOf(() => prepare(sheet(), `action:${crypto.randomUUID()}:attack`))).toBe(
      'unknown-roll',
    );
    expect(codeOf(() => prepare(sheet(), 'action:gen:dnd5e:srd-5.2:item:nope:melee:attack'))).toBe(
      'unknown-roll',
    );
    expect(codeOf(() => prepare(sheet(), `${dagger}:swing`))).toBe('unknown-roll');
    // Equipped, but the weapon doesn't attack that way (anymore): equipping it wouldn't help
    const lost = `action:gen:${DAGGER.key}:ranged:attack`;
    expect(codeOf(() => prepare(sheet(), lost))).toBe('unknown-roll');
    expect(codeOf(() => prepare(sheet(), lost, notEquipped))).toBe('item-not-equipped');
  });

  it('o motivo olha só para a ação e a arma pedidas, não para as outras da ficha', () => {
    const other: SavedAction = {
      id: '00000000-0000-4000-8000-000000000006',
      name: 'Outra ação',
      itemRef: LONGSWORD.key,
      attack: { v: 1, formula: '1d20 + 3' },
    };
    const withOther = sheet({ actions: [other] });
    expect(codeOf(() => prepare(withOther, `action:${crypto.randomUUID()}:attack`))).toBe(
      'unknown-roll',
    );
    // A weapon nobody carries and the catalog doesn't know, next to another one put away
    const unknown = 'action:gen:dnd5e:srd-5.2:item:nope:melee:attack';
    const putAway = [{ ref: DAGGER.key, equipped: false }];
    expect(codeOf(() => prepare(sheet(), unknown, putAway))).toBe('unknown-roll');
  });

  it('duas pilhas da mesma arma: uma equipada basta para a forma perdida ser desconhecida', () => {
    const stacks = [
      { ref: DAGGER.key, equipped: true },
      { ref: DAGGER.key, equipped: false },
    ];
    const lost = `action:gen:${DAGGER.key}:ranged:attack`;
    expect(codeOf(() => prepare(sheet(), lost, stacks))).toBe('unknown-roll');
  });

  it('ação sem acerto: rolar o acerto é desconhecido', () => {
    const fireball: SavedAction = {
      id: '00000000-0000-4000-8000-000000000005',
      name: 'Dano extra',
      damage: [{ v: 1, formula: '1d6', type: 'fire' }],
    };
    expect(
      codeOf(() => prepare(sheet({ actions: [fireball] }), `action:${fireball.id}:attack`)),
    ).toBe('unknown-roll');
  });
});

describe('rollSheetOf', () => {
  // A new sheet's DTO only has the scores someone set; the entity reads the rest as 10
  it('um atributo que falta vale 10, como na entidade do servidor', () => {
    const partial = sheet({ attributes: { DEX: 16 } as Record<AttributeKey, number> });
    expect(partial.attributes).toEqual({ STR: 10, DEX: 16, CON: 10, INT: 10, WIS: 10, CHA: 10 });
    expect(roll(partial, 'check:STR').result.total).toBe(10);
    expect(roll(partial, 'skill:stealth').result.total).toBe(13);
  });
});

describe('checkDisplay', () => {
  it('um `what` que não é teste, salvaguarda nem perícia é desconhecido', () => {
    for (const what of ['check:LUCK', 'free:1d20', `${dagger}:attack`]) {
      expect(codeOf(() => checkDisplay(sheet(), what, { classes }))).toBe('unknown-roll');
    }
    expect(checkDisplay(sheet(), 'save:DEX', { classes })).toEqual({ total: 3 });
  });
});

const HEAVY = [{ code: 'weapon-property-not-applied', property: 'H' }];
const hasProf = (prepared: ReturnType<typeof prepare>) =>
  prepared.formula.terms.some((t) => t.kind === 'tag' && t.tag === 'PROF');

// SRD 5.1 p. 147, Heavy: "Small creatures have disadvantage on attack rolls with heavy weapons"
describe('sheetRoll: Heavy in 2014', () => {
  const what = `action:gen:${GREATSWORD_2014.key}:melee:attack`;
  const stacks = equipped(GREATSWORD_2014.key);

  it.each(['Gnome', 'Gnoma', 'Halfling', 'Rock Gnome', 'Halfling Pés-Leves'])(
    '%s is Small: warning',
    (race) => {
      const small = sheet({ ...fighter, edition: '2014', race });
      expect(prepare(small, what, stacks).warnings).toEqual(HEAVY);
    },
  );

  // docs/INDEX.md: a sheet without edition follows 2014
  it('a sheet without edition follows the 2014 rule', () => {
    const { edition: _, ...noEdition } = sheet({ ...fighter, race: 'Halfling' });
    const strong = { ...noEdition, attributes: { ...noEdition.attributes, STR: 18 } };
    expect(prepare(strong as RollSheet, what, stacks).warnings).toContainEqual(HEAVY[0]);
  });
});

describe('sheetRoll: Heavy in 2024 on a saved action linked to its weapon', () => {
  const longbowShot: SavedAction = {
    id: '00000000-0000-4000-8000-0000000000a1',
    name: 'Tiro',
    itemRef: LONGBOW.key,
    attack: { v: 1, formula: '1d20 + DEX' },
  };
  const greatswordSwing: SavedAction = {
    id: '00000000-0000-4000-8000-0000000000a2',
    name: 'Golpe',
    itemRef: GREATSWORD.key,
    attack: { v: 1, formula: '1d20 + STR' },
  };
  const stacks = equipped(LONGBOW.key, GREATSWORD.key);
  const at = (STR: number, DEX: number) =>
    sheet({
      ...fighter,
      actions: [longbowShot, greatswordSwing],
      attributes: { STR, DEX, CON: 10, INT: 10, WIS: 10, CHA: 10 },
    });

  it('a ranged weapon (ammunition) reads DEX, a melee weapon reads STR', () => {
    expect(prepare(at(16, 12), `action:${longbowShot.id}:attack`, stacks).warnings).toEqual(HEAVY);
    expect(prepare(at(16, 12), `action:${greatswordSwing.id}:attack`, stacks).warnings).toEqual([]);
    expect(prepare(at(12, 16), `action:${longbowShot.id}:attack`, stacks).warnings).toEqual([]);
    expect(prepare(at(12, 16), `action:${greatswordSwing.id}:attack`, stacks).warnings).toEqual(
      HEAVY,
    );
  });
});

describe('sheetRoll: critical range only for Champions and only on weapon attacks', () => {
  it('a non-Champion weapon attack has no critThreshold and no critRange', () => {
    const prepared = prepare(sheet(fighter), `${dagger}:attack`);
    expect(prepared).not.toHaveProperty('critThreshold');
    expect(prepared).not.toHaveProperty('critRange');
  });

  it('a non-Champion saved action without a weapon: no warning', () => {
    const punch: SavedAction = {
      id: '00000000-0000-4000-8000-0000000000b1',
      name: 'Soco',
      attack: { v: 1, formula: '1d20 + STR' },
    };
    const prepared = prepare(sheet({ ...fighter, actions: [punch] }), `action:${punch.id}:attack`);
    expect(prepared.warnings).toEqual([]);
  });

  it('a Champion saved action linked to an equipped non-weapon item: range 20 and the warning', () => {
    const wave: SavedAction = {
      id: '00000000-0000-4000-8000-0000000000b2',
      name: 'Bugiganga',
      itemRef: TRINKET.key,
      attack: { v: 1, formula: '1d20 + 2' },
    };
    const champion = sheet({ ...fighter, subclass: 'Champion', actions: [wave] });
    const prepared = prepare(champion, `action:${wave.id}:attack`, equipped(TRINKET.key));
    expect(prepared.critThreshold).toBeUndefined();
    expect(prepared.warnings).toEqual([{ code: 'crit-range-not-applied', from: 19 }]);
  });
});

describe('sheetRoll: weapon proficiency the player changed', () => {
  it('a fighter with "simple" turned off: the dagger attack has no PROF and warns', () => {
    const off = sheet({
      class: 'fighter',
      level: 1,
      proficiencies: { weapons: { off: ['simple'] } },
    });
    const prepared = prepare(off, `${dagger}:attack`);
    expect(hasProf(prepared)).toBe(false);
    expect(prepared.warnings).toContainEqual({ code: 'weapon-not-proficient' });
  });

  it('a wizard who added "martial": the greatsword attack adds PROF', () => {
    const added = sheet({
      class: 'wizard',
      level: 1,
      attributes: { STR: 16, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
      proficiencies: { weapons: { added: ['martial'] } },
    });
    const what = `action:gen:${GREATSWORD.key}:melee:attack`;
    expect(hasProf(prepare(added, what, equipped(GREATSWORD.key)))).toBe(true);
  });
});

describe('sheetRoll: the route input `what` is matched whole', () => {
  it.each([
    'save:STRX',
    'xsave:STR',
    'check:DEX ',
    'skill:stealth!',
    'my-skill:stealth',
    `${dagger}:attackX`,
    `x${dagger}:attack`,
  ])('%j is unknown-roll', (what) => {
    expect(codeOf(() => prepare(sheet(), what))).toBe('unknown-roll');
  });

  it('the damage line of a saved action with only an attack is unknown-roll', () => {
    const onlyAttack: SavedAction = {
      id: '00000000-0000-4000-8000-0000000000c1',
      name: 'Só acerto',
      attack: { v: 1, formula: '1d20 + 3' },
    };
    expect(
      codeOf(() => prepare(sheet({ actions: [onlyAttack] }), `action:${onlyAttack.id}:damage:0`)),
    ).toBe('unknown-roll');
  });

  it('segunda classe: o Mago 5 / Guerreiro 1 soma PROF na espada longa, o Guerreiro/Mago não perde', () => {
    const profOf = (...classIds: string[]) => {
      const multiclass = sheet({
        class: classIds.join(' / '),
        level: 6,
        classLevels: classIds.map((classId, i) => ({ classId, level: i ? 1 : 5 })),
      } as never);
      const { formula } = prepare(
        multiclass,
        `action:gen:${LONGSWORD.key}:melee:attack`,
        equipped(LONGSWORD.key),
      );
      return formula.terms.some((term) => term.kind === 'tag' && term.tag === 'PROF');
    };
    expect(profOf('wizard', 'fighter')).toBe(true);
    expect(profOf('fighter', 'wizard')).toBe(true);
    // The 2024 Cleric gives no martial weapons, initial or not
    expect(profOf('wizard', 'cleric')).toBe(false);
  });
});
