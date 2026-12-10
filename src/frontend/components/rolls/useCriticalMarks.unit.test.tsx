import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useCriticalMarks } from './useCriticalMarks';

const attack = { actionId: 'a1', what: 'action:a1:attack' };
const damage = (line: number) => ({ actionId: 'a1', what: `action:a1:damage:${line}` });

describe('useCriticalMarks', () => {
  it('um ataque crítico marca a ação; cada linha de dano rola crítica até o próximo ataque', () => {
    const { result } = renderHook(() => useCriticalMarks());
    act(() => result.current.afterRoll(attack, true));
    expect(result.current.marked.has('a1')).toBe(true);
    act(() => result.current.afterRoll(damage(0), false));
    expect(result.current.marked.has('a1')).toBe(true);
    act(() => result.current.afterRoll(damage(1), false));
    expect(result.current.marked.has('a1')).toBe(true);
    act(() => result.current.afterRoll({ ...attack, foundMark: true }, false));
    expect(result.current.marked.has('a1')).toBe(false);
  });

  it('a pessoa desmarca à mão; outra ação não muda', () => {
    const { result } = renderHook(() => useCriticalMarks());
    act(() => result.current.afterRoll(attack, true));
    act(() => result.current.afterRoll({ actionId: 'a2', what: 'action:a2:attack' }, false));
    expect(result.current.marked.has('a1')).toBe(true);
    act(() => result.current.set('a1', false));
    expect(result.current.marked.has('a1')).toBe(false);
  });

  it('marcada à mão com o ataque ainda no ar: o resultado comum não apaga', () => {
    const { result } = renderHook(() => useCriticalMarks());
    act(() => result.current.set('a1', true));
    act(() => result.current.afterRoll(attack, false));
    expect(result.current.marked.has('a1')).toBe(true);
  });

  it('rolagem sem ação não muda nada', () => {
    const { result } = renderHook(() => useCriticalMarks());
    act(() => result.current.afterRoll({ what: 'initiative' }, true));
    expect(result.current.marked.size).toBe(0);
  });
});
