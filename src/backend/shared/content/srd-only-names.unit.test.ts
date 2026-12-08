import { describe, expect, it, vi } from 'vitest';

import { CONTENT_FILES } from './content-index.generated';

vi.mock('server-only', () => ({}));

/**
 * Names from the paid books that the SRDs leave out: the wizards in spell and item names, the
 * Dragonlance setting and the DMG's artifact tables. The 5etools texts keep them, even inside a
 * tag's reference, so each importer swaps them for the SRD's wording.
 */
const PAID_BOOK_NAMES =
  /\b(?:Heward|Leomund|Mordenkainen|Otiluke|Melf|Tasha|Bigby|Evard|Drawmij|Nystul|Rary|Tenser|Otto|Elminster|Krynn|Takhisis)'?s?\b|Artifact Properties|Player's Handbook|Dungeon Master's Guide|Monster Manual/;

/**
 * Known and waiting: the SRD 5.2.1 says "Monsters" where 5etools links the Monster Manual, but the
 * Spanish translations (Weblate) keep the same tag, and the tags of a translation must match the
 * English. Fixing them needs the Spanish wording too. This list only shrinks.
 */
const WAITING = [
  'srd-5.2/spell/awaken/description: Monster Manual',
  'srd-5.2/spell/create-undead/description: Monster Manual',
  'srd-5.2/spell/create-undead/higherLevel: Monster Manual',
];

/** Every served English string, by file and path. */
function englishStrings() {
  const found: { where: string; text: string }[] = [];
  const walk = (value: unknown, where: string) => {
    if (typeof value === 'string') found.push({ where, text: value });
    else if (value && typeof value === 'object')
      Object.entries(value).forEach(([key, inner]) => walk(inner, `${where}/${key}`));
  };
  for (const [source, files] of Object.entries(CONTENT_FILES))
    for (const [type, file] of Object.entries(files)) walk(file.texts, `${source}/${type}`);
  return found;
}

describe('conteúdo servido só com nomes do SRD', () => {
  it('nenhum texto em inglês, nem a referência de uma tag, usa um nome dos livros pagos', () => {
    const strings = englishStrings();
    expect(strings.length).toBeGreaterThan(1000);
    const cited = strings
      .filter(({ text }) => PAID_BOOK_NAMES.test(text))
      .map(({ where, text }) => `${where}: ${text.match(PAID_BOOK_NAMES)![0]}`);
    expect(cited).toEqual(WAITING);
  });

  it('nenhum texto em inglês diz "DM" ou "Dungeon Master": os PDFs dos dois SRD dizem "GM"', () => {
    const dm = /\bDM\b|Dungeon Master/;
    const found = englishStrings()
      .filter(({ text }) => dm.test(text))
      .map(({ where }) => where);
    expect(found).toEqual([]);
  });
});
