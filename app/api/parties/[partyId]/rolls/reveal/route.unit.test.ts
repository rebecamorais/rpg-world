import { SESSION_USER, api, jsonRequest, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RollError, RollErrorCodes } from '@backend/contexts/rolls/domain/RollError';

import { POST } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const PARTY = '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60';
const post = (body: unknown, partyId = PARTY) =>
  POST(
    jsonRequest(`/api/parties/${partyId}/rolls/reveal`, 'POST', body),
    routeContext({ partyId }),
  );

describe('POST /api/parties/:id/rolls/reveal', () => {
  beforeEach(() => resetApi());

  it('manda o recibo com quem está na sessão e a mesa do endereço', async () => {
    api.rollsApi.reveal.mockResolvedValue({ published: true });
    const res = await post({ receipt: 'x.y' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ published: true });
    expect(api.rollsApi.reveal).toHaveBeenCalledWith({
      actorId: SESSION_USER.id,
      partyId: PARTY,
      receipt: 'x.y',
    });
  });

  it('um total no corpo, recibo vazio, recibo enorme ou mesa inválida: 400', async () => {
    expect((await post({ receipt: 'x.y', total: 30 })).status).toBe(400);
    expect((await post({ receipt: '' })).status).toBe(400);
    expect((await post({ receipt: 'x'.repeat(2_001) })).status).toBe(400);
    expect((await post({ receipt: 'x.y' }, 'nope')).status).toBe(400);
    expect(api.rollsApi.reveal).not.toHaveBeenCalled();
  });

  it('sem sessão: 401', async () => {
    resetApi(null);
    expect((await post({ receipt: 'x.y' })).status).toBe(401);
  });

  it.each([
    [RollErrorCodes.RECEIPT_INVALID, 400],
    [RollErrorCodes.RECEIPT_EXPIRED, 400],
    [RollErrorCodes.REVEAL_FORBIDDEN, 403],
    [RollErrorCodes.RATE_LIMITED, 429],
  ])('%s responde %i', async (code, status) => {
    api.rollsApi.reveal.mockRejectedValue(new RollError(code));
    const res = await post({ receipt: 'x.y' });
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ error: code });
  });
});
