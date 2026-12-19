'use client';

import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';

import { useParams } from 'next/navigation';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { FieldValidityProvider } from '@frontend/context/FieldValidityContext';
import { useCharacter } from '@frontend/hooks/useCharacter';
import { type DraftPatch, useDraft } from '@frontend/hooks/useDraft';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { characterChanges } from '@frontend/lib/character-changes';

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
   */
  saveNow: (patch: DraftPatch<DnD5eCharacter>) => Promise<void>;
  /** Drops the unsaved edits. */
  discard: () => void;
  /** After a conflict: fetches what the other device saved, keeping the draft on top of it. */
  reload?: () => Promise<void>;
}

export interface CharacterMeta {
  id: string;
  isLoading: boolean;
  isSaving: boolean;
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
    isSaving,
    conflict,
    reload,
  } = useCharacter(id, { initial: initialCharacter });
  const { draft, isDirty, update, commit, saveFields, discard } = useDraft(fetched);

  // A double click lands before the button shows it's saving: the second one is ignored here
  const saving = useRef(false);
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      await commit((character, edits, base) =>
        updateCharacter({ character, changes: characterChanges(base, edits) }),
      );
      toast.success(t('saveSuccess'));
    } catch {
      // useCharacter already shows the error (or the conflict, on the save bar)
    } finally {
      saving.current = false;
    }
  }, [commit, updateCharacter, t]);

  const saveNow = useCallback(
    (patch: DraftPatch<DnD5eCharacter>) =>
      saveFields(patch, async (character, fields, base) => {
        // Key by key for the merged maps: a tap on one resource box doesn't resend the others
        const changes = characterChanges(base, fields);
        if (Object.keys(changes).length > 0) await saveQuietly({ character, changes });
      }),
    [saveFields, saveQuietly],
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
    () => ({ update, save, saveNow, discard: discardEdits, reload }),
    [update, save, saveNow, discardEdits, reload],
  );
  const meta = useMemo(
    () => ({ id, isLoading, isSaving, error: error ? getErrorMessage(error) : null, conflict }),
    [id, isLoading, isSaving, error, getErrorMessage, conflict],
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
