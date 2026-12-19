import { faceSource } from '@tests/helpers/dice-random';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';
import { Attributes } from '@backend/contexts/characters/domain/value-object/Attributes';
import { HealthPoints } from '@backend/contexts/characters/domain/value-object/HealthPoints';
import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { getItemCatalog } from '@backend/contexts/items/infrastructure/srd-items';

import { Dnd5eRoller } from '../dnd5e/dnd5e-roller';
import { RollError, RollErrorCodes } from '../domain/RollError';
import { SlidingWindowLimiter } from '../domain/rate-limit';
import { RecentRolls } from '../domain/recent-rolls';
import type { LoadedRollFacts } from '../domain/roll-facts.repo';
import type { RollRequest } from '../domain/roll-request';
import { RollUseCase } from './roll.use-case';

const OWNER = 'owner';
const GM = 'gm';
const PARTY = 'party-x';
const CHARACTER = 'char-1';

const hero = new DnD5eCharacter({
  id: CHARACTER,
  name: 'Ana',
  ownerUsername: OWNER,
  attributes: new Attributes({ DEX: 14 }),
  hp: new HealthPoints(10, 10),
  level: 1,
});

const brought = (actorIsActiveMember: boolean): LoadedRollFacts['party'] => ({
  gmId: GM,
  actorIsActiveMember,
  characterBrought: true,
});

function setup(facts: Partial<LoadedRollFacts> = {}) {
  const random = faceSource(12, 12, 12, 12);
  const deps = {
    limiter: new SlidingWindowLimiter({ limit: 60, windowMs: 60_000 }),
    recent: new RecentRolls({ ttlMs: 60_000, max: 10 }),
    facts: {
      load: vi.fn(async () => ({
        character: hero,
        party: null,
        actorGmsACharacterParty: false,
        stacks: [],
        ...facts,
      })),
    },
    conditions: {
      conditionsOf: vi.fn(async () => [{ key: 'dnd5e:srd-5.2:condition:poisoned' }]),
    },
    publisher: { publish: vi.fn(async () => true) },
    receipts: { issue: vi.fn(() => ({ token: 'signed', until: 99 })) },
    rollers: { dnd5e: new Dnd5eRoller(getClassCatalog(), getItemCatalog()) },
    newId: () => 'roll-1',
    random,
  };
  return { useCase: new RollUseCase(deps), deps, random };
}

const request = (over: Partial<RollRequest> = {}): RollRequest => ({
  actorId: OWNER,
  characterId: CHARACTER,
  target: { kind: 'self' },
  what: 'skill:stealth',
  mode: 'normal',
  hidden: false,
  ...over,
});

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'ok';
  } catch (error) {
    if (error instanceof RollError) return error.code;
    throw error;
  }
};

