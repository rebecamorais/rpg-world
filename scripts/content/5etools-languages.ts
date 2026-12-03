import { contentIdFromName } from '@shared/content/content-key';
import type { LanguageData, LanguageText } from '@shared/systems/dnd5e/content/language.schema';

/*
 * Converts 5etools languages (data/languages.json) to the content format: the SRD 5.1 languages
 * (PHB) and the SRD 5.2 ones (XPHB). Only the fields the conversion reads are typed; any other
 * field stops the import, so nothing is lost without anyone noticing.
 */

export interface FiveToolsLanguage {
  name: string;
  source: string;
  srd?: boolean;
  srd52?: boolean;
  type: string;
  script?: string;
  dialects?: string[];
  typicalSpeakers?: string[];
  origin?: string;
}

const BOOKS = {
  // The SRD 5.1 table: standard and exotic; Druidic and Thieves' Cant come from the classes
  'srd-5.1': { source: 'PHB', flag: 'srd', types: ['standard', 'exotic', 'secret'] },
  'srd-5.2': { source: 'XPHB', flag: 'srd52', types: ['standard', 'rare'] },
} as const;

export type LanguageBook = keyof typeof BOOKS;

const READ = new Set(['name', 'source', 'srd', 'srd52', 'type', 'script', 'dialects']);
const IGNORED = new Set([
  'page',
  'basicRules',
  'basicRules2024',
  'reprintedAs',
  'additionalSources',
  'hasFluffImages',
  'fonts',
  // 5etools takes these from the Player's Handbook, and they differ from the SRD's (5.1 lists
  // aboleths and cloakers for Deep Speech, 5etools mind flayers and beholders; 5.2.1 has no origin)
  'typicalSpeakers',
  'origin',
  // Race or class flavor; the SRD has it in the species and class texts, not in the language
  'entries',
]);

export const isSrdLanguage = (language: FiveToolsLanguage, book: LanguageBook) =>
  language.source === BOOKS[book].source && language[BOOKS[book].flag] === true;

/** A language as rules data and English texts. */
export function toLanguage(
  language: FiveToolsLanguage,
  book: LanguageBook,
): { data: LanguageData; text: LanguageText } {
  const unknown = Object.keys(language).filter((key) => !READ.has(key) && !IGNORED.has(key));
  if (unknown.length)
    throw new Error(`${language.name}: fields the importer doesn't know: ${unknown.join(', ')}`);
  const types: readonly string[] = BOOKS[book].types;
  if (!types.includes(language.type))
    throw new Error(`${language.name}: type "${language.type}" is not one of ${book}'s`);

  // The SRD 5.2.1 table has no script column
  const script =
    book === 'srd-5.1' && language.script && language.script !== 'none'
      ? contentIdFromName(language.script)
      : undefined;
  const dialects = language.dialects?.map((name) => [contentIdFromName(name), name] as const);

  return {
    data: {
      id: contentIdFromName(language.name),
      type: language.type as LanguageData['type'],
      ...(script && { script }),
      ...(dialects && { dialects: dialects.map(([id]) => id) }),
    },
    text: {
      name: language.name,
      ...(dialects && { dialects: Object.fromEntries(dialects) }),
    },
  };
}
