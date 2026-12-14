/*
 * Which SRD class a sheet's free-text class field names. The sheet keeps the class as typed
 * ("wizard" from the list, "Mago" or "Clériga 5" written by hand), and every part of the app that
 * reads the class's rules (the sheet, the Battle tab, the roll route) must find the same one: a
 * "Bardo" that shows Jack of All Trades on screen must also add it when the server rolls.
 */

export const CLASS_IDS = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
] as const;

export type ClassId = (typeof CLASS_IDS)[number];

// The pt names, masculine and feminine (plus a few es forms); the ids are the en names
const CLASS_FORMS: Record<ClassId, string[]> = {
  barbarian: ['barbaro', 'barbara'],
  bard: ['bardo', 'barda'],
  cleric: ['clerigo', 'cleriga'],
  druid: ['druida'],
  fighter: ['guerreiro', 'guerreira'],
  monk: ['monge', 'monja'],
  paladin: ['paladino', 'paladina'],
  ranger: ['patrulheiro', 'patrulheira'],
  rogue: ['ladino', 'ladina'],
  sorcerer: ['feiticeiro', 'feiticeira', 'hechicera'],
  warlock: ['bruxo', 'bruxa', 'bruja'],
  wizard: ['mago', 'maga'],
};

/** Lowercase, no accents, words separated by single spaces: "Clériga 5" → "cleriga". */
export function normalizeName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .join(' ');
}

const NAMES = new Map<string, ClassId>(
  CLASS_IDS.flatMap((id) => [id, ...CLASS_FORMS[id]].map((name) => [name, id] as const)),
);

/**
 * The SRD class named in a sheet's class field, or null: the id or a pt/es name, in any case and
 * with or without accents. The whole text is tried first, then each word in order
 * ("Paladino/Bruxo" → paladin, "Mago 5" → wizard).
 */
export function matchClassId(text: string | null | undefined): ClassId | null {
  if (!text) return null;
  const whole = normalizeName(text);
  return (
    NAMES.get(whole) ??
    whole.split(' ').reduce<ClassId | null>((found, word) => found ?? NAMES.get(word) ?? null, null)
  );
}

/**
 * Every SRD class the class field names, in order and once each: "Paladino/Bruxo" → paladin and
 * warlock. The sheet has one class field, so a multiclass character is only this text; whoever
 * reads per-class rules from it (the spell attack's ability) must not take the first for all.
 */
export function matchClassIds(text: string | null | undefined): ClassId[] {
  if (!text) return [];
  const whole = NAMES.get(normalizeName(text));
  if (whole) return [whole];
  const found = normalizeName(text)
    .split(' ')
    .flatMap((word) => NAMES.get(word) ?? []);
  return [...new Set(found)];
}
