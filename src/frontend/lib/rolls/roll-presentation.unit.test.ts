import { describe, expect, it } from 'vitest';

import { isPresentation, landingMs, presentationKey } from './roll-presentation';

describe('landingMs', () => {
  it('cobre a espera em vez de somar a ela', () => {
    expect(landingMs('quick', 0)).toBe(550);
    expect(landingMs('quick', 120)).toBe(430);
    expect(landingMs('quick', 1800)).toBe(180);
  });

  it('instantâneo nunca espera', () => expect(landingMs('instant', 5)).toBe(0));
});

it('a escolha é de cada conta, e o demo tem a sua', () => {
  expect(presentationKey('a')).not.toBe(presentationKey('b'));
  expect(presentationKey(null)).toBe('rpgworld:roll-look:demo');
  expect(isPresentation('quick')).toBe(true);
  expect(isPresentation('immersive')).toBe(false);
});
