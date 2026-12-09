import { faceSource } from '@tests/helpers/dice-random';
import { describe, expect, it } from 'vitest';

import { DnD5eCharacter } from '@backend/contexts/characters/domain/entity/DnD5eCharacter';
import { Attributes } from '@backend/contexts/characters/domain/value-object/Attributes';
import { HealthPoints } from '@backend/contexts/characters/domain/value-object/HealthPoints';
import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';
import { getItemCatalog } from '@backend/contexts/items/infrastructure/srd-items';
import { Dnd5eRoller } from '@backend/contexts/rolls/dnd5e/dnd5e-roller';

import { rollSheetOf } from '@shared/systems/dnd5e/dice/sheet-roll';
import type { DnD5eCharacter as SheetDto } from '@shared/systems/dnd5e/types';

import { rollLocally } from './local-roll';

const classes = getClassCatalog();
const items = getItemCatalog();
const DAGGER = 'dnd5e:srd-5.2:item:dagger';
const stacks = [{ ref: DAGGER, equipped: true }];

const entity = new DnD5eCharacter({
  id: 'c1',
  name: 'Mirela',
  ownerUsername: 'u1',
  attributes: new Attributes({ STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 8, CHA: 16 }),
  hp: new HealthPoints(10, 10),
  level: 2,
  classStr: 'Bardo',
  edition: '2014',
});
const sheet = rollSheetOf(entity.toJSON() as unknown as SheetDto);

describe('rollLocally', () => {
  it.each([
    ['skill:stealth', 'normal'],
    ['check:STR', 'advantage'],
    ['initiative', 'disadvantage'],
    [`action:gen:${DAGGER}:melee:attack`, 'normal'],
    [`action:gen:${DAGGER}:melee:damage:0`, 'critical'],
    ['free:2d6 + DEX', 'normal'],
  ] as const)(
    '%s (%s): a mesma soma que a rota para a mesma ficha e os mesmos dados',
    (what, mode) => {
      const local = rollLocally(sheet, what, mode, {
        classes,
        stacks,
        items: (ref) => items.find(ref),
        random: faceSource(7, 13, 4),
        newId: () => 'x',
      });
      const server = new Dnd5eRoller(classes, items).roll({
        character: entity,
        what,
        mode,
        conditions: [],
        stacks,
        random: faceSource(7, 13, 4),
      });
      expect(local).toMatchObject({
        id: 'local:x',
        local: true,
        what: server.what,
        parts: server.result.parts,
        total: server.result.total,
        displayTotal: server.displayTotal,
        warnings: server.warnings,
      });
      expect(local).not.toHaveProperty('published');
    },
  );
});
