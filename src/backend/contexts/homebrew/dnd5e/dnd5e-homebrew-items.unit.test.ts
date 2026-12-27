import * as fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import type { ItemDto } from '@backend/contexts/items/domain/item.repo';
import { getItemCatalog } from '@backend/contexts/items/infrastructure/srd-items';

import { errorToHttp } from '@shared/http/error-response';
import { CLASS_IDS, matchClassId } from '@shared/systems/dnd5e/class-match';
import { EDITIONS } from '@shared/systems/dnd5e/content/editions';
import { type ArmorClassSheet, sheetArmorClass } from '@shared/systems/dnd5e/sheet-armor-class';

import { HomebrewError } from '../domain/HomebrewError';
import type {
  EntryKind,
  HomebrewEntry,
  HomebrewEntryRepo,
  NewHomebrewEntry,
} from '../domain/homebrew-entry.repo';
import { HomebrewItems, ItemsWithHomebrew, toHomebrewItemDto } from './dnd5e-homebrew-items';

const OWNER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

/** In memory, with the database's own rules: owner only, unique active name, archive. */
class FakeRepo implements HomebrewEntryRepo {
  entries: HomebrewEntry[] = [];
  /** Who RLS lets read: the signed-in person. */
  constructor(public reader = OWNER) {}
  private next = 1;

