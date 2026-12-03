import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createErrorAlerter,
  createRateLimiter,
  describeError,
  formatErrorAlert,
  redact,
  safePath,
} from './error-alert';

const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

describe('redact', () => {
  it('tira e-mails, uuids e números longos do texto', () => {
    const text = redact(
      `duplicate key (email)=(maria.silva+rpg@example.com) for user ${UUID}, row 1234567`,
    );

    expect(text).not.toContain('maria.silva');
    expect(text).not.toContain('example.com');
    expect(text).not.toContain(UUID);
    expect(text).not.toContain('1234567');
    expect(text).toContain('duplicate key');
  });

  it('tira tokens longos (JWT, chaves) do texto', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJlLWhlcmUtbG9uZw';
    expect(redact(`invalid token ${jwt}`)).not.toContain('eyJhbGci');
  });
});

describe('safePath', () => {
  it('tira a query e troca os segmentos que parecem ids', () => {
    expect(safePath(`/api/characters/${UUID}/inventory?email=a@b.com`)).toBe(
      '/api/characters/:param/inventory',
    );
  });

  it('troca códigos e caminhos de arquivo, mantendo os segmentos fixos', () => {
    expect(safePath('/api/parties/join/AbC12x')).toBe('/api/parties/join/:param');
    expect(safePath('/pt/characters/new')).toBe('/pt/characters/new');
  });
});

describe('describeError', () => {
  it('lê nome, mensagem e digest de um Error', () => {
    const err = Object.assign(new TypeError('boom'), { digest: '12345' });
    expect(describeError(err)).toEqual({
      errorName: 'TypeError',
      message: 'boom',
      digest: '12345',
    });
  });

  it('aceita qualquer valor lançado', () => {
    expect(describeError('falhou')).toEqual({ errorName: 'NonError', message: 'falhou' });
  });
});

describe('formatErrorAlert', () => {
  const ALERT = {
    source: 'request' as const,
    path: `/api/characters/${UUID}?token=abc`,
    routePath: '/api/characters/[id]',
    routeType: 'route',
    method: 'PATCH',
    errorName: 'Error',
    message: `Failed to save sheet for joao@example.com (${UUID})`,
    digest: '987654',
  };

  it('não leva e-mail, id, nem a query para o texto', () => {
    const text = JSON.stringify(formatErrorAlert(ALERT));

    expect(text).not.toContain('joao@example.com');
    expect(text).not.toContain(UUID);
    expect(text).not.toContain('token=abc');
    expect(text).toContain('/api/characters/[id]');
    expect(text).toContain('987654');
    expect(text).toContain('Failed to save sheet');
  });

  it('corta mensagens longas e não permite menções', () => {
    const body = formatErrorAlert({ ...ALERT, message: `@everyone ${'a'.repeat(5000)}` });

    expect(body.allowed_mentions).toEqual({ parse: [] });
    expect(body.embeds[0].description.length).toBeLessThanOrEqual(600);
  });
});

describe('createRateLimiter', () => {
  it('deixa passar só o primeiro de erros iguais dentro da janela', () => {
    let now = 0;
    const limiter = createRateLimiter({ windowMs: 60_000, maxPerWindow: 5, now: () => now });

    const results = Array.from({ length: 10 }, () => limiter.allow('same'));
    expect(results.filter(Boolean)).toHaveLength(1);

    now = 60_001;
    expect(limiter.allow('same')).toBe(true);
  });

  it('erros diferentes passam separados, até o teto da janela', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxPerWindow: 3, now: () => 0 });

    expect(['a', 'b', 'c', 'd'].map((key) => limiter.allow(key))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});

describe('createErrorAlerter', () => {
  const fetchMock = vi.fn();
  const ALERT = {
    source: 'request' as const,
    path: '/api/x',
    errorName: 'Error',
    message: 'boom',
  };

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  });

  afterEach(() => vi.restoreAllMocks());

  it('não envia nada sem o webhook configurado', async () => {
    const send = createErrorAlerter({ webhookUrl: () => undefined, fetch: fetchMock });

    await send(ALERT);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('dez erros iguais viram uma mensagem só', async () => {
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    for (let i = 0; i < 10; i++) await send(ALERT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      WEBHOOK,
      expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) }),
    );
  });

  it('erros diferentes viram mensagens separadas', async () => {
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    await send(ALERT);
    await send({ ...ALERT, message: 'outro' });
    await send({ ...ALERT, path: '/api/y' });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('nunca lança, nem quando o Discord falha ou recusa', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    fetchMock.mockRejectedValueOnce(new Error('network down'));
    await expect(send(ALERT)).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(send({ ...ALERT, message: 'outro' })).resolves.toBeUndefined();
  });
});
