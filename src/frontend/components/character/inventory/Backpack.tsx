'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { useTranslations } from 'next-intl';

import { LoadError } from '@frontend/components/shared/LoadError';
import { Button } from '@frontend/components/ui/button';
import { useConfirm } from '@frontend/components/ui/confirm-dialog';
import { EmptyState } from '@frontend/components/ui/empty-state';
import { AppIcon } from '@frontend/components/ui/icon';
import { SectionCard } from '@frontend/components/ui/section-card';
import { useLoadedCharacter } from '@frontend/context/CharacterContext';
import { useWriteGuard } from '@frontend/demo/DemoContext';
import { neighbours, useFocusAfterRemove } from '@frontend/hooks/useFocusAfterRemove';
import {
  type InventoryApi,
  type InventoryItem,
  isPendingEntry,
  useInventory,
} from '@frontend/hooks/useInventory';
import {
  INVENTORY_VIEW_KEYS,
  type InventoryView,
  useInventoryView,
} from '@frontend/hooks/useInventoryView';
import { useLoadFailure } from '@frontend/hooks/useLoadFailure';
import { characterTheme } from '@frontend/lib/color-utils';
import { cn } from '@frontend/lib/utils';

import type { Edition } from '@shared/systems/dnd5e/content/editions';

import { AddItemDialog } from './AddItemDialog';
import { GroupedItemList } from './GroupedItemList';
import { ItemGrid } from './ItemGrid';
import { ItemListSkeleton } from './ItemListSkeleton';
import { ActionsWithoutItem } from './dnd5e/ActionsWithoutItem';
import { BackpackItemExtras } from './dnd5e/BackpackItemExtras';
import { ItemExtrasProvider } from './item-extras';
import { ADD_ITEM_FOCUS, groupEntries } from './item-visuals';
import { RemovedItemsProvider, useRemovedItems } from './removed-items';
import { useItemFormat } from './useItemFormat';

/** The edition most of the backpack's items are from; 2024 when it is empty (or a tie). */
function commonEdition(entries: InventoryItem[]): Edition {
  const count = { '2014': 0, '2024': 0 };
  for (const { item } of entries) if (item) count[item.edition] += 1;
  return count['2014'] > count['2024'] ? '2014' : '2024';
}

/**
 * What the character carries, apart from the coins. A weapon, armor or shield can be marked as
 * equipped, and a weapon's actions are adjusted here; the saved actions with no item in the
 * backpack have their own card below.
 */
export function Backpack() {
  const t = useTranslations('characters.inventory');
  const character = useLoadedCharacter();
  const inventory = useInventory(character.id);
  const { setEquipped } = inventory;
  const extras = (entry: InventoryItem) => (
    <BackpackItemExtras entry={entry} onEquip={(equipped) => setEquipped(entry.id, equipped)} />
  );

  return (
    <>
      <ItemExtrasProvider value={extras}>
        <ItemList
          inventory={inventory}
          viewKey={INVENTORY_VIEW_KEYS.backpack}
          icon="Backpack"
          title={t('title')}
          hint={t('hint')}
          empty={t('empty')}
          emptyHint={t('emptyHint')}
          dialogStyle={characterTheme(character.accentColor).style}
          withHomebrew
        />
      </ItemExtrasProvider>
      <ActionsWithoutItem
        entries={inventory.inventory?.items ?? []}
        // Without the backpack, an action's item can't be told apart from one that left it
        loading={inventory.isLoading || inventory.failed}
      />
    </>
  );
}

/**
 * The items of a container (a character's backpack, or the party chest), apart from the coins.
 * Every change is saved on the spot.
 */
