import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { ROLL_TIMEOUT_MS, askRoll, recallRoll } from './ask-roll';

vi.mock('@client', async (original) => ({
  ...(await original<typeof import('@client')>()),
  rpgWorldApi: { post: vi.fn(), get: vi.fn() },
}));

const api = vi.mocked(rpgWorldApi);
const ID = 'request-1';
const WHO = { character: 'Ana' };
const ASK = {
  characterId: 'c1',
  target: 'party:p1',
  what: 'skill:stealth',
  mode: 'normal',
} as const;
const ROLLED = {
  rollId: 'r1',
  actorId: 'u1',
  characterId: 'c1',
  target: 'party:p1',
  hidden: false,
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 15,
  displayTotal: 15,
  warnings: [{ code: 'weapon-not-proficient' }],
  published: true,
};
const refused = (code: string, status: number, more = {}) =>
  new APIError(code, status, { error: code, ...more });

describe('askRoll', () => {
  beforeEach(() => vi.resetAllMocks());

  it('pede só o que rolar, onde e com que id; nunca um número', async () => {
    api.post.mockResolvedValue(ROLLED);
    const answer = await askRoll(ASK, ID, WHO);
    expect(api.post).toHaveBeenCalledWith(
      '/api/rolls',
      { ...ASK, requestId: ID },
      { signal: expect.any(AbortSignal) },
    );
    expect(answer).toMatchObject({
      status: 'done',
      roll: { id: 'r1', origin: 'own', local: false, who: WHO, partyId: 'p1', total: 15 },
    });
  });

  it('4xx é o "não" do servidor, com o código e o retryAfter', async () => {
    api.post.mockRejectedValue(refused('roll_error_rate_limited', 429, { retryAfter: 4 }));
    expect(await askRoll(ASK, ID, WHO)).toEqual({
      status: 'refused',
      code: 'roll_error_rate_limited',
      retryAfter: 4,
    });
  });

  it('rede caída ou 5xx: não se sabe se rolou, e não pede de novo', async () => {
    for (const error of [new TypeError('Failed to fetch'), new APIError('x', 503, {})]) {
      api.post.mockRejectedValueOnce(error);
      expect(await askRoll(ASK, ID, WHO)).toEqual({ status: 'unknown' });
    }
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  it('sem resposta em 10 s: desiste de esperar', async () => {
    vi.useFakeTimers();
    try {
      api.post.mockImplementation(
        (_url, _body, options) =>
          new Promise((_, reject) =>
            (options as RequestInit).signal!.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            ),
          ),
      );
      const answer = askRoll(ASK, ID, WHO);
      await vi.advanceTimersByTimeAsync(ROLL_TIMEOUT_MS);
      expect(await answer).toEqual({ status: 'unknown' });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('recallRoll', () => {
  beforeEach(() => vi.resetAllMocks());

  it('procura pelo id, sem rolar', async () => {
    api.get.mockResolvedValue(ROLLED);
    expect(await recallRoll(ID, WHO)).toMatchObject({ status: 'done', roll: { id: 'r1' } });
    expect(api.get).toHaveBeenCalledWith(`/api/rolls?requestId=${ID}`, expect.anything());
    expect(api.post).not.toHaveBeenCalled();
  });

  it('a rolagem foi recusada enquanto isto esperava: agora se sabe', async () => {
    api.get.mockRejectedValue(refused('roll_error_forbidden', 403));
    expect(await recallRoll(ID, WHO)).toEqual({ status: 'refused', code: 'roll_error_forbidden' });
  });

  it('não guardada, sem sessão ou sem rede: não prova nada', async () => {
    for (const error of [
      refused('roll_error_not_held', 404),
      refused('unauthorized', 401),
      new TypeError('Failed to fetch'),
    ]) {
      api.get.mockRejectedValueOnce(error);
      expect(await recallRoll(ID, WHO)).toBeNull();
    }
  });
});
