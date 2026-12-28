'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';

/** A change to the draft: the fields to set, or a function of the current draft that returns them. */
export type DraftPatch<T> = Partial<T> | ((draft: T) => Partial<T>);

/** The fields a patch sets on `draft`. */
export const resolvePatch = <T>(patch: DraftPatch<T>, draft: T): Partial<T> =>
  typeof patch === 'function' ? patch(draft) : patch;

type Edits<T> = Partial<T> | null;

/** The pending edits and the server copy they were made on (see `rebase`). */
interface DraftEdits<T> {
  edits: Edits<T>;
  base: T | undefined;
}

type DraftAction<T> =
  | { type: 'update'; patch: DraftPatch<T>; base: T; saving: boolean }
  | { type: 'commit'; saved: Edits<T>; base: T }
  | { type: 'saved'; patch: DraftPatch<T>; saved: Partial<T>; base: T }
  | { type: 'discard' };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** How deep maps merge: the map's entries (a skill, a spell level) and each entry's own fields. */
const MERGE_DEPTH = 2;

/**
 * An edited value on top of a newer server copy. An edit of a map carries the whole map, so what
 * it did not change (compared with `base`, the copy it was made on) comes from the server: else it
 * would undo what another device saved in the same map. Changed on both sides, the edit stays.
 */
