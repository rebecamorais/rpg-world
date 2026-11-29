import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PROVIDERS, SOURCES } from '../../shared/content/source-manifest';
import { CONTENT_ROOT, TEMPLATE, filesOnDisk, renderNotice } from './notice';

const read = (file: string): string => fs.readFileSync(path.join(process.cwd(), file), 'utf8');

const filesBySource = filesOnDisk(path.join(process.cwd(), CONTENT_ROOT), SOURCES);
const notice = renderNotice(read(TEMPLATE), SOURCES, PROVIDERS, filesBySource);

/** The `## ` / `### ` sections of the generated text, by heading. */
function sections(text: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const part of text.split(/^(?=#{2,3} )/m).slice(1)) {
    result.set(part.split('\n')[0], part);
  }
  return result;
}

describe('NOTICE', () => {
  it('matches the committed NOTICE', () => {
    expect(notice, 'rode npm run content:notice').toBe(read('NOTICE.md'));
  });

  it('cites SRD 5.2.1, not 5.2', () => {
    expect(notice).toContain('System Reference Document 5.2.1 ("SRD 5.2.1")');
    expect(notice).not.toContain('("SRD 5.2")');
  });

  it('reproduces every official attribution exactly, links aside', () => {
    const plain = notice.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/<(https?:[^>]+)>/g, '$1');
    for (const source of SOURCES) {
      for (const attribution of Object.values(source.attributions)) {
        expect(plain).toContain(attribution.text);
      }
    }
  });

  it('lists every content file under some provider', () => {
    const usedIn = [...sections(notice).values()]
      .flatMap((section) => section.split(/^Usado em:\n/m).slice(1))
      .join('\n');
    const missing = Object.entries(filesBySource).flatMap(([id, files]) =>
      files
        .map((file) => `${CONTENT_ROOT}/${id}/${file}`)
        .filter((file) => !usedIn.includes(`\`${file}\``)),
    );
    expect(filesBySource['srd-5.1']).toContain('i18n/sv/spells.json');
    expect(missing).toEqual([]);
  });

  it('keeps trademarks out of the SRD sections', () => {
    const withPhrase = [...sections(notice)]
      .filter(([, body]) => body.includes('não é afiliado'))
      .map(([heading]) => heading);
    expect(withPhrase).toEqual(['## Marcas']);
  });

  it('gives 5etools and the community translations no license of their own', () => {
    const all = sections(notice);
    for (const heading of ['### 5etools', '### Comunidade do RPG World']) {
      expect(all.get(heading)).toBeDefined();
      expect(all.get(heading)).not.toMatch(/^Licença/m);
    }
  });

  it('names the file that pins the 5etools version', () => {
    expect(notice).toContain('`scripts/content/5etools-source.ts`');
    expect(notice).not.toContain('import-5etools-spells.ts');
  });
});
