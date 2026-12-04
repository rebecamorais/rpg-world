import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createErrorAlerter,
  createRateLimiter,
  describeError,
  formatErrorAlert,
  redact,
  safePath,
} from './error-alert';

// Same as error-alert.ts: the description keeps 500 characters plus the ellipsis
const MAX_MESSAGE = 500;
const WEBHOOK = 'https://discord.com/api/webhooks/1/token';
const UUID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

// Wall-clock ceiling for the "linear time" tests. A linear pass over these inputs takes a few
// milliseconds locally and 60 to 80 ms on a CI runner with coverage on (a 50 ms limit failed
// there); a backtracking regex on the same inputs takes about 3 s.
const SLOW_MS = 1000;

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
    expect(redact(`invalid token ${jwt}`)).not.toContain('c2lnbmF0');
  });

  it('mantém códigos curtos como SQLSTATE e portas', () => {
    expect(redact('error 23505 on port 54321')).toBe('error 23505 on port 54321');
    expect(redact('row 1234567')).toBe('row <n>');
  });

  it('mantém palavras longas sem dígito e tira as com dígito', () => {
    expect(redact('duplicate_key_value_violates_unique_constraint')).toBe(
      'duplicate_key_value_violates_unique_constraint',
    );
    // Built at runtime: a literal shaped like a real API key trips GitHub's push protection
    const fakeKey = ['tok', 'fake', 'abcdefghijklmnopqrstu12345'].join('_');
    expect(redact(`key ${fakeKey}`)).toBe('key <token>');
  });

  it.each([
    ['a-', 50_000],
    ['a', 100_000],
    ['a@', 50_000],
    ['eyJ-', 25_000],
    ['a.', 50_000],
    ['1-', 50_000],
  ])('roda em tempo linear com %j repetido %i vezes', (unit, times) => {
    const input = unit.repeat(times);
    const start = performance.now();
    redact(input);
    expect(performance.now() - start).toBeLessThan(SLOW_MS);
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

  it('corta mensagens e nomes enormes logo na entrada', () => {
    const err = new Error('x'.repeat(1_000_000));
    err.name = 'N'.repeat(10_000);
    const { message, errorName } = describeError(err);

    expect(message.length).toBeLessThanOrEqual(2001);
    expect(errorName.length).toBeLessThanOrEqual(201);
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
    expect(body.embeds[0].description.length).toBeLessThanOrEqual(MAX_MESSAGE + 1);
  });

  it('mantém cada campo abaixo do limite do Discord', () => {
    const huge = 'x'.repeat(10_000);
    const body = formatErrorAlert({
      ...ALERT,
      method: huge,
      routeType: huge,
      routePath: huge,
      digest: huge,
      errorName: huge,
      message: huge,
    });
    const [embed] = body.embeds;

    expect(embed.title.length).toBeLessThanOrEqual(256);
    expect(embed.description.length).toBeLessThanOrEqual(4096);
    for (const field of embed.fields) expect(field.value.length).toBeLessThan(1024);
    expect(embed.fields.find((f) => f.name === 'Método')?.value.length).toBeLessThanOrEqual(17);
  });

  it('conta os avisos suprimidos no rodapé', () => {
    expect(formatErrorAlert(ALERT).embeds[0].footer).toBeUndefined();
    expect(formatErrorAlert(ALERT, 7).embeds[0].footer?.text).toContain('7');
  });
});

