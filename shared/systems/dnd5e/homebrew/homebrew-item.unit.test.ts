import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ITEM_KEY } from '@shared/content/content-key';
import { GENERATED_ACTION_ID } from '@shared/systems/dnd5e/actions/action-ids';

import {
  HOMEBREW_ITEM_NAME_MAX,
  homebrewItemInputSchema,
  homebrewItemKey,
  homebrewItemStoredSchema,
  parseHomebrewItemKey,
  salvageHomebrewItem,
  weaponPropertyConflicts,
} from './homebrew-item';

const ID = '3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b';

const longsword = {
  name: 'Moonblade',
  edition: '2024',
  category: 'weapon',
  weapon: {
    weaponCategory: 'martial',
    damage: { dice: '1d8', type: 'slashing' },
    versatile: '1d10',
    properties: ['V'],
  },
} as const;

describe('chave do item homebrew', () => {
  it('é uma chave de item do dnd5e, aceita pela mochila e pelas ações geradas', () => {
    const key = homebrewItemKey(ID);
    expect(key).toBe(`dnd5e:homebrew:item:${ID}`);
    expect(ITEM_KEY.test(key)).toBe(true);
    expect(GENERATED_ACTION_ID.test(`gen:${key}:melee`)).toBe(true);
    expect(parseHomebrewItemKey(key)).toBe(ID);
  });

  it('não confunde item do SRD, outro tipo ou id que não é uuid', () => {
    expect(parseHomebrewItemKey('dnd5e:srd-5.1:item:dagger')).toBeNull();
    expect(parseHomebrewItemKey(`dnd5e:homebrew:spell:${ID}`)).toBeNull();
    expect(parseHomebrewItemKey('dnd5e:homebrew:item:dagger')).toBeNull();
    expect(parseHomebrewItemKey(`dnd5e:homebrew:item:${ID.toUpperCase()}`)).toBeNull();
  });
});

