import type { Edition } from '@shared/systems/dnd5e/content/editions';

import type { RollWarning } from '../domain/roll-views';
import type { ParticipantCondition } from '../domain/system-roller';

/*
 * What each condition does to the rolls of this step (rolls design, section 8): the app applies
 * none of it, the roll only lists it as "not applied". Read from the text of each source's
 * conditions.json (plan, decision 16). The edition is the condition key's source, not the
 * sheet's: the GM marks conditions by the party's book. The attack row came with the Battle's
 * actions (#366); damage gets no condition warning.
 */

/** The roll a condition is checked against. `free` is a free formula with a principal d20. */
export type ConditionRoll =
  | { kind: 'check' }
  | { kind: 'initiative' }
  | { kind: 'save'; ability: string }
  | { kind: 'attack' }
  | { kind: 'free' };

type Effect = 'disadvantage' | 'advantage' | 'auto-fail' | 'may-fail';

/** The effect on a check, save, initiative or attack, or nothing; `free` is decided from these. */
type Rule = (roll: Exclude<ConditionRoll, { kind: 'free' }>, level: number) => Effect | null;

const onChecks =
  (effect: Effect): Rule =>
  (roll) =>
    roll.kind === 'check' || roll.kind === 'initiative' ? effect : null;

const onSkillChecks =
  (effect: Effect): Rule =>
  (roll) =>
    roll.kind === 'check' ? effect : null;

const onAttacks =
  (effect: Effect): Rule =>
  (roll) =>
    roll.kind === 'attack' ? effect : null;

/** The first rule that has an effect on the roll. */
const either =
  (...rules: Rule[]): Rule =>
  (roll, level) =>
    rules.reduce<Effect | null>((found, rule) => found ?? rule(roll, level), null);

const failsStrDexSaves: Rule = (roll) =>
  roll.kind === 'save' && (roll.ability === 'STR' || roll.ability === 'DEX') ? 'auto-fail' : null;

const SHARED: Record<string, Rule> = {
  // "automatically fails any ability check that requires sight"; "the creature's attack rolls
  // have disadvantage"
  blinded: either(onSkillChecks('may-fail'), onAttacks('disadvantage')),
  deafened: onSkillChecks('may-fail'),
  // "disadvantage on ability checks and attack rolls while the source of its fear is within sight"
  frightened: either(onChecks('disadvantage'), onAttacks('disadvantage')),
  // "disadvantage on attack rolls and ability checks"
  poisoned: either(onChecks('disadvantage'), onAttacks('disadvantage')),
  // "the creature's attack rolls have advantage"
  invisible: onAttacks('advantage'),
  // "The creature has disadvantage on attack rolls"
  prone: onAttacks('disadvantage'),
  paralyzed: failsStrDexSaves,
  petrified: failsStrDexSaves,
  stunned: failsStrDexSaves,
  unconscious: failsStrDexSaves,
  // "disadvantage on Dexterity saving throws"; "the creature's attack rolls have disadvantage"
  restrained: either(
    (roll) => (roll.kind === 'save' && roll.ability === 'DEX' ? 'disadvantage' : null),
    onAttacks('disadvantage'),
  ),
};

// "If you're Incapacitated when you roll Initiative, you have Disadvantage on the roll."
const incapacitated2024: Rule = (roll) => (roll.kind === 'initiative' ? 'disadvantage' : null);
// Four other conditions say "You have the Incapacitated condition"
const alsoIncapacitated2024 = either(failsStrDexSaves, incapacitated2024);

const RULES: Record<Edition, Record<string, Rule>> = {
  '2014': {
    ...SHARED,
    // The table: level 1 disadvantage on ability checks; level 3 on attack rolls and saving throws
    exhaustion: (roll, level) => {
      if (roll.kind === 'save' || roll.kind === 'attack') return level >= 3 ? 'disadvantage' : null;
      return level >= 1 ? 'disadvantage' : null;
    },
  },
  '2024': {
    ...SHARED,
    incapacitated: incapacitated2024,
    paralyzed: alsoIncapacitated2024,
    petrified: alsoIncapacitated2024,
    stunned: alsoIncapacitated2024,
    unconscious: alsoIncapacitated2024,
    // "If you're Invisible when you roll Initiative, you have Advantage on the roll."
    invisible: either(
      (roll) => (roll.kind === 'initiative' ? 'advantage' : null),
      onAttacks('advantage'),
    ),
    // "Disadvantage on attack rolls against any target other than the grappler"
    grappled: onAttacks('disadvantage'),
  },
};

/** 2024 Exhaustion: "subtract twice your Exhaustion level" from every D20 Test. */
const EXHAUSTION_2024_PER_LEVEL = -2;

const KEY = /^dnd5e:srd-5\.([12]):condition:([a-z0-9-]+)$/;
const EDITION_OF: Record<string, Edition> = { '1': '2014', '2': '2024' };

// The free formula is never an attack: the attack row stays out of "affects some d20"
const ANY_D20: Exclude<ConditionRoll, { kind: 'free' }>[] = [
  { kind: 'check' },
  { kind: 'initiative' },
  ...['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((ability) => ({
    kind: 'save' as const,
    ability,
  })),
];

function warningFor(
  edition: Edition,
  id: string,
  level: number,
  roll: ConditionRoll,
): Omit<RollWarning, 'code' | 'condition'> | null {
  const exhaustion2024 = edition === '2024' && id === 'exhaustion';
  if (roll.kind === 'free') {
    const affects =
      exhaustion2024 || ANY_D20.some((any) => (RULES[edition][id]?.(any, level) ?? null) !== null);
    return affects ? { effect: 'may-affect' } : null;
  }
  if (exhaustion2024) return { effect: 'penalty', value: EXHAUSTION_2024_PER_LEVEL * level };
  const effect = RULES[edition][id]?.(roll, level) ?? null;
  return effect ? { effect } : null;
}

/**
 * The "not applied" warnings of a character's conditions for one roll: one per condition key
 * (several participants of one NPC sheet keep the highest level), in the order they come.
 */
export function conditionWarnings(
  conditions: readonly ParticipantCondition[],
  roll: ConditionRoll,
): RollWarning[] {
  const levels = new Map<string, number | null>();
  for (const { key, level } of conditions) {
    const known = levels.get(key);
    const current = level ?? null;
    if (!levels.has(key) || (current ?? 0) > (known ?? 0)) levels.set(key, current);
  }

  const warnings: RollWarning[] = [];
  for (const [key, level] of levels) {
    const match = KEY.exec(key);
    if (!match) continue;
    const found = warningFor(EDITION_OF[match[1]], match[2], level ?? 1, roll);
    if (found) {
      warnings.push({
        code: 'condition-not-applied',
        condition: key,
        ...(level !== null && { level }),
        ...found,
      });
    }
  }
  return warnings;
}
