/*
 * The content key of a homebrew entry of D&D 5e: `dnd5e:homebrew:<type>:<uuid>` (D2, approved by the
 * owner on 2026-12-13). The id is the entry's own uuid, so the key never changes when the entry is
 * renamed, edited, archived or shared; the edition, owner and visibility live in columns.
 */

/** The kinds of homebrew there are so far, as the key and `homebrew_entries.type` write them. */
export type HomebrewType = 'item' | 'spell';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const homebrewKey = (type: HomebrewType, id: string) => `dnd5e:homebrew:${type}:${id}`;

/** The entry id of a homebrew key of this type, or null for any other key. */
export function parseHomebrewKey(type: HomebrewType, key: string): string | null {
  const prefix = `dnd5e:homebrew:${type}:`;
  if (!key.startsWith(prefix)) return null;
  const id = key.slice(prefix.length);
  return UUID.test(id) ? id : null;
}
