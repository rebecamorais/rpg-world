import { act } from '@testing-library/react';
import { renderHookWithProviders } from '@tests/helpers/render';
import { afterEach, describe, expect, it } from 'vitest';

import { UserProvider } from '@frontend/context/UserContext';
import type { HistoryEntry } from '@frontend/lib/rolls/roll-history';

import { useRollHistory } from './useRollHistory';

const entry = (id: string): HistoryEntry => ({
  id,
  at: Date.now(),
  origin: 'own',
  local: false,
  who: {},
  what: 'initiative',
  type: 'check',
  mode: 'normal',
  parts: [],
  total: 12,
  displayTotal: 12,
});

function asUser(id: string) {
  return function AsUser({ children }: { children: React.ReactNode }) {
    return <UserProvider user={{ id, email: `${id}@example.com` }}>{children}</UserProvider>;
  };
}

describe('useRollHistory', () => {
  afterEach(() => localStorage.clear());

  it('grava na chave da conta e lê de volta', () => {
    const { result } = renderHookWithProviders(() => useRollHistory(), {
      wrapper: asUser('u1'),
    });
    act(() => result.current.add(entry('r1')));
    expect(result.current.entries.map((e) => e.id)).toEqual(['r1']);
    expect(localStorage.getItem('rpgworld:rolls:u1')).toContain('"r1"');
  });

  it('outra aba gravou: o evento storage atualiza a lista', () => {
    const { result } = renderHookWithProviders(() => useRollHistory(), {
      wrapper: asUser('u1'),
    });
    localStorage.setItem(
      'rpgworld:rolls:u1',
      JSON.stringify({ v: 1, entries: [entry('from-other-tab')] }),
    );
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'rpgworld:rolls:u1' }));
    });
    expect(result.current.entries.map((e) => e.id)).toEqual(['from-other-tab']);
  });

  it('sem localStorage: indisponível, sem lançar', () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    try {
      const { result } = renderHookWithProviders(() => useRollHistory(), {
        wrapper: asUser('u1'),
      });
      expect(result.current.available).toBe(false);
      act(() => result.current.add(entry('r1')));
      expect(result.current.entries).toEqual([]);
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });
});
