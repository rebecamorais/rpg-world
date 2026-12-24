import { type SheetClass, classesOf, isMulticlass, separateLevels } from './class-levels';
import { pactMagic } from './class-progression';
import { type ClassResourcesContent, type Recovery, type ResourceState } from './class-resources';
import type { Edition } from './content/editions';
import { type MagicSystem, magicSystemOf } from './magic-system';
import { effectiveState, followsClass } from './sheet-values';
import type { DnD5eCharacter } from './types';

/*
 * Pact Magic's slots on the sheet (FICHA-5), apart from the ordinary `spellSlots`. Their level and
 * how many there are come from the class table; what the sheet keeps is a resource state under the
 * key of the class's `spell-slots` resource (`class:warlock:pact-slots`, the same in both
 * editions): what was used and, if the player set one, another maximum.
 *
 * The state is also what tells the two kinds of sheet apart:
 * - there: the pact slots are separate, on a row of their own;
 * - not there: a sheet from before them, with everything in `spellSlots`. Nothing changes until
 *   the player accepts the invitation;
 * - there and `hidden`: the player chose to keep them together, and isn't asked again.
 */

type Sheet = Pick<
  DnD5eCharacter,
  | 'class'
  | 'classLevels'
  | 'edition'
  | 'level'
  | 'resources'
  | 'spellSlots'
  | 'spellPoints'
  | 'spellcastingSystem'
>;
type Patch = Partial<Pick<DnD5eCharacter, 'resources' | 'spellSlots'>>;

/** The most slots a sheet saves for one spell level, pact ones included. */
const MAX_SLOTS = 100;

export interface PactSlots {
  /** Where the sheet keeps the state, in `resources`. */
  key: string;
  /** The level every pact slot has: what any spell cast with one is cast at. */
  spellLevel: number;
  /** How many slots: the player's own maximum, else the class's. */
  max: number;
  /** What the sheet shows as used: never more than `max`. */
  used: number;
  /** How many the class gives at this level. */
  classMax: number;
  /** The level in the class that gives them: the sheet's own unless its levels are apart. */
  classLevel: number;
  /** The player set the maximum. */
  manualMax: boolean;
  recovery: Recovery[];
  /** On a row of their own; false while they are kept in `spellSlots`. */
  separate: boolean;
  /**
   * Not separate and never asked: the sheet offers it. With the levels apart, only when there is no
   * ordinary row at the pact level: the app can't tell whose slots that row holds.
   */
  undecided: boolean;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A saved count, or undefined when what is there isn't one (the database has no shape to enforce). */
const countOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Math.max(Math.trunc(value), 0), MAX_SLOTS)
    : undefined;

interface SavedPact {
  used: number;
  max?: number;
  /**
   * As saved: true while they are kept together. `false` is what the player's yes writes, and is
   * kept from then on: unlike `used`, it moves the sheet's revision, so an answer given meanwhile on
   * another device is refused instead of replacing this one.
   */
  hidden?: boolean;
}

function readState(sheet: Pick<Sheet, 'resources'>, key: string): SavedPact | null {
  const saved: unknown = sheet.resources?.[key];
  if (!isRecord(saved)) return null;
  return {
    used: countOf(saved.used) ?? 0,
    max: isRecord(saved.overrides) ? countOf(saved.overrides.max) : undefined,
    hidden: typeof saved.hidden === 'boolean' ? saved.hidden : undefined,
  };
}

const writeState = (sheet: Sheet, key: string, { used, max, hidden }: SavedPact): Patch => {
  const state: ResourceState = {
    used,
    ...(max !== undefined && { overrides: { max } }),
    ...(hidden !== undefined && { hidden }),
  };
  return { resources: { ...sheet.resources, [key]: state } };
};

/** The ordinary row of a spell level, or null when the sheet has no slots there. */
function rowOf(sheet: Pick<Sheet, 'spellSlots'>, spellLevel: number) {
  const row: unknown = sheet.spellSlots?.[spellLevel];
  if (!isRecord(row)) return null;
  const max = countOf(row.max) ?? 0;
  return max > 0 ? { max, used: effectiveState(countOf(row.used), max) } : null;
}

/**
 * The content of the class that gives Pact Magic, among those of a sheet's classes, or null. With
 * the levels apart it may be any of them, not only the initial one.
 */
export const pactContentOf = <T extends Pick<ClassResourcesContent, 'resources'>>(
  contents: readonly (T | null)[],
): T | null =>
  contents.find((content) => content?.resources.some(({ unit }) => unit === 'spell-slots')) ?? null;

