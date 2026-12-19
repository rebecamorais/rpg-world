import { describe, expect, it } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { createSignedInClient } from '../../../../test/helpers/signed-in-client';

// The API checks these rules; a signed-in user can also write straight through PostgREST, so the
// database repeats them (20261219120000_database_side_limits.sql). A row saved before the rules
// stays editable: a column is checked only when it changes.
const admin = () => SupabaseFactory.createAdmin();
const HOST = 'https://images.rpgworldapp.com';
const CHECK_VIOLATION = '23514';

type Session = Awaited<ReturnType<typeof createSignedInClient>>;

async function newCharacter(session: Session, fields: Record<string, unknown> = {}) {
  const id = crypto.randomUUID();
  const { error } = await session.client
    .from('characters')
    .insert({ id, name: 'Arani', owner_id: session.userId, ...fields });
  return { id, error };
}

describe('username', () => {
  it('o username gerado no cadastro passa, e um válido é aceito', async () => {
    const user = await createSignedInClient('username-ok');
    const { data } = await user.client.from('profile').select('username').single();
    expect(data?.username).toMatch(/^[a-z0-9_]{3,30}$/);

    const { error } = await user.client
      .from('profile')
      .update({ username: `ok_${crypto.randomUUID().slice(0, 8)}` })
      .eq('id', user.userId);
    expect(error).toBeNull();
  });

  it.each([
    ['maiúscula', 'Bia_Silva'],
    ['espaço', 'bia silva'],
    ['curto', 'ab'],
    ['longo', 'a'.repeat(31)],
    ['acento', 'bía_silva'],
    ['cirílico', 'mеstre'],
    ['invisível', 'bia\u200bsilva'],
  ])('recusa username %s ao mudar', async (_label, username) => {
    const user = await createSignedInClient('username-bad');
    const { error } = await user.client.from('profile').update({ username }).eq('id', user.userId);
    expect(error?.code).toBe(CHECK_VIOLATION);
  });

  it('linha antiga fora da regra continua editável nos outros campos', async () => {
    const user = await createSignedInClient('username-legacy');
    await admin().from('profile').update({ username: 'Legacy.Name' }).eq('id', user.userId);

    const sameUsername = await user.client
      .from('profile')
      .update({ username: 'Legacy.Name', full_name: 'Still editable' })
      .eq('id', user.userId);
    const otherField = await user.client
      .from('profile')
      .update({ full_name: 'Again' })
      .eq('id', user.userId);
    const change = await user.client
      .from('profile')
      .update({ username: 'Other.Bad' })
      .eq('id', user.userId);

    expect(sameUsername.error).toBeNull();
    expect(otherField.error).toBeNull();
    expect(change.error?.code).toBe(CHECK_VIOLATION);
  });

  it('o servidor com a chave de serviço não é limitado', async () => {
    const user = await createSignedInClient('username-admin');
    const { error } = await admin()
      .from('profile')
      .update({ username: 'Admin.Set' })
      .eq('id', user.userId);
    expect(error).toBeNull();
  });
});