describe('RollUseCase', () => {
  let toParty: RollRequest;
  beforeEach(() => {
    toParty = request({ target: { kind: 'party', partyId: PARTY } });
  });

  describe('pedido repetido ou resposta perdida', () => {
    const ID = '0b54c3a1-5d2e-4f60-8a7b-9c0d1e2f3a4b';

    it('o mesmo requestId rola, publica e conta no limite uma vez só', async () => {
      const { useCase, deps } = setup({ party: brought(true) });
      const take = vi.spyOn(deps.limiter, 'take');
      const asked = { ...toParty, requestId: ID };
      const [first, second] = await Promise.all([useCase.execute(asked), useCase.execute(asked)]);
      expect(second).toEqual(first);
      expect(await useCase.execute(asked)).toEqual(first);
      expect(deps.publisher.publish).toHaveBeenCalledTimes(1);
      expect(deps.publisher.publish).toHaveBeenCalledWith(
        PARTY,
        expect.objectContaining({ requestId: ID }),
      );
      expect(take).toHaveBeenCalledTimes(1);
    });

    it('recall devolve a resposta a quem pediu, sem rolar; a outra pessoa, nada', async () => {
      const { useCase, deps } = setup();
      const first = await useCase.execute(request({ requestId: ID }));
      expect(await useCase.recall(OWNER, ID)).toEqual(first);
      expect(await codeOf(useCase.recall(GM, ID))).toBe(RollErrorCodes.NOT_HELD);
      expect(deps.facts.load).toHaveBeenCalledTimes(1);
    });

    it('um pedido recusado não fica guardado: pode ser feito de novo', async () => {
      const { useCase, deps } = setup();
      const asked = request({ requestId: ID, actorId: 'stranger' });
      expect(await codeOf(useCase.execute(asked))).toBe(RollErrorCodes.FORBIDDEN);
      expect(await codeOf(useCase.recall('stranger', ID))).toBe(RollErrorCodes.NOT_HELD);
      expect(await codeOf(useCase.execute(asked))).toBe(RollErrorCodes.FORBIDDEN);
      expect(deps.facts.load).toHaveBeenCalledTimes(2);
    });
  });

  it('self: rola pela ficha, não lê condições nem publica, published false', async () => {
    const { useCase, deps } = setup();
    const result = await useCase.execute(request());
    expect(result).toMatchObject({
      rollId: 'roll-1',
      actorId: OWNER,
      characterId: CHARACTER,
      target: 'self',
      hidden: false,
      what: 'skill:stealth',
      total: 14,
      warnings: [],
      published: false,
    });
    expect(deps.facts.load).toHaveBeenCalledWith({ actorId: OWNER, characterId: CHARACTER });
    expect(deps.conditions.conditionsOf).not.toHaveBeenCalled();
    expect(deps.publisher.publish).not.toHaveBeenCalled();
  });

  it('party:X: lê as condições só de X, publica a forma pública e responde a privada', async () => {
    const { useCase, deps } = setup({ party: brought(true) });
    const result = await useCase.execute(toParty);
    expect(deps.facts.load).toHaveBeenCalledWith({
      actorId: OWNER,
      characterId: CHARACTER,
      partyId: PARTY,
    });
    expect(deps.conditions.conditionsOf).toHaveBeenCalledWith(PARTY, CHARACTER);
    expect(result.published).toBe(true);
    expect(result.warnings).toEqual([
      {
        code: 'condition-not-applied',
        condition: 'dnd5e:srd-5.2:condition:poisoned',
        effect: 'disadvantage',
      },
    ]);
    const [partyId, event] = deps.publisher.publish.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(partyId).toBe(PARTY);
    expect(event).not.toHaveProperty('warnings');
    expect(event).toMatchObject({ rollId: 'roll-1', total: result.total, parts: result.parts });
    // Only an NPC's public roll hides who and what
    expect(event).toMatchObject({ characterId: CHARACTER, what: 'skill:stealth' });
  });

  it('NPC do mestre na mesa: publica sem NPC, ação nem arma; a resposta vem completa', async () => {
    const DAGGER = 'dnd5e:srd-5.1:item:dagger';
    const what = `action:gen:${DAGGER}:melee:attack`;
    const npc = new DnD5eCharacter({
      id: CHARACTER,
      name: 'Dragão Ancião',
      ownerUsername: GM,
      kind: 'npc',
      attributes: new Attributes({ DEX: 14 }),
      hp: new HealthPoints(10, 10),
      level: 1,
    });
    const { useCase, deps } = setup({
      character: npc,
      party: { gmId: GM, actorIsActiveMember: false, characterBrought: false },
      stacks: [{ ref: DAGGER, equipped: true }],
    });

    const result = await useCase.execute({ ...toParty, actorId: GM, what });

    expect(result).toMatchObject({ characterId: CHARACTER, what, published: true });
    const [, event] = deps.publisher.publish.mock.calls[0] as unknown as [string, object];
    expect(event).toMatchObject({
      actorId: GM,
      characterId: null,
      what: 'action:undisclosed:attack',
      type: 'attack',
      total: result.total,
    });
    expect(JSON.stringify(event)).not.toMatch(/dagger|char-1|Dragão/);
  });

  it('hidden do mestre: autoriza, nunca publica, published false, com o recibo do total', async () => {
    const { useCase, deps } = setup({ party: brought(false) });
    const result = await useCase.execute({ ...toParty, actorId: GM, hidden: true });
    expect(result).toMatchObject({ hidden: true, published: false, target: `party:${PARTY}` });
    expect(result.receipt).toEqual({ token: 'signed', until: 99 });
    expect(deps.receipts.issue).toHaveBeenCalledExactlyOnceWith({
      rollId: 'roll-1',
      actorId: GM,
      partyId: PARTY,
      characterId: CHARACTER,
      total: result.displayTotal,
    });
    expect(deps.publisher.publish).not.toHaveBeenCalled();
  });

  it('rolagem pública ou só para si não tem recibo; escondida sem chave também não', async () => {
    const { useCase, deps } = setup({ party: brought(false) });
    expect(await useCase.execute({ ...toParty, actorId: GM })).not.toHaveProperty('receipt');
    expect(await useCase.execute(request())).not.toHaveProperty('receipt');
    expect(deps.receipts.issue).not.toHaveBeenCalled();
    deps.receipts.issue.mockReturnValue(null as never);
    const unsigned = await useCase.execute({ ...toParty, actorId: GM, hidden: true });
    expect(unsigned).not.toHaveProperty('receipt');
  });

  it('hidden com destino self: 403 antes de ler qualquer coisa', async () => {
    const { useCase, deps } = setup();
    expect(await codeOf(useCase.execute(request({ hidden: true })))).toBe(
      RollErrorCodes.HIDDEN_FORBIDDEN,
    );
    expect(deps.facts.load).not.toHaveBeenCalled();
  });

  it('hidden de quem não é mestre: 403, sem rolar nem publicar', async () => {
    const { useCase, deps, random } = setup({ party: brought(true) });
    expect(await codeOf(useCase.execute({ ...toParty, hidden: true }))).toBe(
      RollErrorCodes.HIDDEN_FORBIDDEN,
    );
    expect(random.remaining()).toBe(4);
    expect(deps.publisher.publish).not.toHaveBeenCalled();
  });

  it('falha ao publicar: published false, e o resultado não é rolado de novo', async () => {
    const { useCase, deps, random } = setup({ party: brought(true) });
    deps.publisher.publish.mockResolvedValueOnce(false);
    const failed = await useCase.execute(toParty);
    expect(failed.published).toBe(false);
    expect(failed.total).toBe(14);
    expect(random.remaining()).toBe(3);
    expect(deps.publisher.publish).toHaveBeenCalledTimes(1);

    deps.publisher.publish.mockRejectedValueOnce(new Error('socket'));
    const thrown = await useCase.execute(toParty);
    expect(thrown.published).toBe(false);
    expect(random.remaining()).toBe(2);
  });

  it('personagem que não se lê: 404; destino não permitido: 403, sem ler condições', async () => {
    const missing = setup({ character: null });
    expect(await codeOf(missing.useCase.execute(request()))).toBe(
      RollErrorCodes.CHARACTER_NOT_FOUND,
    );

    const notBrought = setup({
      party: { gmId: GM, actorIsActiveMember: true, characterBrought: false },
    });
    expect(await codeOf(notBrought.useCase.execute(toParty))).toBe(RollErrorCodes.FORBIDDEN);
    expect(notBrought.deps.conditions.conditionsOf).not.toHaveBeenCalled();
  });

  describe('ataque de magia', () => {
    const FIRE_BOLT = 'dnd5e:srd-5.1:spell:fire-bolt';
    const what = `spell:${FIRE_BOLT}:attack`;
    const wizard = new DnD5eCharacter({
      id: CHARACTER,
      name: 'Ana',
      ownerUsername: OWNER,
      classStr: 'Wizard',
      edition: '2014',
      attributes: new Attributes({ INT: 16 }),
      hp: new HealthPoints(10, 10),
      level: 5,
    });
    const spell = { key: FIRE_BOLT, name: 'Fire Bolt', level: 0, prepared: false };

    it('pede à leitura dos fatos só a magia que a rolagem nomeia, e rola pela ficha salva', async () => {
      const { useCase, deps } = setup({ character: wizard, spell });

      const result = await useCase.execute(request({ what }));

      expect(deps.facts.load).toHaveBeenCalledWith({
        actorId: OWNER,
        characterId: CHARACTER,
        spellKey: FIRE_BOLT,
      });
      // 12 + INT 3 + PROF 3
      expect(result).toMatchObject({ what, type: 'attack', total: 18, label: 'Fire Bolt' });
    });

    it('magia que a ficha não tem (ou que quem rola não lê): roll_error_spell_not_known', async () => {
      const { useCase } = setup({ character: wizard, spell: null });
      expect(await codeOf(useCase.execute(request({ what })))).toBe(RollErrorCodes.SPELL_NOT_KNOWN);
    });

    it('homebrew estragada e ficha sem conjuração não rolam, cada uma com o seu erro', async () => {
      const broken = setup({ character: wizard, spell: { ...spell, invalid: true } });
      expect(await codeOf(broken.useCase.execute(request({ what })))).toBe(
        RollErrorCodes.SPELL_DATA_INVALID,
      );
      const fighter = setup({ character: hero, spell });
      expect(await codeOf(fighter.useCase.execute(request({ what })))).toBe(
        RollErrorCodes.NO_SPELLCASTING_ABILITY,
      );
    });

    it('sem personagem, pede personagem; outra rolagem não lê magia nenhuma', async () => {
      const { useCase, deps } = setup({ character: null });
      expect(await codeOf(useCase.execute(request({ characterId: undefined, what })))).toBe(
        RollErrorCodes.CHARACTER_REQUIRED,
      );
      await useCase.execute(request({ characterId: undefined, what: 'free:1d6' }));
      expect(deps.facts.load).toHaveBeenLastCalledWith({ actorId: OWNER });
    });

    it.each([
      ['pelo atributo', {}],
      ['com o ataque de magia salvo na ficha', { spellAttackBonus: 9 }],
    ])(
      'NPC do mestre (%s): a mesa vê só "ataque" e um número, sem a magia, o nome nem as partes',
      async (_, saved) => {
        const npc = new DnD5eCharacter({
          ...saved,
          id: CHARACTER,
          name: 'Arquimago',
          ownerUsername: GM,
          kind: 'npc',
          classStr: 'Wizard',
          edition: '2024',
          attributes: new Attributes({ INT: 16 }),
          hp: new HealthPoints(10, 10),
          level: 5,
        });
        const { useCase, deps } = setup({
          character: npc,
          party: { gmId: GM, actorIsActiveMember: false, characterBrought: false },
          spell,
        });

        await useCase.execute({ ...toParty, actorId: GM, what });

        const [, event] = deps.publisher.publish.mock.calls[0] as unknown as [string, object];
        expect(event).toMatchObject({ what: 'action:undisclosed:attack', type: 'attack' });
        expect(JSON.stringify(event)).not.toMatch(
          /fire-bolt|fire bolt|spell|arquimago|"INT"|attributes\./i,
        );
        const parts = (event as { parts: { kind: string }[] }).parts;
        expect(parts.filter((part) => part.kind === 'tag')).toEqual([]);
      },
    );
  });

  describe('dano e cura de magia (M5 da R401)', () => {
    // A homebrew spell: few dice, so the test's four faces are enough
    const EMBER = 'dnd5e:homebrew:spell:00000000-0000-4000-8000-000000000009';
    const CURE = 'dnd5e:srd-5.2:spell:cure-wounds';
    const caster = (
      over: {
        kind?: 'npc';
        ownerUsername?: string;
        spellSlots?: Record<string, { max: number; used: number }>;
      } = {},
    ) =>
      new DnD5eCharacter({
        id: CHARACTER,
        name: 'Arquimago',
        ownerUsername: OWNER,
        classStr: 'Cleric',
        edition: '2024',
        attributes: new Attributes({ WIS: 16 }),
        hp: new HealthPoints(10, 10),
        level: 5,
        ...over,
      });
    const ember = {
      key: EMBER,
      name: 'Ember',
      level: 1,
      prepared: true,
      mechanics: {
        save: { ability: 'DEX' as const, onSuccess: 'half' as const },
        effects: [
          {
            kind: 'damage' as const,
            damageType: 'fire' as const,
            formula: '1d6',
            scaling: { by: 'slot' as const, every: 1 as const, add: '1d6' },
          },
        ],
      },
    };
    const cure = {
      key: CURE,
      name: 'Cure Wounds',
      level: 1,
      prepared: true,
      mechanics: {
        effects: [{ kind: 'healing' as const, formula: '2d8', addAbility: true as const }],
      },
    };

    it('o dano lê a magia que nomeia e rola os dados do espaço escolhido', async () => {
      const what = `spell:${EMBER}:damage:0:3`;
      const { useCase, deps } = setup({ character: caster(), spell: ember });

      const result = await useCase.execute(request({ what }));

      expect(deps.facts.load).toHaveBeenCalledWith({
        actorId: OWNER,
        characterId: CHARACTER,
        spellKey: EMBER,
      });
      expect(result).toMatchObject({ what, type: 'damage', label: 'Ember' });
      expect(result.parts).toEqual([expect.objectContaining({ kind: 'dice', count: 3, faces: 6 })]);
    });

    it('a cura soma o atributo de conjuração; crítico na cura é recusado', async () => {
      const what = `spell:${CURE}:healing:0:1`;
      const { useCase } = setup({ character: caster(), spell: cure });
      const result = await useCase.execute(request({ what }));
      expect(result.parts.at(-1)).toMatchObject({ kind: 'tag', tag: 'WIS', value: 3 });
      expect(await codeOf(useCase.execute(request({ what, mode: 'critical' })))).toBe(
        RollErrorCodes.INVALID_ROLL,
      );
    });

    it('sem a linha nos dados, ou no espaço errado: cada um com o seu erro', async () => {
      const { useCase } = setup({
        character: caster(),
        spell: { ...ember, mechanics: undefined },
      });
      expect(await codeOf(useCase.execute(request({ what: `spell:${EMBER}:damage:0:3` })))).toBe(
        RollErrorCodes.SPELL_NO_MECHANICS,
      );
      const low = setup({ character: caster(), spell: ember });
      expect(
        await codeOf(low.useCase.execute(request({ what: `spell:${EMBER}:damage:0:0` }))),
      ).toBe(RollErrorCodes.SPELL_SLOT_INVALID);
    });

    it('o espaço tem de ser um que a ficha oferece: o mesmo que a tela mostra, com erro tipado', async () => {
      const spellSlots = { '1': { max: 4, used: 0 }, '3': { max: 2, used: 1 } };
      const { useCase } = setup({ character: caster({ spellSlots }), spell: ember });
      // 3 is on the sheet, 1 too; 2 and 4 are not
      for (const slot of [1, 3]) {
        const result = await useCase.execute(request({ what: `spell:${EMBER}:damage:0:${slot}` }));
        expect(result.type).toBe('damage');
      }
      for (const slot of [2, 4, 9]) {
        expect(
          await codeOf(useCase.execute(request({ what: `spell:${EMBER}:damage:0:${slot}` }))),
        ).toBe(RollErrorCodes.SPELL_SLOT_INVALID);
      }
    });

    it('um crítico com mais dados do que o motor rola: erro tipado, não 500', async () => {
      const big = {
        ...ember,
        mechanics: {
          attack: 'ranged' as const,
          effects: [{ kind: 'damage' as const, damageType: 'fire' as const, formula: '51d6' }],
        },
      };
      const { useCase } = setup({ character: caster(), spell: big });
      const what = `spell:${EMBER}:damage:0:1`;
      expect(await codeOf(useCase.execute(request({ what, mode: 'critical' })))).toBe(
        RollErrorCodes.INVALID_ROLL,
      );
    });

    it('NPC do mestre: a mesa ouve só "cura" e um número, sem a magia nem o atributo', async () => {
      const { useCase, deps } = setup({
        character: caster({ kind: 'npc', ownerUsername: GM }),
        party: { gmId: GM, actorIsActiveMember: false, characterBrought: false },
        spell: cure,
      });

      await useCase.execute({ ...toParty, actorId: GM, what: `spell:${CURE}:healing:0:1` });

      const [, event] = deps.publisher.publish.mock.calls[0] as unknown as [string, object];
      expect(event).toMatchObject({ what: 'action:undisclosed:healing', type: 'damage' });
      expect(JSON.stringify(event)).not.toMatch(/cure|spell|arquimago|"WIS"|attributes\./i);
    });
  });

  it('sem personagem: fórmula livre genérica, sem tags; testes da ficha pedem personagem', async () => {
    const { useCase, deps } = setup({ character: null });
    const free = await useCase.execute(
      request({ characterId: undefined, what: 'free:d20+2', mode: 'advantage' }),
    );
    expect(free).toMatchObject({ what: 'free:1d20 + 2', type: 'free', total: 14, warnings: [] });
    expect(deps.facts.load).toHaveBeenCalledWith({ actorId: OWNER });

    const tagged = useCase.execute(request({ characterId: undefined, what: 'free:1d20 + DEX' }));
    await expect(tagged).rejects.toMatchObject({
      code: RollErrorCodes.INVALID_ROLL,
      details: { reason: 'unknown-tag', tag: 'DEX' },
    });

    for (const what of ['initiative', 'save:DEX', 'skill:stealth', 'check:STR']) {
      expect(await codeOf(useCase.execute(request({ characterId: undefined, what })))).toBe(
        RollErrorCodes.CHARACTER_REQUIRED,
      );
    }
    expect(
      await codeOf(useCase.execute(request({ characterId: undefined, what: 'action:x:attack' }))),
    ).toBe(RollErrorCodes.CHARACTER_REQUIRED);
    expect(await codeOf(useCase.execute(request({ characterId: undefined, what: 'luck' })))).toBe(
      RollErrorCodes.UNKNOWN_ROLL,
    );
  });

  it('erro do motor vira roll_error_invalid_roll com o código dele', async () => {
    const { useCase } = setup();
    await expect(useCase.execute(request({ mode: 'critical' }))).rejects.toMatchObject({
      code: RollErrorCodes.INVALID_ROLL,
      details: { reason: 'mode-not-allowed' },
    });
  });

  it('limite de uso: a 61ª no minuto é 429, antes de ler a ficha', async () => {
    const { useCase, deps } = setup();
    for (let i = 0; i < 60; i++) {
      await useCase.execute(request({ characterId: undefined, what: 'free:1' }));
    }
    const refused = useCase.execute(request());
    await expect(refused).rejects.toMatchObject({ code: RollErrorCodes.RATE_LIMITED });
    // In whole seconds, up to the 60 s window
    const { retryAfter } = (await refused.catch((error: RollError) => error.details)) as {
      retryAfter: number;
    };
    expect(Number.isInteger(retryAfter) && retryAfter > 0 && retryAfter <= 60).toBe(true);
    expect(deps.facts.load).toHaveBeenCalledTimes(60);
  });

  it('ficha de um sistema sem rolador: erro inesperado (500), nunca uma rolagem errada', async () => {
    const { useCase } = setup({
      character: Object.assign(Object.create(hero), { system: 'other' }) as DnD5eCharacter,
    });
    await expect(useCase.execute(request())).rejects.toThrow(/other/);
  });
});
