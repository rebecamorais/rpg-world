import { DiceError } from '@shared/dice/errors';
import { type Formula, type Term, format, parse, principalDie } from '@shared/dice/parse';
import type { RandomSource } from '@shared/dice/random';
import {
  type MinPrincipal,
  type RollMode,
  type RollType,
  type TagResolver,
  evaluate,
} from '@shared/dice/roll';

import type { SavedAction } from '../actions/saved-actions';
import { type ClassChoiceSelections } from '../class-choices';
import { classDefaults, effectiveSavingThrows } from '../class-defaults';
import { type ClassLevel, type SheetClass, classesOf, isMulticlass } from '../class-levels';
import type { ClassId } from '../class-match';
import { type ClassContent, type ResourceState, matchSubclass } from '../class-resources';
import { ATTRIBUTE_KEYS } from '../constants';
import { SKILLS_CATALOG, type SkillKey } from '../constants/skill';
import type { Edition } from '../content/editions';
import { type MagicSystem, magicSystemOf } from '../magic-system';
import { proficiencySources } from '../multiclass-proficiencies';
import { pactContentOf } from '../pact-slots';
import type { SavedProficiencies } from '../proficiencies';
import type { AttributeKey, CharacterSkill } from '../types';
import { type ActionSources, prepareActionRoll } from './action-roll';
import { type CheckRequest, checkBonus } from './check-rules';
import { SheetRollError } from './sheet-roll-error';
import { type SpellSource, prepareSpellRoll } from './spell-roll';
import { ROLL_TAGS, resolveTag } from './tags';

/*
 * How a D&D 5e sheet turns a `what` into a formula (rolls design, sections 3, 4 and 7): the one
 * place that reads the roll, builds `1d20 + <named parts>`, the Reliable Talent floor and the free
 * formula. The server calls it with the saved sheet, the Battle tab with the sheet on screen (to
 * show the numbers and to roll locally): the same sheet gives the same sum on both.
 */

/** The official class content the rules read (the classes catalog is one). */
export interface ClassLookup {
  resources(edition: Edition, classId: string): ClassContent | null;
}

/** What rolling reads from a sheet, from the server's entity or the screen's copy alike. */
export interface RollSheet {
  /** Absent on sheets that never chose one: the rules follow 2014. */
  edition?: Edition;
  level: number;
  /** The SRD class the class field names (`matchClassId`), or null. */
  classId: ClassId | null;
  /** More than one class: named in the text ("Mago/Clérigo") or with their levels apart. */
  multiclass?: boolean;
  /** Each class at its own level, when the sheet keeps them apart; `classId` is the first. */
  classes?: SheetClass[];
  subclass?: string;
  race?: string;
  attributes: Record<AttributeKey, number>;
  savingThrowProficiencies: Partial<Record<AttributeKey, boolean>>;
  skills: Partial<Record<SkillKey, Pick<CharacterSkill, 'isProficient' | 'expertise'>>>;
  initiative: number;
  proficiencies?: SavedProficiencies;
  classChoices?: ClassChoiceSelections;
  actions: SavedAction[];
  hiddenActions: string[];
  /** Saved on the sheet; without it the class's (`classDefaults`). */
  spellcastingAbility?: AttributeKey;
  /** Saved fixed values: they win over the computed ones (FICHA-11). */
  spellAttackBonus?: number;
  spellSaveDc?: number;
  /**
   * The spell levels the sheet has slots of: its saved maxima above 0, sorted. Empty when it keeps
   * none (it may keep its slots elsewhere); see `castLevelsOf` in `spell-roll.ts`.
   */
  spellSlotLevels: number[];
  /** The sheet casts with spell points: no slot level limits it, not even the ones it kept saved. */
  castsWithPoints?: true;
  /** The saved class resource states: where the separate Pact Magic slots are kept. */
  resources?: Record<string, ResourceState>;
}

/** The fields of a sheet `rollSheetOf` reads: the entity and the client's copy both have them. */
export interface RollSheetSource {
  edition?: Edition;
  level: number;
  class: string;
  subclass?: string;
  classLevels?: ClassLevel[];
  race?: string;
  attributes: Record<AttributeKey, number>;
  savingThrowProficiencies: Partial<Record<AttributeKey, boolean>>;
  skills: Partial<Record<SkillKey, Pick<CharacterSkill, 'isProficient' | 'expertise'>>>;
  initiative: number;
  proficiencies?: SavedProficiencies;
  classChoices?: ClassChoiceSelections;
  actions?: SavedAction[];
  hiddenActions?: string[];
  spellcastingAbility?: AttributeKey;
  spellAttackBonus?: number;
  spellSaveDc?: number;
  /** The saved slots per spell level; only the maxima are read. */
  spellSlots?: Record<string, { max?: number } | undefined>;
  /** Switching to points keeps the old slots saved, so they can't be read on their own. */
  spellcastingSystem?: MagicSystem;
  spellPoints?: { max: number; current: number };
  resources?: Record<string, ResourceState>;
}

