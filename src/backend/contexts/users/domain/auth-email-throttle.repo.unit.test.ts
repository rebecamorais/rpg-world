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

  it('devolver a vaga também falhou: segue o erro do envio, e o log leva o código, não o e-mail', async () => {
    const throttle = makeThrottle();
    throttle.release.mockRejectedValue(
      Object.assign(new Error('function not found for hero@example.com'), { code: 'PGRST202' }),
    );
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('smtp down');

    await expect(
      sendOrRelease(throttle, 'hero@example.com', 'signup', () => Promise.reject(failure)),
    ).rejects.toBe(failure);
    expect(logged).toHaveBeenCalledWith('Failed to release the auth e-mail slot:', 'PGRST202');
  });

  it('erro sem código ao devolver a vaga: o log leva o nome do erro', async () => {
    const throttle = makeThrottle();
    throttle.release.mockRejectedValue(new TypeError('fetch failed'));
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      sendOrRelease(throttle, 'hero@example.com', 'signup', () =>
        Promise.reject(new Error('smtp down')),
      ),
    ).rejects.toThrow('smtp down');
    expect(logged).toHaveBeenCalledWith('Failed to release the auth e-mail slot:', 'TypeError');
  });
});
