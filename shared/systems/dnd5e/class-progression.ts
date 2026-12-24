import { getModifier } from './calculations';
import { stepValue } from './class-resources';
import type {
  ClassFeature,
  ClassNumberTable,
  ClassResource,
  ClassSpellcasting,
} from './content/class.schema';
import type { Edition } from './content/editions';
import type { AttributeKey } from './types';

/*
 * What a class gives at a level, from its content: spell slots, spell counts and the numbers of
 * its table. Pure rules: nothing here reads or writes a sheet. Which editions' sheets follow each
 * one is in `CLASS_AUTOMATION`.
 */

/**
 * Slots of a full caster by class level (rows) and spell level, 1st first (SRD 5.1 class tables;
 * the SRD 5.2 ones are the same, checked by the importer).
 */
const FULL_CASTER_SLOTS: readonly (readonly number[])[] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

const MAX_LEVEL = 20;

/**
 * The spell slots of a class level, by spell level: `[4, 2]` is four 1st-level and two 2nd-level
 * slots. Empty when there are none. A half caster has none at level 1 and then follows the full
 * caster's table at half its level, rounded up. Pact Magic is not in this table (`pactMagic`).
 */
export function slotMaximums(progression: ClassSpellcasting['progression'], level: number) {
  const classLevel = Math.min(Math.trunc(level), MAX_LEVEL);
  if (progression === 'pact' || classLevel < 1) return [];
  if (progression === 'full') return [...FULL_CASTER_SLOTS[classLevel - 1]];
  if (progression === 'half' && classLevel < 2) return [];
  return [...FULL_CASTER_SLOTS[Math.ceil(classLevel / 2) - 1]];
}

/** Pact Magic at a class level: how many slots, all of the same spell level. Null before it is gained. */
export function pactMagic(
  resources: Pick<ClassResource, 'unit' | 'max' | 'spellLevel'>[],
  level: number,
): { slots: number; spellLevel: number } | null {
  const pact = resources.find((resource) => resource.unit === 'spell-slots');
  if (!pact || pact.max.type !== 'steps' || !pact.spellLevel) return null;
  const slots = stepValue(pact.max.steps, level)?.value;
  const spellLevel = stepValue(pact.spellLevel, level)?.value;
  return slots && spellLevel ? { slots, spellLevel } : null;
}

export interface SpellCounts {
  /** Cantrips known; 0 when the class has none. */
  cantrips: number;
  /** Spells known, for a class that learns a fixed number; null for one that prepares. */
  known: number | null;
  /** Spells it can prepare; null for a class that knows a fixed number, or before it casts. */
  prepared: number | null;
  /** Wizard: spells the book holds from levelling alone (copied ones come on top). */
  spellbook: number | null;
}

/**
 * Whether the class already casts at this level: the feature comes with the first slots, so a 2014
 * paladin or ranger has none of it at level 1.
 */
export function castsAtLevel(
  { progression }: Pick<ClassSpellcasting, 'progression'>,
  level: number,
): boolean {
  return progression === 'pact' || slotMaximums(progression, level).length > 0;
}

/** How many cantrips and spells a class has at a level. Informational: nothing blocks on them. */
export function spellCounts(
  spellcasting: ClassSpellcasting,
  level: number,
  attributes: Record<AttributeKey, number>,
): SpellCounts {
  const { ability, cantrips, spellsKnown, prepared, spellbook } = spellcasting;
  const casts = castsAtLevel(spellcasting, level);
  return {
    cantrips: (cantrips && stepValue(cantrips, level)?.value) ?? 0,
    known: spellsKnown ? (stepValue(spellsKnown, level)?.value ?? 0) : null,
    prepared:
      prepared && casts
        ? 'byLevel' in prepared
          ? (stepValue(prepared.byLevel, level)?.value ?? 0)
          : Math.max(
              1,
              getModifier(attributes[ability]) + Math.floor(level / prepared.levelDivisor),
            )
        : null,
    spellbook:
      spellbook && level >= 1 ? spellbook.initial + spellbook.perLevel * (level - 1) : null,
  };
}

/** A number of the class table at a level (see `ClassNumberTable` for what it means); null before it is gained. */
export function tableValue(table: Pick<ClassNumberTable, 'values'>, level: number): number | null {
  return stepValue(table.values, level)?.value ?? null;
}

/** A feature that adds half the proficiency bonus to ability checks made without it. */
export interface HalfProficiency {
  rounding: 'down' | 'up';
  /**
   * `any-check`: any ability check that doesn't add the bonus yet (skill, plain ability, tool,
   * initiative). `skill-check`: only a check that uses a skill proficiency the character lacks.
   */
  appliesTo: 'any-check' | 'skill-check';
  /** Only checks of these abilities; every ability when absent. */
  abilities?: readonly AttributeKey[];
}

/**
 * The half proficiency rules of each edition, by feature id (rolls design, section 4):
 * Jack of All Trades (bard) in both, with a narrower reach in 2024, and Remarkable Athlete
 * (Champion) only in 2014; in 2024 that feature gives advantage instead.
 */
const HALF_PROFICIENCY_FEATURES: Record<Edition, Record<string, HalfProficiency>> = {
  '2014': {
    'jack-of-all-trades': { rounding: 'down', appliesTo: 'any-check' },
    'remarkable-athlete': {
      rounding: 'up',
      appliesTo: 'any-check',
      abilities: ['STR', 'DEX', 'CON'],
    },
  },
  '2024': {
    'jack-of-all-trades': { rounding: 'down', appliesTo: 'skill-check' },
  },
};

/**
 * Every half proficiency rule a character with these features (class and subclass) has at a level
 * in an edition, with its id. When more than one could apply to a check, the check takes the
 * largest: they never add up.
 */
export function halfProficiencyAt(
  features: readonly Pick<ClassFeature, 'id' | 'level'>[],
  level: number,
  edition: Edition,
): (HalfProficiency & { id: string })[] {
  const rules = HALF_PROFICIENCY_FEATURES[edition];
  return features
    .filter((f) => f.level <= level && Object.hasOwn(rules, f.id))
    .map((f) => ({ id: f.id, ...rules[f.id] }));
}
