'use client';

import { useState } from 'react';

import { useTranslations } from 'next-intl';

import { Button } from '@frontend/components/ui/button';
import { AppIcon } from '@frontend/components/ui/icon';
import { type InventoryItem, isPendingEntry } from '@frontend/hooks/useInventory';
import { cn } from '@frontend/lib/utils';

import { ItemDetails } from './ItemDetails';
import { ItemImage } from './ItemImage';
import { QuantityStepper, RemoveItemButton } from './QuantityStepper';
import { useItemExtras } from './item-extras';
import { groupOf, itemGroupStyle } from './item-visuals';
import { useRemovedItem } from './removed-items';
import { useItemFormat } from './useItemFormat';

interface Props {
  entry: InventoryItem;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}

/**
 * One line of the backpack: name, quantity with − / +, weight, price and the trash at the end. The
 * details open under it. An item that left the catalog shows its id; its trash still removes it.
 */
export function ItemRow({ entry, onQuantity, onRemove }: Props) {
  const t = useTranslations('characters.inventory');
  const tCommon = useTranslations('common');
  const fmt = useItemFormat();
  // Added and still on its way to the server: shown, but nothing to change on it yet
  const pending = isPendingEntry(entry);
  const [open, setOpen] = useState(false);
  const { removed, undo } = useRemovedItem(entry.id);
  const extras = useItemExtras();
  const { item, quantity } = entry;
  const name = item?.name ?? entry.ref;
  const group = groupOf(item?.category ?? null);
  const detailsId = `item-details-${entry.id}`;

  // The controls wrap to their own line together, at the right: the trash stays at the far end,
  // with + and the price between it and −
  const controls = (
    <div className={cn('ml-auto flex items-center gap-3', pending && 'opacity-50')} inert={pending}>
      <QuantityStepper name={name} quantity={quantity} onQuantity={onQuantity} />
      <span className="text-muted-foreground hidden w-16 text-right text-sm tabular-nums sm:inline">
        {item?.weight != null ? fmt.weight(item.weight) : ''}
      </span>
      <span className="text-muted-foreground w-20 text-right text-sm tabular-nums">
        {item?.value != null ? fmt.price(item.value) : ''}
      </span>
      <RemoveItemButton name={name} onRemove={onRemove} />
    </div>
  );

  if (removed) {
    return (
      <li className="border-border border-b last:border-b-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <div
            className="item-context bg-item-surface text-item-flare flex size-8 shrink-0 items-center justify-center rounded-md opacity-40"
            style={itemGroupStyle(group)}
          >
            <ItemImage item={item} size={20} />
          </div>
          <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
            <span
              title={name}
              className="text-muted-foreground line-clamp-2 min-w-0 break-normal hyphens-auto line-through"
            >
              {name}
            </span>
            <span className="sr-only">{t('removedTag')}</span>
            <Button
              variant="link"
              size="sm"
              // 44px to a finger, as the trash it replaces; the desktop row keeps its height
              className="h-auto shrink-0 p-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
              aria-label={t('undoRemove', { name })}
              onClick={undo}
            >
              {t('undo')}
            </Button>
          </div>
          {/* Same size as the live row, but not there: a tap where the trash was does nothing */}
          <div className="invisible ml-auto" aria-hidden="true" inert>
            {controls}
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className="border-border border-b last:border-b-0" aria-busy={pending || undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
        <div
          className={cn(
            'item-context bg-item-surface text-item-flare flex size-8 shrink-0 items-center justify-center rounded-md',
            pending && 'animate-pulse',
          )}
          style={itemGroupStyle(group)}
        >
          <ItemImage item={item} size={20} />
        </div>
        <div className="min-w-0 flex-1 basis-40">
          {item ? (
            // The "Equipped" tag stays outside the button: inside, the button's visible text
            // ("Dagger Equipped") was not part of its name ("Details for Dagger")
            // The tags go under the name when both don't fit: the name is never cut to make room
            <div className="flex flex-wrap items-start gap-x-1.5 gap-y-1">
              {/* Not a <button>: a disabled fieldset (the GM's read-only view) disables buttons, and
                the GM still needs to read the item's rules */}
              <span
                role="button"
                tabIndex={0}
                aria-expanded={open}
                aria-controls={detailsId}
                aria-label={t('details', { name })}
                data-focus-key={entry.id}
                onClick={() => setOpen((o) => !o)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setOpen((o) => !o);
                  }
                }}
                className="text-foreground focus-visible:outline-ring flex min-w-0 flex-1 basis-32 cursor-pointer items-start gap-1.5 text-left font-medium focus-visible:outline-2"
              >
                <AppIcon
                  name="ChevronRight"
                  size={14}
                  aria-hidden="true"
                  className={cn(
                    // On the first line's middle when the name takes two
                    'text-muted-foreground mt-[0.3125rem] shrink-0 transition-transform',
                    open && 'rotate-90',
                  )}
                />
                {/* Two lines before cutting, between words: the name is what the row is for, and
                  truncated at 390px "Explorer's Pack" and "Explorer's Kit" read the same */}
                <span title={name} className="line-clamp-2 min-w-0 break-normal hyphens-auto">
                  {name}
                </span>
              </span>
              {item.homebrew && <HomebrewTag />}
              {entry.equipped && <EquippedTag />}
            </div>
          ) : (
            <div>
              <p
                tabIndex={-1}
                title={name}
                className="text-foreground line-clamp-2 font-medium break-normal hyphens-auto"
                data-focus-key={entry.id}
              >
                {name}
              </p>
              <p className="text-muted-foreground text-caption">{t('unknownHint')}</p>
            </div>
          )}
          {pending && (
            <p role="status" className="text-muted-foreground text-caption">
              {tCommon('saving')}
            </p>
          )}
        </div>

        {controls}
      </div>

      {item && open && (
        <div id={detailsId} className="bg-background/40 flex flex-col gap-3 px-4 pt-1 pb-3">
          <ItemDetails item={item} />
          {extras?.(entry)}
        </div>
      )}
    </li>
  );
}

/** Made by the person, not from a book: the SRD and homebrew never look the same. */
function HomebrewTag() {
  const t = useTranslations('homebrew');
  return (
    <span className="border-border text-muted-foreground text-caption mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border px-2 font-medium">
      <AppIcon name="Wand2" size={12} aria-hidden="true" />
      {t('badge')}
    </span>
  );
}

/** "Equipped", next to the name: this stack is at hand. */
export function EquippedTag() {
  const t = useTranslations('characters.inventory');
  return (
    <span className="bg-character-surface text-character-flare text-caption mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 font-medium">
      <AppIcon name="Check" size={12} aria-hidden="true" />
      {t('equipped')}
    </span>
  );
}
