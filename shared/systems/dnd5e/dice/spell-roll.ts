import { DiceError } from '@shared/dice/errors';
import { type Formula, type Term, checkDiceLimits, parse } from '@shared/dice/parse';
import type { TagResolver } from '@shared/dice/roll';

import { getModifier, getProficiencyBonus } from '../calculations';
import { castsAtLevel, pactMagic } from '../class-progression';
import type { SpellMechanics } from '../content/spell-mechanics.schema';
import { pactClassLevel, separatePactLevel } from '../pact-slots';
import { followsClassDefaults } from '../sheet-values';
import type { AttributeKey } from '../types';
import type { PreparedRoll, RollSheet, RuleWarning, SheetRules } from './sheet-roll';
import { SheetRollError } from './sheet-roll-error';
import { resolveSpellMechanics } from './spell-mechanics';

/*
 * Spells in the Battle (#400): the spell attack and the save DC of the sheet, and the damage and
 * healing of a spell whose `mechanics` (R401) says them, at the slot level the person picks or, for
 * a cantrip, at the character's level. Nothing here reads the spell's text: a spell without the
 * block rolls only the spell attack, as before. Rolling never spends a slot (R400).
 */

/** A spell of the sheet, as the roll reads it: read from the sheet's own list, never the client's. */
export interface RollSpell {
  /** Its content key: `dnd5e:srd-5.1:spell:fire-bolt`, `dnd5e:homebrew:spell:<uuid>`. */
  key: string;
  name: string;
  level: number;
  prepared: boolean;
  /** A homebrew spell whose saved data no longer passes the schema: nothing rolls from it. */
  invalid?: boolean;
  /**
   * What the spell does in numbers, as the API serves it: only a block that checks, from a valid
   * entry. Never a damaged homebrew entry's `salvagedMechanics`. Without it, only the attack rolls.
   */
  mechanics?: SpellMechanics;
}

export type SpellSource = (key: string) => RollSpell | null;

/** One part of the spell attack or the DC: the ability, the proficiency, or the sheet's number. */
interface SpellcastingPart {
  tag: string;
  label: string;
  value: number;
}

/** The spell attack or the save DC: the number in force, and the one the rules give. */
interface SpellcastingNumber {
  total: number;
  /** The person saved this number on the sheet: it wins over the automatic one. */
  fixed: boolean;
  /** What the sheet goes back to without the saved number; null with no ability to compute it. */
  automatic: number | null;
}

/** What the sheet casts with: its ability, and the attack bonus and DC it gives. */
export interface Spellcasting {
  /** Null when the sheet only has a number saved by hand. */
  ability: AttributeKey | null;
  /** The ability came from the class (none saved on the sheet). */
  abilityFromClass: boolean;
  /** Null when there is neither an ability nor a saved number; the DC too. */
  attack: (SpellcastingNumber & { parts: SpellcastingPart[] }) | null;
  dc: SpellcastingNumber | null;
  /**
   * The class prepares its spells from a list (every class in 2024; cleric, druid, paladin and
   * wizard in 2014). False for 2014's bard, ranger, sorcerer and warlock, who cast any spell they
   * know, when the class isn't known, and on a multiclass sheet (preparing is per class, and the
   * sheet doesn't say which class each spell is from): then nothing is said about preparing.
   */
  prepares: boolean;
}

/** The saved number, else the automatic one, else nothing. */
function numberOf(saved: number | undefined, automatic: number | null): SpellcastingNumber | null {
  if (saved !== undefined) return { total: saved, fixed: true, automatic };
  return automatic === null ? null : { total: automatic, fixed: false, automatic };
}

/**
 * The sheet's spellcasting (FICHA-11): the ability saved on the sheet or, without one, the class's
 * (2014 and 2024 alike) from the level it casts at; attack = modifier + proficiency, DC = 8 +
 * modifier + proficiency. A number the person saved for the attack or the DC wins, each on its own.
 * Null when the sheet has neither an ability to cast with (no class that casts yet, or a class
 * field naming several classes, and none saved) nor a saved number: the app then rolls nothing
 * rather than a number without basis.
 */
