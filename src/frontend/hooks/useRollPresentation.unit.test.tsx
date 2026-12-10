import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UserProvider } from '@frontend/context/UserContext';

import { useRollPresentation } from './useRollPresentation';

const state = vi.hoisted(() => ({ isDemo: false, reduced: false }));
vi.mock('@frontend/demo/DemoContext', () => ({ useDemo: () => ({ isDemo: state.isDemo }) }));
vi.mock('@frontend/hooks/useMediaQuery', () => ({ useMediaQuery: () => state.reduced }));

const as = (id: string) =>
  renderHook(() => useRollPresentation(), {
    wrapper: ({ children }) => (
      <UserProvider user={{ id, email: `${id}@example.com` }}>{children}</UserProvider>
    ),
  });

describe('useRollPresentation', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.assign(state, { isDemo: false, reduced: false });
  });
  afterEach(() => void vi.restoreAllMocks());

  it('rápido por padrão; a escolha é só da conta que escolheu', () => {
    const ana = as('ana');
    expect(ana.result.current.presentation).toBe('quick');
    act(() => ana.result.current.choose('instant'));
    expect(ana.result.current.presentation).toBe('instant');
    expect(as('ana').result.current.presentation).toBe('instant');
    expect(as('bia').result.current.presentation).toBe('quick');
    state.isDemo = true;
    expect(as('ana').result.current.presentation).toBe('quick');
  });

  it('reduzir movimento: instantâneo, sem mudar o que foi escolhido', () => {
    state.reduced = true;
    const { result } = as('ana');
    expect(result.current).toMatchObject({ presentation: 'instant', chosen: 'quick' });
  });

  it('armazenamento bloqueado: vale nesta visita', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const { result } = as('caio');
    act(() => result.current.choose('instant'));
    expect(result.current.presentation).toBe('instant');
  });
});
