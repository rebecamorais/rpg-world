import { SESSION_USER, api, jsonRequest, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RollError, RollErrorCodes } from '@backend/contexts/rolls/domain/RollError';

import { GET } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const CHARACTER = '8b3e4c6a-1d5f-4e7a-9b2c-3d4e5f607182';
const get = (id = CHARACTER) =>
  GET(jsonRequest(`/api/characters/${id}/roll-targets`), routeContext({ id }));

describe('GET /api/characters/:id/roll-targets', () => {
  beforeEach(() => resetApi());

  it('lista os destinos de quem pede, pela sessão', async () => {
    const targets = [{ partyId: 'p', name: 'Mesa', combat: true, inCombat: false }];
    api.rollsApi.targets.mockResolvedValue(targets);
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(targets);
    expect(api.rollsApi.targets).toHaveBeenCalledWith(CHARACTER, SESSION_USER.id);
  });

  it('sem sessão: 401', async () => {
    resetApi(null);
    expect((await get()).status).toBe(401);
    expect(api.rollsApi.targets).not.toHaveBeenCalled();
  });

  it('id que não é uuid: 400', async () => {
    expect((await get('nope')).status).toBe(400);
  });

  it('ficha que não lê: 404', async () => {
    api.rollsApi.targets.mockRejectedValue(new RollError(RollErrorCodes.CHARACTER_NOT_FOUND));
    expect((await get()).status).toBe(404);
  });
});
