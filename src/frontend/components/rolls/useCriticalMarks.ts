import { useCallback, useState } from 'react';

import type { RollRequest } from './roll-request';

/**
 * Which actions' next damage is critical (plan of #366, decision 11): marked by itself after a
 * critical hit of that action, changed by hand, and cleared by that action's next attack. Every
 * damage line of a critical hit doubles its dice, so rolling one line keeps the mark for the next.
 */
export function useCriticalMarks() {
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set());

  const set = useCallback((actionId: string, critical: boolean) => {
    setMarked((current) => {
      const next = new Set(current);
      if (critical) next.add(actionId);
      else next.delete(actionId);
      return next;
    });
  }, []);

  /**
   * After a roll: a critical attack marks its action, any other clears the mark it found. One made
   * by hand while the dice were landing is newer than the attack, and stays.
   */
  const afterRoll = useCallback(
    (request: Pick<RollRequest, 'what' | 'actionId' | 'foundMark'>, critical: boolean) => {
      const { actionId, what, foundMark } = request;
      if (!actionId || !what.endsWith(':attack')) return;
      if (critical || foundMark) set(actionId, critical);
    },
    [set],
  );

  return { marked, set, afterRoll };
}
