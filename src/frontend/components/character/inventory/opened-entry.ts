import { type InventoryItem, isPendingEntry } from '@frontend/hooks/useInventory';

/** An entry whose details are showing. The ref finds it again when the server's id replaces its own. */
export type OpenedEntry = Pick<InventoryItem, 'id' | 'ref'>;

/**
 * The opened entry as the list has it now: the same one, the server's entry that took the place of
 * one still saving, or null when it left (removed, or the add failed). Kept as it was, a saving
 * entry would later open any new stack of the same item by itself. A removed stack of the same item,
 * still there while its toast shows, is not the one that landed.
 */
export function followEntry(
  opened: OpenedEntry,
  entries: readonly InventoryItem[],
  isRemoved: (id: string) => boolean,
): OpenedEntry | null {
  if (entries.some((e) => e.id === opened.id)) return opened;
  const landed =
    isPendingEntry(opened) &&
    entries.find((e) => e.ref === opened.ref && !isPendingEntry(e) && !isRemoved(e.id));
  return landed ? { id: landed.id, ref: landed.ref } : null;
}
