import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import {
  DnD5eCharacter,
  type DnD5eCharacterOptions,
} from '@backend/contexts/characters/domain/entity/DnD5eCharacter';
import { Attributes } from '@backend/contexts/characters/domain/value-object/Attributes';
import { HealthPoints } from '@backend/contexts/characters/domain/value-object/HealthPoints';
import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import { evaluate } from '@shared/dice/roll';
import {
  SheetRollError,
  checkDisplay,
  rollSheetOf,
  sheetRoll,
} from '@shared/systems/dnd5e/dice/sheet-roll';

import { Dnd5eRoller } from './dnd5e-roller';
import { rollSheetOfCharacter } from './roll-sheet';

const classes = getClassCatalog();
const roller = new Dnd5eRoller(classes);

const character = (over: Partial<DnD5eCharacterOptions> = {}) =>
  new DnD5eCharacter({
    id: 'c1',
    name: 'Ana',
    ownerUsername: 'u1',
    attributes: new Attributes({ STR: 10, DEX: 14, CON: 12, INT: 10, WIS: 8, CHA: 16 }),
    hp: new HealthPoints(10, 10),
    level: 1,
    ...over,
  });

const SHEETS: Record<string, Partial<DnD5eCharacterOptions>> = {
  'Bardo 2014 nível 2': { classStr: 'bard', level: 2, edition: '2014', initiative: 2 },
  'Bardo 2024 nível 5': { classStr: 'bard', level: 5, edition: '2024' },
  'Ladino 11': {
    classStr: 'rogue',
    level: 11,
    edition: '2014',
    skills: { STEALTH: { isProficient: true }, SLEIGHT_OF_HAND: { isProficient: true } },
  },
  'Campeão 2014 nível 3': { classStr: 'fighter', subclass: 'Champion', level: 3, edition: '2014' },
  'Campeão 2024 nível 3': { classStr: 'fighter', subclass: 'Champion', level: 3, edition: '2024' },
  'ficha sem edição': { classStr: 'bard', level: 3 },
};

const WHATS = [
  'save:DEX',
  'check:STR',
  'skill:stealth',
  'skill:sleight-of-hand',
  'initiative',
  'free:1d20 + DEX',
];

describe('sheetRoll: a mesma soma que o Dnd5eRoller', () => {
  for (const [name, over] of Object.entries(SHEETS)) {
    for (const what of WHATS) {
      it(`${name}: ${what}`, () => {
        const entity = character(over);
        const prepared = sheetRoll(rollSheetOfCharacter(entity), what, { classes });
        const local = evaluate(prepared.formula, {
          type: prepared.type,
          mode: 'normal',
          resolve: prepared.resolve,
          random: faceSource(7),
          ...(prepared.minPrincipal && { minPrincipal: prepared.minPrincipal }),
        });
        const server = roller.roll({
          character: entity,
          what,
          mode: 'normal',
          conditions: [],
          stacks: [],
          random: faceSource(7),
        });
        expect(prepared.what).toBe(server.what);
        expect(local).toEqual(server.result);
        expect(prepared.warnings).toEqual(server.warnings);
      });
    }
  }

  it('Ladino 11: o mínimo do Talento Confiável vem pronto para o motor', () => {
    const prepared = sheetRoll(
      rollSheetOfCharacter(character(SHEETS['Ladino 11'])),
      'skill:stealth',
      {
        classes,
      },
    );
    expect(prepared.minPrincipal).toEqual({ value: 10, reason: 'reliable-talent' });
  });

  it.each([['skill:cooking'], ['save:LUCK'], ['stealth'], ['initiative:2']])(
    '%s desconhecido lança o erro tipado',
    (what) => {
      expect(() => sheetRoll(rollSheetOfCharacter(character()), what, { classes })).toThrow(
        SheetRollError,
      );
    },
  );
});

