import { ROLL_TAGS } from './tags';

type RollTag = (typeof ROLL_TAGS)[number];

/*
 * Localized names a person may type for a tag, by served locale, in lower case (matched in any
 * case). They are input data, not screen text: the label a screen shows comes from the messages.
 * The canonical tags themselves are accepted in any case and in every locale.
 */
export const TAG_ALIASES: Record<string, Record<string, RollTag>> = {
  // The canonical tags are already the English names
  en: {},
  pt: {
    for: 'STR',
    des: 'DEX',
    con: 'CON',
    int: 'INT',
    sab: 'WIS',
    car: 'CHA',
    prof: 'PROF',
    nível: 'LEVEL',
    nivel: 'LEVEL',
  },
};

// A run of letters (with combining accents); the `d` of a die is the only one followed by a digit
const WORD = /[\p{L}\p{M}]+/gu;

/**
 * The canonical text of a localized formula: every alias of `locale` and every canonical tag, in
 * any case, becomes the canonical tag in upper case. The `d`/`D` of a die is left alone. A word
 * that is neither is put in upper case and left for the engine to refuse as an unknown tag.
 */
export function toCanonical(input: string, locale: string): string {
  // `pt-BR` uses the `pt` aliases. The text is NFC first, so every alias keeps its tag's length and
  // an error position still points at what the person typed.
  const base = locale.split('-')[0].toLowerCase();
  const aliases = Object.hasOwn(TAG_ALIASES, base) ? TAG_ALIASES[base] : {};
  const text = input.normalize('NFC');
  return text.replace(WORD, (word, offset: number) => {
    // `D` needs no guard: in upper case it stays as it is
    if (word === 'd' && /[0-9]/.test(text.charAt(offset + word.length))) {
      return word;
    }
    const key = word.normalize('NFC').toLowerCase();
    return Object.hasOwn(aliases, key) ? aliases[key] : word.toUpperCase();
  });
}

/**
 * A canonical formula as a screen in `locale` shows it: each tag becomes its first alias there, in
 * upper case (`DEX` → `DES` in `pt`). `toCanonical` reads it back to the same text.
 */
export function toLocalized(formula: string, locale: string): string {
  const base = locale.split('-')[0].toLowerCase();
  const aliases = Object.hasOwn(TAG_ALIASES, base) ? TAG_ALIASES[base] : {};
  const shown = new Map<string, string>();
  for (const [alias, tag] of Object.entries(aliases)) {
    if (!shown.has(tag)) shown.set(tag, alias.toUpperCase());
  }
  return formula.replace(/[A-Z]+/g, (word) => shown.get(word) ?? word);
}
