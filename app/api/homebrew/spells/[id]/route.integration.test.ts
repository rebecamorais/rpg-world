import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

/** What a tab opened before the form had mechanics sends: no such field. */
const BOLT = {
  name: 'Moonlit Bolt',
  edition: '2024',
  level: 1,
  school: 'evocation',
  classes: [],
  components: ['V'],
  castingTime: 'action',
  castingValue: 1,
  rangeUnit: 'feet',
  rangeValue: 60,
  durationUnit: 'instantaneous',
  concentration: false,
  ritual: false,
  description: 'A bolt.',
};
const LINE = {
  kind: 'damage',
  damageType: 'radiant',
  formula: '2d6',
  scaling: { by: 'slot', every: 1, add: '1d6' },
};
const MECHANICS = { save: { ability: 'DEX', onSuccess: 'half' }, effects: [LINE] };
const INVALID = { status: 400, body: { error: 'common_error_invalid_request' } };

describe('mecânica em /api/homebrew/spells (Integration)', () => {
  let author: Awaited<ReturnType<typeof createSignedInClient>>;
  beforeEach(async () => {
    author = await createSignedInClient('homebrew-mechanics');
    vi.mocked(cookies).mockResolvedValue(author.cookies as never);
  });

  const create = async (input: object) => {
    const res = await POST(jsonRequest('/api/homebrew/spells', 'POST', input), routeContext());
    return { status: res.status, body: await res.json() };
  };
  const created = async (input: object) => {
    const { status, body } = await create(input);
    expect(status).toBe(201);
    return { id: body.id.split(':').at(-1) as string, version: body.homebrew.updatedAt as string };
  };
  const put = async (id: string, version: string, input: object) => {
    const res = await PUT(
      jsonRequest(`/api/homebrew/spells/${id}`, 'PUT', { ...input, updatedAt: version }),
      routeContext({ id }),
    );
    return { status: res.status, body: await res.json() };
  };
  const stored = async (id: string) => {
    const { data } = await author.client
      .from('homebrew_entries')
      .select('data')
      .eq('id', id)
      .single();
    return data!.data as Record<string, unknown>;
  };

  it('criar e ler com e sem mecânica; null ao criar não deixa rastro', async () => {
    const { id } = await created({ ...BOLT, mechanics: MECHANICS });
    const plain = await created({ ...BOLT, name: 'Plain Bolt', mechanics: null });
    expect((await stored(id)).mechanics).toEqual(MECHANICS);
    expect(await stored(plain.id)).not.toHaveProperty('mechanics');
    const list = await (
      await GET(jsonRequest('/api/homebrew/spells', 'GET'), routeContext())
    ).json();
    const byName = (name: string) => list.find((spell: { name: string }) => spell.name === name);
    expect(byName('Moonlit Bolt').mechanics).toEqual(MECHANICS);
    expect(byName('Plain Bolt')).not.toHaveProperty('mechanics');
  });

  it('aba antiga não apaga; o formulário novo tira com null', async () => {
    const { id, version } = await created({ ...BOLT, mechanics: MECHANICS });
    const old = await put(id, version, { ...BOLT, name: 'Sunlit Bolt' });
    expect(old).toMatchObject({ status: 200, body: { name: 'Sunlit Bolt', mechanics: MECHANICS } });
    const removed = await put(id, old.body.homebrew.updatedAt, { ...BOLT, mechanics: null });
    expect(removed.status).toBe(200);
    expect(removed.body).not.toHaveProperty('mechanics');
    expect(await stored(id)).not.toHaveProperty('mechanics');
  });

  it('numa versão velha, nem trocar, nem tirar, nem a aba antiga passa: desatualizada', async () => {
    const { id, version } = await created({ ...BOLT, mechanics: MECHANICS });
    const other = { attack: 'ranged', effects: [LINE] };
    expect((await put(id, version, { ...BOLT, mechanics: other })).status).toBe(200);
    for (const input of [
      { ...BOLT, mechanics: MECHANICS },
      { ...BOLT, mechanics: null },
      BOLT,
      { ...BOLT, level: 0 },
    ]) {
      expect(await put(id, version, input)).toMatchObject({
        status: 409,
        body: { error: 'homebrew_error_stale' },
      });
    }
    expect((await stored(id)).mechanics).toEqual(other);
  });

  it.each<[string, object]>([
    ['ataque e salvaguarda', { mechanics: { ...MECHANICS, attack: 'melee' } }],
    ['metade sem dano', { mechanics: { ...MECHANICS, effects: [] } }],
    ['crescer com o espaço num truque', { level: 0, mechanics: MECHANICS }],
    ['bloco vazio', { mechanics: { effects: [] } }],
    ['dados fora da gramática', { mechanics: { effects: [{ ...LINE, formula: '2d6 + DEX' }] } }],
    ['dados que crescem demais', { mechanics: { effects: [{ ...LINE, formula: '99d6' }] } }],
    ['texto no lugar do bloco', { mechanics: '8d6' }],
  ])('%s: pedido inválido ao criar e ao editar, e nada muda', async (_, changes) => {
    expect(await create({ ...BOLT, ...changes })).toMatchObject(INVALID);
    const { id, version } = await created({ ...BOLT, mechanics: MECHANICS });
    expect(await put(id, version, { ...BOLT, ...changes })).toMatchObject(INVALID);
    expect((await stored(id)).mechanics).toEqual(MECHANICS);
  });

  it('outra pessoa não troca nem tira a mecânica', async () => {
    const { id, version } = await created({ ...BOLT, mechanics: MECHANICS });
    const stranger = await createSignedInClient('homebrew-mechanics-other');
    vi.mocked(cookies).mockResolvedValue(stranger.cookies as never);
    expect(await put(id, version, { ...BOLT, mechanics: null })).toMatchObject({ status: 404 });
    expect((await stored(id)).mechanics).toEqual(MECHANICS);
  });
});
