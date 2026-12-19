import { beforeEach, describe, expect, it } from 'vitest';

import type { PlayChanges } from '@shared/systems/dnd5e/play-changes';

import { createSignedInClient } from '../../../../../../test/helpers/signed-in-client';
import {
  type CharacterUpdates,
  UpdateCharacterUseCase,
} from '../../application/update-character/update-character.use-case';
import { DnD5eCharacter } from '../../domain/entity/DnD5eCharacter';
import { Attributes } from '../../domain/value-object/Attributes';
import { HealthPoints } from '../../domain/value-object/HealthPoints';
import { SupabaseCharacterRepository } from './supabase-character.repository';

// CONC-D1: device A edits the sheet, device B (a page from before that) taps during play. The tap
// carries only what it spends, so what A typed stays.
describe('toques de jogo de uma página antiga (Integration)', () => {
  const RAGE = 'class:barbarian:rage';
  const OWN = 'custom:0193c0de-0000-7000-8000-000000000000';
  const box = { name: 'Amuleto', max: 3, recovery: [], source: 'item' as const };
  let ownerId: string;
  let repo: SupabaseCharacterRepository;
  let useCase: UpdateCharacterUseCase;
  let id: string;

  beforeEach(async () => {
    const owner = await createSignedInClient('owner');
    ownerId = owner.userId;
    repo = new SupabaseCharacterRepository(owner.client);
    useCase = new UpdateCharacterUseCase(repo);
    id = crypto.randomUUID();
    await repo.save(
      new DnD5eCharacter({
        id,
        name: 'Arani',
        ownerUsername: ownerId,
        attributes: new Attributes({ STR: 10 }),
        hp: new HealthPoints(10, 10),
        level: 5,
        spellSlots: { '1': { max: 4, used: 0 }, '2': { max: 2, used: 0 } },
        hitDice: { die: 'd8', spent: 0 },
        resources: { [RAGE]: { used: 0 }, [OWN]: { used: 0, custom: box } },
      }),
    );
  });

  const read = async () => (await repo.findById(id)) as DnD5eCharacter;
  const edit = async (updates: CharacterUpdates) =>
    useCase.execute({ id, ownerUsername: ownerId, updates, revision: (await read()).revision });
  const tap = (play: PlayChanges) =>
    useCase.execute({ id, ownerUsername: ownerId, updates: {}, play });

  it('o máximo do círculo mudado no outro aparelho fica', async () => {
    await edit({ spellSlots: { '1': { max: 3, used: 0 }, '2': { max: 2, used: 0 } } });
    await tap({ spellSlotsUsed: { '1': 1 } });
    expect((await read()).spellSlots).toEqual({
      '1': { max: 3, used: 1 },
      '2': { max: 2, used: 0 },
    });
  });

  it('o dado de vida trocado no outro aparelho fica', async () => {
    await edit({ hitDice: { die: 'd10', spent: 0 } });
    await tap({ hitDiceSpent: 1 });
    expect((await read()).hitDice).toEqual({ die: 'd10', spent: 1 });
  });

  it('os usos editados de um recurso ficam', async () => {
    await edit({ resources: { [RAGE]: { used: 0, overrides: { max: 6 } } } });
    await tap({ resourcesUsed: { [RAGE]: 1 } });
    expect((await read()).resources?.[RAGE]).toEqual({ used: 1, overrides: { max: 6 } });
  });

  it('um recurso próprio apagado não volta', async () => {
    await edit({ resources: { [OWN]: { used: 0 } } });
    await tap({ resourcesUsed: { [OWN]: 1 } });
    expect((await read()).resources).not.toHaveProperty(OWN);
  });

  it('o toque não sobe a revisão, e repetido dá o mesmo número', async () => {
    const { revision } = await read();
    await tap({ spellSlotsUsed: { '2': 1 }, hitDiceSpent: 2 });
    await tap({ spellSlotsUsed: { '2': 1 }, hitDiceSpent: 2 });
    const now = await read();
    expect(now.revision).toBe(revision);
    expect(now.spellSlots?.['2']).toEqual({ max: 2, used: 1 });
    expect(now.hitDice?.spent).toBe(2);
  });
});
