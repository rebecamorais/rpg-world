import { describe, expect, it } from 'vitest';

import { DnD5eCharacter } from '../domain/entity/DnD5eCharacter';
import { Attributes } from '../domain/value-object/Attributes';
import { HealthPoints } from '../domain/value-object/HealthPoints';
import type { CharacterContext } from '../index';
import { makeCharactersApi } from './characters.api';

// The sheet compares this answer with what the tap meant, to know it is behind (`playIgnored`,
// `staleWriteIgnored`): a field missing here would silence that.
describe('makeCharactersApi.update', () => {
  const saved = new DnD5eCharacter({
    id: 'c1',
    name: 'Morrigan',
    ownerUsername: 'owner-1',
    attributes: new Attributes({ CHA: 16 }),
    hp: new HealthPoints(30, 30),
    level: 5,
    spellSlots: { '1': { max: 4, used: 1 } },
    spellPoints: { max: 10, current: 4 },
    hitDice: { die: 'd8', spent: 2 },
  });
  const api = makeCharactersApi({ update: async () => saved } as unknown as CharacterContext);
  const save = (revision?: number) =>
    api.update({ id: 'c1', ownerUsername: 'owner-1', updates: {}, revision });

  it('sem a revisão (um toque), responde os gastos como ficaram salvos', async () => {
    expect(await save()).toEqual({
      id: 'c1',
      revision: saved.revision,
      level: 5,
      spellSlots: { '1': { max: 4, used: 1 } },
      spellPoints: { max: 10, current: 4 },
      hitDice: { die: 'd8', spent: 2 },
      resources: {},
    });
  });

  it('com a revisão, só a nova: quem salvou sabia de tudo', async () => {
    expect(await save(0)).toEqual({ id: 'c1', revision: saved.revision });
  });
});
