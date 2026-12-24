import { getModifier } from './calculations';
import { type ClassSheet, classesOf, separateLevels } from './class-levels';
import type { ClassContent } from './class-resources';
import { ATTRIBUTE_KEYS } from './constants';
import type { Edition } from './content/editions';
import {
  type HitDice,
  type HitDicePool,
  type HitDie,
  type LegacyHitDice,
  hitDicePools,
  readHitDice,
} from './hit-dice';
import { followsClass, followsClassDefaults } from './sheet-values';
import type { AttributeKey } from './types';

/*
 * What the class gives a sheet, and what the sheet shows once the player's own changes are on top
 * (docs/class-sheet-map.md, "Contrato de valores"). The class default is computed here and never
 * stored. The sheet, the server and the demo all read through this file, so the rule lives once.
 */

/** Something the class lets the player pick at level 1. */
interface ClassChoiceDefault {
  /**
   * Stable across languages: `<edition>/<class>/<choice>`, e.g. `2014/bard/skills`. What was
   * picked or dismissed for one class is never counted for another.
   */
  key: string;
  kind: 'skills' | 'tools';
  count: number;
  /** Skill keys, or the kinds of tool (`musical-instrument`, `artisan-tools`). */
  from: string[];
}

/** What a level 1 character of the class starts with, by id. */
export interface ClassDefaults {
  hitDie: HitDie;
  /** Level 1: the die's maximum plus the Constitution modifier, at least 1. */
  hpMax: number;
  savingThrows: AttributeKey[];
  armor: string[];
  weapons: string[];
  /** Martial weapons with any of these properties, on top of `weapons` (SRD 5.2 only). */
  martialWeaponsWithProperty?: string[];
  tools: string[];
  /** The class's casting ability. Nothing reads it yet; spell rules still follow 2014 only. */
  spellcastingAbility?: AttributeKey;
  choices: ClassChoiceDefault[];
}

/**
 * The two things every checked edition gets from the class: the hit die and the saving throws.
 * Read from the content of the sheet's own edition (SRD 5.1 or 5.2), never from the other one,
 * even where the two books agree.
 */
export type ClassBasics = Partial<Pick<ClassDefaults, 'hitDie' | 'savingThrows'>>;

/**
 * The class's hit die and saving throws for a sheet, each only if its edition has that part
 * (`CLASS_AUTOMATION`). Null when the sheet follows no class: no edition, a class that is not one
 * of the SRD's (`content` is null), or content of another edition.
 */
export function classBasics(
  edition: Edition | undefined,
  content: Pick<ClassContent, 'edition' | 'hitDie' | 'proficiencies'> | null,
): ClassBasics | null {
  if (!content || !edition || content.edition !== edition) return null;
  const basics: ClassBasics = {
    ...(followsClass('hitDie', edition) && { hitDie: `d${content.hitDie}` as const }),
    ...(followsClass('savingThrows', edition) && {
      savingThrows: [...content.proficiencies.savingThrows],
    }),
  };
  return Object.keys(basics).length > 0 ? basics : null;
}

type DefaultsContent = Pick<
  ClassContent,
  'classId' | 'edition' | 'hitDie' | 'proficiencies' | 'spellcasting'
>;

/**
 * Everything the class gives at level 1, from the book of the sheet's edition (2014 and 2024 since
 * #178), or null when the sheet has no edition, its class is not one of the SRD's (`content` is
 * null for those) or the content is of the other edition.
 */
export function classDefaults(
  edition: Edition | undefined,
  content: DefaultsContent | null,
  attributes: Record<AttributeKey, number>,
): ClassDefaults | null {
  if (!content || !followsClassDefaults(edition) || content.edition !== edition) return null;
  const { classId, hitDie, proficiencies, spellcasting } = content;
  const { skills, toolChoice, martialWeaponsWithProperty } = proficiencies;
  const key = (choice: string) => `${content.edition}/${classId}/${choice}`;

  return {
    hitDie: `d${hitDie}`,
    hpMax: Math.max(1, hitDie + getModifier(attributes.CON)),
    savingThrows: [...proficiencies.savingThrows],
    armor: [...proficiencies.armor],
    weapons: [...proficiencies.weapons],
    ...(martialWeaponsWithProperty && { martialWeaponsWithProperty }),
    tools: [...proficiencies.tools],
    ...(spellcasting && { spellcastingAbility: spellcasting.ability }),
    choices: [
      { key: key('skills'), kind: 'skills', count: skills.count, from: [...skills.from] },
      ...(toolChoice
        ? [
            {
              key: key('tools'),
              kind: 'tools' as const,
              count: toolChoice.count,
              from: [...toolChoice.from],
            },
          ]
        : []),
    ],
  };
}

