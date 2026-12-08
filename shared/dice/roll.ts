import { DiceError } from './errors';
import type { Formula, Sign } from './parse';
import { type RandomSource, cryptoRandom, rollDie } from './random';

/** Where a roll comes from (never from the formula's text): it decides what is checked and allowed. */
export type RollType = 'check' | 'save' | 'attack' | 'damage' | 'free';

/** What a tag is worth, from the system: the value and the key of its label (not the text). */
export type TagResolver = (tag: string) => { value: number; label: string };

export type RollPart =
  | { kind: 'dice'; sign: Sign; count: number; faces: number; rolls: number[]; subtotal: number }
  | { kind: 'tag'; sign: Sign; tag: string; label: string; value: number }
  | { kind: 'number'; sign: Sign; value: number };

export interface RollResult {
  type: RollType;
  parts: RollPart[];
  /** The sum of the parts with their signs, never cut: the system decides how to show it. */
  total: number;
}

export interface EvaluateOptions {
  type: RollType;
  resolve: TagResolver;
  /** Tests inject a source; the default is `crypto.getRandomValues`. */
  random?: RandomSource;
}

/** Resolves a tag, or refuses it: a tag that does not resolve to a whole number never counts as 0. */
function resolveTag(resolve: TagResolver, tag: string): { value: number; label: string } {
  let resolved: { value: number; label: string };
  try {
    resolved = resolve(tag);
  } catch (error) {
    if (error instanceof DiceError) throw error;
    throw new DiceError('unknown-tag', { tag });
  }
  if (!Number.isInteger(resolved?.value)) throw new DiceError('unknown-tag', { tag });
  return { value: resolved.value, label: resolved.label };
}

/**
 * Rolls a parsed formula: every term becomes a named part (the dice with what they rolled, the
 * tag with its label, the number), and the total is their signed sum. Tags are resolved before
 * any die is rolled, so a refusal consumes no randomness.
 */
export function evaluate(formula: Formula, options: EvaluateOptions): RollResult {
  const random = options.random ?? cryptoRandom;
  const tags = formula.terms.map((term) =>
    term.kind === 'tag' ? resolveTag(options.resolve, term.tag) : null,
  );
  const parts = formula.terms.map((term, index): RollPart => {
    if (term.kind === 'number') return { kind: 'number', sign: term.sign, value: term.value };
    if (term.kind === 'tag') {
      const { value, label } = tags[index]!;
      return { kind: 'tag', sign: term.sign, tag: term.tag, label, value };
    }
    const rolls = Array.from({ length: term.count }, () => rollDie(term.faces, random));
    const subtotal = rolls.reduce((sum, face) => sum + face, 0);
    return { kind: 'dice', sign: term.sign, count: term.count, faces: term.faces, rolls, subtotal };
  });
  const total = parts.reduce(
    (sum, part) => sum + part.sign * (part.kind === 'dice' ? part.subtotal : part.value),
    0,
  );
  return { type: options.type, parts, total };
}
