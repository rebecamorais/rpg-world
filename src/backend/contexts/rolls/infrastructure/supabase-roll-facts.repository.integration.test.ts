import { describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { createCharacter } from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { SupabaseCharacterRepository } from '../../characters/infrastructure/repositories/supabase-character.repository';
import { SupabaseRollFactsRepository } from './supabase-roll-facts.repository';

const admin = () => SupabaseFactory.createAdmin();
const item = (id: string) => `dnd5e:srd-5.1:item:${id}`;

// Actions name an item by its key alone (`gen:<key>:<form>`): a stack whose base was chosen
// (AC-M, inventory_items.base_item_ref) must never stand in for the item with no base
describe('os itens da ficha para rolar (Integration)', () => {
  it('só as pilhas sem base entram; a com base escolhida fica fora', async () => {
    const player = await createSignedInClient('facts-player');
    const characterId = await createCharacter(player.userId, { name: 'Arani' });
    const { data: bag, error } = await admin()
      .from('containers')
      .select('id')
      .eq('character_id', characterId)
      .eq('kind', 'backpack')
      .single();
    if (error) throw error;
    const rows = [
      { item_ref: item('dagger'), base_item_ref: null, equipped: true },
      { item_ref: item('1-armor'), base_item_ref: item('chain-mail'), equipped: true },
      { item_ref: item('1-armor'), base_item_ref: null, equipped: false },
    ].map((row) => ({ ...row, container_id: bag.id, quantity: 1 }));
    const inserted = await admin().from('inventory_items').insert(rows);
    if (inserted.error) throw inserted.error;

    const facts = new SupabaseRollFactsRepository(
      player.client,
      new SupabaseCharacterRepository(player.client),
    );
    const { stacks } = await facts.load({ actorId: player.userId, characterId });
    expect(stacks.map(({ ref, equipped }) => [ref, equipped]).sort()).toEqual([
      [item('1-armor'), false],
      [item('dagger'), true],
    ]);
  });
});