/** What the sheet stores: only the saving throws the player set by hand, on or off. */
export type SavedSavingThrows = Partial<Record<AttributeKey, boolean>>;

export interface EffectiveSavingThrow {
  /** What the sheet shows and rolls with. */
  proficient: boolean;
  /** `inherit`: nothing stored, the class decides. `manual`: the player set it, and it wins. */
  source: 'inherit' | 'manual';
  /** What the class gives; false when the sheet does not follow a class. */
  classDefault: boolean;
}

/**
 * Saving throw proficiency by ability: the value the player stored when there is one, else what
 * the class gives. A stored `false` is a choice (the class's proficiency turned off), not the
 * same as nothing stored. Without a class to follow, nothing stored is not proficient.
 */
export function effectiveSavingThrows(
  saved: SavedSavingThrows | undefined,
  defaults: Pick<ClassBasics, 'savingThrows'> | null,
): Record<AttributeKey, EffectiveSavingThrow> {
  return Object.fromEntries(
    ATTRIBUTE_KEYS.map((key) => {
      const classDefault = defaults?.savingThrows?.includes(key) ?? false;
      const stored = saved?.[key];
      const manual = typeof stored === 'boolean';
      return [
        key,
        {
          proficient: manual ? stored : classDefault,
          source: manual ? 'manual' : 'inherit',
          classDefault,
        },
      ];
    }),
  ) as Record<AttributeKey, EffectiveSavingThrow>;
}

export interface EffectiveHitDie {
  die: HitDie;
  /** `inherit`: no die stored, the class decides. `manual`: the player set it, and it wins. */
  source: 'inherit' | 'manual';
  /** What the class gives; null when the sheet does not follow a class. */
  classDefault: HitDie | null;
}

/** What a sheet with no die of its own and no class to follow shows. */
const FALLBACK_HIT_DIE: HitDie = 'd8';

/**
 * The sheet's hit die: the one the player stored when there is one, else the class's, else a d8.
 * Only the die: how many were spent is a state of its own (`hitDiceRemaining`) and never changes
 * with where the die comes from.
 */
export function effectiveHitDie(
  hitDice: HitDice | LegacyHitDice | undefined | null,
  defaults: Pick<ClassBasics, 'hitDie'> | null,
): EffectiveHitDie {
  const stored = readHitDice(hitDice, 0).die;
  const classDefault = defaults?.hitDie ?? null;
  return {
    die: stored ?? classDefault ?? FALLBACK_HIT_DIE,
    source: stored ? 'manual' : 'inherit',
    classDefault,
  };
}

/**
 * The sheet's hit dice by type. One pool of the sheet's die at its level, unless the levels are
 * apart: then each class has its own die, and the die set by hand is the initial class's. A class
 * the player wrote uses that same die, having none of its own. While a class of the book isn't known
 * (loading, failed, or a sheet with no edition) it stays one pool, which saves only the total.
 * `contents` are the classes' (`classesOf`), in order.
 */
export function sheetHitDicePools(
  sheet: ClassSheet & { edition?: Edition; hitDice?: HitDice | LegacyHitDice },
  contents: readonly (Parameters<typeof classBasics>[1] | undefined)[],
): HitDicePool[] {
  const basics = contents.map((content) => classBasics(sheet.edition, content ?? null));
  const { die: mainDie } = effectiveHitDie(sheet.hitDice, basics[0] ?? null);
  const single = [{ die: mainDie, total: sheet.level }];
  if (!separateLevels(sheet)) return single;

  const classes = classesOf(sheet);
  if (classes.some(({ classId }, i) => classId && !basics[i]?.hitDie)) return single;
  return hitDicePools(
    classes.map(({ level }, i) => ({ die: (i > 0 && basics[i]?.hitDie) || mainDie, level })),
  );
}
