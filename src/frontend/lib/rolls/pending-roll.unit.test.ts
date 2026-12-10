import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PENDING_MS, pendingKey, pendingRoll, tabStorage } from './pending-roll';

const KEY = pendingKey('u1', 'c1');
const request = { what: 'skill:stealth' };

describe('pendingRoll', () => {
  const values = new Map<string, string>();
  beforeEach(() => {
    values.clear();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
      },
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('guarda qual pedido foi, até a resposta dele; a de outro não apaga', () => {
    const pending = pendingRoll(KEY);
    pending.save('r1', request);
    expect(pendingRoll(KEY).read()).toMatchObject({ id: 'r1', request });
    pending.clear('other');
    expect(pending.read()?.id).toBe('r1');
    pending.clear('r1');
    expect(values.size).toBe(0);
  });

  it('outra conta ou outra ficha não vê', () => {
    pendingRoll(KEY).save('r1', request);
    expect(pendingRoll(pendingKey('u2', 'c1')).read()).toBeNull();
    expect(pendingRoll(pendingKey('u1', 'c2')).read()).toBeNull();
  });

  it('vale só enquanto o servidor ainda pode ter a resposta', () => {
    let now = 0;
    const pending = pendingRoll(KEY, tabStorage, () => now);
    pending.save('r1', request);
    now = PENDING_MS;
    expect(pending.read()?.id).toBe('r1');
    now += 1;
    expect(pending.read()).toBeNull();
  });

  it('texto estranho ou armazenamento bloqueado: nada a retomar, e não lança', () => {
    for (const text of ['{', 'null', '{"id":1}', '{"id":"a","at":0}']) {
      values.set(KEY, text);
      expect(pendingRoll(KEY).read()).toBeNull();
    }
    const blocked = pendingRoll(KEY, () => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(() => blocked.save('r1', request)).not.toThrow();
    expect(() => blocked.clear('r1')).not.toThrow();
    expect(blocked.read()).toBeNull();
  });
});
