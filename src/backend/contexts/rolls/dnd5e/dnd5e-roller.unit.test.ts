import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import {
  DnD5eCharacter,
  type DnD5eCharacterOptions,
} from '@backend/contexts/characters/domain/entity/DnD5eCharacter';
import { Attributes } from '@backend/contexts/characters/domain/value-object/Attributes';
import { HealthPoints } from '@backend/contexts/characters/domain/value-object/HealthPoints';
import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { toHomebrewItemDto } from '@backend/contexts/homebrew/dnd5e/dnd5e-homebrew-items';
import { getItemCatalog } from '@backend/contexts/items/infrastructure/srd-items';

import { DiceError } from '@shared/dice/errors';

import { RollError, RollErrorCodes } from '../domain/RollError';
import type { ParticipantCondition } from '../domain/system-roller';
import { Dnd5eRoller } from './dnd5e-roller';

const roller = new Dnd5eRoller(getClassCatalog());

const sheet = (over: Partial<DnD5eCharacterOptions> = {}) =>
  new DnD5eCharacter({
    id: 'c1',
    name: 'Ana',
    ownerUsername: 'u1',
    attributes: new Attributes({ STR: 10, DEX: 14, CON: 12, INT: 10, WIS: 8, CHA: 16 }),
    hp: new HealthPoints(10, 10),
    level: 1,
    ...over,
  });

const roll = (
  character: DnD5eCharacter,
  what: string,
  {
    faces = [12],
    mode = 'normal' as const,
    conditions = [] as ParticipantCondition[],
  }: {
    faces?: number[];
    mode?: 'normal' | 'advantage' | 'disadvantage' | 'critical';
    conditions?: ParticipantCondition[];
  } = {},
) => roller.roll({ character, what, mode, conditions, stacks: [], random: faceSource(...faces) });

/** The non-dice parts as `TAG value`, to read the sum at a glance. */
const sum = (result: ReturnType<typeof roll>) =>
  result.result.parts.map((part) =>
    part.kind === 'tag' ? `${part.tag} ${part.value}` : part.kind === 'dice' ? 'd20' : part.value,
  );

const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof RollError || error instanceof DiceError) return error.code;
    throw error;
  }
  return 'no error';
};

