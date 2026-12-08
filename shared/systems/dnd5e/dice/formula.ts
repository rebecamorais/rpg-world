import { DiceError } from '@shared/dice/errors';
import { type Formula, format, parse } from '@shared/dice/parse';

import { toCanonical } from './tag-aliases';
import { ROLL_TAGS } from './tags';

/** A formula as it is saved: the canonical text with the syntax version (design, section 1). */
interface SavedFormula {
  v: 1;
  formula: string;
}

/** Reads a formula typed in `locale`: aliases become canonical tags, then the engine parses it. */
export function parseFormula(text: string, locale: string): Formula {
  return parse(toCanonical(text, locale), { tags: ROLL_TAGS });
}

/** What to save for a formula typed in `locale`: its canonical text, with `v: 1`. */
export function saveFormula(text: string, locale: string): SavedFormula {
  return { v: 1, formula: format(parseFormula(text, locale)) };
}

/** Reads a saved formula back. Its text is canonical: no aliases. An unknown `v` is refused. */
export function readSavedFormula(saved: SavedFormula): Formula {
  if (saved.v !== 1) throw new DiceError('unknown-version');
  return parse(saved.formula, { tags: ROLL_TAGS });
}
