import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { WEAPONS, assumedWeaponKind, weaponKindIsGuess, weaponKindOf } from './weapon-bases';

interface BookItem {
  id: string;
  category: string;
  damage?: { dice: string };
  properties?: string[];
  rarity?: string;
  appliesTo?: { only?: string[] };
}

const weaponsOf = (source: string): BookItem[] =>
  (
    JSON.parse(
      readFileSync(path.join(process.cwd(), `content/dnd5e/${source}/items.json`), 'utf8'),
    ) as BookItem[]
  ).filter(({ category }) => category === 'weapon');

/** The four groups of the Weapons table in both books: SRD 5.1 (pp. 65-66) and SRD 5.2.1 (p. 91). */
const BOTH = {
  'simple melee':
    'club dagger greatclub handaxe javelin light-hammer mace quarterstaff sickle spear',
  'simple ranged': 'dart light-crossbow shortbow sling',
  'martial melee':
    'battleaxe flail glaive greataxe greatsword halberd lance longsword maul morningstar pike ' +
    'rapier scimitar shortsword trident war-pick warhammer whip',
  'martial ranged': 'blowgun hand-crossbow heavy-crossbow longbow',
};
const ONLY_IN: Record<string, Record<string, string>> = {
  'srd-5.1': { 'martial ranged': 'net' },
  'srd-5.2': { 'martial ranged': 'musket pistol' },
};

describe.each(['srd-5.1', 'srd-5.2'])('armas do %s', (source) => {
  const weapons = weaponsOf(source);

  it('cada arma comum está no grupo da tabela do livro, e nenhuma sobra', () => {
    const book = Object.entries(BOTH).map(([group, ids]) => [
      group,
      `${ids} ${ONLY_IN[source][group] ?? ''}`.trim().split(' ').sort(),
    ]);
    const mundane = weapons.filter(({ rarity }) => !rarity).map(({ id }) => id);
    const inGroup = (group: string) =>
      mundane.filter((id) => `${WEAPONS[id]?.category} ${WEAPONS[id]?.kind}` === group).sort();
    expect(Object.keys(BOTH).map((group) => [group, inGroup(group)])).toEqual(book);
    expect(book.flatMap(([, ids]) => ids)).toHaveLength(mundane.length);
  });

  it('toda arma mágica com dano está na tabela e é como a arma de que é feita', () => {
    const magic = weapons.filter(({ rarity, damage }) => rarity && damage);
    expect(magic.length).toBeGreaterThan(20);
    const mundane = new Map(weapons.map((weapon) => [weapon.id, weapon]));
    for (const { id, damage } of magic) {
      const { base, ...entry } = WEAPONS[id];
      expect(WEAPONS[base!], id).toEqual(entry);
      // The same dice as its base: the base is the right one, not only one of the same group
      expect(damage!.dice, id).toBe(mundane.get(base!)!.damage!.dice);
    }
  });

  it('a variante que deixa a arma em aberto não tem dano, e as armas que aceita têm tipo', () => {
    const open = weapons.filter(({ appliesTo }) => appliesTo);
    expect(open.length).toBeGreaterThan(10);
    for (const { id, damage, appliesTo } of open) {
      expect(damage, id).toBeUndefined();
      for (const base of appliesTo!.only ?? []) {
        expect(WEAPONS[base], `${id}: ${base}`).toBeDefined();
        // Open in one book and made from one weapon in the other (the Oathbow): the kind agrees
        if (WEAPONS[id]) expect(WEAPONS[base].kind, id).toBe(WEAPONS[id].kind);
      }
    }
  });
});

describe('corpo a corpo ou à distância', () => {
  it('a tabela do livro vale mais que o campo e que as propriedades', () => {
    expect(weaponKindOf({ id: 'dart', properties: ['F', 'T'], weaponKind: 'melee' })).toBe(
      'ranged',
    );
    expect(weaponKindOf({ id: 'dagger', properties: ['A'], weaponKind: 'ranged' })).toBe('melee');
  });

  it.each(['melee', 'ranged'] as const)(
    'fora da tabela, vale o que o autor escolheu: %s',
    (kind) => {
      for (const properties of [[], ['A'], ['F', 'T']]) {
        expect(weaponKindOf({ id: 'mine', properties, weaponKind: kind })).toBe(kind);
        expect(weaponKindOf({ properties, weaponKind: kind })).toBe(kind);
      }
    },
  );

  it.each([
    [['A', '2H'], 'ranged', false],
    [['A', 'T'], 'ranged', false],
    [['F', 'T'], 'melee', true],
    [['T'], 'melee', true],
    [['V'], 'melee', false],
    [[], 'melee', false],
  ] as const)('sem o campo, %j conta como %s (palpite: %s)', (properties, kind, guess) => {
    expect(weaponKindOf({ id: 'mine', properties })).toBe(kind);
    expect(weaponKindOf({ properties, weaponKind: null })).toBe(kind);
    expect(assumedWeaponKind(properties)).toBe(kind);
    expect(weaponKindIsGuess(properties)).toBe(guess);
  });
});
