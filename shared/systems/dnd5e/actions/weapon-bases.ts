/*
 * What the items don't say about the SRD weapons: simple or martial, and the mundane weapon a magic
 * one is (the Sun Blade is a longsword), for the proficiency in the weapon (rolls design, section 4,
 * M1). The same ids in the SRD 5.1 and 5.2. A test fails when a weapon with damage in either book
 * is missing here.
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
  /** The mundane weapon a magic one is made from. */
  base?: string;
}

const simple = (base?: string): WeaponEntry => ({ category: 'simple', ...(base && { base }) });
const martial = (base?: string): WeaponEntry => ({ category: 'martial', ...(base && { base }) });

export const WEAPONS: Record<string, WeaponEntry> = {
  // Simple melee
  club: simple(),
  dagger: simple(),
  greatclub: simple(),
  handaxe: simple(),
  javelin: simple(),
  'light-hammer': simple(),
  mace: simple(),
  quarterstaff: simple(),
  sickle: simple(),
  spear: simple(),
  // Simple ranged
  'light-crossbow': simple(),
  dart: simple(),
  shortbow: simple(),
  sling: simple(),
  // Martial melee
  battleaxe: martial(),
  flail: martial(),
  glaive: martial(),
  greataxe: martial(),
  greatsword: martial(),
  halberd: martial(),
  lance: martial(),
  longsword: martial(),
  maul: martial(),
  morningstar: martial(),
  pike: martial(),
  rapier: martial(),
  scimitar: martial(),
  shortsword: martial(),
  trident: martial(),
  'war-pick': martial(),
  warhammer: martial(),
  whip: martial(),
  // Martial ranged
  blowgun: martial(),
  'hand-crossbow': martial(),
  'heavy-crossbow': martial(),
  longbow: martial(),
  musket: martial(),
  pistol: martial(),
  // Magic weapons, by their base
  'dagger-of-venom': simple('dagger'),
  'javelin-of-lightning': simple('javelin'),
  'mace-of-disruption': simple('mace'),
  'mace-of-smiting': simple('mace'),
  'mace-of-terror': simple('mace'),
  'quarterstaff-of-the-acrobat': simple('quarterstaff'),
  'staff-of-charming': simple('quarterstaff'),
  'staff-of-fire': simple('quarterstaff'),
  'staff-of-frost': simple('quarterstaff'),
  'staff-of-healing': simple('quarterstaff'),
  'staff-of-power': simple('quarterstaff'),
  'staff-of-striking': simple('quarterstaff'),
  'staff-of-swarming-insects': simple('quarterstaff'),
  'staff-of-the-magi': simple('quarterstaff'),
  'staff-of-the-python': simple('quarterstaff'),
  'staff-of-the-woodlands': simple('quarterstaff'),
  'staff-of-thunder-and-lightning': simple('quarterstaff'),
  'staff-of-withering': simple('quarterstaff'),
  'thunderous-greatclub': simple('greatclub'),
  'dwarven-thrower': martial('warhammer'),
  'hammer-of-thunderbolts': martial('maul'),
  oathbow: martial('longbow'),
  'scimitar-of-speed': martial('scimitar'),
  'sun-blade': martial('longsword'),
  'trident-of-fish-command': martial('trident'),
};

/**
 * Ranged weapons without ammunition: the dart (a simple ranged weapon, with finesse and thrown).
 * The others have the ammunition property (`A`).
 */
export const RANGED_WITHOUT_AMMUNITION: readonly string[] = ['dart'];

/**
 * The kind of a homebrew weapon that doesn't say it: one saved without the field. The only place
 * that infers it, and it must not change: those weapons keep the actions they always had. With
 * Ammunition, ranged, as every weapon of the books with it; else melee. A weapon whose saved kind
 * isn't this one is shown as damaged until the version that reads the kind (#419): rolling it from
 * the properties alone would turn a ranged dart into a melee weapon.
 */
export const assumedWeaponKind = (properties: readonly string[]): WeaponKind =>
  properties.includes('A') ? 'ranged' : 'melee';
