import type { CharacterKind } from '@shared/types/character';

import { ALWAYS_TRAINED_ARMOR, type ArmorId } from './armor-bases';
import {
  ARMOR_CLASS_ABILITIES,
  type ArmorClassGap,
  type ArmorItem,
  type SuggestedArmorClass,
  type UnarmoredFormula,
  suggestArmorClass,
} from './armor-class';
import { classDefaults } from './class-defaults';
import { type ClassLevel, classesOf, isMulticlass, separateLevels } from './class-levels';
import { type ClassId, matchClassId, matchClassIds } from './class-match';
import { type ClassContent, matchSubclass } from './class-resources';
import { ATTRIBUTE_KEYS } from './constants';
import type { Edition } from './content/editions';
import { type SavedProficiencies, effectiveProficiencies } from './proficiencies';
import type { AttributeKey } from './types';

/*
 * A sheet's AC (FICHA-12): the number in force, whether the app or the person gives it, and where
 * it comes from. The one place that decides it, for the sheet, the Battle, the GM's tracker and the
 * player's own row.
 *
 * `ac` is only ever the number a person typed. `acAutomatic: true` is the mark of a sheet that
 * follows the calculation; without it (every sheet from before 2026-12-16, and any sheet saved by
 * an app that doesn't know the mark) the typed number is the AC. The calculated number is never
 * stored, so it has no copy to go stale: whoever shows an automatic AC calculates it.
 */

/** What the AC reads from a sheet: the entity, the client's copy and the combat's row all have it. */
export interface ArmorClassSheet {
  ac: number;
  acAutomatic?: boolean;
  kind?: CharacterKind;
  edition?: Edition;
  level: number;
  class: string;
  subclass?: string;
  classLevels?: ClassLevel[];
  attributes: Partial<Record<AttributeKey, number>>;
  proficiencies?: SavedProficiencies;
}

/** A stack of the character's; `item` is null when it left the catalog (or can't be read). */
export interface CarriedItem {
  ref: string;
  equipped: boolean;
  item: (Omit<ArmorItem, 'ref'> & { homebrew?: { invalid?: true } }) | null;
}

interface ArmorClassData {
  /** The character's items; null when they aren't known (still loading, or they failed to). */
  items: readonly CarriedItem[] | null;
  /** The sheet's class in its own edition (2014's without one); null without an SRD class. */
  content: ClassContent | null;
  /** The sheet has an SRD class and its content isn't known. */
  classUnknown?: boolean;
}

type SheetGap =
  | ArmorClassGap
  /** The class gives a formula, and a sheet with no edition doesn't follow its class. */
  | { code: 'formula-without-edition'; formula: UnarmoredFormula }
  /** The class field names several classes: their levels, and so their formulas, aren't known. */
  | { code: 'several-classes' }
  /** Several classes: which armor each one trains isn't known, so no training is checked. */
  | { code: 'training-unchecked' }
  /** The class has a formula through a subclass, and the sheet's subclass is none the books have. */
  | { code: 'subclass-unknown'; formula: UnarmoredFormula; subclass: string };

type CalculatedArmorClass =
  | (Omit<Extract<SuggestedArmorClass, { known: true }>, 'notCounted'> & { notCounted: SheetGap[] })
  | {
      known: false;
      reason:
        | Extract<SuggestedArmorClass, { known: false }>['reason']
        /** An equipped item that left the catalog: it could be an armor. */
        | 'missing-item'
        /** An equipped homebrew item whose saved data can't be read: it could be an armor. */
        | 'unreadable-item'
        | 'items-unknown'
        | 'class-unknown'
        /** A saved ability score that isn't a number. */
        | 'unreadable-ability'
        /** Saved data the rules can't read (proficiencies of the wrong shape...). */
        | 'unreadable-sheet';
      refs: string[];
    };

export interface SheetArmorClass {
  automatic: boolean;
  /** The AC in force; null when the sheet is automatic and it can't be calculated. */
  value: number | null;
  /** What the rules give, in force or not. */
  calculated: CalculatedArmorClass;
  /** Equipped armor and shields the character isn't trained with. Never changes a manual AC. */
  untrained: { ref: string; type: ArmorId }[];
}

