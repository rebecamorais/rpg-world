'use client';

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useParams } from 'next/navigation';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { FieldValidityProvider } from '@frontend/context/FieldValidityContext';
import { type CheckedSave, useCharacter } from '@frontend/hooks/useCharacter';
import { type DraftPatch, useDraft } from '@frontend/hooks/useDraft';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { characterChanges } from '@frontend/lib/character-changes';

import { splitPlay } from '@shared/systems/dnd5e/play-changes';
import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

/*
 * The character sheet's state, split in three so a component re-renders only for what it reads:
 * - state: the draft being edited (changes on every keystroke);
 * - actions: stable functions to change and save it (never change, safe in memo deps);
 * - meta: loading, saving and error flags.
 * Lore and spells are not here: each tab loads its own (see LoreTab, SpellsTab).
 */

export interface CharacterState {
  character: DnD5eCharacter | null;
  /** Edits not saved yet. */
  isDirty: boolean;
  /** The server copy, without the edits: what a play save (`saveNow`) is checked against. */
  saved?: DnD5eCharacter | null;
}

/** What a `saveNow` saved: the server copy it started from and the fields it set on it. */
export interface PlaySave {
  base: DnD5eCharacter;
  fields: Partial<DnD5eCharacter>;
}

export interface CharacterActions {
  /** Changes the draft: `update({ ac: 15 })` or a patch from `lib/character-sheet-updates`. */
  update: (patch: DraftPatch<DnD5eCharacter>) => void;
  save: () => Promise<void>;
  /**
   * Saves this patch at once, leaving the other edits pending: what changes during play (hit
   * points) doesn't wait for the save button. A function patch reads the server copy, not the
   * draft, so a pending edit in the same field isn't saved with it. Only what changed is sent.
   * The sheet shows it at once and the save runs in the background, without "Saving…" or a lock.
   * Rejects when the save fails: the error is shown with "Try again" and the fields go back to
   * what the server has. Offline it fails at once; nothing waits to be sent later.
   * Resolves with what was saved, for an Undo: a function patch runs again on the draft, so what
   * it notes on the side may not be about the server.
   */
  saveNow: (
    patch: DraftPatch<DnD5eCharacter>,
    /** `everySlot`: a rest gives back every spell level, also the ones that look unspent here. */
    options?: { everySlot?: boolean },
  ) => Promise<PlaySave | void>;
  /**
   * Saves one change whole, at once and against the sheet's revision, as `save` does: for what edits
   * the sheet rather than plays it, in fields that must change together. Not optimistic (see
   * `isChanging`); the other edits stay pending. Never rejects: a failure shows its error, with
   * "Try again" when there is a `retry`, and a conflict sets `conflict`.
   */
  saveChecked: (patch: DraftPatch<DnD5eCharacter>, retry?: () => void) => Promise<CheckedSave>;
  /** Drops the unsaved edits. */
  discard: () => void;
  /** After a conflict: fetches what the other device saved, keeping the draft on top of it. */
  reload?: () => Promise<void>;
}

export interface CharacterMeta {
  id: string;
  isLoading: boolean;
  isSaving: boolean;
  /** A `saveChecked` is on its way: what it may change waits for it. */
  isChanging?: boolean;
  /** Translated load error, if any. */
  error: string | null;
  /** The last save was refused: the sheet changed elsewhere since it loaded. */
  conflict?: boolean;
}

const StateContext = createContext<CharacterState | null>(null);
const ActionsContext = createContext<CharacterActions | null>(null);
const MetaContext = createContext<CharacterMeta | null>(null);

/** Provides already-built values. The app uses CharacterProvider; tests can use this directly. */
export function CharacterContextProvider({
  state,
  actions,
  meta,
  children,
}: {
  state: CharacterState;
  actions: CharacterActions;
  meta: CharacterMeta;
  children: ReactNode;
}) {
  return (
    <MetaContext.Provider value={meta}>
      <ActionsContext.Provider value={actions}>
        <StateContext.Provider value={state}>
          {/* The sheet's number fields report here; saving waits while one is invalid */}
          <FieldValidityProvider>{children}</FieldValidityProvider>
        </StateContext.Provider>
      </ActionsContext.Provider>
    </MetaContext.Provider>
  );
}

/**
 * Loads the character of the current route (or `characterId`) and keeps the sheet's draft. `initialCharacter` is
 * the one the server already loaded, so the sheet opens without fetching it again.
 */
