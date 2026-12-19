import { describe, expect, it } from 'vitest';

import { type CarriedStack, actionsOnSheet, itemActions } from './action-lifecycle';
import { resolveAttackFormula, withAttackAbility } from './effective-attack';
import type { WeaponItem } from './generated-actions';
import type { SavedAction } from './saved-actions';

const ATTRIBUTES = { STR: 16, DEX: 12, CON: 10, INT: 10, WIS: 10, CHA: 10 };
const NIMBLE = { ...ATTRIBUTES, STR: 8, DEX: 18 };
const DAGGER_KEY = 'dnd5e:srd-5.1:item:dagger';
const LONGBOW_KEY = 'dnd5e:srd-5.1:item:longbow';
const GONE_KEY = 'dnd5e:srd-5.1:item:gone';

const DAGGER: WeaponItem = {
  key: DAGGER_KEY,
  id: 'dagger',
  damage: { dice: '1d4', type: 'piercing' },
  versatile: null,
  properties: ['F', 'L', 'T'],
};
const LONGBOW: WeaponItem = {
  key: LONGBOW_KEY,
  id: 'longbow',
  damage: { dice: '1d8', type: 'piercing' },
  versatile: null,
  properties: ['A', 'H', '2H'],
};
const CATALOG = new Map([
  [DAGGER_KEY, DAGGER],
  [LONGBOW_KEY, LONGBOW],
]);

const poisoned: SavedAction = {
  id: '0b8f6a52-3c1d-4e7a-8d2b-5a9c7e1f4b30',
  name: 'Adaga envenenada',
  itemRef: DAGGER_KEY,
  replaces: `gen:${DAGGER_KEY}:melee`,
  attack: { v: 1, formula: '1d20 + PROF + DEX' },
  damage: [{ v: 1, formula: '1d4 + DEX + 1d6', type: 'piercing' }],
};
const sneak: SavedAction = {
  id: '1c9a7b63-4d2e-4f8b-9e3c-6b0d8f2a5c41',
  name: 'Adaga com Ataque Furtivo',
  itemRef: DAGGER_KEY,
  damage: [{ v: 1, formula: '1d4 + DEX + 2d6', type: 'piercing' }],
};
const unarmed: SavedAction = {
  id: '2d0b8c74-5e3f-4a9c-8f4d-7c1e9a3b6d52',
  name: 'Ataque desarmado',
  attack: { v: 1, formula: '1d20 + PROF + STR' },
};

const stack = (ref: string, equipped: boolean): CarriedStack => ({ ref, equipped });

const sheet = (
  stacks: CarriedStack[],
  saved: SavedAction[] = [],
  hidden: string[] = [],
  attributes = ATTRIBUTES,
) =>
  actionsOnSheet({
    stacks,
    catalog: (ref) => CATALOG.get(ref) ?? null,
    saved,
    hidden,
    attributes,
    weaponProficiencies: ['simple', 'martial'],
  });

const battleIds = (result: ReturnType<typeof sheet>) => result.battle.map((a) => a.id);

// Desenho de rolagens, seção 6, tabela "Ciclo de vida": um teste por linha.
describe('ciclo de vida das ações', () => {
  it('a Batalha mostra as geradas das armas equipadas, menos as substituídas e ocultas, e as salvas', () => {
    const result = sheet(
      [stack(DAGGER_KEY, true)],
      [poisoned, sneak, unarmed],
      [`gen:${DAGGER_KEY}:thrown`],
    );
    expect(battleIds(result)).toEqual([poisoned.id, sneak.id, unarmed.id]);
    expect(result.orphans.map((o) => [o.action.id, o.reason])).toEqual([[unarmed.id, 'no-item']]);
  });

  it('item removido: as geradas somem, as salvas ficam em "ações sem item"', () => {
    const result = sheet([], [poisoned, sneak]);
    expect(battleIds(result)).toEqual([]);
    expect(result.orphans).toEqual([
      { action: poisoned, reason: 'not-carried' },
      { action: sneak, reason: 'not-carried' },
    ]);
  });

  it('desfazer a remoção: as geradas voltam com os mesmos ids e as salvas voltam à Batalha', () => {
    const before = battleIds(sheet([stack(DAGGER_KEY, true)], [sneak]));
    sheet([], [sneak]);
    const after = battleIds(sheet([stack(DAGGER_KEY, true)], [sneak]));
    expect(after).toEqual(before);
    expect(after).toEqual([`gen:${DAGGER_KEY}:melee`, `gen:${DAGGER_KEY}:thrown`, sneak.id]);
  });

  it('item desequipado: geradas e salvas saem da Batalha, sem virar "ações sem item"', () => {
    const result = sheet([stack(DAGGER_KEY, false)], [poisoned]);
    expect(battleIds(result)).toEqual([]);
    expect(result.orphans).toEqual([]);
  });

  it('movido para o baú da mesa ou outro personagem: as salvas ficam, fora da Batalha', () => {
    // The party chest and another character's containers are not this sheet's stacks
    const result = sheet([], [sneak]);
    expect(battleIds(result)).toEqual([]);
    expect(result.orphans).toEqual([{ action: sneak, reason: 'not-carried' }]);
    // Who receives it gets its own generated actions
    expect(battleIds(sheet([stack(DAGGER_KEY, true)]))).toEqual([
      `gen:${DAGGER_KEY}:melee`,
      `gen:${DAGGER_KEY}:thrown`,
    ]);
  });

  it('duplicar: as geradas são recalculadas da cópia (mesmos itens, mesmos ids)', () => {
    const original = sheet([stack(DAGGER_KEY, true)], [poisoned]);
    const copy = sheet([stack(DAGGER_KEY, true)], structuredClone([poisoned]));
    expect(copy).toEqual(original);
  });

  it('mesmo item em dois lugares: aparece uma vez se qualquer pilha estiver equipada', () => {
    const ids = battleIds(sheet([stack(DAGGER_KEY, false), stack(DAGGER_KEY, true)], [sneak]));
    expect(ids).toEqual([`gen:${DAGGER_KEY}:melee`, `gen:${DAGGER_KEY}:thrown`, sneak.id]);
  });

  it('itemRef que não existe mais no conteúdo: não gera nada; a salva fica, "item desconhecido"', () => {
    const lost = { ...sneak, itemRef: GONE_KEY };
    const result = sheet([stack(GONE_KEY, true)], [lost]);
    expect(battleIds(result)).toEqual([]);
    expect(result.orphans).toEqual([{ action: lost, reason: 'unknown-item' }]);
  });

  it('replaces apontando para uma gerada que não existe mais: a salva vale como ação própria', () => {
    const stale = { ...poisoned, replaces: `gen:${DAGGER_KEY}:ranged` };
    expect(battleIds(sheet([stack(DAGGER_KEY, true)], [stale]))).toEqual([
      `gen:${DAGGER_KEY}:melee`,
      `gen:${DAGGER_KEY}:thrown`,
      stale.id,
    ]);
  });
});

