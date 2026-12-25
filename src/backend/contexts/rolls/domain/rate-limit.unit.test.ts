import { describe, expect, it } from 'vitest';

import { SlidingWindowLimiter } from './rate-limit';

const MINUTE = 60_000;

describe('SlidingWindowLimiter', () => {
  it('deixa passar até o limite e recusa o seguinte, dizendo quando volta', () => {
    let now = 1_000;
    const limiter = new SlidingWindowLimiter({ limit: 60, windowMs: MINUTE, now: () => now });

    for (let i = 0; i < 60; i++) {
      expect(limiter.take('ana')).toEqual({ ok: true });
      now += 100;
    }
    // The first one was at 1_000: it leaves the window at 61_000
    expect(limiter.take('ana')).toEqual({ ok: false, retryAfterMs: 1_000 + MINUTE - now });
  });

  it('volta a passar quando o pedido mais antigo sai da janela', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 2, windowMs: MINUTE, now: () => now });
    limiter.take('ana');
    now = 30_000;
    limiter.take('ana');
    expect(limiter.take('ana').ok).toBe(false);

    now = MINUTE;
    expect(limiter.take('ana')).toEqual({ ok: true });
    expect(limiter.take('ana').ok).toBe(false);
    now = 30_000 + MINUTE;
    expect(limiter.take('ana')).toEqual({ ok: true });
  });

  it('o pedido recusado não conta', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 1, windowMs: MINUTE, now: () => now });
    limiter.take('ana');
    now = 59_000;
    expect(limiter.take('ana').ok).toBe(false);
    now = MINUTE;
    expect(limiter.take('ana')).toEqual({ ok: true });
  });

  it('uma pessoa não gasta o limite de outra', () => {
    const limiter = new SlidingWindowLimiter({ limit: 1, windowMs: MINUTE, now: () => 0 });
    expect(limiter.take('ana').ok).toBe(true);
    expect(limiter.take('ana').ok).toBe(false);
    expect(limiter.take('bia').ok).toBe(true);
  });

  it('esquece quem ficou sem pedidos na janela, para o mapa não crescer', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 5, windowMs: MINUTE, now: () => now });
    limiter.take('ana');
    limiter.take('bia');
    expect(limiter.size).toBe(2);

    now = MINUTE + 1;
    limiter.take('caio');
    expect(limiter.size).toBe(1);
  });

  it('esquece também quem fez o último pedido exatamente uma janela atrás', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 5, windowMs: MINUTE, now: () => now });
    limiter.take('ana');

    now = MINUTE;
    limiter.take('caio');
    expect(limiter.size).toBe(1);
  });

  it('faz a limpeza uma vez por janela, não a cada pedido', () => {
    let now = 0;
    const limiter = new SlidingWindowLimiter({ limit: 5, windowMs: MINUTE, now: () => now });
    limiter.take('caio');
    now = 30_000;
    limiter.take('ana');
    now = MINUTE;
    limiter.take('caio');
    expect(limiter.size).toBe(2);

    // Ana's request left the window, but the last cleanup was 30 s ago: she stays for now
    now = MINUTE + 30_000;
    limiter.take('caio');
    expect(limiter.size).toBe(2);

    // Exactly one window after the last cleanup, the next one runs
    now = 2 * MINUTE;
    limiter.take('caio');
    expect(limiter.size).toBe(1);
  });

  it('recusa configuração sem sentido', () => {
    expect(() => new SlidingWindowLimiter({ limit: 0, windowMs: MINUTE })).toThrow(RangeError);
    expect(() => new SlidingWindowLimiter({ limit: 1, windowMs: 0 })).toThrow(RangeError);
  });

  it('o erro de configuração diz qual valor veio errado', () => {
    expect(() => new SlidingWindowLimiter({ limit: 1.5, windowMs: MINUTE })).toThrow('limit 1.5');
    expect(() => new SlidingWindowLimiter({ limit: 1, windowMs: -1 })).toThrow('windowMs -1');
  });
});
