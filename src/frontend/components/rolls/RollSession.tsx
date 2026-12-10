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

import { useOnline } from '@frontend/hooks/useOnline';
import { useRollHistory } from '@frontend/hooks/useRollHistory';
import { useRollPresentation } from '@frontend/hooks/useRollPresentation';
import { recallRoll } from '@frontend/lib/rolls/ask-roll';
import { type RollAnswer, createRollController } from '@frontend/lib/rolls/roll-controller';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import type { D20Mode, RollRequest } from './roll-request';
import { useCriticalMarks } from './useCriticalMarks';

type Ask = (requestId: string) => Promise<RollAnswer<HistoryEntry>>;

function useRollSessionState(rollerName: string) {
  const history = useRollHistory();
  const marks = useCriticalMarks();
  const look = useRollPresentation();
  const online = useOnline();
  const [mode, setMode] = useState<D20Mode>('normal');
  const who = useMemo(() => ({ character: rollerName }), [rollerName]);
  const [controller] = useState(() =>
    createRollController<RollRequest, HistoryEntry>({
      recall: (requestId) => recallRoll(requestId, { character: rollerName }),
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

  // Back online: the lost answer may be there
  useEffect(() => {
    if (online) void controller.check();
  }, [online, controller]);

  const chosen = look.presentation;
  /** False when the press repeats a roll on its way; it then spends nothing. */
  const roll = useCallback(
    (request: RollRequest, ask: Ask, { deliberate = false } = {}): boolean => {
      const taken = controller.roll(request, { look: chosen, ask, deliberate });
      // Another one may have been picked since, when this repeats a lost roll on this device
      const spent = request.spentMode;
      if (taken && spent) setMode((now) => (now === spent ? 'normal' : now));
      return taken;
    },
    [controller, chosen],
  );

  return { state, roll, controller, history, marks, mode, setMode, look, who };
}

export type RollSession = ReturnType<typeof useRollSessionState>;

const RollSessionContext = createContext<RollSession | null>(null);

/**
 * The rolls of one roller (a character, or a person at the table), above the pages that show them:
 * changing tabs neither loses a roll on its way nor the last result. Any screen inside it rolls
 * and shows rolls through `useRollSession`; nothing here knows a game's rules.
 */
export function RollSessionProvider({
  rollerName,
  children,
}: {
  /** Who the history says rolled. */
  rollerName: string;
  children: ReactNode;
}) {
  const session = useRollSessionState(rollerName);
  return <RollSessionContext value={session}>{children}</RollSessionContext>;
}

export function useRollSession(): RollSession {
  const session = useContext(RollSessionContext);
  if (!session) throw new Error('useRollSession outside RollSessionProvider');
  return session;
}
