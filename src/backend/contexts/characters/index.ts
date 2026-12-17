import { SupabaseClient } from '@supabase/supabase-js';

import { getItemCatalog } from '@backend/contexts/items';
import { getSpellCatalog } from '@backend/contexts/spells';
import { PartyGmAccess } from '@backend/shared/domain/party-gm-access';

import { ownAssetPath } from '../../shared/infrastructure/helpers/format-asset-url';
import { SupabaseStorageRepository } from '../../shared/infrastructure/repositories/supabase-storage-repository';
import {
  CharacterContext,
  CharacterUpdates,
  CreateCharacterInput,
} from './application/character-context';
import {
  ClassLookup,
  CreateCharacterUseCase,
} from './application/create-character/create-character.use-case';
import { DeleteCharacterUseCase } from './application/delete-character/delete-character.use-case';
import { DuplicateCharacterUseCase } from './application/duplicate-character/duplicate-character.use-case';
import { GetCharactersByOwnerUseCase } from './application/get-characters/get-characters-by-owner.use-case';
import { GetCharacterUseCase } from './application/get-characters/get-characters.use-case';
import {
  AddInventoryItemUseCase,
  ChangeInventoryCoinsUseCase,
  ChangeInventoryItemQuantityUseCase,
  GetInventoryUseCase,
  type ItemLookup,
  RemoveInventoryItemUseCase,
  SetInventoryCoinsUseCase,
  SetInventoryItemBaseUseCase,
  SetInventoryItemEquippedUseCase,
  SetInventoryItemQuantityUseCase,
} from './application/inventory/inventory.use-cases';
import {
  AddPartyChestItemUseCase,
  ChangePartyChestCoinsUseCase,
  ChangePartyChestItemQuantityUseCase,
  GetPartyChestUseCase,
  RemovePartyChestItemUseCase,
  SetPartyChestCoinsUseCase,
  SetPartyChestItemQuantityUseCase,
} from './application/inventory/party-chest.use-cases';
import { GetPartyCharacterInventoryUseCase } from './application/party-gm/get-party-character-inventory.use-case';
import { GetPartyCharacterSpellsUseCase } from './application/party-gm/get-party-character-spells.use-case';
import { GetPartyCharacterUseCase } from './application/party-gm/get-party-character.use-case';
import { UploadSheetBackgroundUseCase } from './application/sheet-background/upload-sheet-background.use-case';
import { GetCharacterSpellsUseCase } from './application/spells/get-character-spells.use-case';
import { ToggleCharacterSpellUseCase } from './application/spells/toggle-character-spell.use-case';
import { UpdateCharacterUseCase } from './application/update-character/update-character.use-case';
import { UploadCharacterAvatarUseCase } from './application/upload-avatar/upload-character-avatar.use-case';
import type { SpellLookup } from './domain/repository/character-spell.repo';
import { SupabaseCharacterSpellRepository } from './infrastructure/repositories/supabase-character-spell.repository';
import { SupabaseCharacterRepository } from './infrastructure/repositories/supabase-character.repository';
import { SupabaseInventoryRepository } from './infrastructure/repositories/supabase-inventory.repository';

export type { CharacterContext, CharacterUpdates, CreateCharacterInput };

