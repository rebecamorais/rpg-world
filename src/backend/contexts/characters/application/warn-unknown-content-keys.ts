/**
 * Logs, on the server, the saved content keys the catalog no longer knows. The sheet hides those
 * entries (a spell is left out, an item becomes `null`), so without this an importer that renamed
 * an id would make content vanish from sheets in silence (#307). Only the keys and their count go
 * to the log: nothing that identifies the player or the character. The keys are saved text, so each
 * one is JSON-escaped and cut, and a single warning lists at most `MAX_LISTED` of them.
 */
const MAX_LISTED = 20;
const MAX_KEY_LENGTH = 100;

export function warnUnknownContentKeys(
  kind: 'spell' | 'item',
  savedKeys: string[],
  knownKeys: Iterable<string>,
): void {
  const known = new Set(knownKeys);
  const unknown = [...new Set(savedKeys)].filter((key) => !known.has(key));
  if (!unknown.length) return;
  const listed = unknown
    .slice(0, MAX_LISTED)
    .map((key) => JSON.stringify(key.slice(0, MAX_KEY_LENGTH)));
  const rest = unknown.length - listed.length;
  console.warn(
    `Unknown ${kind} content keys in a sheet or party chest (${unknown.length}), hidden from it: ${listed.join(', ')}${rest ? ` and ${rest} more` : ''}`,
  );
}
