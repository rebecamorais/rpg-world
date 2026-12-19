import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { generatedActionId, parseGeneratedActionId } from './action-ids';
import { type WeaponItem, generateActions, isProficientWith } from './generated-actions';
import { WEAPONS } from './weapon-bases';

const ATTRIBUTES = { STR: 16, DEX: 12, CON: 10, INT: 10, WIS: 10, CHA: 10 };
const NIMBLE = { ...ATTRIBUTES, STR: 10, DEX: 18 };

const weapon = (id: string, fields: Partial<WeaponItem> = {}): WeaponItem => ({
  key: `dnd5e:srd-5.1:item:${id}`,
  id,
  damage: { dice: '1d8', type: 'slashing' },
  versatile: null,
  properties: [],
  ...fields,
});

const DAGGER = weapon('dagger', {
  damage: { dice: '1d4', type: 'piercing' },
  properties: ['F', 'L', 'T'],
});
const LONGSWORD = weapon('longsword', { versatile: '1d10', properties: ['V'] });
const LONGBOW = weapon('longbow', {
  damage: { dice: '1d8', type: 'piercing' },
  properties: ['A', 'H', '2H'],
});
const HANDAXE = weapon('handaxe', {
  damage: { dice: '1d6', type: 'slashing' },
  properties: ['L', 'T'],
});
const DART = weapon('dart', { damage: { dice: '1d4', type: 'piercing' }, properties: ['F', 'T'] });

const forms = (item: WeaponItem, attributes = ATTRIBUTES, profs = ['simple', 'martial']) =>
  generateActions(item, { attributes, weaponProficiencies: profs });

describe('ids das ações geradas', () => {
  it('gen:<chave completa do item>:<forma>, ida e volta', () => {
    const id = generatedActionId('dnd5e:srd-5.1:item:dagger', 'thrown');
    expect(id).toBe('gen:dnd5e:srd-5.1:item:dagger:thrown');
    expect(parseGeneratedActionId(id)).toEqual({
      itemRef: 'dnd5e:srd-5.1:item:dagger',
      form: 'thrown',
    });
  });

  it('a adaga de 2014 e a de 2024 têm ids diferentes', () => {
    expect(generatedActionId('dnd5e:srd-5.1:item:dagger', 'melee')).not.toBe(
      generatedActionId('dnd5e:srd-5.2:item:dagger', 'melee'),
    );
  });

  it.each([
    'gen:dagger:melee',
    'gen:dnd5e:srd-5.1:item:dagger:swing',
    'dnd5e:srd-5.1:item:dagger:melee',
    'gen:dnd5e:srd-5.1:spell:fireball:melee',
    'gen:dnd5e:srd-5.1:item:Dagger:melee',
  ])('%s não é id de ação gerada', (id) => {
    expect(parseGeneratedActionId(id)).toBeNull();
  });
});

describe('tabela das armas', () => {
  it.each(['srd-5.1', 'srd-5.2'])('cobre toda arma com dano do %s', (source) => {
    const items = JSON.parse(
      readFileSync(path.join(process.cwd(), `content/dnd5e/${source}/items.json`), 'utf8'),
    ) as { id: string; category: string; damage?: unknown }[];
    const missing = items
      .filter((item) => item.category === 'weapon' && item.damage)
      .map((item) => item.id)
      .filter((id) => !WEAPONS[id]);
    expect(missing).toEqual([]);
  });

  it('a arma base de uma arma mágica está na tabela, com a mesma categoria', () => {
    for (const [id, entry] of Object.entries(WEAPONS)) {
      if (!entry.base) continue;
      expect(WEAPONS[entry.base], id).toMatchObject({ category: entry.category });
    }
  });
});

