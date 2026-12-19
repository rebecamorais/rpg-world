import { NextRequest } from 'next/server';

import { api, resetApi, routeContext } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserError, UserErrorCodes } from '@backend/contexts/users/domain/UserError';

import { POST } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const cookieStore = { set: vi.fn() };
vi.mock('next/headers', () => ({ cookies: async () => cookieStore }));
vi.mock('@backend/shared/infrastructure/helpers/site-url', () => ({
  siteUrl: () => 'https://rpg.test',
}));

function post(body: unknown, cookie?: string) {
  return new NextRequest('http://localhost/api/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  });
}

describe('POST /api/auth/reset-password', () => {
  beforeEach(() => {
    resetApi();
    cookieStore.set.mockReset();
  });

  it('repassa o cookie da prova e a nova senha, e apaga o cookie', async () => {
    api.authApi.completeRecovery.mockResolvedValue({ changed: true });

    const res = await POST(
      post({ newPassword: 'new-secret' }, 'rpgworld-recovery=the-proof'),
      routeContext(),
    );

    expect(res.status).toBe(200);
    expect(api.authApi.completeRecovery).toHaveBeenCalledWith(
      { proof: 'the-proof', newPassword: 'new-secret' },
      'https://rpg.test/forgot-password',
      'en',
    );
    expect(cookieStore.set).toHaveBeenCalledWith(
      'rpgworld-recovery',
      '',
      expect.objectContaining({ maxAge: 0, httpOnly: true, path: '/' }),
    );
  });

  it('na mesma senha, devolve o erro e renova o cookie com a validade que sobrava', async () => {
    api.authApi.completeRecovery.mockResolvedValue({
      changed: false,
      proof: 'renewed',
      maxAgeSeconds: 420,
    });

    const res = await POST(
      post({ newPassword: 'same-secret' }, 'rpgworld-recovery=old'),
      routeContext(),
    );

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: UserErrorCodes.UPDATE_PASSWORD_SAME });
    expect(cookieStore.set).toHaveBeenCalledWith(
      'rpgworld-recovery',
      'renewed',
      expect.objectContaining({ maxAge: 420, httpOnly: true }),
    );
  });

  it('sem o cookie, repassa sem prova e não apaga nada', async () => {
    api.authApi.completeRecovery.mockRejectedValue(new UserError(UserErrorCodes.AUTH_LINK_EXPIRED));

    const res = await POST(post({ newPassword: 'new-secret' }), routeContext());

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: UserErrorCodes.AUTH_LINK_EXPIRED });
    expect(api.authApi.completeRecovery).toHaveBeenCalledWith(
      { proof: undefined, newPassword: 'new-secret' },
      expect.any(String),
      'en',
    );
    expect(cookieStore.set).not.toHaveBeenCalled();
  });

  it('ignora uma prova mandada no corpo', async () => {
    api.authApi.completeRecovery.mockRejectedValue(new UserError(UserErrorCodes.AUTH_LINK_EXPIRED));

    await POST(
      post({ newPassword: 'new-secret', proof: 'forged', recovery: true }),
      routeContext(),
    );

    expect(api.authApi.completeRecovery).toHaveBeenCalledWith(
      { proof: undefined, newPassword: 'new-secret' },
      expect.any(String),
      'en',
    );
  });

  it('recusa uma senha curta antes de qualquer coisa', async () => {
    const res = await POST(post({ newPassword: 'short' }), routeContext());

    expect(res.status).toBe(400);
    expect(api.authApi.completeRecovery).not.toHaveBeenCalled();
  });
});
