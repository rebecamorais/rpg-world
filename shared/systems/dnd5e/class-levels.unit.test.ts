import { srdClass } from '@tests/helpers/class-content';
import { describe, expect, it } from 'vitest';

import {
  buildResourceBoxes,
  listSheetBoxes,
  matchSubclass,
} from '@shared/systems/dnd5e/class-resources';

import {
  type ClassLevel,
  classLevelsText,
  classesOf,
  isMulticlass,
  levelsDiffer,
  mainClassOf,
  missingPrerequisites,
  suggestLevels,
  totalLevel,
} from './class-levels';
import { CLASS_IDS, type ClassId } from './class-match';
import { EDITIONS } from './content/editions';
import { critThreshold } from './dice/attack-rules';
import { type RollSheetSource, checkDisplay, rollSheetOf, sheetRules } from './dice/sheet-roll';
import { pactSlotsOf } from './pact-slots';

const CUSTOM = 'custom:0193c0de-0000-7000-8000-000000000000' as const;
const scores = { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 };
const classes = { resources: (edition: '2014' | '2024', id: string) => srdClass(edition, id) };
const at = (classId: ClassLevel['classId'], level: number, rest = {}): ClassLevel => ({
  classId,
  level,
  ...rest,
});

const source = (edition: '2014' | '2024', classLevels: ClassLevel[]): RollSheetSource => ({
  edition,
  level: totalLevel(classLevels),
  class: classLevelsText(classLevels, (id) => id),
  classLevels,
  attributes: scores,
  savingThrowProficiencies: {},
  skills: { STEALTH: { isProficient: true } },
  initiative: 0,
});
const rulesOf = (edition: '2014' | '2024', levels: ClassLevel[]) =>
  sheetRules(rollSheetOf(source(edition, levels)), classes);
const hasFeature = (rules: ReturnType<typeof rulesOf>, id: string) =>
  rules.rules.features.some((feature) => feature.id === id);

describe('classesOf', () => {
  it('sem os níveis separados é uma classe só, a primeira, no nível da ficha', () => {
    expect(classesOf({ class: 'Ladino/Mago', level: 11, subclass: 'x' })).toEqual([
      { classId: 'rogue', level: 11, subclass: 'x' },
    ]);
    expect(classesOf({ class: 'Artífice', level: 3 })).toEqual([{ classId: null, level: 3 }]);
  });

  it('separados, cada uma no seu; a de fora do SRD não dá regra nenhuma', () => {
    const classLevels = [at('rogue', 1), at(CUSTOM, 4, { name: 'Artífice' })];
    const sheet = { class: 'x', level: 5, classLevels };
    expect(classesOf(sheet)).toEqual([
      { classId: 'rogue', level: 1 },
      { classId: null, level: 4 },
    ]);
    expect(mainClassOf(sheet).classId).toBe('rogue');
    expect(isMulticlass(sheet)).toBe(true);
  });

  it('um dado estragado no banco é lido como ficha de uma classe', () => {
    const damaged = [
      {},
      [],
      [at('rogue', 2)],
      'x',
      [null, at('rogue', 2)],
      [at('rogue', 2), { classId: 'wizard', level: 'x' }],
    ] as never[];
    for (const classLevels of damaged) {
      expect(classesOf({ class: 'wizard', level: 2, classLevels })).toEqual([
        { classId: 'wizard', level: 2 },
      ]);
    }
    expect(classesOf({ class: 7, level: 2 })).toEqual([{ classId: null, level: 2 }]);
  });

  it('avisa quando a soma e o nível da ficha não batem', () => {
    const classLevels = [at('rogue', 1), at('wizard', 4)];
    expect(levelsDiffer({ level: 5, classLevels })).toBe(false);
    expect(levelsDiffer({ level: 6, classLevels })).toBe(true);
    expect(levelsDiffer({ level: 6 })).toBe(false);
  });
});

describe('missingPrerequisites', () => {
  it('diz só o que falta, e o Guerreiro aceita Força ou Destreza', () => {
    expect(missingPrerequisites('monk', { ...scores, DEX: 13 })).toEqual([['WIS']]);
    expect(missingPrerequisites('monk', { ...scores, DEX: 13, WIS: 14 })).toEqual([]);
    expect(missingPrerequisites('fighter', { ...scores, DEX: 13 })).toEqual([]);
    expect(missingPrerequisites('fighter', { ...scores, DEX: 12, STR: 12 })).toEqual([
      ['STR', 'DEX'],
    ]);
  });

  it('a Habilidade Primária do SRD 5.2 pede os mesmos atributos', () => {
    for (const classId of CLASS_IDS) expect(missingPrerequisites(classId, {})).not.toEqual([]);
  });
});