/** The roll sheet of a sheet's fields, with the class resolved once, by the system's matcher. */
export function rollSheetOf(source: RollSheetSource): RollSheet {
  const classes = classesOf(source);
  const [{ classId, subclass }] = classes;
  return {
    ...(source.edition && { edition: source.edition }),
    level: source.level,
    classId,
    ...(isMulticlass(source) && { multiclass: true }),
    ...(classes.length > 1 && { classes }),
    ...(subclass && { subclass }),
    ...(source.race && { race: source.race }),
    // A sheet's DTO only has the scores someone set; the entity reads a missing one as 10
    attributes: Object.fromEntries(
      ATTRIBUTE_KEYS.map((key) => [key, source.attributes?.[key] ?? 10]),
    ) as Record<AttributeKey, number>,
    savingThrowProficiencies: { ...source.savingThrowProficiencies },
    skills: { ...source.skills },
    initiative: source.initiative,
    ...(source.proficiencies && { proficiencies: source.proficiencies }),
    ...(source.classChoices && { classChoices: source.classChoices }),
    actions: source.actions ?? [],
    hiddenActions: source.hiddenActions ?? [],
    ...(source.spellcastingAbility && { spellcastingAbility: source.spellcastingAbility }),
    ...(typeof source.spellAttackBonus === 'number' && {
      spellAttackBonus: source.spellAttackBonus,
    }),
    ...(typeof source.spellSaveDc === 'number' && { spellSaveDc: source.spellSaveDc }),
    spellSlotLevels: Object.entries(source.spellSlots ?? {})
      .flatMap(([level, slot]) => ((slot?.max ?? 0) > 0 ? [Number(level)] : []))
      .sort((a, b) => a - b),
    ...(magicSystemOf(source) === 'points' && { castsWithPoints: true as const }),
    ...(source.resources && { resources: source.resources }),
  };
}

export { SheetRollError } from './sheet-roll-error';

/** What the roll is about, for the conditions that may affect it. */
export type RollSubject =
  | { kind: 'save' | 'check'; ability: AttributeKey }
  | { kind: 'skill'; skill: SkillKey }
  | { kind: 'initiative' }
  | { kind: 'free'; hasD20: boolean }
  | { kind: 'attack' | 'damage' };

/** A rule the sheet gives but the app does not apply, by code (no text). */
export interface RuleWarning {
  code: string;
  [detail: string]: unknown;
}

/** A `what` ready for the dice engine: everything but the dice. */
export interface PreparedRoll {
  /** The `what` as the route answers it (`skill:stealth`, `free:1d20 + DEX`). */
  what: string;
  type: RollType;
  subject: RollSubject;
  formula: Formula;
  resolve: TagResolver;
  minPrincipal?: MinPrincipal;
  /** The lowest natural d20 that is a critical hit, when not 20 (weapon actions only). */
  critThreshold?: number;
  /** The same, for the sum: from which face and by which rule (`improved-critical`). */
  critRange?: { from: number; rule: string };
  /** Damage that can't be a critical: healing, and a spell's that makes no attack. */
  noCritical?: true;
  warnings: RuleWarning[];
  /** An action's written name and item, for the party's event; the server builds it. */
  action?: { label?: string; itemRef?: string };
}

const ABILITY = /^(save|check):(STR|DEX|CON|INT|WIS|CHA)$/;
const SKILL = /^skill:([a-z]+(?:-[a-z]+)*)$/;
const FREE = 'free:';

const skillWhat = (skill: SkillKey) => `skill:${skill.toLowerCase().replaceAll('_', '-')}`;

type SheetCheck = Exclude<RollSubject, { kind: 'free' | 'attack' | 'damage' }>;

