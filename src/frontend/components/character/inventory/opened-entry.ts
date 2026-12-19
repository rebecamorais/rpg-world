import { type InventoryItem, isPendingEntry } from '@frontend/hooks/useInventory';

/** An entry whose details are showing. The ref finds it again when the server's id replaces its own. */
export type OpenedEntry = Pick<InventoryItem, 'id' | 'ref'>;

/**
 * Entries that joined another one (a magic armor whose armor was chosen, merged into the stack of
 * that armor): the details stay open on it. Ids are uuids, so one map for every list is enough.
 * Not cleared when read (a render may run twice); only the latest few are kept, which is all an
 * open details panel can be following.
 */
const replaced = new Map<string, OpenedEntry>();
const KEPT_REPLACEMENTS = 20;

export function rememberReplacement(oldId: string, entry: OpenedEntry) {
  replaced.delete(oldId);
  replaced.set(oldId, { id: entry.id, ref: entry.ref });
  while (replaced.size > KEPT_REPLACEMENTS) replaced.delete(replaced.keys().next().value!);
}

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
  const next = replaced.get(opened.id);
  if (next && entries.some((e) => e.id === next.id)) return next;
  const landed =
    isPendingEntry(opened) &&
    entries.find((e) => e.ref === opened.ref && !isPendingEntry(e) && !isRemoved(e.id));
  return landed ? { id: landed.id, ref: landed.ref } : null;
}
