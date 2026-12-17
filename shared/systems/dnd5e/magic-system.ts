import type { DnD5eCharacter } from './types';

export type MagicSystem = 'slots' | 'points';

/**
 * The magic the sheet tracks: the system the player chose, else the one that has something saved.
 * Null when there is nothing: a fighter has no spell points to show.
 */
export function magicSystemOf({
  spellcastingSystem,
  spellPoints,
  spellSlots,
}: Pick<DnD5eCharacter, 'spellcastingSystem' | 'spellPoints' | 'spellSlots'>): MagicSystem | null {
  if (spellcastingSystem) return spellcastingSystem;
  if ((spellPoints?.max ?? 0) > 0 || (spellPoints?.current ?? 0) > 0) return 'points';
  return Object.values(spellSlots ?? {}).some((slot) => slot?.max > 0) ? 'slots' : null;
}
