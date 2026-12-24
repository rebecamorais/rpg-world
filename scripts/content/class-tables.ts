import type { ClassBook, SpellSlotCostSpec, TableSpec } from './5etools-classes';

/*
 * Numbers of the class table that are not spent, so they are not resources: the sheet only shows
 * them. Each is read from its column of the table. SRD 5.2 checked against the SRD 5.2.1 PDF on
 * 2026-12-01 (#277); Invocations are already in `choices`.
 *
 * Weapon Mastery (SRD 5.2, #282): Barbarian and Fighter have the column; Paladin, Ranger and Rogue
 * master two kinds of weapons at every level, said only in the feature's text (checked 2026-12-03).
 *
 * Creating Spell Slots (#204): the Sorcerer's table is in the text of Font of Magic, not in the
 * class table. Checked against the PDFs on 2026-12-23: SRD 5.1 p. 43, SRD 5.2.1 p. 66.
 */

const WEAPON_MASTERY_COLUMN: TableSpec = {
  id: 'weapon-mastery',
  feature: 'weapon-mastery',
  kind: 'count',
  column: 'Weapon Mastery',
};

const WEAPON_MASTERY_TWO: TableSpec = {
  id: 'weapon-mastery',
  feature: 'weapon-mastery',
  kind: 'count',
  value: 2,
  label: 'Weapon Mastery',
};

const CREATING_SPELL_SLOTS: SpellSlotCostSpec = {
  id: 'creating-spell-slots',
  feature: 'font-of-magic',
  kind: 'spell-slot-cost',
  caption: 'Creating Spell Slots',
};

export const CLASS_TABLES: Record<ClassBook, Record<string, TableSpec[]>> = {
  'srd-5.1': {
    barbarian: [{ id: 'rage-damage', feature: 'rage', kind: 'bonus', column: 'Rage Damage' }],
    monk: [
      { id: 'martial-arts', feature: 'martial-arts', kind: 'die', column: 'Martial Arts' },
      {
        id: 'unarmored-movement',
        feature: 'unarmored-movement',
        kind: 'speed',
        column: 'Unarmored Movement',
      },
    ],
    rogue: [{ id: 'sneak-attack', feature: 'sneak-attack', kind: 'dice', column: 'Sneak Attack' }],
    sorcerer: [CREATING_SPELL_SLOTS],
  },
  'srd-5.2': {
    barbarian: [
      { id: 'rage-damage', feature: 'rage', kind: 'bonus', column: 'Rage Damage' },
      WEAPON_MASTERY_COLUMN,
    ],
    fighter: [WEAPON_MASTERY_COLUMN],
    monk: [
      { id: 'martial-arts', feature: 'martial-arts', kind: 'die', column: 'Martial Arts' },
      {
        id: 'unarmored-movement',
        feature: 'unarmored-movement',
        kind: 'speed',
        column: 'Unarmored Movement',
      },
    ],
    paladin: [WEAPON_MASTERY_TWO],
    ranger: [WEAPON_MASTERY_TWO],
    rogue: [
      { id: 'sneak-attack', feature: 'sneak-attack', kind: 'dice', column: 'Sneak Attack' },
      WEAPON_MASTERY_TWO,
    ],
    sorcerer: [CREATING_SPELL_SLOTS],
  },
};
