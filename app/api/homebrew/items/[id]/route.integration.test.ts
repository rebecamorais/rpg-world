import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonRequest, routeContext } from '../../../../../test/helpers/mock-api';
import { createSignedInClient } from '../../../../../test/helpers/signed-in-client';

// The suite shares modules across files (`isolate: false`): loaded fresh, bound to this file's mock
let cookies: (typeof import('next/headers'))['cookies'];
let PUT: (typeof import('./route'))['PUT'];
let POST: (typeof import('../route'))['POST'];
beforeAll(async () => {
  vi.resetModules();
  ({ cookies } = await import('next/headers'));
  ({ PUT } = await import('./route'));
  ({ POST } = await import('../route'));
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
});
