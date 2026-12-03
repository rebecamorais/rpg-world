/**
 * Keeps content/dnd5e/saved-content-keys.json: every spell and item key the app has served. Sheets
 * save these keys (`character_spells.spell_ref`, `inventory_items.item_ref`, TEXT without a foreign
 * key), so a key that disappears hides that spell or item from every sheet that saved it (#307).
 * content/dnd5e/content.unit.test.ts fails when a listed key is no longer served, and when a
 * served key is missing from the list.
 *
 *   npm run content:saved-keys
 *
 * Run it after an import that adds spells or items. It only appends: a key already in the list
 * stays even if the import dropped it, so the test keeps failing until the import is fixed.
 * Removing or renaming a key on purpose needs its own plan (moving the saved keys), and only then
 * the key is deleted from the JSON by hand.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { itemKey, spellKey } from '../../shared/content/content-key';
import { sourcesWith } from '../../shared/content/source-manifest';

export const SAVED_CONTENT_KEYS_FILE = 'content/dnd5e/saved-content-keys.json';
const CONTENT_ROOT = 'content/dnd5e';

/** The content types a sheet saves by key, with how the key is built. */
export const SAVED_TYPES = {
  spell: spellKey,
  item: itemKey,
} as const satisfies Record<string, (source: string, id: string) => string>;

export type SavedContentKeys = Record<keyof typeof SAVED_TYPES, string[]>;

/** Every key the content files serve today, per type, sorted. */
export function servedContentKeys(root = CONTENT_ROOT): SavedContentKeys {
  const keysOf = (type: keyof typeof SAVED_TYPES) =>
    sourcesWith(type)
      .flatMap((source) => {
        const file = path.join(root, source.id, `${source.types[type]}.json`);
        const entries = JSON.parse(readFileSync(file, 'utf8')) as { id: string }[];
        return entries.map((entry) => SAVED_TYPES[type](source.id, entry.id));
      })
      .sort();
  return { spell: keysOf('spell'), item: keysOf('item') };
}

/** The saved list plus the served keys it lacks. Never drops a key. */
export function mergeSavedKeys(
  saved: SavedContentKeys,
  served: SavedContentKeys,
): SavedContentKeys {
  const merge = (a: string[], b: string[]) => [...new Set([...a, ...b])].sort();
  return { spell: merge(saved.spell, served.spell), item: merge(saved.item, served.item) };
}

export function readSavedKeys(file = SAVED_CONTENT_KEYS_FILE): SavedContentKeys {
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as SavedContentKeys)
    : { spell: [], item: [] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const merged = mergeSavedKeys(readSavedKeys(), servedContentKeys());
  writeFileSync(SAVED_CONTENT_KEYS_FILE, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(
    `Wrote ${SAVED_CONTENT_KEYS_FILE}: ${merged.spell.length} spells, ${merged.item.length} items`,
  );
}