export function spellcastingOf(sheet: RollSheet, context: SheetRules): Spellcasting | null {
  const { spellAttackBonus, spellSaveDc } = sheet;
  const manual = spellAttackBonus !== undefined || spellSaveDc !== undefined;
  const spellcasting = context.content?.spellcasting;
  const casts = spellcasting !== undefined && castsAtLevel(spellcasting, sheet.level);
  // A multiclass sheet doesn't say which class each spell is from: only the saved ability counts
  const fromClass = sheet.multiclass || !casts ? undefined : context.defaults?.spellcastingAbility;
  const ability = sheet.spellcastingAbility ?? fromClass ?? null;
  if (!ability && !manual) return null;

  const computed: SpellcastingPart[] = ability
    ? [
        {
          tag: ability,
          label: `attributes.${ability}`,
          value: getModifier(context.attributes[ability]),
        },
        {
          tag: 'PROF',
          label: 'characterHeader.proficiencyBonus',
          value: getProficiencyBonus(sheet.level),
        },
      ]
    : [];
  const bonus = ability ? computed.reduce((sum, { value }) => sum + value, 0) : null;
  const attack = numberOf(spellAttackBonus, bonus);
  return {
    ability,
    abilityFromClass: sheet.spellcastingAbility === undefined && ability !== null,
    attack: attack && {
      ...attack,
      parts: attack.fixed
        ? [{ tag: 'SPELL_ATTACK', label: 'rolls.parts.sheetSpellAttack', value: attack.total }]
        : computed,
    },
    dc: numberOf(spellSaveDc, bonus === null ? null : 8 + bonus),
    // A sheet with no edition doesn't follow its class (map decision 9): nothing said about preparing
    prepares:
      !sheet.multiclass &&
      followsClassDefaults(sheet.edition) &&
      Boolean(context.content?.spellcasting?.prepared),
  };
}

/** What a spell roll asks for: the attack, or one damage or healing line at a slot level. */
export type SpellRollKind =
  { kind: 'attack' } | { kind: 'damage' | 'healing'; line: number; slotLevel: number };

const SPELL =
  /^spell:(dnd5e:[a-z0-9.-]+:spell:[a-z0-9-]+):(?:(attack)|(damage|healing):(\d):(\d))$/;

/**
 * Reads `spell:<key>:attack`, `spell:<key>:damage:<line>:<slot>` or `spell:<key>:healing:<line>:
 * <slot>`: the line is the index in the block's `effects`, the slot the level it is cast at (0 for
 * a cantrip, which grows with the character instead). Null for anything else.
 */
export function readSpellWhat(what: string): ({ key: string } & SpellRollKind) | null {
  const match = SPELL.exec(what);
  if (!match) return null;
  const [, key, attack, kind, line, slot] = match;
  if (attack) return { key, kind: 'attack' };
  return {
    key,
    kind: kind as 'damage' | 'healing',
    line: Number(line),
    slotLevel: Number(slot),
  };
}

/** The `what` of a spell's damage or healing line at a slot level (0 for a cantrip). */
export const spellLineWhat = (
  key: string,
  kind: 'damage' | 'healing',
  line: number,
  slotLevel: number,
) => `spell:${key}:${kind}:${line}:${slotLevel}`;

const resolverOf = (parts: { tag: string; label: string; value: number }[]): TagResolver => {
  const byTag = new Map(parts.map((part) => [part.tag, part]));
  return (tag) => {
    const part = byTag.get(tag);
    if (!part) throw new Error(`no part ${tag}`);
    return { value: part.value, label: part.label };
  };
};

/**
 * Reads a spell roll: `1d20` + the sheet's spell attack, or one damage or healing line of the
 * spell's `mechanics`, grown to the slot level (SRD 5.1 p. 100, SRD 5.2.1 p. 104: the spell takes
 * on the slot's level) or, for a cantrip, to the character's level (SRD 5.2.1 p. 25), plus the
 * spellcasting ability modifier when the line says so. A critical is a 20 only: the class's wider
 * range (Champion) is for weapon attacks. Only the damage of a spell that makes an attack can be a
 * critical (SRD 5.1 p. 96, SRD 5.2.1 p. 16: "the attack's damage dice"); healing never is. For a
 * class that prepares, a levelled spell the sheet didn't mark prepared still rolls, with a warning
 * that says so: the sheet may simply not have been kept up to date.
 */
