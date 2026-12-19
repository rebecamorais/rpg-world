import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, isHydrated, test } from './support/fixtures';

/*
 * `hydrated()` is what every other test trusts before typing. This one types in the same turn of the
 * event loop in which its signal first answers yes, on a slowed-down processor: if the signal came
 * before React's commit, hydration would put the old value back.
 */

/** Types 15 in the AC field as soon as `ready` (source of a function of the element) says so. */
async function typeAsSoonAs(page: Page, ready: string) {
  await page.addInitScript(`(() => {
    const ready = ${ready};
    const turn = new MessageChannel();
    turn.port1.onmessage = () => {
      const field = document.querySelector('input[aria-label="AC"]');
      if (!field || !ready(field)) return turn.port2.postMessage(0);
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(field, '15');
      field.dispatchEvent(new Event('input', { bubbles: true }));
      document.documentElement.dataset.typed = 'true';
    };
    turn.port2.postMessage(0);
  })()`);
}

test('o que se digita assim que hydrated() responde fica no campo', async ({ page, user: _ }) => {
  const id = await createCharacter(page, 'Early Typist');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await typeAsSoonAs(page, isHydrated.toString());
  await page.goto(characterUrl(id));
  // The processor runs 4× slower on purpose, so the page takes that much longer to be ready
  await expect(page.locator('html')).toHaveAttribute('data-typed', 'true', { timeout: 20_000 });

  // The draft has the edit: the sheet offers to save it
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  await expect(page.getByLabel('AC', { exact: true })).toHaveValue('15');
});
