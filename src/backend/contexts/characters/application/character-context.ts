import type { Coins } from '@shared/systems/dnd5e/coins';
import type { PlayChanges } from '@shared/systems/dnd5e/play-changes';

import { Character, CharacterKind } from '../domain/entity/Character';
import { DnD5eCharacter } from '../domain/entity/DnD5eCharacter';
import { CharacterSpellRelation } from '../domain/repository/character-spell.repo';
import { InventoryDto, InventoryItem } from '../domain/repository/inventory.repo';
import { CreateCharacterInput } from './create-character/create-character.use-case';
import {
  AddInventoryItemInput,
  ArmorBaseChoice,
  CoinsChange,
  QuantityChange,
} from './inventory/inventory.use-cases';
import { ToggleSpellAction } from './spells/toggle-character-spell.use-case';
import { CharacterUpdates } from './update-character/update-character.use-case';

export type { CharacterUpdates, CreateCharacterInput };

/** Operations the characters context exposes to the interface layer. */
export interface CharacterContext {
  getById(id: string, requesterId: string): Promise<Character>;
  getByOwner(ownerUsername: string, kind?: CharacterKind): Promise<Character[]>;
  create(data: CreateCharacterInput): Promise<DnD5eCharacter>;
  update(input: {
    id: string;
    ownerUsername: string;
    updates: CharacterUpdates;
    /** What a tap during play spends: only counts, on the sheet as stored. */
    play?: PlayChanges;
    /** The revision the client last saw; a different one is a conflict (409). */
    revision?: number;
  }): Promise<DnD5eCharacter>;
  delete(id: string, ownerUsername: string): Promise<boolean>;
  duplicate(id: string, name: string): Promise<{ id: string }>;
  uploadAvatar(id: string, userId: string, file: Blob, full?: Blob): Promise<string>;
  uploadSheetBackground(id: string, userId: string, file: Blob): Promise<string>;
  isOwner(id: string, userId: string): Promise<boolean>;

  // Spells
  getSpells(id: string, requesterId: string, locale?: string): Promise<CharacterSpellRelation[]>;
  toggleSpell(
    id: string,
    requesterId: string,
    spellId: string,
    action: ToggleSpellAction,
    locale?: string,
  ): Promise<CharacterSpellRelation | null>;

  // Inventory (the character's own containers; the party chest is not here)
  getInventory(id: string, requesterId: string, locale?: string): Promise<InventoryDto>;
  addItem(
    id: string,
    requesterId: string,
    input: AddInventoryItemInput,
    locale?: string,
  ): Promise<InventoryItem>;
  setItemQuantity(id: string, requesterId: string, itemId: string, quantity: number): Promise<void>;
  /** Adds `delta` in the database (concurrent tabs add up); a repeated key applies once. */
  changeItemQuantity(
    id: string,
    requesterId: string,
    itemId: string,
    change: QuantityChange,
  ): Promise<{ quantity: number }>;
  /** Only a weapon, armor or shield is equipped; the party chest never is. */
  setItemEquipped(
    id: string,
    requesterId: string,
    itemId: string,
    equipped: boolean,
  ): Promise<{ equipped: boolean }>;
  removeItem(id: string, requesterId: string, itemId: string): Promise<void>;
  /** Which armor one of the entry's generic magic armors is made of; answers its new entry. */
  setItemArmorBase(
    id: string,
    requesterId: string,
    itemId: string,
    choice: ArmorBaseChoice,
    locale?: string,
  ): Promise<InventoryItem>;
  /**
   * The rules of the item `ref` changed (its author edited it): the combats where one of the
   * person's characters wears it read the AC again. Best effort.
   */
  announceItemChange(ref: string): Promise<void>;
  setCoins(id: string, requesterId: string, containerId: string, coins: Coins): Promise<void>;
  changeCoins(
    id: string,
    requesterId: string,
    containerId: string,
    change: CoinsChange,
  ): Promise<{ coins: Coins }>;

  // The party chest (the GM and the active players; the database decides)
  getPartyChest(partyId: string, locale?: string): Promise<InventoryDto>;
  addPartyChestItem(
    partyId: string,
    input: AddInventoryItemInput,
    locale?: string,
  ): Promise<InventoryItem>;
  setPartyChestItemQuantity(partyId: string, itemId: string, quantity: number): Promise<void>;
  changePartyChestItemQuantity(
    partyId: string,
    itemId: string,
    change: QuantityChange,
  ): Promise<{ quantity: number }>;
  removePartyChestItem(partyId: string, itemId: string): Promise<void>;
  setPartyChestCoins(partyId: string, containerId: string, coins: Coins): Promise<void>;
  changePartyChestCoins(
    partyId: string,
    containerId: string,
    change: CoinsChange,
  ): Promise<{ coins: Coins }>;

  // Read only, for the GM of a party the character was brought to
  getForPartyGm(partyId: string, id: string, gmId: string): Promise<Character>;
  getSpellsForPartyGm(
    partyId: string,
    id: string,
    gmId: string,
    locale?: string,
  ): Promise<CharacterSpellRelation[]>;
  getInventoryForPartyGm(
    partyId: string,
    id: string,
    gmId: string,
    locale?: string,
  ): Promise<InventoryDto>;
}