/** What says at which level the pact's table is read. `classes`: only with the levels apart. */
interface PactLevelSheet {
  level: number;
  multiclass?: boolean;
  classes?: readonly SheetClass[];
}

/**
 * With the levels apart, the level in that class (null when it isn't one of them). Without them, the
 * sheet's level, or null when the class text names several: nothing says how many are of each.
 */
export function pactClassLevel(
  { level, multiclass, classes }: PactLevelSheet,
  classId: string,
): number | null {
  if (classes) return classes.find((own) => own.classId === classId)?.level ?? null;
  return multiclass ? null : level;
}

const levelSheetOf = (sheet: Pick<Sheet, 'class' | 'classLevels' | 'level'>): PactLevelSheet => ({
  level: sheet.level,
  multiclass: isMulticlass(sheet),
  ...(separateLevels(sheet) && { classes: classesOf(sheet) }),
});

/**
 * What the class gives: the level, how many, and when they come back. Null for a class with no Pact
 * Magic, a sheet with no edition (it follows nothing) or content of another one, and a sheet of
 * more than one class without the levels apart: its slots stay by hand, in `spellSlots`.
 */
function pactRule(
  sheet: PactLevelSheet & Pick<Sheet, 'edition'>,
  content: ClassResourcesContent | null,
) {
  const { edition } = sheet;
  if (!content || content.edition !== edition || !followsClass('pactSlots', edition)) return null;
  const classLevel = pactClassLevel(sheet, content.classId);
  if (classLevel === null) return null;
  const resource = content.resources.find(({ unit }) => unit === 'spell-slots');
  const pact = pactMagic(content.resources, classLevel);
  if (!resource || !pact) return null;
  return {
    key: `class:${content.classId}:${resource.id}`,
    spellLevel: pact.spellLevel,
    classMax: pact.slots,
    classLevel,
    recovery: resource.recovery,
  };
}

/** The sheet's pact slots; null when its class gives none, or when it tracks spell points instead. */
export function pactSlotsOf(sheet: Sheet, content: ClassResourcesContent | null): PactSlots | null {
  const rule = pactRule({ ...levelSheetOf(sheet), edition: sheet.edition }, content);
  if (!rule || magicSystemOf(sheet) === 'points') return null;
  const saved = readState(sheet, rule.key);
  const max = saved?.max ?? rule.classMax;
  return {
    ...rule,
    max,
    used: effectiveState(saved?.used, max),
    manualMax: saved?.max !== undefined,
    separate: saved !== null && !saved.hidden,
    undecided: saved === null && !(separateLevels(sheet) && rowOf(sheet, rule.spellLevel)),
  };
}

/**
 * The level the roll offers for the sheet's separate pact slots, as the roll sheet knows the sheet
 * (no class text): `null` when they aren't separate (no pact state, or kept together), or nothing
 * for a sheet on spell points; `{ level: null }` when they are separate and the maximum is 0.
 * What was used doesn't matter: rolling spends nothing, and people mark the slot before rolling.
 */
export function separatePactLevel(
  sheet: Pick<Sheet, 'edition' | 'resources'> & PactLevelSheet & { castsWithPoints?: boolean },
  content: ClassResourcesContent | null,
): { level: number | null } | null {
  if (sheet.castsWithPoints) return null;
  const rule = pactRule(sheet, content);
  if (!rule) return null;
  const saved = readState(sheet, rule.key);
  if (!saved || saved.hidden) return null;
  return { level: (saved.max ?? rule.classMax) > 0 ? rule.spellLevel : null };
}

/** The magic the sheet tracks, as `magicSystemOf`, with pact slots of their own counting as slots. */
export const sheetMagicSystem = (sheet: Sheet, pact: PactSlots | null): MagicSystem | null =>
  magicSystemOf(sheet) ?? (pact?.separate ? 'slots' : null);

/** What a new sheet of this class and edition starts with: its pact slots, all available. */
export function initialPactState(
  sheet: Pick<Sheet, 'class' | 'classLevels' | 'edition' | 'level'>,
  content: ClassResourcesContent | null,
): Record<string, ResourceState> | undefined {
  const rule = pactRule({ ...levelSheetOf(sheet), edition: sheet.edition }, content);
  return rule ? { [rule.key]: { used: 0 } } : undefined;
}

/*
 * Changes to the sheet. Each reads the sheet it is given (the server copy, when saved at once), and
 * does nothing on one it doesn't apply to: pressed twice, or after another device did the same.
 */