/** The classes that may have a formula for the AC with no armor on. */
const FORMULA_CLASSES: readonly ClassId[] = ['barbarian', 'monk', 'sorcerer'];

/** The formula of the SRD subclass, by its first feature (Draconic Resilience is part of it). */
const SUBCLASS_FORMULAS: Readonly<Record<string, UnarmoredFormula>> = {
  'draconic-bloodline': 'draconic-2014',
  'draconic-sorcery': 'draconic-2024',
};

/**
 * The formula the class gives at this level, by the features of its book; `unmatched` is the one
 * the SRD subclass would give, when the sheet names a subclass the books don't have.
 */
function formulaOf(
  sheet: ArmorClassSheet,
  content: ClassContent | null,
): { formula?: UnarmoredFormula; unmatched?: UnarmoredFormula } {
  if (!content) return {};
  const reached = (features: ClassContent['features']) =>
    features.filter((feature) => feature.level <= sheet.level).map(({ id }) => id);
  if (content.classId === 'barbarian' || content.classId === 'monk') {
    return reached(content.features).includes('unarmored-defense')
      ? { formula: content.classId }
      : {};
  }
  const feature = reached(content.subclassFeatures).find((id) =>
    Object.hasOwn(SUBCLASS_FORMULAS, id),
  );
  if (!feature) return {};
  const formula = SUBCLASS_FORMULAS[feature];
  if (matchSubclass(content, sheet.subclass)) return { formula };
  // Written, and none of the books' names: say which formula that may be leaving out
  return sheet.subclass?.trim() ? { unmatched: formula } : {};
}

/** The sheet's armor training, as its Proficiencies card shows it (no class choice gives armor). */
function armorTraining(
  sheet: ArmorClassSheet,
  content: ClassContent | null,
): Set<string | undefined> {
  const scores = Object.fromEntries(
    ATTRIBUTE_KEYS.map((key) => [key, sheet.attributes[key] ?? 10]),
  ) as Record<AttributeKey, number>;
  const { armor } = effectiveProficiencies(sheet.proficiencies, {
    classes: [
      {
        defaults: classDefaults(sheet.edition, content, scores),
        content,
        level: sheet.level,
        subclassId: content && matchSubclass(content, sheet.subclass),
      },
    ],
  });
  // The player's own text has no id, and no armor of the tables is named by it
  return new Set(armor.filter(({ active }) => active).map(({ id }) => id));
}

/**
 * The typed AC as saved, for whoever reads it from the database (the sheet's mapper and the combat).
 * Nothing saved reads as the 10 every sheet starts with; a saved 0 is what was typed, and stays 0,
 * on the sheet and in combat alike.
 */
export function storedArmorClass(saved: unknown): number {
  return typeof saved === 'number' ? saved : 10;
}

/** The SRD class of a sheet's class text; null for anything else, a damaged value included. */
export function sheetClassId(classText: unknown): ClassId | null {
  return typeof classText === 'string' ? matchClassId(classText) : null;
}

export function sheetArmorClass(sheet: ArmorClassSheet, data: ArmorClassData): SheetArmorClass {
  const automatic = sheet.acAutomatic === true;
  const { calculated, untrained } = calculateSafely(sheet, data);
  const value = automatic ? (calculated.known ? calculated.total : null) : sheet.ac;
  return { automatic, value, calculated, untrained };
}

/** Damaged saved data answers "unknown", with why, instead of breaking the screen. */
function calculateSafely(
  sheet: ArmorClassSheet,
  data: ArmorClassData,
): Pick<SheetArmorClass, 'calculated' | 'untrained'> {
  try {
    return calculate(sheet, data);
  } catch {
    return { calculated: { known: false, reason: 'unreadable-sheet', refs: [] }, untrained: [] };
  }
}

