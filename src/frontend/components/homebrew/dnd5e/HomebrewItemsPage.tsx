'use client';

import { useState } from 'react';

import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { Badge } from '@frontend/components/ui/badge';
import { Button } from '@frontend/components/ui/button';
import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { Dialog } from '@frontend/components/ui/dialog';
import { EmptyState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { Skeleton } from '@frontend/components/ui/skeleton';
import { useErrorMessage } from '@frontend/hooks/useErrorMessage';
import { useHomebrewItemMutations, useHomebrewItems } from '@frontend/hooks/useHomebrewItems';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import type { HomebrewItemInput } from '@shared/systems/dnd5e/homebrew/homebrew-item';

import { HomebrewItemDialog } from './HomebrewItemDialog';

/** null: closed; 'new': creating; an item: editing it. */
type Editing = null | 'new' | ItemDto;

/**
 * The person's homebrew items (Create → Save → Find → Edit; "Use" is the backpack's Add item).
 * Archiving takes an item out of the lists; the sheets that use it keep it.
 */
export function HomebrewItemsPage() {
  const t = useTranslations('homebrew');
  const { list, isLoading, isError } = useHomebrewItems();
  const { create, update, archive } = useHomebrewItemMutations();
  const { getErrorMessage } = useErrorMessage();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Editing>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const open = (next: Editing) => {
    setServerError(null);
    setEditing(next);
  };

  const save = (input: HomebrewItemInput) => {
    const done = {
      onSuccess: (saved: ItemDto) => {
        toast.success(t(editing === 'new' ? 'created' : 'saved', { name: saved.name }));
        setEditing(null);
      },
      onError: (error: Error) => setServerError(getErrorMessage(error)),
    };
    if (editing === 'new') create.mutate(input, done);
    // The version the form loaded: an edit made elsewhere since then is not overwritten
    else if (editing) {
      update.mutate(
        { id: editing.id, input: { ...input, updatedAt: editing.homebrew?.updatedAt } },
        done,
      );
    }
  };

  const remove = async (item: ItemDto) => {
    const ok = await confirm({
      title: t('archive.title', { name: item.name }),
      description: t('archive.description'),
      confirmLabel: t('archive.confirm'),
      destructive: true,
    });
    if (!ok) return;
    archive.mutate(item.id, {
      onSuccess: () => toast.success(t('archive.done', { name: item.name })),
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

  const newButton = (
    <Button onClick={() => open('new')}>
      <AppIcon name="Plus" size={18} aria-hidden="true" />
      {t('new')}
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-heading">{t('itemsTitle')}</h2>
        {list.length > 0 && newButton}
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label={t('loading')}>
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <EmptyState icon="TriangleAlert" title={t('loadError')} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="Sword"
          title={t('empty.title')}
          description={t('empty.description')}
          action={newButton}
        />
      ) : (
        <ul className="flex flex-col gap-2" aria-label={t('itemsTitle')}>
          {list.map((item) => (
            <HomebrewItemRow
              key={item.id}
              item={item}
              onEdit={() => open(item)}
              onArchive={() => remove(item)}
            />
          ))}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(next) => !next && setEditing(null)}>
        {editing !== null && (
          <HomebrewItemDialog
            item={editing === 'new' ? null : editing}
            saving={create.isPending || update.isPending}
            serverError={serverError}
            onSave={save}
            onCancel={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function HomebrewItemRow({
  item,
  onEdit,
  onArchive,
}: {
  item: ItemDto;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const t = useTranslations('homebrew');
  const tProperties = useTranslations('characters.inventory.properties');
  const tDamage = useTranslations('spellsData.damageTypes');
  const tWeapons = useTranslations('proficiencies.weapons');
  const format = useFormatter();

  const summary = [
    item.weaponCategory && tWeapons(item.weaponCategory),
    item.damage && `${item.damage.dice} ${tDamage(item.damage.type as never)}`,
    ...item.properties.map((code) => tProperties(code as never)),
  ].filter(Boolean);

  return (
    <li className="border-border bg-card flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <AppIcon
            name={item.category === 'weapon' ? 'Sword' : 'Backpack'}
            size={18}
            aria-hidden="true"
            className="text-muted-foreground shrink-0"
          />
          <span className="text-body min-w-0 font-semibold break-words">{item.name}</span>
          <Badge variant="outline">
            {t(`form.categories.${item.category === 'weapon' ? 'weapon' : 'gear'}`)}
          </Badge>
          <Badge variant="outline">{t(`form.editions.${item.edition}`)}</Badge>
        </div>
        {summary.length > 0 && (
          <p className="text-muted-foreground text-caption">{summary.join(' · ')}</p>
        )}
        {item.homebrew && (
          <p className="text-muted-foreground text-caption">
            {t('updatedAt', {
              date: format.dateTime(new Date(item.homebrew.updatedAt), { dateStyle: 'medium' }),
            })}
          </p>
        )}
      </div>
      <div className="flex gap-2 self-end sm:self-center">
        <Button
          variant="outline"
          size="sm"
          onClick={onEdit}
          aria-label={t('editNamed', { name: item.name })}
        >
          <AppIcon name="Pencil" aria-hidden="true" />
          {t('edit')}
        </Button>
        <Button
          variant="destructive-ghost"
          size="sm"
          onClick={onArchive}
          aria-label={t('archive.named', { name: item.name })}
        >
          <AppIcon name="Trash2" aria-hidden="true" />
          {t('archive.action')}
        </Button>
      </div>
    </li>
  );
}
