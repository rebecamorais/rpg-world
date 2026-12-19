import { api, resetApi } from '@tests/helpers/mock-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserError, UserErrorCodes } from '@backend/contexts/users/domain/UserError';

import { GET } from './route';

vi.mock('@api', () => import('@tests/helpers/mock-api'));

const reportError = vi.fn();

vi.mock('@backend/shared/infrastructure/alerts/error-alert', () => ({
  reportError: (...args: unknown[]) => reportError(...args),
}));

const ORIGIN = 'https://rpg.test';

async function confirm(query: string) {
  const res = await GET(new Request(`${ORIGIN}/api/auth/confirm?${query}`));
  return {
    status: res.status,
    location: res.headers.get('location'),
    cookie: res.cookies.get('rpgworld-recovery'),
  };
}

describe('GET /api/auth/confirm', () => {
  beforeEach(() => {
    resetApi(null);
    api.authApi.verifyEmailLink.mockResolvedValue({});
    reportError.mockReset();
  });

  it('confirma o cadastro e leva para os personagens', async () => {
    const { status, location } = await confirm('token_hash=abc&type=signup');

    expect(status).toBe(307);
    expect(location).toBe(`${ORIGIN}/characters`);
    expect(api.authApi.verifyEmailLink).toHaveBeenCalledWith('abc', 'signup');
  });

  it('valida o link de recuperação e leva para a troca de senha', async () => {
    const { location } = await confirm('token_hash=abc&type=recovery');

    expect(location).toBe(`${ORIGIN}/reset-password`);
    expect(api.authApi.verifyEmailLink).toHaveBeenCalledWith('abc', 'recovery');
  });

  it('só o link de recuperação deixa o cookie da prova, httpOnly e curto', async () => {
    api.authApi.verifyEmailLink.mockResolvedValue({ recoveryProof: 'the-proof' });

    const { cookie } = await confirm('token_hash=abc&type=recovery');

    expect(cookie).toMatchObject({
      value: 'the-proof',
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 900,
    });
  });

  it.each(['signup', 'magiclink'])('o link %s não deixa cookie de prova', async (type) => {
    const { cookie } = await confirm(`token_hash=abc&type=${type}`);

    expect(cookie).toBeUndefined();
  });

  it('um link que não vale não deixa cookie de prova', async () => {
    api.authApi.verifyEmailLink.mockRejectedValue(new UserError(UserErrorCodes.AUTH_LINK_EXPIRED));

    const { cookie } = await confirm('token_hash=abc&type=recovery');

    expect(cookie).toBeUndefined();
  });

  it('entra com o link mágico e leva para os personagens', async () => {
    const { location } = await confirm('token_hash=abc&type=magiclink');

    expect(location).toBe(`${ORIGIN}/characters`);
    expect(api.authApi.verifyEmailLink).toHaveBeenCalledWith('abc', 'magiclink');
  });

  it('ignora um destino vindo na URL', async () => {
    const { location } = await confirm(
      `token_hash=abc&type=signup&next=${encodeURIComponent('https://evil.com')}`,
    );

    expect(location).toBe(`${ORIGIN}/characters`);
  });

  it.each(['', 'token_hash=abc', 'token_hash=abc&type=invite'])(
    'manda para a página de erro sem verificar nada quando a URL é "%s"',
    async (query) => {
      const { location } = await confirm(query);

      expect(location).toBe(`${ORIGIN}/auth/error?message=no_code_provided`);
      expect(api.authApi.verifyEmailLink).not.toHaveBeenCalled();
    },
  );

  it('sem o token, a página de erro sabe o tipo do link para oferecer outro', async () => {
    const { location } = await confirm('type=recovery');

    expect(location).toBe(`${ORIGIN}/auth/error?message=no_code_provided&type=recovery`);
    expect(api.authApi.verifyEmailLink).not.toHaveBeenCalled();
  });

  it('repassa o código de erro esperado e o tipo quando o link expirou ou já foi usado', async () => {
    api.authApi.verifyEmailLink.mockRejectedValue(new UserError(UserErrorCodes.AUTH_LINK_EXPIRED));

    const { location } = await confirm('token_hash=abc&type=signup');

    expect(location).toBe(`${ORIGIN}/auth/error?message=auth_error_link_expired&type=signup`);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('abre a página no idioma em que o e-mail foi pedido', async () => {
    const { location } = await confirm('token_hash=abc&type=recovery&locale=pt');

    // The proxy saves the prefix in NEXT_LOCALE and drops it from the address
    expect(location).toBe(`${ORIGIN}/pt/reset-password`);
  });

  it('o link vencido também abre no idioma do pedido', async () => {
    api.authApi.verifyEmailLink.mockRejectedValue(new UserError(UserErrorCodes.AUTH_LINK_EXPIRED));

    const { location } = await confirm('token_hash=abc&type=recovery&locale=pt');

    expect(location).toBe(`${ORIGIN}/pt/auth/error?message=auth_error_link_expired&type=recovery`);
  });

  it.each(['xx', 'pt-BR', '..', '%2Fevil.com'])(
    'ignora um idioma que não é do app ("%s")',
    async (locale) => {
      const { location } = await confirm(`token_hash=abc&type=recovery&locale=${locale}`);

      expect(location).toBe(`${ORIGIN}/reset-password`);
    },
  );

  it('não coloca a mensagem de um erro inesperado na URL', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.authApi.verifyEmailLink.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5'));

    const { location } = await confirm('token_hash=abc&type=recovery');

    expect(location).toBe(`${ORIGIN}/auth/error?message=common_error_unexpected&type=recovery`);
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
      source: 'api',
      path: '/api/auth/confirm',
      method: 'GET',
    });
  });
});