describe('suggestLevels', () => {
  it.each([
    ['Ladino 3/Mago 5', 8, [3, 5]],
    // The numbers don't add up to the sheet's level: not used
    ['Ladino 3/Mago 5', 9, [8, 1]],
    ['Ladino/Mago', 11, [10, 1]],
    ['Mago 5 Ladino', 6, [5, 1]],
    ['Ladino/Mago', 1, [1, 1]],
  ])('%s no nível %i', (text, level, levels) => {
    expect(suggestLevels({ class: text, level }).map((entry) => entry.level)).toEqual(levels);
  });
});

it('sugere no máximo o que a janela aceita', () => {
  const text = 'Bardo/Clérigo/Druida/Guerreiro/Monge/Ladino/Mago';
  expect(suggestLevels({ class: text, level: 20 })).toHaveLength(6);
});

describe('classLevelsText', () => {
  it('escreve as classes com o nível, e um nome que o app não reconhece sai pelo id', () => {
    const levels = [at('rogue', 3), at('wizard', 5), at(CUSTOM, 1, { name: 'Artífice' })];
    const labels: Partial<Record<ClassId, string>> = { rogue: 'Ladino', wizard: 'Trollkarl' };
    expect(classLevelsText(levels, (id) => labels[id]!)).toBe('Ladino 3 / Wizard 5 / Artífice 1');
  });

  it('cabe no campo da classe', () => {
    const name = 'x'.repeat(90);
    const levels = [at(CUSTOM, 1, { name }), at('wizard', 5)];
    expect(classLevelsText(levels, (id) => id).length).toBeLessThanOrEqual(100);
  });
});

describe('características pelo nível de cada classe', () => {
  it.each(['2014', '2024'] as const)(
    'Ladino 1 / Mago 10 não tem Talento Confiável (%s)',
    (edition) => {
      expect(
        hasFeature(rulesOf(edition, [at('rogue', 1), at('wizard', 10)]), 'reliable-talent'),
      ).toBe(false);
      expect(
        hasFeature(rulesOf(edition, [at('wizard', 1), at('rogue', 11)]), 'reliable-talent'),
      ).toBe(true);
    },
  );

  it('o bônus de proficiência é do nível total: Guerreiro 3 / Ladino 2 tem +3', () => {
    const sheet = rollSheetOf(source('2014', [at('fighter', 3), at('rogue', 2)]));
    expect(checkDisplay(sheet, 'skill:stealth', { classes }).total).toBe(3);
  });

  it('a faixa de crítico do Campeão é do nível de Guerreiro, e vem da segunda classe também', () => {
    // The helper's classes come without the subclass
    const champion = {
      ...srdClass('2014', 'fighter'),
      subclassFeatures: [{ id: 'champion', level: 3, name: 'Improved Critical' }],
      subclass: { id: 'champion', names: ['Champion'], resources: [] },
    };
    const lookup = {
      resources: (edition: '2014' | '2024', id: string) =>
        id === 'fighter' ? champion : srdClass(edition, id),
    };
    const crit = (fighter: number) => {
      const levels = [at('wizard', 10), at('fighter', fighter, { subclass: 'Champion' })];
      const { rules } = sheetRules(rollSheetOf(source('2014', levels)), lookup);
      return critThreshold({ level: rules.level, features: rules.features });
    };
    expect(crit(2)).toBe(20);
    expect(crit(3)).toBe(19);
  });

  it('salvaguardas só da classe inicial', () => {
    const { saves } = rulesOf('2014', [at('rogue', 1), at('wizard', 10)]);
    const proficient = Object.entries(saves).flatMap(([key, save]) =>
      save.proficient ? [key] : [],
    );
    expect(proficient.sort()).toEqual(['DEX', 'INT']);
    const wizardFirst = rulesOf('2014', [at('wizard', 10), at('rogue', 1)]).saves;
    expect(wizardFirst.WIS.proficient).toBe(true);
    expect(wizardFirst.DEX.proficient).toBe(false);
  });

  it('nenhuma classe dá característica acima do nível dela, em nenhum par de classes', () => {
    for (const edition of EDITIONS) {
      for (const first of CLASS_IDS) {
        const second = CLASS_IDS[(CLASS_IDS.indexOf(first) + 1) % CLASS_IDS.length];
        for (const level of [1, 5, 10, 19]) {
          const { rules } = rulesOf(edition, [at(first, level), at(second, 20 - level)]);
          const expected =
            srdClass(edition, first).features.filter((f) => f.level <= level).length +
            srdClass(edition, second).features.filter((f) => f.level <= 20 - level).length;
          expect(rules.features).toHaveLength(expected);
        }
      }
    }
  });

  it('o bruxo com outra classe fora do SRD tem os espaços de pacto pelo nível de bruxo, não o total', () => {
    const classLevels = [at('warlock', 3), at(CUSTOM, 8, { name: 'Artífice' })];
    const sheet = { class: 'Bruxo 3 / Artífice 8', edition: '2014' as const, level: 11 };
    const content = srdClass('2014', 'warlock');
    expect(pactSlotsOf(sheet, content)).not.toBeNull();
    expect(pactSlotsOf({ ...sheet, classLevels }, content)).toMatchObject({
      max: 2,
      spellLevel: 2,
    });
  });
});