describe('createRateLimiter', () => {
  const OPTIONS = { windowMs: 60_000, maxPerWindow: 5, repeatMs: 15 * 60_000 };

  it('deixa passar só o primeiro de erros iguais dentro da janela', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OPTIONS, now: () => now });

    const results = Array.from({ length: 10 }, () => limiter.admit('same'));
    expect(results.filter(Boolean)).toHaveLength(1);

    now = 2 * 60_000;
    expect(limiter.admit('same')).toBeUndefined();

    now = 15 * 60_000;
    expect(limiter.admit('same')).toBeTruthy();
  });

  it('um erro espaçado (um a cada 61 s) também espera o intervalo maior', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OPTIONS, now: () => now });

    const passed: number[] = [];
    // A quiet app during an outage: one occurrence every 61 s for an hour
    for (now = 0; now <= 60 * 60_000; now += 61_000) {
      if (limiter.admit('outage')) passed.push(now);
    }

    expect(passed).toHaveLength(4);
  });

  it('erros diferentes passam separados, até o teto da janela', () => {
    const limiter = createRateLimiter({ ...OPTIONS, maxPerWindow: 3, now: () => 0 });

    expect(['a', 'b', 'c', 'd'].map((key) => Boolean(limiter.admit(key)))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('um erro que continua acontecendo espera o intervalo maior para avisar de novo', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OPTIONS, now: () => now });

    expect(limiter.admit('outage')).toBeTruthy();
    const passed: number[] = [];
    // One occurrence every 10 s for 40 minutes
    for (now = 10_000; now <= 40 * 60_000; now += 10_000) {
      if (limiter.admit('outage')) passed.push(now);
    }

    expect(passed).toEqual([15 * 60_000, 30 * 60_000]);
  });

  it('o teto conta os avisos suprimidos e entrega a conta no próximo que passa', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OPTIONS, maxPerWindow: 2, now: () => now });

    limiter.admit('a');
    limiter.admit('b');
    expect(limiter.admit('c')).toBeUndefined();
    expect(limiter.admit('d')).toBeUndefined();
    expect(limiter.admit('a')).toBeUndefined(); // duplicate: not counted

    now = 60_000;
    expect(limiter.admit('e')?.suppressed).toBe(2);
    expect(limiter.admit('f')?.suppressed).toBe(0);
  });

  it('cancelar devolve a chave e a conta de suprimidos', () => {
    let now = 0;
    const limiter = createRateLimiter({ ...OPTIONS, maxPerWindow: 1, now: () => now });

    limiter.admit('a');
    limiter.admit('b');
    now = 60_000;
    const admission = limiter.admit('c');
    expect(admission?.suppressed).toBe(1);
    admission?.cancel();

    now = 120_000;
    const retry = limiter.admit('c');
    expect(retry?.suppressed).toBe(1);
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

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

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

  it('erros que só mudam no uuid ou no e-mail viram um aviso só', async () => {
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    await send({ ...ALERT, message: `no row for ${UUID} (ana@example.com)` });
    await send({
      ...ALERT,
      message: 'no row for 11111111-2222-4333-8444-555555555555 (bia@example.org)',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('se o Discord responde 429, o mesmo erro pode tentar de novo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 }));
    await send(ALERT);
    await send(ALERT);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['responde 500', () => fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }))],
    ['não responde a tempo', () => fetchMock.mockRejectedValueOnce(new Error('timeout'))],
  ])('se o Discord %s, o mesmo erro pode tentar de novo', async (_case, arrange) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });

    arrange();
    await send(ALERT);
    await send(ALERT);

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('não guarda chaves sem limite dentro de uma janela', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxPerWindow: 5000,
      repeatMs: 15 * 60_000,
      now: () => 0,
    });
    for (let i = 0; i < 3000; i++) limiter.admit(`key-${i}`);

    expect(limiter.size()).toBeLessThanOrEqual(1000);
  });

  it('manda a conta dos suprimidos junto com o próximo aviso', async () => {
    let now = 0;
    const send = createErrorAlerter({
      webhookUrl: () => WEBHOOK,
      fetch: fetchMock,
      limiter: createRateLimiter({
        windowMs: 60_000,
        maxPerWindow: 1,
        repeatMs: 15 * 60_000,
        now: () => now,
      }),
    });

    await send(ALERT);
    await send({ ...ALERT, message: 'b' });
    await send({ ...ALERT, message: 'c' });
    now = 60_000;
    await send({ ...ALERT, message: 'd' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.embeds[0].footer.text).toContain('2');
  });

  it('uma mensagem de 1 MB passa pelo caminho todo rápido', async () => {
    const send = createErrorAlerter({ webhookUrl: () => WEBHOOK, fetch: fetchMock });
    const start = performance.now();

    await send({ ...ALERT, message: 'a-'.repeat(500_000) });
    await send({ ...ALERT, message: 'a'.repeat(1_000_000) });

    expect(performance.now() - start).toBeLessThan(SLOW_MS);
  });

  describe('o webhook do ambiente', () => {
    it('só envia em produção', async () => {
      vi.stubEnv('DISCORD_ALERTS_WEBHOOK_URL', WEBHOOK);
      vi.stubEnv('VERCEL_ENV', 'preview');
      const send = createErrorAlerter({ fetch: fetchMock });

      await send(ALERT);
      expect(fetchMock).not.toHaveBeenCalled();

      vi.stubEnv('VERCEL_ENV', 'production');
      await send(ALERT);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
