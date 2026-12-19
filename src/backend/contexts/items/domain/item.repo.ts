import type { WeaponKind } from '@shared/systems/dnd5e/actions/weapon-bases';
import type { ArmorId } from '@shared/systems/dnd5e/armor-bases';
import type { Edition } from '@shared/systems/dnd5e/content/editions';
import type { ItemCategory } from '@shared/systems/dnd5e/content/item.schema';

export interface ItemDto {
  /**
   * Stable content key, e.g. `dnd5e:srd-5.2:item:rope-hempen`. Read through an inventory entry it
   * stays the item's key; the base the entry chose is `armorBase.chosen`.
   */
  key: string;
  /** Short id inside its book, e.g. `rope-hempen`. */
  id: string;
  edition: Edition;
  category: ItemCategory;
  name: string;
  description: string | null;
  /** Price in copper pieces; may be fractional (some ammunition). */
  value: number | null;
  /** Weight in pounds. */
  weight: number | null;
  strength: number | null;
  stealthDisadvantage: boolean;
  ac: number | null;
  damage: { dice: string; type: string } | null;
  versatile: string | null;
  properties: string[];
  range: string | null;
  /** A magic item (it has a rarity): never a proficiency, for one. */
  magic: boolean;
  /** A magic item that requires attunement. The sheet doesn't say whether it is attuned. */
  attunement?: true;
  /** A magic weapon's bonus to its attack and damage rolls. */
  weaponBonus?: number;
  /** The name or description isn't in the requested language yet and shows in English. */
  untranslated: boolean;
  /**
   * Made by someone (the key is `dnd5e:homebrew:item:<uuid>`), not from a book: when it last
   * changed (the author's edits reach every sheet that uses it) and whether the author archived it.
   */
  homebrew?: {
    updatedAt: string;
    archived: boolean;
    /** The SRD book its description's tags (`{@condition prone}`) link to: the item's edition. */
    rulesSource?: string;
    /**
     * The saved data no longer passes the schema (written straight through the Data API, or an
     * older shape): the entry shows with only the fields that still check, and nothing rolls from it.
     */
    invalid?: true;
  };
  /** A homebrew weapon's simple or martial category, for proficiency (SRD weapons use a table). */
  weaponCategory?: 'simple' | 'martial';
  /**
   * Whether a homebrew weapon is melee or ranged. Absent in one saved before the choice existed:
   * `weaponKindOf` says what it counts as (and what an SRD weapon is).
   */
  weaponKind?: WeaponKind;
  /** Light, medium, heavy or shield. Absent when it isn't an armor, or the item doesn't say which. */
  armorType?: ArmorId;
  /**
   * An armor's, shield's or weapon's AC bonus, on top of `ac`, while it is worn or held; with
   * `attunement`, only for whoever is attuned to it, which the sheet doesn't keep.
   */
  acBonus?: { value: number; attunement?: true };
  /**
   * A generic magic armor ("+1 Armor", Mithral Armor, the 2024 Dwarven Plate): the armors it can be
   * made of (their keys, in the same book) and, read through an inventory entry, the one that entry
   * chose (`madeOf`).
   */
  armorBase?: { options: string[]; chosen?: string };
}

export interface ItemCatalog {
  /** Every item of every book, by edition and then name. */
  list(locale?: string): ItemDto[];
  find(key: string): ItemDto | null;
  /** The known items, in the order of `keys`; unknown keys are skipped. */
  findByKeys(keys: string[], locale?: string): ItemDto[];
}
