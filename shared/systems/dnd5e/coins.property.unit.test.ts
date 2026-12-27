import { coin, coinPurse } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { COINS, type Coins, pay, toCopper } from './coins';

const COPPER: Record<string, number> = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };

/** A purse, a coin and an amount of it that the purse can pay. */
const affordable = () =>
  fc
    .tuple(coinPurse(), coin())
    .filter(([purse, c]) => toCopper(purse) >= COPPER[c])
    .chain(([purse, c]) =>
      fc
        .integer({ min: 1, max: Math.floor(toCopper(purse) / COPPER[c]) })
        .map((amount) => ({ purse, coin: c, amount })),
    );

const noNegative = (coins: Coins) =>
  COINS.forEach((c) => expect(coins[c]).toBeGreaterThanOrEqual(0));

describe('pay (propriedades)', () => {
  it('o valor em cobre se conserva: bolsa = depois + gasto − troco, e o gasto − troco é o preço', async () => {
    await fc.assert(
      fc.property(affordable(), ({ purse, coin: c, amount }) => {
        const result = pay(purse, amount, c);
        if (!result.ok) throw new Error('an affordable price must be paid');
        const { spent, change, after } = result;
        expect(toCopper(after)).toBe(toCopper(purse) - amount * COPPER[c]);
        expect(toCopper(spent) - toCopper(change)).toBe(amount * COPPER[c]);
      }),
    );
  });

  it('nenhuma moeda fica negativa', async () => {
    await fc.assert(
      fc.property(affordable(), ({ purse, coin: c, amount }) => {
        const result = pay(purse, amount, c);
        if (!result.ok) throw new Error('an affordable price must be paid');
        noNegative(result.spent);
        noNegative(result.change);
        noNegative(result.after);
      }),
    );
  });

  it('o troco nunca vem em electrum', async () => {
    await fc.assert(
      fc.property(affordable(), ({ purse, coin: c, amount }) => {
        const result = pay(purse, amount, c);
        if (!result.ok) throw new Error('an affordable price must be paid');
        expect(result.change.ep).toBe(0);
      }),
    );
  });
});
