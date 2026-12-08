import { DiceError } from './errors';

/*
 * The closed grammar of a formula (rolls design, section 1):
 *
 *   expr   := ['-'] term (op term)*      op: '+' | '-'
 *   term   := dice | number | tag
 *   dice   := [count] ('d' | 'D') faces  count 1..100 (omitted = 1)
 *   faces  := 2 | 3 | 4 | 6 | 8 | 10 | 12 | 20 | 100
 *   number := 0..999
 *   tag    := [A-Z]+                     only the tags the system declares
 *
 * Whitespace is ignored anywhere. Nothing else: no parentheses, multiplication, division,
 * exploding or rerolling. The engine knows nothing of what a tag means.
 */

export const DICE_FACES = [2, 3, 4, 6, 8, 10, 12, 20, 100] as const;

export const DICE_LIMITS = {
  maxLength: 120,
  maxTerms: 12,
  /** Dice in one term, and in the whole formula. */
  maxDiceInTerm: 100,
  maxDice: 100,
  maxNumber: 999,
} as const;

export type Sign = 1 | -1;

export type Term = { sign: Sign } & (
  | { kind: 'dice'; count: number; faces: number }
  | { kind: 'number'; value: number }
  | { kind: 'tag'; tag: string }
);

export interface Formula {
  terms: Term[];
}

// Past the end the character is undefined, read as '', which is neither
const isDigit = (char = '') => char >= '0' && char <= '9';
const isUpper = (char = '') => char >= 'A' && char <= 'Z';
const isDieLetter = (char: string | undefined) => char === 'd' || char === 'D';

/**
 * Checks the dice limits of a formula: per term and in total, with every count multiplied by
 * `factor` (2 on a critical) and counting `extraDice` too (the second d20 of advantage). `after`
 * names the transformation that made the formula, so the refusal can say it.
 */
export function checkDiceLimits(
  terms: readonly Term[],
  after?: 'critical' | 'advantage',
  extraDice = 0,
  factor = 1,
): void {
  let total = extraDice;
  for (const term of terms) {
    if (term.kind !== 'dice') continue;
    const count = term.count * factor;
    if (count > DICE_LIMITS.maxDiceInTerm) {
      throw new DiceError('too-many-dice-in-term', {
        limit: DICE_LIMITS.maxDiceInTerm,
        actual: count,
        after,
      });
    }
    total += count;
  }
  if (total > DICE_LIMITS.maxDice) {
    throw new DiceError('too-many-dice', { limit: DICE_LIMITS.maxDice, actual: total, after });
  }
}

/**
 * Reads a formula. Every refusal is a `DiceError` with its code; a tag outside `tags` is refused
 * here, so it can never count as 0.
 */
export function parse(text: string, { tags }: { tags: readonly string[] }): Formula {
  if (text.length > DICE_LIMITS.maxLength) {
    throw new DiceError('too-long', { limit: DICE_LIMITS.maxLength, actual: text.length });
  }
  // Without the whitespace, keeping where each character was in the text
  const chars: string[] = [];
  const at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (/\s/.test(text[i])) continue;
    chars.push(text[i]);
    at.push(i);
  }
  if (chars.length === 0) throw new DiceError('empty');
  const fail = (index: number): never => {
    throw new DiceError('syntax', { position: at[index] ?? text.length });
  };

  let i = 0;
  const readDigits = () => {
    let digits = '';
    while (isDigit(chars[i])) digits += chars[i++];
    return digits;
  };

  const terms: Term[] = [];
  let sign: Sign = 1;
  if (chars[0] === '-') {
    sign = -1;
    i++;
  }
  for (;;) {
    const position = at[i];
    if (isDigit(chars[i]) || (isDieLetter(chars[i]) && isDigit(chars[i + 1]))) {
      const countDigits = readDigits();
      if (isDieLetter(chars[i])) {
        i++;
        const facesDigits = readDigits();
        if (facesDigits === '') fail(i);
        const count = countDigits === '' ? 1 : Number(countDigits);
        const faces = Number(facesDigits);
        if (count < 1) throw new DiceError('bad-quantity', { position, actual: count });
        if (count > DICE_LIMITS.maxDiceInTerm) {
          throw new DiceError('too-many-dice-in-term', {
            position,
            limit: DICE_LIMITS.maxDiceInTerm,
            actual: count,
          });
        }
        if (!(DICE_FACES as readonly number[]).includes(faces)) {
          throw new DiceError('bad-faces', { position, actual: faces });
        }
        terms.push({ sign, kind: 'dice', count, faces });
      } else {
        const value = Number(countDigits);
        if (value > DICE_LIMITS.maxNumber) {
          throw new DiceError('number-out-of-range', {
            position,
            limit: DICE_LIMITS.maxNumber,
            actual: value,
          });
        }
        terms.push({ sign, kind: 'number', value });
      }
    } else if (isUpper(chars[i])) {
      let tag = '';
      while (isUpper(chars[i])) tag += chars[i++];
      if (!tags.includes(tag)) throw new DiceError('unknown-tag', { position, tag });
      terms.push({ sign, kind: 'tag', tag });
    } else {
      fail(i);
    }

    if (i === chars.length) break;
    if (chars[i] !== '+' && chars[i] !== '-') fail(i);
    sign = chars[i] === '-' ? -1 : 1;
    i++;
  }

  if (terms.length > DICE_LIMITS.maxTerms) {
    throw new DiceError('too-many-terms', { limit: DICE_LIMITS.maxTerms, actual: terms.length });
  }
  checkDiceLimits(terms);
  return { terms };
}

const termText = (term: Term): string => {
  if (term.kind === 'dice') return `${term.count}d${term.faces}`;
  if (term.kind === 'number') return String(term.value);
  return term.tag;
};

/**
 * The principal die (design, section 1, M3), by its index: the only dice term with count 1,
 * 20 faces and a `+` sign. Null when there is none, or more than one.
 */
export function principalDie(formula: Formula): number | null {
  const found = formula.terms.flatMap((term, index) =>
    term.sign === 1 && termText(term) === '1d20' ? [index] : [],
  );
  return found.length === 1 ? found[0] : null;
}

/** The canonical text of a formula (`1d20 + DEX + 2`), the one that is saved. */
export function format(formula: Formula): string {
  return formula.terms
    .map((term, index) => {
      if (index === 0) return `${term.sign === -1 ? '-' : ''}${termText(term)}`;
      return `${term.sign === -1 ? '-' : '+'} ${termText(term)}`;
    })
    .join(' ');
}