describe('perfil: nome e foto', () => {
  it('nome completo: 100 caracteres passam, 101 não', async () => {
    const user = await createSignedInClient('full-name');
    const ok = await user.client
      .from('profile')
      .update({ full_name: 'n'.repeat(100) })
      .eq('id', user.userId);
    const long = await user.client
      .from('profile')
      .update({ full_name: 'n'.repeat(101) })
      .eq('id', user.userId);
    expect(ok.error).toBeNull();
    expect(long.error?.code).toBe(CHECK_VIOLATION);
  });

  it('foto: só um envio da própria conta, ou vazia', async () => {
    const user = await createSignedInClient('avatar-own');
    const other = await createSignedInClient('avatar-other');
    const set = (url: string | null) =>
      user.client.from('profile').update({ avatar_url: url }).eq('id', user.userId);
    const own = `${HOST}/avatars/${user.userId}/avatar-mabc123.webp`;

    expect((await set(own)).error).toBeNull();
    expect(
      (await set(`http://localhost:3000/api/images/avatars/${user.userId}/avatar-a1.png`)).error,
    ).toBeNull();
    expect(
      (await set(`https://rpgworldapp.com/api/images/avatars/${user.userId}/avatar-a1.jpeg`)).error,
    ).toBeNull();
    expect((await set(null)).error).toBeNull();

    for (const url of [
      'https://evil.test/pixel.gif',
      `https://evil.test/avatars/${user.userId}/avatar-a1.png`,
      `https://evil.test/api/images/avatars/${user.userId}/avatar-a1.png`,
      `https://images.rpgworldapp.com.evil.test/avatars/${user.userId}/avatar-a1.png`,
      `${HOST}/avatars/${other.userId}/avatar-a1.png`,
      `${HOST}/avatars/${user.userId}/characters/${crypto.randomUUID()}-a1.png`,
      `${HOST}/avatars/${user.userId}/avatar-a1.svg`,
      `${HOST}/avatars/${user.userId}/avatar-a1.png?x=1`,
      `${HOST}/other/${user.userId}/avatar-a1.png`,
    ]) {
      expect((await set(url)).error?.code, url).toBe(CHECK_VIOLATION);
    }
  });

  it('foto antiga fora da regra continua como está e a ficha edita', async () => {
    const user = await createSignedInClient('avatar-legacy');
    const legacy = 'https://old.example/photo.jpg';
    await admin().from('profile').update({ avatar_url: legacy }).eq('id', user.userId);

    const sameAvatar = await user.client
      .from('profile')
      .update({ avatar_url: legacy, full_name: 'Edited' })
      .eq('id', user.userId);
    expect(sameAvatar.error).toBeNull();
    const change = await user.client
      .from('profile')
      .update({ avatar_url: 'https://other.example/x.jpg' })
      .eq('id', user.userId);
    expect(change.error?.code).toBe(CHECK_VIOLATION);
    const clear = await user.client
      .from('profile')
      .update({ avatar_url: null })
      .eq('id', user.userId);
    expect(clear.error).toBeNull();
  });

  it('cadastro: só a foto do Google entra, o resto fica sem foto, e o nome é cortado', async () => {
    const create = async (metadata: Record<string, string>) => {
      const { data, error } = await admin().auth.admin.createUser({
        email: `meta-${crypto.randomUUID()}@rls.test`,
        password: 'RlsTestPass123!',
        email_confirm: true,
        user_metadata: metadata,
      });
      if (error || !data.user) throw error;
      const { data: profile } = await admin()
        .from('profile')
        .select('avatar_url, full_name')
        .eq('id', data.user.id)
        .single();
      return profile;
    };
    const google = 'https://lh3.googleusercontent.com/a/abc=s96-c';

    expect((await create({ avatar_url: google }))?.avatar_url).toBe(google);
    expect((await create({ avatar_url: 'https://evil.test/p.gif' }))?.avatar_url).toBeNull();
    expect((await create({ full_name: 'x'.repeat(500) }))?.full_name).toHaveLength(100);
  });

  it('primeiro login com nome do provedor acima de 100 entra com o nome cortado', async () => {
    const user = await createSignedInClient('name-fallback');
    await admin().from('profile').delete().eq('id', user.userId);

    const { error } = await user.client
      .from('profile')
      .upsert(
        { id: user.userId, full_name: 'p'.repeat(150) },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    expect(error).toBeNull();
    const { data } = await user.client.from('profile').select('full_name').single();
    expect(data?.full_name).toBe('p'.repeat(100));
  });

  it('perfil criado no primeiro login com foto que não é nossa entra sem foto', async () => {
    const user = await createSignedInClient('avatar-fallback');
    await admin().from('profile').delete().eq('id', user.userId);

    const { error } = await user.client
      .from('profile')
      .upsert(
        { id: user.userId, avatar_url: 'https://evil.test/p.gif', full_name: 'Back' },
        { onConflict: 'id', ignoreDuplicates: true },
      );
    expect(error).toBeNull();
    const { data } = await user.client.from('profile').select('avatar_url').single();
    expect(data?.avatar_url).toBeNull();
  });
});

describe('ficha: nome, foto e fundo', () => {
  it('nome: 100 passam, 101 não, ao criar e ao mudar; copiar também respeita', async () => {
    const owner = await createSignedInClient('char-name');
    expect((await newCharacter(owner, { name: 'n'.repeat(100) })).error).toBeNull();
    expect((await newCharacter(owner, { name: 'n'.repeat(101) })).error?.code).toBe(
      CHECK_VIOLATION,
    );

    const { id } = await newCharacter(owner);
    const rename = await owner.client
      .from('characters')
      .update({ name: 'n'.repeat(101) })
      .eq('id', id);
    expect(rename.error?.code).toBe(CHECK_VIOLATION);

    const copy = await owner.client.rpc('duplicate_character', {
      p_character_id: id,
      p_name: 'n'.repeat(101),
    });
    expect(copy.error?.code).toBe(CHECK_VIOLATION);
  });

  it('foto e fundo: só arquivos do dono para esta ficha, cada um na sua forma', async () => {
    const owner = await createSignedInClient('char-images');
    const other = await createSignedInClient('char-images-other');
    const { id } = await newCharacter(owner);
    const mine = (name: string) => `${HOST}/avatars/${owner.userId}/characters/${name}`;
    const update = (patch: { avatar_url?: string | null; sheet_background_url?: string | null }) =>
      owner.client.from('characters').update(patch).eq('id', id);

    expect((await update({ avatar_url: mine(`${id}-m1a2-avatar.webp`) })).error).toBeNull();
    expect((await update({ avatar_url: mine(`${id}-m1a2.png`) })).error).toBeNull();
    expect(
      (await update({ sheet_background_url: mine(`${id}-background-m1a2.jpeg`) })).error,
    ).toBeNull();
    expect((await update({ avatar_url: null, sheet_background_url: null })).error).toBeNull();

    const otherCharacter = crypto.randomUUID();
    for (const [column, url] of [
      ['avatar_url', 'https://evil.test/pixel.gif'],
      ['avatar_url', `${HOST}/avatars/${other.userId}/characters/${id}-m1.webp`],
      ['avatar_url', mine(`${otherCharacter}-m1.webp`)],
      ['avatar_url', mine(`${id}-background-m1.webp`)],
      ['avatar_url', `${HOST}/avatars/${owner.userId}/avatar-m1.webp`],
      ['sheet_background_url', mine(`${id}-m1.webp`)],
      ['sheet_background_url', mine(`${otherCharacter}-background-m1.webp`)],
      ['sheet_background_url', 'https://evil.test/api/images/avatars/x/y.png'],
    ] as const) {
      expect((await update({ [column]: url } as never)).error?.code, `${column} ${url}`).toBe(
        CHECK_VIOLATION,
      );
    }
  });

  it('criar uma ficha já com foto de fora é recusado', async () => {
    const owner = await createSignedInClient('char-insert-image');
    const { error } = await newCharacter(owner, { avatar_url: 'https://evil.test/p.gif' });
    expect(error?.code).toBe(CHECK_VIOLATION);
  });

  it('ficha antiga fora da regra continua editável, inclusive pelo upsert do app', async () => {
    const owner = await createSignedInClient('char-legacy');
    const id = crypto.randomUUID();
    const legacy = 'https://old.example/hero.webp';
    const longName = 'L'.repeat(150);
    await admin().from('characters').insert({
      id,
      name: longName,
      owner_id: owner.userId,
      avatar_url: legacy,
      sheet_background_url: legacy,
    });

    const edit = await owner.client
      .from('characters')
      .update({ hp_max: 40, name: longName, avatar_url: legacy })
      .eq('id', id);
    expect(edit.error).toBeNull();
    // The app saves the whole row with an upsert
    const upsert = await owner.client.from('characters').upsert({
      id,
      owner_id: owner.userId,
      name: longName,
      avatar_url: legacy,
      sheet_background_url: legacy,
      hp_max: 41,
    });
    expect(upsert.error).toBeNull();
    const { data } = await owner.client
      .from('characters')
      .select('hp_max, avatar_url')
      .eq('id', id)
      .single();
    expect(data).toEqual({ hp_max: 41, avatar_url: legacy });

    const swap = await owner.client
      .from('characters')
      .update({ avatar_url: 'https://other.example/x.webp' })
      .eq('id', id);
    expect(swap.error?.code).toBe(CHECK_VIOLATION);
    const clear = await owner.client
      .from('characters')
      .update({ avatar_url: null, name: 'Short' })
      .eq('id', id);
    expect(clear.error).toBeNull();
  });
});

describe('lore', () => {
  const lore = (id: string, owner: Session, fields: Record<string, string>) =>
    owner.client.from('character_lore').upsert({ character_id: id, ...fields });

  it('campos curtos até 200 e longos até 20.000; mais que isso é recusado', async () => {
    const owner = await createSignedInClient('lore');
    const { id } = await newCharacter(owner);

    expect(
      (await lore(id, owner, { age: 'a'.repeat(200), backstory: 'b'.repeat(20_000) })).error,
    ).toBeNull();
    expect((await lore(id, owner, { age: 'a'.repeat(201) })).error?.code).toBe(CHECK_VIOLATION);
    expect((await lore(id, owner, { treasure: 't'.repeat(20_001) })).error?.code).toBe(
      CHECK_VIOLATION,
    );
  });

  it('lore antiga acima do limite continua editável nos outros campos', async () => {
    const owner = await createSignedInClient('lore-legacy');
    const { id } = await newCharacter(owner);
    const huge = 'x'.repeat(25_000);
    const seeded = await admin()
      .from('character_lore')
      .insert({ character_id: id, backstory: huge });
    expect(seeded.error).toBeNull();

    const other = await owner.client
      .from('character_lore')
      .update({ age: '30' })
      .eq('character_id', id);
    const upsert = await lore(id, owner, { backstory: huge, eyes: 'green' });
    const grow = await owner.client
      .from('character_lore')
      .update({ backstory: huge + 'y' })
      .eq('character_id', id);

    expect(other.error).toBeNull();
    expect(upsert.error).toBeNull();
    expect(grow.error?.code).toBe(CHECK_VIOLATION);
  });

  it('duplicar uma ficha cuja lore antiga passa do limite não falha, mas escrever direto sim', async () => {
    const owner = await createSignedInClient('lore-duplicate');
    const { id } = await newCharacter(owner);
    const huge = 'x'.repeat(25_000);
    await admin()
      .from('character_lore')
      .insert({ character_id: id, backstory: huge, age: 'y'.repeat(300) });

    const copy = await owner.client.rpc('duplicate_character', {
      p_character_id: id,
      p_name: 'Copy',
    });
    expect(copy.error).toBeNull();
    const { data } = await owner.client
      .from('character_lore')
      .select('backstory, age')
      .eq('character_id', copy.data as string)
      .single();
    expect(data).toEqual({ backstory: huge, age: 'y'.repeat(300) });

    // A new oversized value is still refused, also next to an old one
    const direct = await lore(copy.data as string, owner, { backstory: huge + 'z' });
    expect(direct.error?.code).toBe(CHECK_VIOLATION);
    const other = await newCharacter(owner);
    expect((await lore(other.id, owner, { backstory: 'q'.repeat(25_000) })).error?.code).toBe(
      CHECK_VIOLATION,
    );
  });
});
