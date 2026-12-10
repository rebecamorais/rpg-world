import { useEffect, useMemo, useRef, useState } from 'react';

import { useNavParty } from '@frontend/components/character/sheet/useSheetTabs';
import { useCurrentUser } from '@frontend/context/UserContext';
import { useDemo } from '@frontend/demo/DemoContext';
import { useHiddenRolls } from '@frontend/hooks/useHiddenRolls';
import { useRollTargets } from '@frontend/hooks/useRollTargets';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { browserStorage } from '@frontend/lib/rolls/roll-history';
import {
  type RollTargetChoice,
  pickTarget,
  readTargetPreference,
  suggestedTarget,
  writeTargetPreference,
} from '@frontend/lib/rolls/roll-target';

/** Where this character's rolls go (plan of #366, decisions 7 and 9). Never a party in the demo. */
export function useBattleTarget(characterId: string) {
  const { isDemo } = useDemo();
  const { currentUser } = useCurrentUser();
  const userId = currentUser?.id ?? null;
  const query = useRollTargets(characterId, { enabled: !isDemo });
  const targets = useMemo(() => (isDemo ? [] : (query.data ?? [])), [isDemo, query.data]);
  // The GM reading the sheet at their table rolls there first
  const { partyId: sheetParty } = useSheetSource(characterId);
  const navParty = useNavParty() ?? sheetParty;
  const [chosenNow, setChosenNow] = useState<RollTargetChoice | null>(null);
  const value = isDemo ? 'self' : pickTarget({ chosenNow, navPartyId: navParty, targets });
  const marked = targets.find((p) => p.partyId === value);
  const name = marked?.name ?? null;
  const { hidden, setHidden } = useHiddenRolls(marked?.gm ? marked.partyId : null);
  const preference = useMemo(
    () => (userId && !isDemo ? readTargetPreference(browserStorage, userId, characterId) : null),
    [userId, isDemo, characterId],
  );

  // A party that leaves the list while marked: say so, and the roll goes only to me (decision 9)
  const [removedFrom, setRemovedFrom] = useState<string | null>(null);
  const lastParty = useRef<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!query.isSuccess) return;
    const last = lastParty.current;
    if (last && !targets.some((p) => p.partyId === last.id)) {
      setRemovedFrom(last.name);
      // Only me from now on, never another party by itself, nor this one if it comes back
      setChosenNow('self');
      lastParty.current = null;
    }
    if (value !== 'self' && name) lastParty.current = { id: value, name };
    if (value === 'self' && chosenNow === 'self') lastParty.current = null;
  }, [targets, query.isSuccess, value, name, chosenNow]);

  return {
    targets,
    /** The list as the server gave it, for the channel. */
    listed: query.data,
    value,
    party: marked ? { id: marked.partyId, name: marked.name } : null,
    /** The marked party, when this character is in its combat. */
    combatParty: marked?.inCombat ? marked.partyId : undefined,
    suggestion: suggestedTarget(preference, targets),
    removedFrom,
    /** Only the GM of the marked party may roll hidden there. */
    canHide: marked?.gm === true,
    hidden,
    setHidden,
    choose(choice: RollTargetChoice) {
      setChosenNow(choice);
      setRemovedFrom(null);
      if (choice !== 'self' && userId) {
        writeTargetPreference(browserStorage, userId, characterId, choice);
      }
    },
  };
}
