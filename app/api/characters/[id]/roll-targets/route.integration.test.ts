import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { jsonRequest, routeContext } from '../../../../../test/helpers/mock-api';
import {
  addMember,
  addParticipant,
  bring,
  createCharacter,
  createEncounter,
  createNpc,
  createParty,
} from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

// The suite shares modules across files (`isolate: false`): a route loaded by an earlier file
// keeps that file's `cookies` mock, so the routes are loaded fresh, bound to this file's mock
let cookies: (typeof import('next/headers'))['cookies'];
let GET: (typeof import('./route'))['GET'];
let roll: (typeof import('../../../rolls/route'))['POST'];
beforeAll(async () => {
  vi.resetModules();
  ({ cookies } = await import('next/headers'));
  ({ GET } = await import('./route'));
  ({ POST: roll } = await import('../../../rolls/route'));
});
type Target = { partyId: string; name: string; combat: boolean; inCombat: boolean };

async function targetsAs(session: Session, characterId: string) {
  vi.mocked(cookies).mockResolvedValue(session.cookies as never);
  const res = await GET(
    jsonRequest(`/api/characters/${characterId}/roll-targets`),
    routeContext({ id: characterId }),
  );
  return { status: res.status, body: (await res.json()) as Target[] };
}

async function rollAs(session: Session, characterId: string, partyId: string) {
  vi.mocked(cookies).mockResolvedValue(session.cookies as never);
  const res = await roll(
    jsonRequest('/api/rolls', 'POST', {
      characterId,
      target: `party:${partyId}`,
      what: 'check:DEX',
      mode: 'normal',
    }),
    routeContext(),
  );
  return res.status;
}

// Plan of #366, decision 6: the picker's list follows `authorizeRoll`, against the real database
describe('GET /api/characters/:id/roll-targets (Integration)', () => {
  let gm: Session;
  let player: Session;
  let partyA: string;
  let partyB: string;
  let outside: string;
  let heroId: string;
  const sessions: Session[] = [];

  beforeEach(async () => {
    gm = await createSignedInClient('gm');
    player = await createSignedInClient('player');
    const otherGm = await createSignedInClient('other-gm');
    sessions.push(gm, player, otherGm);
    partyA = await createParty(gm, 'Mesa A');
    partyB = await createParty(gm, 'Mesa B');
    outside = await createParty(otherGm, 'Mesa de Fora');
    for (const party of [partyA, partyB, outside]) await addMember(party, player.userId, 'active');
    heroId = await createCharacter(player.userId, { name: 'Arani' });
    await bring(player, partyA, heroId);
    await bring(player, partyB, heroId);
    await createEncounter(gm, partyA);
    await addParticipant(gm, partyA, heroId, 'player');
    await createEncounter(gm, partyB);
  });

  afterEach(async () => {
    await Promise.all(sessions.splice(0).map((s) => s.client.removeAllChannels()));
  });

  it('jogador: as mesas em que levou o personagem, com o combate e se ele está nele', async () => {
    const { status, body } = await targetsAs(player, heroId);
    expect(status).toBe(200);
    expect(body).toEqual([
      { partyId: partyA, name: 'Mesa A', gm: false, combat: true, inCombat: true },
      { partyId: partyB, name: 'Mesa B', gm: false, combat: true, inCombat: false },
    ]);
  });

  it('coerência: cada mesa listada aceita a rolagem; a de fora, não', async () => {
    const { body } = await targetsAs(player, heroId);
    for (const { partyId } of body) expect(await rollAs(player, heroId, partyId)).toBe(200);
    expect(await rollAs(player, heroId, outside)).toBe(403);
  });

  it('NPC do mestre: todas as mesas dele, sem combate com o NPC', async () => {
    const goblin = await createNpc(gm.userId);
    const { body } = await targetsAs(gm, goblin);
    expect(body).toEqual([
      { partyId: partyA, name: 'Mesa A', gm: true, combat: true, inCombat: false },
      { partyId: partyB, name: 'Mesa B', gm: true, combat: true, inCombat: false },
    ]);
    for (const { partyId } of body) expect(await rollAs(gm, goblin, partyId)).toBe(200);
  });

  it('membro que saiu: a mesa some da lista e a rolagem é recusada', async () => {
    const removed = await SupabaseFactory.createAdmin()
      .from('party_members')
      .delete()
      .eq('party_id', partyB)
      .eq('user_id', player.userId);
    expect(removed.error).toBeNull();
    const { body } = await targetsAs(player, heroId);
    expect(body.map((t) => t.partyId)).toEqual([partyA]);
    expect(await rollAs(player, heroId, partyB)).toBe(403);
  });

  it('ficha que a pessoa não lê: 404', async () => {
    const stranger = await createSignedInClient('stranger');
    sessions.push(stranger);
    expect((await targetsAs(stranger, heroId)).status).toBe(404);
  });

  // Its own count, apart from the rolls': 120 a minute per person, then 429 with when to retry
  it('limite: o pedido 121 no mesmo minuto é recusado com 429; outra pessoa segue', async () => {
    const stranger = await createSignedInClient('looper');
    sessions.push(stranger);
    for (let i = 0; i < 120; i++) expect((await targetsAs(stranger, heroId)).status).toBe(404);
    const refused = await targetsAs(stranger, heroId);
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({
      error: 'roll_error_rate_limited',
      retryAfter: expect.any(Number),
    });
    expect((await targetsAs(player, heroId)).status).toBe(200);
  }, 120_000);
});
