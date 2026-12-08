import { DiceError } from './errors';
import { type Formula, type Sign, checkDiceLimits, principalDie } from './parse';
import { type RandomSource, cryptoRandom, rollDie } from './random';

/** Where a roll comes from (never from the formula's text): it decides what is checked and allowed. */
export type RollType = 'check' | 'save' | 'attack' | 'damage' | 'free';

/** How the roll is made, chosen before rolling. */
export type RollMode = 'normal' | 'advantage' | 'disadvantage' | 'critical';

/** What a tag is worth, from the system: the value and the key of its label (not the text). */
export type TagResolver = (tag: string) => { value: number; label: string };

/** The lowest value the principal d20 can count as (Reliable Talent), with why, for the sum. */
export interface MinPrincipal {
  value: number;
  /** A key the system gives (the rule's id), never text for people. */
  reason: string;
}

/** What happened to the principal d20: which roll counts, its natural value and any minimum. */
interface PrincipalRoll {
  /** Index in `rolls` of the d20 that counts (advantage and disadvantage roll two). */
  kept: number;
  natural: number;
  minimum?: { from: number; to: number; reason: string };
}

type RollPart =
  | {
      kind: 'dice';
      sign: Sign;
      /** The term's dice count after a critical. The principal d20 with advantage or disadvantage keeps 1 here and has 2 `rolls`. */
      count: number;
      faces: number;
      rolls: number[];
      subtotal: number;
      principal?: PrincipalRoll;
    }
  | { kind: 'tag'; sign: Sign; tag: string; label: string; value: number }
  | { kind: 'number'; sign: Sign; value: number };

export interface RollResult {
  type: RollType;
  mode: RollMode;
  parts: RollPart[];
  /** The sum of the parts with their signs, never cut: the system decides how to show it. */
  total: number;
  /**
   * Markers of the principal d20 (the natural value of the one that counts). Absent on damage
   * and when the formula has no principal die. `critical` is only ever true on an attack.
   */
  markers?: { natural20: boolean; natural1: boolean; critical: boolean };
}

export interface EvaluateOptions {
  type: RollType;
  /** Defaults to `normal`. */
  mode?: RollMode;
  resolve: TagResolver;
  /** Tests inject a source; the default is `crypto.getRandomValues`. */
  random?: RandomSource;
  /** A floor for the principal d20, after advantage or disadvantage; never on damage. */
  minPrincipal?: MinPrincipal;
  /** The lowest natural d20 that is a critical hit on an attack (2..20); defaults to 20. */
  critThreshold?: number;
}

/** The modes each roll type accepts (design, section 1, "Tipo da rolagem"). */
const MODES: Record<RollType, readonly RollMode[]> = {
  check: ['normal', 'advantage', 'disadvantage'],
  save: ['normal', 'advantage', 'disadvantage'],
  attack: ['normal', 'advantage', 'disadvantage'],
  damage: ['normal', 'critical'],
  free: ['normal', 'advantage', 'disadvantage'],
};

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
 * Checks the type, the mode and the principal die, and the dice limits after the mode's
 * transformation. Returns the index of the principal die that this roll treats as one (never on
 * damage), and by how much every dice term's count is multiplied (2 on a critical). Nothing here
 * rolls a die.
 */
function prepare(
  formula: Formula,
  type: RollType,
  mode: RollMode,
): { principal: number | null; factor: number } {
  if (!MODES[type].includes(mode)) throw new DiceError('mode-not-allowed');
  if (type === 'damage') {
    if (mode === 'normal') return { principal: null, factor: 1 };
    checkDiceLimits(formula.terms, 'critical', 0, 2);
    return { principal: null, factor: 2 };
  }
  const principal = principalDie(formula);
  const needsPrincipal = type !== 'free' || mode !== 'normal';
  if (needsPrincipal && principal === null) throw new DiceError('principal-die-required');
  if (mode !== 'normal') checkDiceLimits(formula.terms, 'advantage', 1);
  return { principal, factor: 1 };
}

/** Rolls the principal d20: twice with advantage or disadvantage, then the minimum, if any. */
function rollPrincipal(
  mode: RollMode,
  random: RandomSource,
  minimum: MinPrincipal | undefined,
): { rolls: number[]; subtotal: number; principal: PrincipalRoll } {
  const rolls =
    mode === 'normal' ? [rollDie(20, random)] : [rollDie(20, random), rollDie(20, random)];
  let kept = 0;
  if (mode === 'advantage' && rolls[1] > rolls[0]) kept = 1;
  if (mode === 'disadvantage' && rolls[1] < rolls[0]) kept = 1;
  const natural = rolls[kept];
  if (minimum && natural < minimum.value) {
    const to = minimum.value;
    return {
      rolls,
      subtotal: to,
      principal: { kept, natural, minimum: { from: natural, to, reason: minimum.reason } },
    };
  }
  return { rolls, subtotal: natural, principal: { kept, natural } };
}

/**
 * Rolls a parsed formula: every term becomes a named part (the dice with what they rolled, the
 * tag with its label, the number), and the total is their signed sum. The type, the mode, the
 * principal die and the limits after the mode are checked, and the tags resolved, before any die
 * is rolled, so a refusal consumes no randomness.
 */
export function evaluate(formula: Formula, options: EvaluateOptions): RollResult {
  const { type, resolve } = options;
  const mode = options.mode ?? 'normal';
  const random = options.random ?? cryptoRandom;
  const critThreshold = options.critThreshold ?? 20;
  if (!Number.isInteger(critThreshold) || critThreshold < 2 || critThreshold > 20) {
    throw new RangeError(`critThreshold ${critThreshold} is not a d20 face from 2 to 20`);
  }
  const { principal, factor } = prepare(formula, type, mode);
  const { terms } = formula;
  const tags = terms.map((term) => (term.kind === 'tag' ? resolveTag(resolve, term.tag) : null));

  let natural: number | null = null;
  const parts = terms.map((term, index): RollPart => {
    if (term.kind === 'number') return { kind: 'number', sign: term.sign, value: term.value };
    if (term.kind === 'tag') {
      const { value, label } = tags[index]!;
      return { kind: 'tag', sign: term.sign, tag: term.tag, label, value };
    }
    const count = term.count * factor;
    const dice = { kind: 'dice' as const, sign: term.sign, count, faces: term.faces };
    if (index === principal) {
      const rolled = rollPrincipal(mode, random, options.minPrincipal);
      natural = rolled.principal.natural;
      return { ...dice, ...rolled };
    }
    const rolls = Array.from({ length: count }, () => rollDie(term.faces, random));
    return { ...dice, rolls, subtotal: rolls.reduce((sum, face) => sum + face, 0) };
  });
  const total = parts.reduce(
    (sum, part) => sum + part.sign * (part.kind === 'dice' ? part.subtotal : part.value),
    0,
  );
  const result: RollResult = { type, mode, parts, total };
  if (natural !== null) {
    result.markers = {
      natural20: natural === 20,
      natural1: natural === 1,
      critical: type === 'attack' && natural >= critThreshold,
    };
  }
  return result;
}
