import type { SupabaseClient } from '@supabase/supabase-js';

import type { SpellLookup } from '@backend/contexts/characters/domain/repository/character-spell.repo';
import type { ItemCatalog } from '@backend/contexts/items/domain/item.repo';

import { HomebrewItems, ItemsWithHomebrew } from './dnd5e/dnd5e-homebrew-items';
import { HomebrewSpells, SpellsWithHomebrew } from './dnd5e/dnd5e-homebrew-spells';
import { SupabaseHomebrewEntryRepository } from './infrastructure/supabase-homebrew-entry.repository';

/**
 * What people make (plan 2026-10-15-conteudo-e-homebrew). Read and written as the signed-in person:
 * RLS keeps every entry private to its author for now.
 */
export function createHomebrewContext(
  userClient: SupabaseClient,
  srdItems: Pick<ItemCatalog, 'find' | 'findByKeys'>,
  srdSpells: Pick<SpellLookup, 'findByKeys'>,
) {
  const repo = new SupabaseHomebrewEntryRepository(userClient);
  const items = new HomebrewItems(repo);
  const spells = new HomebrewSpells(repo);
  return {
    items,
    spells,
    /** The SRD files and the person's homebrew as one item lookup, for the backpack. */
    itemLookup: new ItemsWithHomebrew(srdItems, items),
    /** The SRD files and the person's homebrew as one spell lookup, for the spellbook. */
    spellLookup: new SpellsWithHomebrew(srdSpells, spells),
  };
}

export type HomebrewContext = ReturnType<typeof createHomebrewContext>;