/** `used` of the pact slots, from what the sheet shows. Nothing else in the sheet changes. */
export const setPactUsed =
  (content: ClassResourcesContent | null, change: (used: number, max: number) => number) =>
  (sheet: Sheet): Patch => {
    const pact = pactSlotsOf(sheet, content);
    if (!pact?.separate) return {};
    const saved = readState(sheet, pact.key)!;
    return writeState(sheet, pact.key, {
      ...saved,
      used: effectiveState(change(pact.used, pact.max), pact.max),
    });
  };

/** Another maximum than the class's; undefined goes back to the class. What was used stays. */
export const setPactMax =
  (content: ClassResourcesContent | null, max: number | undefined) =>
  (sheet: Sheet): Patch => {
    const pact = pactSlotsOf(sheet, content);
    if (!pact?.separate) return {};
    return writeState(sheet, pact.key, { ...readState(sheet, pact.key)!, max });
  };

/**
 * The invitation accepted: the ordinary row of the pact level becomes the pact slots, with what was
 * used, and a maximum that isn't the class's stays as the player's own. The other rows are
 * someone's slots too and stay. With no such row the pact starts unused.
 * With the levels apart, that row may also hold the other classes' slots: the pact takes at most
 * what its class gives, and the rest of the row stays.
 */
export const separatePactSlots =
  (content: ClassResourcesContent | null) =>
  (sheet: Sheet): Patch => {
    const pact = pactSlotsOf(sheet, content);
    if (!pact || pact.separate) return {};
    const row = rowOf(sheet, pact.spellLevel);
    if (!row) return writeState(sheet, pact.key, { used: 0, hidden: false });
    const max = separateLevels(sheet) ? Math.min(row.max, pact.classMax) : row.max;
    const used = Math.min(row.used, max);
    const { [pact.spellLevel]: _, ...others } = sheet.spellSlots!;
    const rest = { max: row.max - max, used: row.used - used };
    return {
      spellSlots: rest.max > 0 ? { ...others, [pact.spellLevel]: rest } : others,
      ...writeState(sheet, pact.key, {
        used,
        ...(max !== pact.classMax && { max }),
        hidden: false,
      }),
    };
  };

/** The invitation turned down: everything stays where it is, and the sheet doesn't ask again. */
export const keepPactTogether =
  (content: ClassResourcesContent | null) =>
  (sheet: Sheet): Patch => {
    const pact = pactSlotsOf(sheet, content);
    return pact?.undecided ? writeState(sheet, pact.key, { used: 0, hidden: true }) : {};
  };

/**
 * `separatePactSlots` undone: the pact slots go back to the ordinary row of their level as they are
 * now, joining the slots that row may have got meanwhile. `hadRow` false (there was nothing to move)
 * gives no row back, unless one was used since.
 */
export const rejoinPactSlots =
  (content: ClassResourcesContent | null, { hadRow = true }: { hadRow?: boolean } = {}) =>
  (sheet: Sheet): Patch => {
    const pact = pactSlotsOf(sheet, content);
    if (!pact?.separate) return {};
    const { resources } = writeState(sheet, pact.key, { used: 0, hidden: true });
    if (pact.max === 0 || (!hadRow && pact.used === 0)) return { resources };
    const row = rowOf(sheet, pact.spellLevel) ?? { max: 0, used: 0 };
    const joined = {
      max: Math.min(row.max + pact.max, MAX_SLOTS),
      used: Math.min(row.used + pact.used, MAX_SLOTS),
    };
    return { resources, spellSlots: { ...sheet.spellSlots, [pact.spellLevel]: joined } };
  };

export const PACT_KEY = /^class:[^:]+:pact-slots$/;

/** Whether the sheet keeps that pact state on a row of its own: saved, and not kept together. */
export const isSeparatePactState = (sheet: Pick<Sheet, 'resources'>, key: string): boolean => {
  const state = readState(sheet, key);
  return state !== null && state.hidden !== true;
};

/**
 * `updates` from a save that doesn't say which sheet it started from (a tap during play), made
 * safe for a sheet with pact slots: the page may be older than a move of them on another device.
 * - The answer (`hidden`) is never changed this way: a pact state written with another answer
 *   than the stored one is left out, for any class's pact state, given now or not (a class changed
 *   back would find it). Answering goes with the sheet's revision (`saveChecked`). On a sheet
 *   whose class gives pact slots, a pact state written before any answer is left out too.
 * - `spellSlots` goes whole, so on a sheet whose class gives pact slots it keeps exactly the levels
 *   the sheet has: one the page still shows but the sheet moved to the pact slots isn't brought
 *   back, and one the page doesn't show yet (moved back to the ordinary slots) isn't removed. No
 *   tap adds or removes a level; that is an edit, and the Save button sends its revision.
 * The page finds out from the answer (`staleWriteIgnored`). Nothing to leave out: as it came.
 */