describe('Dnd5eRoller: testes da ficha', () => {
  it('perícia: d20 + atributo da perícia, com o rótulo de cada parte', () => {
    const result = roll(sheet(), 'skill:stealth');
    expect(result.what).toBe('skill:stealth');
    expect(result.result.type).toBe('check');
    expect(sum(result)).toEqual(['d20', 'DEX 2']);
    expect(result.result.parts[1]).toMatchObject({ label: 'attributes.DEX' });
    expect(result.result.total).toBe(14);
    expect(result.displayTotal).toBe(14);
  });

  it('perícia com proficiência e com especialização (o dobro)', () => {
    const proficient = sheet({ level: 5, skills: { STEALTH: { isProficient: true } } });
    expect(sum(roll(proficient, 'skill:stealth'))).toEqual(['d20', 'DEX 2', 'PROF 3']);
    const expert = sheet({
      level: 5,
      skills: { STEALTH: { isProficient: true, expertise: true } },
    });
    const result = roll(expert, 'skill:sleight-of-hand');
    expect(result.what).toBe('skill:sleight-of-hand');
    expect(sum(result)).toEqual(['d20', 'DEX 2']);
    expect(sum(roll(expert, 'skill:stealth'))).toEqual(['d20', 'DEX 2', 'EXPERTISE 6']);
    expect(roll(expert, 'skill:stealth').result.parts[2]).toMatchObject({
      label: 'skills.expertise',
    });
  });

  it('Bardo 2014 nível 2: Pau para Toda Obra na perícia sem proficiência e no atributo puro', () => {
    const bard = sheet({ classStr: 'bard', level: 2, edition: '2014' });
    expect(sum(roll(bard, 'skill:stealth'))).toEqual(['d20', 'DEX 2', 'JACK_OF_ALL_TRADES 1']);
    expect(roll(bard, 'skill:stealth').result.parts[2]).toMatchObject({
      label: 'rolls.parts.jackOfAllTrades',
    });
    expect(sum(roll(bard, 'check:CHA'))).toEqual(['d20', 'CHA 3', 'JACK_OF_ALL_TRADES 1']);
  });

  it('sem edição a ficha segue 2014 nas regras; a classe é lida pelo id, sem caixa', () => {
    const bard = sheet({ classStr: ' Bard ', level: 2 });
    expect(sum(roll(bard, 'check:STR'))).toEqual(['d20', 'STR 0', 'JACK_OF_ALL_TRADES 1']);
  });

  it('Ladino 2014 nível 11: Talento Confiável sobe o d20 para 10 na perícia com proficiência', () => {
    const rogue = sheet({
      classStr: 'rogue',
      level: 11,
      edition: '2014',
      skills: { STEALTH: { isProficient: true } },
    });
    const result = roll(rogue, 'skill:stealth', { faces: [3] });
    expect(result.result.parts[0]).toMatchObject({
      principal: { natural: 3, minimum: { from: 3, to: 10, reason: 'reliable-talent' } },
    });
    expect(result.result.total).toBe(10 + 2 + 4);
  });

  it('teste de atributo puro (check:STR) e salvaguarda pela classe da edição', () => {
    expect(sum(roll(sheet(), 'check:STR'))).toEqual(['d20', 'STR 0']);
    const fighter = sheet({ classStr: 'fighter', level: 1, edition: '2024' });
    const save = roll(fighter, 'save:STR');
    expect(save.result.type).toBe('save');
    expect(sum(save)).toEqual(['d20', 'STR 0', 'PROF 2']);
    expect(sum(roll(fighter, 'save:WIS'))).toEqual(['d20', 'WIS -1']);
  });

  it('salvaguarda marcada à mão vence a classe; sem edição, só vale a marcada', () => {
    const off = sheet({
      classStr: 'fighter',
      edition: '2024',
      savingThrowProficiencies: { STR: false },
    });
    expect(sum(roll(off, 'save:STR'))).toEqual(['d20', 'STR 0']);
    const legacy = sheet({ classStr: 'fighter', savingThrowProficiencies: { WIS: true } });
    expect(sum(roll(legacy, 'save:STR'))).toEqual(['d20', 'STR 0']);
    expect(sum(roll(legacy, 'save:WIS'))).toEqual(['d20', 'WIS -1', 'PROF 2']);
  });

  it('iniciativa: a salva na ficha, sem somar nada de novo, com o rótulo "iniciativa da ficha"', () => {
    const result = roll(sheet({ initiative: 3 }), 'initiative');
    expect(result.what).toBe('initiative');
    expect(result.result.type).toBe('check');
    expect(sum(result)).toEqual(['d20', 'INITIATIVE 3']);
    expect(result.result.parts[1]).toMatchObject({ label: 'rolls.parts.sheetInitiative' });
    expect(result.warnings).toEqual([]);
  });

  it('iniciativa do Bardo 2014: avisa que o Pau para Toda Obra não foi somado', () => {
    const bard = sheet({ classStr: 'bard', level: 2, edition: '2014', initiative: 2 });
    const result = roll(bard, 'initiative');
    expect(sum(result)).toEqual(['d20', 'INITIATIVE 2']);
    expect(result.warnings).toEqual([{ code: 'jack-of-all-trades-initiative' }]);
  });

  it('vantagem rola dois d20 e fica com o maior', () => {
    const result = roll(sheet(), 'check:DEX', { faces: [5, 17], mode: 'advantage' });
    expect(result.result.total).toBe(19);
  });

  it('modo de dano num teste é recusado pelo motor, sem rolar', () => {
    expect(codeOf(() => roll(sheet(), 'skill:stealth', { mode: 'critical' }))).toBe(
      'mode-not-allowed',
    );
  });
});

