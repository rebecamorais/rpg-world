import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import type { Coins } from '@shared/systems/dnd5e/coins';

export interface InventoryContainer {
  id: string;
  kind: 'coin_pouch' | 'backpack' | 'chest' | 'party_chest';
  name: string | null;
  position: number;
  coins: Coins;
}

/** An entry as stored: the item is only a content key (`ref`), the catalog resolves it. */
export interface InventoryEntry {
  id: string;
  containerId: string;
  ref: string;
  /**
   * The armor a generic magic armor is made of (its full key), part of the stack's identity:
   * `null` when none was chosen (and for every other item).
   */
  base: string | null;
  quantity: number;
  /** This stack is at hand (a weapon, armor or shield). Never on the party chest. */
  equipped: boolean;
}

export interface InventoryItem extends InventoryEntry {
  /** `null` when the ref is no longer in the catalog. */
  item: ItemDto | null;
}

export interface InventoryDto {
  containers: InventoryContainer[];
  items: InventoryItem[];
}

/**
 * One owner's containers and what is in them: a character's (coin pouch, backpack, chest) or a
 * party's (its chest). The writes answer `false`/`null` when no row changed: the container or
 * entry isn't this owner's.
 */
export interface InventoryRepo {
  find(ownerId: string): Promise<{ containers: InventoryContainer[]; items: InventoryEntry[] }>;
  /**
   * Adds to the entry already in the container, if any (summed in the database). A `key` already
   * used by this person adds nothing and answers the entry as it is. `equipped` (an undo) brings
   * the stack back equipped; on a stack already there, it stays equipped if either was. With
   * `base`, the stack of that base (an undo of a magic armor whose armor was chosen).
   */
  addItem(
    ownerId: string,
    containerId: string,
    ref: string,
    quantity: number,
    key?: string,
    equipped?: boolean,
    base?: string,
  ): Promise<InventoryEntry | null>;
  setQuantity(ownerId: string, itemId: string, quantity: number): Promise<boolean>;
  /**
   * Adds `delta` to the quantity in the database, so two tabs add up. Answers the new quantity;
   * a repeated `key` changes nothing and answers the current one.
   */
  changeQuantity(
    ownerId: string,
    itemId: string,
    delta: number,
    key: string,
  ): Promise<number | null>;
  /** Marks the stack as at hand, or not. The database keeps it false on the party chest. */
  setEquipped(ownerId: string, itemId: string, equipped: boolean): Promise<boolean>;
  /**
   * Which armor one unit of the stack is made of (`null` clears it), in one database call: the
   * only one changes in place; one of more joins the stack of that base. Answers the stack the
   * unit is in now; null when the entry isn't this owner's. A repeated `key` answers the same.
   */
  setBase(
    ownerId: string,
    itemId: string,
    base: string | null,
    key: string,
  ): Promise<InventoryEntry | null>;
  remove(ownerId: string, itemId: string): Promise<boolean>;
  setCoins(ownerId: string, containerId: string, coins: Coins): Promise<boolean>;
  /** Adds `delta` to each coin in the database (the same rules as `changeQuantity`). */
  changeCoins(
    ownerId: string,
    containerId: string,
    delta: CoinsDelta,
    key: string,
  ): Promise<Coins | null>;
  /**
   * Writes `coins` as the final value of those coins, only if each still is `expected` (what the
   * person saw); otherwise throws COINS_CHANGED with the coins now. A repeated `key` writes
   * nothing and answers the current coins.
   */
  setCoinsIfUnchanged(
    ownerId: string,
    containerId: string,
    coins: Partial<Coins>,
    expected: Partial<Coins>,
    key: string,
  ): Promise<Coins | null>;
}

/** How much each coin goes up (or down); coins left out don't change. */
export type CoinsDelta = Partial<Coins>;
