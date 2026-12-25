import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * docs/INDEX.md is what agents read first, so a stale index sends them to the wrong place.
 * Every relative link must resolve, and every plan and spec must be listed.
 */
const INDEX = 'docs/INDEX.md';
const text = readFileSync(INDEX, 'utf8');

// Inline links only: titled (`[a](b "t")`) and reference-style links are not checked.
const relativeLinks = [...text.matchAll(/\]\(([^)\s]+)\)/g)]
  .map((match) => match[1].split('#')[0])
  .filter((target) => target && !/^[a-z]+:/i.test(target));

const linked = new Set(relativeLinks.map((target) => path.join(path.dirname(INDEX), target)));

const listed = (dir: string) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => path.join(dir, name));

describe('docs/INDEX.md', () => {
  it.each([...linked])('links to %s, which exists', (target) => {
    expect(existsSync(target)).toBe(true);
  });

  it.each([...listed('docs/plans'), ...listed('docs/superpowers/specs')])('lists %s', (doc) => {
    expect(linked.has(doc)).toBe(true);
  });
});

/*
 * docs/componentes-ui.md says which piece of `ui/` to reach for. A component missing from it gets
 * rebuilt by hand somewhere else, and a row for a deleted file sends the reader nowhere.
 */
const UI_DIR = 'src/frontend/components/ui';
const CATALOG = 'docs/componentes-ui.md';
const catalog = readFileSync(CATALOG, 'utf8');

const uiFiles = readdirSync(UI_DIR).filter(
  (name) => name.endsWith('.tsx') && !name.includes('.test.'),
);

// Each table row by its first cell: | `button.tsx` | …
const rows = new Map<string, string>();
const catalogued: string[] = [];
for (const match of catalog.matchAll(/^\| `([a-z0-9-]+\.tsx)`\s+\|.*$/gm)) {
  catalogued.push(match[1]);
  rows.set(match[1], match[0]);
}

// Every file the page names, in a row or in the prose under it.
const cited = [...new Set([...catalog.matchAll(/`([a-z0-9-]+\.tsx)`/g)].map((match) => match[1]))];

// What a file exports by name: `export function X`, `export const X` and `export { X, Y as Z }`.
// A component's own `…Props` type stays out: the row names the component.
function exportedNames(file: string): string[] {
  const source = readFileSync(path.join(UI_DIR, file), 'utf8');
  const declared = [
    ...source.matchAll(/^export (?:async )?(?:function|const|class|type|interface) (\w+)/gm),
  ].map((match) => match[1]);
  const listed = [...source.matchAll(/^export (?:type )?\{([^}]*)\}/gm)].flatMap((match) =>
    match[1]
      .split(',')
      .map((name) =>
        name
          .trim()
          .replace(/^type /, '')
          .split(/\s+as\s+/)
          .pop(),
      )
      .filter((name): name is string => Boolean(name)),
  );
  return [...new Set([...declared, ...listed])].filter((name) => !name.endsWith('Props'));
}

describe('docs/componentes-ui.md', () => {
  it.each(uiFiles)('has a row for %s', (file) => {
    expect(catalogued).toContain(file);
  });

  it.each(cited)('names %s, which exists', (file) => {
    expect(existsSync(path.join(UI_DIR, file))).toBe(true);
  });

  it.each(uiFiles)('lists what %s exports', (file) => {
    const row = rows.get(file) ?? '';
    const missing = exportedNames(file).filter((name) => !row.includes(name));
    expect(missing).toEqual([]);
  });

  it('gives each file one row', () => {
    expect(catalogued).toEqual([...new Set(catalogued)]);
  });
});
