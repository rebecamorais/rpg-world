import { SupabaseClient } from '@supabase/supabase-js';

import type { Coins } from '@shared/systems/dnd5e/coins';

import { Database } from '@database-types';

import { CharacterError, CharacterErrorCodes } from '../../domain/CharacterError';
import {
  CoinsDelta,
  InventoryContainer,
  InventoryEntry,
  InventoryRepo,
} from '../../domain/repository/inventory.repo';

type ItemRow = Pick<
  Database['public']['Tables']['inventory_items']['Row'],
  'id' | 'container_id' | 'item_ref' | 'base_item_ref' | 'quantity' | 'equipped'
>;

const toEntry = (row: ItemRow): InventoryEntry => ({
  id: row.id,
  containerId: row.container_id,
  ref: row.item_ref,
  base: row.base_item_ref,
  quantity: row.quantity,
  equipped: row.equipped,
});

/**
 * The database triggers raise these as P0001 with the rule's name as the message. The item limit
 * is one rule for both owners, but a full chest isn't "the backpack is full".
 */
function limitError(
  error: { code?: string; message: string; details?: string },
  owner: InventoryOwner,
): CharacterError | null {
  if (error.code !== 'P0001') return null;
  if (error.message === 'item_limit') {
    return new CharacterError(
      owner === 'party_id' ? CharacterErrorCodes.CHEST_ITEM_LIMIT : CharacterErrorCodes.ITEM_LIMIT,
    );
  }
  if (error.message === 'container_limit') {
    return new CharacterError(CharacterErrorCodes.CONTAINER_LIMIT);
  }
  if (error.message === 'not_enough_coins') {
    return new CharacterError(CharacterErrorCodes.NOT_ENOUGH_COINS);
  }
  if (error.message === 'item_quantity_limit') {
    return new CharacterError(CharacterErrorCodes.ITEM_QUANTITY_CONFLICT);
  }
  if (error.message === 'item_quantity_conflict') {
    return new CharacterError(CharacterErrorCodes.ITEM_QUANTITY_CONFLICT);
  }
  if (error.message === 'coins_changed') {
    // The coins now ride in DETAIL, so the screen can say what they became
    return new CharacterError(CharacterErrorCodes.COINS_CHANGED, coinsIn(error.details));
  }
  return null;
}

/** `{ coins }` from the JSON a function put in DETAIL, or nothing when it isn't there. */
function coinsIn(details: string | undefined): { coins: Coins } | undefined {
  try {
    const coins: unknown = details ? JSON.parse(details) : null;
    return coins && typeof coins === 'object' ? { coins: coins as Coins } : undefined;
  } catch {
    return undefined;
  }
}

/** Whose containers a repository reads and writes: a character's, or a party's (the chest). */
export type InventoryOwner = 'character_id' | 'party_id';

export class SupabaseInventoryRepository implements InventoryRepo {
  constructor(
    private readonly client: SupabaseClient<Database>,
    private readonly owner: InventoryOwner = 'character_id',
  ) {}

  async find(ownerId: string) {
    const { data, error } = await this.client
      .from('containers')
      .select(
        'id, kind, name, position, coins, inventory_items(id, container_id, item_ref, base_item_ref, quantity, equipped, created_at)',
      )
      .eq(this.owner, ownerId)
      .order('position')
      .order('created_at')
      .order('id');
    if (error) throw new Error(`Failed to fetch inventory: ${error.message}`);

    const containers: InventoryContainer[] = data.map((row) => ({
      id: row.id,
      kind: row.kind as InventoryContainer['kind'],
      name: row.name,
      position: row.position,
      coins: row.coins as Coins,
    }));
    const items = data
      .flatMap((row) => row.inventory_items)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
      .map(toEntry);
    return { containers, items };
  }

  async addItem(
    ownerId: string,
    containerId: string,
    ref: string,
    quantity: number,
    key?: string,
    equipped?: boolean,
    base?: string,
  ) {
    if (!(await this.ownsContainer(ownerId, containerId))) return null;

    const args = { p_container_id: containerId, p_item_ref: ref, p_quantity: quantity };
    // An undo brings the stack back as it was, equipped and base included (20261217120000)
    const { data, error } =
      base !== undefined
        ? await this.client.rpc('add_inventory_item_once', {
            ...args,
            p_key: key ?? crypto.randomUUID(),
            p_equipped: equipped ?? false,
            p_base_item_ref: base,
          })
        : equipped !== undefined
          ? await this.client.rpc('add_inventory_item_once', {
              ...args,
              p_key: key ?? crypto.randomUUID(),
              p_equipped: equipped,
            })
          : key
            ? await this.client.rpc('add_inventory_item_once', { ...args, p_key: key })
            : await this.client.rpc('add_inventory_item', args);
    if (error)
      throw limitError(error, this.owner) ?? new Error(`Failed to add item: ${error.message}`);
    return toEntry(data);
  }

