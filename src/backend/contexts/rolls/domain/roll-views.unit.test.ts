import { describe, expect, it } from 'vitest';

import { type CompletedRoll, toPrivateRoll, toPublicRoll } from './roll-views';

const roll: CompletedRoll = {
  rollId: 'roll-1',
  actorId: 'gm',
  characterId: 'ana',
  characterIsNpc: false,
  target: { kind: 'party', partyId: 'x' },
  hidden: false,
  what: 'skill:stealth',
  result: {
    type: 'check',
    mode: 'advantage',
    parts: [
      {
        kind: 'dice',
        sign: 1,
        count: 1,
        faces: 20,
        rolls: [4, 15],
        subtotal: 15,
        principal: { kept: 1, natural: 15 },
      },
      { kind: 'tag', sign: 1, tag: 'DEX', label: 'attributes.DEX', value: 3 },
    ],
    total: 18,
    markers: { natural20: false, natural1: false, critical: false },
  },
  displayTotal: 18,
  warnings: [
    {
      code: 'condition-not-applied',
      condition: 'dnd5e:srd-5.2:condition:exhaustion',
      level: 2,
      effect: 'penalty',
      value: -4,
    },
    { code: 'remarkable-athlete-advantage' },
  ],
};

// The two shapes of a roll (rolls design, section 7, F16): what the roller gets and what the
// party's channel gets are built by different functions, and only the first has the warnings
describe('resposta privada × evento público', () => {
  it('a resposta privada leva tudo, com os avisos de não aplicado e se publicou', () => {
    expect(toPrivateRoll(roll, true)).toEqual({
      rollId: 'roll-1',
      actorId: 'gm',
      characterId: 'ana',
      target: 'party:x',
      hidden: false,
      what: 'skill:stealth',
      type: 'check',
      mode: 'advantage',
      parts: roll.result.parts,
      markers: roll.result.markers,
      total: 18,
      displayTotal: 18,
      warnings: roll.warnings,
      published: true,
    });
  });

  it('o id do pedido volta na resposta privada e no evento quando veio, e só então', () => {
    expect(toPrivateRoll({ ...roll, requestId: 'req-1' }, true)).toMatchObject({
      requestId: 'req-1',
    });
    // The party's event carries it too: that is how a tab recognises its own roll
    expect(toPublicRoll({ ...roll, requestId: 'req-1' })).toMatchObject({ requestId: 'req-1' });
    expect(toPrivateRoll(roll, true)).not.toHaveProperty('requestId');
  });

  it('o evento público leva só o que a mesa pode ver: nenhum aviso, destino ou hidden', () => {
    const event = toPublicRoll(roll);
    expect(Object.keys(event).sort()).toEqual(
      [
        'actorId',
        'characterId',
        'displayTotal',
        'markers',
        'mode',
        'parts',
        'rollId',
        'total',
        'type',
        'what',
      ].sort(),
    );
    expect(JSON.stringify(event)).not.toContain('condition');
    expect(JSON.stringify(event)).not.toContain('remarkable-athlete');
  });

  it('as duas formas concordam no que é comum: mesma rolagem, mesmas partes, mesmo total', () => {
    const mine = toPrivateRoll(roll, false);
    const event = toPublicRoll(roll);
    for (const key of Object.keys(event) as (keyof typeof event)[]) {
      expect(event[key]).toEqual(mine[key]);
    }
    const onlyPrivate = Object.keys(mine).filter((key) => !(key in event));
    expect(onlyPrivate.sort()).toEqual(['hidden', 'published', 'target', 'warnings']);
  });

  it('NPC do mestre: o evento público não leva o id da ficha, a resposta privada leva', () => {
    const npcRoll: CompletedRoll = { ...roll, characterId: 'goblin', characterIsNpc: true };
    expect(toPublicRoll(npcRoll).characterId).toBeNull();
    expect(toPrivateRoll(npcRoll, true).characterId).toBe('goblin');
  });

  it('o evento público é uma cópia: mexer nele não muda a resposta', () => {
    const event = toPublicRoll(roll);
    event.parts.pop();
    expect(roll.result.parts).toHaveLength(2);
  });

  it('sem marcadores (fórmula sem d20 principal), nenhuma das duas inventa', () => {
    const plain = {
      ...roll,
      result: { ...roll.result, type: 'free' as const, markers: undefined },
    };
    expect('markers' in toPrivateRoll(plain, false)).toBe(false);
    expect('markers' in toPublicRoll(plain)).toBe(false);
  });
});

describe('ações (#366)', () => {
  const attack: CompletedRoll = {
    ...roll,
    what: 'action:00000000-0000-4000-8000-000000000001:attack',
    critRange: { from: 19, rule: 'improved-critical' },
    action: { label: 'Golpe certeiro', itemRef: 'dnd5e:srd-5.2:item:dagger' },
  };

  it('a faixa de crítico vai só na resposta privada', () => {
    expect(toPrivateRoll(attack, true).critRange).toEqual({ from: 19, rule: 'improved-critical' });
    expect(toPublicRoll(attack)).not.toHaveProperty('critRange');
  });

  it('o nome escrito e o item da ação salva vão aos dois, montados pelo servidor', () => {
    expect(toPublicRoll(attack)).toMatchObject({
      label: 'Golpe certeiro',
      itemRef: 'dnd5e:srd-5.2:item:dagger',
    });
    expect(toPrivateRoll(attack, false)).toMatchObject({ label: 'Golpe certeiro' });
  });

  it('sem ação, nenhum dos campos aparece', () => {
    expect(toPublicRoll(roll)).not.toHaveProperty('label');
    expect(toPublicRoll(roll)).not.toHaveProperty('itemRef');
    expect(toPrivateRoll(roll, false)).not.toHaveProperty('critRange');
  });

  // Owner's decision of 2026-12-09: an action's name could give away the monster
  describe('rolagem pública do mestre por um NPC', () => {
    const bite: CompletedRoll = { ...attack, characterId: 'dragon', characterIsNpc: true };

    it('o evento não leva o NPC, o nome da ação nem a arma; a categoria, os dados e o total sim', () => {
      const event = toPublicRoll(bite);
      expect(event).toEqual({
        rollId: 'roll-1',
        actorId: 'gm',
        characterId: null,
        what: 'action:undisclosed:attack',
        type: roll.result.type,
        mode: 'advantage',
        parts: roll.result.parts,
        markers: roll.result.markers,
        total: 18,
        displayTotal: 18,
      });
    });

    it('o id de uma ação gerada traz a arma: também não vai', () => {
      const what = 'action:gen:dnd5e:srd-5.1:item:dagger:melee:damage:0';
      const event = toPublicRoll({ ...bite, what, action: undefined });
      expect(JSON.stringify(event)).not.toContain('dagger');
      expect(event.what).toBe('action:undisclosed:damage:0');
    });

    it('a resposta do mestre continua completa', () => {
      expect(toPrivateRoll(bite, true)).toMatchObject({
        characterId: 'dragon',
        what: attack.what,
        label: 'Golpe certeiro',
        itemRef: 'dnd5e:srd-5.2:item:dagger',
      });
    });
  });
});
