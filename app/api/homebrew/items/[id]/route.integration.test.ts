import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { SupabaseFactory } from '@lib/supabase';

import { jsonRequest, routeContext } from '../../../../../test/helpers/mock-api';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

// The suite shares modules across files (`isolate: false`): loaded fresh, bound to this file's mock
let cookies: (typeof import('next/headers'))['cookies'];
let PUT: (typeof import('./route'))['PUT'];
let POST: (typeof import('../route'))['POST'];
let GET: (typeof import('../route'))['GET'];
beforeAll(async () => {
  vi.resetModules();
  ({ cookies } = await import('next/headers'));
  ({ PUT } = await import('./route'));
  ({ POST, GET } = await import('../route'));
});

/** What a tab opened before melee or ranged was a choice sends: no `weaponKind`. */
const item = (properties: string[], changes: object = {}) => ({
  name: 'Star dart',
  edition: '2024',
  category: 'weapon',
  weapon: {
    weaponCategory: 'simple',
    damage: { dice: '1d4', type: 'piercing' },
    properties,
    ...(properties.some((code) => code === 'A' || code === 'T') && { range: '20/60' }),
    ...changes,
  },
});
const MELEE = { weaponKind: 'melee' };
const RANGED = { weaponKind: 'ranged' };

describe('PUT /api/homebrew/items/:id de uma aba antiga (Integration)', () => {
  beforeEach(async () => {
    const author = await createSignedInClient('homebrew-old-tab');
    vi.mocked(cookies).mockResolvedValue(author.cookies as never);
  });

  const create = async (input: object) => {
    const res = await POST(jsonRequest('/api/homebrew/items', 'POST', input), routeContext());
    expect(res.status).toBe(201);
    const { id, homebrew } = await res.json();
    return { id: id as string, version: homebrew.updatedAt as string };
  };
  const put = async (id: string, version: string, input: object) => {
    const res = await PUT(
      jsonRequest(`/api/homebrew/items/${id}`, 'PUT', { ...input, updatedAt: version }),
      routeContext({ id }),
    );
    return { status: res.status, body: await res.json() };
  };
  const INVALID = { status: 400, body: { error: 'common_error_invalid_request' } };

  it('na versão atual, o que não cabe no tipo salvo é pedido inválido; o que cabe o mantém', async () => {
    const sword = await create(item(['F'], MELEE));
    expect(await put(sword.id, sword.version, item(['F', 'A']))).toMatchObject(INVALID);

    const dart = await create({ ...item(['F', 'T'], RANGED), name: 'Moon dart' });
    expect(await put(dart.id, dart.version, item(['F']))).toMatchObject(INVALID);
    expect(
      await put(dart.id, dart.version, { ...item(['F', 'T']), name: 'Sun dart' }),
    ).toMatchObject({ status: 200, body: { name: 'Sun dart', weaponKind: 'ranged' } });
  });

  it('numa versão velha, é desatualizada, para a aba oferecer a versão nova', async () => {
    const bow = await create(item(['A']));
    const dagger = await put(bow.id, bow.version, item(['F', 'T'], MELEE));
    expect(dagger).toMatchObject({ status: 200, body: { weaponKind: 'melee' } });
    expect(await put(bow.id, bow.version, { ...item(['A']), name: 'Moon bow' })).toMatchObject({
      status: 409,
      body: { error: 'homebrew_error_stale' },
    });
  });

  it('a armadura: a aba de antes dela, que a vê como item comum, não a estraga', async () => {
    const mail = {
      name: 'Star mail',
      edition: '2014',
      category: 'armor',
      armor: { type: 'medium', ac: 14 },
    };
    const saved = await create(mail);
    expect(
      await put(saved.id, saved.version, { name: 'Star mail', edition: '2014', category: 'gear' }),
    ).toMatchObject({ status: 400, body: { error: 'homebrew_error_armor_category' } });
    expect(
      await put(saved.id, saved.version, { ...mail, armor: { type: 'medium', ac: 15 } }),
    ).toMatchObject({ status: 200, body: { category: 'armor', ac: 15, armorType: 'medium' } });
  });
});

/*
 * A weapon saved with melee or ranged, written straight into the table, then edited by a tab opened
 * before the field existed (or by the expand version a rollback would land on), which doesn't send it.
 */
describe('PUT /api/homebrew/items/:id sem o campo numa arma com o tipo gravado (Integration)', () => {
  it('a edição mantém o tipo gravado no banco, e o dardo continua à distância', async () => {
    const author = await createSignedInClient('homebrew-weapon-kind');
    vi.mocked(cookies).mockResolvedValue(author.cookies as never);
    const admin = SupabaseFactory.createAdmin();
    const { data: row } = await admin
      .from('homebrew_entries')
      .insert({
        owner_id: author.userId,
        system: 'dnd_5e',
        type: 'item',
        name: 'Star dart',
        data: { ...item(['F', 'T'], RANGED), name: undefined },
      })
      .select('id')
      .single()
      .throwOnError();
    const id = row!.id;

    const listed = await (await GET(jsonRequest('/api/homebrew/items'), routeContext())).json();
    const [dart] = listed as { id: string; homebrew: { updatedAt: string; invalid?: true } }[];
    expect(dart).toMatchObject({ id, weaponKind: 'ranged' });
    expect(dart.homebrew.invalid).toBeUndefined();

    // What the older form sends: every field it knows, without `weaponKind`
    const res = await PUT(
      jsonRequest(`/api/homebrew/items/${id}`, 'PUT', {
        ...item(['F', 'T'], { damage: { dice: '1d6', type: 'piercing' } }),
        name: 'Sun dart',
        updatedAt: dart.homebrew.updatedAt,
      }),
      routeContext({ id }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: 'Sun dart', weaponKind: 'ranged' });

    const { data: saved } = await admin
      .from('homebrew_entries')
      .select('name, data')
      .eq('id', id)
      .single()
      .throwOnError();
    expect(saved).toMatchObject({
      name: 'Sun dart',
      data: { weapon: { weaponKind: 'ranged', damage: { dice: '1d6' }, properties: ['F', 'T'] } },
    });
  });
});