  async setQuantity(ownerId: string, itemId: string, quantity: number) {
    const ids = await this.containerIds(ownerId);
    const { data, error } = await this.client
      .from('inventory_items')
      .update({ quantity })
      .eq('id', itemId)
      .in('container_id', ids)
      .select('id');
    if (error) throw new Error(`Failed to set item quantity: ${error.message}`);
    return data.length > 0;
  }

  async changeQuantity(ownerId: string, itemId: string, delta: number, key: string) {
    const { data, error } = await this.client.rpc('change_inventory_item_quantity', {
      p_owner_id: ownerId,
      p_item_id: itemId,
      p_delta: delta,
      p_key: key,
    });
    if (error)
      throw (
        limitError(error, this.owner) ?? new Error(`Failed to change quantity: ${error.message}`)
      );
    return data;
  }

  async setEquipped(ownerId: string, itemId: string, equipped: boolean) {
    const ids = await this.containerIds(ownerId);
    const { data, error } = await this.client
      .from('inventory_items')
      .update({ equipped })
      .eq('id', itemId)
      .in('container_id', ids)
      .select('id');
    if (error) throw new Error(`Failed to set equipped: ${error.message}`);
    return data.length > 0;
  }

  async setBase(ownerId: string, itemId: string, base: string | null, key: string) {
    const { data, error } = await this.client.rpc('set_inventory_item_base', {
      p_owner_id: ownerId,
      p_item_id: itemId,
      p_base_item_ref: base as string,
      p_key: key,
    });
    if (error)
      throw limitError(error, this.owner) ?? new Error(`Failed to set the base: ${error.message}`);
    // A row of nulls: the entry isn't this owner's (or the caller can't write it)
    return data?.id ? toEntry(data) : null;
  }

  async remove(ownerId: string, itemId: string) {
    const ids = await this.containerIds(ownerId);
    const { data, error } = await this.client
      .from('inventory_items')
      .delete()
      .eq('id', itemId)
      .in('container_id', ids)
      .select('id');
    if (error) throw new Error(`Failed to remove item: ${error.message}`);
    return data.length > 0;
  }

  async setCoins(ownerId: string, containerId: string, coins: Coins) {
    const { data, error } = await this.client
      .from('containers')
      .update({ coins })
      .eq('id', containerId)
      .eq(this.owner, ownerId)
      .select('id');
    if (error) throw new Error(`Failed to set coins: ${error.message}`);
    return data.length > 0;
  }

  async changeCoins(ownerId: string, containerId: string, delta: CoinsDelta, key: string) {
    const { data, error } = await this.client.rpc('change_container_coins', {
      p_owner_id: ownerId,
      p_container_id: containerId,
      p_delta: delta,
      p_key: key,
    });
    if (error)
      throw limitError(error, this.owner) ?? new Error(`Failed to change coins: ${error.message}`);
    return data as Coins | null;
  }

  async setCoinsIfUnchanged(
    ownerId: string,
    containerId: string,
    coins: Partial<Coins>,
    expected: Partial<Coins>,
    key: string,
  ) {
    const { data, error } = await this.client.rpc('set_container_coins_if_unchanged', {
      p_owner_id: ownerId,
      p_container_id: containerId,
      p_coins: coins,
      p_expected: expected,
      p_key: key,
    });
    if (error)
      throw limitError(error, this.owner) ?? new Error(`Failed to set coins: ${error.message}`);
    return data as Coins | null;
  }

  private async containerIds(ownerId: string): Promise<string[]> {
    const { data, error } = await this.client
      .from('containers')
      .select('id')
      .eq(this.owner, ownerId);
    if (error) throw new Error(`Failed to fetch containers: ${error.message}`);
    return data.map((row) => row.id);
  }

  private async ownsContainer(ownerId: string, containerId: string): Promise<boolean> {
    const { data, error } = await this.client
      .from('containers')
      .select('id')
      .eq('id', containerId)
      .eq(this.owner, ownerId)
      // The coin pouch holds coins, not items
      .neq('kind', 'coin_pouch')
      .maybeSingle();
    if (error) throw new Error(`Failed to fetch container: ${error.message}`);
    return data !== null;
  }
}
