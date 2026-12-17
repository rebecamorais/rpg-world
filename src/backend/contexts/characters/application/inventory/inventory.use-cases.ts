import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import type { Coins } from '@shared/systems/dnd5e/coins';

import { CharacterError, CharacterErrorCodes } from '../../domain/CharacterError';
import { CharacterRepo } from '../../domain/repository';
import {
  CoinsDelta,
  InventoryDto,
  InventoryItem,
  InventoryRepo,
} from '../../domain/repository/inventory.repo';
import { assertOwnsCharacter } from '../find-owned-character';
import { warnUnknownContentKeys } from '../warn-unknown-content-keys';

/**
 * Where the items themselves come from: the SRD files, which answer at once, or those plus the
 * person's homebrew, read from the database.
 */
export interface ItemLookup {
  find(key: string): ItemDto | null | Promise<ItemDto | null>;
  /** The known items, in the order of `keys`; unknown keys are skipped. */
  findByKeys(keys: string[], locale?: string): ItemDto[] | Promise<ItemDto[]>;
  /**
   * The items as one character's sheet sees them: its homebrew is read through the sheet, so
   * whoever may read the sheet (its owner, the GM of its table) sees what it carries, and nothing
   * else of the owner's library. Without it, the lookup is the same for every sheet (the SRD).
   */
  onCharacter?(characterId: string): ItemLookup;
}

/** The lookup for one character's sheet. */
export const itemsOf = (items: ItemLookup, characterId: string): ItemLookup =>
  items.onCharacter?.(characterId) ?? items;

export interface AddInventoryItemInput {
  ref: string;
  containerId: string;
  quantity: number;
  /** Idempotency key: the same key twice adds once. */
  key?: string;
  /** An undo brings the stack back equipped (only a weapon, armor or shield). */
  equipped?: boolean;
}

/** What can be equipped: weapons, armor and shields (rolls design, section 5). */
const EQUIPPABLE: readonly string[] = ['weapon', 'armor', 'shield'];

/**
 * The character's containers and entries; an entry whose item left the catalog has `item: null`
 * (and its key is logged).
 */
export async function loadInventory(
  inventory: InventoryRepo,
  items: ItemLookup,
  characterId: string,
  locale?: string,
): Promise<InventoryDto> {
  const { containers, items: entries } = await inventory.find(characterId);
  const refs = entries.map((entry) => entry.ref);
  const byKey = new Map((await items.findByKeys(refs, locale)).map((item) => [item.key, item]));
  warnUnknownContentKeys('item', refs, byKey.keys());
  return {
    containers,
    items: entries.map((entry) => ({ ...entry, item: byKey.get(entry.ref) ?? null })),
  };
}

export class GetInventoryUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
    private readonly items: ItemLookup,
  ) {}

  async execute(characterId: string, requesterId: string, locale?: string): Promise<InventoryDto> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'read');
    return loadInventory(this.inventory, itemsOf(this.items, characterId), characterId, locale);
  }
}

export class AddInventoryItemUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
    private readonly items: ItemLookup,
  ) {}

  /** Adding what is already in the container sums the quantity (in the database). */
  async execute(
    characterId: string,
    requesterId: string,
    { ref, containerId, quantity, key, equipped }: AddInventoryItemInput,
    locale?: string,
  ): Promise<InventoryItem> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    const found = await this.items.find(ref);
    // An archived ("deleted") homebrew item stays on the sheets that carry it, but no new one
    if (!found || found.homebrew?.archived) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    }
    if (equipped && !EQUIPPABLE.includes(found.category)) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_EQUIPPABLE);
    }

    const entry = await this.inventory.addItem(
      characterId,
      containerId,
      ref,
      quantity,
      key,
      equipped,
    );
    if (!entry) throw new CharacterError(CharacterErrorCodes.CONTAINER_NOT_FOUND);
    if (entry.equipped) await this.characters.announceEquipment(characterId);

    const [item] = await this.items.findByKeys([ref], locale);
    return { ...entry, item: item ?? null };
  }
}

export class SetInventoryItemQuantityUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
  ) {}

  /** Writes the absolute value, so two tabs never add up each other's stale reads. */
  async execute(
    characterId: string,
    requesterId: string,
    itemId: string,
    quantity: number,
  ): Promise<void> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    if (!(await this.inventory.setQuantity(characterId, itemId, quantity))) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    }
  }
}

export class SetInventoryItemEquippedUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
    private readonly items: ItemLookup,
  ) {}

  /**
   * Marks a stack of the character's as at hand, or not. Only a weapon, armor or shield is
   * equipped; anything can be unequipped (an item that left the catalog too).
   */
  async execute(
    characterId: string,
    requesterId: string,
    itemId: string,
    equipped: boolean,
  ): Promise<{ equipped: boolean }> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    const { items: entries } = await this.inventory.find(characterId);
    const entry = entries.find((e) => e.id === itemId);
    if (!entry) throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    const item = await itemsOf(this.items, characterId).find(entry.ref);
    if (equipped && !EQUIPPABLE.includes(item?.category ?? '')) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_EQUIPPABLE);
    }
    if (!(await this.inventory.setEquipped(characterId, itemId, equipped))) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    }
    await this.characters.announceEquipment(characterId);
    return { equipped };
  }
}

/** An operation (`delta`, with an idempotency `key`) instead of the final value. */
export interface QuantityChange {
  delta: number;
  key: string;
}

/**
 * A change to the coins, with an idempotency `key`: a `delta` to add (Pay, Receive), or the final
 * value of the coins typed by hand, written only if they still are `expected` (what the person
 * saw), so a stale screen can't overwrite what someone else did meanwhile.
 */
export type CoinsChange =
  | { delta: CoinsDelta; key: string }
  | { coins: Partial<Coins>; expected: Partial<Coins>; key: string };

/** Applies `change` to an owner's container (a character's or a party's); null: not theirs. */
export function applyCoinsChange(
  inventory: InventoryRepo,
  ownerId: string,
  containerId: string,
  change: CoinsChange,
): Promise<Coins | null> {
  return 'delta' in change
    ? inventory.changeCoins(ownerId, containerId, change.delta, change.key)
    : inventory.setCoinsIfUnchanged(
        ownerId,
        containerId,
        change.coins,
        change.expected,
        change.key,
      );
}

export class ChangeInventoryItemQuantityUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
  ) {}

  /** Adds `delta` in the database, so two tabs taking one each take two. */
  async execute(
    characterId: string,
    requesterId: string,
    itemId: string,
    { delta, key }: QuantityChange,
  ): Promise<{ quantity: number }> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    const quantity = await this.inventory.changeQuantity(characterId, itemId, delta, key);
    if (quantity === null) throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    return { quantity };
  }
}

export class RemoveInventoryItemUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
  ) {}

  async execute(characterId: string, requesterId: string, itemId: string): Promise<void> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    if (!(await this.inventory.remove(characterId, itemId))) {
      throw new CharacterError(CharacterErrorCodes.ITEM_NOT_FOUND);
    }
    await this.characters.announceEquipment(characterId);
  }
}

export class SetInventoryCoinsUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
  ) {}

  async execute(
    characterId: string,
    requesterId: string,
    containerId: string,
    coins: Coins,
  ): Promise<void> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    if (!(await this.inventory.setCoins(characterId, containerId, coins))) {
      throw new CharacterError(CharacterErrorCodes.CONTAINER_NOT_FOUND);
    }
  }
}

export class ChangeInventoryCoinsUseCase {
  constructor(
    private readonly characters: CharacterRepo,
    private readonly inventory: InventoryRepo,
  ) {}

  /**
   * Adds `delta` to each coin in the database (spending more than there is is a conflict), or
   * writes the typed coins if they still are what the person saw (if not, a conflict too).
   */
  async execute(
    characterId: string,
    requesterId: string,
    containerId: string,
    change: CoinsChange,
  ): Promise<{ coins: Coins }> {
    await assertOwnsCharacter(this.characters, characterId, requesterId, 'write');
    const coins = await applyCoinsChange(this.inventory, characterId, containerId, change);
    if (!coins) throw new CharacterError(CharacterErrorCodes.CONTAINER_NOT_FOUND);
    return { coins };
  }
}
