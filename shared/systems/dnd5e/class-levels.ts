import { CLASS_IDS, type ClassId, matchClassId, matchClassIds, normalizeName } from './class-match';
import type { AttributeKey } from './types';

/*
 * The classes of a sheet and the level in each (MULTI-D1). A sheet has one class field, in free
 * text, and one level; a multiclass one may also keep `classLevels`, which the player fills in.
 * Every reader of a class feature asks here, so a Rogue 1 / Wizard 10 never gets what a Rogue 11 has.
 */

/** A class the player wrote, outside the SRD: it counts for the total level and gives nothing. */
type CustomClassId = `custom:${string}`;
export const CUSTOM_CLASS_ID = /^custom:[0-9a-f-]{36}$/;

/** One class of a sheet with its levels apart. The first of the list is the initial class. */
export interface ClassLevel {
  classId: ClassId | CustomClassId;
  /** Only a custom class has one. */
  name?: string;
  level: number;
  subclass?: string;
}

/** Fewer than two is a sheet of one class: its levels are the sheet's. */
export const MIN_CLASSES = 2;
/** Twelve classes exist; past this no table plays, and the class text would not fit its field. */
export const MAX_CLASSES = 6;
export const MAX_LEVEL = 20;
/** Same limit as the sheet's class field. */
const MAX_CLASS_TEXT = 100;

/** What says a sheet's classes. `class` and `classLevels` may come damaged from the database. */
export interface ClassSheet {
  class?: unknown;
  level: number;
  subclass?: string;
  classLevels?: ClassLevel[];
}

/** A class as the rules read it: no SRD class (a custom one, or none named) is null. */
export interface SheetClass {
  classId: ClassId | null;
  level: number;
  subclass?: string;
}

const SRD_CLASSES = new Set<string>(CLASS_IDS);
const srdClass = (id: string): ClassId | null => (SRD_CLASSES.has(id) ? (id as ClassId) : null);
const textOf = (value: unknown) => (typeof value === 'string' ? value : null);

const isClassLevel = (entry: unknown): entry is ClassLevel => {
  const { classId, level } = (entry ?? {}) as Partial<ClassLevel>;
  return typeof classId === 'string' && Number.isInteger(level);
};

/**
 * The levels the player set apart, or null on a sheet that has one level for everything. A damaged
 * list is read as none, so the sheet still opens.
 */
export function separateLevels({ classLevels }: Pick<ClassSheet, 'classLevels'>) {
  return Array.isArray(classLevels) &&
    classLevels.length >= MIN_CLASSES &&
    classLevels.every(isClassLevel)
    ? classLevels
    : null;
}

/**
 * The sheet's classes, the initial one first. Without levels apart it is one: the first class the
 * text names, at the sheet's level, as the sheet always worked.
 */
export function classesOf(sheet: ClassSheet): [SheetClass, ...SheetClass[]] {
  const levels = separateLevels(sheet);
  if (!levels) {
    const { level, subclass } = sheet;
    return [{ classId: matchClassId(textOf(sheet.class)), level, ...(subclass && { subclass }) }];
  }
  return levels.map(({ classId, level, subclass }) => ({
    classId: srdClass(classId),
    level,
    ...(subclass && { subclass }),
  })) as [SheetClass, ...SheetClass[]];
}

/** The initial class: whose saving throws, hit die and starting proficiencies the sheet has. */
export const mainClassOf = (sheet: ClassSheet): SheetClass => classesOf(sheet)[0];

/** More than one class, with the levels apart or only in the text ("Mago/Clérigo"). */
export const isMulticlass = (sheet: ClassSheet): boolean =>
  separateLevels(sheet) !== null || matchClassIds(textOf(sheet.class)).length > 1;

const PREREQUISITE_SCORE = 13;
/**
 * The abilities each class asks for, 13 in each, to be one of several. SRD 5.1, "Multiclassing
 * Prerequisites" (p. 56); SRD 5.2.1 asks for 13 in the primary ability of every class, the same
 * ones. The inner lists are alternatives: only the Fighter has them.
 */
const PREREQUISITES: Record<ClassId, AttributeKey[][]> = {
  barbarian: [['STR']],
  bard: [['CHA']],
  cleric: [['WIS']],
  druid: [['WIS']],
  fighter: [['STR', 'DEX']],
  monk: [['DEX'], ['WIS']],
  paladin: [['STR'], ['CHA']],
  ranger: [['DEX'], ['WIS']],
  rogue: [['DEX']],
  sorcerer: [['CHA']],
  warlock: [['CHA']],
  wizard: [['INT']],
};

/**
 * What the scores miss to be this class beside another: each entry is a set of alternatives, none
 * at 13. Only said, never enforced (MULTI-D2): a table may allow it.
 */
export const missingPrerequisites = (
  classId: ClassId,
  attributes: Partial<Record<AttributeKey, number>>,
): AttributeKey[][] =>
  PREREQUISITES[classId].filter(
    (options) => !options.some((key) => (attributes[key] ?? 0) >= PREREQUISITE_SCORE),
  );

export const totalLevel = (levels: readonly Pick<ClassLevel, 'level'>[]): number =>
  levels.reduce((sum, { level }) => sum + level, 0);

/**
 * The sheet's level and the sum of its classes differ: the level was changed by something that
 * doesn't know the classes (an older page). Which class it belongs to is the player's to say.
 */
export function levelsDiffer(sheet: ClassSheet): boolean {
  const levels = separateLevels(sheet);
  return levels !== null && totalLevel(levels) !== sheet.level;
}

/**
 * Levels to start from when the player sets them apart: the numbers written after each class
 * ("Ladino 3/Mago 5") when they add up to the sheet's level, else one in each class and the rest in
 * the first. Only a suggestion: the player confirms it.
 */
export function suggestLevels({ class: text, level }: ClassSheet): SheetClass[] {
  const classIds = matchClassIds(textOf(text)).slice(0, MAX_CLASSES);
  const written = new Map<ClassId, number>();
  let current: ClassId | null = null;
  for (const [token] of (textOf(text) ?? '').matchAll(/\p{L}+|\d+/gu)) {
    if (!/\d/.test(token)) current = matchClassId(normalizeName(token)) ?? current;
    else if (current && !written.has(current)) written.set(current, Number(token));
  }
  const read = classIds.map((classId) => ({ classId, level: written.get(classId) ?? 0 }));
  if (read.every((entry) => entry.level > 0) && totalLevel(read) === level) return read;
  return classIds.map((classId, i) => ({
    classId,
    level: i === 0 ? Math.max(1, level - (classIds.length - 1)) : 1,
  }));
}

/**
 * The class field for these levels: "Ladino 3 / Mago 5". Whoever reads only the text (a party list,
 * an older page) still finds the classes, so a name the text matcher doesn't know (a language it
 * has no forms for) is written by its id.
 */
export function classLevelsText(
  levels: readonly ClassLevel[],
  labelOf: (classId: ClassId) => string,
): string {
  return levels
    .map(({ classId, name, level }) => {
      const id = srdClass(classId);
      if (!id) return `${name ?? ''} ${level}`.trim();
      const label = labelOf(id);
      const known = matchClassId(label) === id;
      return `${known ? label : id[0].toUpperCase() + id.slice(1)} ${level}`;
    })
    .join(' / ')
    .slice(0, MAX_CLASS_TEXT);
}