describe('Dnd5eRoller: fórmula livre', () => {
  it('resolve as tags pela ficha e devolve o texto canônico', () => {
    const result = roll(sheet({ level: 5 }), 'free:d20+DEX+PROF+2', { faces: [10] });
    expect(result.what).toBe('free:1d20 + DEX + PROF + 2');
    expect(result.result.type).toBe('free');
    expect(result.result.total).toBe(10 + 2 + 3 + 2);
  });

  it('tag desconhecida ou em alias recusada, nunca vale 0', () => {
    expect(codeOf(() => roll(sheet(), 'free:1d20 + DES'))).toBe('unknown-tag');
    expect(codeOf(() => roll(sheet(), 'free:1d20 + dex'))).toBe('syntax');
  });

  it('total negativo aparece como é (não é dano)', () => {
    const result = roll(sheet(), 'free:1d4 - 5', { faces: [1] });
    expect(result.result.total).toBe(-4);
    expect(result.displayTotal).toBe(-4);
  });
});

describe('Dnd5eRoller: o que não rola', () => {
  it.each([
    ['action:abc:attack', RollErrorCodes.UNKNOWN_ROLL],
    ['skill:cooking', RollErrorCodes.UNKNOWN_ROLL],
    ['save:LUCK', RollErrorCodes.UNKNOWN_ROLL],
    ['save:dex', RollErrorCodes.UNKNOWN_ROLL],
    ['initiative:2', RollErrorCodes.UNKNOWN_ROLL],
    ['stealth', RollErrorCodes.UNKNOWN_ROLL],
  ])('%s → %s', (what, code) => {
    expect(codeOf(() => roll(sheet(), what))).toBe(code);
  });
});

describe('Dnd5eRoller: condições do combate (não aplicadas)', () => {
  const poisoned = { key: 'dnd5e:srd-5.2:condition:poisoned' };
  const stunned = { key: 'dnd5e:srd-5.2:condition:stunned' };

  it('avisa as que afetam esta rolagem e nada aplica', () => {
    const result = roll(sheet(), 'skill:stealth', { conditions: [poisoned, stunned] });
    expect(result.result.total).toBe(14);
    expect(result.warnings).toEqual([
      { code: 'condition-not-applied', condition: poisoned.key, effect: 'disadvantage' },
    ]);
    expect(roll(sheet(), 'save:DEX', { conditions: [poisoned, stunned] }).warnings).toEqual([
      { code: 'condition-not-applied', condition: stunned.key, effect: 'auto-fail' },
    ]);
  });

  it('fórmula livre: só com d20 principal', () => {
    expect(roll(sheet(), 'free:1d20', { conditions: [poisoned] }).warnings).toEqual([
      { code: 'condition-not-applied', condition: poisoned.key, effect: 'may-affect' },
    ]);
    expect(roll(sheet(), 'free:2d6', { faces: [1, 1], conditions: [poisoned] }).warnings).toEqual(
      [],
    );
  });

  it('os avisos das regras vêm antes dos das condições', () => {
    const bard = sheet({ classStr: 'bard', level: 2, edition: '2014' });
    expect(roll(bard, 'initiative', { conditions: [poisoned] }).warnings).toEqual([
      { code: 'jack-of-all-trades-initiative' },
      { code: 'condition-not-applied', condition: poisoned.key, effect: 'disadvantage' },
    ]);
  });
});

