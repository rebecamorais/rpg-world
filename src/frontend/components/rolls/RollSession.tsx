'use client';

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { useCurrentUser } from '@frontend/context/UserContext';
import { useDemo } from '@frontend/demo/DemoContext';
import { useOnline } from '@frontend/hooks/useOnline';
import { useRollHistory } from '@frontend/hooks/useRollHistory';
import { useRollPresentation } from '@frontend/hooks/useRollPresentation';
import { recallRoll } from '@frontend/lib/rolls/ask-roll';
import { pendingKey, pendingRoll } from '@frontend/lib/rolls/pending-roll';
import { type RollAnswer, createRollController } from '@frontend/lib/rolls/roll-controller';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import type { D20Mode, RollRequest } from './roll-request';
import { useCriticalMarks } from './useCriticalMarks';
import { useDiceStage } from './useDiceStage';

type Ask = (requestId: string) => Promise<RollAnswer<HistoryEntry>>;

function useRollSessionState(rollerId: string, rollerName: string | undefined) {
  const { currentUser } = useCurrentUser();
  const { isDemo } = useDemo();
  const userId = isDemo ? null : (currentUser?.id ?? null);
  const history = useRollHistory();
  const marks = useCriticalMarks();
  const look = useRollPresentation();
  const stage = useDiceStage();
  const online = useOnline();
  const [mode, setMode] = useState<D20Mode>('normal');
  const who = useMemo(() => (rollerName ? { character: rollerName } : {}), [rollerName]);
  const pending = useMemo(
    () => (userId ? pendingRoll<RollRequest>(pendingKey(userId, rollerId)) : null),
    [userId, rollerId],
  );
  const [controller] = useState(() =>
    createRollController<RollRequest, HistoryEntry>({
      recall: (requestId) => recallRoll(requestId, who),
      onSettled: (requestId) => pending?.clear(requestId),
    }),
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  const { add } = history;
  const { afterRoll } = marks;
  useEffect(() => {
    controller.setHandlers({
      onResult(request, roll, { recovered, outdated }) {
        // The time it appeared, so the newest is always on top
        add({ ...roll, at: Date.now() });
        if (!outdated) afterRoll(request, !!roll.markers?.critical);
        // Given back when the answer was lost; now it was used after all
        const spent = request.spentMode;
        if (recovered && spent) setMode((now) => (now === spent ? 'normal' : now));
      },
      onNoResult({ spentMode }) {
        if (spentMode) setMode((now) => (now === 'normal' ? spentMode : now));
      },
    });
  }, [controller, add, afterRoll]);

  // Leaving the sheet: what is in the air goes to the history, not nowhere
  useEffect(() => controller.attach(), [controller]);

  // The page was loaded again in the middle of a roll: look for its answer
  useEffect(() => {
    const left = pending?.read();
    if (left) controller.resume(left.id, left.request);
  }, [controller, pending]);

  // Back online: the lost answer may be there
  useEffect(() => {
    if (online) void controller.check();
  }, [online, controller]);

  const chosen = look.presentation;
  const { accepts } = stage;
  /** False when the press repeats a roll on its way; it then spends nothing. */
  const roll = useCallback(
    (request: RollRequest, ask: Ask, { deliberate = false, local = false } = {}): boolean => {
      const taken = controller.roll(request, {
        // Dice still loading, broken, or too many for the table: drawn flat
        look: chosen === 'immersive' && !accepts(request) ? 'quick' : chosen,
        deliberate,
        ask(requestId) {
          // One made here has no answer to come back for
          if (!local) pending?.save(requestId, request);
          return ask(requestId);
        },
      });
      // Another one may have been picked since, when this repeats a lost roll on this device
      const spent = request.spentMode;
      if (taken && spent) setMode((now) => (now === spent ? 'normal' : now));
      return taken;
    },
    [controller, chosen, accepts, pending],
  );

  return { state, roll, controller, history, marks, mode, setMode, look, stage, who };
}

export type RollSession = ReturnType<typeof useRollSessionState>;

const RollSessionContext = createContext<RollSession | null>(null);

/**
 * The rolls of one roller (a character, or a person at the table), above the pages that show them:
 * changing tabs neither loses a roll on its way nor the last result. Any screen inside it rolls
 * and shows rolls through `useRollSession`; nothing here knows a game's rules.
 */
export function RollSessionProvider({
  rollerId,
  rollerName,
  children,
}: {
  /** Whose rolls these are: one that a reload interrupted is found again by it. */
  rollerId: string;
  /** The character the history says rolled; none when the person rolls as themselves. */
  rollerName?: string;
  children: ReactNode;
}) {
  const session = useRollSessionState(rollerId, rollerName);
  return <RollSessionContext value={session}>{children}</RollSessionContext>;
}

export function useRollSession(): RollSession {
  const session = useContext(RollSessionContext);
  if (!session) throw new Error('useRollSession outside RollSessionProvider');
  return session;
}
