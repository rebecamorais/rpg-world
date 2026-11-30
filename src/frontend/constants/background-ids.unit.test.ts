import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { CharacterBackground } from './character-choices';

const CONTENT = path.join(process.cwd(), 'content/dnd5e');

const idsOf = (book: string) =>
  (
    JSON.parse(readFileSync(path.join(CONTENT, book, 'backgrounds.json'), 'utf8')) as {
      id: string;
    }[]
  ).map((b) => b.id);

// The sheet saves these ids in `system_data.background`: the list and the files must not drift apart
describe('ids dos antecedentes', () => {
  it('o SRD 5.1 tem só o Acólito, e o SRD 5.2 tem exatamente a lista da ficha', () => {
    expect(idsOf('srd-5.1')).toEqual([CharacterBackground.ACOLYTE]);
    expect(idsOf('srd-5.2').sort()).toEqual(Object.values(CharacterBackground).sort());
  });
});
