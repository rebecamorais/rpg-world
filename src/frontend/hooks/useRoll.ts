import { useCallback, useRef, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { APIError, rpgWorldApi } from '@client';

import { rollTargetsQueryKey } from '@frontend/lib/query-keys';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import type { PrivateRoll } from '@backend/contexts/rolls/domain/roll-views';

import type { RollMode } from '@shared/dice/roll';

/** Past this, the roll's fate is unknown: the server may have rolled and published it. */
export const ROLL_TIMEOUT_MS = 10_000;

/** What the Battle asks the route: what to roll, where and how. Never a number. */
export interface RollAsk {
  target: 'self' | `party:${string}`;
  what: string;
  mode: RollMode;
}

export type RollOutcome =
  | { status: 'done'; roll: PrivateRoll }
  /** The server said no (4xx): not a failure, so no local roll is offered. */
  | { status: 'refused'; code: string; retryAfter?: number }
  /** The network or the server failed: the person may roll locally. */
  | { status: 'failed' }
  /** No answer in time: it may have reached the party. */
  | { status: 'unknown' }
  /** A roll was already on its way. */
  | { status: 'busy' };

/** A history entry for this person's own answer from the route. */
export function ownEntry(
  roll: PrivateRoll,
  who: HistoryEntry['who'],
  at = Date.now(),
): HistoryEntry {
  const partyId = roll.target.startsWith('party:') ? roll.target.slice('party:'.length) : undefined;
  return {
    id: roll.rollId,
    at,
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
  };
}

function classify(error: unknown): Exclude<RollOutcome, { status: 'done' | 'busy' }> {
  if (error instanceof DOMException && error.name === 'AbortError') return { status: 'unknown' };
  if (error instanceof APIError && error.status >= 400 && error.status < 500) {
    const data = (error.data ?? {}) as { error?: unknown; retryAfter?: unknown };
    return {
      status: 'refused',
      code: typeof data.error === 'string' ? data.error : error.message,
      ...(typeof data.retryAfter === 'number' && { retryAfter: data.retryAfter }),
    };
  }
  return { status: 'failed' };
}

/**
 * Rolls through `POST /api/rolls` (rolls design, section 7): the server rolls on the saved sheet;
 * this only says what, where and how. One roll at a time; the answer goes to the history. A 403
 * fetches the roll targets again: the person may have left the party.
 */
export function useRoll({
  characterId,
  history,
  who,
}: {
  characterId: string;
  history: { add(entry: HistoryEntry): void };
  who: HistoryEntry['who'];
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);

  const roll = useCallback(
    async (ask: RollAsk): Promise<RollOutcome> => {
      if (busy.current) return { status: 'busy' };
      busy.current = true;
      setPending(true);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ROLL_TIMEOUT_MS);
      try {
        const rolled = await rpgWorldApi.post<PrivateRoll>(
          '/api/rolls',
          { characterId, ...ask },
          { signal: controller.signal },
        );
        history.add(ownEntry(rolled, who));
        return { status: 'done', roll: rolled };
      } catch (error) {
        const outcome = classify(error);
        if (outcome.status === 'refused' && outcome.code === 'roll_error_forbidden') {
          void queryClient.invalidateQueries({ queryKey: rollTargetsQueryKey(characterId) });
        }
        return outcome;
      } finally {
        clearTimeout(timer);
        busy.current = false;
        setPending(false);
      }
    },
    [characterId, history, who, queryClient],
  );

  return { roll, pending };
}
