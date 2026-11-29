import { describe, expect, it } from 'vitest';

import { speciesDataSchema, speciesTextSchema, speciesTranslationSchema } from './species.schema';

const dwarf = {
  id: 'dwarf',
  size: ['medium'],
  speed: 25,
  darkvision: 60,
  abilityBonuses: { fixed: { CON: 2 } },
  languages: { fixed: ['common', 'dwarvish'] },
  traits: ['darkvision', 'stonecunning'],
  subraces: [
    { id: 'hill-dwarf', abilityBonuses: { fixed: { WIS: 1 } }, traits: ['dwarven-toughness'] },
  ],
};

describe('schema das espécies', () => {
  it('aceita uma raça de 2014 com sub-raça e uma espécie de 2024 sem idiomas', () => {
    expect(speciesDataSchema.safeParse(dwarf).success).toBe(true);
    expect(
      speciesDataSchema.safeParse({ id: 'human', size: ['small', 'medium'], speed: 30, traits: [] })
        .success,
    ).toBe(true);
  });

  it.each([
    ['tamanho desconhecido', { ...dwarf, size: ['big'] }],
    ['sem tamanho', { ...dwarf, size: [] }],
    ['traço com id inválido', { ...dwarf, traits: ['Dark Vision'] }],
    ['atributo desconhecido', { ...dwarf, abilityBonuses: { fixed: { LUK: 1 } } }],
    ['deslocamento quebrado', { ...dwarf, speed: 25.5 }],
  ])('recusa %s', (_, data) => {
    expect(speciesDataSchema.safeParse(data).success).toBe(false);
  });

  it('o texto pede nome e descrição de cada traço; a tradução pode faltar campo', () => {
    const trait = { name: 'Darkvision', description: '' };
    expect(
      speciesTextSchema.safeParse({ name: 'Dwarf', traits: { darkvision: trait } }).success,
    ).toBe(false);
    expect(
      speciesTranslationSchema.safeParse({ name: 'Anão', traits: { darkvision: { name: '' } } })
        .success,
    ).toBe(true);
  });
});