describe('arma homebrew que o autor troca de corpo a corpo para à distância', () => {
  const KEY = 'dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b';
  const battle = (
    weaponKind: 'melee' | 'ranged',
    saved: SavedAction[] = [],
    hidden: string[] = [],
  ) => {
    const item: WeaponItem = {
      key: KEY,
      id: '3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b',
      damage: { dice: '1d4', type: 'piercing' },
      versatile: null,
      properties: ['F', 'T'],
      weaponCategory: 'simple',
      weaponKind,
    };
    return actionsOnSheet({
      stacks: [stack(KEY, true)],
      catalog: () => item,
      saved,
      hidden,
      attributes: ATTRIBUTES,
      weaponProficiencies: ['simple'],
    });
  };
  const adjusted = { ...poisoned, itemRef: KEY, replaces: `gen:${KEY}:melee` };

  it('a ação salva no lugar de uma forma que sumiu continua na Batalha, ao lado da nova', () => {
    expect(battleIds(battle('melee', [adjusted]))).toEqual([`gen:${KEY}:thrown`, adjusted.id]);
    const after = battle('ranged', [adjusted]);
    expect(battleIds(after)).toEqual([`gen:${KEY}:ranged`, adjusted.id]);
    expect(after.orphans).toEqual([]);
  });

  it('a forma oculta que sumiu não esconde a nova, e continua oculta se o autor voltar atrás', () => {
    const hidden = [`gen:${KEY}:thrown`];
    expect(battleIds(battle('ranged', [], hidden))).toEqual([`gen:${KEY}:ranged`]);
    expect(battleIds(battle('melee', [], hidden))).toEqual([`gen:${KEY}:melee`]);
  });
});

describe('ações de um item na Mochila', () => {
  it('lista as geradas (com oculta e substituída marcadas) e as salvas ligadas', () => {
    const { generated, saved } = itemActions(DAGGER, {
      saved: [poisoned, sneak, unarmed],
      hidden: [`gen:${DAGGER_KEY}:thrown`],
      attributes: ATTRIBUTES,
      weaponProficiencies: ['simple'],
    });
    expect(generated.map((g) => [g.id, g.hidden, g.replacedBy])).toEqual([
      [`gen:${DAGGER_KEY}:melee`, false, poisoned.id],
      [`gen:${DAGGER_KEY}:thrown`, true, undefined],
    ]);
    expect(saved).toEqual([poisoned, sneak]);
  });
});

describe('a fórmula escrita manda (F13)', () => {
  it('gerada com ability auto usa o maior entre FOR e DES na hora', () => {
    const [melee] = itemActions(DAGGER, {
      saved: [],
      hidden: [],
      attributes: ATTRIBUTES,
      weaponProficiencies: ['simple'],
    }).generated;
    expect(resolveAttackFormula(melee, ATTRIBUTES)).toBe('1d20 + PROF + STR');
    expect(resolveAttackFormula(melee, NIMBLE)).toBe('1d20 + PROF + DEX');
  });

  it('salva: a fórmula como está escrita; o ability nunca entra', () => {
    const written = {
      ...poisoned,
      attack: { v: 1 as const, formula: '1d20 + STR', ability: 'DEX' as const },
    };
    expect(resolveAttackFormula(written, NIMBLE)).toBe('1d20 + STR');
    const auto = {
      ...poisoned,
      attack: { v: 1 as const, formula: '1d20 + STR', ability: 'auto' as const },
    };
    expect(resolveAttackFormula(auto, NIMBLE)).toBe('1d20 + STR');
  });

  it('o seletor FOR/DES troca a tag dentro do texto, à vista', () => {
    expect(withAttackAbility('1d20 + PROF + STR + 1', 'DEX')).toBe('1d20 + PROF + DEX + 1');
    expect(withAttackAbility('1d4 + STR', 'DEX')).toBe('1d4 + DEX');
    expect(withAttackAbility('1d20 + PROF', 'DEX')).toBe('1d20 + PROF');
    // A formula the engine refuses is left as typed
    expect(withAttackAbility('1d20 + FOO', 'DEX')).toBe('1d20 + FOO');
  });
});
