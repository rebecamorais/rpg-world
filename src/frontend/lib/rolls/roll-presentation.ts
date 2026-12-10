/*
 * How a result appears, for any roll of any system. Never what it is: every presentation shows the
 * same answer, and only the person who rolled waits for it.
 */

export const PRESENTATIONS = ['quick', 'instant'] as const;
export type Presentation = (typeof PRESENTATIONS)[number];
export const DEFAULT_PRESENTATION: Presentation = 'quick';

/** From the press to the number, when the answer comes in time. */
const TARGET_MS: Record<Presentation, number> = { instant: 0, quick: 550 };
/** The shortest landing after a late answer: less than this reads as a glitch. */
const SHORTEST_MS: Record<Presentation, number> = { instant: 0, quick: 180 };

/**
 * How long the landing takes once the answer is here. The wait for it already counted: the dice
 * turn while it comes, so they add nothing to it beyond the shortest landing.
 */
export function landingMs(look: Presentation, waitedMs: number): number {
  return Math.max(SHORTEST_MS[look], TARGET_MS[look] - waitedMs);
}

/** One choice per account in this browser; the demo has its own. */
export const presentationKey = (userId: string | null) => `rpgworld:roll-look:${userId ?? 'demo'}`;

export const isPresentation = (value: unknown): value is Presentation =>
  PRESENTATIONS.includes(value as Presentation);
