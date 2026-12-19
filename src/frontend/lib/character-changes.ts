import type { PlayChanges } from '@shared/systems/dnd5e/play-changes';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/**
 * What one save carries: fields of the sheet, and in `play` the counts a tap changed alone (see
 * `splitPlay`). Only the background saves have `play`; Save sends fields, with the revision.
 */
export type SheetChanges = Partial<DnD5eCharacter> & { play?: PlayChanges };

// The server merges these key by key, so only the keys that changed go: STR edited on one device
// and DEX on another both survive
export const MERGED_BY_KEY = ['attributes', 'skills', 'resources', 'classChoices'] as const;

/** Cleared, these go as `null`: JSON drops an `undefined`, and a key left out means "not changed". */
const CLEARED_AS_NULL: readonly string[] = ['spellAttackBonus', 'spellSaveDc', 'classLevels'];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What to send on save: the edited fields that differ from the server copy the edits started
 * from. Sending the whole character would overwrite whatever another device saved meanwhile.
 */
export function characterChanges(
  base: DnD5eCharacter,
  edits: Partial<DnD5eCharacter>,
): Partial<DnD5eCharacter> {
  const changes: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(edits)) {
    const before = base[key as keyof DnD5eCharacter];
    if ((MERGED_BY_KEY as readonly string[]).includes(key) && value && typeof value === 'object') {
      const previous = (before ?? {}) as Record<string, unknown>;
      const changed = Object.entries(value).filter(([k, v]) => !same(previous[k], v));
      if (changed.length > 0) changes[key] = Object.fromEntries(changed);
    } else if (!same(before, value)) {
      changes[key] = value === undefined && CLEARED_AS_NULL.includes(key) ? null : value;
    }
  }

  // To the server an `ac` on its own is a number set by hand: a sheet that went back to automatic
  // after typing one says so
  if ('ac' in changes && edits.acAutomatic !== undefined) changes.acAutomatic = edits.acAutomatic;

  return changes as Partial<DnD5eCharacter>;
}
