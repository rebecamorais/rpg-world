import type { Spell } from '@frontend/types/spells';

/** Where a spell whose saved level can't be read goes in a list by level: after the 9th. */
export const UNKNOWN_LEVEL = 10;

/**
 * The spell's level for grouping, filtering and labels. A damaged homebrew spell arrives with level
 * 0 as a placeholder; read as it is, it would pass for a cantrip, which is never prepared.
 */
export const listedLevel = (spell: Pick<Spell, 'level' | 'homebrew'>): number =>
  spell.homebrew?.levelUnknown ? UNKNOWN_LEVEL : spell.level;
