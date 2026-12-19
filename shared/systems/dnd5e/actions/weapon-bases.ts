/*
 * What a weapon is: simple or martial, and melee or ranged. The items don't say it of the SRD
 * weapons, nor the mundane weapon a magic one is made from (the Sun Blade is a longsword), so the
 * table below does, for the proficiency in the weapon (rolls design, section 4, M1) and for how it
 * attacks. From the four groups of the Weapons table: SRD 5.1 (pp. 65-66) and SRD 5.2.1 (p. 91).
 * The same ids in both. A test fails when a weapon of either book is missing here, or is in another
 * group.
 */

/**
 * "Every weapon is classified as either melee or ranged" (SRD 5.1, p. 64; 5.2.1, p. 89). It doesn't
 * follow from the properties: a dart is a ranged weapon without ammunition, and a dagger, with the
 * same thrown and finesse, a melee one.
 */
export const WEAPON_KINDS = ['melee', 'ranged'] as const;
export type WeaponKind = (typeof WEAPON_KINDS)[number];

interface WeaponEntry {
  category: 'simple' | 'martial';
  kind: WeaponKind;
  /** The mundane weapon a magic one is made from. */
  base?: string;
}

const group = <Id extends string>(
  category: WeaponEntry['category'],
  kind: WeaponKind,
  ids: readonly Id[],
) => Object.fromEntries(ids.map((id) => [id, { category, kind }])) as Record<Id, WeaponEntry>;

const MUNDANE = {
  ...group('simple', 'melee', [
    'club',
    'dagger',
    'greatclub',
    'handaxe',
    'javelin',
    'light-hammer',
    'mace',
    'quarterstaff',
    'sickle',
    'spear',
  ]),
  ...group('simple', 'ranged', ['light-crossbow', 'dart', 'shortbow', 'sling']),
  ...group('martial', 'melee', [
    'battleaxe',
    'flail',
    'glaive',
    'greataxe',
    'greatsword',
    'halberd',
    'lance',
    'longsword',
    'maul',
    'morningstar',
    'pike',
    'rapier',
    'scimitar',
    'shortsword',
    'trident',
    'war-pick',
    'warhammer',
    'whip',
  ]),
  // The net is only in the 5.1, the musket and the pistol only in the 5.2
  ...group('martial', 'ranged', [
    'blowgun',
    'hand-crossbow',
    'heavy-crossbow',
    'longbow',
    'musket',
    'net',
    'pistol',
  ]),
};

const madeFrom = (base: keyof typeof MUNDANE): WeaponEntry => ({ ...MUNDANE[base], base });

export const WEAPONS: Record<string, WeaponEntry> = {
  ...MUNDANE,
  'dagger-of-venom': madeFrom('dagger'),
  'javelin-of-lightning': madeFrom('javelin'),
  'mace-of-disruption': madeFrom('mace'),
  'mace-of-smiting': madeFrom('mace'),
  'mace-of-terror': madeFrom('mace'),
  'quarterstaff-of-the-acrobat': madeFrom('quarterstaff'),
  'staff-of-charming': madeFrom('quarterstaff'),
  'staff-of-fire': madeFrom('quarterstaff'),
  'staff-of-frost': madeFrom('quarterstaff'),
  'staff-of-healing': madeFrom('quarterstaff'),
  'staff-of-power': madeFrom('quarterstaff'),
  'staff-of-striking': madeFrom('quarterstaff'),
  'staff-of-swarming-insects': madeFrom('quarterstaff'),
  'staff-of-the-magi': madeFrom('quarterstaff'),
  'staff-of-the-python': madeFrom('quarterstaff'),
  'staff-of-the-woodlands': madeFrom('quarterstaff'),
  'staff-of-thunder-and-lightning': madeFrom('quarterstaff'),
  'staff-of-withering': madeFrom('quarterstaff'),
  'thunderous-greatclub': madeFrom('greatclub'),
  'dwarven-thrower': madeFrom('warhammer'),
  'hammer-of-thunderbolts': madeFrom('maul'),
  oathbow: madeFrom('longbow'),
  'scimitar-of-speed': madeFrom('scimitar'),
  'sun-blade': madeFrom('longsword'),
  'trident-of-fish-command': madeFrom('trident'),
};

/**
 * The kind of a weapon that doesn't say it: a homebrew one saved before the field existed. The only
 * place that infers it, and it must not change: those weapons keep the actions they always had. With
 * Ammunition, ranged, as every weapon of the books with it; else melee. A guess only for Thrown
 * without Ammunition, which can be a dagger or a dart: the form says what is assumed
 * (`weaponKindIsGuess`).
 */
export const assumedWeaponKind = (properties: readonly string[]): WeaponKind =>
  properties.includes('A') ? 'ranged' : 'melee';

/** Whether the properties alone can't tell a melee weapon (dagger) from a ranged one (dart). */
export const weaponKindIsGuess = (properties: readonly string[]): boolean =>
  properties.includes('T') && !properties.includes('A');

/**
 * Melee or ranged, for every rule that asks: the book's, for a weapon of the SRD; else the one its
 * author chose; else the assumed one.
 */
export function weaponKindOf(weapon: {
  id?: string;
  properties: readonly string[];
  weaponKind?: WeaponKind | null;
}): WeaponKind {
  const inBook = weapon.id === undefined ? undefined : WEAPONS[weapon.id];
  return inBook?.kind ?? weapon.weaponKind ?? assumedWeaponKind(weapon.properties);
}
