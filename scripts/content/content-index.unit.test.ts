import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { SOURCES } from '../../shared/content/source-manifest';
import { renderContentIndex } from './content-index';

const GENERATED = 'src/backend/shared/content/content-index.generated.ts';
const ROOTS = ['app', 'src', 'shared'];
const SOURCE = /\.(ts|tsx|js|jsx|mjs)$/;
const TEST_FILE = /\.(test|spec)\./;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(full);
    return SOURCE.test(entry.name) && !TEST_FILE.test(entry.name) ? [full] : [];
  });

describe('content index', () => {
  it('matches the committed index', () => {
    const committed = existsSync(GENERATED) ? readFileSync(GENERATED, 'utf8') : '';
    expect(renderContentIndex(SOURCES), 'rode npm run content:index').toBe(committed);
  });

  it('imports only served locales', () => {
    const text = renderContentIndex(SOURCES);
    expect(text).not.toContain('/i18n/es/');
    expect(text).not.toContain('/i18n/sv/');
    expect(text).toContain('/i18n/pt/');
  });

  it('is imported only by the backend', () => {
    const offenders = ROOTS.flatMap(walk).filter(
      (file) =>
        !file.startsWith('src/backend/') &&
        readFileSync(file, 'utf8')
          .split('\n')
          .some(
            (line) =>
              /\b(from|import|require)\b/.test(line) && line.includes('content-index.generated'),
          ),
    );
    expect(offenders).toEqual([]);
  });
});
