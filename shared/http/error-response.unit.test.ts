import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@backend/shared/domain/AppError';

import { UNEXPECTED_ERROR } from './error-codes';
import { errorCode, errorToHttp } from './error-response';

const reportError = vi.fn();

vi.mock('@backend/shared/infrastructure/alerts/error-alert', () => ({
  reportError: (...args: unknown[]) => reportError(...args),
}));

// Outside a request scope the real `after` throws; `afterImpl` lets a test stand in for Vercel's
const afterImpl = vi.fn<(task: () => unknown) => void>();

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => afterImpl(task),
}));

describe('errorToHttp', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['validation', 400],
    ['not_found', 404],
    ['forbidden', 403],
    ['rate_limited', 429],
    ['conflict', 409],
  ] as const)('mapeia AppError %s para %i com o código', (kind, status) => {
    expect(errorToHttp(new AppError('some_code', kind))).toEqual({
      status,
      body: { error: 'some_code' },
    });
  });

  it('põe os detalhes do erro ao lado do código, sem trocar o código', () => {
    const err = new AppError('some_code', 'conflict', {
      code: 'conflict',
      revision: 4,
      error: 'x',
    });
    expect(errorToHttp(err)).toEqual({
      status: 409,
      body: { code: 'conflict', revision: 4, error: 'some_code' },
    });
  });

  it('responde 500 genérico para erros inesperados, sem vazar a mensagem', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('Failed to save character: duplicate key value violates "pk"');

    expect(errorToHttp(error)).toEqual({ status: 500, body: { error: UNEXPECTED_ERROR } });
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('trata valores que não são Error como inesperados', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(errorToHttp('x')).toEqual({ status: 500, body: { error: UNEXPECTED_ERROR } });
  });
});

describe('errorCode', () => {
  it('expõe o código de AppError e esconde erros inesperados', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(errorCode(new AppError('auth_error_x'))).toBe('auth_error_x');
    expect(errorCode(new Error('db exploded'))).toBe(UNEXPECTED_ERROR);
    vi.restoreAllMocks();
  });
});

describe('aviso de erro inesperado', () => {
  beforeEach(() => {
    afterImpl.mockImplementation(() => {
      throw new Error('`after` was called outside a request scope');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    reportError.mockReset();
    afterImpl.mockReset();
  });

  it('avisa uma vez, com o caminho e o método da requisição', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('db exploded');

    errorToHttp(error, { req: new Request('http://localhost/api/auth/callback?code=secret') });

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(error, {
      source: 'api',
      path: '/api/auth/callback',
      method: 'GET',
    });
  });

  it('dentro de uma requisição, o aviso sai pelo after, depois da resposta', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const tasks: Array<() => unknown> = [];
    afterImpl.mockImplementation((task) => void tasks.push(task));
    const error = new Error('db exploded');

    errorToHttp(error, { req: new Request('http://localhost/api/parties') });

    expect(reportError).not.toHaveBeenCalled();
    expect(tasks).toHaveLength(1);

    tasks[0]();
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, {
      source: 'api',
      path: '/api/parties',
      method: 'GET',
    });
  });

  it('numa Server Action, diz qual ação falhou', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('db exploded');

    expect(errorCode(error, { action: 'signUpAction' })).toBe(UNEXPECTED_ERROR);
    expect(reportError).toHaveBeenCalledWith(error, {
      source: 'action',
      routePath: 'signUpAction',
    });
  });

  it('não avisa sobre erros esperados', () => {
    errorCode(new AppError('auth_error_x'), { action: 'signUpAction' });
    errorToHttp(new AppError('some_code', 'conflict'));

    expect(reportError).not.toHaveBeenCalled();
  });

  it('nunca lança, nem com uma requisição de URL inválida', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = { url: 'not a url', method: 'GET' } as Request;

    expect(errorToHttp(new Error('x'), { req })).toEqual({
      status: 500,
      body: { error: UNEXPECTED_ERROR },
    });
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { source: 'api', method: 'GET' });
  });
});
