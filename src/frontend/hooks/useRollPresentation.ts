import { useCallback, useSyncExternalStore } from 'react';

import { useCurrentUser } from '@frontend/context/UserContext';
import { useDemo } from '@frontend/demo/DemoContext';
import { useMediaQuery } from '@frontend/hooks/useMediaQuery';
import {
  DEFAULT_PRESENTATION,
  type Presentation,
  isPresentation,
  presentationKey,
} from '@frontend/lib/rolls/roll-presentation';

// Choices that could not be saved (blocked storage): kept for this visit only
const memory = new Map<string, Presentation>();
const listeners = new Set<() => void>();

function read(key: string): Presentation {
  const remembered = memory.get(key);
  if (remembered) return remembered;
  try {
    const saved = localStorage.getItem(key);
    return isPresentation(saved) ? saved : DEFAULT_PRESENTATION;
  } catch {
    return DEFAULT_PRESENTATION;
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * How this account's rolls appear in this browser. A device that asks for reduced motion always
 * gets them at once (`reduced`), without changing what was chosen.
 */
export function useRollPresentation() {
  const { currentUser } = useCurrentUser();
  const { isDemo } = useDemo();
  const key = presentationKey(isDemo ? null : (currentUser?.id ?? null));
  const chosen = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => DEFAULT_PRESENTATION,
  );
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)') === true;

  const choose = useCallback(
    (next: Presentation) => {
      try {
        localStorage.setItem(key, next);
        memory.delete(key);
      } catch {
        memory.set(key, next);
      }
      for (const listener of listeners) listener();
    },
    [key],
  );

  return { chosen, choose, reduced, presentation: reduced ? ('instant' as const) : chosen };
}