describe('listSheetBoxes', () => {
  const boxesOf = (edition: '2014' | '2024', levels: ClassLevel[], state = {}) =>
    listSheetBoxes(
      classesOf({ class: '', level: totalLevel(levels), classLevels: levels }).map((own) => {
        const content = own.classId ? srdClass(edition, own.classId) : null;
        return {
          content,
          level: own.level,
          subclassId: content && matchSubclass(content, own.subclass),
        };
      }),
      { edition, attributes: scores, state },
    );
  const maxOf = (boxes: ReturnType<typeof boxesOf>, key: string) =>
    boxes.find((box) => box.key === key)?.max;

  it('cada recurso no nível da própria classe, e as caixinhas próprias uma vez só', () => {
    const own = { name: 'Amuleto', max: 3, recovery: [], source: 'item' as const };
    const boxes = boxesOf('2014', [at('barbarian', 3), at('monk', 5)], {
      [CUSTOM]: { used: 1, custom: own },
    });
    expect(maxOf(boxes, 'class:barbarian:rage')).toBe(3);
    expect(maxOf(boxes, 'class:monk:ki')).toBe(5);
    expect(boxes.filter((box) => box.key === CUSTOM)).toHaveLength(1);
  });

  it('Canalizar Divindade em 2014 não soma: Clérigo 6 / Paladino 4 tem dois usos (SRD 5.1)', () => {
    const channels = (edition: '2014' | '2024', levels: ClassLevel[]) =>
      boxesOf(edition, levels).filter((box) => box.key.endsWith(':channel-divinity'));
    for (const levels of [
      [at('cleric', 6), at('paladin', 4)],
      [at('paladin', 4), at('cleric', 6)],
    ]) {
      expect(channels('2014', levels).map(({ key, max }) => [key, max])).toEqual([
        ['class:cleric:channel-divinity', 2],
      ]);
    }
    // As many uses in both: the initial class's box, which is the one the sheet had first
    for (const [first, second] of [
      ['cleric', 'paladin'],
      ['paladin', 'cleric'],
    ] as const) {
      expect(channels('2014', [at(first, 3), at(second, 3)]).map(({ key }) => key)).toEqual([
        `class:${first}:channel-divinity`,
      ]);
    }
    expect(channels('2024', [at('cleric', 6), at('paladin', 4)])).toHaveLength(2);
  });

  it('com uma classe só é igual a antes, nas 12 classes, 20 níveis e 2 edições', () => {
    for (const edition of EDITIONS) {
      for (const classId of CLASS_IDS) {
        const content = srdClass(edition, classId);
        for (let level = 1; level <= 20; level++) {
          const one = { content, level, subclassId: content.subclass.id };
          const common = { attributes: scores, state: undefined };
          expect(
            listSheetBoxes([one], { edition, ...common }).map(
              ({ hidden: _, base: __, ...box }) => box,
            ),
          ).toEqual(buildResourceBoxes({ ...one, ...common }));
        }
      }
    }
  });
});