export function CharacterProvider({
  initialCharacter,
  characterId,
  children,
}: {
  initialCharacter?: DnD5eCharacter;
  /** A sheet shown outside its own route (the party's sheet viewer) names its character. */
  characterId?: string;
  children: ReactNode;
}) {
  const params = useParams();
  const id = characterId ?? (params?.id as string);
  const t = useTranslations('characters');
  const { getErrorMessage } = useErrorMessage();

  const {
    character: fetched,
    isLoading,
    error,
    updateCharacter,
    saveQuietly,
    saveChecked: sendChecked,
    collides,
    latest,
    isSaving,
    conflict,
    reload,
  } = useCharacter(id, { initial: initialCharacter });
  const { draft, isDirty, update, commit, saveFields, discard } = useDraft(fetched, latest);

  // The saves that carry the sheet's revision go one at a time: each needs the one before's
  const turn = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = useCallback(<R,>(work: () => Promise<R>): Promise<R> => {
    const done = turn.current.then(work);
    turn.current = done.catch(() => {});
    return done;
  }, []);

  // A double click lands before the button shows it's saving: the second one is ignored here
  const saving = useRef(false);
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await inTurn(() =>
        commit((character, edits, base) =>
          updateCharacter({ character, changes: characterChanges(base, edits) }),
        ),
      );
      toast.success(t('saveSuccess'));
    } catch {
      // useCharacter already shows the error (or the conflict, on the save bar)
    } finally {
      saving.current = false;
    }
  }, [commit, updateCharacter, t, inTurn]);

  const [changing, setChanging] = useState(0);
  const saveChecked = useCallback(
    async (patch: DraftPatch<DnD5eCharacter>, retry?: () => void) => {
      setChanging((count) => count + 1);
      try {
        return await inTurn(() => sendChecked(patch, retry));
      } finally {
        setChanging((count) => count - 1);
      }
    },
    [inTurn, sendChecked],
  );

  const saveNow = useCallback(
    async (patch: DraftPatch<DnD5eCharacter>, options?: { everySlot?: boolean }) => {
      // An Undo of a rest, say, while the pact slots are being moved: it reads the sheet after that
      if (collides(patch)) await turn.current;
      let saved: PlaySave | undefined;
      await saveFields(patch, async (character, fields, base) => {
        saved = { base, fields };
        // Key by key for the merged maps: a tap on one resource box doesn't resend the others
        // A tap that only spends sends the count, not the maximum around it (see splitPlay)
        const changed = characterChanges(base, fields);
        // A rest sends the slots even when they all look unspent here (see `everySlot`)
        if (options?.everySlot && fields.spellSlots) changed.spellSlots = fields.spellSlots;
        const changes = splitPlay(base, changed, options);
        if (Object.keys(changes).length > 0) await saveQuietly({ character, changes });
      });
      return saved;
    },
    [saveFields, saveQuietly, collides],
  );

  // Dropping the edits after a conflict also brings what the other device saved
  const conflictRef = useRef(conflict);
  useEffect(() => {
    conflictRef.current = conflict;
  });
  const discardEdits = useCallback(() => {
    discard();
    if (conflictRef.current) void reload();
  }, [discard, reload]);

  const state = useMemo(
    () => ({ character: draft, isDirty, saved: fetched ?? null }),
    [draft, isDirty, fetched],
  );
  const actions = useMemo(
    () => ({ update, save, saveNow, saveChecked, discard: discardEdits, reload }),
    [update, save, saveNow, saveChecked, discardEdits, reload],
  );
  const meta = useMemo(
    () => ({
      id,
      isLoading,
      // With edits pending, their Save waits for the change on its way
      isSaving: isSaving || (isDirty && changing > 0),
      isChanging: changing > 0,
      error: error ? getErrorMessage(error) : null,
      conflict,
    }),
    [id, isLoading, isSaving, isDirty, changing, error, getErrorMessage, conflict],
  );

  return (
    <CharacterContextProvider state={state} actions={actions} meta={meta}>
      {children}
    </CharacterContextProvider>
  );
}

function useRequired<T>(context: React.Context<T | null>): T {
  const value = useContext(context);
  if (!value) throw new Error('Character hooks must be used within a CharacterProvider');
  return value;
}

export const useCharacterState = () => useRequired(StateContext);
export const useCharacterActions = () => useRequired(ActionsContext);
export const useCharacterMeta = () => useRequired(MetaContext);

/** The loaded character. Only for components rendered after the layout's loading guard. */
export function useLoadedCharacter(): DnD5eCharacter {
  const { character } = useCharacterState();
  if (!character) throw new Error('The character has not loaded yet');
  return character;
}

/**
 * The most hit points play can set. The server caps the HP at its saved max, so a raised max still
 * waiting in the draft doesn't count until it is saved; a lowered one counts at once.
 */
export function useHpCeiling(): number {
  const { character, saved } = useCharacterState();
  const draftMax = character?.hpMax || 1;
  return Math.min(draftMax, saved?.hpMax || draftMax);
}
