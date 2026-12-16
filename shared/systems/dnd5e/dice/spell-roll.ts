import type { Formula, Term } from '@shared/dice/parse';
import type { TagResolver } from '@shared/dice/roll';

import { getModifier, getProficiencyBonus } from '../calculations';
import { castsAtLevel } from '../class-progression';
import { followsClassDefaults } from '../sheet-values';
import type { AttributeKey } from '../types';
import type { PreparedRoll, RollSheet, RuleWarning, SheetRules } from './sheet-roll';
import { SheetRollError } from './sheet-roll-error';

/*
 * Spells in the Battle (#400), the part the data can carry today: the spell attack and the save DC
 * of the sheet, rolled or shown for one of its spells. Neither the SRD files nor the homebrew have a
 * structured attack, save or damage per spell (only the text), so nothing here reads the spell's
 * text: the person says what the spell asks for, as at the table, and the numbers are the sheet's.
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
  // A number saved by hand says the sheet casts, whatever the class gives at this level
  const casts = manual || (spellcasting !== undefined && castsAtLevel(spellcasting, sheet.level));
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

const SPELL = /^spell:(dnd5e:[a-z0-9.-]+:spell:[a-z0-9-]+):attack$/;

/** The spell key of a `spell:<key>:attack`, or null. */
function spellKeyOf(what: string): string | null {
  return SPELL.exec(what)?.[1] ?? null;
}

/**
 * Reads `spell:<key>:attack`: `1d20` + the sheet's spell attack, for a spell the sheet has. A
 * critical is a 20 only: the class's wider range (Champion) is for weapon attacks. For a class that
 * prepares, a levelled spell the sheet didn't mark prepared still rolls, with a warning that says
 * so: the sheet may simply not have been kept up to date.
 */
export function prepareSpellRoll(
  sheet: RollSheet,
  what: string,
  context: SheetRules,
  spells: SpellSource,
): PreparedRoll {
  const key = spellKeyOf(what);
  if (!key) throw new SheetRollError('unknown-roll');
  const spell = spells(key);
  if (!spell) throw new SheetRollError('spell-not-known');
  if (spell.invalid) throw new SheetRollError('spell-data-invalid');
  const casting = spellcastingOf(sheet, context);
  const attack = casting?.attack;
  if (!casting || !attack) throw new SheetRollError('no-spellcasting-ability');

  const formula: Formula = {
    terms: [
      { kind: 'dice', sign: 1, count: 1, faces: 20 },
      ...attack.parts.map(({ tag }): Term => ({ kind: 'tag', sign: 1, tag })),
    ],
  };
  const byTag = new Map(attack.parts.map((part) => [part.tag, part]));
  const resolve: TagResolver = (tag) => {
    const part = byTag.get(tag);
    if (!part) throw new Error(`no part ${tag}`);
    return { value: part.value, label: part.label };
  };
  const warnings: RuleWarning[] =
    casting.prepares && spell.level > 0 && !spell.prepared ? [{ code: 'spell-not-prepared' }] : [];
  return {
    what,
    type: 'attack',
    subject: { kind: 'attack' },
    formula,
    resolve,
    warnings,
    action: { label: spell.name },
  };
}
