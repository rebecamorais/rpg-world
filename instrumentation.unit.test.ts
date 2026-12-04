import { beforeEach, describe, expect, it, vi } from 'vitest';

import { onRequestError } from './instrumentation';

const reportError = vi.fn();

vi.mock('@backend/shared/infrastructure/alerts/error-alert', () => ({
  reportError: (...args: unknown[]) => reportError(...args),
}));

const REQUEST = {
  path: '/pt/characters/abc?email=maria@example.com',
  method: 'GET',
  headers: { cookie: 'sb-access-token=secret', authorization: 'Bearer secret' },
};

const CONTEXT = {
  routerKind: 'App Router',
  routePath: '/[locale]/characters/[id]',
  routeType: 'render',
  renderSource: 'react-server-components',
  revalidateReason: undefined,
  renderType: 'dynamic',
} as const;

describe('onRequestError', () => {
  beforeEach(() => {
    reportError.mockReset();
    reportError.mockResolvedValue(undefined);
  });

  it('avisa com a rota e o tipo, sem cabeçalhos', async () => {
    const err = new Error('boom');

    await onRequestError(err, REQUEST, CONTEXT);

    expect(reportError).toHaveBeenCalledWith(err, {
      source: 'request',
      path: REQUEST.path,
      routePath: CONTEXT.routePath,
      routeType: CONTEXT.routeType,
      method: 'GET',
    });
    expect(JSON.stringify(reportError.mock.calls)).not.toContain('secret');
  });

  it('não lança mesmo se o aviso falhar', async () => {
    reportError.mockRejectedValue(new Error('nope'));

    await expect(onRequestError(new Error('boom'), REQUEST, CONTEXT)).resolves.toBeUndefined();
  });
});
