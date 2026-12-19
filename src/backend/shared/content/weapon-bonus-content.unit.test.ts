import { describe, expect, it, vi } from 'vitest';

import {
  itemDataSchema,
  itemTextSchema,
  itemTranslationSchema,
} from '@shared/systems/dnd5e/content/item.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const sources = loadSources(
  'item',
  { data: itemDataSchema, text: itemTextSchema, translation: itemTranslationSchema },
  (value) => value,
);

// "You gain a +2 bonus to attack (rolls) and damage rolls made with…", in both SRDs
const BONUS = /\+(\d) bonus to attack(?: rolls)? and damage rolls made with/;

describe.each(sources)('bônus de arma mágica em $source', ({ data, texts }) => {
  const weapons = data.filter((item) => item.damage && item.rarity);

  it('há armas mágicas com bônus, com e sem sintonização', () => {
    const bonus = weapons.filter((item) => item.weaponBonus);
    expect(bonus.some((item) => item.attunement)).toBe(true);
    expect(bonus.some((item) => !item.attunement)).toBe(true);
  });

  it.each(weapons.map((item) => [item.id, item] as const))(
    '%s: o número é o que o texto do SRD diz',
    (id, item) => {
      const said = BONUS.exec(texts[id].description ?? '')?.[1];
      expect(item.weaponBonus).toBe(said ? Number(said) : undefined);
    },
  );
});