function readCheck(what: string): SheetCheck | null {
  if (what === 'initiative') return { kind: 'initiative' };
  const ability = ABILITY.exec(what);
  if (ability) return { kind: ability[1] as 'save' | 'check', ability: ability[2] as AttributeKey };
  const skill = SKILL.exec(what);
  if (skill) {
    const key = skill[1].toUpperCase().replaceAll('-', '_');
    if (Object.hasOwn(SKILLS_CATALOG, key)) return { kind: 'skill', skill: key as SkillKey };
  }
  return null;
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

/**
 * What the rules read from a sheet: its edition, its classes' features and its saves. With the
 * levels apart, a feature counts by the level of the class that gives it, and only the proficiency
 * bonus follows the total. `content`, the defaults and the saves are the initial class's;
 * `pactContent` is the Pact Magic class's, whichever it is.
 */
export function sheetRules(sheet: RollSheet, classes: ClassLookup) {
  const ruleEdition: Edition = sheet.edition ?? '2014';
  const own: SheetClass[] = sheet.classes ?? [
    { classId: sheet.classId, level: sheet.level, subclass: sheet.subclass },
  ];
  const [main, ...others] = own.map(({ classId, level, subclass }) => {
    const content = classId ? classes.resources(ruleEdition, classId) : null;
    const subclassId = content ? matchSubclass(content, subclass) : null;
    const features = content
      ? [...content.features, ...(subclassId ? content.subclassFeatures : [])]
      : [];
    return { content, subclassId, level, features: features.filter((f) => f.level <= level) };
  });
  const { content } = main;
  const features = [main, ...others].flatMap((entry) => entry.features);
  const attributes = Object.fromEntries(
    ATTRIBUTE_KEYS.map((key) => [key, sheet.attributes[key]]),
  ) as Record<AttributeKey, number>;
  const sources = proficiencySources(sheet.edition, [main, ...others], attributes);
  const defaults = classDefaults(sheet.edition, content, attributes);
  const saves = effectiveSavingThrows(sheet.savingThrowProficiencies, defaults);
  return {
    rules: { edition: sheet.edition, level: sheet.level, features },
    content,
    pactContent: pactContentOf([main, ...others].map((entry) => entry.content)),
    /** What each class gives, the initial one first. */
    classes: sources,
    defaults,
    attributes,
    saves,
  };
}

export type SheetRules = ReturnType<typeof sheetRules>;

function checkRequest(roll: SheetCheck, sheet: RollSheet, context: SheetRules): CheckRequest {
  const { rules, attributes, saves } = context;
  switch (roll.kind) {
    case 'initiative':
      return { ...rules, kind: 'initiative', initiative: sheet.initiative };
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
      const saved = sheet.skills[roll.skill];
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

function prepareCheck(check: SheetCheck, what: string, sheet: RollSheet, context: SheetRules) {
  const bonus = checkBonus(checkRequest(check, sheet, context));
  const named = bonus.parts.map((part) => ({ ...partTag(part), value: part.value, part }));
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
  const prepared: PreparedRoll = {
    what: check.kind === 'skill' ? skillWhat(check.skill) : what,
    type: check.kind === 'save' ? 'save' : 'check',
    subject: check,
    formula,
    resolve,
    ...(bonus.minPrincipal && { minPrincipal: bonus.minPrincipal }),
    warnings: bonus.warnings,
  };
  return { prepared, parts: bonus.parts };
}

/**
 * Reads a `what` on a sheet and builds what the dice engine rolls: a save, a skill, an ability
 * check or the initiative is `1d20` plus the intrinsic parts of the sheet's edition, each a named
 * tag; the free formula resolves the D&D tags on the sheet. Throws a `SheetRollError` for a `what`
 * it does not know and a `DiceError` for a formula the engine refuses.
 */
export function sheetRoll(
  sheet: RollSheet,
  what: string,
  {
    classes,
    stacks = [],
    items = () => null,
    spells = () => null,
  }: { classes: ClassLookup; spells?: SpellSource } & Partial<ActionSources>,
): PreparedRoll {
  const context = sheetRules(sheet, classes);
  if (what.startsWith(FREE)) {
    const formula = parse(what.slice(FREE.length), { tags: ROLL_TAGS });
    return {
      what: `${FREE}${format(formula)}`,
      type: 'free',
      subject: { kind: 'free', hasD20: principalDie(formula) !== null },
      formula,
      resolve: resolveTag({ level: sheet.level, attributes: context.attributes }),
      warnings: [],
    };
  }
  const check = readCheck(what);
  if (check) return prepareCheck(check, what, sheet, context).prepared;
  if (what.startsWith('action:')) return prepareActionRoll(sheet, what, context, { stacks, items });
  if (what.startsWith('spell:')) return prepareSpellRoll(sheet, what, context, spells);
  throw new SheetRollError('unknown-roll');
}

/**
 * Rolls a prepared roll with the dice engine: the server and a local roll alike. A critical asked
 * for damage that can't be one is refused, as the engine refuses a mode its type doesn't take.
 */
export function evaluatePrepared(prepared: PreparedRoll, mode: RollMode, random?: RandomSource) {
  if (mode === 'critical' && prepared.noCritical) throw new DiceError('mode-not-allowed');
  return evaluate(prepared.formula, {
    type: prepared.type,
    mode,
    resolve: prepared.resolve,
    ...(random && { random }),
    ...(prepared.minPrincipal && { minPrincipal: prepared.minPrincipal }),
    ...(prepared.critThreshold && { critThreshold: prepared.critThreshold }),
  });
}

/** What a check adds to the d20, as the Battle shows it before rolling. */
export interface CheckDisplay {
  total: number;
  /** The half proficiency part, when there is one: shown as `(+2) 0`, with the rule as the hint. */
  half?: { value: number; base: number; rule: string };
}

/**
 * The total of a save, a skill, an ability check or the initiative without the d20: the same parts
 * `sheetRoll` gives the engine, so the number on screen is the one the route adds.
 */
export function checkDisplay(
  sheet: RollSheet,
  what: string,
  { classes }: { classes: ClassLookup },
): CheckDisplay {
  const check = readCheck(what);
  if (!check) throw new SheetRollError('unknown-roll');
  const { parts } = prepareCheck(check, what, sheet, sheetRules(sheet, classes));
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const half = parts.find((part) => part.source === 'half-proficiency');
  return half && half.source === 'half-proficiency'
    ? { total, half: { value: half.value, base: total - half.value, rule: half.rule } }
    : { total };
}
