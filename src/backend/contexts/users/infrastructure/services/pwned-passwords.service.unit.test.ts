import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PwnedPasswordsService } from './pwned-passwords.service';

vi.mock('server-only', () => ({}));

// SHA-1 of "password": 5BAA6 1E4C9B93F3F0682250B6CF8331B7EE68FD8
const PASSWORD = 'password';
const PREFIX = '5BAA6';
const SUFFIX = '1E4C9B93F3F0682250B6CF8331B7EE68FD8';
const OTHER = '0018A45C4D1DEF81644B54AB7F969B88D65';

describe('PwnedPasswordsService', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const service = new PwnedPasswordsService();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const answer = (body: string, status = 200) =>
    fetchMock.mockResolvedValue(new Response(body, { status }));

  it('acha a senha na lista dos vazamentos', async () => {
    answer(`${OTHER}:1\r\n${SUFFIX}:9545824`);

    expect(await service.isLeaked(PASSWORD)).toBe(true);
  });

  it('a senha que não está na lista não vazou', async () => {
    answer(`${OTHER}:1\r\n00D4F6E8FA6EECAD2A3AA415EEC418D38EC:2`);

    expect(await service.isLeaked(PASSWORD)).toBe(false);
  });

  // Add-Padding fills the answer with made-up hashes, all with a count of 0
  it('uma linha de preenchimento, com contagem 0, não é vazamento', async () => {
    answer(`${OTHER}:1\r\n${SUFFIX}:0`);

    expect(await service.isLeaked(PASSWORD)).toBe(false);
  });

  it('só os 5 primeiros caracteres do hash saem daqui, e a resposta vem preenchida', async () => {
    answer('');

    await service.isLeaked(PASSWORD);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${PREFIX}`);
    expect(init?.method ?? 'GET').toBe('GET');
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toEqual({ 'Add-Padding': 'true' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  // An outage there must not stop anyone from signing up or changing a password here
  it.each([
    ['a rede falha', 'TypeError', () => fetchMock.mockRejectedValue(new TypeError(PREFIX))],
    [
      'a consulta passa do tempo',
      'TimeoutError',
      () => fetchMock.mockRejectedValue(new DOMException(PREFIX, 'TimeoutError')),
    ],
    ['o serviço responde erro', 'Error', () => answer(`${SUFFIX}:5`, 503)],
  ])('quando %s, a senha passa e o registro leva só o nome do erro', async (_when, name, fail) => {
    fail();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(await service.isLeaked(PASSWORD)).toBe(false);

    expect(logged.mock.calls).toEqual([['Failed to check for a leaked password:', name]]);
  });
});