export function mergeEdit(
  base: unknown,
  edit: unknown,
  server: unknown,
  depth = MERGE_DEPTH,
): unknown {
  if (depth === 0 || !isMap(edit) || !isMap(server)) return same(edit, base) ? server : edit;
  const before = isMap(base) ? base : {};
  const merged: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(server), ...Object.keys(edit)])) {
    const value = mergeEdit(before[key], edit[key], server[key], depth - 1);
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

/** The edits moved from the server copy they were made on to the one there is now. */
function rebase<T>({ edits, base }: DraftEdits<T>, server: T | undefined): Edits<T> {
  if (!edits || !base || !server || base === server) return edits;
  const moved: Partial<T> = {};
  for (const [key, value] of Object.entries(edits) as [keyof T, T[keyof T]][]) {
    moved[key] =
      isMap(value) && isMap(server[key])
        ? (mergeEdit(base[key], value, server[key]) as T[keyof T])
        : value;
  }
  return moved;
}

function reducer<T>(state: DraftEdits<T>, action: DraftAction<T>): DraftEdits<T> {
  if (action.type === 'discard') return { edits: null, base: undefined };
  // On the same copy as the action, so unchanged parts of an edited map don't count as edits
  const { base } = action;
  const edits = rebase(state, base);
  switch (action.type) {
    case 'update': {
      const patch = resolvePatch(action.patch, { ...base, ...edits });
      const next = { ...edits, ...patch };
      // Back to the saved value: nothing to save, and a refetch must show through. Not with a save
      // in flight: then this edit is what puts the old value back once that save lands
      if (!action.saving) {
        for (const key of Object.keys(next) as (keyof T)[]) {
          if (same(next[key], base[key])) delete next[key];
        }
      }
      return Object.keys(next).length > 0
        ? { edits: next, base }
        : { edits: null, base: undefined };
    }
    case 'commit': {
      if (edits === action.saved || !edits) return { edits: null, base: undefined };
      // Keeps what the user typed while the save was in flight. Compared by value: a background
      // save landing meanwhile rebuilds the edits object without changing what is in it
      const saved: Partial<T> = action.saved ?? {};
      const rest: Partial<T> = {};
      for (const [key, value] of Object.entries(edits) as [keyof T, T[keyof T]][]) {
        if (!(key in saved) || !same(value, saved[key])) rest[key] = value;
      }
      return Object.keys(rest).length > 0
        ? { edits: rest, base }
        : { edits: null, base: undefined };
    }
    case 'saved': {
      if (!edits) return state;
      // A saved field that was also edited keeps the edit, with the patch applied on top of it
      // (a hit die tap keeps the unsaved die). It stops being an edit once it matches what was saved
      const patched = resolvePatch(action.patch, { ...base, ...edits });
      const rest: Partial<T> = {};
      for (const [key, value] of Object.entries(edits) as [keyof T, T[keyof T]][]) {
        if (!(key in action.saved)) {
          rest[key] = value;
          continue;
        }
        // The patch may do less on the draft than it did on the server (an Undo leaves alone what
        // no longer holds the value it set): what it left there comes from what was saved
        const edit = key in patched ? patched[key] : value;
        const merged = mergeEdit(base[key], edit, action.saved[key]) as T[keyof T];
        if (!same(merged, action.saved[key])) rest[key] = merged;
      }
      // The server copy has the patch now, so what is left was made on top of it: on the older
      // base, the next tap on the same map would look like the person's edit and not show
      return Object.keys(rest).length > 0
        ? { edits: rest, base: { ...base, ...action.saved } }
        : { edits: null, base: undefined };
    }
  }
}

/**
 * Local edits on top of server data. The draft is derived (server data + edits), so a refetch
 * shows up right away without overwriting what the user changed, and `update` / `commit` /
 * `discard` keep the same identity across renders. In an edited map only what was changed is kept
 * over a refetch (see `mergeEdit`).
 * `latest` (stable) reads the server data now, for a save made right after another one landed and
 * before the render that shows it.
 */
export function useDraft<T extends object>(server: T | undefined, latest?: () => T | undefined) {
  const [state, dispatch] = useReducer(reducer<T>, { edits: null, base: undefined });
  const edits = useMemo(() => rebase(state, server), [state, server]);

  const draft = useMemo(() => (server ? ({ ...server, ...edits } as T) : null), [server, edits]);

  // Read by the stable callbacks below; refs are only written after render
  const serverRef = useRef(server);
  const editsRef = useRef(edits);
  const savesInFlight = useRef(0);
  useEffect(() => {
    serverRef.current = server;
    editsRef.current = edits;
  });

  const readBase = useCallback(() => latest?.() ?? serverRef.current, [latest]);

  /** Ignored until the server data arrives. */
  const update = useCallback((patch: DraftPatch<T>) => {
    const base = serverRef.current;
    if (base) dispatch({ type: 'update', patch, base, saving: savesInFlight.current > 0 });
  }, []);

  /**
   * Saves with `persist` (the whole draft, and just the edits on top of `base`) and, once it
   * resolves, drops the edits that were saved. The caller's mutation should put the saved data in
   * the query cache, which becomes the draft.
   */
  const commit = useCallback(
    async (persist: (draft: T, edits: Partial<T>, base: T) => Promise<unknown>) => {
      const base = readBase();
      const saved = editsRef.current;
      if (!base) return;
      savesInFlight.current += 1;
      try {
        await persist({ ...base, ...saved } as T, saved ?? {}, base);
      } finally {
        savesInFlight.current -= 1;
      }
      dispatch({ type: 'commit', saved, base });
    },
    [readBase],
  );

  /**
   * Saves `patch` right away, applied to the server data and not to the draft, so the other edits
   * stay pending. `persist` gets the server data with the patch applied, the fields the patch set,
   * and the server data it started from. Once it resolves, those fields stop being edits: the
   * server copy has them now (an edited field keeps the rest of its edit, see 'saved').
   */
  const saveFields = useCallback(
    async (
      patch: DraftPatch<T>,
      persist: (saved: T, fields: Partial<T>, base: T) => Promise<unknown>,
    ) => {
      const base = readBase();
      if (!base) return;
      const fields = resolvePatch(patch, base);
      savesInFlight.current += 1;
      try {
        await persist({ ...base, ...fields } as T, fields, base);
      } finally {
        savesInFlight.current -= 1;
      }
      dispatch({ type: 'saved', patch, saved: fields, base });
    },
    [readBase],
  );

  const discard = useCallback(() => dispatch({ type: 'discard' }), []);

  return { draft, isDirty: edits !== null, update, commit, saveFields, discard };
}
