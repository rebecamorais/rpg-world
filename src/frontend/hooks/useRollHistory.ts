import { useMemo, useSyncExternalStore } from 'react';

import { useCurrentUser } from '@frontend/context/UserContext';
import { useDemo } from '@frontend/demo/DemoContext';
import {
  type HistoryEntry,
  browserStorage,
  historyKey,
  rollHistory,
} from '@frontend/lib/rolls/roll-history';

interface HistoryState {
  entries: HistoryEntry[];
  available: boolean;
}

// The server has no history: the page renders without one and the browser fills it in
const ON_SERVER: HistoryState = { entries: [], available: true };

/** A history in the browser's storage as an external store: read once per change. */
function historyStore(key: string) {
  const history = rollHistory(browserStorage, key);
  const listeners = new Set<() => void>();
  let snapshot: HistoryState | null = null;
  const changed = () => {
    snapshot = null;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      // Another tab wrote the same key (or cleared the storage)
      const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === key) changed();
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
      };
    },
    getSnapshot: () => (snapshot ??= history.read()),
    add(entry: HistoryEntry) {
      history.add(entry);
      changed();
      // The browser tells only the other tabs; here another sheet may be open by now, when the
      // answer to a roll of the one that was left arrives
      window.dispatchEvent(new StorageEvent('storage', { key }));
    },
  };
}

/**
 * This account's roll history in this browser (the demo has its own), kept in step with other
 * tabs through the `storage` event. `available` is false when the browser refuses the storage:
 * the Battle still rolls, without a history.
 */
export function useRollHistory() {
  const { currentUser } = useCurrentUser();
  const { isDemo } = useDemo();
  const key = historyKey(isDemo ? null : (currentUser?.id ?? null));
  const store = useMemo(() => historyStore(key), [key]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, () => ON_SERVER);
  return { ...state, add: store.add };
}
