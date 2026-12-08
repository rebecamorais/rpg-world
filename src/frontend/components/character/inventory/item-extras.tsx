'use client';

import { type ReactNode, createContext, useContext } from 'react';

import type { InventoryItem } from '@frontend/hooks/useInventory';

/**
 * What a list adds under an item's rules, when its details are open: the character's backpack
 * adds the equipped toggle and the weapon's actions; the party chest adds nothing.
 */
type ItemExtras = (entry: InventoryItem) => ReactNode;

const ItemExtrasContext = createContext<ItemExtras | null>(null);

export const ItemExtrasProvider = ItemExtrasContext.Provider;

export function useItemExtras(): ItemExtras | null {
  return useContext(ItemExtrasContext);
}
