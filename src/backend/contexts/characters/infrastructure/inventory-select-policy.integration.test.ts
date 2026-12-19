import { execFileSync } from 'node:child_process';
import { beforeEach, describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import {
  addMember,
  bring,
  createCharacter,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

const admin = () => SupabaseFactory.createAdmin();
const rope = 'dnd5e:srd-5.2:item:rope';

const policyQual = () =>
  execFileSync(
    'docker',
    ['exec', '-i', 'supabase_db_rpg-world-test', 'psql', '-U', 'postgres', '-At'],
    {
      input:
        "SELECT qual FROM pg_policies WHERE tablename = 'inventory_items' AND policyname = 'inventory_items_select_readable_container';",
      encoding: 'utf8',
    },
  );

// The select policy says who reads an entry: whoever reads its container. The rule is written as a
// correlated EXISTS so it is planned per entry; these tests hold the access it gives.
describe('a leitura das entradas da mochila (Integration)', () => {
  it('a regra é uma subconsulta ligada à entrada, não a lista de todos os lugares', () => {
    const qual = policyQual();
    expect(qual).toMatch(/EXISTS/i);
    expect(qual).toContain('inventory_items.container_id');
    expect(qual).not.toMatch(/container_id\s*=\s*ANY|container_id\s+IN\s*\(/i);
  });

  describe('quem lê o quê', () => {
    let owner: Awaited<ReturnType<typeof createSignedInClient>>;
    let gm: typeof owner;
    let colleague: typeof owner;
    let stranger: typeof owner;
    let characterId: string;
    let partyChest: string;
    let seeded: { backpack: string; party: string };

    const idsRead = async (session: typeof owner) => {
      const { data, error } = await session.client.from('inventory_items').select('id');
      if (error) throw error;
      return data.map((row) => row.id).sort();
    };

    beforeEach(async () => {
      owner = await createSignedInClient('player');
      gm = await createSignedInClient('gm');
      colleague = await createSignedInClient('colleague');
      stranger = await createSignedInClient('stranger');
      characterId = await createCharacter(owner.userId, { name: 'Arani' });
      const partyId = await createParty(gm);
      await addMember(partyId, owner.userId, 'active');
      await addMember(partyId, colleague.userId, 'active');
      await bring(owner, partyId, characterId);

      const backpack = await admin()
        .from('containers')
        .select('id')
        .eq('character_id', characterId)
        .eq('kind', 'backpack')
        .single();
      const chest = await admin()
        .from('containers')
        .select('id')
        .eq('party_id', partyId)
        .eq('kind', 'party_chest')
        .single();
      partyChest = chest.data!.id;
      const mine = await admin()
        .from('inventory_items')
        .insert({ container_id: backpack.data!.id, item_ref: rope, quantity: 1 })
        .select('id')
        .single();
      const shared = await admin()
        .from('inventory_items')
        .insert({ container_id: partyChest, item_ref: rope, quantity: 1 })
        .select('id')
        .single();
      seeded = { backpack: mine.data!.id, party: shared.data!.id };
    });

    it('o dono lê a mochila e o baú da mesa; o mestre, os dois; o colega, o baú e a mochila que a mesa mostra; o estranho, nada', async () => {
      const both = [seeded.backpack, seeded.party].sort();
      expect(await idsRead(owner)).toEqual(both);
      expect(await idsRead(gm)).toEqual(both);
      expect(await idsRead(stranger)).toEqual([]);
      // A member reads the party chest; another member's backpack is not theirs to read
      const colleagueReads = await idsRead(colleague);
      expect(colleagueReads).toContain(seeded.party);
      expect(colleagueReads).not.toContain(seeded.backpack);
    });

    it('uma entrada de um lugar que a pessoa não lê não aparece nem por id', async () => {
      const { data, error } = await stranger.client
        .from('inventory_items')
        .select('id')
        .eq('id', seeded.backpack);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    });
  });
});