export function ItemList({
  inventory: source,
  viewKey,
  icon,
  title,
  hint,
  empty,
  emptyHint,
  dialogStyle,
  withHomebrew = false,
}: {
  inventory: InventoryApi;
  /** Where the list / grid choice is remembered (see `INVENTORY_VIEW_KEYS`). */
  viewKey: string;
  icon: string;
  title: string;
  hint: string;
  empty: string;
  emptyHint: string;
  dialogStyle?: React.CSSProperties;
  /**
   * Offers the person's homebrew items too: a character's backpack only. The party chest is the
   * table's, and a homebrew item is private to its author.
   */
  withHomebrew?: boolean;
}) {
  const t = useTranslations('characters.inventory');
  const tCharacters = useTranslations('characters');
  const { backpack, inventory, isLoading, addItem, setQuantity, removeItem, restoreItem } = source;
  const fmt = useItemFormat();
  const [adding, setAdding] = useState(false);
  // The demo answers Add item with its invite: its catalog is empty, and nothing would be added
  const guard = useWriteGuard();
  const openAdd = guard(() => setAdding(true));
  const [view, setView] = useInventoryView(viewKey);
  const { root: focusRoot, next: focusNext } = useFocusAfterRemove();
  const load = useLoadFailure({
    failed: source.failed,
    loaded: inventory !== undefined,
    isFetching: source.isFetching,
    refetch: source.refetch,
    onRecover: () =>
      focusRoot.current
        ?.querySelector<HTMLElement>(`[data-focus-key="${ADD_ITEM_FOCUS}"]`)
        ?.focus(),
  });

  const entries = (inventory?.items ?? []).filter((i) => i.containerId === backpack?.id);
  const totalWeight = entries.reduce((sum, i) => sum + (i.item?.weight ?? 0) * i.quantity, 0);

  // The removed row keeps its place until its toast closes: the list doesn't move under the finger
  const removal = useRemovedItems({
    entries,
    removeItem,
    restoreItem,
    toastId: `inventory-removed-${viewKey}`,
  });

  // The trash can unmounts with its row (the placeholder takes its place): the focus goes to the
  // item after it, else the one before, else "Add item"
  const confirm = useConfirm();
  const remove = async (entry: InventoryItem) => {
    // No Undo for an archived homebrew item (homebrew plan, D5), so it asks first, as a spell does
    if (entry.item?.homebrew?.archived) {
      const { name } = entry.item;
      const ok = await confirm({
        title: t('removeArchivedConfirm.title', { name }),
        description: t('removeArchivedConfirm.description', { name }),
        confirmLabel: t('removeArchivedConfirm.confirm'),
        destructive: true,
      });
      if (!ok) return;
    }
    const ordered = groupEntries(entries).flatMap((g) => g.entries.map((e) => e.id));
    focusNext(entry.id, neighbours(ordered, entry.id, ADD_ITEM_FOCUS));
    removal.remove(entry);
  };
  // Empty by what is drawn: the last item's placeholder (and its Undo) stays until the toast goes
  const isEmpty = removal.display.length === 0;

  // Whether the focus is in this card. It stays true when the focused element is removed (a row
  // replaced or rolled back): then the focus fell to the page, and this card takes it back. A
  // focus that left on purpose (another field, a click elsewhere) is not ours to move
  const focusWithin = useRef(false);
  useEffect(() => {
    const root = focusRoot.current;
    if (!root) return;
    const onIn = () => (focusWithin.current = true);
    const onOut = (e: FocusEvent) => {
      const to = e.relatedTarget as Node | null;
      if (to) {
        focusWithin.current = root.contains(to);
        return;
      }
      const from = e.target as Node;
      requestAnimationFrame(() => {
        if (from.isConnected) focusWithin.current = false;
      });
    };
    root.addEventListener('focusin', onIn);
    root.addEventListener('focusout', onOut);
    return () => {
      root.removeEventListener('focusin', onIn);
      root.removeEventListener('focusout', onOut);
    };
  }, [focusRoot]);
  /** The focus was in this card and fell to the page with what held it. */
  const focusFellFromHere = useCallback(() => {
    const active = document.activeElement;
    return focusWithin.current && (!active || active === document.body);
  }, []);
  const focusKey = useCallback(
    (key: string) =>
      focusRoot.current?.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)?.focus(),
    [focusRoot],
  );

  // Added from the empty state: the dialog gives the focus back to its "Add item", which unmounts
  // when the new row shows up (at once, while it saves). The header's "Add item" takes it then.
  // A failed add takes the row back out: the list is empty again, the header's button unmounts,
  // and the empty state's one takes the focus back
  const justAdded = useRef(false);
  const wasEmpty = useRef(isEmpty);
  useEffect(() => {
    const becameEmpty = isEmpty && !wasEmpty.current;
    wasEmpty.current = isEmpty;
    if (becameEmpty) {
      if (focusFellFromHere()) focusKey(ADD_ITEM_FOCUS);
      return;
    }
    if (isEmpty || !justAdded.current) return;
    justAdded.current = false;
    focusKey(ADD_ITEM_FOCUS);
  }, [isEmpty, focusFellFromHere, focusKey]);

  // A saving row is replaced by the server's (a new id, so a new element): whoever had the focus on
  // it gets it on the row that took its place. A failed add takes the row out: "Add item" then
  const pendingRefs = useRef(new Map<string, string>());
  useEffect(() => {
    const now = new Set(entries.filter(isPendingEntry).map((e) => e.id));
    for (const [id, ref] of pendingRefs.current) {
      if (now.has(id)) continue;
      pendingRefs.current.delete(id);
      if (!focusFellFromHere()) continue;
      const landed = entries.find((e) => e.ref === ref && !isPendingEntry(e));
      focusKey(landed ? landed.id : ADD_ITEM_FOCUS);
    }
    for (const e of entries) if (isPendingEntry(e)) pendingRefs.current.set(e.id, e.ref);
  });

  const addButton = (
    <Button
      variant="outline"
      size="sm"
      disabled={!backpack}
      onClick={openAdd}
      // No text-label: buttons keep the case of their text
      className="h-8 px-3"
      data-focus-key={ADD_ITEM_FOCUS}
    >
      <AppIcon name="Plus" size={14} aria-hidden="true" />
      {tCharacters('addItem')}
    </Button>
  );

  return (
    <SectionCard ref={focusRoot}>
      {/* Wraps on narrow phones: at 320px the actions ran past the card's right edge */}
      <SectionCard.Header className="flex-wrap">
        <SectionCard.Title icon={icon} hint={hint}>
          {title}
        </SectionCard.Title>
        {/* Also while loading: the skeleton is a list, and the header doesn't jump when it fills */}
        {!load.failed && (isLoading || !isEmpty) && (
          <div className="ml-auto flex items-center gap-2">
            <ViewToggle view={view} onChange={setView} />
            {addButton}
          </div>
        )}
      </SectionCard.Header>

      {/* Not the empty state while loading: the backpack isn't known to be empty yet */}
      {load.failed ? (
        <SectionCard.Body>
          <LoadError title={t('loadError')} retryName={t('retry')} load={load} inFieldset />
        </SectionCard.Body>
      ) : isLoading ? (
        <ItemListSkeleton view={view} label={t('add.loading')} />
      ) : isEmpty ? (
        <SectionCard.Body>
          <EmptyState
            icon={icon}
            title={empty}
            description={emptyHint}
            action={addButton}
            className="border-none bg-transparent"
          />
        </SectionCard.Body>
      ) : (
        <RemovedItemsProvider value={removal.context}>
          {view === 'grid' ? (
            <ItemGrid
              entries={removal.display}
              onQuantity={setQuantity}
              onRemove={remove}
              onAdd={openAdd}
              canAdd={!!backpack}
            />
          ) : (
            <GroupedItemList entries={removal.display} onQuantity={setQuantity} onRemove={remove} />
          )}
          <p className="bg-muted/40 border-border text-muted-foreground border-t px-4 py-2 text-right text-sm">
            {t('totalWeight', { weight: fmt.weight(totalWeight) })}
          </p>
        </RemovedItemsProvider>
      )}

      <AddItemDialog
        open={adding}
        onOpenChange={setAdding}
        initialEdition={commonEdition(entries)}
        withHomebrew={withHomebrew}
        onPick={(item) => {
          justAdded.current = isEmpty;
          addItem(item.key, { item });
        }}
        style={dialogStyle}
      />
    </SectionCard>
  );
}

