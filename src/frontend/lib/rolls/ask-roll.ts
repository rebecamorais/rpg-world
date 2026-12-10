import { APIError, rpgWorldApi } from '@client';

import type { PrivateRoll } from '@backend/contexts/rolls/domain/roll-views';

import type { RollMode } from '@shared/dice/roll';

import type { RollAnswer } from './roll-controller';
import type { HistoryEntry } from './roll-history';

/** Past this, nobody is listening to the answer any more. */
export const ROLL_TIMEOUT_MS = 10_000;
const RECALL_TIMEOUT_MS = 5_000;

/** What a screen asks the route: what to roll, where and how. Never a number. */
export interface RollAsk {
  /** None for a free roll of the person themselves. */
  characterId?: string;
  target: 'self' | `party:${string}`;
  what: string;
  mode: RollMode;
  /** Only a GM, to a party they run: nobody else sees it. */
  hidden?: boolean;
}

/** A history entry for this person's own answer from the route. */
function ownEntry(roll: PrivateRoll, who: HistoryEntry['who']): HistoryEntry {
  const partyId = roll.target.startsWith('party:') ? roll.target.slice('party:'.length) : undefined;
  return {
    id: roll.rollId,
    at: Date.now(),
    origin: 'own',
    local: false,
    ...(partyId && { partyId }),
    characterId: roll.characterId,
    who,
    what: roll.what,
    type: roll.type,
    mode: roll.mode,
    parts: roll.parts,
    ...(roll.markers && { markers: roll.markers }),
    total: roll.total,
    displayTotal: roll.displayTotal,
    warnings: roll.warnings,
    published: roll.published,
    ...(roll.label && { label: roll.label }),
    ...(roll.itemRef && { itemRef: roll.itemRef }),
    ...(roll.critRange && { critRange: roll.critRange }),
    ...(roll.hidden && { hidden: true }),
    ...(roll.receipt && { receipt: roll.receipt }),
  };
}

/** Gives up after `ms`, the reading of the body included. */
async function within<T>(ms: number, request: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await request(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/** The server's own "no" (4xx), the only failure that proves nothing was rolled. */
function refusal(error: unknown): Extract<RollAnswer<never>, { status: 'refused' }> | null {
  if (!(error instanceof APIError) || error.status < 400 || error.status >= 500) return null;
  const data = (error.data ?? {}) as { error?: unknown; retryAfter?: unknown };
  return {
    status: 'refused',
    code: typeof data.error === 'string' ? data.error : error.message,
    ...(typeof data.retryAfter === 'number' && { retryAfter: data.retryAfter }),
  };
}

/**
 * Rolls through `POST /api/rolls` (rolls design, section 7): the server rolls on the saved sheet.
 * A dropped connection, a timeout and a 5xx all end as `unknown`: the server publishes before it
 * answers, so the party may already have the roll.
 */
export async function askRoll(
  ask: RollAsk,
  requestId: string,
  who: HistoryEntry['who'],
): Promise<RollAnswer<HistoryEntry>> {
  try {
    const roll = await within(ROLL_TIMEOUT_MS, (signal) =>
      rpgWorldApi.post<PrivateRoll>('/api/rolls', { ...ask, requestId }, { signal }),
    );
    return { status: 'done', roll: ownEntry(roll, who) };
  } catch (error) {
    return refusal(error) ?? { status: 'unknown' };
  }
}

/**
 * The answer to a request that got lost, while the server still holds it. It never rolls. Null
 * when it isn't there or the server can't be reached, which proves nothing.
 */
export async function recallRoll(
  requestId: string,
  who: HistoryEntry['who'],
): Promise<RollAnswer<HistoryEntry> | null> {
  try {
    const roll = await within(RECALL_TIMEOUT_MS, (signal) =>
      rpgWorldApi.get<PrivateRoll>(`/api/rolls?requestId=${requestId}`, { signal }),
    );
    return { status: 'done', roll: ownEntry(roll, who) };
  } catch (error) {
    const refused = refusal(error);
    // The roll itself was refused while this waited for it; any other "no" is about this question
    return refused?.code.startsWith('roll_error_') && refused.code !== 'roll_error_not_held'
      ? refused
      : null;
  }
}

/**
 * Shows the party the total of one's own hidden roll. `unconfirmed` when nobody can say it arrived:
 * the channel refused it, or the answer was lost. Asking again is harmless.
 */
export async function revealRoll(
  partyId: string,
  receipt: string,
): Promise<{ status: 'published' | 'unconfirmed' } | { status: 'refused'; code: string }> {
  try {
    const { published } = await within(ROLL_TIMEOUT_MS, (signal) =>
      rpgWorldApi.post<{ published: boolean }>(
        `/api/parties/${partyId}/rolls/reveal`,
        { receipt },
        { signal },
      ),
    );
    return { status: published ? 'published' : 'unconfirmed' };
  } catch (error) {
    const refused = refusal(error);
    return refused ? { status: 'refused', code: refused.code } : { status: 'unconfirmed' };
  }
}
