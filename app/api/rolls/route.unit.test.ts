import { SESSION_USER, api, jsonRequest, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RollError, RollErrorCodes } from '@backend/contexts/rolls/domain/RollError';

import { GET, POST } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const PARTY = '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
const CHARACTER = '8b3e4c6a-1d5f-4e7a-9b2c-3d4e5f607182';
const post = (body: unknown) => POST(jsonRequest('/api/rolls', 'POST', body), routeContext());

describe('POST /api/rolls', () => {
  beforeEach(() => resetApi());

  it('passa o pedido com quem rolou pela sessão, nunca pelo corpo', async () => {
    api.rollsApi.roll.mockResolvedValue({ rollId: 'r1', total: 17, published: true });
    const res = await post({
      characterId: CHARACTER,
      target: `party:${PARTY}`,
      what: 'skill:stealth',
      mode: 'advantage',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rollId: 'r1', total: 17, published: true });
    expect(api.rollsApi.roll).toHaveBeenCalledWith({
      actorId: SESSION_USER.id,
      characterId: CHARACTER,
      target: { kind: 'party', partyId: PARTY },
      what: 'skill:stealth',
      mode: 'advantage',
      hidden: false,
    });
  });

  it('sem sessão: 401, sem rolar', async () => {
    resetApi(null);
    const res = await post({ target: 'self', what: 'free:1d20', mode: 'normal' });
    expect(res.status).toBe(401);
    expect(api.rollsApi.roll).not.toHaveBeenCalled();
  });

  it('corpo inválido (com um campo a mais, como um total forjado): 400', async () => {
    const res = await post({ target: 'self', what: 'free:1d20', mode: 'normal', actorId: 'x' });
    expect(res.status).toBe(400);
    expect(api.rollsApi.roll).not.toHaveBeenCalled();
  });

  it.each([
    [RollErrorCodes.FORBIDDEN, 403],
    [RollErrorCodes.HIDDEN_FORBIDDEN, 403],
    [RollErrorCodes.CHARACTER_NOT_FOUND, 404],
    [RollErrorCodes.INVALID_ROLL, 400],
    [RollErrorCodes.RATE_LIMITED, 429],
  ])('%s responde %i', async (code, status) => {
    api.rollsApi.roll.mockRejectedValue(new RollError(code, { retryAfter: 3 }));
    const res = await post({ target: 'self', what: 'free:1d20', mode: 'normal' });
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: code, retryAfter: 3 });
  });
});

describe('GET /api/rolls?requestId=', () => {
  const ID = '0b54c3a1-5d2e-4f60-8a7b-9c0d1e2f3a4b';
  const get = (id = ID) => GET(jsonRequest(`/api/rolls?requestId=${id}`), routeContext());
  beforeEach(() => resetApi());

  it('devolve a resposta guardada de quem está na sessão, sem rolar', async () => {
    api.rollsApi.recall.mockResolvedValue({ rollId: 'r1', total: 17 });
    expect(await (await get()).json()).toEqual({ rollId: 'r1', total: 17 });
    expect(api.rollsApi.recall).toHaveBeenCalledWith(ID, SESSION_USER.id);
    expect(api.rollsApi.roll).not.toHaveBeenCalled();
  });

  it('não guardada: 404; id que não é uuid: 400; sem sessão: 401', async () => {
    api.rollsApi.recall.mockRejectedValue(new RollError(RollErrorCodes.NOT_HELD));
    expect((await get()).status).toBe(404);
    expect((await get('x')).status).toBe(400);
    resetApi(null);
    expect((await get()).status).toBe(401);
  });
});
