import { useEffect, useSyncExternalStore } from 'react';

import type { ART as ArtMap } from './art';

/*
 * The effect drawings are about 280 kB of SVG markup (50 kB gzipped), and only an open spell card
 * draws one. They are their own chunk: the spellbook asks for it once there are spells to open
 * (`usePreloadArt`), well before a tap can open a card, and a drawing waits for it without an
 * error when the chunk can't be fetched (offline): the card just has no motif until it arrives.
 */

type Art = typeof ArtMap;

let loaded: Art | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Fetches the drawings once; a failed fetch is forgotten, so the next ask tries again. */
export function loadArt(): Promise<void> {
  pending ??= import('./art').then(
    (module) => {
      loaded = module.ART;
      listeners.forEach((listener) => listener());
    },
    () => {
      pending = null;
    },
  );
  return pending;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The drawings once they have arrived (null before), for a component that paints one. */
export function useArt(): Art | null {
  const art = useSyncExternalStore(
    subscribe,
    () => loaded,
    () => null,
  );
  useEffect(() => {
    if (!art) void loadArt();
  }, [art]);
  return art;
}

/** Starts the fetch when `active`, ahead of the first card that needs a drawing. */
export function usePreloadArt(active: boolean) {
  useEffect(() => {
    if (active) void loadArt();
  }, [active]);
}
