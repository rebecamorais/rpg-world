import { describe, expect, it } from 'vitest';

import { RollError, RollErrorCodes } from '../domain/RollError';
import { SlidingWindowLimiter } from '../domain/rate-limit';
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
  new RollTargetsUseCase(
    repo(over),
    new SlidingWindowLimiter({ limit: 120, windowMs: 60_000 }),
  ).execute({
    actorId,
    characterId,
  });

describe('RollTargetsUseCase', () => {
  it('dono de personagem de jogador: as mesas em que é membro ativo e o levou, com o combate', async () => {
    expect(await list(OWNER, HERO)).toEqual([
      { partyId: 'a', name: 'Mesa A', gm: false, combat: true, inCombat: true },
      { partyId: 'b', name: 'Mesa B', gm: false, combat: true, inCombat: false },
    ]);
  });

  it('personagem não levado a nenhuma mesa: nenhuma', async () => {
    expect(await list(OWNER, HERO, { brought: {} })).toEqual([]);
  });

  it('membro que saiu: a mesa some', async () => {
    expect(await list(OWNER, HERO, { memberOf: { [OWNER]: ['b'] } })).toEqual([
      { partyId: 'b', name: 'Mesa B', gm: false, combat: true, inCombat: false },
    ]);
  });

  it('NPC do mestre: todas as mesas dele; combate sem o NPC não marca inCombat', async () => {
    expect(await list(GM, GOBLIN, { combats: { a: [HERO] } })).toEqual([
      { partyId: 'a', name: 'Mesa A', gm: true, combat: true, inCombat: false },
      { partyId: 'b', name: 'Mesa B', gm: true, combat: false, inCombat: false },
    ]);
  });

  it('o mestre com a ficha de um jogador levada à mesa dele: só essas mesas', async () => {
    expect(await list(GM, HERO, { brought: { [HERO]: ['a'] } })).toEqual([
      { partyId: 'a', name: 'Mesa A', gm: true, combat: true, inCombat: true },
    ]);
  });

  it('dono que também é mestre de uma mesa com o personagem: as duas, sem repetir', async () => {
    const both = await list(OWNER, HERO, { brought: { [HERO]: ['a', 'c'] } });
    expect(both.map((p) => [p.partyId, p.gm])).toEqual([
      ['a', false],
      ['c', true],
    ]);
  });

  // Not a lasting state (a GM can't be a member), but the two lists are read in parallel: a GM
  // claim settled between the reads puts the party in both
  it('dono que é membro e mestre da mesma mesa: ela aparece uma vez só', async () => {
    const same = await list(OWNER, HERO, {
      memberOf: { [OWNER]: ['c'] },
      brought: { [HERO]: ['c'] },
    });
    expect(same).toEqual([
      { partyId: 'c', name: 'Mesa C', gm: true, combat: false, inCombat: false },
    ]);
  });

  it('o combate de cada mesa é lido como mestre só onde a pessoa é o mestre', async () => {
    const asked: [string, string, boolean][] = [];
    const world = repo({ brought: { [HERO]: ['a', 'c'] } });
    await new RollTargetsUseCase(
      {
        ...world,
        combatOf: async (partyId, characterId, asGm) => {
          asked.push([partyId, characterId, asGm]);
          return world.combatOf(partyId, characterId, asGm);
        },
      },
      new SlidingWindowLimiter({ limit: 120, windowMs: 60_000 }),
    ).execute({ actorId: OWNER, characterId: HERO });

    expect(asked).toEqual([
      ['a', HERO, false],
      ['c', HERO, true],
    ]);
  });

  it("another member of the same table is never offered the owner's character", async () => {
    const memberOf = { [OWNER]: ['a', 'b'], other: ['a'] };
    expect(await list('other', HERO, { memberOf })).toEqual([]);
  });

  it("someone else's NPC: no parties, even where the person is the GM", async () => {
    expect(await list(OWNER, GOBLIN)).toEqual([]);
  });

  it('ficha que a pessoa não lê: 404 como a rota de rolagem', async () => {
    await expect(list('stranger', 'nope')).rejects.toMatchObject({
      code: RollErrorCodes.CHARACTER_NOT_FOUND,
    });
  });
});

describe('limite de pedidos', () => {
  it('passado o limite da pessoa, recusa com rate_limited e quando tentar de novo, sem ler nada', async () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 2, windowMs: 60_000, now: () => now });
    let reads = 0;
    const counting = repo();
    const useCase = new RollTargetsUseCase(
      {
        ...counting,
        character: async (id) => {
          reads++;
          return counting.character(id);
        },
      },
      limiter,
    );
    await useCase.execute({ actorId: OWNER, characterId: HERO });
    now = 1_000;
    await useCase.execute({ actorId: OWNER, characterId: HERO });
    now = 2_000;
    const refused = await useCase.execute({ actorId: OWNER, characterId: HERO }).catch((e) => e);
    expect(refused).toBeInstanceOf(RollError);
    expect(refused.code).toBe(RollErrorCodes.RATE_LIMITED);
    expect(refused.details).toEqual({ retryAfter: 58 });
    expect(reads).toBe(2);
    // Another person has their own count
    await expect(useCase.execute({ actorId: GM, characterId: GOBLIN })).resolves.toBeDefined();
  });
});
