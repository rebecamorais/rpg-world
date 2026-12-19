import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { jsonRequest, routeContext } from '../../../test/helpers/mock-api';
import {
  addMember,
  addParticipant,
  bring,
  createCharacter,
  createEncounter,
  createNpc,
  createParty,
} from '../../../test/helpers/parties';
import { untilNotified, waitFor } from '../../../test/helpers/realtime';
import { createSignedInClient } from '../../../test/helpers/signed-in-client';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

// The suite shares modules across files (`isolate: false`): a route loaded by an earlier file
// keeps that file's `cookies` mock, so the route is loaded fresh, bound to this file's mock
let cookies: (typeof import('next/headers'))['cookies'];
let POST: (typeof import('./route'))['POST'];
let GET: (typeof import('./route'))['GET'];
let REVEAL: (typeof import('../parties/[partyId]/rolls/reveal/route'))['POST'];
beforeAll(async () => {
  vi.resetModules();
  ({ cookies } = await import('next/headers'));
  ({ POST, GET } = await import('./route'));
  ({ POST: REVEAL } = await import('../parties/[partyId]/rolls/reveal/route'));
});
type Message = { event: string; payload: Record<string, unknown> };
type Body = {
  characterId?: string;
  target: string;
  what: string;
  mode?: string;
  hidden?: boolean;
  requestId?: string;
};

const admin = () => SupabaseFactory.createAdmin();

