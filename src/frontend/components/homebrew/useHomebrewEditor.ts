'use client';

import { useRef, useState } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { useDiscardGuard } from '@frontend/hooks/useDiscardGuard';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { type HomebrewKindName, useHomebrewMutations } from '@frontend/hooks/useHomebrew';
import { errorCodeOf } from '@frontend/lib/error-message';

type Entry = { id: string; name: string; homebrew?: { updatedAt: string } };

/** Why an edit was refused: the entry changed after the form opened it, or it was deleted. */
export type EditConflict<T> = { kind: 'changed'; latest: T } | { kind: 'gone' };

const STALE = 'homebrew_error_stale';
const NOT_FOUND = 'homebrew_error_not_found';

/**
 * The edit flow every kind of homebrew shares: open the form empty or on an entry, save (an edit
 * carries the version the form loaded, so a newer edit made elsewhere is not overwritten: the
 * person sees it and chooses, with what they typed still in the form), and
 * delete after a confirmation (archived: the sheets that use it keep it). Closing a form with
 * something typed asks first.
 */
export function useHomebrewEditor<T extends Entry>(
  kind: HomebrewKindName,
  {
    archiveDescription,
    idOf = (entry) => entry.id,
  }: {
    archiveDescription: string;
    /** The entry's id in the routes, when the DTO's `id` is its content key (spells). */
    idOf?: (entry: T) => string;
  },
) {
  const t = useTranslations('homebrew');
  const { create, update, archive, fetchLatest } = useHomebrewMutations(kind);
  const { getErrorMessage } = useErrorMessage();
  const confirm = useConfirm();
  /** null: closed; 'new': creating; an entry: editing it. */
  const [editing, setEditing] = useState<null | 'new' | T>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const [conflict, setConflict] = useState<EditConflict<T> | null>(null);
  // One per opened form: an answer that comes back after it was closed doesn't touch the next one
  const form = useRef(0);

  const show = (next: null | 'new' | T) => {
    form.current += 1;
    setServerError(null);
    setConflict(null);
    setEditing(next);
  };

  /** The refused entry as it is now; without an answer, the plain message stays. */
  const readConflict = async (entry: T, opened: number) => {
    try {
      const list = (await fetchLatest()) as unknown as T[];
      if (form.current !== opened) return;
      const latest = list.find((other) => idOf(other) === idOf(entry));
      setConflict(latest ? { kind: 'changed', latest } : { kind: 'gone' });
      setServerError(null);
    } catch {
      // Offline, or the server failed: saving again asks again
    }
  };

  const send = (target: 'new' | T, input: object) => {
    const opened = form.current;
    const done = {
      onSuccess: (saved: { name: string }) => {
        toast.success(t(target === 'new' ? 'created' : 'saved', { name: saved.name }));
        if (form.current === opened) show(null);
      },
      onError: (error: Error) => {
        if (form.current !== opened) {
          // The form that would show it is gone
          toast.error(getErrorMessage(error));
          return;
        }
        setServerError(getErrorMessage(error));
        const code = errorCodeOf(error);
        if (target !== 'new' && (code === STALE || code === NOT_FOUND)) {
          void readConflict(target, opened);
        }
      },
    };
    setServerError(null);
    if (target === 'new') create.mutate(input, done);
    else {
      update.mutate(
        { id: idOf(target), input: { ...input, updatedAt: target.homebrew?.updatedAt } },
        done,
      );
    }
  };

  /**
   * Saves the form. With a conflict on screen this is the person's choice to keep their version: it
   * goes over the one they were shown (and only that one: changed again, it is refused again), or
   * as a new entry when the old one is gone.
   */
  const save = (input: object) => {
    if (!editing) return;
    const target = !conflict ? editing : conflict.kind === 'gone' ? 'new' : conflict.latest;
    if (conflict) {
      setEditing(target);
      setConflict(null);
    }
    send(target, input);
  };

  /** The form goes on from the saved version: what was typed is dropped, at the person's word. */
  const loadLatest = (latest: T) => {
    setEditing(latest);
    setConflict(null);
  };

  const remove = async (entry: T) => {
    const ok = await confirm({
      title: t('archive.title', { name: entry.name }),
      description: archiveDescription,
      confirmLabel: t('archive.confirm'),
      destructive: true,
    });
    if (!ok) return;
    archive.mutate(idOf(entry), {
      onSuccess: () => toast.success(t('archive.done', { name: entry.name })),
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

  const saving = create.isPending || update.isPending;
  const guard = useDiscardGuard({ open: editing !== null, saving, onClose: () => show(null) });

  return {
    editing,
    open: (next: 'new' | T) => show(next),
    closeOrAsk: guard.closeOrAsk,
    onDirtyChange: guard.onDirtyChange,
    save,
    conflict,
    loadLatest,
    remove,
    saving,
    serverError,
  };
}
