import { describe, expect, it } from 'vitest';

import { effectivePresentation, landingMs } from './presentation';

const LONG_AGO = { sinceLastResult: 60_000 };

describe('landingMs', () => {
  it('covers the wait instead of adding to it', () => {
    expect(landingMs('quick', { waited: 120, ...LONG_AGO })).toBe(430);
    expect(landingMs('immersive', { waited: 120, ...LONG_AGO })).toBe(980);
  });

  it('after a slow answer keeps only the shortest landing', () => {
    expect(landingMs('quick', { waited: 1800, ...LONG_AGO })).toBe(180);
    expect(landingMs('immersive', { waited: 1800, ...LONG_AGO })).toBe(650);
  });

  it('instant never waits', () => {
    expect(landingMs('instant', { waited: 5, ...LONG_AGO })).toBe(0);
  });

  it('is shorter for rolls of the same turn', () => {
    expect(landingMs('immersive', { waited: 50, sinceLastResult: 900 })).toBe(700);
  });
});

describe('effectivePresentation', () => {
  it('reduced motion wins over any choice', () => {
    expect(effectivePresentation('immersive', { reducedMotion: true, dice3d: true })).toBe(
      'instant',
    );
  });

  it('without 3D the immersive dice are the quick ones', () => {
    const can = { reducedMotion: false, dice3d: false };
    expect(effectivePresentation('immersive', can)).toBe('quick');
    expect(effectivePresentation('instant', can)).toBe('instant');
  });
});
