import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { CharacterErrorCodes } from '../../domain/CharacterError';
import { DnD5eCharacter } from '../../domain/entity/DnD5eCharacter';
import { InventoryRepo } from '../../domain/repository/inventory.repo';
import { Attributes } from '../../domain/value-object/Attributes';
import { HealthPoints } from '../../domain/value-object/HealthPoints';
import { InMemoryCharacterRepository } from '../../infrastructure/in-memory-character.repository';
import { GetPartyCharacterInventoryUseCase } from '../party-gm/get-party-character-inventory.use-case';
import {
  AddInventoryItemUseCase,
  ChangeInventoryCoinsUseCase,
  ChangeInventoryItemQuantityUseCase,
  GetInventoryUseCase,
  RemoveInventoryItemUseCase,
  SetInventoryCoinsUseCase,
  SetInventoryItemBaseUseCase,
  SetInventoryItemEquippedUseCase,
  SetInventoryItemQuantityUseCase,
} from './inventory.use-cases';

const ROPE = 'dnd5e:srd-5.2:item:rope';
const GONE = 'dnd5e:srd-5.2:item:gone';
const COINS = { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 };

const DAGGER = 'dnd5e:srd-5.2:item:dagger';
const rope = { key: ROPE, id: 'rope', name: 'Rope', category: 'gear' } as ItemDto;
const dagger = { key: DAGGER, id: 'dagger', name: 'Dagger', category: 'weapon' } as ItemDto;
const CATALOG = new Map([
  [ROPE, rope],
  [DAGGER, dagger],
]);

const makeCatalog = () => ({
  find: vi.fn((key: string) => CATALOG.get(key) ?? null),
  findByKeys: vi.fn((keys: string[]) => keys.flatMap((key) => CATALOG.get(key) ?? [])),
});

const makeRepo = () =>
  ({
    find: vi.fn().mockResolvedValue({ containers: [], items: [] }),
    addItem: vi.fn(),
    setQuantity: vi.fn().mockResolvedValue(true),
    setEquipped: vi.fn<InventoryRepo['setEquipped']>().mockResolvedValue(true),
    setBase: vi.fn<InventoryRepo['setBase']>(),
    remove: vi.fn().mockResolvedValue(true),
    setCoins: vi.fn().mockResolvedValue(true),
    changeQuantity: vi.fn<InventoryRepo['changeQuantity']>().mockResolvedValue(3),
    changeCoins: vi.fn<InventoryRepo['changeCoins']>().mockResolvedValue(COINS),
    setCoinsIfUnchanged: vi.fn<InventoryRepo['setCoinsIfUnchanged']>().mockResolvedValue(COINS),
  }) satisfies InventoryRepo;

