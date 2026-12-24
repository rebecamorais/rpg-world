import type { Page } from '@playwright/test';

import {
  characterUrl,
  createCharacter,
  expect,
  hydrated,
  isHydrated,
  test,
} from './support/fixtures';

/*
 * Two moments of typing on a slowed-down processor. As soon as the server's HTML has the field, long
 * before React: the app keeps the text (early-typing.ts) and gives it to the form. And in the same
 * turn of the event loop in which `hydrated()`'s signal first answers yes, which every other test
 * trusts before typing: if the signal came before React's commit, hydration would put the old value
 * back.
 */

/** Types `value` in the field as soon as `ready` (source of a function of the element) says so. */
async function typeAsSoonAs(page: Page, selector: string, value: string, ready = '() => true') {
  await page.addInitScript(`(() => {
    const ready = ${ready};
    const turn = new MessageChannel();
    turn.port1.onmessage = () => {
      const field = document.querySelector(${JSON.stringify(selector)});
      if (!field || !ready(field)) return turn.port2.postMessage(0);
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event('input', { bubbles: true }));
      document.documentElement.dataset.typed = String(
        !Object.keys(field).some((key) => key.startsWith('__reactProps')),
      );
    };
    turn.port2.postMessage(0);
  })()`);
}

async function slowDown(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
}

// The processor runs 4× slower on purpose, so the page takes that much longer to be ready
const SLOW = { timeout: 20_000 };
const AC = 'input[aria-label="AC"]';

// `early`: what `data-typed` must say, so "before hydration" can't pass by typing late
for (const [moment, ready, early] of [
  ['antes da hidratação', undefined, 'true'],
  ['assim que hydrated() responde', isHydrated.toString(), 'false'],
] as const) {
  test(`o que se digita ${moment} fica na ficha`, async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Early Typist');
    await slowDown(page);
    await typeAsSoonAs(page, AC, '15', ready);
    await page.goto(characterUrl(id));
    await expect(page.locator('html')).toHaveAttribute('data-typed', early, SLOW);

    // The draft has the edit: the sheet offers to save it
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled(SLOW);
    await expect(page.getByLabel('AC', { exact: true })).toHaveValue('15');
  });
}

test('o e-mail digitado no login antes da hidratação chega ao formulário', async ({ page }) => {
  await slowDown(page);
  await typeAsSoonAs(page, 'input[type="email"]', 'early@example.com');
  await page.goto('/login');
  // `true`: typed while React had not touched the field yet
  await expect(page.locator('html')).toHaveAttribute('data-typed', 'true', SLOW);

  const email = page.getByLabel('Email', { exact: true });
  await hydrated(email);
  // Switching the tab draws the form again, from what it has: a text only in the DOM would be wiped
  await page.getByRole('tab', { name: 'Magic link' }).click();
  await expect(page.getByRole('button', { name: 'Send magic link' })).toBeVisible();
  await expect(email).toHaveValue('early@example.com');
});