function calculate(
  sheet: ArmorClassSheet,
  { items, content, classUnknown = false }: ArmorClassData,
): Pick<SheetArmorClass, 'calculated' | 'untrained'> {
  const unknown = (
    reason: Extract<CalculatedArmorClass, { known: false }>['reason'],
    refs: string[] = [],
  ) => ({ calculated: { known: false as const, reason, refs }, untrained: [] });

  if (!items) return unknown('items-unknown');
  const equipped = items.filter((entry) => entry.equipped);
  const missing = equipped.filter(({ item }) => item === null);
  if (missing.length > 0) {
    return unknown(
      'missing-item',
      missing.map(({ ref }) => ref),
    );
  }
  // Damaged homebrew is salvaged as what can be read: an armor may come back as gear, with no AC.
  // A weapon stays a weapon (its category is the one thing read from it), and never changes the AC.
  // An armor or shield stays one too, and the sum names it ('damaged-item'); anything else that
  // couldn't be read could have been an armor
  const unreadable = equipped.filter(
    ({ item }) => item?.homebrew?.invalid && !['weapon', 'armor', 'shield'].includes(item.category),
  );
  if (unreadable.length > 0) {
    return unknown(
      'unreadable-item',
      unreadable.map(({ ref }) => ref),
    );
  }
  const worn = equipped.map(({ ref, item }): ArmorItem => ({ ...item!, ref }));

  const attributes = Object.fromEntries(
    ARMOR_CLASS_ABILITIES.map((key) => [key, sheet.attributes[key] ?? 10]),
  ) as Record<(typeof ARMOR_CLASS_ABILITIES)[number], number>;
  if (!Object.values(attributes).every(Number.isFinite)) return unknown('unreadable-ability');

  const { edition } = sheet;
  const classIds = separateLevels(sheet)
    ? classesOf(sheet).flatMap(({ classId }) => classId ?? [])
    : matchClassIds(sheet.class);
  const severalClasses = isMulticlass(sheet);
  const mayHaveFormula = classIds.some((id) => FORMULA_CLASSES.includes(id));
  const noArmor = !worn.some(({ category }) => category === 'armor');
  // "A monster has training with any armor in its stat block" (5.2.1 p. 92)
  const isNpc = sheet.kind === 'npc';
  if (classUnknown && edition) {
    const formulaMatters = noArmor && mayHaveFormula && !severalClasses;
    const trainingMatters =
      edition === '2024' && !isNpc && worn.some(({ category }) => category === 'shield');
    if (formulaMatters || trainingMatters) return unknown('class-unknown');
  }

  // Without an edition the sheet doesn't follow its class: nothing says what it is trained with.
  // With several classes the sheet doesn't know which gives what: nothing is held against them
  const checksTraining = edition !== undefined && !isNpc && !classUnknown;
  const training = checksTraining && !severalClasses ? armorTraining(sheet, content) : null;
  const untrained = worn.flatMap(({ ref, id, armorType }) =>
    training && armorType && !training.has(armorType) && !ALWAYS_TRAINED_ARMOR.includes(id)
      ? [{ ref, type: armorType }]
      : [],
  );
  const { formula, unmatched } = severalClasses ? {} : formulaOf(sheet, content);
  const result = suggestArmorClass({
    equipped: worn,
    attributes,
    edition,
    shieldTraining: training?.has('shield') ?? true,
    formulas: edition && formula ? [formula] : [],
  });
  if (!result.known) return { calculated: result, untrained };

  const notCounted: SheetGap[] = [...result.notCounted];
  const armorOrShield = worn.some(({ category }) => category === 'armor' || category === 'shield');
  if (checksTraining && severalClasses && armorOrShield) {
    notCounted.push({ code: 'training-unchecked' });
  }
  if (noArmor) {
    if (severalClasses && mayHaveFormula) notCounted.push({ code: 'several-classes' });
    if (!edition && formula) notCounted.push({ code: 'formula-without-edition', formula });
    if (edition && unmatched) {
      notCounted.push({ code: 'subclass-unknown', formula: unmatched, subclass: sheet.subclass! });
    }
  }
  return { calculated: { ...result, notCounted }, untrained };
}
