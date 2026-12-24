import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';

import { createSignedInClient } from '../../../../../../test/helpers/signed-in-client';
import { DnD5eCharacter } from '../../../characters/domain/entity/DnD5eCharacter';
import { Attributes } from '../../../characters/domain/value-object/Attributes';
import { HealthPoints } from '../../../characters/domain/value-object/HealthPoints';
import { SupabaseCharacterRepository } from '../../../characters/infrastructure/repositories/supabase-character.repository';
import { Lore } from '../../domain/Lore';
import { SupabaseLoreRepository } from './supabase-lore.repository';

// A tela manda só os campos editados (outro aparelho pode ter salvo os demais), então o upsert não
// pode apagar as colunas que ficaram de fora.
describe('lore salva em parte (Integration)', () => {
  let ownerId: string;
  let client: SupabaseClient;
  let characterId: string;
  let repo: SupabaseLoreRepository;

  beforeEach(async () => {
    const owner = await createSignedInClient('owner');
    ownerId = owner.userId;
    client = owner.client;
    repo = new SupabaseLoreRepository(client);
    characterId = crypto.randomUUID();
    await new SupabaseCharacterRepository(client).save(
      new DnD5eCharacter({
        id: characterId,
        name: 'Bilbo',
        ownerUsername: ownerId,
        attributes: new Attributes({ WIS: 12 }),
        hp: new HealthPoints(9, 9),
        level: 1,
        classStr: 'rogue',
        edition: '2014',
      }),
    );
  });

  const save = (fields: Record<string, string>) => repo.save(characterId, Lore.fromJSON(fields));

  it('salvar um campo não mexe no outro', async () => {
    await save({ age: '50', personalityTraits: 'Curious' });
    await save({ age: '51' });

    const lore = await repo.findByCharacterId(characterId);
    expect(lore?.age).toBe('51');
    expect(lore?.personalityTraits).toBe('Curious');
  });

  it('um campo apagado fica vazio, e o outro fica', async () => {
    await save({ age: '50', personalityTraits: 'Curious' });
    await save({ personalityTraits: '' });

    const lore = await repo.findByCharacterId(characterId);
    expect(lore?.age).toBe('50');
    expect(lore?.personalityTraits).toBe('');
  });
});
