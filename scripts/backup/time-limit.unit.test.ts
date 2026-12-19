import { describe, expect, it } from 'vitest';

import { within } from './time-limit';

describe('within', () => {
  it('falha quando a resposta nunca chega', async () => {
    await expect(within(10, new Promise(() => {}))).rejects.toThrow('no answer in 0.01 s');
  });

  it('devolve a resposta, ou o erro, que chegou a tempo', async () => {
    await expect(within(1000, Promise.resolve('ok'))).resolves.toBe('ok');
    await expect(within(1000, Promise.reject(new Error('refused')))).rejects.toThrow('refused');
  });
});
