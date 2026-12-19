import { parse } from '@shared/dice/parse';

import { parseGeneratedActionId } from '../actions/action-ids';
import { type CarriedStack, type SheetAction, actionsOnSheet } from '../actions/action-lifecycle';
import { resolveAttackFormula } from '../actions/effective-attack';
import type { WeaponItem } from '../actions/generated-actions';
import { RANGED_WITHOUT_AMMUNITION, WEAPONS } from '../actions/weapon-bases';
import { normalizeName } from '../class-match';
import { effectiveProficiencies } from '../proficiencies';
import { critThreshold } from './attack-rules';
import type { PreparedRoll, RollSheet, RuleWarning, SheetRules } from './sheet-roll';
import { SheetRollError, type SheetRollErrorCode } from './sheet-roll-error';
import { ROLL_TAGS, resolveTag } from './tags';

/*
 * The attack and damage of the Battle's actions (rolls design, section 6, "Ao rolar, o servidor
 * resolve de novo"): the list is built again from the sheet, its carried stacks and the content,
 * with the same `actionsOnSheet` the Backpack and the Battle read. Only an action in that list
 * rolls.
 */

/** What the actions read besides the sheet: its own containers' stacks and the item catalog. */
export interface ActionSources {
  stacks: readonly CarriedStack[];
  items: (ref: string) => WeaponItem | null;
}

const ACTION = /^action:(.+):(attack|damage:(\d+))$/;

/** The sheet's active weapon proficiencies, by id, as the Proficiencies card shows them. */
function weaponProficienciesOf(sheet: RollSheet, context: SheetRules): string[] {
  const shown = effectiveProficiencies(sheet.proficiencies, {
    defaults: context.defaults,
    content: context.content,
    level: sheet.level,
    subclassId: context.subclassId,
    classChoices: sheet.classChoices,
  });
  return shown.weapons.flatMap((p) => (p.active && p.id ? [p.id] : []));
}

/** The actions the Battle shows for this sheet. */
export function battleActions(
  sheet: RollSheet,
  context: SheetRules,
  { stacks, items }: ActionSources,
): SheetAction[] {
  return actionsOnSheet({
    stacks,
    catalog: items,
    saved: sheet.actions,
    hidden: sheet.hiddenActions,
    attributes: context.attributes,
    weaponProficiencies: weaponProficienciesOf(sheet, context),
    martialArts: sheet.classId === 'monk' ? (sheet.edition ?? '2014') : null,
  }).battle;
}

/**
 * Why an action isn't in the Battle. A carried stack is looked at before the catalog: a homebrew
 * weapon is only read while it is equipped, so without its stack an unequipped one looked unknown.
 */
function whyNotInBattle(
  id: string,
  sheet: RollSheet,
  { stacks, items }: ActionSources,
): SheetRollErrorCode {
  if (sheet.actions.some((action) => action.id === id)) return 'item-not-equipped';
  const generated = parseGeneratedActionId(id);
  if (!generated) return 'unknown-roll';
  const carried = stacks.filter((stack) => stack.ref === generated.itemRef);
  const equipped = carried.some((stack) => stack.equipped);
  const item = items(generated.itemRef);
  if (item) return equipped && item.homebrew?.invalid ? 'item-data-invalid' : 'item-not-equipped';
  return carried.length > 0 && !equipped ? 'item-not-equipped' : 'unknown-roll';
}

// The SRD 5.1 Small races; the sheet keeps the race as free text, in en or pt
const SMALL_RACES = new Set(['gnome', 'gnomo', 'gnoma', 'halfling']);
const isSmall = (race: string | undefined) =>
  !!race &&
  normalizeName(race)
    .split(' ')
    .some((word) => SMALL_RACES.has(word));

/** Melee or ranged, for the Heavy property: a generated action says it, a saved one by its item. */
function rangeOf(action: SheetAction, item: WeaponItem): 'melee' | 'ranged' {
  if (action.kind === 'generated') return action.form === 'ranged' ? 'ranged' : 'melee';
  const base = WEAPONS[item.id]?.base ?? item.id;
  return item.properties.includes('A') || RANGED_WITHOUT_AMMUNITION.includes(base)
    ? 'ranged'
    : 'melee';
}

/**
 * Heavy, when it affects this attack (rolls design, section 6): 2014, "Small creatures have
 * disadvantage on attack rolls with heavy weapons"; 2024, disadvantage with a Melee Heavy weapon
 * when Strength is below 13 and with a Ranged one when Dexterity is below 13.
 */
function heavyApplies(
  sheet: RollSheet,
  context: SheetRules,
  action: SheetAction,
  item: WeaponItem,
) {
  if (!item.properties.includes('H')) return false;
  if ((sheet.edition ?? '2014') === '2014') return isSmall(sheet.race);
  const score =
    rangeOf(action, item) === 'ranged' ? context.attributes.DEX : context.attributes.STR;
  return score < 13;
}

const CRIT_RULE: Record<number, string> = { 19: 'improved-critical', 18: 'superior-critical' };