const VIEWS: { value: InventoryView; icon: string; label: 'viewList' | 'viewGrid' }[] = [
  { value: 'list', icon: 'List', label: 'viewList' },
  { value: 'grid', icon: 'LayoutGrid', label: 'viewGrid' },
];

/**
 * List / grid switch. Spans with radio roles, not buttons: the GM's read-only sheet sits in a
 * disabled fieldset, and the GM can still pick how to read the backpack.
 */
function ViewToggle({
  view,
  onChange,
}: {
  view: InventoryView;
  onChange: (view: InventoryView) => void;
}) {
  const t = useTranslations('characters.inventory');
  const refs = useRef<Record<string, HTMLSpanElement | null>>({});

  const pick = (next: InventoryView, focus = false) => {
    onChange(next);
    if (focus) refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={t('view')}
      className="border-border bg-muted flex items-center gap-0.5 rounded-md border p-0.5"
    >
      {VIEWS.map(({ value, icon, label }, index) => {
        const checked = view === value;
        return (
          <span
            key={value}
            ref={(el) => {
              refs.current[value] = el;
            }}
            role="radio"
            tabIndex={checked ? 0 : -1}
            aria-checked={checked}
            aria-label={t(label)}
            onClick={() => pick(value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                pick(value);
              } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                const step = e.key === 'ArrowRight' ? 1 : -1;
                pick(VIEWS[(index + step + VIEWS.length) % VIEWS.length].value, true);
              }
            }}
            className={cn(
              'focus-visible:outline-ring touch-target flex h-6 w-7 cursor-pointer items-center justify-center rounded-sm focus-visible:outline-2',
              checked
                ? 'bg-background text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <AppIcon name={icon} size={14} aria-hidden="true" />
          </span>
        );
      })}
    </div>
  );
}
