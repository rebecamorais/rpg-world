import { srdClass } from '@tests/helpers/class-content';
import { describe, expect, it } from 'vitest';

import { TOOL_KIND_ITEMS } from './class-choices';
import type { ClassLevel } from './class-levels';
import { classesOf } from './class-levels';
import { CLASS_IDS, type ClassId } from './class-match';
import { SKILL_KEYS } from './constants';
import type { Edition } from './content/editions';
import { multiclassDefaults, proficiencySources, sheetChoices } from './multiclass-proficiencies';
import { effectiveProficiencies } from './proficiencies';

const ATTRS = { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 };

/** The sources of a sheet with these classes, the initial one first. */
const sourcesOf = (edition: Edition | undefined, ...levels: [ClassId | 'custom', number][]) =>
  proficiencySources(
    edition,
    classesOf({
      level: levels.reduce((sum, [, level]) => sum + level, 0),
      classLevels: levels.map(([classId, level]) => ({ classId, level }) as ClassLevel),
    }).map(({ classId, level }) => ({
      content: classId ? srdClass(edition ?? '2014', classId) : null,
      level,
      subclassId: null,
    })),
    ATTRS,
  );
const idsOf = (edition: Edition, ...levels: [ClassId | 'custom', number][]) => {
  const shown = effectiveProficiencies(undefined, { classes: sourcesOf(edition, ...levels) });
  return Object.fromEntries(
    Object.entries(shown).map(([kind, list]) => [kind, list.map((p) => p.id)]),
  );
};

describe('proficiências de uma classe que não é a inicial', () => {
  // SRD 5.1 p. 57; SRD 5.2.1, "As a Multiclass Character" of each class
  it.each([
    ['2014', 'barbarian', 'shield | simple martial | '],
    ['2014', 'bard', 'light |  | '],
    ['2014', 'cleric', 'light medium shield |  | '],
    ['2014', 'druid', 'light medium shield |  | '],
    ['2014', 'fighter', 'light medium shield | simple martial | '],
    ['2014', 'monk', ' | simple shortsword | '],
    ['2014', 'paladin', 'light medium shield | simple martial | '],
    ['2014', 'ranger', 'light medium shield | simple martial | '],
    ['2014', 'rogue', 'light |  | thieves-tools'],
    ['2014', 'sorcerer', ' |  | '],
    ['2014', 'warlock', 'light | simple | '],
    ['2014', 'wizard', ' |  | '],
    ['2024', 'barbarian', 'shield | martial | '],
    ['2024', 'bard', 'light |  | '],
    ['2024', 'cleric', 'light medium shield |  | '],
    ['2024', 'druid', 'light shield |  | '],
    ['2024', 'fighter', 'light medium shield | martial | '],
    ['2024', 'monk', ' |  | '],
    ['2024', 'paladin', 'light medium shield | martial | '],
    ['2024', 'ranger', 'light medium shield | martial | '],
    ['2024', 'rogue', 'light |  | thieves-tools'],
    ['2024', 'sorcerer', ' |  | '],
    ['2024', 'warlock', 'light |  | '],
    ['2024', 'wizard', ' |  | '],
  ] as const)('%s, %s: %s', (edition, classId, expected) => {
    const given = multiclassDefaults(edition, srdClass(edition, classId))!;
    expect([given.armor, given.weapons, given.tools].map((ids) => ids.join(' ')).join(' | ')).toBe(
      expected,
    );
  });

  it.each(['2014', '2024'] as const)('%s: nunca dá o que a classe inteira não tem', (edition) => {
    for (const classId of CLASS_IDS) {
      const content = srdClass(edition, classId);
      const given = multiclassDefaults(edition, content)!;
      const { armor, weapons, tools } = content.proficiencies;
      expect(armor, classId).toEqual(expect.arrayContaining(given.armor));
      expect(weapons, classId).toEqual(expect.arrayContaining(given.weapons));
      expect(tools, classId).toEqual(expect.arrayContaining(given.tools));
      for (const choice of given.choices.filter(({ kind }) => kind === 'tools')) {
        for (const kind of choice.from) expect(TOOL_KIND_ITEMS).toHaveProperty(kind);
      }
    }
  });

  it.each(['2014', '2024'] as const)(
    '%s: escolhas do Bardo, do Patrulheiro e do Ladino',
    (edition) => {
      const choices = CLASS_IDS.flatMap(
        (classId) => multiclassDefaults(edition, srdClass(edition, classId))!.choices,
      );
      expect(choices.map(({ key, count }) => [key, count])).toEqual([
        [`${edition}/bard/multiclass-skills`, 1],
        [`${edition}/bard/multiclass-tools`, 1],
        [`${edition}/ranger/multiclass-skills`, 1],
        [`${edition}/rogue/multiclass-skills`, 1],
      ]);
      // "One skill of your choice"
      expect([...choices[0].from].sort()).toEqual([...SKILL_KEYS].sort());
    },
  );

  it('a inicial dá tudo e a outra só o da multiclasse: a ordem das classes importa', () => {
    expect(idsOf('2014', ['wizard', 5], ['fighter', 1])).toMatchObject({
      armor: ['light', 'medium', 'shield'],
    });
    expect(idsOf('2014', ['fighter', 1], ['wizard', 5])).toMatchObject({
      armor: ['light', 'medium', 'heavy', 'shield'],
      weapons: ['simple', 'martial'],
    });
  });

  it('as características de cada classe dão o idioma dela', () => {
    expect(idsOf('2014', ['rogue', 1], ['druid', 1]).languages).toEqual([
      'thieves-cant',
      'druidic',
    ]);
  });

  it('com a inicial escrita pela pessoa, a outra dá o dela; sem edição, nenhuma dá', () => {
    expect(idsOf('2014', ['custom', 3], ['cleric', 1]).armor).toEqual([
      'light',
      'medium',
      'shield',
    ]);
    expect(sourcesOf(undefined, ['fighter', 1], ['cleric', 1]).map((s) => s.defaults)).toEqual([
      null,
      null,
    ]);
  });

  it('o instrumento escolhido conta pela chave da multiclasse, não pela da classe inicial', () => {
    const classes = sourcesOf('2014', ['fighter', 1], ['bard', 1]);
    expect(sheetChoices(classes).map(({ key }) => key)).toEqual([
      '2014/fighter/skills',
      '2014/bard/multiclass-skills',
      '2014/bard/multiclass-tools',
    ]);
    const { tools } = effectiveProficiencies(undefined, {
      classes,
      classChoices: {
        '2014/bard/tools': ['flute'],
        '2014/bard/multiclass-tools': ['lute', 'drum'],
      },
    });
    expect(tools.map(({ id }) => id)).toEqual(['lute']);
  });
});
