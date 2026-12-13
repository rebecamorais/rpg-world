'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { type HomebrewKindName, useHomebrewMutations } from '@frontend/hooks/useHomebrew';

type Entry = { id: string; name: string; homebrew?: { updatedAt: string } };

/**
 * The edit flow every kind of homebrew shares: open the form empty or on an entry, save (an edit
 * carries the version the form loaded, so a newer edit made elsewhere is not overwritten), and
 * delete after a confirmation (archived: the sheets that use it keep it).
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
  const { create, update, archive } = useHomebrewMutations(kind);
  const { getErrorMessage } = useErrorMessage();
  const confirm = useConfirm();
  /** null: closed; 'new': creating; an entry: editing it. */
  const [editing, setEditing] = useState<null | 'new' | T>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const open = (next: 'new' | T) => {
    setServerError(null);
    setEditing(next);
  };

  const save = (input: object) => {
    const done = {
      onSuccess: (saved: { name: string }) => {
        toast.success(t(editing === 'new' ? 'created' : 'saved', { name: saved.name }));
        setEditing(null);
      },
      onError: (error: Error) => setServerError(getErrorMessage(error)),
    };
    if (editing === 'new') create.mutate(input, done);
    else if (editing) {
      update.mutate(
        { id: idOf(editing), input: { ...input, updatedAt: editing.homebrew?.updatedAt } },
        done,
      );
    }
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

  return {
    editing,
    open,
    close: () => setEditing(null),
    save,
    remove,
    saving: create.isPending || update.isPending,
    serverError,
  };
}