/** Calls the real route as `session`: the mocked `cookies()` hands the route that session's jar. */
async function rollAs(session: Session, body: Body) {
  vi.mocked(cookies).mockResolvedValue(session.cookies as never);
  const res = await POST(
    jsonRequest('/api/rolls', 'POST', { mode: 'normal', ...body }),
    routeContext(),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** Asks to show a party the total of a hidden roll. */
async function revealAs(session: Session, partyId: string, receipt: string) {
  vi.mocked(cookies).mockResolvedValue(session.cookies as never);
  const res = await REVEAL(
    jsonRequest(`/api/parties/${partyId}/rolls/reveal`, 'POST', { receipt }),
    routeContext({ partyId }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** Looks for the lost answer of `session`'s own request. */
async function recallAs(session: Session, requestId: string) {
  vi.mocked(cookies).mockResolvedValue(session.cookies as never);
  const res = await GET(jsonRequest(`/api/rolls?requestId=${requestId}`, 'GET'), routeContext());
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** Subscribes `client` to `party:<id>` as the app will, collecting `roll` events. */
async function listenToRolls(client: SupabaseClient, partyId: string, ms = 20000) {
  const deadline = Date.now() + ms;
  for (;;) {
    await client.realtime.setAuth();
    const rolls: Message[] = [];
    const channel = client
      .channel(`party:${partyId}`, { config: { private: true } })
      .on('broadcast', { event: 'roll' }, (m) => rolls.push(m as unknown as Message));
    const status = await new Promise<string>((resolve) => channel.subscribe((s) => resolve(s)));
    if (status === 'SUBSCRIBED' || Date.now() >= deadline) return { status, rolls, channel };
    await client.removeChannel(channel);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

// Rolls design, section 7: who may roll which character, where. Every row of the table is one
// case here, against the real database (RLS on the reads) and the real Realtime channel.
describe('POST /api/rolls (Integration)', () => {
  let gm: Session;
  let player: Session;
  let partyId: string;
  let heroId: string;
  const sessions: Session[] = [];

  beforeEach(async () => {
    gm = await createSignedInClient('gm');
    player = await createSignedInClient('player');
    sessions.push(gm, player);
    partyId = await createParty(gm);
    await addMember(partyId, player.userId, 'active');
    heroId = await createCharacter(player.userId, { name: 'Arani' });
  });

  afterEach(async () => {
    await Promise.all(sessions.splice(0).map((s) => s.client.removeAllChannels()));
  });

  const party = () => `party:${partyId}`;

  it('pedido repetido: rola e publica uma vez; a resposta perdida só volta a quem rolou', async () => {
    await bring(player, partyId, heroId);
    const { status, rolls } = await listenToRolls(gm.client, partyId);
    expect(status).toBe('SUBSCRIBED');
    const requestId = crypto.randomUUID();
    const asked = { characterId: heroId, target: party(), what: 'skill:stealth', requestId };
    const first = await rollAs(player, asked);
    const again = await rollAs(player, asked);
    expect(again).toEqual(first);
    expect(await recallAs(player, requestId)).toEqual(first);
    expect(await recallAs(gm, requestId)).toMatchObject({
      status: 404,
      body: { error: 'roll_error_not_held' },
    });

    // Events keep their order: a second one of the first roll would be before this one
    const later = await rollAs(player, { ...asked, requestId: crypto.randomUUID() });
    await waitFor(rolls, 2);
    expect(rolls.map((m) => m.payload.rollId)).toEqual([first.body.rollId, later.body.rollId]);
    expect(rolls[0].payload.requestId).toBe(requestId);
  });

  describe('autorização (§7)', () => {
    it('dono, para si: rola, sem publicar', async () => {
      const { status, body } = await rollAs(player, {
        characterId: heroId,
        target: 'self',
        what: 'skill:stealth',
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ characterId: heroId, target: 'self', published: false });
    });

    // Someone who doesn't read the sheet (RLS) gets 404, as if it didn't exist (plan, decision 6)
    it('a ficha de outra pessoa, para si, sem ser mestre dela: 404', async () => {
      const stranger = await createSignedInClient('stranger');
      sessions.push(stranger);
      const { status, body } = await rollAs(stranger, {
        characterId: heroId,
        target: 'self',
        what: 'check:DEX',
      });
      expect(status).toBe(404);
      expect(body.error).toBe('roll_error_character_not_found');
    });

    it('colega de mesa, com a ficha de outro jogador trazida: 404 (não lê a ficha), para si e na mesa', async () => {
      const colleague = await createSignedInClient('colleague');
      sessions.push(colleague);
      await addMember(partyId, colleague.userId, 'active');
      await bring(player, partyId, heroId);
      const toSelf = await rollAs(colleague, {
        characterId: heroId,
        target: 'self',
        what: 'check:DEX',
      });
      const inParty = await rollAs(colleague, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect([toSelf.status, inParty.status]).toEqual([404, 404]);
    });

    it('ficha que não existe (ou que a pessoa não lê): 404', async () => {
      const { status, body } = await rollAs(player, {
        characterId: crypto.randomUUID(),
        target: 'self',
        what: 'check:DEX',
      });
      expect(status).toBe(404);
      expect(body.error).toBe('roll_error_character_not_found');
    });

    it('mestre, para si, com a ficha trazida à mesa dele: rola', async () => {
      await bring(player, partyId, heroId);
      const { status } = await rollAs(gm, {
        characterId: heroId,
        target: 'self',
        what: 'check:DEX',
      });
      expect(status).toBe(200);
    });

    it('dono membro ativo, ficha trazida, na mesa: rola e publica', async () => {
      await bring(player, partyId, heroId);
      const { status, body } = await rollAs(player, {
        characterId: heroId,
        target: party(),
        what: 'save:WIS',
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ target: party(), hidden: false, published: true });
    });

    it('dono membro ativo, ficha não trazida: 403', async () => {
      const { status } = await rollAs(player, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect(status).toBe(403);
    });

    it('dono que não é membro ativo (pedido pendente): 403', async () => {
      const asking = await createSignedInClient('asking');
      sessions.push(asking);
      await addMember(partyId, asking.userId, 'requested');
      const own = await createCharacter(asking.userId, { name: 'Bru' });
      const { status } = await rollAs(asking, {
        characterId: own,
        target: party(),
        what: 'initiative',
      });
      expect(status).toBe(403);
    });

    it('mestre, com a ficha de um jogador trazida à mesa: rola', async () => {
      await bring(player, partyId, heroId);
      const { status, body } = await rollAs(gm, {
        characterId: heroId,
        target: party(),
        what: 'skill:perception',
      });
      expect(status).toBe(200);
      expect(body.actorId).toBe(gm.userId);
    });

    it('mestre, com o próprio NPC: rola', async () => {
      const goblin = await createNpc(gm.userId);
      const { status } = await rollAs(gm, {
        characterId: goblin,
        target: party(),
        what: 'check:STR',
      });
      expect(status).toBe(200);
    });

    // The player can't read the GM's NPC (RLS): it doesn't exist for them, 404 (plan, decision 6)
    it('jogador com o NPC do mestre: 404', async () => {
      const goblin = await createNpc(gm.userId);
      const { status } = await rollAs(player, {
        characterId: goblin,
        target: party(),
        what: 'check:STR',
      });
      expect(status).toBe(404);
    });

    // The GM of X doesn't read a sheet brought only to Y (RLS), so 404; the GM of Y reads it, 403 in X
    it('mestre da mesa X com a ficha trazida só à mesa Y: recusado', async () => {
      const otherGm = await createSignedInClient('other-gm');
      sessions.push(otherGm);
      const otherParty = await createParty(otherGm, 'Outra Mesa');
      await addMember(otherParty, player.userId, 'active');
      await bring(player, otherParty, heroId);
      const { status } = await rollAs(gm, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect(status).toBe(404);
      // And the GM of Y, rolling in X where they are nobody
      const inX = await rollAs(otherGm, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect(inX.status).toBe(403);
    });

    it('fórmula livre sem ficha: para si, na mesa pelo membro e pelo mestre; quem é de fora, 403', async () => {
      const outsider = await createSignedInClient('outsider');
      sessions.push(outsider);
      expect((await rollAs(outsider, { target: 'self', what: 'free:2d6 + 3' })).status).toBe(200);
      expect((await rollAs(player, { target: party(), what: 'free:1d20' })).status).toBe(200);
      expect((await rollAs(gm, { target: party(), what: 'free:1d20' })).status).toBe(200);
      expect((await rollAs(outsider, { target: party(), what: 'free:1d20' })).status).toBe(403);
    });

    it('membro que saiu da mesa: 403', async () => {
      await bring(player, partyId, heroId);
      const { error } = await admin()
        .from('party_members')
        .delete()
        .eq('party_id', partyId)
        .eq('user_id', player.userId);
      expect(error).toBeNull();
      const { status } = await rollAs(player, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect(status).toBe(403);
      expect((await rollAs(player, { target: party(), what: 'free:1d20' })).status).toBe(403);
    });

    // Taken off the party, the sheet is no longer the GM's to read: 404 for the GM
    it('personagem retirado da mesa: recusado para o dono (403) e para o mestre (404)', async () => {
      await bring(player, partyId, heroId);
      const { error } = await admin()
        .from('party_characters')
        .delete()
        .eq('party_id', partyId)
        .eq('character_id', heroId);
      expect(error).toBeNull();
      const asOwner = await rollAs(player, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
      });
      expect(asOwner.status).toBe(403);
      const asGm = await rollAs(gm, { characterId: heroId, target: party(), what: 'check:DEX' });
      expect(asGm.status).toBe(404);
    });
  });

  describe('rolagem escondida', () => {
    it('jogador pedindo escondida: 403 hidden_forbidden, na mesa e para si', async () => {
      await bring(player, partyId, heroId);
      const inParty = await rollAs(player, {
        characterId: heroId,
        target: party(),
        what: 'check:DEX',
        hidden: true,
      });
      expect(inParty.status).toBe(403);
      expect(inParty.body.error).toBe('roll_error_hidden_forbidden');
      const toSelf = await rollAs(gm, { target: 'self', what: 'free:1d20', hidden: true });
      expect(toSelf.status).toBe(403);
      expect(toSelf.body.error).toBe('roll_error_hidden_forbidden');
    });

    it('mestre na mesa: rola, responde só a ele e nada passa no canal', async () => {
      const asPlayer = await listenToRolls(player.client, partyId);
      expect(asPlayer.status).toBe('SUBSCRIBED');
      // A public roll first, so the channel is known to deliver before checking the silence
      await untilNotified(asPlayer.rolls, async () => {
        await rollAs(gm, { target: party(), what: 'free:1d20' });
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      asPlayer.rolls.length = 0;

      const goblin = await createNpc(gm.userId);
      const { status, body } = await rollAs(gm, {
        characterId: goblin,
        target: party(),
        what: 'check:DEX',
        hidden: true,
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ hidden: true, published: false });
      expect(await waitFor(asPlayer.rolls, 1, 2000)).toBe(0);
    });

    it('revelar: a mesa recebe só o total; repetir manda o mesmo', async () => {
      const asPlayer = await listenToRolls(player.client, partyId);
      expect(asPlayer.status).toBe('SUBSCRIBED');
      const goblin = await createNpc(gm.userId);
      const asked = { characterId: goblin, target: party(), what: 'skill:stealth', hidden: true };
      const { body } = await rollAs(gm, asked);
      const { token } = body.receipt as { token: string };

      await untilNotified(asPlayer.rolls, async () => {
        const revealed = await revealAs(gm, partyId, token);
        expect(revealed).toEqual({ status: 200, body: { published: true } });
      });
      // Realtime adds an `id` of its own to the message
      for (const { payload } of asPlayer.rolls) {
        const { id: _, ...sent } = payload;
        expect(sent).toEqual({
          rollId: body.rollId,
          revealed: true,
          displayTotal: body.displayTotal,
        });
      }
    });

    it('recibo na mão de um jogador, em outra mesa, ou de quem deixou de ser mestre: 403', async () => {
      const asked = { target: party(), what: 'free:1d20', hidden: true };
      const { token } = (await rollAs(gm, asked)).body.receipt as { token: string };
      const refused = { status: 403, body: { error: 'roll_error_reveal_forbidden' } };
      expect(await revealAs(player, partyId, token)).toMatchObject(refused);
      expect(await revealAs(gm, await createParty(gm), token)).toMatchObject(refused);

      const { error } = await admin()
        .from('parties')
        .update({ gm_id: null } as never)
        .eq('id', partyId);
      expect(error).toBeNull();
      expect(await revealAs(gm, partyId, token)).toMatchObject(refused);
    });

    it('total trocado no recibo: recusado', async () => {
      const asked = { target: party(), what: 'free:1d20', hidden: true };
      const { token } = (await rollAs(gm, asked)).body.receipt as { token: string };
      const [payload, signature] = token.split('.');
      const forged = Buffer.from(
        JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), total: 99 }),
      ).toString('base64url');
      expect(await revealAs(gm, partyId, `${forged}.${signature}`)).toMatchObject({
        status: 400,
        body: { error: 'roll_error_receipt_invalid' },
      });
    });
  });

  describe('evento público × resposta privada', () => {
    it('a condição vira aviso só na resposta; o evento da mesa não tem avisos nem alvo', async () => {
      await bring(player, partyId, heroId);
      await createEncounter(gm, partyId);
      const participant = await addParticipant(gm, partyId, heroId, 'player');
      const { error } = await gm.client.rpc('set_participant_conditions', {
        p_party_id: partyId,
        p_participant_id: participant,
        p_conditions: [{ key: 'dnd5e:srd-5.1:condition:poisoned' }] as never,
      });
      expect(error).toBeNull();

      const asGm = await listenToRolls(gm.client, partyId);
      expect(asGm.status).toBe('SUBSCRIBED');
      let response: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asGm.rolls, async () => {
        response = await rollAs(player, {
          characterId: heroId,
          target: party(),
          what: 'check:DEX',
        });
      });

      expect(response!.status).toBe(200);
      expect(response!.body.warnings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'condition-not-applied',
            condition: 'dnd5e:srd-5.1:condition:poisoned',
          }),
        ]),
      );
      const event = asGm.rolls.find((m) => m.payload.rollId === response!.body.rollId);
      expect(event).toBeDefined();
      expect(event!.payload).not.toHaveProperty('warnings');
      expect(event!.payload).not.toHaveProperty('target');
      expect(event!.payload).not.toHaveProperty('hidden');
      expect(event!.payload).not.toHaveProperty('published');
      expect(event!.payload).toMatchObject({
        actorId: player.userId,
        characterId: heroId,
        what: 'check:DEX',
        total: response!.body.total,
      });
    });

    it('NPC do mestre em público: a mesa ouve a rolagem sem o id da ficha', async () => {
      const goblin = await createNpc(gm.userId);
      const asPlayer = await listenToRolls(player.client, partyId);
      expect(asPlayer.status).toBe('SUBSCRIBED');
      let response: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asPlayer.rolls, async () => {
        response = await rollAs(gm, { characterId: goblin, target: party(), what: 'check:DEX' });
      });

      expect(response!.status).toBe(200);
      expect(response!.body).toMatchObject({ characterId: goblin, published: true });
      const event = asPlayer.rolls.find((m) => m.payload.rollId === response!.body.rollId);
      expect(event).toBeDefined();
      expect(event!.payload).toMatchObject({ actorId: gm.userId, characterId: null });
    });
  });

  describe('ações (#366)', () => {
    const DAGGER = 'dnd5e:srd-5.1:item:dagger';
    const attack = `action:gen:${DAGGER}:melee:attack`;
    const damage = `action:gen:${DAGGER}:melee:damage:0`;

    /** Puts the item in the character's backpack, as the Backpack does. */
    async function carry(characterId: string, ref: string, equipped: boolean) {
      const { data: bag, error } = await admin()
        .from('containers')
        .select('id')
        .eq('character_id', characterId)
        .eq('kind', 'backpack')
        .single();
      if (error) throw error;
      const inserted = await admin()
        .from('inventory_items')
        .insert({ container_id: bag.id, item_ref: ref, quantity: 1, equipped });
      if (inserted.error) throw inserted.error;
    }

    it('acerto e dano de uma arma equipada, para si e na mesa; o evento leva o id, sem avisos', async () => {
      await carry(heroId, DAGGER, true);
      await bring(player, partyId, heroId);
      const toSelf = await rollAs(player, { characterId: heroId, target: 'self', what: attack });
      expect(toSelf.status).toBe(200);
      expect(toSelf.body).toMatchObject({ type: 'attack', what: attack, published: false });

      const asGm = await listenToRolls(gm.client, partyId);
      expect(asGm.status).toBe('SUBSCRIBED');
      let response: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asGm.rolls, async () => {
        response = await rollAs(player, {
          characterId: heroId,
          target: party(),
          what: damage,
          mode: 'critical',
        });
      });
      expect(response!.status).toBe(200);
      expect(response!.body).toMatchObject({ type: 'damage', mode: 'critical', published: true });
      const event = asGm.rolls.find((m) => m.payload.rollId === response!.body.rollId);
      expect(event!.payload).toMatchObject({ what: damage, type: 'damage' });
      expect(event!.payload).not.toHaveProperty('warnings');
      expect(event!.payload).not.toHaveProperty('label');
    });

    it('arma desequipada: 400 roll_error_item_not_equipped', async () => {
      await carry(heroId, DAGGER, false);
      const { status, body } = await rollAs(player, {
        characterId: heroId,
        target: 'self',
        what: attack,
      });
      expect(status).toBe(400);
      expect(body.error).toBe('roll_error_item_not_equipped');
    });

    it('o mestre rola a ação do NPC dele na mesa: a mesa não recebe o NPC nem a arma', async () => {
      const goblin = await createNpc(gm.userId);
      await carry(goblin, DAGGER, true);
      const asPlayer = await listenToRolls(player.client, partyId);
      expect(asPlayer.status).toBe('SUBSCRIBED');
      let response: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asPlayer.rolls, async () => {
        response = await rollAs(gm, { characterId: goblin, target: party(), what: attack });
      });

      expect(response!.status).toBe(200);
      expect(response!.body).toMatchObject({
        type: 'attack',
        what: attack,
        characterId: goblin,
        published: true,
      });
      const event = asPlayer.rolls.find((m) => m.payload.rollId === response!.body.rollId);
      expect(event!.payload).toMatchObject({
        actorId: gm.userId,
        characterId: null,
        type: 'attack',
        what: 'action:undisclosed:attack',
        total: response!.body.total,
      });
      expect(JSON.stringify(event!.payload)).not.toContain('dagger');
      expect(JSON.stringify(event!.payload)).not.toContain(goblin);
    });

    it('colega de mesa com a ação de outra ficha: 404', async () => {
      const colleague = await createSignedInClient('colleague');
      sessions.push(colleague);
      await addMember(partyId, colleague.userId, 'active');
      await carry(heroId, DAGGER, true);
      await bring(player, partyId, heroId);
      const { status } = await rollAs(colleague, {
        characterId: heroId,
        target: party(),
        what: attack,
      });
      expect(status).toBe(404);
    });

    it('ação salva: o evento leva o nome escrito na ficha; o cliente não manda rótulo', async () => {
      const saved = {
        id: crypto.randomUUID(),
        name: 'Golpe da Arani',
        itemRef: DAGGER,
        attack: { v: 1, formula: '1d20 + DEX + 2' },
      };
      const { data: row, error } = await admin()
        .from('characters')
        .select('system_data')
        .eq('id', heroId)
        .single();
      if (error) throw error;
      const updated = await admin()
        .from('characters')
        .update({
          system_data: { ...(row.system_data as Record<string, unknown>), actions: [saved] },
        })
        .eq('id', heroId);
      if (updated.error) throw updated.error;
      await carry(heroId, DAGGER, true);
      await bring(player, partyId, heroId);

      const asGm = await listenToRolls(gm.client, partyId);
      expect(asGm.status).toBe('SUBSCRIBED');
      const what = `action:${saved.id}:attack`;
      let response: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asGm.rolls, async () => {
        response = await rollAs(player, { characterId: heroId, target: party(), what });
      });
      expect(response!.status).toBe(200);
      const event = asGm.rolls.find((m) => m.payload.rollId === response!.body.rollId);
      expect(event!.payload).toMatchObject({ what, label: saved.name, itemRef: DAGGER });

      vi.mocked(cookies).mockResolvedValue(player.cookies as never);
      const forged = await POST(
        jsonRequest('/api/rolls', 'POST', {
          characterId: heroId,
          target: party(),
          what,
          mode: 'normal',
          label: 'Bola de fogo',
        }),
        routeContext(),
      );
      expect(forged.status).toBe(400);
    });

    it('arma homebrew: equipada rola; guardada diz que não está equipada; estragada diz por quê', async () => {
      const { HomebrewItems } =
        await import('@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items');
      const { SupabaseHomebrewEntryRepository } =
        await import('@backend/contexts/homebrew/infrastructure/supabase-homebrew-entry.repository');
      const items = new HomebrewItems(new SupabaseHomebrewEntryRepository(player.client));
      const weapon = {
        name: 'Moonblade',
        edition: '2014',
        category: 'weapon',
        weapon: {
          weaponCategory: 'martial',
          damage: { dice: '1d8', type: 'radiant' },
          properties: [],
        },
      };
      const { key, id } = await items.create(player.userId, weapon);
      const what = `action:gen:${key}:melee:attack`;
      const roll = () => rollAs(player, { characterId: heroId, target: 'self', what });

      expect(await roll()).toMatchObject({
        status: 400,
        body: { error: 'roll_error_unknown_roll' },
      });
      await carry(heroId, key, false);
      expect(await roll()).toMatchObject({
        status: 400,
        body: { error: 'roll_error_item_not_equipped' },
      });

      const equipped = await player.client
        .from('inventory_items')
        .update({ equipped: true })
        .eq('item_ref', key);
      expect(equipped.error).toBeNull();
      expect((await roll()).status).toBe(200);

      // Saved before the rule on properties (both hands and versatile): it keeps rolling
      const { name: _, ...data } = weapon;
      const save = async (changed: object) => {
        const { error } = await player.client
          .from('homebrew_entries')
          .update({ data: { ...data, weapon: { ...weapon.weapon, ...changed } } })
          .eq('id', id);
        expect(error).toBeNull();
      };
      await save({ properties: ['2H', 'V'], versatile: '1d10' });
      expect((await roll()).status).toBe(200);

      // Its author turns it from melee into ranged: the action a tab still shows is gone, and says so
      await save({ properties: ['T'], range: '20/60' });
      expect((await roll()).status).toBe(200);
      await items.update(player.userId, id, {
        ...weapon,
        weapon: { ...weapon.weapon, properties: ['T'], range: '20/60', weaponKind: 'ranged' },
      });
      expect(await roll()).toMatchObject({
        status: 400,
        body: { error: 'roll_error_unknown_roll' },
      });
      const ranged = `action:gen:${key}:ranged:attack`;
      expect(
        (await rollAs(player, { characterId: heroId, target: 'self', what: ranged })).status,
      ).toBe(200);

      // Written straight through the Data API, it no longer passes the schema: nothing rolls
      await save({ range: 'far' });
      expect(await roll()).toMatchObject({
        status: 400,
        body: { error: 'roll_error_item_data_invalid' },
      });
    });

    it('ação sem personagem: roll_error_character_required', async () => {
      const { status, body } = await rollAs(player, { target: 'self', what: attack });
      expect(status).toBe(400);
      expect(body.error).toBe('roll_error_character_required');
    });
  });

  describe('ataque de magia (#400)', () => {
    const FIRE_BOLT = 'dnd5e:srd-5.1:spell:fire-bolt';
    const attackOf = (key: string) => `spell:${key}:attack`;
    const WIZARD = {
      level: 5,
      attributes: { INT: 16 },
      system_data: { class: 'Wizard', edition: '2014' },
    };

    /** Puts the spell in the character's spellbook, as learning it does. */
    async function learn(characterId: string, ref: string, prepared = false) {
      const { error } = await admin()
        .from('character_spells')
        .insert({ character_id: characterId, spell_ref: ref, is_prepared: prepared });
      if (error) throw error;
    }

    /** A homebrew spell of `session`'s library, created as the Homebrew page does. */
    async function homebrewSpell(session: Session, more: Record<string, unknown> = {}) {
      const { HomebrewSpells } =
        await import('@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-spells');
      const { SupabaseHomebrewEntryRepository } =
        await import('@backend/contexts/homebrew/infrastructure/supabase-homebrew-entry.repository');
      const spells = new HomebrewSpells(new SupabaseHomebrewEntryRepository(session.client));
      const spell = await spells.create(session.userId, {
        name: 'Moonlit Bolt',
        edition: '2014',
        level: 1,
        school: 'evocation',
        classes: ['wizard'],
        components: ['V', 'S'],
        castingTime: 'action',
        castingValue: 1,
        rangeUnit: 'feet',
        rangeValue: 120,
        durationUnit: 'instantaneous',
        concentration: false,
        ritual: false,
        description: 'A bolt of moonlight.',
        ...more,
      });
      return { key: spell.id, uuid: spell.id.split(':').pop()!, spells };
    }

    let wizardId: string;
    beforeEach(async () => {
      wizardId = await createCharacter(player.userId, { name: 'Lyra', ...WIZARD });
    });

    it('dono, para si: 1d20 + INT + PROF pela ficha salva, com o nome da magia', async () => {
      await learn(wizardId, FIRE_BOLT);
      const { status, body } = await rollAs(player, {
        characterId: wizardId,
        target: 'self',
        what: attackOf(FIRE_BOLT),
      });
      expect(status).toBe(200);
      expect(body).toMatchObject({ type: 'attack', what: attackOf(FIRE_BOLT), label: 'Fire Bolt' });
      const parts = (body.parts as { kind: string; tag?: string; value?: number }[])
        .filter((part) => part.kind === 'tag')
        .map((part) => `${part.tag} ${part.value}`);
      expect(parts).toEqual(['INT 3', 'PROF 3']);
    });

    it('magia que a ficha não tem: 400 roll_error_spell_not_known', async () => {
      const { status, body } = await rollAs(player, {
        characterId: wizardId,
        target: 'self',
        what: attackOf(FIRE_BOLT),
      });
      expect(status).toBe(400);
      expect(body.error).toBe('roll_error_spell_not_known');
    });

    it('mestre rola pela ficha trazida; colega de mesa não lê a ficha (404)', async () => {
      await learn(wizardId, FIRE_BOLT);
      await bring(player, partyId, wizardId);
      const asGm = await rollAs(gm, {
        characterId: wizardId,
        target: party(),
        what: attackOf(FIRE_BOLT),
      });
      expect(asGm.status).toBe(200);

      const colleague = await createSignedInClient('colleague');
      sessions.push(colleague);
      await addMember(partyId, colleague.userId, 'active');
      const asColleague = await rollAs(colleague, {
        characterId: wizardId,
        target: party(),
        what: attackOf(FIRE_BOLT),
      });
      expect(asColleague.status).toBe(404);
    });

    it('homebrew: rola pelo mesmo caminho, também arquivada e pelo mestre; estragada não rola', async () => {
      const { key, uuid, spells } = await homebrewSpell(player);
      await learn(wizardId, key, true);
      await bring(player, partyId, wizardId);
      const what = attackOf(key);

      const own = await rollAs(player, { characterId: wizardId, target: 'self', what });
      expect(own.status).toBe(200);
      expect(own.body).toMatchObject({ label: 'Moonlit Bolt', warnings: [] });

      // Archived, the sheet that has it keeps casting it, and the GM reads it through the sheet
      await spells.archive(player.userId, uuid);
      expect((await rollAs(player, { characterId: wizardId, target: 'self', what })).status).toBe(
        200,
      );
      expect((await rollAs(gm, { characterId: wizardId, target: party(), what })).status).toBe(200);

      // Written straight through the Data API, it no longer passes the schema: nothing rolls
      const broken = await player.client
        .from('homebrew_entries')
        .update({ data: { edition: '2014', level: 'x' } })
        .eq('id', uuid);
      expect(broken.error).toBeNull();
      const refused = await rollAs(player, { characterId: wizardId, target: 'self', what });
      expect(refused).toMatchObject({
        status: 400,
        body: { error: 'roll_error_spell_data_invalid' },
      });
    });

    describe('dano e cura (M5 da R401)', () => {
      const FIREBALL = 'dnd5e:srd-5.1:spell:fireball';
      const CURE = 'dnd5e:srd-5.1:spell:cure-wounds';
      const MOONLIT = {
        attack: 'ranged',
        effects: [
          {
            kind: 'damage',
            damageType: 'radiant',
            formula: '2d6',
            scaling: { by: 'slot', every: 1, add: '1d6' },
          },
        ],
      };
      const dice = (body: Record<string, unknown>) =>
        (body.parts as { kind: string; count?: number; faces?: number; tag?: string }[]).map(
          (part) => (part.kind === 'dice' ? `${part.count}d${part.faces}` : `${part.tag ?? 'n'}`),
        );

      it('dono, para si: a Bola de Fogo no 5º rola 10d6 pelo arquivo do SRD; a cura soma a INT da ficha', async () => {
        await learn(wizardId, FIREBALL, true);
        await learn(wizardId, CURE, true);
        const fire = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${FIREBALL}:damage:0:5`,
        });
        expect(fire.status).toBe(200);
        expect(fire.body).toMatchObject({ type: 'damage', label: 'Fireball', warnings: [] });
        expect(dice(fire.body)).toEqual(['10d6']);

        const cure = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${CURE}:healing:0:2`,
        });
        expect(cure.status).toBe(200);
        expect(dice(cure.body)).toEqual(['2d8', 'INT']);

        // A save spell's damage is no critical; nor is healing
        const critical = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${FIREBALL}:damage:0:3`,
          mode: 'critical',
        });
        expect(critical).toMatchObject({ status: 400, body: { error: 'roll_error_invalid_roll' } });
        // Below the spell's level: refused
        const low = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${FIREBALL}:damage:0:2`,
        });
        expect(low).toMatchObject({
          status: 400,
          body: { error: 'roll_error_spell_slot_invalid' },
        });
      });

      it('magia sem mecânica (Escudo): o dano não existe; o ataque rola como antes', async () => {
        const SHIELD = 'dnd5e:srd-5.1:spell:shield';
        await learn(wizardId, SHIELD, true);
        const damage = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${SHIELD}:damage:0:1`,
        });
        expect(damage).toMatchObject({
          status: 400,
          body: { error: 'roll_error_spell_no_mechanics' },
        });
        expect(
          (await rollAs(player, { characterId: wizardId, target: 'self', what: attackOf(SHIELD) }))
            .status,
        ).toBe(200);
      });

      it('homebrew do jogador: rola o dano, também pelo mestre na mesa, com o crítico do ataque', async () => {
        const { key } = await homebrewSpell(player, { mechanics: MOONLIT });
        await learn(wizardId, key, true);
        await bring(player, partyId, wizardId);
        const what = `spell:${key}:damage:0:3`;

        const own = await rollAs(player, { characterId: wizardId, target: 'self', what });
        expect(own.status).toBe(200);
        expect(own.body).toMatchObject({ label: 'Moonlit Bolt' });
        expect(dice(own.body)).toEqual(['4d6']);

        const asGm = await rollAs(gm, {
          characterId: wizardId,
          target: party(),
          what,
          mode: 'critical',
        });
        expect(asGm.status).toBe(200);
        expect(dice(asGm.body)).toEqual(['8d6']);

        // A colleague at the table doesn't read the sheet: as for the attack
        const colleague = await createSignedInClient('colleague');
        sessions.push(colleague);
        await addMember(partyId, colleague.userId, 'active');
        expect(
          (await rollAs(colleague, { characterId: wizardId, target: party(), what })).status,
        ).toBe(404);
      });

      it('homebrew de outra pessoa posta na ficha: a magia não é lida, nada rola', async () => {
        const stranger = await createSignedInClient('stranger');
        sessions.push(stranger);
        const { key } = await homebrewSpell(stranger, { mechanics: MOONLIT });
        // Straight through the Data API, as the owner of the sheet may write its spell list
        const { error } = await player.client
          .from('character_spells')
          .insert({ character_id: wizardId, spell_ref: key, is_prepared: true });
        expect(error).toBeNull();
        const refused = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${key}:damage:0:1`,
        });
        expect(refused).toMatchObject({
          status: 400,
          body: { error: 'roll_error_spell_not_known' },
        });
      });

      it('homebrew estragada com bloco salvo: nada rola dele (nunca o que sobrou)', async () => {
        const { key, uuid } = await homebrewSpell(player, { mechanics: MOONLIT });
        await learn(wizardId, key, true);
        const broken = await player.client
          .from('homebrew_entries')
          .update({ data: { edition: '2014', level: 'x', mechanics: MOONLIT } })
          .eq('id', uuid);
        expect(broken.error).toBeNull();
        const refused = await rollAs(player, {
          characterId: wizardId,
          target: 'self',
          what: `spell:${key}:damage:0:1`,
        });
        expect(refused).toMatchObject({
          status: 400,
          body: { error: 'roll_error_spell_data_invalid' },
        });
      });

      it('NPC do mestre: a mesa ouve "dano" e os dados, sem a magia, o nível nem o NPC', async () => {
        const archmage = await createNpc(gm.userId);
        await admin()
          .from('characters')
          .update({ ...WIZARD, name: 'Archmage' })
          .eq('id', archmage);
        await learn(archmage, FIREBALL, true);
        const asPlayer = await listenToRolls(player.client, partyId);
        expect(asPlayer.status).toBe('SUBSCRIBED');
        let npc: Awaited<ReturnType<typeof rollAs>> | undefined;
        await untilNotified(asPlayer.rolls, async () => {
          npc = await rollAs(gm, {
            characterId: archmage,
            target: party(),
            what: `spell:${FIREBALL}:damage:0:4`,
          });
        });
        const event = asPlayer.rolls.find((m) => m.payload.rollId === npc!.body.rollId)?.payload;
        expect(event).toMatchObject({ what: 'action:undisclosed:damage:0', type: 'damage' });
        expect(JSON.stringify(event)).not.toMatch(/fireball|Fireball|Archmage/);
      });
    });

    it('a mesa vê o nome da magia; a do NPC do mestre só "ataque"', async () => {
      await learn(wizardId, FIRE_BOLT);
      await bring(player, partyId, wizardId);
      const archmage = await createNpc(gm.userId);
      await admin()
        .from('characters')
        .update({ ...WIZARD, name: 'Archmage' })
        .eq('id', archmage);
      await learn(archmage, FIRE_BOLT);

      const asPlayer = await listenToRolls(player.client, partyId);
      expect(asPlayer.status).toBe('SUBSCRIBED');
      let mine: Awaited<ReturnType<typeof rollAs>> | undefined;
      await untilNotified(asPlayer.rolls, async () => {
        mine = await rollAs(player, {
          characterId: wizardId,
          target: party(),
          what: attackOf(FIRE_BOLT),
        });
      });
      const npc = await rollAs(gm, {
        characterId: archmage,
        target: party(),
        what: attackOf(FIRE_BOLT),
      });

      const eventOf = (roll: typeof mine) =>
        asPlayer.rolls.find((m) => m.payload.rollId === roll!.body.rollId)?.payload;
      // The channel delivers by now, but the list already has the player's roll: wait for this one
      await vi.waitFor(() => expect(eventOf(npc)).toBeDefined(), { timeout: 5000 });
      expect(eventOf(mine)).toMatchObject({ what: attackOf(FIRE_BOLT), label: 'Fire Bolt' });
      expect(eventOf(npc)).toMatchObject({ what: 'action:undisclosed:attack', type: 'attack' });
      expect(JSON.stringify(eventOf(npc))).not.toMatch(/fire-bolt|Fire Bolt|Archmage/);
    });
  });

  it('cliente não publica no canal da mesa (sem política de INSERT): só o servidor', async () => {
    const asGm = await listenToRolls(gm.client, partyId);
    expect(asGm.status).toBe('SUBSCRIBED');
    await untilNotified(asGm.rolls, async () => {
      await rollAs(player, { target: party(), what: 'free:1d20' });
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    asGm.rolls.length = 0;

    const forged = { rollId: 'forged', actorId: player.userId, total: 20 };
    await player.client.realtime.setAuth();
    const sender = player.client.channel(`party:${partyId}`, { config: { private: true } });
    await new Promise<string>((resolve) => sender.subscribe((s) => resolve(s)));
    await sender.send({ type: 'broadcast', event: 'roll', payload: forged });
    await sender.httpSend('roll', forged).catch(() => undefined);

    expect(await waitFor(asGm.rolls, 1, 2000)).toBe(0);
  });
});