describe('geração das ações de uma arma', () => {
  it('espada longa: só corpo a corpo, com a linha do versátil', () => {
    expect(forms(LONGSWORD)).toEqual([
      {
        id: 'gen:dnd5e:srd-5.1:item:longsword:melee',
        itemRef: LONGSWORD.key,
        form: 'melee',
        proficient: true,
        attack: { v: 1, formula: '1d20 + PROF + STR', ability: 'STR' },
        damage: [
          { v: 1, formula: '1d8 + STR', type: 'slashing' },
          { v: 1, formula: '1d10 + STR', type: 'slashing', versatile: true },
        ],
        properties: ['V'],
      },
    ]);
  });

  it('acuidade usa o maior entre FOR e DES, com ability auto', () => {
    const [melee, thrown] = forms(DAGGER, NIMBLE);
    expect(melee.attack).toEqual({ v: 1, formula: '1d20 + PROF + DEX', ability: 'auto' });
    expect(melee.damage).toEqual([{ v: 1, formula: '1d4 + DEX', type: 'piercing' }]);
    expect(thrown.form).toBe('thrown');
    expect(thrown.attack.formula).toBe('1d20 + PROF + DEX');
    expect(forms(DAGGER)[0].attack.formula).toBe('1d20 + PROF + STR');
  });

  it('arremesso: a adaga tem corpo a corpo e arremesso; arma de arremesso sem acuidade usa FOR', () => {
    expect(forms(DAGGER).map((a) => a.id)).toEqual([
      'gen:dnd5e:srd-5.1:item:dagger:melee',
      'gen:dnd5e:srd-5.1:item:dagger:thrown',
    ]);
    const [, thrown] = forms(HANDAXE, NIMBLE);
    expect(thrown).toMatchObject({
      form: 'thrown',
      attack: { formula: '1d20 + PROF + STR', ability: 'STR' },
      damage: [{ formula: '1d6 + STR' }],
    });
  });

  it('o versátil não entra no arremesso', () => {
    const spear = weapon('spear', {
      damage: { dice: '1d6', type: 'piercing' },
      versatile: '1d8',
      properties: ['T', 'V'],
    });
    const [melee, thrown] = forms(spear);
    expect(melee.damage).toHaveLength(2);
    expect(thrown.damage).toEqual([{ v: 1, formula: '1d6 + STR', type: 'piercing' }]);
  });

  it('à distância: munição usa DES e só gera ranged', () => {
    expect(forms(LONGBOW)).toEqual([
      expect.objectContaining({
        id: 'gen:dnd5e:srd-5.1:item:longbow:ranged',
        form: 'ranged',
        attack: { v: 1, formula: '1d20 + PROF + DEX', ability: 'DEX' },
        damage: [{ v: 1, formula: '1d8 + DEX', type: 'piercing' }],
      }),
    ]);
  });

  it('o dardo é arma à distância sem munição: só ranged, com acuidade', () => {
    expect(forms(DART).map((a) => [a.form, a.attack.ability])).toEqual([['ranged', 'auto']]);
  });

  it('PROF só com proficiência na arma', () => {
    const [melee] = forms(LONGSWORD, ATTRIBUTES, ['simple']);
    expect(melee.proficient).toBe(false);
    expect(melee.attack.formula).toBe('1d20 + STR');
    expect(forms(LONGSWORD, ATTRIBUTES, ['longsword'])[0].proficient).toBe(true);
  });

  it('uma arma mágica vale pela proficiência na arma base', () => {
    const sunBlade = weapon('sun-blade', { properties: ['F', 'V'], versatile: '1d10' });
    expect(forms(sunBlade, ATTRIBUTES, ['longsword'])[0].proficient).toBe(true);
    expect(forms(sunBlade, ATTRIBUTES, ['simple'])[0].proficient).toBe(false);
  });

  it('item sem dano (rede, variante "+1 Weapon") não gera nada', () => {
    expect(forms(weapon('net', { damage: null, properties: ['S', 'T'] }))).toEqual([]);
  });

  it('mastery de 2024 vai junto, como lembrete', () => {
    const sap = weapon('longsword', { ...LONGSWORD, mastery: 'sap' });
    expect(forms(sap)[0].mastery).toBe('sap');
  });
});

describe('proficiência na arma', () => {
  it.each([
    [['simple'], 'dagger', ['F', 'L', 'T'], true],
    [['martial'], 'dagger', ['F', 'L', 'T'], false],
    [['martial'], 'rapier', ['F'], true],
    [['simple'], 'rapier', ['F'], false],
    [['martial-light'], 'scimitar', ['F', 'L'], true],
    [['martial-light'], 'rapier', ['F'], false],
    [['martial-finesse-light'], 'rapier', ['F'], true],
    [['martial-finesse-light'], 'longsword', ['V'], false],
    [['hand-crossbow'], 'hand-crossbow', ['A', 'L', 'LD'], true],
    [[], 'club', ['L'], false],
    [['simple', 'martial'], 'unknown-blade', [], false],
  ])('%j com %s: %s', (profs, id, properties, expected) => {
    expect(isProficientWith(id, properties, profs)).toBe(expected);
  });

  // A homebrew weapon isn't in the SRD table: its own category says which proficiency covers it
  it.each([
    [['simple'], 'simple', [], true],
    [['simple'], 'martial', [], false],
    [['martial'], 'martial', [], true],
    [['martial-light'], 'martial', ['L'], true],
    [['martial-light'], 'martial', ['F'], false],
    [[], 'simple', [], false],
  ] as const)('%j com uma arma homebrew %s %j: %s', (profs, category, properties, expected) => {
    const id = '3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b';
    expect(isProficientWith(id, [...properties], [...profs], category)).toBe(expected);
  });

  it('a categoria própria não muda uma arma do SRD', () => {
    expect(isProficientWith('rapier', ['F'], ['simple'], 'simple')).toBe(false);
  });

  it('a ação gerada de uma arma homebrew soma a proficiência pela categoria dela', () => {
    const blade = weapon('3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b', {
      key: 'dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b',
      weaponCategory: 'martial',
      properties: ['F'],
    });
    const [melee] = forms(blade, NIMBLE, ['martial']);
    expect(melee.id).toBe('gen:dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b:melee');
    expect(melee.proficient).toBe(true);
    expect(melee.attack.formula).toBe('1d20 + PROF + DEX');
    expect(forms(blade, NIMBLE, ['simple'])[0].attack.formula).toBe('1d20 + DEX');
  });
});

