import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * The generic part of the pipeline (core, validation) knows nothing about the project: no content,
 * no glossary, no unit policy, no app code. Only the adapter does. Same idea as
 * `system-boundary.unit.test.ts`, stricter: an allowlist of what generic code may import.
 */
const HERE = import.meta.dirname;
const GENERIC = ['core', 'validation'];
const SOURCE = /\.(ts|tsx|js|mjs)$/;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g;
const PACKAGES = new Set(['vitest', '@formatjs/icu-messageformat-parser']);

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return SOURCE.test(entry.name) ? [full] : [];
  });

const allowed = (file: string, specifier: string): boolean => {
  if (specifier.startsWith('node:')) return true;
  if (PACKAGES.has(specifier)) return true;
  if (!specifier.startsWith('.')) return false;
  const target = path.relative(HERE, path.resolve(path.dirname(file), specifier));
  return GENERIC.some((dir) => target === dir || target.startsWith(`${dir}${path.sep}`));
};

const files = GENERIC.flatMap((dir) => walk(path.join(HERE, dir)));

describe('localization pipeline boundary', () => {
  it('finds the generic code', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('core and validation import nothing of the project', () => {
    const offenders = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
        .filter((match) => !allowed(file, match[2]))
        .map(
          (match) =>
            `${path.relative(HERE, file)} importa "${match[2]}". Só adapters/ conhece o projeto; passe pelo perfil (core/contracts.ts).`,
        ),
    );
    expect(offenders).toEqual([]);
  });

  it('the check catches a project import', () => {
    const file = path.join(HERE, 'validation', 'x.ts');
    expect(allowed(file, '../adapters/rpgworld/glossary')).toBe(false);
    expect(allowed(file, '@shared/content/tags')).toBe(false);
    expect(allowed(file, '../../../content/dnd5e/srd-5.1/spells.json')).toBe(false);
    expect(allowed(file, '../core/contracts')).toBe(true);
  });
});
