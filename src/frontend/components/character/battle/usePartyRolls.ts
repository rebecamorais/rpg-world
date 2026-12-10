import { useCallback } from 'react';

import type { RollSession } from '@frontend/components/rolls/RollSession';
import { useCurrentUser } from '@frontend/context/UserContext';
import { useParty } from '@frontend/hooks/useParty';
import { type RollTargetView, useTargetChannel } from '@frontend/hooks/useRollTargets';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import type { PublicRoll } from '@backend/contexts/rolls/domain/roll-views';

/**
 * Hears the marked party's rolls, named by its roster (plan of #366, decision 10), and puts them in
 * the history as they come: nobody waits for another person's dice. Only this person's own roll,
 * known by its request id, goes to the session first, which may still have it in the air.
 */
export function usePartyRolls({
  partyId,
  listed,
  characterId,
  session,
}: {
  partyId: string | null;
  listed: readonly RollTargetView[] | undefined;
  characterId: string;
  session: RollSession;
}) {
  const { currentUser } = useCurrentUser();
  const userId = currentUser?.id ?? null;
  const { party } = useParty(partyId ?? '');
  const { controller, who, history } = session;
  const { add } = history;

  const onRoll = useCallback(
    (roll: PublicRoll) => {
      const person = party?.people.find((p) => p.userId === roll.actorId);
      const characterName = roll.characterId
        ? party?.roster.find((c) => c.characterId === roll.characterId)?.name
        : undefined;
      const entry: HistoryEntry = {
        id: roll.rollId,
        at: Date.now(),
        origin: 'party',
        local: false,
        partyId: partyId ?? undefined,
        ...(roll.characterId && { characterId: roll.characterId }),
        who: {
          actor: person?.username ?? undefined,
          character: characterName,
          gm: person?.status === 'gm',
        },
        what: roll.what,
        type: roll.type,
        mode: roll.mode,
        parts: roll.parts,
        ...(roll.markers && { markers: roll.markers }),
        total: roll.total,
        displayTotal: roll.displayTotal,
        ...(roll.label && { label: roll.label }),
        ...(roll.itemRef && { itemRef: roll.itemRef }),
      };
      const mine = roll.actorId === userId;
      if (mine) entry.requestId = roll.requestId;
      const own: HistoryEntry = { ...entry, origin: 'own', who, characterId, published: true };
      if (mine && controller.heard(roll.requestId, own)) return;
      add(entry);
    },
    [party, partyId, userId, who, characterId, controller, add],
  );
  return useTargetChannel(partyId, listed, onRoll);
}
