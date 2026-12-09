import { useQuery } from '@tanstack/react-query';

import { rpgWorldApi } from '@client';

import { usePartyChannel } from '@frontend/hooks/usePartyChannel';
import { rollTargetsQueryKey } from '@frontend/lib/query-keys';

import type { RollTargetView } from '@backend/contexts/rolls/application/roll-targets.use-case';
import type { PublicRoll } from '@backend/contexts/rolls/domain/roll-views';

export type { RollTargetView };

/**
 * The parties this person may roll the character to, from the server (the same rule as the roll
 * route). Fetched again when a party notice says the table changed, and after a 403 on a roll.
 */
export function useRollTargets(characterId: string, { enabled = true } = {}) {
  return useQuery({
    queryKey: rollTargetsQueryKey(characterId),
    queryFn: () => rpgWorldApi.get<RollTargetView[]>(`/api/characters/${characterId}/roll-targets`),
    enabled: enabled && !!characterId,
    retry: false,
  });
}

/**
 * Hears the rolls of the marked party only while the server still lists it (plan of #366,
 * decisions 9 and 10; owner's decision 2): a party that leaves the list closes the channel, and
 * marking another party moves the subscription there. The database's channel policy is what keeps
 * an outsider out; closing it here is one more layer, never the only one.
 */
export function useTargetChannel(
  partyId: string | null,
  targets: readonly RollTargetView[] | undefined,
  onRoll: (roll: PublicRoll) => void,
) {
  const listening = partyId && targets?.some((t) => t.partyId === partyId) ? partyId : null;
  return { ...usePartyChannel(listening, { onRoll }), listening };
}
