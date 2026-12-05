import { describe, expect, it } from 'vitest';

import { itemDataSchema, itemTextSchema } from './item.schema';

const plate = {
  id: 'plate-armor',
  category: 'armor',
  value: 150000,
  weight: 65,
  ac: 18,
  strength: 15,
  stealthDisadvantage: true,
};

describe('schema dos itens', () => {
  it('aceita a Armadura de Placas', () => {
    expect(itemDataSchema.safeParse(plate).success).toBe(true);
  });

  it.each([
    ['id com maiúscula', { ...plate, id: 'Plate-Armor' }],
    ['categoria fora da lista', { ...plate, category: 'potion' }],
    ['valor negativo', { ...plate, value: -1 }],
    ['raridade fora da lista', { ...plate, rarity: 'very rare' }],
    ['sintonização falsa', { ...plate, attunement: false }],
    ['tipo de veneno fora da lista', { ...plate, poisonType: 'magic' }],
  ])('recusa %s', (_, data) => {
    expect(itemDataSchema.safeParse(data).success).toBe(false);
  });

  it('aceita raridade e sintonização de item mágico, e o tipo do veneno', () => {
    const potion = { id: 'potion-of-supreme-healing', category: 'gear', rarity: 'very-rare' };
    expect(itemDataSchema.safeParse(potion).success).toBe(true);
    expect(itemDataSchema.safeParse({ ...potion, attunement: true }).success).toBe(true);
    const poison = { id: 'malice', category: 'gear', value: 25000, poisonType: 'inhaled' };
    expect(itemDataSchema.safeParse(poison).success).toBe(true);
  });

  it('aceita cargas, com e sem recarga ao amanhecer', () => {
    const wand = {
      id: 'wand-of-magic-missiles',
      category: 'other',
      rarity: 'uncommon',
      charges: 7,
    };
    expect(itemDataSchema.safeParse(wand).success).toBe(true);
    for (const amount of ['1d6 + 1', '1d20', 3]) {
      const data = { ...wand, recharge: { at: 'dawn', amount } };
      expect(itemDataSchema.safeParse(data).success).toBe(true);
    }
    expect(itemDataSchema.safeParse({ ...wand, recharge: { at: 'dawn' } }).success).toBe(true);
  });

  it.each([
    ['carga zero', { charges: 0 }],
    ['carga fracionada', { charges: 1.5 }],
    ['recarga ao anoitecer', { charges: 3, recharge: { at: 'dusk' } }],
    ['recarga com tag do 5etools', { charges: 3, recharge: { at: 'dawn', amount: '{@dice 1d3}' } }],
  ])('recusa %s', (_, extra) => {
    const data = { id: 'wand', category: 'other', rarity: 'rare', ...extra };
    expect(itemDataSchema.safeParse(data).success).toBe(false);
  });

  it('aceita o que uma variante genérica aceita como base (appliesTo)', () => {
    const flameTongue = { id: 'flame-tongue', category: 'weapon', rarity: 'rare' };
    for (const appliesTo of [
      { kind: 'weapon' },
      { kind: 'weapon', except: ['net'] },
      { kind: 'weapon', only: ['longsword', 'scimitar'] },
      { kind: 'armor' },
      { kind: 'shield' },
      { kind: 'ammunition', only: ['arrow', 'arrows-20'] },
    ]) {
      expect(itemDataSchema.safeParse({ ...flameTongue, appliesTo }).success).toBe(true);
    }
  });

  it.each([
    ['tipo de base fora da lista', { kind: 'gear' }],
    ['lista vazia', { kind: 'weapon', only: [] }],
    ['id inválido', { kind: 'weapon', only: ['Longsword'] }],
    ['only e except juntos', { kind: 'weapon', only: ['longsword'], except: ['net'] }],
  ])('recusa appliesTo com %s', (_, appliesTo) => {
    const data = { id: 'flame-tongue', category: 'weapon', rarity: 'rare', appliesTo };
    expect(itemDataSchema.safeParse(data).success).toBe(false);
  });

  it('texto aceita a restrição de sintonização', () => {
    const text = { name: 'Staff of the Woodlands', attunementBy: 'by a druid' };
    expect(itemTextSchema.safeParse(text).success).toBe(true);
    expect(itemTextSchema.safeParse({ ...text, attunementBy: '' }).success).toBe(false);
  });

  it('texto exige nome, descrição é opcional', () => {
    expect(itemTextSchema.safeParse({ name: 'Rope' }).success).toBe(true);
    expect(itemTextSchema.safeParse({ name: '' }).success).toBe(false);
  });
});
