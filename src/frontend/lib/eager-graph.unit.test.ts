import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * Two heavy modules must stay out of the first load of the routes that don't use them; each is
 * its own chunk, fetched by `import()` at the boundary that needs it. A static import anywhere
 * pulls it back into every route that reaches that file (measured on a production build:
 * ~70 kB gzipped for the Supabase client on the Battle tab, ~50 kB for the effect drawings on the
 * Spells tab). This test reads the sources, so it costs nothing and needs no build.
 */
const ROOTS = ['app', 'src'];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(full);
    return /\.(ts|tsx)$/.test(entry.name) &&
      !/\.(unit|integration)\.test\.|\.test\./.test(entry.name)
      ? [full]
      : [];
  });
}

const FILES = ROOTS.flatMap((root) => sources(root)).filter(
  // The lab at /dev/grimoire is a development page that shows every drawing
  (file) => !file.includes(`${path.sep}dev${path.sep}`),
);

/** Files that import `target` with a static (non-type) `import ... from`, as repo-relative paths. */
function staticImporters(target: RegExp): string[] {
  const staticImport = /^import\s+(?!type\b)[^;]*?from\s+['"]([^'"]+)['"]/gms;
  return FILES.filter((file) => {
    const text = readFileSync(file, 'utf8');
    return [...text.matchAll(staticImport)].some(([, from]) => target.test(from));
  }).map((file) => file.split(path.sep).join('/'));
}

describe('heavy modules stay out of the eager graph', () => {
  it('the Supabase browser client is imported statically only by the password reset form', () => {
    // usePartyChannel loads it with import() once a party's channel is wanted
    expect(staticImporters(/(^|\/)supabase-browser$/)).toEqual([
      'src/frontend/components/auth/ResetPasswordForm.tsx',
    ]);
  });

  it('the effect drawings are imported statically by nothing the spellbook reaches', () => {
    // Only the lab (excluded above) and the loader, which imports them with import()
    expect(staticImporters(/card-effect\/art$|^\.\/art$/)).toEqual([]);
  });
});