describe('item homebrew', () => {
  it('aceita uma arma simples e limpa o nome', () => {
    const parsed = homebrewItemInputSchema.parse({ ...longsword, name: '  Moonblade  ' });
    expect(parsed.name).toBe('Moonblade');
    expect(parsed.weapon?.properties).toEqual(['V']);
  });

  it('aceita um item comum só com nome, edição e categoria', () => {
    const parsed = homebrewItemInputSchema.parse({
      name: 'Lucky coin',
      edition: '2014',
      category: 'gear',
    });
    expect(parsed).toEqual({ name: 'Lucky coin', edition: '2014', category: 'gear' });
  });

  it('recusa nome vazio ou longo demais', () => {
    expect(homebrewItemInputSchema.safeParse({ ...longsword, name: '   ' }).success).toBe(false);
    expect(
      homebrewItemInputSchema.safeParse({
        ...longsword,
        name: 'x'.repeat(HOMEBREW_ITEM_NAME_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it.each([['1d7'], ['0d6'], ['d6'], ['1d6+1'], ['100d6'], ['1d6; drop'], ['']])(
    'recusa o dado de dano %j',
    (dice) => {
      const input = {
        ...longsword,
        weapon: { ...longsword.weapon, damage: { dice, type: 'fire' } },
      };
      expect(homebrewItemInputSchema.safeParse(input).success).toBe(false);
    },
  );

  it.each([['1d4'], ['2d6'], ['1'], ['12d12']])('aceita o dado de dano %j', (dice) => {
    const input = { ...longsword, weapon: { ...longsword.weapon, damage: { dice, type: 'fire' } } };
    expect(homebrewItemInputSchema.safeParse(input).success).toBe(true);
  });

  it('recusa tipo de dano e propriedade desconhecidos', () => {
    const badType = {
      ...longsword,
      weapon: { ...longsword.weapon, damage: { dice: '1d8', type: 'sonic' } },
    };
    const badProperty = { ...longsword, weapon: { ...longsword.weapon, properties: ['V', 'X'] } };
    expect(homebrewItemInputSchema.safeParse(badType).success).toBe(false);
    expect(homebrewItemInputSchema.safeParse(badProperty).success).toBe(false);
  });

  it('versátil pede o dado de duas mãos, e o dado de duas mãos pede versátil', () => {
    const noDice = { ...longsword, weapon: { ...longsword.weapon, versatile: undefined } };
    const noProperty = { ...longsword, weapon: { ...longsword.weapon, properties: [] } };
    expect(homebrewItemInputSchema.safeParse(noDice).success).toBe(false);
    expect(homebrewItemInputSchema.safeParse(noProperty).success).toBe(false);
  });

  it('munição e arremesso pedem o alcance, curto até longo', () => {
    const bow = {
      name: 'Star bow',
      edition: '2014',
      category: 'weapon',
      weapon: {
        weaponCategory: 'martial',
        damage: { dice: '1d8', type: 'piercing' },
        properties: ['A', '2H'],
      },
    };
    expect(homebrewItemInputSchema.safeParse(bow).success).toBe(false);
    expect(
      homebrewItemInputSchema.safeParse({ ...bow, weapon: { ...bow.weapon, range: '600/150' } })
        .success,
    ).toBe(false);
    expect(
      homebrewItemInputSchema.safeParse({ ...bow, weapon: { ...bow.weapon, range: '150/600' } })
        .success,
    ).toBe(true);
  });

  it('recusa alcance sem Munição nem Arremesso, em vez de guardar algo que nada usa', () => {
    const sword = {
      name: 'Long reach',
      edition: '2024',
      category: 'weapon',
      weapon: {
        weaponCategory: 'martial',
        damage: { dice: '1d8', type: 'slashing' },
        properties: ['F'],
        range: '20/60',
      },
    };
    const result = homebrewItemInputSchema.safeParse(sword);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ['weapon', 'range'] });
  });

  it('arma precisa dos dados de arma, e item comum não os tem', () => {
    const { weapon: _, ...withoutWeapon } = longsword;
    expect(homebrewItemInputSchema.safeParse(withoutWeapon).success).toBe(false);
    expect(homebrewItemInputSchema.safeParse({ ...longsword, category: 'gear' }).success).toBe(
      false,
    );
  });

  it('recusa campos que o schema não conhece (nada de fórmula ou script)', () => {
    expect(homebrewItemInputSchema.safeParse({ ...longsword, formula: '1d20' }).success).toBe(
      false,
    );
    expect(
      homebrewItemInputSchema.safeParse({
        ...longsword,
        weapon: { ...longsword.weapon, onHit: 'alert(1)' },
      }).success,
    ).toBe(false);
  });
});

describe('propriedades que não combinam', () => {
  const weaponWith = (properties: string[]) => ({
    ...longsword,
    weapon: {
      ...longsword.weapon,
      properties,
      versatile: properties.includes('V') ? '1d10' : undefined,
      range: properties.some((code) => code === 'A' || code === 'T') ? '20/60' : undefined,
    },
  });

  it.each([
    ['two-handed-versatile', ['2H', 'V']],
    ['heavy-light', ['H', 'L']],
    ['ammunition-thrown', ['A', 'T']],
    // Without the kind, Ammunition makes it ranged, as it always did
    ['ranged-versatile', ['A', 'V']],
    ['ranged-reach', ['A', 'R']],
    ['loading-alone', ['LD']],
  ])('%s: recusada ao salvar, e a já salva continua lida', (id, properties) => {
    const result = homebrewItemInputSchema.safeParse(weaponWith(properties));
    expect(result.error?.issues).toMatchObject([{ path: ['weapon', 'properties'], message: id }]);
    expect(homebrewItemStoredSchema.safeParse(weaponWith(properties)).success).toBe(true);
  });

  it.each([[['F', 'L', 'T']], [['A', '2H', 'H', 'LD']], [['A', 'L', 'LD']], [['T', 'V']], [[]]])(
    'aceita %j',
    (properties) => {
      expect(homebrewItemInputSchema.safeParse(weaponWith(properties)).success).toBe(true);
    },
  );

  it.each(['srd-5.1', 'srd-5.2'])('nenhuma arma do %s quebra uma regra', (source) => {
    const items = JSON.parse(
      readFileSync(join(process.cwd(), `content/dnd5e/${source}/items.json`), 'utf8'),
    ) as { id: string; category: string; properties?: string[]; appliesTo?: unknown }[];
    // A variant ("+1 Weapon", the 5.2 Oathbow) takes its properties from the weapon it is made from
    const weapons = items.filter((item) => item.category === 'weapon' && !item.appliesTo);
    expect(weapons.length).toBeGreaterThan(30);
    expect(
      weapons.filter(
        ({ id, properties }) =>
          weaponPropertyConflicts({ id, properties: properties ?? [] }).length,
      ),
    ).toEqual([]);
  });

  describe('pelo tipo escolhido, corpo a corpo ou à distância', () => {
    const kindWith = (weaponKind: string, properties: string[]) => {
      const { weapon, ...item } = weaponWith(properties);
      return { ...item, weapon: { ...weapon, weaponKind } };
    };

    it.each([
      ['ranged-versatile', 'ranged', ['T', 'V']],
      ['ranged-reach', 'ranged', ['T', 'R']],
      ['ranged-alone', 'ranged', ['F']],
      ['melee-ammunition', 'melee', ['A']],
    ])('%s: recusada ao salvar, e a já salva continua lida', (id, kind, properties) => {
      const result = homebrewItemInputSchema.safeParse(kindWith(kind, properties));
      expect(result.error?.issues).toMatchObject([{ path: ['weapon', 'properties'], message: id }]);
      expect(homebrewItemStoredSchema.safeParse(kindWith(kind, properties)).success).toBe(true);
    });

    it.each([
      ['ranged', ['F', 'T']],
      ['ranged', ['T', 'S']],
      ['ranged', ['A', '2H', 'H', 'LD']],
      ['melee', ['F', 'L', 'T']],
      ['melee', ['T', 'V']],
      ['melee', ['H', 'R', '2H']],
      ['melee', []],
    ])('aceita %s com %j, e guarda a escolha', (kind, properties) => {
      const parsed = homebrewItemInputSchema.safeParse(kindWith(kind, properties));
      expect(parsed.data?.weapon?.weaponKind).toBe(kind);
    });

    it('o dardo pede o alcance, como toda arma de Arremesso', () => {
      const { weapon, ...item } = kindWith('ranged', ['F', 'T']);
      const result = homebrewItemInputSchema.safeParse({
        ...item,
        weapon: { ...weapon, range: undefined },
      });
      expect(result.error?.issues).toMatchObject([
        { path: ['weapon', 'range'], message: 'range-required' },
      ]);
    });

    it('sem o campo continua sem o campo: ler e validar não escolhem por ninguém', () => {
      for (const schema of [homebrewItemInputSchema, homebrewItemStoredSchema]) {
        expect(schema.parse(weaponWith(['F', 'T'])).weapon).not.toHaveProperty('weaponKind');
      }
    });

    it('recusa um tipo que não existe', () => {
      expect(homebrewItemInputSchema.safeParse(kindWith('thrown', ['T'])).success).toBe(false);
      expect(homebrewItemStoredSchema.safeParse(kindWith('thrown', ['T'])).success).toBe(false);
    });
  });

  it('recusa alcance normal zero', () => {
    const bow = weaponWith(['A']);
    const zero = { ...bow, weapon: { ...bow.weapon, range: '0/60' } };
    expect(homebrewItemInputSchema.safeParse(zero).error?.issues).toMatchObject([
      { path: ['weapon', 'range'], message: 'range-zero' },
    ]);
  });
});

describe('a fonte `homebrew` da chave', () => {
  it('nunca é o nome de uma fonte de conteúdo em arquivo', () => {
    // `dnd5e:homebrew:item:<uuid>` só é inequívoca se nenhum livro se chamar `homebrew`
    const sources = readdirSync(join(process.cwd(), 'content/dnd5e'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources).not.toContain('homebrew');
  });
});

describe('armadura e escudo homebrew', () => {
  const mail = {
    name: 'Star mail',
    edition: '2014',
    category: 'armor',
    armor: { type: 'medium', ac: 14 },
  } as const;
  const buckler = {
    name: 'Buckler',
    edition: '2024',
    category: 'shield',
    shield: { bonus: 1 },
  } as const;
  const valid = (input: unknown) => homebrewItemInputSchema.safeParse(input).success;
  const withArmor = (armor: object) => ({ ...mail, armor: { ...mail.armor, ...armor } });

  it('aceita a armadura com o mínimo e com tudo', () => {
    expect(valid(mail)).toBe(true);
    const full = withArmor({ magicBonus: 2, strength: 15, stealthDisadvantage: true });
    expect(homebrewItemInputSchema.parse(full).armor).toEqual(full.armor);
    expect(valid(buckler)).toBe(true);
    expect(valid({ ...buckler, shield: { bonus: 2, magicBonus: 1 } })).toBe(true);
  });

  it.each([
    ['tipo inventado', { type: 'mithral' }],
    ['escudo como tipo', { type: 'shield' }],
    ['CA zero', { ac: 0 }],
    ['CA acima de 30', { ac: 31 }],
    ['CA quebrada', { ac: 14.5 }],
    ['CA como texto', { ac: '14' }],
    ['bônus mágico zero', { magicBonus: 0 }],
    ['bônus mágico acima de 10', { magicBonus: 11 }],
    ['bônus mágico negativo', { magicBonus: -1 }],
    ['Força zero', { strength: 0 }],
    ['Força acima de 30', { strength: 31 }],
    ['limite de Destreza próprio', { dexterityMax: 3 }],
    ['campo que não existe', { formula: '10 + DEX' }],
  ])('recusa armadura com %s', (_, armor) => {
    expect(valid(withArmor(armor))).toBe(false);
    expect(homebrewItemStoredSchema.safeParse(withArmor(armor)).success).toBe(false);
  });

  it.each([
    ['bônus zero', { bonus: 0 }],
    ['bônus acima de 10', { bonus: 11 }],
    ['sem bônus', {}],
    ['Força, que escudo não tem', { bonus: 2, strength: 13 }],
    ['furtividade, que escudo não tem', { bonus: 2, stealthDisadvantage: true }],
    ['tipo de armadura', { bonus: 2, type: 'light' }],
  ])('recusa escudo com %s', (_, shield) => {
    expect(valid({ ...buckler, shield })).toBe(false);
  });

  it('cada categoria tem a sua parte e nenhuma outra', () => {
    const { armor: _, ...bare } = mail;
    expect(homebrewItemInputSchema.safeParse(bare).error?.issues).toMatchObject([
      { path: ['armor'] },
    ]);
    expect(valid({ ...mail, category: 'shield' })).toBe(false);
    expect(valid({ ...mail, category: 'gear' })).toBe(false);
    expect(valid({ ...mail, shield: { bonus: 2 } })).toBe(false);
    expect(valid({ ...buckler, armor: mail.armor })).toBe(false);
    expect(valid({ ...longsword, armor: mail.armor })).toBe(false);
    expect(valid({ name: 'Coin', edition: '2014', category: 'gear', shield: { bonus: 1 } })).toBe(
      false,
    );
  });

  describe('dado estragado (gravado sem passar pelo app)', () => {
    it('a armadura continua armadura, com o que dá para ler', () => {
      const raw = { ...mail, category: 'armour', armor: { type: 'medium', ac: 'catorze' } };
      expect(salvageHomebrewItem(raw)).toEqual({
        name: 'Star mail',
        edition: '2014',
        category: 'armor',
        armor: { type: 'medium' },
      });
    });

    it('o escudo continua escudo, e a categoria legível vence a parte que sobra', () => {
      expect(salvageHomebrewItem({ ...buckler, category: 7 })).toMatchObject({
        category: 'shield',
        shield: { bonus: 1 },
      });
      expect(
        salvageHomebrewItem({ ...buckler, shield: 'x', armor: { type: 'heavy', ac: 18 } }),
      ).toEqual({ name: 'Buckler', edition: '2024', category: 'shield' });
    });

    it('item comum com uma parte de armadura perdida continua item comum', () => {
      expect(
        salvageHomebrewItem({ name: 'Coin', edition: '2014', category: 'gear', armor: {} }),
      ).toEqual({ name: 'Coin', edition: '2014', category: 'gear' });
    });
  });
});
