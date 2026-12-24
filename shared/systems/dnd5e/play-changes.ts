import type { ResourceState } from './class-resources';
import { type HitDice, readHitDice } from './hit-dice';
import { PACT_KEY, isSeparatePactState } from './pact-slots';
import type { DnD5eCharacter } from './types';

/*
 * What a tap during play changes (CONC-D1): the count of what was spent, and nothing around it. The
 * maximum, the die and a box's own settings stay as the server has them, so a tap on a page that
 * is behind never puts back a value typed on another device.
 * Counts are the final number, not a sum: the same request sent twice leaves the same sheet.
 */
export interface PlayChanges {
  /** Spell level → slots used. */
  spellSlotsUsed?: Record<string, number>;
  hitDiceSpent?: number;
  /** The same dice by type, all of them, on a sheet with more than one. `hitDiceSpent` is the sum. */
  hitDiceSpentByDie?: HitDice['spentByDie'];
  /** Resource key → uses spent; the pact slots' too. */
  resourcesUsed?: Record<string, number>;
  spellPointsCurrent?: number;
}

/** The parts of the sheet that hold those counts. */
export type PlayState = Pick<
  DnD5eCharacter,
  'level' | 'spellSlots' | 'hitDice' | 'resources' | 'spellPoints'
>;
type SheetFields = Partial<DnD5eCharacter>;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isEmpty = (value: object) => Object.keys(value).length === 0;

/** The settings of a box, key order aside: everything but what was used. */
const settingsOf = ({ used: _, ...settings }: ResourceState) =>
  Object.entries(settings)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));

/** The slots used that `next` changes, or null when it changes more than that. */
function slotsUsed(
  before: PlayState['spellSlots'] = {},
  next: NonNullable<PlayState['spellSlots']>,
  everySlot: boolean,
): Record<string, number> | null {
  const levels = Object.keys(next);
  const onlyCounts =
    levels.length === Object.keys(before).length &&
    levels.every((level) => before[level] && before[level].max === next[level].max);
  if (!onlyCounts) return null;
  return Object.fromEntries(
    levels
      .filter((level) => everySlot || before[level].used !== next[level].used)
      .map((level) => [level, next[level].used]),
  );
}

/**
 * `changes` (made on `base`) with each field that only spends or gives back replaced by its counts,
 * in `play`. A field that also changes what is around the count goes as it came.
 * `everySlot` sends the levels that look unchanged too: a rest gives back all of them, also one
 * spent on another device that this page doesn't know of.
 */
export function splitPlay<T extends SheetFields>(
  base: PlayState,
  changes: T,
  { everySlot = false }: { everySlot?: boolean } = {},
): T & { play?: PlayChanges } {
  const { spellSlots, hitDice, resources, spellPoints, ...rest } = changes;
  const fields: SheetFields = rest;
  const play: PlayChanges = {};

  if (spellSlots) {
    const used = slotsUsed(base.spellSlots, spellSlots, everySlot);
    if (used) play.spellSlotsUsed = used;
    else fields.spellSlots = spellSlots;
  }

  if (hitDice) {
    const next = readHitDice(hitDice, base.level);
    if (next.die === readHitDice(base.hitDice, base.level).die) {
      play.hitDiceSpent = next.spent;
      if (next.spentByDie) play.hitDiceSpentByDie = next.spentByDie;
    } else fields.hitDice = hitDice;
  }

  if (spellPoints) {
    if (spellPoints.max === (base.spellPoints?.max ?? 0)) {
      play.spellPointsCurrent = spellPoints.current;
    } else fields.spellPoints = spellPoints;
  }

  if (resources) {
    const used: Record<string, number> = {};
    const whole: Record<string, ResourceState> = {};
    for (const [key, state] of Object.entries(resources)) {
      const before = base.resources?.[key] ?? { used: 0 };
      if (same(settingsOf(before), settingsOf(state))) used[key] = state.used;
      else whole[key] = state;
    }
    if (!isEmpty(used)) play.resourcesUsed = used;
    if (!isEmpty(whole)) fields.resources = whole;
  }

  return { ...fields, ...(!isEmpty(play) && { play }) } as T & { play?: PlayChanges };
}

/**
 * `play` as fields of `sheet`, ready to save: only the counts differ from what it has. Of the
 * resources, just the ones touched (they are merged key by key).
 * A count for something the sheet no longer has is left out: a spell level, a box of the player's
 * own that was deleted, pact slots kept together with the ordinary ones. A class box never used
 * has no entry yet, and gets one.
 */
export function applyPlay(sheet: PlayState, play: PlayChanges): SheetFields {
  const fields: SheetFields = {};

  if (play.spellSlotsUsed) {
    const { spellSlots = {} } = sheet;
    const known = Object.entries(play.spellSlotsUsed).filter(([level]) => spellSlots[level]);
    if (known.length > 0) {
      fields.spellSlots = {
        ...spellSlots,
        ...Object.fromEntries(
          known.map(([level, used]) => [level, { ...spellSlots[level], used }]),
        ),
      };
    }
  }

  if (play.hitDiceSpent !== undefined) {
    fields.hitDice = {
      ...readHitDice(sheet.hitDice, sheet.level),
      spent: play.hitDiceSpent,
      ...(play.hitDiceSpentByDie && { spentByDie: play.hitDiceSpentByDie }),
    };
  }

  if (play.spellPointsCurrent !== undefined) {
    fields.spellPoints = { max: sheet.spellPoints?.max ?? 0, current: play.spellPointsCurrent };
  }

  if (play.resourcesUsed) {
    const touched = Object.entries(play.resourcesUsed).flatMap(([key, used]) => {
      const state = sheet.resources?.[key];
      if (key.startsWith('custom:') && !state?.custom) return [];
      if (PACT_KEY.test(key) && !isSeparatePactState(sheet, key)) return [];
      return [[key, { ...state, used }] as const];
    });
    if (touched.length > 0) fields.resources = Object.fromEntries(touched);
  }

  return fields;
}

/**
 * Whether the server left out part of `play` (see `applyPlay`), from the sheet it answers: the page
 * is behind, and reads the sheet again. An answer without the sheet's state comes from an app
 * version that doesn't know `play`: nothing was saved, so it counts too.
 */
export function playIgnored(play: PlayChanges, saved: Partial<PlayState> | null | undefined) {
  return (
    Object.entries(play.spellSlotsUsed ?? {}).some(
      ([level, used]) => saved?.spellSlots?.[level]?.used !== used,
    ) ||
    Object.entries(play.resourcesUsed ?? {}).some(
      ([key, used]) => saved?.resources?.[key]?.used !== used,
    ) ||
    (play.hitDiceSpent !== undefined &&
      (!saved?.hitDice || readHitDice(saved.hitDice, 0).spent !== play.hitDiceSpent)) ||
    (play.spellPointsCurrent !== undefined &&
      saved?.spellPoints?.current !== play.spellPointsCurrent)
  );
}
