import { afterEach, describe, expect, it, vi } from 'vitest';

import { sendOrRelease } from './auth-email-throttle.repo';

const makeThrottle = () => ({
  claim: vi.fn().mockResolvedValue(true),
  release: vi.fn().mockResolvedValue(undefined),
});

afterEach(() => vi.restoreAllMocks());

describe('sendOrRelease', () => {
  it('o envio deu certo: a vaga fica', async () => {
    const throttle = makeThrottle();
    const send = vi.fn().mockResolvedValue(undefined);

    await sendOrRelease(throttle, 'hero@example.com', 'magiclink', send);

    expect(send).toHaveBeenCalledOnce();
    expect(throttle.release).not.toHaveBeenCalled();
  });

  it('o envio falhou: devolve a vaga daquele e-mail e tipo, e o erro do envio segue', async () => {
    const throttle = makeThrottle();
    const failure = new Error('smtp down');

    await expect(
      sendOrRelease(throttle, 'hero@example.com', 'recovery', () => Promise.reject(failure)),
    ).rejects.toBe(failure);
    expect(throttle.release).toHaveBeenCalledWith('hero@example.com', 'recovery');
  });

  it('devolver a vaga também falhou: segue o erro do envio, e o log não leva o e-mail', async () => {
    const throttle = makeThrottle();
    throttle.release.mockRejectedValue(new TypeError('function not found for hero@example.com'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('smtp down');

    await expect(
      sendOrRelease(throttle, 'hero@example.com', 'signup', () => Promise.reject(failure)),
    ).rejects.toBe(failure);
    expect(logged).toHaveBeenCalledWith('Failed to release the auth e-mail slot:', 'TypeError');
  });
});