export function withoutStalePactWrites<T extends Patch>(
  stored: Sheet,
  updates: T,
  content: ClassResourcesContent | null,
): T {
  const pact = pactSlotsOf(stored, content);
  let next: T = updates;

  const stale = Object.keys(updates.resources ?? {}).filter((key) => {
    if (!PACT_KEY.test(key)) return false;
    const now = readState(stored, key);
    const sent = readState(updates, key);
    // With no answer stored, only a class that gives pact slots knows the key means one
    if (!now) return key === pact?.key;
    return !sent || (sent.hidden === true) !== (now.hidden === true);
  });
  if (stale.length > 0) {
    const resources = Object.fromEntries(
      Object.entries(updates.resources!).filter(([key]) => !stale.includes(key)),
    );
    next = { ...next, resources };
  }

  if (pact && next.spellSlots) {
    const sentSlots = next.spellSlots;
    const levels = Object.keys(stored.spellSlots ?? {}).map((level) => [
      level,
      Object.hasOwn(sentSlots, level) ? sentSlots[level] : stored.spellSlots![level],
    ]);
    next = { ...next, spellSlots: Object.fromEntries(levels) };
  }
  return next;
}

/**
 * Whether the server left out part of a tap (see `withoutStalePactWrites`): the sheet it answers
 * has other slot levels than were sent, or another pact state. The page is behind, and reads the
 * sheet again.
 */
export function staleWriteIgnored(sent: Patch, saved: Patch | null | undefined): boolean {
  if (!isRecord(saved)) return false;
  if (sent.spellSlots && isRecord(saved.spellSlots)) {
    const kept = Object.keys(saved.spellSlots);
    const was = Object.keys(sent.spellSlots);
    if (was.length !== kept.length || was.some((level) => !kept.includes(level))) return true;
  }
  if (!sent.resources || !isRecord(saved.resources)) return false;
  const now = { resources: saved.resources as Sheet['resources'] };
  return Object.keys(sent.resources).some((key) => {
    if (!PACT_KEY.test(key)) return false;
    const was = readState(sent, key);
    const kept = readState(now, key);
    return (
      !was ||
      !kept ||
      was.used !== kept.used ||
      was.max !== kept.max ||
      (was.hidden === true) !== (kept.hidden === true)
    );
  });
}

/** Whether accepting the invitation has an ordinary row to move, and what is in it. */
export const pactRowOf = (sheet: Sheet, pact: PactSlots) => rowOf(sheet, pact.spellLevel);

/**
 * The class features that give pact slots back, by resource id: Eldritch Master in 2014 (SRD 5.1
 * p. 48: all of them) and Magical Cunning in 2024 (SRD 5.2.1 p. 72: up to half the maximum,
 * rounded up; all of them from level 20, Eldritch Master).
 */
const PACT_RECOVERY: Record<
  Edition,
  { id: string; amount: (level: number, max: number) => number }
> = {
  '2014': { id: 'eldritch-master', amount: (_, max) => max },
  '2024': {
    id: 'magical-cunning',
    amount: (level, max) => (level >= 20 ? max : Math.ceil(max / 2)),
  },
};

/** How many used pact slots spending this resource box gives back; 0 when that isn't what it does. */
export function pactSlotsBackFrom(
  boxKey: string,
  { edition }: Pick<Sheet, 'edition'>,
  pact: PactSlots | null,
): number {
  if (!pact?.separate || !edition) return 0;
  const { id, amount } = PACT_RECOVERY[edition];
  // The pact's own key with the other resource's id: the same class
  if (boxKey !== `${pact.key.slice(0, pact.key.lastIndexOf(':'))}:${id}`) return 0;
  return Math.min(amount(pact.classLevel, pact.max), pact.used);
}

/**
 * How a Warlock casts a spell of a level pact slots never reach (6 to 9): the Mystic Arcanum box of
 * that level, which spends no slot. Null when the class has none.
 */
export function arcanumFor(
  content: ClassResourcesContent | null,
  spellLevel: number,
): { key: string; name: string; fromLevel: number } | null {
  const arcanum = content?.resources.find(
    (r) => r.unit === 'uses' && r.spellLevel?.some(({ value }) => value === spellLevel),
  );
  return arcanum
    ? {
        key: `class:${content!.classId}:${arcanum.id}`,
        name: arcanum.name,
        fromLevel: arcanum.level,
      }
    : null;
}