export const createCharacterContext = (
  dbClient: SupabaseClient,
  {
    partyGmAccess,
    classes,
    items,
    spells,
  }: {
    partyGmAccess: PartyGmAccess;
    classes: ClassLookup;
    /** The backpack's items: the SRD files by default, or those plus the person's homebrew. */
    items?: ItemLookup;
    /** The spellbook's spells: the SRD files by default, or those plus the person's homebrew. */
    spells?: SpellLookup;
  },
): CharacterContext => {
  const repository = new SupabaseCharacterRepository(dbClient);
  const spellRepository = new SupabaseCharacterSpellRepository(dbClient);
  const inventoryRepository = new SupabaseInventoryRepository(dbClient);
  const partyChestRepository = new SupabaseInventoryRepository(dbClient, 'party_id');
  const storageRepository = new SupabaseStorageRepository(dbClient);

  const getCharacterUseCase = new GetCharacterUseCase(repository);
  const getCharactersByOwnerUseCase = new GetCharactersByOwnerUseCase(repository);
  const createCharacterUseCase = new CreateCharacterUseCase(repository, classes);
  const updateCharacterUseCase = new UpdateCharacterUseCase(
    repository,
    storageRepository,
    classes,
    ownAssetPath,
  );
  const deleteCharacterUseCase = new DeleteCharacterUseCase(repository, storageRepository);
  const duplicateCharacterUseCase = new DuplicateCharacterUseCase(repository);

  const spellCatalog: SpellLookup = spells ?? getSpellCatalog();
  const getCharacterSpellsUseCase = new GetCharacterSpellsUseCase(
    repository,
    spellRepository,
    spellCatalog,
  );
  const toggleCharacterSpellUseCase = new ToggleCharacterSpellUseCase(
    repository,
    spellRepository,
    spellCatalog,
  );

  // The party chest is shared by the table, so it only takes SRD items: a homebrew item is private
  // to its author for now, and the others at the table couldn't read it
  const itemCatalog = getItemCatalog();
  const ownItems = items ?? itemCatalog;
  const getInventoryUseCase = new GetInventoryUseCase(repository, inventoryRepository, ownItems);
  const addInventoryItemUseCase = new AddInventoryItemUseCase(
    repository,
    inventoryRepository,
    ownItems,
  );
  const setInventoryItemQuantityUseCase = new SetInventoryItemQuantityUseCase(
    repository,
    inventoryRepository,
  );
  const removeInventoryItemUseCase = new RemoveInventoryItemUseCase(
    repository,
    inventoryRepository,
  );
  const setInventoryCoinsUseCase = new SetInventoryCoinsUseCase(repository, inventoryRepository);

  const getPartyChestUseCase = new GetPartyChestUseCase(partyChestRepository, itemCatalog);
  const addPartyChestItemUseCase = new AddPartyChestItemUseCase(partyChestRepository, itemCatalog);
  const setPartyChestItemQuantityUseCase = new SetPartyChestItemQuantityUseCase(
    partyChestRepository,
  );
  const removePartyChestItemUseCase = new RemovePartyChestItemUseCase(partyChestRepository);
  const setPartyChestCoinsUseCase = new SetPartyChestCoinsUseCase(partyChestRepository);
  const changeInventoryItemQuantityUseCase = new ChangeInventoryItemQuantityUseCase(
    repository,
    inventoryRepository,
  );
  const setInventoryItemBaseUseCase = new SetInventoryItemBaseUseCase(
    repository,
    inventoryRepository,
    ownItems,
  );
  const setInventoryItemEquippedUseCase = new SetInventoryItemEquippedUseCase(
    repository,
    inventoryRepository,
    ownItems,
  );
  const changeInventoryCoinsUseCase = new ChangeInventoryCoinsUseCase(
    repository,
    inventoryRepository,
  );
  const changePartyChestItemQuantityUseCase = new ChangePartyChestItemQuantityUseCase(
    partyChestRepository,
  );
  const changePartyChestCoinsUseCase = new ChangePartyChestCoinsUseCase(partyChestRepository);

  const getPartyCharacterUseCase = new GetPartyCharacterUseCase(repository, partyGmAccess);
  const getPartyCharacterSpellsUseCase = new GetPartyCharacterSpellsUseCase(
    spellRepository,
    spellCatalog,
    partyGmAccess,
  );

  const getPartyCharacterInventoryUseCase = new GetPartyCharacterInventoryUseCase(
    inventoryRepository,
    ownItems,
    partyGmAccess,
  );

  return {
    getById: getCharacterUseCase.execute.bind(getCharacterUseCase),
    getByOwner: getCharactersByOwnerUseCase.execute.bind(getCharactersByOwnerUseCase),
    create: createCharacterUseCase.execute.bind(createCharacterUseCase),
    update: updateCharacterUseCase.execute.bind(updateCharacterUseCase),
    delete: deleteCharacterUseCase.execute.bind(deleteCharacterUseCase),
    duplicate: duplicateCharacterUseCase.execute.bind(duplicateCharacterUseCase),
    isOwner: async (id: string, userId: string) =>
      Boolean(userId) && (await repository.findOwnerId(id)) === userId,
    getSpells: getCharacterSpellsUseCase.execute.bind(getCharacterSpellsUseCase),
    toggleSpell: toggleCharacterSpellUseCase.execute.bind(toggleCharacterSpellUseCase),
    getInventory: getInventoryUseCase.execute.bind(getInventoryUseCase),
    addItem: addInventoryItemUseCase.execute.bind(addInventoryItemUseCase),
    setItemQuantity: setInventoryItemQuantityUseCase.execute.bind(setInventoryItemQuantityUseCase),
    removeItem: removeInventoryItemUseCase.execute.bind(removeInventoryItemUseCase),
    announceItemChange: (ref: string) => repository.announceItemChange(ref),
    setCoins: setInventoryCoinsUseCase.execute.bind(setInventoryCoinsUseCase),
    getPartyChest: getPartyChestUseCase.execute.bind(getPartyChestUseCase),
    addPartyChestItem: addPartyChestItemUseCase.execute.bind(addPartyChestItemUseCase),
    setPartyChestItemQuantity: setPartyChestItemQuantityUseCase.execute.bind(
      setPartyChestItemQuantityUseCase,
    ),
    removePartyChestItem: removePartyChestItemUseCase.execute.bind(removePartyChestItemUseCase),
    setPartyChestCoins: setPartyChestCoinsUseCase.execute.bind(setPartyChestCoinsUseCase),
    changeItemQuantity: changeInventoryItemQuantityUseCase.execute.bind(
      changeInventoryItemQuantityUseCase,
    ),
    setItemEquipped: setInventoryItemEquippedUseCase.execute.bind(setInventoryItemEquippedUseCase),
    setItemArmorBase: setInventoryItemBaseUseCase.execute.bind(setInventoryItemBaseUseCase),
    changeCoins: changeInventoryCoinsUseCase.execute.bind(changeInventoryCoinsUseCase),
    changePartyChestItemQuantity: changePartyChestItemQuantityUseCase.execute.bind(
      changePartyChestItemQuantityUseCase,
    ),
    changePartyChestCoins: changePartyChestCoinsUseCase.execute.bind(changePartyChestCoinsUseCase),
    getInventoryForPartyGm: getPartyCharacterInventoryUseCase.execute.bind(
      getPartyCharacterInventoryUseCase,
    ),
    getForPartyGm: getPartyCharacterUseCase.execute.bind(getPartyCharacterUseCase),
    getSpellsForPartyGm: getPartyCharacterSpellsUseCase.execute.bind(
      getPartyCharacterSpellsUseCase,
    ),
    uploadAvatar: async (id: string, userId: string, file: Blob, full?: Blob) => {
      const useCase = new UploadCharacterAvatarUseCase(storageRepository, repository);
      return useCase.execute(id, userId, file, full);
    },
    uploadSheetBackground: async (id: string, userId: string, file: Blob) => {
      const useCase = new UploadSheetBackgroundUseCase(storageRepository, repository);
      return useCase.execute(id, userId, file);
    },
  };
};
