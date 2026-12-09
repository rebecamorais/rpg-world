import { describe, expect, it } from 'vitest';

import { RollErrorCodes } from '../domain/RollError';
import type { RollTargetsRepo, TargetParty } from '../domain/roll-targets.repo';
import { RollTargetsUseCase } from './roll-targets.use-case';

const OWNER = 'owner';
const GM = 'gm';
const HERO = 'hero';
const GOBLIN = 'goblin';

const partyA: TargetParty = { partyId: 'a', name: 'Mesa A', gmId: GM };
const partyB: TargetParty = { partyId: 'b', name: 'Mesa B', gmId: GM };
const partyC: TargetParty = { partyId: 'c', name: 'Mesa C', gmId: OWNER };

/** A fake world: who owns what, where each character is brought, and each party's combat. */
function repo({
  characters = {
    [HERO]: { ownerId: OWNER, kind: 'pc' as const },
    [GOBLIN]: { ownerId: GM, kind: 'npc' as const },
  } as Record<string, { ownerId: string; kind: 'pc' | 'npc' }>,
  memberOf = { [OWNER]: ['a', 'b'] } as Record<string, string[]>,
  brought = { [HERO]: ['a', 'b'] } as Record<string, string[]>,
  parties = [partyA, partyB, partyC],
  combats = { a: [HERO], b: [] } as Record<string, string[]>,
} = {}): RollTargetsRepo {
  return {
    character: async (id) => characters[id] ?? null,
    playerParties: async (actorId, characterId) =>
      parties.filter(
        (p) => memberOf[actorId]?.includes(p.partyId) && brought[characterId]?.includes(p.partyId),
      ),
    gmParties: async (actorId, characterId) =>
      parties.filter(
        (p) =>
          p.gmId === actorId &&
          (characterId === undefined || brought[characterId]?.includes(p.partyId)),
      ),
    combatOf: async (partyId, characterId) => {
      const participants = combats[partyId];
      return {
        combat: participants !== undefined,
        inCombat: participants?.includes(characterId) ?? false,
      };
    },
  };
}

const list = (actorId: string, characterId: string, over?: Parameters<typeof repo>[0]) =>
  new RollTargetsUseCase(repo(over)).execute({ actorId, characterId });

describe('RollTargetsUseCase', () => {
  it('dono de personagem de jogador: as mesas em que é membro ativo e o levou, com o combate', async () => {
    expect(await list(OWNER, HERO)).toEqual([
      { partyId: 'a', name: 'Mesa A', combat: true, inCombat: true },
      { partyId: 'b', name: 'Mesa B', combat: true, inCombat: false },
    ]);
  });

  it('personagem não levado a nenhuma mesa: nenhuma', async () => {
    expect(await list(OWNER, HERO, { brought: {} })).toEqual([]);
  });

  it('membro que saiu: a mesa some', async () => {
    expect(await list(OWNER, HERO, { memberOf: { [OWNER]: ['b'] } })).toEqual([
      { partyId: 'b', name: 'Mesa B', combat: true, inCombat: false },
    ]);
  });

  it('NPC do mestre: todas as mesas dele; combate sem o NPC não marca inCombat', async () => {
    expect(await list(GM, GOBLIN, { combats: { a: [HERO] } })).toEqual([
      { partyId: 'a', name: 'Mesa A', combat: true, inCombat: false },
      { partyId: 'b', name: 'Mesa B', combat: false, inCombat: false },
    ]);
  });

  it('o mestre com a ficha de um jogador levada à mesa dele: só essas mesas', async () => {
    expect(await list(GM, HERO, { brought: { [HERO]: ['a'] } })).toEqual([
      { partyId: 'a', name: 'Mesa A', combat: true, inCombat: true },
    ]);
  });

  it('dono que também é mestre de uma mesa com o personagem: as duas, sem repetir', async () => {
    const both = await list(OWNER, HERO, { brought: { [HERO]: ['a', 'c'] } });
    expect(both.map((p) => p.partyId)).toEqual(['a', 'c']);
  });

  it('ficha que a pessoa não lê: 404 como a rota de rolagem', async () => {
    await expect(list('stranger', 'nope')).rejects.toMatchObject({
      code: RollErrorCodes.CHARACTER_NOT_FOUND,
    });
  });
});
