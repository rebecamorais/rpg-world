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

// The first cell of each table row: | `button.tsx` | …
const catalogued = [...catalog.matchAll(/^\| `([a-z-]+\.tsx)`\s+\|/gm)].map((match) => match[1]);

describe('docs/componentes-ui.md', () => {
  it.each(uiFiles)('has a row for %s', (file) => {
    expect(catalogued).toContain(file);
  });

  it.each(catalogued)('names %s, which exists', (file) => {
    expect(existsSync(path.join(UI_DIR, file))).toBe(true);
  });

  it('names each file once', () => {
    expect(catalogued).toEqual([...new Set(catalogued)]);
  });
});