export function prepareSpellRoll(
  sheet: RollSheet,
  what: string,
  context: SheetRules,
  spells: SpellSource,
): PreparedRoll {
  const read = readSpellWhat(what);
  if (!read) throw new SheetRollError('unknown-roll');
  const spell = spells(read.key);
  if (!spell) throw new SheetRollError('spell-not-known');
  if (spell.invalid) throw new SheetRollError('spell-data-invalid');
  const casting = spellcastingOf(sheet, context);
  const warnings: RuleWarning[] =
    casting?.prepares && spell.level > 0 && !spell.prepared ? [{ code: 'spell-not-prepared' }] : [];
  const action = { label: spell.name };

  if (read.kind === 'attack') {
    const attack = casting?.attack;
    if (!attack) throw new SheetRollError('no-spellcasting-ability');
    return {
      what,
      type: 'attack',
      subject: { kind: 'attack' },
      formula: {
        terms: [
          { kind: 'dice', sign: 1, count: 1, faces: 20 },
          ...attack.parts.map(({ tag }): Term => ({ kind: 'tag', sign: 1, tag })),
        ],
      },
      resolve: resolverOf(attack.parts),
      warnings,
      action,
    };
  }

  const { mechanics } = spell;
  if (!mechanics) throw new SheetRollError('spell-no-mechanics');
  // A levelled spell is cast with a slot the sheet can offer: the picker's own list, not any level
  if (spell.level > 0 && !castLevelsOf(sheet, context, spell.level).includes(read.slotLevel)) {
    throw new SheetRollError('spell-slot-invalid');
  }
  let resolved;
  try {
    resolved = resolveSpellMechanics(mechanics, {
      spellLevel: spell.level,
      slotLevel: read.slotLevel,
      // A sheet's level is at least 1; a damaged one doesn't make the slot look wrong
      characterLevel: Math.max(1, Math.trunc(sheet.level) || 1),
    });
  } catch (error) {
    if (error instanceof RangeError) throw new SheetRollError('spell-slot-invalid');
    throw error;
  }
  const effect = resolved.effects[read.line];
  if (!effect || effect.kind !== read.kind) throw new SheetRollError('spell-no-mechanics');
  const ability = effect.addAbility ? casting?.ability : undefined;
  if (effect.addAbility && !ability) throw new SheetRollError('no-spellcasting-ability');
  const parts = ability
    ? [
        {
          tag: ability,
          label: `attributes.${ability}`,
          value: getModifier(context.attributes[ability]),
        },
      ]
    : [];
  const formula: Formula = {
    terms: [
      ...parse(effect.formula, { tags: [] }).terms,
      ...parts.map(({ tag }): Term => ({ kind: 'tag', sign: 1, tag })),
    ],
  };
  return {
    what,
    type: 'damage',
    subject: { kind: 'damage' },
    formula,
    resolve: resolverOf(parts),
    ...((read.kind === 'healing' || !mechanics.attack) && { noCritical: true as const }),
    warnings,
    action,
  };
}

/**
 * The slot levels a levelled spell can be cast at on this sheet: each level of `available` (the
 * sheet's slots, its Pact Magic slot level) from the spell's own up. A sheet with none of those
 * offers every level from the spell's to 9: it may keep its slots elsewhere (spell points), and
 * rolling spends nothing (R400). Empty for a cantrip, which takes no slot.
 */
export function castLevels(spellLevel: number, available: readonly number[]): number[] {
  if (!Number.isInteger(spellLevel) || spellLevel < 1 || spellLevel > 9) return [];
  const fit = [...new Set(available)]
    .filter((level) => Number.isInteger(level) && level >= spellLevel && level <= 9)
    .sort((a, b) => a - b);
  if (fit.length > 0) return fit;
  return Array.from({ length: 10 - spellLevel }, (_, index) => spellLevel + index);
}

/**
 * The ONE list of slot levels a levelled spell can be cast at on this sheet, for the picker on
 * screen and for the route alike: the sheet's own slot levels and its Pact Magic slots' level,
 * through `castLevels`. A sheet on spell points ignores both and takes every level from the
 * spell's to 9. Empty for a cantrip (`slotLevel` 0 is its only one).
 *
 * Pact Magic: the level of the sheet's separate pact slots (`separatePactLevel`) whenever their
 * maximum is above 0, used or not; kept together with the ordinary slots (or not yet separated),
 * the class table's level (`pactSlotLevel`), as before. The roll sheet carries the saved resource
 * state, so the server and the screen read the same thing.
 */
export function castLevelsOf(sheet: RollSheet, context: SheetRules, spellLevel: number): number[] {
  if (sheet.castsWithPoints) return castLevels(spellLevel, []);
  const separate = separatePactLevel(sheet, context.pactContent);
  const pact = separate ? separate.level : pactSlotLevel(sheet, context);
  return castLevels(spellLevel, [...sheet.spellSlotLevels, ...(pact ? [pact] : [])]);
}

/**
 * Whether the line can be rolled as a critical: the engine doubles every dice count and refuses
 * more than its limits after that. The screen asks this before offering the critical and the route
 * hits the same check in the engine, so both agree for any spell, slot level and growth.
 */
export function criticalFits(formula: Formula): boolean {
  try {
    checkDiceLimits(formula.terms, 'critical', 0, 2);
    return true;
  } catch (error) {
    if (error instanceof DiceError) return false;
    throw error;
  }
}

/**
 * The level of the sheet's Pact Magic slots, from the table of the class that gives them at the
 * level in it (SRD 5.1 p. 47, SRD 5.2.1 p. 71: all of them are the same level), or null: no Pact
 * Magic, a sheet without edition (it follows no class), or a class field naming more than one class
 * without the levels apart.
 */
export function pactSlotLevel(sheet: RollSheet, { pactContent }: SheetRules): number | null {
  if (!followsClassDefaults(sheet.edition) || !pactContent) return null;
  const level = pactClassLevel(sheet, pactContent.classId);
  return level === null ? null : (pactMagic(pactContent.resources, level)?.spellLevel ?? null);
}
