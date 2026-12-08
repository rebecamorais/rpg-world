import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PROVIDERS, SOURCES, contentFiles, sourcesWith } from './source-manifest';

const CONTENT_DIR = path.join(process.cwd(), 'content/dnd5e');

function jsonFiles(dir: string, prefix = ''): string[] {
  return fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return jsonFiles(dir, rel);
    return entry.name.endsWith('.json') && rel !== 'source.json' ? [rel] : [];
  });
}

describe('source manifests', () => {
  it('parses both manifests and the providers', () => {
    expect(SOURCES.map((s) => s.id)).toEqual(['srd-5.1', 'srd-5.2']);
    expect(PROVIDERS.length).toBeGreaterThan(0);
  });

  it('credits only known providers', () => {
    const ids = new Set(PROVIDERS.map((p) => p.id));
    const unknown = SOURCES.flatMap((s) => s.credits.map((c) => c.provider)).filter(
      (id) => !ids.has(id),
    );
    expect(unknown).toEqual([]);
  });

  it('credits every content file on disk', () => {
    const uncredited: string[] = [];
    for (const source of SOURCES) {
      const dir = path.join(CONTENT_DIR, source.id);
      for (const file of jsonFiles(dir)) {
        const parts = file.split('/');
        const locale = parts.length === 1 ? 'en' : parts[1];
        const type = path.basename(file, '.json');
        const covered = source.credits.some(
          (c) => c.locale === locale && c.types.some((t) => source.types[t] === type),
        );
        if (!covered) uncredited.push(`${source.id}/${file}`);
      }
    }
    expect(uncredited).toEqual([]);
  });

  it('credits each type once per provider, locale and note', () => {
    const repeated: string[] = [];
    for (const source of SOURCES) {
      const seen = new Set<string>();
      for (const c of source.credits) {
        for (const type of c.types) {
          const key = `${source.id} ${c.provider} ${c.locale} ${type} ${c.note ?? ''}`;
          if (seen.has(key)) repeated.push(key.trim());
          seen.add(key);
        }
      }
    }
    expect(repeated).toEqual([]);
  });

  it('maps each type to a file of its own', () => {
    for (const source of SOURCES) {
      const files = Object.values(source.types);
      expect(new Set(files).size).toBe(files.length);
    }
  });

  it('serves only locales that exist on disk', () => {
    for (const source of SOURCES) {
      for (const locale of source.servedLocales) {
        expect(fs.existsSync(path.join(CONTENT_DIR, source.id, 'i18n', locale))).toBe(true);
      }
      expect(source.servedLocales).toEqual(['en', 'pt']);
    }
  });

  it('finds the sources that hold a type', () => {
    expect(sourcesWith('spell').map((s) => s.id)).toEqual(['srd-5.1', 'srd-5.2']);
    expect(sourcesWith('monster')).toEqual([]);
  });

  it('lists the files of the served locales', () => {
    const files = contentFiles(SOURCES[0], ['en', 'pt']);
    expect(files).toContain('spells.json');
    expect(files).toContain('i18n/pt/spells.json');
    expect(files).not.toContain('i18n/es/spells.json');
  });
});
