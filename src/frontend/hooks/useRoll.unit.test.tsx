import { act } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APIError, rpgWorldApi } from '@client';

import { ROLL_TIMEOUT_MS, useRoll } from './useRoll';

vi.mock('@client', async (original) => ({
  ...(await original<typeof import('@client')>()),
  rpgWorldApi: { post: vi.fn() },
}));

const api = vi.mocked(rpgWorldApi);
const ROLLED = {
  rollId: 'r1',
  actorId: 'u1',
  characterId: 'c1',
  target: 'self',
  hidden: false,
  what: 'skill:stealth',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 15,
  displayTotal: 15,
  warnings: [{ code: 'weapon-not-proficient' }],
  published: false,
};

function setup() {
  const add = vi.fn();
  const hook = renderHookWithProviders(() =>
    useRoll({ characterId: 'c1', history: { add }, who: { character: 'Ana' } }),
  );
  return { ...hook, add };
}

const request = { target: 'self', what: 'skill:stealth', mode: 'normal' } as const;

describe('useRoll', () => {
  beforeEach(() => vi.resetAllMocks());

  it('pede à rota só o que rolar e onde; grava a resposta no histórico', async () => {
    api.post.mockResolvedValue(ROLLED);
    const { result, add } = setup();
    let outcome;
    await act(async () => {
      outcome = await result.current.roll(request);
    });
    expect(api.post).toHaveBeenCalledWith(
      '/api/rolls',
      { characterId: 'c1', ...request },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(outcome).toEqual({ status: 'done', roll: ROLLED });
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'r1', origin: 'own', local: false, who: { character: 'Ana' } }),
    );
  });

  it('4xx é recusa, com o código e o retryAfter; o 403 refaz a lista de destinos', async () => {
    api.post.mockRejectedValue(
      new APIError('roll_error_rate_limited', 429, {
        error: 'roll_error_rate_limited',
        retryAfter: 4,
      }),
    );
    const { result, queryClient, add } = setup();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    let outcome;
    await act(async () => {
      outcome = await result.current.roll(request);
    });
    expect(outcome).toEqual({ status: 'refused', code: 'roll_error_rate_limited', retryAfter: 4 });
    expect(invalidate).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();

    api.post.mockRejectedValue(
      new APIError('roll_error_forbidden', 403, { error: 'roll_error_forbidden' }),
    );
    await act(async () => {
      outcome = await result.current.roll({ ...request, target: 'party:p1' });
    });
    expect(outcome).toEqual({ status: 'refused', code: 'roll_error_forbidden' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['roll-targets', 'c1'] });
  });

  it('rede caída ou 5xx: falha, que oferece a local', async () => {
    const { result } = setup();
    for (const error of [new TypeError('Failed to fetch'), new APIError('x', 503, {})]) {
      api.post.mockRejectedValue(error);
      let outcome;
      await act(async () => {
        outcome = await result.current.roll(request);
      });
      expect(outcome).toEqual({ status: 'failed' });
    }
  });

  it('tempo esgotado: não se sabe se chegou à mesa', async () => {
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
      const { result } = setup();
      let outcome: unknown;
      await act(async () => {
        const pending = result.current.roll(request).then((o) => (outcome = o));
        await vi.advanceTimersByTimeAsync(ROLL_TIMEOUT_MS);
        await pending;
      });
      expect(outcome).toEqual({ status: 'unknown' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('ocupado enquanto espera; um segundo pedido no meio não sai', async () => {
    let answer!: (value: unknown) => void;
    api.post.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const { result } = setup();
    let first!: Promise<unknown>;
    act(() => {
      first = result.current.roll(request);
    });
    expect(result.current.pending).toBe(true);
    let second;
    await act(async () => {
      second = await result.current.roll(request);
    });
    expect(second).toEqual({ status: 'busy' });
    await act(async () => {
      answer(ROLLED);
      await first;
    });
    expect(result.current.pending).toBe(false);
    expect(api.post).toHaveBeenCalledTimes(1);
  });
});
