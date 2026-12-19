import { describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { createParty } from '../../../../../test/helpers/parties';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';
import { SupabaseOrphanAvatarFinder } from './supabase-orphan-avatar-finder';
import { SupabaseStorageRepository } from './supabase-storage-repository';

const image = () => new Blob([new Uint8Array(8)], { type: 'image/png' });
const webp = () => new Blob([new Uint8Array(8)], { type: 'image/webp' });

describe('orphan_avatar_objects (Integration)', () => {
  it('lista só os avatares que nenhum perfil ou personagem usa', async () => {
    const { client, userId } = await createSignedInClient('orphans');
    const storage = new SupabaseStorageRepository(client);
    const profileUrl = await storage.upload('avatars', `${userId}/avatar-saved.png`, image());
    const characterId = crypto.randomUUID();
    const characterPath = `${userId}/characters/${characterId}-saved.png`;
    const characterUrl = await storage.upload('avatars', characterPath, image());
    await storage.upload('avatars', `${userId}/avatar-never-saved.png`, image());

    await client.from('profile').update({ avatar_url: profileUrl }).eq('id', userId);
    await client
      .from('characters')
      .insert({ id: characterId, name: 'Hero', owner_id: userId, avatar_url: characterUrl });

    // No grace period, so the files just uploaded count
    const orphans = await new SupabaseOrphanAvatarFinder(
      SupabaseFactory.createAdmin(),
      '0 seconds',
    ).findOrphans();

    expect(orphans).toContain(`${userId}/avatar-never-saved.png`);
    expect(orphans).not.toContain(`${userId}/avatar-saved.png`);
    expect(orphans).not.toContain(characterPath);
  });

  it('poupa o fundo de ficha em uso e lista o que foi trocado', async () => {
    const { client, userId } = await createSignedInClient('orphan-background');
    const storage = new SupabaseStorageRepository(client);
    const characterId = crypto.randomUUID();
    const inUse = `${userId}/characters/${characterId}-background-v2.webp`;
    const replaced = `${userId}/characters/${characterId}-background-v1.webp`;
    const url = await storage.upload('avatars', inUse, webp());
    await storage.upload('avatars', replaced, webp());
    await client
      .from('characters')
      .insert({ id: characterId, name: 'Hero', owner_id: userId, sheet_background_url: url });

    const orphans = await new SupabaseOrphanAvatarFinder(
      SupabaseFactory.createAdmin(),
      '0 seconds',
    ).findOrphans();

    expect(orphans).not.toContain(inUse);
    expect(orphans).toContain(replaced);
  });

  it('deixa de fora os envios recentes, que ainda podem estar esperando o formulário', async () => {
    const { client, userId } = await createSignedInClient('recent');
    await new SupabaseStorageRepository(client).upload(
      'avatars',
      `${userId}/avatar-just-sent.png`,
      image(),
    );

    const orphans = await new SupabaseOrphanAvatarFinder(
      SupabaseFactory.createAdmin(),
    ).findOrphans();

    expect(orphans).not.toContain(`${userId}/avatar-just-sent.png`);
  });

  it('não pode ser chamada pela chave pública nem por um usuário logado', async () => {
    const { client } = await createSignedInClient('caller');

    const anon = await SupabaseFactory.createAnon().rpc('orphan_avatar_objects', {});
    const user = await client.rpc('orphan_avatar_objects', {});

    expect(anon.error).not.toBeNull();
    expect(user.error).not.toBeNull();
  });

  describe('imagem completa, que nenhuma linha do banco cita', () => {
    const list = async (userId: string, minAge = '0 seconds') =>
      (await new SupabaseOrphanAvatarFinder(SupabaseFactory.createAdmin(), minAge).findOrphans())
        .filter((path) => path.startsWith(`${userId}/`))
        .sort();

    async function setup(name: string) {
      const { client, userId } = await createSignedInClient(name);
      const storage = new SupabaseStorageRepository(client);
      const folder = `${userId}/characters`;
      return {
        client,
        userId,
        folder,
        upload: (file: string) => storage.upload('avatars', `${folder}/${file}`, webp()),
      };
    }

    it('não lista a imagem completa de um avatar em uso', async () => {
      const { client, userId, upload } = await setup('full-used');
      const id = crypto.randomUUID();
      const avatarUrl = await upload(`${id}-used-avatar.webp`);
      await upload(`${id}-used.webp`);
      await client
        .from('characters')
        .insert({ id, name: 'Hero', owner_id: userId, avatar_url: avatarUrl });

      expect(await list(userId)).toEqual([]);
    });

    it('lista os dois arquivos de um par abandonado', async () => {
      const { userId, folder, upload } = await setup('full-left');
      await upload('left.webp');
      await upload('left-avatar.webp');

      expect(await list(userId)).toEqual([`${folder}/left-avatar.webp`, `${folder}/left.webp`]);
    });

    it('lista uma imagem antiga abandonada, como a de uma conta excluída', async () => {
      const { userId, folder, upload } = await setup('old-left');
      await upload('old-style.webp');

      expect(await list(userId)).toEqual([`${folder}/old-style.webp`]);
    });

    it('lista a imagem completa cujo avatar não existe mais', async () => {
      const { userId, folder, upload } = await setup('full-alone');
      await upload('alone.webp');

      expect(await list(userId)).toEqual([`${folder}/alone.webp`]);
    });

    it('não separa um par recente quando só a imagem completa já tem a idade mínima', async () => {
      const { userId, upload } = await setup('full-straddle');
      await upload('pair.webp');
      await new Promise((resolve) => setTimeout(resolve, 2100));
      await upload('pair-avatar.webp');

      expect(await list(userId, '2 seconds')).toEqual([]);
    });
  });

  describe('a linha que cita o arquivo é de outra pessoa', () => {
    const list = async (userId: string) =>
      (
        await new SupabaseOrphanAvatarFinder(
          SupabaseFactory.createAdmin(),
          '0 seconds',
        ).findOrphans()
      )
        .filter((path) => path.startsWith(`${userId}/`))
        .sort();

    it('lista o arquivo que só a linha de outro dono cita, e poupa o que o próprio dono cita', async () => {
      const admin = SupabaseFactory.createAdmin();
      const sender = await createSignedInClient('sender');
      const other = await createSignedInClient('other-owner');
      const storage = new SupabaseStorageRepository(sender.client);
      const image = () => new Blob([new Uint8Array(8)], { type: 'image/png' });
      const profileFile = `${sender.userId}/avatar-held.png`;
      const characterId = crypto.randomUUID();
      const characterFile = `${sender.userId}/characters/${characterId}-held.png`;
      const ownFile = `${sender.userId}/avatar-own.png`;
      const profileUrl = await storage.upload('avatars', profileFile, image());
      const characterUrl = await storage.upload('avatars', characterFile, image());
      const ownUrl = await storage.upload('avatars', ownFile, image());
      // Rows saved before the database checked the origin: the other account points at the
      // sender's files (setup through the service role, which the trigger does not limit)
      await admin.from('profile').update({ avatar_url: profileUrl }).eq('id', other.userId);
      await admin.from('characters').insert({
        id: crypto.randomUUID(),
        name: 'Pointer',
        owner_id: other.userId,
        avatar_url: characterUrl,
      });
      await sender.client.from('profile').update({ avatar_url: ownUrl }).eq('id', sender.userId);

      expect(await list(sender.userId)).toEqual([characterFile, profileFile].sort());
    });

    it('poupa a imagem da mesa, que é da pasta do mestre', async () => {
      const gm = await createSignedInClient('gm-image');
      const partyId = await createParty(gm);
      const path = `${gm.userId}/parties/${partyId}-v1.webp`;
      const url = await new SupabaseStorageRepository(gm.client).upload('avatars', path, webp());
      const { error } = await gm.client
        .from('parties')
        .update({ image_url: url })
        .eq('id', partyId);
      expect(error).toBeNull();

      expect(await list(gm.userId)).toEqual([]);

      // The GM leaves: the image is cleared and the file is collected
      await SupabaseFactory.createAdmin().from('parties').update({ gm_id: null }).eq('id', partyId);
      expect(await list(gm.userId)).toEqual([path]);
    });

    it('poupa o que a ficha duplicada não leva: o arquivo continua do original', async () => {
      const owner = await createSignedInClient('dup-owner');
      const id = crypto.randomUUID();
      const path = `${owner.userId}/characters/${id}-v1.webp`;
      const url = await new SupabaseStorageRepository(owner.client).upload('avatars', path, webp());
      await owner.client
        .from('characters')
        .insert({ id, name: 'Original', owner_id: owner.userId, avatar_url: url });
      const copy = await owner.client.rpc('duplicate_character', {
        p_character_id: id,
        p_name: 'Copy',
      });
      expect(copy.error).toBeNull();

      expect(await list(owner.userId)).toEqual([]);
    });
  });
});
