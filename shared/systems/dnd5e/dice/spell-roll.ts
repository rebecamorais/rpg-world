import type { Formula, Term } from '@shared/dice/parse';
import type { TagResolver } from '@shared/dice/roll';

import { getModifier, getProficiencyBonus } from '../calculations';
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

/** What the sheet casts with: its ability, and the attack bonus and DC it gives. */
export interface Spellcasting {
  ability: AttributeKey;
  /** The ability came from the class (none saved on the sheet). */
  abilityFromClass: boolean;
  attack: { total: number; parts: SpellcastingPart[]; fixed: boolean };
  dc: { total: number; fixed: boolean };
  /**
   * The class prepares its spells from a list (every class in 2024; cleric, druid, paladin and
   * wizard in 2014). False for 2014's bard, ranger, sorcerer and warlock, who cast any spell they
   * know, when the class isn't known, and on a multiclass sheet (preparing is per class, and the
   * sheet doesn't say which class each spell is from): then nothing is said about preparing.
   */
  prepares: boolean;
}

/**
 * The sheet's spellcasting (FICHA-11, as the class map recommends): the ability saved on the sheet
 * or, without one, the class's (2014 and 2024 alike); attack = modifier + proficiency, DC = 8 +
 * modifier + proficiency. A number the sheet saved for the attack or the DC wins as a fixed value,
 * instead of being ignored. Null when the sheet has no ability to cast with (no class that casts,
 * or a class field naming several classes, and none saved): the app then rolls nothing rather than
 * a number without basis.
 */
export function spellcastingOf(sheet: RollSheet, context: SheetRules): Spellcasting | null {
  // A multiclass sheet doesn't say which class each spell is from: only the saved ability counts
  const fromClass = sheet.multiclass ? undefined : context.defaults?.spellcastingAbility;
  const ability = sheet.spellcastingAbility ?? fromClass;
  if (!ability) return null;
  const modifier = getModifier(context.attributes[ability]);
  const proficiency = getProficiencyBonus(sheet.level);
  const computed: SpellcastingPart[] = [
    { tag: ability, label: `attributes.${ability}`, value: modifier },
    { tag: 'PROF', label: 'characterHeader.proficiencyBonus', value: proficiency },
  ];
  const savedAttack = sheet.spellAttackBonus;
  const attack =
    savedAttack === undefined
      ? { total: modifier + proficiency, parts: computed, fixed: false }
      : {
          total: savedAttack,
          parts: [
            { tag: 'SPELL_ATTACK', label: 'rolls.parts.sheetSpellAttack', value: savedAttack },
          ],
          fixed: true,
        };
  const dc =
    sheet.spellSaveDc === undefined
      ? { total: 8 + modifier + proficiency, fixed: false }
      : { total: sheet.spellSaveDc, fixed: true };
  return {
    ability,
    abilityFromClass: sheet.spellcastingAbility === undefined,
    attack,
    dc,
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
  if (!casting) throw new SheetRollError('no-spellcasting-ability');

  const formula: Formula = {
    terms: [
      { kind: 'dice', sign: 1, count: 1, faces: 20 },
      ...casting.attack.parts.map(({ tag }): Term => ({ kind: 'tag', sign: 1, tag })),
    ],
  };
  const byTag = new Map(casting.attack.parts.map((part) => [part.tag, part]));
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
