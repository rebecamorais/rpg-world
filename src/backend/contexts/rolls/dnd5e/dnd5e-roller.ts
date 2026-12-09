import type { Character } from '@backend/contexts/characters/domain/entity/Character';
import { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';

import { type Formula, type Term, format, parse, principalDie } from '@shared/dice/parse';
import { type TagResolver, evaluate } from '@shared/dice/roll';
import { classDefaults, effectiveSavingThrows } from '@shared/systems/dnd5e/class-defaults';
import { type ClassContent, matchSubclass } from '@shared/systems/dnd5e/class-resources';
import { ATTRIBUTE_KEYS } from '@shared/systems/dnd5e/constants';
import { SKILLS_CATALOG, type SkillKey } from '@shared/systems/dnd5e/constants/skill';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import { type CheckRequest, checkBonus } from '@shared/systems/dnd5e/dice/check-rules';
import { displayTotal } from '@shared/systems/dnd5e/dice/display-total';
import { ROLL_TAGS, resolveTag } from '@shared/systems/dnd5e/dice/tags';
import type { AttributeKey } from '@shared/systems/dnd5e/types';

import { RollError, RollErrorCodes } from '../domain/RollError';
import type { RollWarning } from '../domain/roll-views';
import type { SystemRoll, SystemRollInput, SystemRoller } from '../domain/system-roller';
import { type ConditionRoll, conditionWarnings } from './condition-effects';

/** The official class content the rules read (the classes context's catalog is one). */
export interface ClassLookup {
  resources(edition: Edition, classId: string): ClassContent | null;
}

type SheetRoll =
  | { kind: 'save' | 'check'; ability: AttributeKey }
  | { kind: 'skill'; skill: SkillKey }
  | { kind: 'initiative' }
  | { kind: 'free'; text: string };

const ABILITY = /^(save|check):(STR|DEX|CON|INT|WIS|CHA)$/;
const SKILL = /^skill:([a-z]+(?:-[a-z]+)*)$/;
const FREE = 'free:';

const skillWhat = (skill: SkillKey) => `skill:${skill.toLowerCase().replaceAll('_', '-')}`;

/** The `what` of this step (plan, decision 12); actions come with #365. */
function readWhat(what: string): SheetRoll {
  if (what === 'initiative') return { kind: 'initiative' };
  if (what.startsWith(FREE)) return { kind: 'free', text: what.slice(FREE.length) };
  const ability = ABILITY.exec(what);
  if (ability) return { kind: ability[1] as 'save' | 'check', ability: ability[2] as AttributeKey };
  const skill = SKILL.exec(what);
  if (skill) {
    const key = skill[1].toUpperCase().replaceAll('-', '_');
    if (Object.hasOwn(SKILLS_CATALOG, key)) return { kind: 'skill', skill: key as SkillKey };
  }
  if (what.startsWith('action:')) throw new RollError(RollErrorCodes.UNSUPPORTED);
  throw new RollError(RollErrorCodes.UNKNOWN_ROLL);
}

/** A half proficiency rule's tag and label: `jack-of-all-trades` → `JACK_OF_ALL_TRADES`, `rolls.parts.jackOfAllTrades`. */
const ruleTag = (rule: string) => rule.toUpperCase().replaceAll('-', '_');
const ruleLabel = (rule: string) =>
  `rolls.parts.${rule.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())}`;

type CheckPart = ReturnType<typeof checkBonus>['parts'][number];

/** Each intrinsic part becomes a named tag of the formula, so the engine shows it in the sum. */
function partTag(part: CheckPart): { tag: string; label: string } {
  switch (part.source) {
    case 'ability':
      return { tag: part.ability, label: `attributes.${part.ability}` };
    case 'proficiency':
      return { tag: 'PROF', label: 'characterHeader.proficiencyBonus' };
    case 'expertise':
      return { tag: 'EXPERTISE', label: 'skills.expertise' };
    case 'half-proficiency':
      return { tag: ruleTag(part.rule), label: ruleLabel(part.rule) };
    case 'initiative':
      return { tag: 'INITIATIVE', label: 'rolls.parts.sheetInitiative' };
  }
}

/** What the rules read from a sheet: its edition, its class's features at its level, its abilities. */
function sheetContext(character: DnD5eCharacter, classes: ClassLookup) {
  const ruleEdition: Edition = character.edition ?? '2014';
  // The sheet keeps the class's id when picked from the list (as the update use case reads it)
  const content = classes.resources(ruleEdition, character.class.trim().toLowerCase());
  const subclass = content ? matchSubclass(content, character.subclass) : null;
  const features = content
    ? [...content.features, ...(subclass ? content.subclassFeatures : [])]
    : [];
  const attributes = Object.fromEntries(
    ATTRIBUTE_KEYS.map((key) => [key, character.attributes.get(key)]),
  ) as Record<AttributeKey, number>;
  const saves = effectiveSavingThrows(
    character.savingThrowProficiencies,
    classDefaults(character.edition, content, attributes),
  );
  return {
    rules: { edition: character.edition, level: character.level, features },
    attributes,
    saves,
  };
}

function checkRequest(
  roll: Exclude<SheetRoll, { kind: 'free' }>,
  character: DnD5eCharacter,
  context: ReturnType<typeof sheetContext>,
): CheckRequest {
  const { rules, attributes, saves } = context;
  switch (roll.kind) {
    case 'initiative':
      return { ...rules, kind: 'initiative', initiative: character.initiative };
    case 'save':
      return {
        ...rules,
        kind: 'save',
        ability: roll.ability,
        score: attributes[roll.ability],
        proficient: saves[roll.ability].proficient,
      };
    case 'check':
      return { ...rules, kind: 'ability', ability: roll.ability, score: attributes[roll.ability] };
    case 'skill': {
      const saved = character.skills[roll.skill];
      return {
        ...rules,
        kind: 'skill',
        skill: roll.skill,
        score: attributes[SKILLS_CATALOG[roll.skill].attribute],
        proficient: saved?.isProficient ?? false,
        expertise: saved?.expertise ?? false,
      };
    }
  }
}

const conditionRollOf = (roll: Exclude<SheetRoll, { kind: 'free' }>): ConditionRoll => {
  if (roll.kind === 'save') return { kind: 'save', ability: roll.ability };
  if (roll.kind === 'initiative') return { kind: 'initiative' };
  return { kind: 'check' };
};

/**
 * D&D 5e on the saved sheet (rolls design, sections 3, 4 and 8): a save, a skill, an ability
 * check or the initiative is `1d20` plus the intrinsic parts the rules of the sheet's edition give,
 * each a named tag; the free formula resolves the D&D tags on the sheet. Nothing is applied for the
 * conditions: they come back as warnings.
 */
export class Dnd5eRoller implements SystemRoller {
  constructor(private readonly classes: ClassLookup) {}

  roll({ character, what, mode, conditions, random }: SystemRollInput): SystemRoll {
    const sheet = asDnd5e(character);
    const roll = readWhat(what);
    const context = sheetContext(sheet, this.classes);

    if (roll.kind === 'free') {
      const formula = parse(roll.text, { tags: ROLL_TAGS });
      const result = evaluate(formula, {
        type: 'free',
        mode,
        resolve: resolveTag({ level: sheet.level, attributes: context.attributes }),
        random,
      });
      const hasD20 = principalDie(formula) !== null;
      return {
        what: `${FREE}${format(formula)}`,
        result,
        displayTotal: displayTotal('free', result.total),
        warnings: hasD20 ? conditionWarnings(conditions, { kind: 'free' }) : [],
      };
    }

    const bonus = checkBonus(checkRequest(roll, sheet, context));
    const named = bonus.parts.map((part) => ({ ...partTag(part), value: part.value }));
    const formula: Formula = {
      terms: [
        { kind: 'dice', sign: 1, count: 1, faces: 20 },
        ...named.map(({ tag }): Term => ({ kind: 'tag', sign: 1, tag })),
      ],
    };
    const byTag = new Map(named.map((part) => [part.tag, part]));
    const resolve: TagResolver = (tag) => {
      const part = byTag.get(tag);
      if (!part) throw new Error(`no part ${tag}`);
      return { value: part.value, label: part.label };
    };
    const type = roll.kind === 'save' ? 'save' : 'check';
    const result = evaluate(formula, {
      type,
      mode,
      resolve,
      random,
      ...(bonus.minPrincipal && { minPrincipal: bonus.minPrincipal }),
    });
    const warnings: RollWarning[] = [
      ...bonus.warnings,
      ...conditionWarnings(conditions, conditionRollOf(roll)),
    ];
    return {
      what: roll.kind === 'skill' ? skillWhat(roll.skill) : what,
      result,
      displayTotal: displayTotal(type, result.total),
      warnings,
    };
  }
}

function asDnd5e(character: Character): DnD5eCharacter {
  if (!(character instanceof DnD5eCharacter)) {
    throw new Error(`not a D&D 5e sheet: ${character.system}`);
  }
  return character;
}
