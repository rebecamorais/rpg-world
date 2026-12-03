import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { applyHitPoints } from './hit-points';

/** Hit points as a sheet may hold them, the current ones even above the maximum. */
const hitPoints = () =>
  fc.record({
    hpCurrent: fc.nat(400),
    hpMax: fc.nat(300),
    hpTemp: fc.option(fc.nat(100), { nil: undefined }),
    deathSaves: fc.record({ successes: fc.nat(3), failures: fc.nat(3) }),
  });

/** Whatever the person types: negative, zero, fractions. */
const amount = () =>
  fc.oneof(fc.integer({ min: -100, max: 1000 }), fc.double({ min: -100, max: 1000, noNaN: true }));

describe('applyHitPoints (propriedades)', () => {
  it('dano nunca aumenta os PV nem os PV temporários', () => {
    fc.assert(
      fc.property(hitPoints(), amount(), (hp, value) => {
        const result = applyHitPoints(hp, 'damage', value);
        expect(result.hpCurrent).toBeLessThanOrEqual(hp.hpCurrent);
        expect(result.hpTemp).toBeLessThanOrEqual(hp.hpTemp ?? 0);
      }),
    );
  });

  // Not "healing never lowers HP": current hit points above the maximum come down to it.
  it('cura nunca passa do máximo', () => {
    fc.assert(
      fc.property(hitPoints(), amount(), (hp, value) => {
        expect(applyHitPoints(hp, 'heal', value).hpCurrent).toBeLessThanOrEqual(hp.hpMax);
      }),
    );
  });
});