describe('rollSheetOf: a classe por uma função só', () => {
  it('a classe pelo nome traduzido ("Bardo") vale como a do id, na tela e na rota', () => {
    const byName = character({ classStr: 'Bardo', level: 2, edition: '2014' });
    const byId = character({ classStr: 'bard', level: 2, edition: '2014' });
    expect(rollSheetOfCharacter(byName).classId).toBe('bard');
    const server = roller.roll({
      character: byName,
      what: 'check:STR',
      mode: 'normal',
      conditions: [],
      stacks: [],
      random: faceSource(10),
    });
    expect(server.result.total).toBe(
      roller.roll({
        character: byId,
        what: 'check:STR',
        mode: 'normal',
        conditions: [],
        stacks: [],
        random: faceSource(10),
      }).result.total,
    );
    expect(checkDisplay(rollSheetOfCharacter(byName), 'check:STR', { classes }).total).toBe(
      server.result.total - 10,
    );
  });

  it('texto livre que não é classe não tem classe', () => {
    expect(rollSheetOfCharacter(character({ classStr: 'Artífice' })).classId).toBeNull();
  });

  it('o adaptador da entidade e o retrato do DTO são o mesmo', () => {
    const entity = character({ classStr: 'Bardo', level: 4, edition: '2024', race: 'Gnomo' });
    expect(rollSheetOfCharacter(entity)).toEqual(
      rollSheetOf(entity.toJSON() as unknown as Parameters<typeof rollSheetOf>[0]),
    );
  });

  it('pontos de magia chegam à rota: os espaços antigos salvos não limitam', () => {
    const entity = character({
      classStr: 'sorcerer',
      spellcastingSystem: 'points',
      spellSlots: { '1': { max: 4, used: 0 } },
    });
    expect(rollSheetOfCharacter(entity).castsWithPoints).toBe(true);
    expect(rollSheetOfCharacter(entity)).toEqual(
      rollSheetOf(entity.toJSON() as unknown as Parameters<typeof rollSheetOf>[0]),
    );
  });
});

describe('o estado do pacto chega à rota', () => {
  it('os recursos salvos vão para a ficha de rolagem, igual ao retrato do DTO', () => {
    const entity = character({
      classStr: 'warlock',
      level: 5,
      edition: '2014',
      resources: { 'class:warlock:pact-slots': { used: 1 } },
    });
    expect(rollSheetOfCharacter(entity).resources).toEqual({
      'class:warlock:pact-slots': { used: 1 },
    });
    expect(rollSheetOfCharacter(entity)).toEqual(
      rollSheetOf(entity.toJSON() as unknown as Parameters<typeof rollSheetOf>[0]),
    );
  });
});

describe('checkDisplay', () => {
  it('o total sem o d20, com a meia proficiência à parte', () => {
    const bard = rollSheetOfCharacter(character({ classStr: 'bard', level: 2, edition: '2014' }));
    expect(checkDisplay(bard, 'check:STR', { classes })).toEqual({
      total: 1,
      half: { value: 1, base: 0, rule: 'jack-of-all-trades' },
    });
    expect(checkDisplay(bard, 'skill:stealth', { classes })).toEqual({
      total: 3,
      half: { value: 1, base: 2, rule: 'jack-of-all-trades' },
    });
  });

  it('sem meia proficiência, só o total', () => {
    const sheet = rollSheetOfCharacter(
      character({ level: 5, skills: { STEALTH: { isProficient: true } } }),
    );
    expect(checkDisplay(sheet, 'skill:stealth', { classes })).toEqual({ total: 5 });
    expect(
      checkDisplay(rollSheetOfCharacter(character({ initiative: 3 })), 'initiative', { classes }),
    ).toEqual({
      total: 3,
    });
  });

  it('não é teste da ficha: erro tipado', () => {
    expect(() => checkDisplay(rollSheetOfCharacter(character()), 'free:1d20', { classes })).toThrow(
      SheetRollError,
    );
  });
});
