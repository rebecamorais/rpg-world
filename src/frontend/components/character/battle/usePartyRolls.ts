import { useCallback } from 'react';

import type { RollSession } from '@frontend/components/rolls/RollSession';
import { useCurrentUser } from '@frontend/context/UserContext';
import { useParty } from '@frontend/hooks/useParty';
import { type RollTargetView, useTargetChannel } from '@frontend/hooks/useRollTargets';
import { type HistoryEntry, REVEALED } from '@frontend/lib/rolls/roll-history';

import type { PublicRoll, RevealedRoll } from '@backend/contexts/rolls/domain/roll-views';

interface PartyRolls {
  partyId: string | null;
  /** Whose rolls the session makes; null when the person rolls as themselves. */
  characterId: string | null;
  session: RollSession;
}

/**
 * What to do with a roll heard from a party, named by its roster (plan of #366, decision 10): it
 * goes to the history as it comes, since nobody waits for another person's dice. Only this person's
 * own roll, known by its request id, goes to the session first, which may still have it in the air.
 */
export function useHeardRoll({ partyId, characterId, session }: PartyRolls) {
  const { currentUser } = useCurrentUser();
  const userId = currentUser?.id ?? null;
  const { party } = useParty(partyId ?? '');
  const { controller, who, history } = session;
  const { add } = history;

  return useCallback(
    (roll: PublicRoll | RevealedRoll) => {
      if ('revealed' in roll) {
        // Already the GM's own entry on the device that revealed it: the history keeps that one
        add({
          id: roll.rollId,
          at: Date.now(),
          origin: 'party',
          local: false,
          partyId: partyId ?? undefined,
          who: { gm: true },
          what: REVEALED,
          type: 'free',
          mode: 'normal',
          parts: [],
          total: roll.displayTotal,
          displayTotal: roll.displayTotal,
        });
        return;
      }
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
}

/** Hears the marked party's rolls while the server lists it. */
export function usePartyRolls({
  listed,
  ...rolls
}: PartyRolls & { listed: readonly RollTargetView[] | undefined }) {
  return useTargetChannel(rolls.partyId, listed, useHeardRoll(rolls));
}