describe('Dnd5eRoller: ações (#366)', () => {
  const items = getItemCatalog();
  const armed = new Dnd5eRoller(getClassCatalog(), items);
  const DAGGER = 'dnd5e:srd-5.2:item:dagger';
  const what = `action:gen:${DAGGER}:melee`;
  const rollAction = (
    character: DnD5eCharacter,
    rolled: string,
    { equipped = true, mode = 'normal' as 'normal' | 'critical', faces = [12] } = {},
  ) =>
    armed.roll({
      character,
      what: rolled,
      mode,
      conditions: [{ key: 'dnd5e:srd-5.2:condition:poisoned' }],
      stacks: [{ ref: DAGGER, equipped }],
      random: faceSource(...faces),
    });

  it('acerto: tipo ataque, avisos de regra e de condição; dano sem condição', () => {
    const attack = rollAction(sheet({ edition: '2024' }), `${what}:attack`);
    expect(attack.result.type).toBe('attack');
    expect(attack.warnings).toEqual([
      { code: 'weapon-not-proficient' },
      {
        code: 'condition-not-applied',
        condition: 'dnd5e:srd-5.2:condition:poisoned',
        effect: 'disadvantage',
      },
    ]);
    const damage = rollAction(sheet({ edition: '2024' }), `${what}:damage:0`, {
      mode: 'critical',
      faces: [1, 4],
    });
    expect(damage.result.type).toBe('damage');
    expect(damage.result.total).toBe(1 + 4 + 2);
    expect(damage.warnings).toEqual([]);
  });

  // Prone and Invisible change attack rolls only, so they warn only if the roll reads as an attack
  it.each([
    ['prone', 'disadvantage'],
    ['invisible', 'advantage'],
  ])('%s: an attack roll gets the %s warning', (condition, effect) => {
    const key = `dnd5e:srd-5.2:condition:${condition}`;
    const attack = armed.roll({
      character: sheet({ edition: '2024' }),
      what: `${what}:attack`,
      mode: 'normal',
      conditions: [{ key }],
      stacks: [{ ref: DAGGER, equipped: true }],
      random: faceSource(12),
    });
    expect(attack.warnings).toContainEqual({
      code: 'condition-not-applied',
      condition: key,
      effect,
    });
  });

  it('Campeão: faixa 19 marca o crítico e vai na resposta', () => {
    const champion = sheet({
      classStr: 'fighter',
      subclass: 'Champion',
      level: 3,
      edition: '2024',
    });
    const attack = rollAction(champion, `${what}:attack`, { faces: [19] });
    expect(attack.result.markers?.critical).toBe(true);
    expect(attack.critRange).toEqual({ from: 19, rule: 'improved-critical' });
  });

  it('arma desequipada: roll_error_item_not_equipped', () => {
    expect(codeOf(() => rollAction(sheet(), `${what}:attack`, { equipped: false }))).toBe(
      RollErrorCodes.ITEM_NOT_EQUIPPED,
    );
  });

  describe('arma homebrew', () => {
    const KEY = 'dnd5e:homebrew:item:3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b';
    const blade = {
      ...items.find(DAGGER)!,
      key: KEY,
      id: '3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b',
      name: 'Moonblade',
      damage: { dice: '2d6', type: 'radiant' },
      properties: [],
      weaponCategory: 'martial' as const,
      homebrew: { updatedAt: '2026-12-13T00:00:00Z', archived: false },
    };
    const rollBlade = (rolled: string, stackItem: typeof blade | undefined, faces = [3, 4]) =>
      armed.roll({
        character: sheet({ edition: '2024' }),
        what: rolled,
        mode: 'normal',
        conditions: [],
        stacks: [{ ref: KEY, equipped: true, ...(stackItem && { item: stackItem }) }],
        random: faceSource(...faces),
      });

    it('rola o dano do item que veio com a pilha, com o atributo da arma', () => {
      const damage = rollBlade(`action:gen:${KEY}:melee:damage:0`, blade);
      expect(damage.result.type).toBe('damage');
      // 2d6 (3 + 4) + the STR modifier, read from a plain STR check on the same sheet
      const str = roll(sheet({ edition: '2024' }), 'check:STR', { faces: [10] }).result.total - 10;
      expect(damage.result.total).toBe(3 + 4 + str);
    });

    it('cabe no limite do what (140)', () => {
      expect(`action:gen:${KEY}:thrown:damage:3`.length).toBeLessThanOrEqual(140);
    });

    it('sem o item (outra pessoa, ou arquivado e ilegível), a ação não existe', () => {
      expect(codeOf(() => rollBlade(`action:gen:${KEY}:melee:attack`, undefined))).toBe(
        RollErrorCodes.UNKNOWN_ROLL,
      );
    });

    // The facts bring a homebrew item only for an equipped stack: unequipped, there is no item
    it('guardada na mochila: diz que não está equipada, não que a rolagem é desconhecida', () => {
      expect(
        codeOf(() =>
          armed.roll({
            character: sheet({ edition: '2024' }),
            what: `action:gen:${KEY}:melee:attack`,
            mode: 'normal',
            conditions: [],
            stacks: [{ ref: KEY, equipped: false }],
            random: faceSource(10),
          }),
        ),
      ).toBe(RollErrorCodes.ITEM_NOT_EQUIPPED);
    });

    it('equipada com os dados estragados: não rola, e diz por quê', () => {
      const damaged = { ...blade, homebrew: { ...blade.homebrew, invalid: true as const } };
      for (const rolled of ['attack', 'damage:0']) {
        expect(codeOf(() => rollBlade(`action:gen:${KEY}:melee:${rolled}`, damaged))).toBe(
          RollErrorCodes.ITEM_DATA_INVALID,
        );
      }
    });
  });

  // The whole way, from the file and from a saved entry: kind, proficiency, ability and dice
  it.each(['srd-5.1', 'srd-5.2'])('o dardo homebrew rola igual ao dardo do %s', (source) => {
    const book = items.find(`dnd5e:${source}:item:dart`)!;
    const mine = toHomebrewItemDto({
      id: '3f1c2b9a-4d5e-4f60-8a7b-1c2d3e4f5a6b',
      ownerId: 'u1',
      system: 'dnd_5e',
      type: 'item',
      name: 'Star dart',
      data: {
        edition: book.edition,
        category: 'weapon',
        weapon: {
          weaponCategory: 'simple',
          weaponKind: 'ranged',
          damage: book.damage,
          properties: book.properties,
          range: book.range,
        },
      },
      schemaVersion: 1,
      createdAt: '',
      updatedAt: '',
      archivedAt: null,
    });
    const rollDart = (item: typeof book, rolled: string, STR: number, classStr: string) => {
      const { what, ...outcome } = armed.roll({
        character: sheet({
          edition: book.edition,
          classStr,
          attributes: new Attributes({ STR, DEX: 16, CON: 10, INT: 10, WIS: 10, CHA: 10 }),
        }),
        what: `action:gen:${item.key}:ranged:${rolled}`,
        mode: 'normal',
        conditions: [],
        stacks: [{ ref: item.key, equipped: true, item }],
        random: faceSource(3),
      });
      expect(what).toContain(item.key);
      return outcome;
    };
    for (const STR of [8, 18]) {
      for (const classStr of ['fighter', '']) {
        for (const rolled of ['attack', 'damage:0']) {
          const ofBook = rollDart(book, rolled, STR, classStr);
          expect(rollDart(mine, rolled, STR, classStr)).toEqual(ofBook);
          const ability = STR === 18 ? 4 : 3;
          const prof = rolled === 'attack' && classStr ? 2 : 0;
          expect(ofBook.result.total).toBe(3 + ability + prof);
        }
      }
    }
  });

  it('o maior id gerado das duas fontes cabe no limite do what (140)', () => {
    const longest = items
      .list()
      .filter((item) => item.damage)
      .map((item) => `action:gen:${item.key}:thrown:damage:3`)
      .reduce((a, b) => (b.length > a.length ? b : a));
    expect(longest.length).toBeLessThanOrEqual(140);
  });
});
