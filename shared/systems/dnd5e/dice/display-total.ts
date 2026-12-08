import type { RollType } from '@shared/dice/roll';

/**
 * The total shown for a roll (rolls design, section 1): damage shows at least 0, with the whole sum
 * in view; checks, saves, attacks and the free formula show a negative number as it is.
 */
export function displayTotal(type: RollType, total: number): number {
  return type === 'damage' ? Math.max(0, total) : total;
}