  async listOwn(ownerId: string, system: string, type: 'item', { includeArchived = false } = {}) {
    return this.entries.filter(
      (e) =>
        e.ownerId === ownerId &&
        e.system === system &&
        e.type === type &&
        (includeArchived || !e.archivedAt),
    );
  }
  async findByIds(ids: string[]) {
    return this.entries.filter((e) => ids.includes(e.id) && e.ownerId === this.reader);
  }
  /** What a sheet carries, for a reader of that sheet (the database function decides who). */
  carried = new Map<string, string[]>();
  async findOnCharacter(characterId: string, ids: string[]) {
    const onSheet = this.carried.get(characterId) ?? [];
    return this.entries.filter((e) => ids.includes(e.id) && onSheet.includes(e.id));
  }
  private clash(ownerId: string, name: string, except?: string) {
    if (
      this.entries.some(
        (e) =>
          e.ownerId === ownerId &&
          !e.archivedAt &&
          e.id !== except &&
          e.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      throw new HomebrewError('homebrew_error_duplicate_name');
    }
  }
  async create(ownerId: string, entry: NewHomebrewEntry) {
    this.clash(ownerId, entry.name);
    const id = `00000000-0000-4000-8000-${String(this.next++).padStart(12, '0')}`;
    const row: HomebrewEntry = {
      id,
      ownerId,
      ...entry,
      schemaVersion: 1,
      createdAt: '2026-12-13T00:00:00Z',
      updatedAt: '2026-12-13T00:00:00Z',
      archivedAt: null,
    };
    this.entries.push(row);
    return row;
  }
  private clock = 0;
  private active(ownerId: string, kind: EntryKind, id: string) {
    return this.entries.find(
      (e) =>
        e.id === id &&
        e.ownerId === ownerId &&
        e.system === kind.system &&
        e.type === kind.type &&
        !e.archivedAt,
    );
  }
  async update(
    ownerId: string,
    kind: EntryKind,
    id: string,
    changes: { name: string; data: unknown },
    expectedUpdatedAt?: string,
  ) {
    const row = this.active(ownerId, kind, id);
    // timestamptz: the same instant matches however it is written
    const stale =
      expectedUpdatedAt && Date.parse(row?.updatedAt ?? '') !== Date.parse(expectedUpdatedAt);
    if (!row || stale) return null;
    this.clash(ownerId, changes.name, id);
    this.clock += 1;
    Object.assign(row, changes, { updatedAt: `2026-12-14T00:00:0${this.clock}Z` });
    return row;
  }
  async archive(ownerId: string, kind: EntryKind, id: string) {
    const row = this.active(ownerId, kind, id);
    if (!row) return null;
    row.archivedAt = '2026-12-15T00:00:00Z';
    return row;
  }
}

const BLADE = {
  name: 'Moonblade',
  edition: '2024',
  category: 'weapon',
  description: 'Glows faintly.',
  weight: 3,
  weapon: {
    weaponCategory: 'martial',
    damage: { dice: '1d8', type: 'radiant' },
    versatile: '1d10',
    properties: ['F', 'V'],
  },
} as const;

describe('itens homebrew de D&D 5e', () => {
  let repo: FakeRepo;
  let items: HomebrewItems;
  beforeEach(() => {
    repo = new FakeRepo();
    items = new HomebrewItems(repo);
  });

  it('cria e devolve no formato de um item do SRD, com a chave homebrew', async () => {
    const item = await items.create(OWNER, BLADE);
    expect(item).toMatchObject({
      key: `dnd5e:homebrew:item:${item.id}`,
      edition: '2024',
      category: 'weapon',
      name: 'Moonblade',
      description: 'Glows faintly.',
      weight: 3,
      damage: { dice: '1d8', type: 'radiant' },
      versatile: '1d10',
      properties: ['F', 'V'],
      weaponCategory: 'martial',
      magic: false,
      // Its description's tags link to the SRD book of its edition, not to a `homebrew` source
      homebrew: { archived: false, rulesSource: 'srd-5.2' },
    });
    // The name has its own column; the data never repeats it
    expect(repo.entries[0]).toMatchObject({ system: 'dnd_5e', type: 'item', name: 'Moonblade' });
    expect(repo.entries[0].data).not.toHaveProperty('name');
    expect(item.homebrew).not.toHaveProperty('invalid');
  });

  it('recusa dados inválidos antes de chegar ao banco', async () => {
    await expect(
      items.create(OWNER, { ...BLADE, weapon: { ...BLADE.weapon, damage: { dice: '1d7' } } }),
    ).rejects.toThrow();
    expect(repo.entries).toHaveLength(0);
  });

  it('edita, e a lista mostra a mudança', async () => {
    const { id } = await items.create(OWNER, BLADE);
    const edited = await items.update(OWNER, id, { ...BLADE, name: 'Sunblade' });
    expect(edited.name).toBe('Sunblade');
    expect((await items.list(OWNER)).map((i) => i.name)).toEqual(['Sunblade']);
  });

  it('edição de uma versão velha não sobrescreve a mais nova', async () => {
    const created = await items.create(OWNER, BLADE);
    const loaded = created.homebrew!.updatedAt;
    // Another tab saves first
    await items.update(OWNER, created.id, { ...BLADE, name: 'Sunblade', updatedAt: loaded });
    await expect(
      items.update(OWNER, created.id, { ...BLADE, name: 'Starblade', updatedAt: loaded }),
    ).rejects.toMatchObject({ code: 'homebrew_error_stale' });
    expect((await items.list(OWNER)).map((i) => i.name)).toEqual(['Sunblade']);
  });

  it('versão de um item que não é seu responde not found, não stale', async () => {
    const { id, homebrew } = await items.create(OTHER, BLADE);
    await expect(
      items.update(OWNER, id, { ...BLADE, updatedAt: homebrew!.updatedAt }),
    ).rejects.toMatchObject({ code: 'homebrew_error_not_found' });
  });

  it('não edita nem arquiva o item de outra pessoa', async () => {
    const { id } = await items.create(OTHER, BLADE);
    await expect(items.update(OWNER, id, BLADE)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
    await expect(items.archive(OWNER, id)).rejects.toMatchObject({
      code: 'homebrew_error_not_found',
    });
  });

  it('mesmo se o banco deixasse ler o item de outra pessoa, editar responde not found', async () => {
    // A repo that shows every entry, as if RLS let it through: only the owner check is left
    const leaky = new FakeRepo(OTHER);
    const library = new HomebrewItems(leaky);
    const theirs = await library.create(OTHER, BLADE);
    const loaded = theirs.homebrew!.updatedAt;
    const { weaponKind: _, ...bladeWithoutKind } = { ...BLADE.weapon, weaponKind: undefined };
    for (const input of [
      { ...BLADE, name: 'Mine now', updatedAt: loaded },
      { ...BLADE, name: 'Mine now', updatedAt: '2026-01-01T00:00:00Z' },
      { ...BLADE, name: 'Mine now', weapon: bladeWithoutKind, updatedAt: loaded },
      { ...BLADE, name: 'Mine now', weapon: bladeWithoutKind, updatedAt: '2026-01-01T00:00:00Z' },
    ]) {
      await expect(library.update(OWNER, theirs.id, input)).rejects.toMatchObject({
        code: 'homebrew_error_not_found',
      });
    }
    expect(leaky.entries[0]).toMatchObject({ ownerId: OTHER, name: 'Moonblade' });
  });

  it('a mesma versão escrita de outro jeito não é conflito, com ou sem o tipo', async () => {
    const { id, homebrew } = await items.create(OWNER, BLADE);
    let version = homebrew!.updatedAt;
    // The kind present goes straight to the database; absent, the saved one is read first
    for (const weapon of [{ ...BLADE.weapon, weaponKind: 'melee' }, BLADE.weapon]) {
      const updatedAt = version.replace('Z', '.000+00:00');
      const edited = await items.update(OWNER, id, { ...BLADE, weapon, updatedAt });
      expect(edited).toMatchObject({ weaponKind: 'melee' });
      version = edited.homebrew!.updatedAt;
    }
  });

  it('nome repetido é conflito', async () => {
    await items.create(OWNER, BLADE);
    await expect(items.create(OWNER, { ...BLADE, name: 'MOONBLADE' })).rejects.toMatchObject({
      code: 'homebrew_error_duplicate_name',
    });
  });

  it('arquivar tira da lista, mas a ficha que usa continua achando o item', async () => {
    const { id, key } = await items.create(OWNER, BLADE);
    await items.archive(OWNER, id);
    expect(await items.list(OWNER)).toEqual([]);
    expect((await items.list(OWNER, true))[0].homebrew?.archived).toBe(true);
    const [found] = await items.findByKeys([key]);
    expect(found).toMatchObject({ name: 'Moonblade', homebrew: { archived: true } });
  });

  it('findByKeys só devolve o que a pessoa pode ler, e ignora chaves de outro tipo', async () => {
    const mine = await items.create(OWNER, BLADE);
    const theirs = await items.create(OTHER, { ...BLADE, name: 'Their blade' });
    const found = await items.findByKeys([
      theirs.key,
      'dnd5e:srd-5.1:item:dagger',
      mine.key,
      'dnd5e:homebrew:item:not-a-uuid',
    ]);
    expect(found.map((i) => i.key)).toEqual([mine.key]);
  });

  describe('corpo a corpo ou à distância', () => {
    const DART = {
      name: 'Star dart',
      edition: '2024',
      category: 'weapon',
      weapon: {
        weaponCategory: 'simple',
        weaponKind: 'ranged',
        damage: { dice: '1d4', type: 'piercing' },
        properties: ['F', 'T'],
        range: '20/60',
      },
    };
    /** What a tab opened before the field existed sends. */
    const { weaponKind: _, ...OLD_WEAPON } = DART.weapon;

    it('guarda a escolha e a devolve no item', async () => {
      expect(await items.create(OWNER, DART)).toMatchObject({ weaponKind: 'ranged' });
      expect(repo.entries[0].data).toMatchObject({ weapon: { weaponKind: 'ranged' } });
    });

    it('sem o campo, nada é gravado nem dito: quem lê decide pela regra de sempre', async () => {
      const old = await items.create(OWNER, { ...DART, weapon: OLD_WEAPON });
      expect(old).not.toHaveProperty('weaponKind');
      const edited = await items.update(OWNER, old.id, { ...DART, weapon: OLD_WEAPON, weight: 1 });
      expect(edited).not.toHaveProperty('weaponKind');
      expect(repo.entries[0].data).not.toHaveProperty('weapon.weaponKind');
    });

    it('uma aba antiga que edita o dardo não o transforma em arma corpo a corpo', async () => {
      const { id, homebrew } = await items.create(OWNER, DART);
      const edited = await items.update(OWNER, id, {
        ...DART,
        weapon: { ...OLD_WEAPON, damage: { dice: '1d6', type: 'piercing' } },
        updatedAt: homebrew!.updatedAt,
      });
      expect(edited).toMatchObject({ weaponKind: 'ranged', damage: { dice: '1d6' } });
    });

    /** What the route answers: a status the app understands, never an unexpected error (500). */
    const answer = (saving: Promise<unknown>) =>
      saving.then(
        () => ({ status: 200, body: {} }),
        (error: unknown) => errorToHttp(error),
      );
    const SWORD = {
      ...DART,
      weapon: { ...DART.weapon, weaponKind: 'melee', properties: ['F'], range: undefined },
    };

    it.each([
      ['Munição numa arma corpo a corpo', SWORD, { properties: ['F', 'A'], range: '80/320' }],
      ['o dardo sem Arremesso', DART, { properties: ['F'], range: undefined }],
      ['Versátil no dardo', DART, { properties: ['T', 'V'], versatile: '1d6' }],
    ])('aba antiga na versão atual, %s: pedido inválido (400)', async (_, saved, changed) => {
      const { id, homebrew } = await items.create(OWNER, saved);
      const weapon = { ...OLD_WEAPON, ...changed };
      for (const updatedAt of [homebrew!.updatedAt, undefined]) {
        expect(await answer(items.update(OWNER, id, { ...DART, weapon, updatedAt }))).toMatchObject(
          {
            status: 400,
            body: {
              error: 'common_error_invalid_request',
              issues: [{ path: 'weapon.properties' }],
            },
          },
        );
      }
      expect(repo.entries[0].data).toMatchObject({
        weapon: { weaponKind: saved.weapon.weaponKind },
      });
    });

    it('aba antiga com versão velha: desatualizada (409), com ou sem contradição', async () => {
      const bow = { ...OLD_WEAPON, properties: ['A'] };
      const created = await items.create(OWNER, { ...DART, weapon: bow });
      const loaded = created.homebrew!.updatedAt;
      // Another tab turns it into a melee dagger
      await items.update(OWNER, created.id, { ...SWORD, updatedAt: loaded });
      for (const weapon of [bow, OLD_WEAPON]) {
        const renamed = { ...DART, name: 'Moon bow', weapon, updatedAt: loaded };
        expect(await answer(items.update(OWNER, created.id, renamed))).toMatchObject({
          status: 409,
          body: { error: 'homebrew_error_stale' },
        });
      }
      expect(repo.entries[0]).toMatchObject({
        name: 'Star dart',
        data: { weapon: { weaponKind: 'melee' } },
      });
    });

    it('aba antiga numa arma já excluída: não encontrada, mesmo com contradição', async () => {
      const { id, homebrew } = await items.create(OWNER, SWORD);
      await items.archive(OWNER, id);
      const weapon = { ...OLD_WEAPON, properties: ['A'] };
      for (const updatedAt of [homebrew!.updatedAt, '2020-01-01T00:00:00+00:00']) {
        expect(await answer(items.update(OWNER, id, { ...DART, weapon, updatedAt }))).toMatchObject(
          { status: 404, body: { error: 'homebrew_error_not_found' } },
        );
      }
    });

    it('entrada que não passa no schema é pedido inválido também ao criar', async () => {
      const bad = { ...DART, weapon: { ...DART.weapon, properties: [] } };
      expect((await answer(items.create(OWNER, bad))).status).toBe(400);
    });

    it('o formulário de agora troca a escolha', async () => {
      const { id } = await items.create(OWNER, DART);
      const weapon = { ...DART.weapon, weaponKind: 'melee' };
      expect(await items.update(OWNER, id, { ...DART, weapon })).toMatchObject({
        weaponKind: 'melee',
      });
    });

    it('arma que vira item comum, e o item de outra pessoa, seguem como antes', async () => {
      const mine = await items.create(OWNER, DART);
      const gear = { name: 'Star dart', edition: '2024', category: 'gear' };
      expect(await items.update(OWNER, mine.id, gear)).not.toHaveProperty('weaponKind');
      const theirs = await items.create(OTHER, DART);
      await expect(
        items.update(OWNER, theirs.id, { ...DART, weapon: OLD_WEAPON }),
      ).rejects.toMatchObject({ code: 'homebrew_error_not_found' });
    });
  });

  describe('dados guardados que não passam no schema', () => {
    const stored = (data: unknown) =>
      toHomebrewItemDto({
        id: '00000000-0000-4000-8000-000000000009',
        ownerId: OWNER,
        system: 'dnd_5e',
        type: 'item',
        name: 'Old thing',
        data,
        schemaVersion: 1,
        createdAt: '',
        updatedAt: '',
        archivedAt: null,
      });
    const { name: _, ...BLADE_DATA } = BLADE;

    it('um campo estragado não leva os outros: o resto da arma continua lá', () => {
      const dto = stored({
        ...BLADE_DATA,
        weight: 'heavy',
        weapon: { ...BLADE.weapon, versatile: '1d7', properties: ['F', 'X', 'V'] },
      });
      expect(dto).toMatchObject({
        edition: '2024',
        category: 'weapon',
        description: 'Glows faintly.',
        weight: null,
        weaponCategory: 'martial',
        damage: { dice: '1d8', type: 'radiant' },
        versatile: null,
        properties: ['F', 'V'],
        homebrew: { invalid: true },
      });
    });

    it('categoria que não dá para ler, com parte de arma: continua arma, e salvar não a perde', () => {
      expect(stored({ ...BLADE_DATA, category: 'sword' })).toMatchObject({
        category: 'weapon',
        damage: { dice: '1d8', type: 'radiant' },
        homebrew: { invalid: true },
      });
    });

    it('tipo corpo a corpo ou à distância: fica o que dá para ler, some o que não dá', () => {
      const broken = (weaponKind: string) =>
        stored({ ...BLADE_DATA, weapon: { ...BLADE.weapon, weaponKind, versatile: '1d7' } });
      expect(broken('ranged')).toMatchObject({ weaponKind: 'ranged', homebrew: { invalid: true } });
      expect(broken('both')).not.toHaveProperty('weaponKind');
    });

    it('tipo de dano estragado não leva o dado junto', () => {
      const weapon = { ...BLADE.weapon, damage: { dice: '2d6', type: 'holy' } };
      expect(stored({ ...BLADE_DATA, weapon })).toMatchObject({
        damage: { dice: '2d6', type: 'slashing' },
        homebrew: { invalid: true },
      });
    });

    it('o que não é arma não ganha dados de arma', () => {
      expect(stored({ ...BLADE_DATA, category: 'gear' })).toMatchObject({
        category: 'gear',
        damage: null,
        properties: [],
        homebrew: { invalid: true },
      });
    });

    it.each([
      ['nada', null],
      ['uma lista', []],
      ['arma sem objeto', { edition: '2014', category: 'weapon', weapon: 'sword' }],
      ['dano sem objeto', { edition: '2014', category: 'weapon', weapon: { damage: 'lots' } }],
      ['propriedades sem lista', { edition: '1999', weapon: { properties: 'F' } }],
    ])('%s: ainda aparece, sem quebrar a ficha', (_, data) => {
      const dto = stored(data);
      expect(dto).toMatchObject({ name: 'Old thing', damage: null, properties: [] });
      expect(dto.homebrew?.invalid).toBe(true);
    });

    it('uma arma salva antes da regra de propriedades continua boa', () => {
      const dto = stored({ ...BLADE_DATA, weapon: { ...BLADE.weapon, properties: ['V', '2H'] } });
      expect(dto.homebrew?.invalid).toBeUndefined();
      expect(dto).toMatchObject({ properties: ['V', '2H'], versatile: '1d10' });
    });
  });
});

describe('SRD e homebrew numa busca só', () => {
  const dagger = { key: 'dnd5e:srd-5.1:item:dagger', name: 'Dagger' } as ItemDto;
  const srd = {
    find: (key: string) => (key === dagger.key ? dagger : null),
    findByKeys: (keys: string[]) => keys.flatMap((k) => (k === dagger.key ? [dagger] : [])),
  };

  it('mantém a ordem das chaves e pula as desconhecidas', async () => {
    const repo = new FakeRepo();
    const homebrew = new HomebrewItems(repo);
    const blade = await homebrew.create(OWNER, BLADE);
    const lookup = new ItemsWithHomebrew(srd, homebrew);
    const found = await lookup.findByKeys([blade.key, 'dnd5e:srd-5.1:item:nope', dagger.key]);
    expect(found.map((i) => i.name)).toEqual(['Moonblade', 'Dagger']);
    expect((await lookup.find(blade.key))?.name).toBe('Moonblade');
    expect((await lookup.find(dagger.key))?.name).toBe('Dagger');
  });

  it('não consulta o banco quando não há chave homebrew', async () => {
    let calls = 0;
    const count = async () => {
      calls += 1;
      return [];
    };
    const lookup = new ItemsWithHomebrew(srd, { findByKeys: count, findOnCharacter: count });
    await lookup.findByKeys([dagger.key]);
    await lookup.onCharacter('char-1').findByKeys([dagger.key]);
    expect(calls).toBe(0);
  });

  it('numa ficha, lê o homebrew que ela carrega, não a biblioteca de quem lê', async () => {
    // The GM reads a player's sheet: the player's library is not theirs, the sheet is
    const repo = new FakeRepo('gm-1');
    const homebrew = new HomebrewItems(repo);
    const blade = await new HomebrewItems(new FakeRepo()).create(OWNER, BLADE);
    repo.entries.push({
      id: blade.id,
      ownerId: OWNER,
      system: 'dnd_5e',
      type: 'item',
      name: 'Moonblade',
      data: { edition: '2024', category: 'gear' },
      schemaVersion: 1,
      createdAt: '',
      updatedAt: '',
      archivedAt: null,
    });
    repo.carried.set('char-1', [blade.id]);
    const library = new ItemsWithHomebrew(srd, homebrew);
    expect(await library.findByKeys([blade.key])).toEqual([]);
    const sheet = library.onCharacter('char-1');
    expect((await sheet.findByKeys([blade.key, dagger.key])).map((i) => i.name)).toEqual([
      'Moonblade',
      'Dagger',
    ]);
    expect((await sheet.find(blade.key))?.name).toBe('Moonblade');
    expect(await library.onCharacter('char-2').findByKeys([blade.key])).toEqual([]);
  });
});

describe('armadura e escudo homebrew', () => {
  const MAIL = {
    name: 'Star mail',
    edition: '2014',
    category: 'armor',
    weight: 40,
    armor: { type: 'heavy', ac: 16, magicBonus: 1, strength: 13, stealthDisadvantage: true },
  } as const;
  const BUCKLER = {
    name: 'Buckler',
    edition: '2024',
    category: 'shield',
    shield: { bonus: 1, magicBonus: 2 },
  } as const;
  const answer = (saving: Promise<unknown>) =>
    saving.then(
      () => ({ status: 200, body: {} }),
      (error: unknown) => errorToHttp(error),
    );

  let repo: FakeRepo;
  let items: HomebrewItems;
  beforeEach(() => {
    repo = new FakeRepo();
    items = new HomebrewItems(repo);
  });

  it('chega como uma armadura do SRD: CA, tipo, Força, furtividade e o bônus à parte', async () => {
    expect(await items.create(OWNER, MAIL)).toMatchObject({
      category: 'armor',
      ac: 16,
      armorType: 'heavy',
      strength: 13,
      stealthDisadvantage: true,
      acBonus: { value: 1 },
      weight: 40,
      damage: null,
      magic: false,
    });
    expect(await items.create(OWNER, BUCKLER)).toMatchObject({
      category: 'shield',
      ac: 1,
      armorType: 'shield',
      strength: null,
      stealthDisadvantage: false,
      acBonus: { value: 2 },
    });
  });

  it('sem bônus mágico, nada de bônus no item', async () => {
    const plain = await items.create(OWNER, { ...MAIL, armor: { type: 'light', ac: 12 } });
    expect(plain).not.toHaveProperty('acBonus');
    expect(plain).toMatchObject({ strength: null, stealthDisadvantage: false });
  });

  it('a armadura vira escudo e volta, pelo formulário de agora', async () => {
    const { id } = await items.create(OWNER, MAIL);
    expect(await items.update(OWNER, id, BUCKLER)).toMatchObject({ category: 'shield', ac: 1 });
    expect(await items.update(OWNER, id, MAIL)).toMatchObject({ category: 'armor', ac: 16 });
  });

  it.each([
    ['item comum', { name: 'Star mail', edition: '2014', category: 'gear' }],
    ['arma', BLADE],
  ])(
    'aba de antes das armaduras, que a mostra como item comum: salvar como %s é recusado',
    async (_, input) => {
      const { id, homebrew } = await items.create(OWNER, MAIL);
      for (const updatedAt of [homebrew!.updatedAt, undefined]) {
        expect(await answer(items.update(OWNER, id, { ...input, updatedAt }))).toEqual({
          status: 400,
          body: { error: 'homebrew_error_armor_category' },
        });
      }
      expect(repo.entries[0].data).toMatchObject({ category: 'armor', armor: MAIL.armor });
    },
  );

  it('essa aba numa versão velha ouve "desatualizada" primeiro', async () => {
    const created = await items.create(OWNER, MAIL);
    await items.update(OWNER, created.id, { ...MAIL, name: 'Sun mail' });
    const gear = { name: 'Star mail', edition: '2014', category: 'gear' };
    expect(
      await answer(
        items.update(OWNER, created.id, { ...gear, updatedAt: created.homebrew!.updatedAt }),
      ),
    ).toMatchObject({ status: 409, body: { error: 'homebrew_error_stale' } });
  });

  it('item comum e arma viram armadura', async () => {
    const coin = await items.create(OWNER, { name: 'Coin', edition: '2014', category: 'gear' });
    expect(await items.update(OWNER, coin.id, { ...MAIL, name: 'Coin' })).toMatchObject({
      category: 'armor',
    });
  });

  describe('estragada', () => {
    const stored = (data: unknown) =>
      toHomebrewItemDto({
        id: '00000000-0000-4000-8000-000000000010',
        ownerId: OWNER,
        system: 'dnd_5e',
        type: 'item',
        name: 'Star mail',
        data,
        schemaVersion: 1,
        createdAt: '',
        updatedAt: '',
        archivedAt: null,
      });
    const { name: _, ...DATA } = MAIL;

    it('continua armadura, sem inventar a CA que não dá para ler', () => {
      const dto = stored({ ...DATA, armor: { ...MAIL.armor, ac: 'dezesseis' } });
      expect(dto).toMatchObject({
        category: 'armor',
        armorType: 'heavy',
        ac: null,
        acBonus: { value: 1 },
        homebrew: { invalid: true },
      });
    });

    it('categoria ilegível com a parte de escudo: continua escudo', () => {
      expect(stored({ edition: '2024', category: 'buckler', shield: { bonus: 1 } })).toMatchObject({
        category: 'shield',
        armorType: 'shield',
        ac: 1,
        homebrew: { invalid: true },
      });
    });

    it('a categoria armadura sem a parte: armadura sem nada, marcada', () => {
      const dto = stored({ edition: '2014', category: 'armor' });
      expect(dto).toMatchObject({ category: 'armor', ac: null, homebrew: { invalid: true } });
      expect(dto).not.toHaveProperty('armorType');
    });
  });
});

describe('a armadura homebrew segue o mesmo cálculo que a do SRD', () => {
  const catalog = getItemCatalog();
  const books = (['srd-5.1', 'srd-5.2'] as const).flatMap((source) =>
    catalog
      .list('en')
      .filter((item) => item.key.startsWith(`dnd5e:${source}:`) && !item.magic && item.armorType),
  );
  /** The homebrew made with the same numbers as `book`. */
  const twin = (book: ItemDto): ItemDto =>
    toHomebrewItemDto({
      id: '00000000-0000-4000-8000-000000000011',
      ownerId: OWNER,
      system: 'dnd_5e',
      type: 'item',
      name: book.name,
      data:
        book.armorType === 'shield'
          ? { edition: book.edition, category: 'shield', shield: { bonus: book.ac } }
          : {
              edition: book.edition,
              category: 'armor',
              armor: {
                type: book.armorType,
                ac: book.ac,
                ...(book.strength && { strength: book.strength }),
                ...(book.stealthDisadvantage && { stealthDisadvantage: true }),
              },
            },
      schemaVersion: 1,
      createdAt: '',
      updatedAt: '',
      archivedAt: null,
    });

  it('as armaduras e o escudo dos dois livros têm gêmeas válidas', () => {
    // 12 armors and the shield, in each book
    expect(books).toHaveLength(26);
    for (const book of books) expect(twin(book).homebrew).not.toHaveProperty('invalid');
  });

  it('com qualquer classe, edição, nível, treino e atributos, a CA é a mesma', async () => {
    const score = fc.integer({ min: 1, max: 30 });
    const armor = fc.constantFrom(...books.filter(({ category }) => category === 'armor'));
    const shield = fc.constantFrom(...books.filter(({ category }) => category === 'shield'));
    const sheet = fc.record({
      ac: fc.integer({ min: 0, max: 40 }),
      acAutomatic: fc.boolean(),
      kind: fc.constantFrom('pc' as const, 'npc' as const),
      edition: fc.constantFrom(undefined, ...EDITIONS),
      level: fc.integer({ min: 1, max: 20 }),
      class: fc.constantFrom('', 'Monk/Wizard', ...CLASS_IDS),
      subclass: fc.constantFrom(undefined, 'draconic', 'Draconic Sorcery'),
      attributes: fc.record({ DEX: score, CON: score, WIS: score, CHA: score }),
      proficiencies: fc.constantFrom(
        undefined,
        { armor: { off: ['light', 'shield'] } },
        { armor: { added: ['light', 'medium', 'heavy', 'shield'] } },
      ),
    });
    const worn = fc.record({
      armor: fc.option(armor, { nil: undefined }),
      shield: fc.option(shield, { nil: undefined }),
    });
    await fc.assert(
      fc.property(sheet, worn, (fields, { armor: a, shield: s }) => {
        const classId = matchClassId(fields.class);
        const content = classId
          ? getClassCatalog().resources(fields.edition ?? '2014', classId)
          : null;
        const acOf = (make: (item: ItemDto) => ItemDto) =>
          sheetArmorClass(fields as ArmorClassSheet, {
            items: [a, s].flatMap((item) =>
              item ? [{ ref: item.id, equipped: true, item: make(item) }] : [],
            ),
            content,
          });
        expect(acOf(twin)).toEqual(acOf((item) => item));
      }),
      { numRuns: 300 },
    );
  });
});
