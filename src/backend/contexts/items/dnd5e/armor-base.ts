import { LIGHTENS_BASE } from '@shared/systems/dnd5e/armor-bases';

import type { ItemDto } from '../domain/item.repo';

/**
 * A generic magic armor as one inventory entry has it: made of `base` (the entry's
 * `base_item_ref`), with the base's AC, type, Strength and Stealth and its own bonus. A base the
 * item doesn't accept (written past the app, or after a fix of the data) is not used, and neither
 * is a missing one: the item comes without a chosen base, so the sheet asks for it again and the
 * AC is never a guess. Any other item comes as it is.
 */
export function madeOf(variant: ItemDto, base: ItemDto | null): ItemDto {
  const options = variant.armorBase?.options;
  if (!options) return variant;
  if (!base || !options.includes(base.key)) return { ...variant, armorBase: { options } };
  const lightened = LIGHTENS_BASE.includes(variant.id);
  return {
    ...variant,
    name: `${variant.name} (${base.name})`,
    untranslated: variant.untranslated || base.untranslated,
    ac: base.ac,
    ...(base.armorType && { armorType: base.armorType }),
    strength: lightened ? null : base.strength,
    stealthDisadvantage: !lightened && base.stealthDisadvantage,
    // A magic armor weighs what its armor does. No book gives the mithral's weight, and barding (not
    // magic) weighs twice its armor (5.1 p. 71), which the sheet doesn't work out: both left empty
    weight: variant.weight ?? (variant.magic && !lightened ? base.weight : null),
    armorBase: { options, chosen: base.key },
  };
}

/** An inventory entry, as far as its item goes: the item's key and the base it chose. */
export interface EntryRef {
  ref: string;
  base: string | null;
}

/**
 * The item of each entry, in the order of `entries` (null when it left the catalog). Joined per
 * entry, by item and base: two "+1 Armor" of different armors in one container are two items.
 */
export async function itemsOfEntries(
  lookup: { findByKeys(keys: string[], locale?: string): ItemDto[] | Promise<ItemDto[]> },
  entries: readonly EntryRef[],
  locale?: string,
): Promise<(ItemDto | null)[]> {
  const keys = [...new Set(entries.flatMap(({ ref, base }) => (base ? [ref, base] : [ref])))];
  const byKey = new Map((await lookup.findByKeys(keys, locale)).map((item) => [item.key, item]));
  return entries.map(({ ref, base }) => {
    const item = byKey.get(ref);
    return item ? madeOf(item, base ? (byKey.get(base) ?? null) : null) : null;
  });
}
