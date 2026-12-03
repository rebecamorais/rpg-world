import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import en from '../../../messages/en.json';
import pt from '../../../messages/pt.json';
import { LANGUAGE_GROUPS, LANGUAGE_IDS, isLanguageId } from './languages';

type LanguageFile = { id: string; type: string }[];

const contentIds = (book: string, type?: string) =>
  (
    JSON.parse(
      readFileSync(path.join(process.cwd(), 'content/dnd5e', book, 'languages.json'), 'utf8'),
    ) as LanguageFile
  )
    .filter((language) => !type || language.type === type)
    .map((language) => language.id)
    .sort();

describe('catálogo de idiomas do SRD 5.1', () => {
  it('tem os 16 idiomas e os dois secretos, sem repetir', () => {
    expect(LANGUAGE_IDS).toHaveLength(18);
    expect(new Set(LANGUAGE_IDS).size).toBe(18);
    expect(LANGUAGE_IDS).toEqual(expect.arrayContaining(['druidic', 'thieves-cant']));
  });

  it.each([
    ['en', en],
    ['pt', pt],
  ])('todo id tem nome em %s, e só eles', (_, messages) => {
    expect(Object.keys(messages.proficiencies.languages).sort()).toEqual([...LANGUAGE_IDS].sort());
  });

  it('nome não é id', () => {
    expect(isLanguageId('elvish')).toBe(true);
    expect(isLanguageId('Élfico')).toBe(false);
    expect(isLanguageId('Elvish')).toBe(false);
  });
});

// The sheet saves these ids in `proficiencies.languages`: the list and the files must not drift apart
describe('idiomas da ficha e os arquivos de conteúdo', () => {
  it.each(Object.entries(LANGUAGE_GROUPS))('os %s são os mesmos do SRD 5.1', (type, ids) => {
    expect(contentIds('srd-5.1', type)).toEqual([...ids].sort());
  });

  it('o SRD 5.2 só acrescenta a Língua de Sinais Comum, que a ficha ainda não tem', () => {
    expect(contentIds('srd-5.2').filter((id) => !isLanguageId(id))).toEqual([
      'common-sign-language',
    ]);
    expect(LANGUAGE_IDS.filter((id) => !contentIds('srd-5.2').includes(id))).toEqual([]);
  });
});
