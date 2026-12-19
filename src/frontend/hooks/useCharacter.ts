import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { type APIError, rpgWorldApi } from '@client';

import { type DraftPatch, resolvePatch } from '@frontend/hooks/useDraft';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { useSheetSource } from '@frontend/hooks/useSheetSource';
import { type SheetChanges, characterChanges } from '@frontend/lib/character-changes';
import {
  FailedChanges,
  QuietSaver,
  type Revisioned,
  type SaveResult,
  applyChanges,
  overlaps,
} from '@frontend/lib/quiet-save';

import type { DnD5eCharacter } from '@shared/systems/dnd5e';
import { staleWriteIgnored } from '@shared/systems/dnd5e/pact-slots';
import { type PlayState, applyPlay, playIgnored } from '@shared/systems/dnd5e/play-changes';

/**
 * One toast for every failed background save: a burst of failed taps shows one error, not ten.
 * Its "Try again" sends what all of them carried (see `retry` below).
 */
const QUIET_ERROR_TOAST = 'character-quiet-save-error';

/** Said when a tap found the sheet changed elsewhere, and it is read again. */
const UPDATED_TOAST = 'character-updated-elsewhere';

/** Same idea for the saves made whole: a later failure replaces the earlier one's "Try again". */
const CHECKED_ERROR_TOAST = 'character-checked-save-error';

/**
 * How `saveChecked` ended: `unchanged` when there was nothing to save, `conflict` when another
 * device saved in between (the sheet says so, with Reload), `failed` with its error already shown.
 */
export type CheckedSave = 'saved' | 'unchanged' | 'conflict' | 'failed';

/** The 409 of a save that started from an older revision. By shape: tests mock the API client. */
function isConflict(err: unknown): boolean {
  const { status, data } = (err ?? {}) as Partial<APIError>;
  return status === 409 && (data as { code?: unknown } | undefined)?.code === 'conflict';
}

/**
 * `initial` comes from the server render and counts as just fetched. `fetch: false` only reads
 * what another caller loads (the sheet loads it; the sidebar just shows it).
 * The sheet carries a `revision`: the Save button sends the one it started from, and a 409
 * (another device saved in between) sets `conflict` until `reload`.
 */
