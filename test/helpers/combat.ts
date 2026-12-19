import type { SupabaseClient } from '@supabase/supabase-js';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { sheetArmorClasses } from '@backend/contexts/combat';
import { SupabaseCombatRepository } from '@backend/contexts/combat/infrastructure/supabase-combat.repository';
import { createHomebrewContext } from '@backend/contexts/homebrew';
import { getItemCatalog } from '@backend/contexts/items';
import { getSpellCatalog } from '@backend/contexts/spells';

import type { Database } from '@database-types';

/** The combat as `client` reads it, with the sheets' AC calculated as in the app. */
export function combatRepository(client: SupabaseClient<Database>) {
  const { itemLookup } = createHomebrewContext(client, getItemCatalog(), getSpellCatalog());
  return new SupabaseCombatRepository(
    client,
    sheetArmorClasses(client, { classes: getClassCatalog(), items: itemLookup }),
  );
}