describe('inventory use cases', () => {
  let characters: InMemoryCharacterRepository;
  let repo: ReturnType<typeof makeRepo>;
  let catalog: ReturnType<typeof makeCatalog>;

  beforeEach(async () => {
    characters = new InMemoryCharacterRepository();
    repo = makeRepo();
    catalog = makeCatalog();
    await characters.save(
      new DnD5eCharacter({
        id: 'char-1',
        name: 'Arani',
        ownerUsername: 'owner-1',
        attributes: new Attributes(),
        hp: new HealthPoints(10, 10),
        level: 1,
      }),
    );
  });

  describe('GetInventoryUseCase', () => {
    it('anexa o item do catálogo a cada entrada, no idioma pedido', async () => {
      repo.find.mockResolvedValue({
        containers: [{ id: 'bag', kind: 'backpack', name: null, position: 1, coins: COINS }],
        items: [{ id: 'i1', containerId: 'bag', ref: ROPE, quantity: 2 }],
      });

      const inventory = await new GetInventoryUseCase(characters, repo, catalog).execute(
        'char-1',
        'owner-1',
        'pt',
      );

      expect(catalog.findByKeys).toHaveBeenCalledWith([ROPE], 'pt');
      expect(inventory.items).toEqual([
        { id: 'i1', containerId: 'bag', ref: ROPE, quantity: 2, item: rope },
      ]);
      expect(inventory.containers).toHaveLength(1);
    });

    it('ref que saiu do catálogo vira item null, sem quebrar a lista (Ponto 2)', async () => {
      repo.find.mockResolvedValue({
        containers: [],
        items: [
          { id: 'i1', containerId: 'bag', ref: GONE, quantity: 1 },
          { id: 'i2', containerId: 'bag', ref: ROPE, quantity: 3 },
          { id: 'i3', containerId: 'chest', ref: GONE, quantity: 1 },
        ],
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const inventory = await new GetInventoryUseCase(characters, repo, catalog).execute(
        'char-1',
        'owner-1',
      );

      expect(inventory.items.map((i) => [i.ref, i.item])).toEqual([
        [GONE, null],
        [ROPE, rope],
        [GONE, null],
      ]);
      // Each unknown key once, with the count, and nothing that identifies the player (#307).
      expect(warn).toHaveBeenCalledOnce();
      const message = warn.mock.calls[0].join(' ');
      expect(message.split(GONE)).toHaveLength(2);
      expect(message).toContain('(1)');
      expect(message).not.toContain('char-1');
      warn.mockRestore();
    });

    it('não avisa nada quando todos os itens estão no catálogo', async () => {
      repo.find.mockResolvedValue({
        containers: [],
        items: [{ id: 'i2', containerId: 'bag', ref: ROPE, quantity: 3 }],
      });
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      await new GetInventoryUseCase(characters, repo, catalog).execute('char-1', 'owner-1');

      expect(warn).not.toHaveBeenCalled();
      warn.mockRestore();
    });

    it('quem não é dono recebe not found, sem ler o repositório', async () => {
      await expect(
        new GetInventoryUseCase(characters, repo, catalog).execute('char-1', 'other'),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_NOT_FOUND });
      expect(repo.find).not.toHaveBeenCalled();
    });
  });

  describe('AddInventoryItemUseCase', () => {
    const input = { ref: ROPE, containerId: 'bag', quantity: 2 };

    it('soma pelo repositório e devolve a entrada com o item', async () => {
      repo.addItem.mockResolvedValue({ id: 'i1', containerId: 'bag', ref: ROPE, quantity: 2 });

      const entry = await new AddInventoryItemUseCase(characters, repo, catalog).execute(
        'char-1',
        'owner-1',
        input,
        'pt',
      );

      expect(repo.addItem).toHaveBeenCalledWith(
        'char-1',
        'bag',
        ROPE,
        2,
        undefined,
        undefined,
        undefined,
      );
      expect(entry).toEqual({ id: 'i1', containerId: 'bag', ref: ROPE, quantity: 2, item: rope });
    });

    it('o desfazer manda o equipado junto', async () => {
      repo.addItem.mockResolvedValue({
        id: 'i1',
        containerId: 'bag',
        ref: DAGGER,
        quantity: 1,
        equipped: true,
      });

      await new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', {
        ref: DAGGER,
        containerId: 'bag',
        quantity: 1,
        key: 'key-1',
        equipped: true,
      });

      expect(repo.addItem).toHaveBeenCalledWith(
        'char-1',
        'bag',
        DAGGER,
        1,
        'key-1',
        true,
        undefined,
      );
    });

    it('não volta equipado o que não se equipa', async () => {
      await expect(
        new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', {
          ...input,
          equipped: true,
        }),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_EQUIPPABLE });
      expect(repo.addItem).not.toHaveBeenCalled();
    });

    it('ref fora do catálogo responde ITEM_NOT_FOUND sem gravar', async () => {
      await expect(
        new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', {
          ...input,
          ref: GONE,
        }),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_FOUND });
      expect(repo.addItem).not.toHaveBeenCalled();
    });

    it('item homebrew arquivado responde ITEM_NOT_FOUND sem gravar', async () => {
      const archived = { ...dagger, homebrew: { updatedAt: '', archived: true } } as ItemDto;
      const lookup = { find: async () => archived, findByKeys: async () => [archived] };
      await expect(
        new AddInventoryItemUseCase(characters, repo, lookup).execute('char-1', 'owner-1', input),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_FOUND });
      expect(repo.addItem).not.toHaveBeenCalled();
    });

    it('lugar de outro personagem responde CONTAINER_NOT_FOUND', async () => {
      repo.addItem.mockResolvedValue(null);

      await expect(
        new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', input),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.CONTAINER_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso antes de tocar no repositório (Ponto 5)', async () => {
      await expect(
        new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'gm-1', input),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.addItem).not.toHaveBeenCalled();
      expect(catalog.find).not.toHaveBeenCalled();
    });
  });

  describe('SetInventoryItemQuantityUseCase', () => {
    it('grava o valor absoluto', async () => {
      await new SetInventoryItemQuantityUseCase(characters, repo).execute(
        'char-1',
        'owner-1',
        'i1',
        7,
      );
      expect(repo.setQuantity).toHaveBeenCalledWith('char-1', 'i1', 7);
    });

    it('entrada que não é do personagem responde ITEM_NOT_FOUND', async () => {
      repo.setQuantity.mockResolvedValue(false);
      await expect(
        new SetInventoryItemQuantityUseCase(characters, repo).execute('char-1', 'owner-1', 'i1', 7),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso (Ponto 5)', async () => {
      await expect(
        new SetInventoryItemQuantityUseCase(characters, repo).execute('char-1', 'gm-1', 'i1', 7),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.setQuantity).not.toHaveBeenCalled();
    });
  });

  describe('ChangeInventoryItemQuantityUseCase', () => {
    const change = { delta: -1, key: 'key-1' };

    it('manda a diferença e a chave, e devolve a quantidade nova', async () => {
      const answer = await new ChangeInventoryItemQuantityUseCase(characters, repo).execute(
        'char-1',
        'owner-1',
        'i1',
        change,
      );
      expect(repo.changeQuantity).toHaveBeenCalledWith('char-1', 'i1', -1, 'key-1');
      expect(answer).toEqual({ quantity: 3 });
    });

    it('entrada que não é do personagem responde ITEM_NOT_FOUND', async () => {
      repo.changeQuantity.mockResolvedValue(null);
      await expect(
        new ChangeInventoryItemQuantityUseCase(characters, repo).execute(
          'char-1',
          'owner-1',
          'i1',
          change,
        ),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso', async () => {
      await expect(
        new ChangeInventoryItemQuantityUseCase(characters, repo).execute(
          'char-1',
          'gm-1',
          'i1',
          change,
        ),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.changeQuantity).not.toHaveBeenCalled();
    });
  });

  describe('RemoveInventoryItemUseCase', () => {
    it('remove a entrada', async () => {
      await new RemoveInventoryItemUseCase(characters, repo).execute('char-1', 'owner-1', 'i1');
      expect(repo.remove).toHaveBeenCalledWith('char-1', 'i1');
    });

    it('entrada que não é do personagem responde ITEM_NOT_FOUND', async () => {
      repo.remove.mockResolvedValue(false);
      await expect(
        new RemoveInventoryItemUseCase(characters, repo).execute('char-1', 'owner-1', 'i1'),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ITEM_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso (Ponto 5)', async () => {
      await expect(
        new RemoveInventoryItemUseCase(characters, repo).execute('char-1', 'gm-1', 'i1'),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.remove).not.toHaveBeenCalled();
    });
  });

  describe('SetInventoryCoinsUseCase', () => {
    it('grava as moedas do lugar', async () => {
      await new SetInventoryCoinsUseCase(characters, repo).execute(
        'char-1',
        'owner-1',
        'pouch',
        COINS,
      );
      expect(repo.setCoins).toHaveBeenCalledWith('char-1', 'pouch', COINS);
    });

    it('lugar de outro personagem responde CONTAINER_NOT_FOUND', async () => {
      repo.setCoins.mockResolvedValue(false);
      await expect(
        new SetInventoryCoinsUseCase(characters, repo).execute('char-1', 'owner-1', 'pouch', COINS),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.CONTAINER_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso (Ponto 5)', async () => {
      await expect(
        new SetInventoryCoinsUseCase(characters, repo).execute('char-1', 'gm-1', 'pouch', COINS),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.setCoins).not.toHaveBeenCalled();
    });
  });

  describe('ChangeInventoryCoinsUseCase', () => {
    const change = { delta: { gp: 1 }, key: 'key-1' };

    it('manda a diferença e devolve as moedas de agora', async () => {
      const answer = await new ChangeInventoryCoinsUseCase(characters, repo).execute(
        'char-1',
        'owner-1',
        'pouch',
        change,
      );
      expect(repo.changeCoins).toHaveBeenCalledWith('char-1', 'pouch', { gp: 1 }, 'key-1');
      expect(answer).toEqual({ coins: COINS });
    });

    it('lugar de outro personagem responde CONTAINER_NOT_FOUND', async () => {
      repo.changeCoins.mockResolvedValue(null);
      await expect(
        new ChangeInventoryCoinsUseCase(characters, repo).execute(
          'char-1',
          'owner-1',
          'pouch',
          change,
        ),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.CONTAINER_NOT_FOUND });
    });

    it('quem não é dono recebe erro de acesso', async () => {
      await expect(
        new ChangeInventoryCoinsUseCase(characters, repo).execute(
          'char-1',
          'gm-1',
          'pouch',
          change,
        ),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_FORBIDDEN });
      expect(repo.changeCoins).not.toHaveBeenCalled();
    });

    it('moeda digitada: manda o valor final com o que a pessoa viu, sem somar', async () => {
      const typed = { coins: { gp: 70 }, expected: { gp: 50 }, key: 'key-2' };
      const answer = await new ChangeInventoryCoinsUseCase(characters, repo).execute(
        'char-1',
        'owner-1',
        'pouch',
        typed,
      );
      expect(repo.setCoinsIfUnchanged).toHaveBeenCalledWith(
        'char-1',
        'pouch',
        { gp: 70 },
        { gp: 50 },
        'key-2',
      );
      expect(repo.changeCoins).not.toHaveBeenCalled();
      expect(answer).toEqual({ coins: COINS });
    });
  });

  describe('GetPartyCharacterInventoryUseCase', () => {
    const access = {
      isGmOfCharacter: vi.fn(async (_p: string, _c: string, u: string) => u === 'gm-1'),
    };

    it('o mestre da mesa lê o inventário', async () => {
      await new GetPartyCharacterInventoryUseCase(repo, catalog, access).execute(
        'party-1',
        'char-1',
        'gm-1',
      );
      expect(repo.find).toHaveBeenCalledWith('char-1');
    });

    it('quem não é o mestre recebe not found, sem ler o repositório', async () => {
      await expect(
        new GetPartyCharacterInventoryUseCase(repo, catalog, access).execute(
          'party-1',
          'char-1',
          'other',
        ),
      ).rejects.toMatchObject({ message: CharacterErrorCodes.ACCESS_NOT_FOUND });
      expect(repo.find).not.toHaveBeenCalled();
    });
  });
  describe('SetInventoryItemEquippedUseCase', () => {
    const entries = (ref: string) => ({
      containers: [{ id: 'bag', kind: 'backpack' as const, name: null, position: 1, coins: COINS }],
      items: [{ id: 'i1', containerId: 'bag', ref, quantity: 1, equipped: false }],
    });
    const run = (equipped: boolean, requester = 'owner-1', itemId = 'i1') =>
      new SetInventoryItemEquippedUseCase(characters, repo, catalog).execute(
        'char-1',
        requester,
        itemId,
        equipped,
      );

    it('equipa uma arma e devolve o estado', async () => {
      repo.find.mockResolvedValue(entries(DAGGER));

      expect(await run(true)).toEqual({ equipped: true });
      expect(repo.setEquipped).toHaveBeenCalledWith('char-1', 'i1', true);
    });

    it.each(['weapon', 'armor', 'shield'])('%s se equipa', async (category) => {
      repo.find.mockResolvedValue(entries(DAGGER));
      catalog.find.mockReturnValue({ ...dagger, category } as ItemDto);

      await expect(run(true)).resolves.toEqual({ equipped: true });
    });

    it('item que não é arma, armadura nem escudo não se equipa', async () => {
      repo.find.mockResolvedValue(entries(ROPE));

      await expect(run(true)).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_EQUIPPABLE,
      });
      expect(repo.setEquipped).not.toHaveBeenCalled();
    });

    it('item que saiu do catálogo não se equipa, mas se desequipa', async () => {
      repo.find.mockResolvedValue(entries(GONE));

      await expect(run(true)).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_EQUIPPABLE,
      });
      await expect(run(false)).resolves.toEqual({ equipped: false });
    });

    it('entrada que não é do personagem responde ITEM_NOT_FOUND', async () => {
      repo.find.mockResolvedValue(entries(DAGGER));

      await expect(run(true, 'owner-1', 'other')).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_FOUND,
      });
      repo.setEquipped.mockResolvedValue(false);
      await expect(run(true)).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_FOUND,
      });
    });

    it('quem não é dono recebe erro de acesso antes do repositório', async () => {
      await expect(run(true, 'gm-1')).rejects.toMatchObject({
        message: CharacterErrorCodes.ACCESS_FORBIDDEN,
      });
      expect(repo.find).not.toHaveBeenCalled();
    });
  });

  // The tracker hears about the sheet's row, not about its items
  describe('avisa quem mostra a CA da ficha', () => {
    const armor = { ...dagger, category: 'armor' } as ItemDto;
    const stack = { id: 'i1', containerId: 'bag', ref: DAGGER, quantity: 1 };
    const add = (equipped?: boolean) =>
      new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', {
        ref: DAGGER,
        containerId: 'bag',
        quantity: 1,
        equipped,
      });
    let announced: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      announced = vi.spyOn(characters, 'announceEquipment');
      catalog.find.mockReturnValue(armor);
      repo.find.mockResolvedValue({
        containers: [],
        items: [{ ...stack, equipped: false }],
      });
    });

    it('depois de equipar e de remover', async () => {
      await new SetInventoryItemEquippedUseCase(characters, repo, catalog).execute(
        'char-1',
        'owner-1',
        'i1',
        true,
      );
      expect(announced).toHaveBeenCalledExactlyOnceWith('char-1');
      await new RemoveInventoryItemUseCase(characters, repo).execute('char-1', 'owner-1', 'i1');
      expect(announced).toHaveBeenCalledTimes(2);
    });

    it('ao adicionar, só o que entra equipado (o desfazer)', async () => {
      repo.addItem.mockResolvedValue(stack);
      await add();
      expect(announced).not.toHaveBeenCalled();
      repo.addItem.mockResolvedValue({ ...stack, equipped: true });
      await add(true);
      expect(announced).toHaveBeenCalledExactlyOnceWith('char-1');
    });

    it('nada é avisado quando nada foi gravado', async () => {
      repo.setEquipped.mockResolvedValue(false);
      repo.remove.mockResolvedValue(false);
      await expect(
        new SetInventoryItemEquippedUseCase(characters, repo, catalog).execute(
          'char-1',
          'owner-1',
          'i1',
          true,
        ),
      ).rejects.toThrow();
      await expect(
        new RemoveInventoryItemUseCase(characters, repo).execute('char-1', 'owner-1', 'i1'),
      ).rejects.toThrow();
      expect(announced).not.toHaveBeenCalled();
    });
  });

  describe('a armadura de que a armadura mágica é feita', () => {
    const PLUS1 = 'dnd5e:srd-5.1:item:1-armor';
    const CHAIN = 'dnd5e:srd-5.1:item:chain-mail';
    const LEATHER = 'dnd5e:srd-5.1:item:leather-armor';
    const plus1 = {
      key: PLUS1,
      id: '1-armor',
      name: 'Armor, +1',
      category: 'armor',
      ac: null,
      armorBase: { options: [CHAIN, LEATHER] },
    } as ItemDto;
    const mail = { key: CHAIN, id: 'chain-mail', name: 'Chain Mail', category: 'armor', ac: 16 };
    const stored = (quantity: number, equipped: boolean, base: string | null = null) => ({
      containers: [{ id: 'bag', kind: 'backpack' as const, name: null, position: 1, coins: COINS }],
      items: [{ id: 'i1', containerId: 'bag', ref: PLUS1, base, quantity, equipped }],
    });
    const choose = (base = CHAIN, requester = 'owner-1') =>
      new SetInventoryItemBaseUseCase(characters, repo, catalog).execute(
        'char-1',
        requester,
        'i1',
        { base, key: '11111111-1111-4111-8111-111111111111' },
        'pt',
      );
    let announced: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      announced = vi.spyOn(characters, 'announceEquipment');
      const known = new Map<string, ItemDto>([
        [PLUS1, plus1],
        [CHAIN, mail as ItemDto],
      ]);
      catalog.find.mockImplementation((key: string) => known.get(key) ?? null);
      catalog.findByKeys.mockImplementation((keys: string[]) =>
        keys.flatMap((key) => known.get(key) ?? []),
      );
    });

    it('escolher: uma chamada ao banco, e a entrada volta feita de cota de malha', async () => {
      repo.find.mockResolvedValue(stored(1, true));
      repo.setBase.mockResolvedValue({ ...stored(1, true, CHAIN).items[0] });

      const saved = await choose();
      expect(repo.setBase).toHaveBeenCalledExactlyOnceWith(
        'char-1',
        'i1',
        CHAIN,
        '11111111-1111-4111-8111-111111111111',
      );
      expect(saved).toMatchObject({ id: 'i1', base: CHAIN, equipped: true });
      expect(saved.item).toMatchObject({ ac: 16, armorBase: { chosen: CHAIN } });
      expect(announced).toHaveBeenCalledExactlyOnceWith('char-1');
    });

    it('nada equipado: não avisa a CA', async () => {
      repo.find.mockResolvedValue(stored(3, false));
      repo.setBase.mockResolvedValue({ ...stored(1, false, CHAIN).items[0], id: 'i2' });
      await choose();
      expect(announced).not.toHaveBeenCalled();
    });

    it.each([
      ['de outro livro', 'dnd5e:srd-5.2:item:chain-mail'],
      ['um escudo', 'dnd5e:srd-5.1:item:shield'],
      ['uma armadura mágica', 'dnd5e:srd-5.1:item:dwarven-plate'],
    ])('uma base que o item não aceita (%s) é recusada, sem gravar nada', async (_, base) => {
      repo.find.mockResolvedValue(stored(1, false));
      await expect(choose(base)).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_BASE_NOT_ALLOWED,
      });
      expect(repo.setBase).not.toHaveBeenCalled();
    });

    it('um item que não aceita base nenhuma também', async () => {
      repo.find.mockResolvedValue({
        ...stored(1, false),
        items: [{ ...stored(1, false).items[0], ref: ROPE }],
      });
      catalog.find.mockReturnValue(rope);
      await expect(choose()).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_BASE_NOT_ALLOWED,
      });
    });

    it.each([
      ['uma guardada que se junta à pilha equipada', false, true],
      // Taken off on another device between the read and the write
      ['uma equipada que outro aparelho guardou no meio', true, false],
    ])('%s: avisa a CA', async (_, before, after) => {
      repo.find.mockResolvedValue(stored(1, before));
      repo.setBase.mockResolvedValue({ ...stored(2, after, CHAIN).items[0], id: 'i2' });
      await choose();
      expect(announced).toHaveBeenCalledExactlyOnceWith('char-1');
    });

    it('entrada que não é da ficha responde ITEM_NOT_FOUND, sem mexer nas outras', async () => {
      repo.find.mockResolvedValue({
        ...stored(1, false),
        items: [{ ...stored(1, false).items[0], id: 'other' }],
      });
      await expect(choose()).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_FOUND,
      });
      expect(repo.setBase).not.toHaveBeenCalled();
    });

    it('item que saiu do catálogo não aceita base nenhuma', async () => {
      repo.find.mockResolvedValue({
        ...stored(1, false),
        items: [{ ...stored(1, false).items[0], ref: GONE }],
      });
      await expect(choose()).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_BASE_NOT_ALLOWED,
      });
      expect(repo.setBase).not.toHaveBeenCalled();
    });

    it('entrada que sumiu no banco responde ITEM_NOT_FOUND', async () => {
      repo.find.mockResolvedValue(stored(1, false));
      repo.setBase.mockResolvedValue(null);
      await expect(choose()).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_NOT_FOUND,
      });
    });

    it('quem não é dono recebe erro de acesso antes do repositório', async () => {
      await expect(choose(CHAIN, 'gm-1')).rejects.toMatchObject({
        message: CharacterErrorCodes.ACCESS_FORBIDDEN,
      });
      expect(repo.find).not.toHaveBeenCalled();
    });

    it('adicionar (o desfazer) com uma base aceita leva a base; uma que não, é recusada', async () => {
      const add = (base: string) =>
        new AddInventoryItemUseCase(characters, repo, catalog).execute('char-1', 'owner-1', {
          ref: PLUS1,
          containerId: 'bag',
          quantity: 1,
          base,
        });
      repo.addItem.mockResolvedValue({ ...stored(1, false, CHAIN).items[0] });
      await expect(add(CHAIN)).resolves.toMatchObject({ item: { ac: 16 } });
      expect(repo.addItem).toHaveBeenCalledWith(
        'char-1',
        'bag',
        PLUS1,
        1,
        undefined,
        undefined,
        CHAIN,
      );
      await expect(add('dnd5e:srd-5.1:item:shield')).rejects.toMatchObject({
        message: CharacterErrorCodes.ITEM_BASE_NOT_ALLOWED,
      });
      expect(repo.addItem).toHaveBeenCalledTimes(1);
    });
  });
});