export function useCharacter(
  id: string,
  { initial, fetch = true }: { initial?: DnD5eCharacter; fetch?: boolean } = {},
) {
  const queryClient = useQueryClient();
  const t = useTranslations('common');
  const { getErrorMessage } = useErrorMessage();
  const { apiPath } = useSheetSource(id);
  const queryKey = useMemo(() => ['character', id], [id]);
  // Another device saved since this sheet loaded: the draft waits until the person reloads
  const [conflict, setConflict] = useState(false);

  const [failed] = useState(() => new FailedChanges());
  /** What a `saveChecked` is sending now; null with none, or while it waits for the taps. */
  const sending = useRef<Partial<DnD5eCharacter> | null>(null);

  // One request at a time, the taps made meanwhile batched into the next (see QuietSaver)
  const saver = useMemo(() => {
    const quiet: QuietSaver = new QuietSaver({
      // keepalive: a reload or a closed tab right after a tap doesn't drop the save
      send: async (changes) => {
        const { play, ...updates } = changes;
        // The fields as this page has them, with the counts: what the answer is compared with
        const shown = queryClient.getQueryData<DnD5eCharacter>(queryKey);
        const meant = { ...updates, ...(play && shown && applyPlay(shown, play)) };
        const saved = await rpgWorldApi.put<SaveResult & Partial<PlayState>>(
          `/api/characters/${id}`,
          { updates, ...(play && { play }) },
          { keepalive: true },
        );
        // The server left part of it out (the pact slots were moved, or a box deleted, on another
        // device): this page is behind, so it reads the sheet again and says why
        if (staleWriteIgnored(meant, saved) || (play && playIgnored(play, saved))) {
          void quiet.settled().then(() => queryClient.invalidateQueries({ queryKey }));
          toast(t('updatedElsewhere'), { id: UPDATED_TOAST });
        }
        return saved;
      },
      read: () => queryClient.getQueryData<Revisioned>(queryKey),
      write: (update) => queryClient.setQueryData<Revisioned>(queryKey, update),
      // The field is already back to the server's value; "Try again" sends what was typed
      // (nothing is queued to go by itself later)
      onFail: (err, changes) => {
        // Everything it carried is being written by a later save: nothing was lost
        if (Object.keys(changes).length === 0) return;
        failed.add(changes);
        toast.error(getErrorMessage(err), {
          id: QUIET_ERROR_TOAST,
          action: {
            label: t('retry'),
            onClick: async () => {
              // After the change on its way: if it lands, it wins over these
              await failed.ready();
              const all = failed.take();
              const now = queryClient.getQueryData<DnD5eCharacter>(queryKey);
              if (now && Object.keys(all).length > 0) {
                quiet.push(applyChanges(now, all), all).catch(() => {});
              }
            },
          },
          onDismiss: () => failed.take(),
          onAutoClose: () => failed.take(),
        });
      },
    });
    return quiet;
    // getErrorMessage and t only change with the language
  }, [id, queryKey, queryClient, getErrorMessage, t, failed]);

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      // A tap still saving would come back undone: fetch once the server has it
      await saver.settled();
      const data = await rpgWorldApi.get<DnD5eCharacter>(apiPath);
      return data;
    },
    enabled: fetch && !!id,
    initialData: initial,
    // Same as the app default, stated here: the server's character must not refetch on mount
    staleTime: 60 * 1000,
  });

  const character = query.data;

  const updateMutation = useMutation({
    // Only `changes` go: the server applies them on top of what it has, so a save never undoes
    // what another device saved meanwhile. `character` (the whole draft) fills the cache.
    mutationFn: async ({
      character,
      changes,
    }: {
      character: DnD5eCharacter;
      changes: Partial<DnD5eCharacter>;
    }) => {
      // After the taps saving in the background: two saves together could undo each other
      await saver.settled();
      // The revision the draft sits on (the taps don't move it, see QuietSaver)
      const revision = queryClient.getQueryData<Revisioned>(queryKey)?.revision;
      const result = await rpgWorldApi.put<SaveResult>(`/api/characters/${character.id}`, {
        updates: changes,
        ...(revision !== undefined && { revision }),
      });
      return result?.revision;
    },
    onSuccess: (revision, { character }) => {
      setConflict(false);
      // Optimistically update the cache with the data we just saved
      queryClient.setQueryData<Revisioned>(queryKey, {
        ...character,
        ...(typeof revision === 'number' && { revision }),
      });
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (err: Error) => {
      // The save bar says it, with Reload: a toast would only repeat it
      if (isConflict(err)) setConflict(true);
      else toast.error(getErrorMessage(err));
    },
  });

  /**
   * Saves one change whole, against the revision the sheet has, as the Save button does: refused on
   * a stale copy, and on screen only once the server has it, with the revision it answers. `patch`
   * reads the server copy after the taps on their way landed. On failure nothing changed, on screen
   * or in the server, and `retry` is offered: it should do the whole operation again.
   */
  const saveChecked = useCallback(
    async (patch: DraftPatch<DnD5eCharacter>, retry?: () => void): Promise<CheckedSave> => {
      if (!queryClient.getQueryData<Revisioned>(queryKey)) return 'unchanged';
      // Read again: a slot spent on another device doesn't move the revision, and the change must
      // start from it. Read once more if a tap of this page went meanwhile (a rest, say)
      let base: Revisioned;
      try {
        let taps: number;
        do {
          await saver.settled();
          taps = saver.pushed;
          base = await rpgWorldApi.get<Revisioned>(apiPath);
        } while (saver.pushed !== taps);
      } catch (err) {
        toast.error(getErrorMessage(err), {
          id: CHECKED_ERROR_TOAST,
          ...(retry && { action: { label: t('retry'), onClick: retry } }),
        });
        return 'failed';
      }
      // A newer revision is another device's edit: a conflict, as for Save
      if (base.revision !== queryClient.getQueryData<Revisioned>(queryKey)?.revision) {
        setConflict(true);
        return 'conflict';
      }
      // What changed elsewhere without moving the revision (HP, a spent slot) shows too
      queryClient.setQueryData<Revisioned>(queryKey, base);
      const changes = characterChanges(base, resolvePatch(patch, base));
      if (Object.keys(changes).length === 0) return 'unchanged';
      sending.current = changes;
      const request = rpgWorldApi.put<SaveResult>(`/api/characters/${id}`, {
        updates: changes,
        ...(base.revision !== undefined && { revision: base.revision }),
      });
      failed.after(request);
      try {
        const result = await request;
        // A fetch that read the sheet before this save would put the old copy, and revision, back
        await queryClient.cancelQueries({ queryKey });
        // Taps on other fields may have landed meanwhile: this goes on top of the sheet as it is now
        queryClient.setQueryData<Revisioned>(
          queryKey,
          (now) =>
            now && {
              ...applyChanges(now, changes),
              ...(typeof result?.revision === 'number' && { revision: result.revision }),
            },
        );
        saver.adopt(changes);
        // "Try again" of an older tap on these fields would put its value over this one
        failed.supersede(changes);
        setConflict(false);
        return 'saved';
      } catch (err) {
        if (isConflict(err)) {
          setConflict(true);
          return 'conflict';
        }
        toast.error(getErrorMessage(err), {
          id: CHECKED_ERROR_TOAST,
          ...(retry && { action: { label: t('retry'), onClick: retry } }),
        });
        return 'failed';
      } finally {
        sending.current = null;
      }
    },
    [id, apiPath, queryClient, queryKey, saver, failed, getErrorMessage, t],
  );

  /** Whether `patch` writes something the `saveChecked` in flight is writing too. */
  const collides = useCallback(
    (patch: DraftPatch<DnD5eCharacter>) => {
      const base = sending.current && queryClient.getQueryData<DnD5eCharacter>(queryKey);
      if (!base || !sending.current) return false;
      return overlaps(characterChanges(base, resolvePatch(patch, base)), sending.current);
    },
    [queryClient, queryKey],
  );

  /** The sheet as shown now: newer than the last render's right after a save. */
  const latest = useCallback(
    () => queryClient.getQueryData<DnD5eCharacter>(queryKey),
    [queryClient, queryKey],
  );

  // A page going away sends what is still waiting at once, instead of after the request in flight
  useEffect(() => {
    const flush = () => saver.flush();
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [saver]);

  /**
   * Saves what changes during play (a tap on a hit die, a resource box, the HP) in the background.
   * The sheet shows `character` at once and nothing else on screen reacts: no "Saving…", no lock,
   * no refetch afterwards. When the save fails it rejects, after putting those fields back as
   * the server has them and showing the error with "Try again".
   */
  const saveQuietly = useCallback(
    ({ character, changes }: { character: DnD5eCharacter; changes: SheetChanges }) => {
      // A refetch still in flight would bring back the copy from before this change
      void queryClient.cancelQueries({ queryKey });
      failed.supersede(changes);
      return saver.push(character, changes);
    },
    [queryClient, queryKey, saver, failed],
  );

  /**
   * Fetches the server's copy again after a conflict; the draft stays on top of it. The conflict
   * (and the disabled Save) holds until the new copy is in: saving earlier would send the old
   * revision and be refused again.
   */
  const reload = useCallback(async () => {
    try {
      await queryClient.refetchQueries({ queryKey }, { throwOnError: true });
      setConflict(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [queryClient, queryKey, getErrorMessage]);

  return {
    character,
    isLoading: query.isLoading,
    error: query.error,
    updateCharacter: updateMutation.mutateAsync,
    saveQuietly,
    saveChecked,
    collides,
    latest,
    isSaving: updateMutation.isPending,
    conflict,
    reload,
  };
}
