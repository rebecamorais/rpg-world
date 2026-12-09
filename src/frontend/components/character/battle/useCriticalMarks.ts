import { useCallback, useState } from 'react';

import type { RollRequest } from './roll-request';

/**
 * Which actions' next damage is critical (plan of #366, decision 11): marked by itself after a
 * critical hit of that action, changed by hand, and cleared once that action's damage is rolled.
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

  /** After a roll: a critical attack marks its action, a damage roll clears it. */
  const afterRoll = useCallback(
    (request: Pick<RollRequest, 'what' | 'actionId'>, critical: boolean) => {
      if (!request.actionId) return;
      if (request.what.endsWith(':attack')) {
        if (critical) set(request.actionId, true);
      } else {
        set(request.actionId, false);
      }
    },
    [set],
  );

  return { marked, set, afterRoll };
}
