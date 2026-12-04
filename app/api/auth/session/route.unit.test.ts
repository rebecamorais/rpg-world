import { SESSION_USER, api, resetApi } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const reportError = vi.fn();

vi.mock('@backend/shared/infrastructure/alerts/error-alert', () => ({
  reportError: (...args: unknown[]) => reportError(...args),
}));

const request = () => new Request('http://localhost/api/auth/session');

describe('GET /api/auth/session', () => {
  beforeEach(() => {
    resetApi();
    reportError.mockReset();
  });

  it('devolve o usuário da sessão', async () => {
    const res = await GET(request());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(SESSION_USER);
  });

  it('responde 401 sem sessão', async () => {
    resetApi(null);

    const res = await GET(request());

    expect(res.status).toBe(401);
    expect(await res.json()).toBeNull();
    expect(reportError).not.toHaveBeenCalled();
  });

  it('responde 500 sem detalhes quando a leitura da sessão falha', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.authApi.getSessionUser.mockRejectedValue(new Error('auth service down'));

    const res = await GET(request());

    expect(res.status).toBe(500);
    expect(await res.json()).toBeNull();
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
      source: 'api',
      path: '/api/auth/session',
      method: 'GET',
    });
  });
});
