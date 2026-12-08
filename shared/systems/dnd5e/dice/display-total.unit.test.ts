import { describe, expect, it } from 'vitest';

import { displayTotal } from './display-total';

describe('displayTotal', () => {
  it('o dano mostra no mínimo 0', () => {
    expect(displayTotal('damage', -2)).toBe(0);
    expect(displayTotal('damage', 0)).toBe(0);
    expect(displayTotal('damage', 7)).toBe(7);
  });

  it.each(['check', 'save', 'attack', 'free'] as const)('%s mostra o número negativo', (type) => {
    expect(displayTotal(type, -2)).toBe(-2);
    expect(displayTotal(type, 5)).toBe(5);
  });
});
