/**
 * Logs, on the server, the saved content keys the catalog no longer knows. The sheet hides those
 * entries (a spell is left out, an item becomes `null`), so without this an importer that renamed
 * an id would make content vanish from sheets in silence (#307). Only the keys and their count go
 * to the log: nothing that identifies the player or the character.
 */
export function warnUnknownContentKeys(
  kind: 'spell' | 'item',
  savedKeys: string[],
  knownKeys: Iterable<string>,
): void {
  const known = new Set(knownKeys);
  const unknown = [...new Set(savedKeys)].filter((key) => !known.has(key));
  if (!unknown.length) return;
  console.warn(
    `Unknown ${kind} content keys in a sheet (${unknown.length}), hidden from it: ${unknown.join(', ')}`,
  );
}
