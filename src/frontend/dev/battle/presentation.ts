import type { RollMode } from '@shared/dice/roll';

/** How a result is shown. Never what it is: all three show the same answer. */

export type Presentation = 'instant' | 'quick' | 'immersive';

/** From the tap to the number, when the server is quick. */
const TARGET_MS: Record<Presentation, number> = { instant: 0, quick: 550, immersive: 1100 };
/** The shortest landing after a late answer: less than this reads as a glitch. */
const SHORTEST_MS: Record<Presentation, number> = { instant: 0, quick: 180, immersive: 650 };
const REPEATED_MS = 750;
/** A roll this soon after the last result is part of the same turn. */
const SAME_TURN_MS = 4000;

/** What can be shown now: the person's choice, cut down by the device's and the moment's limits. */
export function effectivePresentation(
  chosen: Presentation,
  can: { reducedMotion: boolean; dice3d: boolean },
): Presentation {
  if (can.reducedMotion) return 'instant';
  if (chosen === 'immersive' && !can.dice3d) return 'quick';
  return chosen;
}

/**
 * How long the landing takes once the answer is here. The wait for the server already counted as
 * suspense: the animation covers it and doesn't add to it, down to the shortest landing.
 */
export function landingMs(
  presentation: Presentation,
  { waited, sinceLastResult }: { waited: number; sinceLastResult: number },
): number {
  const repeated = presentation === 'immersive' && sinceLastResult < SAME_TURN_MS;
  const target = repeated ? REPEATED_MS : TARGET_MS[presentation];
  return Math.max(Math.min(SHORTEST_MS[presentation], target), target - waited);
}

export const modeName: Record<RollMode, string> = {
  normal: 'Normal',
  advantage: 'Advantage',
  disadvantage: 'Disadvantage',
  critical: 'Critical',
};
