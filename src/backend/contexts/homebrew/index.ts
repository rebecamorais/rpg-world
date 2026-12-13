import type { SupabaseClient } from '@supabase/supabase-js';

import type { ItemCatalog } from '@backend/contexts/items/domain/item.repo';

import { HomebrewItems, ItemsWithHomebrew } from './dnd5e/dnd5e-homebrew-items';
import { SupabaseHomebrewEntryRepository } from './infrastructure/supabase-homebrew-entry.repository';

export { HomebrewItems, ItemsWithHomebrew };

/**
 * What people make (plan 2026-10-15-conteudo-e-homebrew). Read and written as the signed-in person:
 * RLS keeps every entry private to its author for now.
 */
export function createHomebrewContext(
  userClient: SupabaseClient,
  srdItems: Pick<ItemCatalog, 'find' | 'findByKeys'>,
) {
  const items = new HomebrewItems(new SupabaseHomebrewEntryRepository(userClient));
  return {
    items,
    /** The SRD files and the person's homebrew as one item lookup, for the backpack. */
    itemLookup: new ItemsWithHomebrew(srdItems, items),
  };
}

export type HomebrewContext = ReturnType<typeof createHomebrewContext>;
