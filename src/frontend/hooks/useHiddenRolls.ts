import { useCallback, useSyncExternalStore } from 'react';

import { useCurrentUser } from '@frontend/context/UserContext';
import { hiddenChoiceKey, readHidden, writeHidden } from '@frontend/lib/rolls/hidden-choice';

const subscribe = (listener: () => void) => {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
};

/** The GM's "hidden" for one party; always off with no party, or one this person doesn't run. */
export function useHiddenRolls(partyId: string | null) {
  const { currentUser } = useCurrentUser();
  const key = currentUser && partyId ? hiddenChoiceKey(currentUser.id, partyId) : null;
  const hidden = useSyncExternalStore(
    subscribe,
    () => key !== null && readHidden(key),
    () => false,
  );
  const setHidden = useCallback(
    (value: boolean) => {
      if (!key) return;
      writeHidden(key, value);
      // The browser tells only the other tabs
      window.dispatchEvent(new StorageEvent('storage', { key }));
    },
    [key],
  );
  return { hidden, setHidden };
}