function itemOf(action: SheetAction, items: ActionSources['items']): WeaponItem | null {
  return action.itemRef ? items(action.itemRef) : null;
}

/** A generated action's weapon bonus that stays out until someone is attuned to the weapon. */
const bonusWarnings = (action: SheetAction): RuleWarning[] =>
  action.kind === 'generated' && action.attunementBonus
    ? [{ code: 'weapon-bonus-not-applied', bonus: action.attunementBonus }]
    : [];

/** What the public event may say about a saved action: its written name and its item. */
const actionLabel = (action: SheetAction): PreparedRoll['action'] =>
  action.kind === 'saved'
    ? { label: action.name, ...(action.itemRef && { itemRef: action.itemRef }) }
    : {};

/**
 * What an attack adds to its dice ("+6"), as the Battle shows it before rolling: the fixed parts of
 * the same formula `prepareActionRoll` gives the engine. Null when the action has no attack.
 */
export function attackBonus(
  sheet: RollSheet,
  action: SheetAction,
  context: SheetRules,
  sources: ActionSources,
): number | null {
  if (!action.attack) return null;
  return fixedPart(prepareActionRoll(sheet, `action:${action.id}:attack`, context, sources));
}

/** What a roll adds to its dice: the tags and plain numbers of its formula. */
function fixedPart({ formula, resolve }: PreparedRoll): number {
  return formula.terms.reduce((sum, term) => {
    if (term.kind === 'dice') return sum;
    return sum + term.sign * (term.kind === 'tag' ? resolve(term.tag).value : term.value);
  }, 0);
}

/**
 * A damage line as the Battle shows it before rolling ("1d4+2"): its dice, doubled in a critical,
 * and the sheet's numbers added up, from the same formula the engine rolls.
 */
export function damageText(
  sheet: RollSheet,
  what: string,
  context: SheetRules,
  sources: ActionSources,
  { critical = false } = {},
): string {
  return rollText(prepareActionRoll(sheet, what, context, sources), { critical });
}

/** A prepared roll as the Battle shows it before rolling: "2d6+3", the dice doubled in a critical. */
export function rollText(prepared: PreparedRoll, { critical = false } = {}): string {
  const dice = prepared.formula.terms
    .flatMap((term) =>
      term.kind === 'dice'
        ? [`${term.sign < 0 ? '−' : '+'}${term.count * (critical ? 2 : 1)}d${term.faces}`]
        : [],
    )
    .join('')
    .replace(/^\+/, '');
  const fixed = fixedPart(prepared);
  if (!dice) return String(fixed).replace('-', '−');
  return fixed === 0 ? dice : `${dice}${fixed > 0 ? '+' : '−'}${Math.abs(fixed)}`;
}

/** Reads `action:<id>:attack` or `action:<id>:damage:<line>` and builds what the engine rolls. */
export function prepareActionRoll(
  sheet: RollSheet,
  what: string,
  context: SheetRules,
  sources: ActionSources,
): PreparedRoll {
  const match = ACTION.exec(what);
  if (!match) throw new SheetRollError('unknown-roll');
  const [, id, rolled, line] = match;
  const action = battleActions(sheet, context, sources).find((a) => a.id === id);
  if (!action) throw new SheetRollError(whyNotInBattle(id, sheet, sources));
  const resolve = resolveTag({ level: sheet.level, attributes: context.attributes });
  const item = itemOf(action, sources.items);

  if (rolled === 'attack') {
    const text = resolveAttackFormula(action, context.attributes);
    if (text === null) throw new SheetRollError('unknown-roll');
    const warnings: RuleWarning[] = bonusWarnings(action);
    if (action.kind === 'generated' && !action.proficient) {
      warnings.push({ code: 'weapon-not-proficient' });
    }
    if (item && heavyApplies(sheet, context, action, item)) {
      warnings.push({ code: 'weapon-property-not-applied', property: 'H' });
    }
    // Weapon actions and Unarmed Strike take the class's critical range (section 4, F18)
    const threshold = critThreshold({ level: sheet.level, features: context.rules.features });
    const weaponLinked =
      action.kind === 'generated' ||
      (item !== null && item.damage !== null) ||
      (action.kind === 'saved' && action.unarmed === true);
    const crit =
      threshold < 20 && weaponLinked
        ? { critThreshold: threshold, critRange: { from: threshold, rule: CRIT_RULE[threshold] } }
        : {};
    if (threshold < 20 && !weaponLinked) {
      warnings.push({ code: 'crit-range-not-applied', from: threshold });
    }
    return {
      what,
      type: 'attack',
      subject: { kind: 'attack' },
      formula: parse(text, { tags: ROLL_TAGS }),
      resolve,
      ...crit,
      warnings,
      action: actionLabel(action),
    };
  }

  const damage = action.damage?.[Number(line)];
  if (!damage) throw new SheetRollError('unknown-roll');
  return {
    what,
    type: 'damage',
    subject: { kind: 'damage' },
    formula: parse(damage.formula, { tags: ROLL_TAGS }),
    resolve,
    warnings: bonusWarnings(action),
    action: actionLabel(action),
  };
}
