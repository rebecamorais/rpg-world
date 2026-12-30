'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { SectionCard } from '@frontend/components/ui/section-card';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import type { InventoryItem } from '@frontend/hooks/useInventory';
import { useItems } from '@frontend/hooks/useItems';
import { characterTheme } from '@frontend/lib/color-utils';

import { type OrphanReason, actionsOnSheet } from '@shared/systems/dnd5e/actions/action-lifecycle';
import type { SavedAction } from '@shared/systems/dnd5e/actions/saved-actions';

import { ActionDialog, type ActionDraft } from './ActionDialog';
import { SavedActionRow, useActionEdits } from './WeaponActions';

/**
 * The saved actions with no item in the backpack: the ones made without one (Unarmed Strike), and
 * the ones whose item was removed, moved away or left the content. They are never deleted on their
 * own; the person can adjust or delete them, and make a new one without an item.
 */
export function ActionsWithoutItem({
  entries,
  loading,
}: {
  /** Every stack in the character's own containers. */
  entries: InventoryItem[];
  loading: boolean;
}) {
  const t = useTranslations('characters.actions');
  const character = useLoadedCharacter();
  const edits = useActionEdits();
  const items = useItems();
  const [editing, setEditing] = useState<SavedAction | 'new' | null>(null);

  // Until both lists arrive, an item can't be told apart from one that left the content
  // The catalog has no homebrew: that one is known by the backpack's own entry
  const known = (ref: string) =>
    items.isLoading ||
    items.failed ||
    items.byKey.has(ref) ||
    entries.some((e) => e.ref === ref && e.item);
  const { orphans: all } = actionsOnSheet({
    stacks: entries.map((e) => ({ ref: e.ref, equipped: e.equipped })),
    // Only whether the item exists matters here
    catalog: (ref) =>
      known(ref) ? { key: ref, id: ref, damage: null, versatile: null, properties: [] } : null,
    saved: edits.actions,
    hidden: edits.hidden,
    attributes: character.attributes,
    weaponProficiencies: [],
  });
  // While the backpack loads, every item would look removed: only the ones with no item show
  const orphans = loading ? all.filter((o) => o.reason === 'no-item') : all;
  const note = (reason: OrphanReason) => (reason === 'no-item' ? undefined : t(`orphan.${reason}`));

  const save = (draft: ActionDraft) => {
    const base = editing === 'new' || !editing ? { id: crypto.randomUUID() } : editing;
    const { attack: _a, damage: _d, unarmed: _u, ...rest } = base as SavedAction;
    edits.put({ ...rest, ...draft });
  };

  return (
    <SectionCard>
      <SectionCard.Header className="flex-wrap">
        <SectionCard.Title icon="Swords" hint={t('withoutItemHint')}>
          {t('withoutItem')}
        </SectionCard.Title>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto h-8 px-3"
          onClick={() => setEditing('new')}
        >
          <AppIcon name="Plus" aria-hidden="true" />
          {t('new')}
        </Button>
      </SectionCard.Header>
      <SectionCard.Body>
        {orphans.length === 0 ? (
          <p className="text-muted-foreground text-caption">{t('withoutItemEmpty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {orphans.map(({ action, reason }) => (
              <SavedActionRow
                key={action.id}
                action={action}
                note={note(reason)}
                onEdit={() => setEditing(action)}
                onRemove={() => edits.remove(action.id)}
              />
            ))}
          </ul>
        )}
      </SectionCard.Body>
      <ActionDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === 'new' ? t('newTitle') : t('editTitle')}
        initial={
          editing && editing !== 'new'
            ? editing
            : { name: '', attack: { v: 1, formula: '1d20 + PROF + STR' } }
        }
        onSave={save}
        allowUnarmed={editing === 'new' || (editing !== null && !editing.itemRef)}
        style={characterTheme(character.accentColor).style}
      />
    </SectionCard>
  );
}
