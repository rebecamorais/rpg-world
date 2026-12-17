import { beforeEach, describe, expect, it } from 'vitest';

import { getClassCatalog } from '@backend/contexts/classes/infrastructure/srd-classes';

import {
  keepPactTogether,
  pactSlotsOf,
  separatePactSlots,
  setPactUsed,
} from '@shared/systems/dnd5e/pact-slots';
import type { DnD5eCharacter as Sheet } from '@shared/systems/dnd5e/types';

import { SupabaseFactory } from '@lib/supabase';

import { createSignedInClient } from '../../../../../../test/helpers/signed-in-client';
import { CreateCharacterUseCase } from '../../application/create-character/create-character.use-case';
import {
  type CharacterUpdates,
  UpdateCharacterUseCase,
} from '../../application/update-character/update-character.use-case';
import { DnD5eCharacter } from '../../domain/entity/DnD5eCharacter';
import { Attributes } from '../../domain/value-object/Attributes';
import { HealthPoints } from '../../domain/value-object/HealthPoints';
import { SupabaseCharacterRepository } from './supabase-character.repository';

describe('edição e recursos de classe (Integration)', () => {
  let ownerId: string;
  let repo: SupabaseCharacterRepository;
  let characterId: string;

  beforeEach(async () => {
    const owner = await createSignedInClient('owner');
    ownerId = owner.userId;
    repo = new SupabaseCharacterRepository(owner.client);
    characterId = crypto.randomUUID();
    await repo.save(
      new DnD5eCharacter({
        id: characterId,
        name: 'Monge',
        ownerUsername: ownerId,
        attributes: new Attributes({ STR: 10 }),
        hp: new HealthPoints(10, 10),
        level: 5,
        edition: '2024',
        resources: { 'class:monk:ki': { used: 2 } },
      }),
    );
  });

  it('salva e relê a edição e os recursos', async () => {
    const found = (await repo.findById(characterId)) as DnD5eCharacter;

    expect(found.edition).toBe('2024');
    expect(found.resources).toEqual({ 'class:monk:ki': { used: 2 } });
  });

  it('grava dnd_5e no banco e devolve dnd5e no domínio', async () => {
    const { data: row } = await SupabaseFactory.createAdmin()
      .from('characters')
      .select('system')
      .eq('id', characterId)
      .single();

    expect(row?.system).toBe('dnd_5e');
    expect((await repo.findById(characterId))?.system).toBe('dnd5e');
  });

  it('atualizar um recurso pelo caso de uso mantém os que já estavam salvos', async () => {
    const useCase = new UpdateCharacterUseCase(repo);

    await useCase.execute({
      id: characterId,
      ownerUsername: ownerId,
      updates: { resources: { 'class:monk:x': { used: 1 } } },
    });

    const found = (await repo.findById(characterId)) as DnD5eCharacter;
    expect(found.edition).toBe('2024');
    expect(found.resources).toEqual({
      'class:monk:ki': { used: 2 },
      'class:monk:x': { used: 1 },
    });
  });

  it('caixinha própria e edição da classe vão e voltam do banco; excluir tira a própria', async () => {
    const useCase = new UpdateCharacterUseCase(repo);
    const OWN = 'custom:0193a1b2-0000-7000-8000-000000000001';
    const ring = {
      name: 'Anel da Sorte',
      max: 3,
      recovery: [{ rest: 'long' as const, amount: 'all' as const }],
      color: '#ef4444',
      description: 'Rola de novo um d20.',
      source: 'item' as const,
    };
    const ki = { used: 2, hidden: true, overrides: { max: 4, name: 'Chi' } };

    await useCase.execute({
      id: characterId,
      ownerUsername: ownerId,
      updates: { resources: { 'class:monk:ki': ki, [OWN]: { used: 1, custom: ring } } },
    });
    const saved = (await repo.findById(characterId)) as DnD5eCharacter;
    expect(saved.resources).toEqual({ 'class:monk:ki': ki, [OWN]: { used: 1, custom: ring } });

    await useCase.execute({
      id: characterId,
      ownerUsername: ownerId,
      updates: { resources: { [OWN]: { used: 0 } } },
    });
    const after = (await repo.findById(characterId)) as DnD5eCharacter;
    expect(after.resources).toEqual({ 'class:monk:ki': ki });
  });

  describe('espaços de pacto (FICHA-5)', () => {
    const KEY = 'class:warlock:pact-slots';
    const sheet = async (id: string) => (await repo.findById(id)) as DnD5eCharacter;
    const update = (id: string, updates: CharacterUpdates, revision?: number) =>
      new UpdateCharacterUseCase(repo, undefined, getClassCatalog()).execute({
        id,
        ownerUsername: ownerId,
        updates,
        revision,
      });

    it.each(['2014', '2024'] as const)(
      'bruxo novo em %s: nasce com eles, e gastar volta do banco sem subir a revisão',
      async (edition) => {
        const { id } = await new CreateCharacterUseCase(repo, getClassCatalog()).execute({
          name: 'Morrigan',
          ownerUsername: ownerId,
          edition,
          class: 'warlock',
          level: 5,
        });
        const born = await sheet(id);
        expect(born.resources).toEqual({ [KEY]: { used: 0 } });

        await update(id, { resources: { [KEY]: { used: 1 } } });
        const spent = await sheet(id);
        expect(spent.resources).toEqual({ [KEY]: { used: 1 } });
        expect(spent.spellSlots).toBeUndefined();
        // Play, like any other slot: a draft open elsewhere still saves
        expect(spent.revision).toBe(born.revision);
      },
    );

    it('as duas reservas gastas ao mesmo tempo, uma em cada aparelho: nenhuma se perde', async () => {
      await update(characterId, {
        class: 'warlock',
        spellSlots: { '1': { max: 4, used: 0 } },
        resources: { [KEY]: { used: 0 } },
      });
      await Promise.all([
        update(characterId, { resources: { [KEY]: { used: 1 } } }),
        update(characterId, { spellSlots: { '1': { max: 4, used: 1 } } }),
      ]);
      const after = await sheet(characterId);
      expect(after.resources?.[KEY]).toEqual({ used: 1 });
      expect(after.spellSlots).toEqual({ '1': { max: 4, used: 1 } });
    });

    it('separar e voltar, como a ficha manda: um salvamento só, e sobe a revisão', async () => {
      await update(characterId, { class: 'warlock', spellSlots: { '3': { max: 2, used: 1 } } });
      const before = await sheet(characterId);

      await update(
        characterId,
        { spellSlots: {}, resources: { [KEY]: { used: 1 } } },
        before.revision,
      );
      const separated = await sheet(characterId);
      expect(separated.spellSlots).toEqual({});
      expect(separated.resources).toEqual({ 'class:monk:ki': { used: 2 }, [KEY]: { used: 1 } });
      expect(separated.revision).toBeGreaterThan(before.revision);

      await update(
        characterId,
        {
          spellSlots: { '3': { max: 2, used: 2 } },
          resources: { [KEY]: { used: 0, hidden: true } },
        },
        separated.revision,
      );
      const back = await sheet(characterId);
      expect(back.spellSlots).toEqual({ '3': { max: 2, used: 2 } });
      expect(back.resources?.[KEY]).toEqual({ used: 0, hidden: true });
    });

    it('segundo aparelho com a ficha velha: o toque não traz a linha de volta, e a resposta é recusada', async () => {
      const content = getClassCatalog().resources('2024', 'warlock');
      await update(characterId, { class: 'warlock', spellSlots: { '1': { max: 4, used: 0 } } });
      const stale = await sheet(characterId);
      const copy = stale.toJSON() as unknown as Sheet;

      // No row of the pact level to move: the answer alone has to move the revision
      await update(characterId, separatePactSlots(content)(copy), stale.revision);
      await update(characterId, { resources: { [KEY]: { used: 1, hidden: false } } });
      const there = await sheet(characterId);
      expect(there.revision).toBeGreaterThan(stale.revision);

      await expect(
        update(characterId, keepPactTogether(content)(copy), stale.revision),
      ).rejects.toThrow('character_error_conflict');

      await update(characterId, {
        spellSlots: { '1': { max: 4, used: 1 }, '3': { max: 2, used: 1 } },
      });
      const after = await sheet(characterId);
      expect(after.spellSlots).toEqual({ '1': { max: 4, used: 1 } });
      expect(after.resources?.[KEY]).toEqual({ used: 1, hidden: false });
      expect(after.revision).toBe(there.revision);
    });

    describe('a página ainda mostra o pacto separado, e outro aparelho os juntou de novo (B1)', () => {
      const ROW = { max: 2, used: 1 };
      const BACK = {
        spellSlots: { '1': { max: 4, used: 0 }, '3': ROW },
        pact: { used: 0, hidden: true },
      };
      const slots = async () => {
        const { spellSlots, resources, revision } = await sheet(characterId);
        return { spellSlots, pact: resources?.[KEY], revision };
      };

      /** Separated, then moved back with Undo or "Move to the ordinary slots" elsewhere. */
      async function rejoinedElsewhere() {
        await update(characterId, { class: 'warlock', spellSlots: BACK.spellSlots });
        await update(
          characterId,
          {
            spellSlots: { '1': { max: 4, used: 0 } },
            resources: { [KEY]: { used: 1, hidden: false } },
          },
          (await sheet(characterId)).revision,
        );
        await update(
          characterId,
          { spellSlots: BACK.spellSlots, resources: { [KEY]: BACK.pact } },
          (await sheet(characterId)).revision,
        );
        return (await sheet(characterId)).revision;
      }

      it('um espaço de pacto gasto não os separa de novo (a)', async () => {
        const revision = await rejoinedElsewhere();
        await update(characterId, { resources: { [KEY]: { used: 2, hidden: false } } });
        expect(await slots()).toEqual({ ...BACK, revision });
      });

      it('um descanso curto não os separa de novo (b)', async () => {
        const revision = await rejoinedElsewhere();
        await update(characterId, {
          hpCurrent: 10,
          resources: { [KEY]: { used: 0, hidden: false } },
        });
        expect(await slots()).toEqual({ ...BACK, revision });
      });

      it('um espaço comum gasto não apaga a linha que voltou (c)', async () => {
        const revision = await rejoinedElsewhere();
        await update(characterId, { spellSlots: { '1': { max: 4, used: 1 } } });
        expect(await slots()).toEqual({
          ...BACK,
          spellSlots: { ...BACK.spellSlots, '1': { max: 4, used: 1 } },
          revision,
        });
      });
    });

    it('estado estragado no banco: a ficha abre, e gastar deixa um estado são', async () => {
      const { data } = await SupabaseFactory.createAdmin()
        .from('characters')
        .select('system_data')
        .eq('id', characterId)
        .single();
      const { error } = await SupabaseFactory.createAdmin()
        .from('characters')
        .update({
          system_data: {
            ...(data!.system_data as object),
            class: 'warlock',
            resources: { [KEY]: { used: 'muitos', overrides: 3 } },
          },
        })
        .eq('id', characterId);
      expect(error).toBeNull();

      const content = getClassCatalog().resources('2024', 'warlock');
      const broken = (await sheet(characterId)).toJSON() as unknown as Sheet;
      expect(pactSlotsOf(broken, content)).toMatchObject({ used: 0, max: 2, separate: true });

      await update(characterId, setPactUsed(content, (used) => used + 1)(broken));
      expect((await sheet(characterId)).resources).toEqual({ [KEY]: { used: 1 } });
    });
  });
});
