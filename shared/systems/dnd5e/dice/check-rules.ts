import type { MinPrincipal } from '@shared/dice/roll';

import { getHalfProficiencyBonus, getModifier, getProficiencyBonus } from '../calculations';
import { type HalfProficiency, halfProficiencyAt } from '../class-progression';
import { SKILLS_CATALOG, type SkillKey } from '../constants/skill';
import type { ClassFeature } from '../content/class.schema';
import type { Edition } from '../content/editions';
import type { AttributeKey } from '../types';

/*
 * What a check adds from the sheet and the rules of its edition (rolls design, sections 3 and 4):
 * the intrinsic parts, each with a name, the d20 minimum of Reliable Talent and the warnings for
 * what the rules give but the app does not apply. Codes only, no text: #364 builds the sum.
 */

interface RuleContext {
  /** Absent on sheets that never chose one: 2014 (`editionSource`). */
  edition?: Edition;
  /**
   * The character's level, which the sheet keeps as its one class's level. Feature levels are
   * compared with it, so a future multiclass sheet must pass each class's features already
   * filtered by that class's level (and the total level only for the proficiency bonus).
   */
  level: number;
  /** The class and subclass features of the sheet's class. */
  features: readonly Pick<ClassFeature, 'id' | 'level'>[];
  /** One switch per half proficiency rule, by its id; a rule without a key is on. */
  halfProficiency?: Partial<Record<string, boolean>>;
}

export type CheckRequest = RuleContext &
  (
    | {
        kind: 'skill';
        skill: SkillKey;
        /** When the check uses another ability than the skill's (Strength (Intimidation)). */
        ability?: AttributeKey;
        score: number;
        proficient: boolean;
        expertise?: boolean;
      }
    | {
        kind: 'tool';
        ability: AttributeKey;
        score: number;
        proficient: boolean;
        expertise?: boolean;
      }
    | { kind: 'ability'; ability: AttributeKey; score: number }
    | { kind: 'save'; ability: AttributeKey; score: number; proficient: boolean }
    /** Initiative is the one saved on the sheet, with nothing added again (design, R3). */
    | { kind: 'initiative'; initiative: number }
  );

type CheckPart =
  | { source: 'ability'; ability: AttributeKey; value: number }
  | { source: 'proficiency' | 'expertise'; value: number }
  | { source: 'half-proficiency'; rule: string; value: number }
  | { source: 'initiative'; value: number };

type CheckWarningCode =
  /** Champion 2024: advantage on initiative and Strength (Athletics), not applied. */
  | 'remarkable-athlete-advantage'
  /** A 2014 half proficiency that would count on initiative, not added (design, R3). */
  | 'jack-of-all-trades-initiative'
  | 'remarkable-athlete-initiative';

interface CheckBonus {
  parts: CheckPart[];
  total: number;
  /** The d20 floor for the engine, when Reliable Talent applies. */
  minPrincipal?: MinPrincipal;
  warnings: { code: CheckWarningCode }[];
}

const RELIABLE_TALENT = 'reliable-talent';
const CHAMPION = 'champion';

const hasFeature = (context: RuleContext, id: string) =>
  context.features.some((feature) => feature.id === id && feature.level <= context.level);

/**
 * Whether a half proficiency rule reaches this kind of check made without proficiency. A save is
 * never asked: it is not an ability check.
 */
const reaches = (rule: HalfProficiency, kind: CheckRequest['kind']) =>
  rule.appliesTo === 'any-check' || kind === 'skill';

/**
 * The half proficiency that counts on a check without proficiency: the largest of the rules that
 * reach it and are switched on. Never on a save, never on a check that adds proficiency.
 */
function bestHalfProficiency(
  context: RuleContext,
  edition: Edition,
  kind: CheckRequest['kind'],
  ability: AttributeKey,
): { rule: string; value: number } | null {
  let best: { rule: string; value: number } | null = null;
  for (const rule of halfProficiencyAt(context.features, context.level, edition)) {
    if (context.halfProficiency?.[rule.id] === false || !reaches(rule, kind)) continue;
    const value = getHalfProficiencyBonus(rule, context.level, ability, false);
    if (value > 0 && (best === null || value > best.value)) best = { rule: rule.id, value };
  }
  return best;
}

/** The parts, the d20 minimum and the warnings of a check, by the rules of its edition. */
export function checkBonus(request: CheckRequest): CheckBonus {
  const edition = request.edition ?? '2014';
  const warnings: { code: CheckWarningCode }[] = [];
  const champion2024 = edition === '2024' && hasFeature(request, CHAMPION);

  if (request.kind === 'initiative') {
    // Only the 2014 rules reach initiative (`any-check`); 2024's Jack is `skill-check`
    const half = bestHalfProficiency(request, edition, 'initiative', 'DEX');
    if (half) warnings.push({ code: `${half.rule}-initiative` as CheckWarningCode });
    if (champion2024) warnings.push({ code: 'remarkable-athlete-advantage' });
    return {
      parts: [{ source: 'initiative', value: request.initiative }],
      total: request.initiative,
      warnings,
    };
  }

  const ability =
    request.kind === 'skill'
      ? (request.ability ?? SKILLS_CATALOG[request.skill].attribute)
      : request.ability;
  const parts: CheckPart[] = [{ source: 'ability', ability, value: getModifier(request.score) }];
  const proficiency = getProficiencyBonus(request.level);
  let minPrincipal: MinPrincipal | undefined;

  if (request.kind === 'save') {
    if (request.proficient) parts.push({ source: 'proficiency', value: proficiency });
  } else if (request.kind !== 'ability' && request.proficient) {
    parts.push(
      request.expertise
        ? { source: 'expertise', value: proficiency * 2 }
        : { source: 'proficiency', value: proficiency },
    );
    // Both editions: a check that uses a skill or tool proficiency (2014 lvl 11, 2024 lvl 7)
    if (hasFeature(request, RELIABLE_TALENT)) minPrincipal = { value: 10, reason: RELIABLE_TALENT };
  } else {
    const half = bestHalfProficiency(request, edition, request.kind, ability);
    if (half) parts.push({ source: 'half-proficiency', ...half });
  }

  if (
    champion2024 &&
    request.kind === 'skill' &&
    request.skill === 'ATHLETICS' &&
    ability === 'STR'
  ) {
    warnings.push({ code: 'remarkable-athlete-advantage' });
  }
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  return minPrincipal ? { parts, total, minPrincipal, warnings } : { parts, total, warnings };
}
