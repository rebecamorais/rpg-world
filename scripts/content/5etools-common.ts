import { existsSync } from 'node:fs';
import path from 'node:path';
import { type ZodType, z } from 'zod';

import { writeFormatted } from '../write-formatted';
import { type Entry, renderEntries } from './5etools-spells';

/*
 * What the 5etools importers of SRD text share: rendering the entries without the 5etools-only
 * parts, refusing fields nobody reads, replacing text where the SRD PDF says something else, and
 * writing the data and English text files of one content type.
 */

/** Where the importers write: content/dnd5e/<source>/. */
export const CONTENT_ROOT = path.join(import.meta.dirname, '../../content/dnd5e');

/**
 * Stops the import when the entry has a field outside `read` and `ignored`, so a new 5etools field
 * isn't dropped without anyone noticing.
 */
export function checkFields(entry: object, read: readonly string[], ignored: readonly string[]) {
  const known = new Set([...read, ...ignored]);
  const unknown = Object.keys(entry).filter((key) => !known.has(key));
  if (unknown.length) {
    const { name } = entry as { name: string };
    throw new Error(`${name}: fields the importer doesn't know: ${unknown.join(', ')}`);
  }
}

/**
 * 5etools asks for a number to roll in the Carrying Capacity table
 * (`{@dice #$prompt_number:…$# × 7.5|Str. × 7.5}`); the SRD prints the display text.
 */
const unprompt = (text: string) => text.replace(/\{@dice #\$prompt_number[^|}]*\|([^}]*)\}/g, '$1');

/** A 5etools link out of the book (`{@link player|https://…}`) keeps only its text. */
const unlink = (text: string) => text.replace(/\{@link ([^|}]*)\|[^}]*\}/g, '$1');

/** Removes each `{@note …}` (nested tags included) from a line. */
function withoutNote(line: string) {
  let out = line;
  for (let start = out.indexOf('{@note '); start !== -1; start = out.indexOf('{@note ')) {
    let depth = 0;
    let end = start;
    for (; end < out.length; end++) {
      if (out[end] === '{') depth++;
      else if (out[end] === '}' && --depth === 0) break;
    }
    out = `${out.slice(0, start)}${out.slice(end + 1)}`.trim();
  }
  return out;
}

/**
 * `{@note}` is a 5etools editorial note, not SRD text (Help, 2024: "Additionally, the Help action may
 * be used to stabilize a creature"); a line left empty goes with it.
 */
const withoutNotes = (text: string) =>
  text
    .split('\n')
    .filter((line) => !line.includes('{@note ') || withoutNote(line) !== '')
    .map(withoutNote)
    .join('\n');

/** The entries as text, with the 5etools tags kept and its prompts, links and notes taken out. */
export const renderSrd = (entries: Entry[]) =>
  withoutNotes(unlink(unprompt(renderEntries(entries))));

/**
 * Neither SRD PDF says "DM": both print "GM" (SRD 5.1: 182 times, SRD 5.2.1: 169). Applied after an
 * entry's own fixes, whose `from` still has the 5etools "DM". `\b` covers "DM's" and leaves the
 * `DMG`/`XDMG` sources of the tags alone.
 */
export const toGm = (text: string) => text.replace(/\bDM\b/g, 'GM');

interface SrdFix {
  /** The 5etools text as rendered, tags included. */
  from: string;
  /** The SRD wording (checked against its PDF); `''` removes the text. */
  to: string;
}

/** Fixes by entry key (`<kind>:<name>`), each found by comparing the text with the SRD PDF. */
export type SrdFixes = Readonly<Record<string, readonly SrdFix[]>>;

/** The text with the entry's fixes applied; stops when a `from` is no longer in the text. */
export function applySrdFixes(fixes: SrdFixes, key: string, text: string) {
  return (fixes[key] ?? []).reduce((out, { from, to }) => {
    if (!out.includes(from))
      throw new Error(
        `${key.slice(key.indexOf(':') + 1)}: the text to replace with the SRD's is no longer in the 5etools text`,
      );
    return out.replaceAll(from, to);
  }, text);
}

/** Keys the fix table names that the import didn't see: 5etools renamed or dropped them. */
export const unusedFixKeys = (fixes: SrdFixes, seen: Iterable<string>) => {
  const keys = new Set(seen);
  return Object.keys(fixes).filter((key) => !keys.has(key));
};

/**
 * Writes `<source>/<file>` (the data, sorted by id) and `<source>/i18n/en/<file>` (the English
 * text by id), and an empty Portuguese file the first time. Translations come from Weblate and are
 * never touched. Returns how many entries it wrote.
 */
export async function writeContentFiles<D extends { id: string }, T>(
  source: string,
  file: string,
  dataSchema: ZodType<D>,
  textSchema: ZodType<T>,
  converted: { data: D; text: unknown }[],
) {
  const sorted = [...converted].sort((a, b) => a.data.id.localeCompare(b.data.id));
  const data = z.array(dataSchema).parse(sorted.map((c) => c.data));
  const ids = new Set(data.map((d) => d.id));
  if (ids.size !== data.length) throw new Error(`${source}/${file}: two entries with the same id`);
  const texts = Object.fromEntries(sorted.map((c) => [c.data.id, textSchema.parse(c.text)]));

  const write = (to: string, value: unknown) => writeFormatted(to, JSON.stringify(value));
  const out = path.join(CONTENT_ROOT, source);
  await write(path.join(out, file), data);
  await write(path.join(out, 'i18n/en', file), texts);
  const pt = path.join(out, 'i18n/pt', file);
  if (!existsSync(pt)) await write(pt, {});
  return data.length;
}
