'use client';

import { useId, useState } from 'react';

import { useTranslations } from 'next-intl';

import type { InventoryItem } from '@frontend/hooks/useInventory';

import { ItemRow } from './ItemRow';
import { groupEntries, itemGroupStyle } from './item-visuals';
import { type OpenedEntry, followEntry } from './opened-entry';
import { useIsRemoved } from './removed-items';
import { useItemFormat } from './useItemFormat';

interface Props {
  entries: InventoryItem[];
  onQuantity: (id: string, quantity: number) => void;
  onRemove: (entry: InventoryItem) => void;
}

/** The backpack's items in one section per type (weapons, armor, ...), each with its weight. */
export function GroupedItemList({ entries, onQuantity, onRemove }: Props) {
  const t = useTranslations('characters.inventory');
  const fmt = useItemFormat();
  const baseId = useId();
  // Here and not in the row: a row still saving is replaced by the server's (a new id, so a new
  // element), and its open details have to go with it
  const isRemoved = useIsRemoved();
  const [opened, setOpened] = useState<OpenedEntry[]>([]);
  const current = opened.flatMap((o) => followEntry(o, entries, isRemoved) ?? []);
  if (current.length !== opened.length || current.some((o, i) => o !== opened[i])) {
    setOpened(current);
  }
  const isOpen = (entry: InventoryItem) => current.some((o) => o.id === entry.id);
  const toggle = (entry: InventoryItem) =>
    setOpened(
      isOpen(entry)
        ? current.filter((o) => o.id !== entry.id)
        : [...current, { id: entry.id, ref: entry.ref }],
    );

  return (
    <div>
      {groupEntries(entries).map(({ group, entries: inGroup, weight }) => {
        const headingId = `${baseId}-${group}`;
        return (
          <section key={group} aria-labelledby={headingId}>
            <div
              className="item-context border-border bg-muted/40 text-item-flare flex items-center justify-between border-b px-4 py-1.5"
              style={itemGroupStyle(group)}
            >
              <h3 id={headingId} className="text-item-flare text-label">
                {t(`group.${group}`)}
              </h3>
              {/* The weight keeps its unit's case ("35,5 kg"), like the total below the list */}
              <span className="text-caption font-semibold tabular-nums">{fmt.weight(weight)}</span>
            </div>
            <ul>
              {inGroup.map((entry) => (
                <ItemRow
                  key={entry.id}
                  entry={entry}
                  open={isOpen(entry)}
                  onToggle={() => toggle(entry)}
                  onQuantity={(n) => onQuantity(entry.id, n)}
                  onRemove={() => onRemove(entry)}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
