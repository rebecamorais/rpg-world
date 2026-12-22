import type { Page } from '@playwright/test';

/** One roll of each kind, newest first; `more` adds free dice under them, to have what to scroll. */
const KINDS = [
  { what: 'free:1d100', type: 'free', displayTotal: 70 },
  {
    what: 'action:a1:attack',
    type: 'attack',
    label: 'Dagger',
    displayTotal: 25,
    markers: { natural20: true, natural1: false, critical: true },
  },
  { what: 'action:a1:damage:0', type: 'damage', label: 'Dagger', displayTotal: 7 },
  {
    what: 'spell:dnd5e:srd-5.1:spell:cure-wounds:healing:0:1',
    type: 'damage',
    label: 'Cure Wounds',
    displayTotal: 9,
  },
  { what: 'save:DEX', type: 'save', displayTotal: 12 },
  { what: 'skill:stealth', type: 'check', displayTotal: 17 },
  {
    what: 'initiative',
    type: 'check',
    displayTotal: 14,
    origin: 'party',
    who: { actor: 'Ana', character: 'Arani of the Very Long Family Name' },
  },
  { what: 'revealed', type: 'free', displayTotal: 11, origin: 'party', who: { gm: true } },
];

/** Puts rolls in the history of the open page, which has rolled at least once (that made its key). */
export async function fillRollHistory(page: Page, more = 0) {
  await page.evaluate(
    ({ kinds, extra }) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith('rpgworld:rolls:'))!;
      const now = Date.now();
      const all = [
        ...kinds,
        ...Array.from({ length: extra }, () => ({
          what: 'free:1d20',
          type: 'free',
          displayTotal: 8,
        })),
      ];
      const entries = all.map((roll, i) => ({
        id: `seed-${i}`,
        at: now - i * 60_000,
        origin: 'own',
        local: false,
        who: { character: 'Arani' },
        mode: 'normal',
        parts: [],
        total: roll.displayTotal,
        ...roll,
      }));
      localStorage.setItem(key, JSON.stringify({ v: 1, entries }));
      window.dispatchEvent(new StorageEvent('storage', { key }));
    },
    { kinds: KINDS, extra: more },
  );
}