// SRD 5.1 Monk "Martial Arts": shortswords and simple melee weapons without Two-Handed or Heavy.
// SRD 5.2.1 Monk "Martial Arts": Simple melee weapons and Martial melee weapons with Light.
describe('Artes Marciais do monge: armas de monge usam o maior de FOR e DES', () => {
  const MONK = { ...ATTRIBUTES, STR: 10, DEX: 18 };
  const STRONG_MONK = { ...ATTRIBUTES, STR: 18, DEX: 10 };
  const QUARTERSTAFF = weapon('quarterstaff', { versatile: '1d8', properties: ['V'] });
  const SPEAR = weapon('spear', { versatile: '1d8', properties: ['T', 'V'] });
  const GREATCLUB = weapon('greatclub', { properties: ['2H'] });
  const FLAIL = weapon('flail');
  const homebrewLight = weapon('3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b', {
    key: 'dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b',
    weaponCategory: 'martial',
    properties: ['L'],
  });
  const monk = (item: WeaponItem, edition: '2014' | '2024' | null, attributes = MONK) =>
    generateActions(item, {
      attributes,
      weaponProficiencies: ['simple', 'martial'],
      martialArts: edition,
    });

  it.each(['2014', '2024'] as const)('%s: o bordão ataca e causa dano com DES', (edition) => {
    const [melee] = monk(QUARTERSTAFF, edition);
    expect(melee.attack).toEqual({ v: 1, formula: '1d20 + PROF + DEX', ability: 'auto' });
    expect(melee.damage.map((line) => line.formula)).toEqual(['1d8 + DEX', '1d8 + DEX']);
  });

  it.each(['2014', '2024'] as const)(
    '%s: a lança, corpo a corpo e arremessada, com DES',
    (edition) => {
      expect(monk(SPEAR, edition).map((a) => a.attack.formula)).toEqual([
        '1d20 + PROF + DEX',
        '1d20 + PROF + DEX',
      ]);
    },
  );

  it('um monge mais forte que ágil continua com FOR', () => {
    expect(monk(QUARTERSTAFF, '2024', STRONG_MONK)[0].attack.formula).toBe('1d20 + PROF + STR');
  });

  it.each([
    // Two-Handed is not a monk weapon in 2014; every simple melee weapon is one in 2024
    ['greatclub', '2014', 'STR'],
    ['greatclub', '2024', 'DEX'],
    // A martial melee weapon without Light is not a monk weapon
    ['flail', '2014', 'STR'],
    ['flail', '2024', 'STR'],
    // A martial melee weapon with Light is one only in 2024
    ['homebrew-light', '2014', 'STR'],
    ['homebrew-light', '2024', 'DEX'],
  ] as const)('%s em %s usa %s', (id, edition, ability) => {
    const item = { greatclub: GREATCLUB, flail: FLAIL, 'homebrew-light': homebrewLight }[id];
    expect(monk(item, edition)[0].attack.formula).toBe(`1d20 + PROF + ${ability}`);
  });

  it('sem Artes Marciais (outra classe), o bordão usa FOR', () => {
    expect(monk(QUARTERSTAFF, null)[0].attack).toEqual({
      v: 1,
      formula: '1d20 + PROF + STR',
      ability: 'STR',
    });
  });

  it('arma de monge mágica: DES e o bônus juntos', () => {
    const [melee] = monk(
      weapon('mace-of-smiting', { versatile: '1d10', properties: ['V'], weaponBonus: 1 }),
      '2024',
    );
    expect(melee.attack.formula).toBe('1d20 + PROF + DEX + 1');
    expect(melee.damage.map((line) => line.formula)).toEqual(['1d8 + DEX + 1', '1d10 + DEX + 1']);
  });
});

describe('bônus de arma mágica', () => {
  it('sem sintonização, entra no ataque e em cada linha de dano', () => {
    const [melee] = forms(
      weapon('mace-of-smiting', { versatile: '1d10', properties: ['V'], weaponBonus: 1 }),
    );
    expect(melee.attack.formula).toBe('1d20 + PROF + STR + 1');
    expect(melee.damage.map((line) => line.formula)).toEqual(['1d8 + STR + 1', '1d10 + STR + 1']);
    expect(melee).not.toHaveProperty('attunementBonus');
  });

  it('com sintonização, fica fora da conta e a ação diz qual é', () => {
    const [melee] = forms(weapon('sun-blade', { weaponBonus: 2, attunement: true }));
    expect(melee.attack.formula).not.toContain('+ 2');
    expect(melee.damage[0].formula).toBe('1d8 + STR');
    expect(melee.attunementBonus).toBe(2);
  });

  it('sintonização sem bônus não diz nada', () => {
    const [melee] = forms(weapon('mace-of-terror', { attunement: true }));
    expect(melee).not.toHaveProperty('attunementBonus');
  });
});
