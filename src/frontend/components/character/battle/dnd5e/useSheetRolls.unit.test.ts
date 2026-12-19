import { describe, expect, it } from 'vitest';

import type { InventoryItem } from '@frontend/hooks/useInventory';

import type { ItemDto } from '@backend/contexts/items/domain/item.repo';

import { actionStacks } from './useSheetRolls';

const DAGGER = 'dnd5e:srd-5.1:item:dagger';
const PLUS1 = 'dnd5e:srd-5.1:item:1-armor';
const entry = (id: string, ref: string, base: string | null, equipped: boolean): InventoryItem => ({
  id,
  containerId: 'bag',
  ref,
  base,
  quantity: 1,
  equipped,
  item: { key: ref, id: ref.slice(ref.lastIndexOf(':') + 1), name: id } as ItemDto,
});

describe('a mochila como as ações a veem', () => {
  it('a pilha com base escolhida não entra: nem como pilha, nem como item da ação', () => {
    const { stacks, byRef } = actionStacks([
      entry('made', PLUS1, 'dnd5e:srd-5.1:item:chain-mail', true),
      entry('plain', PLUS1, null, false),
      entry('dagger', DAGGER, null, true),
    ]);
    expect(stacks).toEqual([
      { ref: PLUS1, equipped: false },
      { ref: DAGGER, equipped: true },
    ]);
    expect(byRef.get(PLUS1)?.name).toBe('plain');
    expect([...byRef.keys()]).toEqual([PLUS1, DAGGER]);
  });

  it('só com base: nada', () => {
    const { stacks, byRef } = actionStacks([
      entry('made', PLUS1, 'dnd5e:srd-5.1:item:chain-mail', true),
    ]);
    expect(stacks).toEqual([]);
    expect(byRef.size).toBe(0);
  });
});
