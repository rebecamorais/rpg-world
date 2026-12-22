import type { Locator, Page } from '@playwright/test';

import { characterUrl, createCharacter, editProficiencies, expect, test } from './support/fixtures';

/*
 * A long list (the 40 weapons of the proficiency picker, in its dialog on Lore) used to grow past the screen: the select's
 * height cap was written in Tailwind v3 syntax, which v4 drops. Every Select in the app shares
 * `SelectContent`, so this one list stands for all of them.
 */

/** What scrolls around the field: the dialog's groups. By CSS: an open list hides them by role. */
const groupsOf = (page: Page) => page.locator('[role="dialog"] .overflow-y-auto');

/** How far the page and the dialog's groups have scrolled. */
const scrolled = (page: Page) =>
  groupsOf(page).evaluate((groups) => [window.scrollY, groups.scrollTop]);

/** The dialog with the weapon field on screen, where `at` puts it. */
async function showWeaponField(page: Page, at: 'as-is' | 'top' | 'bottom') {
  const id = await createCharacter(page, 'Picker');
  // Enough around the weapons for the field to reach both ends of what scrolls
  const own = (name: string) => Array.from({ length: 12 }, (_, i) => `${name} ${i + 1}`);
  const saved = await page.request.put(`/api/characters/${id}`, {
    data: {
      updates: { proficiencies: { armor: { own: own('Plate') }, tools: { own: own('Kit') } } },
    },
  });
  expect(saved.ok()).toBe(true);
  await page.goto(characterUrl(id, '/lore'));
  const dialog = await editProficiencies(page);
  await dialog.getByRole('button', { name: 'Add to Weapons' }).click();
  const trigger = page.locator('#proficiency-add-weapons');
  await expect(trigger).toBeFocused();
  if (at !== 'as-is') {
    await trigger.evaluate((field, end) => {
      const groups = field.closest('.overflow-y-auto')!;
      const [box, around] = [field, groups].map((el) => el.getBoundingClientRect());
      groups.scrollBy(0, end === 'top' ? box.top - around.top - 8 : box.bottom - around.bottom + 8);
    }, at);
    await expect(trigger).toBeInViewport({ ratio: 1 });
  }
  // Away from the list: options that arrive under a resting pointer make it hover, and take the focus
  await page.mouse.move(0, 0);
  return trigger;
}

async function openWeaponPicker(page: Page, at: 'as-is' | 'top' | 'bottom') {
  const trigger = await showWeaponField(page, at);
  await trigger.focus();
  const before = await scrolled(page);
  await page.keyboard.press('Enter');
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  // Until the weapons answer, the list only says it is loading; then focus goes to its first option
  await expect(page.getByRole('option').first()).toBeFocused();
  await expect(page.getByRole('option', { name: 'Whip' })).toBeAttached();
  expect(await scrolled(page), 'opening the list moved what is behind it').toEqual(before);
  return { trigger, listbox };
}

const focusedInView = async (option: Locator) => {
  await expect(option).toBeFocused();
  await expect(option).toBeInViewport({ ratio: 1 });
};

/** Every `/api/items` from now on waits for `release`. */
async function holdItems(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/items?*', async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

async function expectInsideViewport(page: Page, listbox: ReturnType<Page['getByRole']>) {
  // The box settles after the opening animation
  await expect(async () => {
    const box = (await listbox.boundingBox())!;
    const height = page.viewportSize()!.height;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(box.height).toBeLessThanOrEqual(320 + 1);
  }).toPass();
}

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
]) {
  test.describe(`lista longa no select, ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test('cabe na tela, rola por dentro até a última opção e guarda a escolha', async ({
      page,
      user: _,
    }) => {
      const { trigger, listbox } = await openWeaponPicker(page, 'as-is');
      await expectInsideViewport(page, listbox);

      // The list scrolls inside itself, down to the last option, and the page stays put
      const before = await scrolled(page);
      const last = page.getByRole('option').last();
      await expect(async () => {
        const box = (await listbox.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 2000);
        await expect(last).toBeInViewport({ ratio: 1, timeout: 500 });
      }).toPass();
      expect(await scrolled(page)).toEqual(before);
      await expectInsideViewport(page, listbox);

      // The last weapon, just above "Other…"
      const picked = 'Whip';
      await page.getByRole('option', { name: picked }).click();
      await expect(listbox).toBeHidden();
      await expect(trigger).toHaveText(picked);

      // Reopened, the list keeps and focuses the choice; Escape returns to the field
      await trigger.focus();
      await page.keyboard.press('Enter');
      const chosen = page.getByRole('option', { name: picked });
      await expect(chosen).toBeFocused();
      await expect(chosen).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Escape');
      await expect(listbox).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    for (const at of ['top', 'bottom'] as const) {
      test(`teclado (${at === 'top' ? 'com espaço embaixo' : 'perto do fim da tela'}): setas, Home, End, Enter e Esc, com a opção focada à vista`, async ({
        page,
        user: _,
      }) => {
        const { trigger, listbox } = await openWeaponPicker(page, at);
        const options = page.getByRole('option');
        await page.keyboard.press('End');
        await focusedInView(options.last());
        await expectInsideViewport(page, listbox);
        await page.keyboard.press('Home');
        await focusedInView(options.first());
        await page.keyboard.press('ArrowDown');
        await focusedInView(options.nth(1));
        await page.keyboard.press('ArrowDown');
        await focusedInView(options.nth(2));
        await page.keyboard.press('ArrowUp');
        await focusedInView(options.nth(1));

        const name = (await options.nth(1).textContent())!.trim();
        await page.keyboard.press('Enter');
        await expect(listbox).toBeHidden();
        await expect(trigger).toHaveText(name);
        await expect(trigger).toBeFocused();

        // Escape closes without changing the choice
        await page.keyboard.press('Enter');
        await focusedInView(page.getByRole('option', { name, exact: true }));
        await page.keyboard.press('End');
        await focusedInView(options.last());
        await page.keyboard.press('Escape');
        await expect(listbox).toBeHidden();
        await expect(trigger).toHaveText(name);
        await expect(trigger).toBeFocused();
      });
    }

    test('aberta antes de as armas chegarem, diz que carrega e recebe a lista inteira sem perder o foco', async ({
      page,
      user: _,
    }) => {
      const release = await holdItems(page);
      const trigger = await showWeaponField(page, 'top');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const options = page.getByRole('option');
      await expect(options).toHaveText(['Loading…']);
      await expect(page.getByRole('listbox')).toBeFocused();
      await page.keyboard.press('End');

      release();
      await focusedInView(options.first());
      await expect(page.getByRole('option', { name: 'Whip' })).toBeAttached();
      await page.keyboard.press('ArrowDown');
      await focusedInView(options.nth(1));
      await page.keyboard.press('End');
      await focusedInView(options.last());
      await expectInsideViewport(page, page.getByRole('listbox'));
    });

    // The field sits just above the dialog's edge: the one line that says it loads would fit below
    test('aberta perto do fim da tela enquanto carrega, a lista cheia não fica espremida', async ({
      page,
      user: _,
    }) => {
      const release = await holdItems(page);
      const trigger = await showWeaponField(page, 'bottom');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const listbox = page.getByRole('listbox');
      await expect(page.getByRole('option')).toHaveText(['Loading…']);
      await expectInsideViewport(page, listbox);

      release();
      await expect(page.getByRole('option', { name: 'Whip' })).toBeAttached();
      await expectInsideViewport(page, listbox);
      expect((await listbox.boundingBox())!.height).toBeGreaterThan(200);
    });

    // Typing your own weapon needs no catalog: while the app tries again, "Other…" is there
    test('com o catálogo falhando, "Outro…" aparece sem esperar as novas tentativas', async ({
      page,
      user: _,
    }) => {
      let asked = 0;
      await page.route('**/api/items?*', async (route) => {
        // The first answer is an error; the retries never answer
        if ((asked += 1) === 1) await route.fulfill({ status: 503, json: {} });
      });
      const trigger = await showWeaponField(page, 'top');
      await expect.poll(() => asked).toBeGreaterThan(1);
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('option').first()).toBeFocused({ timeout: 1000 });
      await page.keyboard.press('End');
      await focusedInView(page.getByRole('option', { name: 'Other…' }));
      await page.keyboard.press('Enter');
      await expect(page.getByRole('textbox', { name: 'Write it as you want it' })).toBeFocused();
    });

    test('com o catálogo sem responder, "Outro…" aparece mesmo assim', async ({
      page,
      user: _,
    }) => {
      await holdItems(page);
      const trigger = await showWeaponField(page, 'top');
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('option')).toHaveText(['Loading…']);
      await page.keyboard.press('End');
      await expect(page.getByRole('option', { name: 'Other…' })).toBeVisible();
      await focusedInView(page.getByRole('option').first());
    });

    // The catalog failed, so the list opened with its few fixed options; the connection comes back
    // and the 40 weapons land among them
    test('armas que chegam com a lista aberta não tiram a opção focada da vista', async ({
      page,
      context,
      user: _,
    }) => {
      await page.route('**/api/items?*', (route) => route.fulfill({ status: 404, json: {} }));
      const trigger = await showWeaponField(page, 'top');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const options = page.getByRole('option');
      await focusedInView(options.first());
      await page.keyboard.press('End');
      const other = page.getByRole('option', { name: 'Other…' });
      await focusedInView(other);
      const few = await options.count();
      expect(few).toBeLessThan(10);

      await page.unroute('**/api/items?*');
      const release = await holdItems(page);
      const asked = page.waitForRequest('**/api/items?*');
      await context.setOffline(true);
      await context.setOffline(false);
      await asked;
      await expect(options).toHaveCount(few);
      await focusedInView(other);

      release();
      await expect(page.getByRole('option', { name: 'Whip' })).toBeAttached();
      await focusedInView(other);
      await page.keyboard.press('ArrowUp');
      await focusedInView(page.getByRole('option', { name: 'Whip' }));
      await page.keyboard.press('Home');
      await focusedInView(options.first());
      await expectInsideViewport(page, page.getByRole('listbox'));
    });

    test('a tecla pressionada no instante em que a lista abre não se perde', async ({
      page,
      user: _,
    }) => {
      const { trigger } = await openWeaponPicker(page, 'bottom');
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      // End right as the field opens, before Radix has placed the list and given it the focus
      await trigger.evaluate((field) => {
        new MutationObserver((_records, observer) => {
          observer.disconnect();
          if (document.activeElement !== field) throw new Error('the list already has the focus');
          field.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
          );
        }).observe(field, { attributeFilter: ['aria-expanded'] });
      });
      await page.keyboard.press('Enter');
      await focusedInView(page.getByRole('option', { name: 'Other…' }));
    });

    test('perto do fim da tela, a lista continua inteira à vista', async ({ page, user: _ }) => {
      const { listbox } = await openWeaponPicker(page, 'bottom');
      await expectInsideViewport(page, listbox);
    });

    test('perto do fim da tela, abrir com o ponteiro não rola nada', async ({ page, user: _ }) => {
      const trigger = await showWeaponField(page, 'bottom');
      const before = await scrolled(page);
      await trigger.click();
      await expect(page.getByRole('option').first()).toBeFocused();
      await expectInsideViewport(page, page.getByRole('listbox'));
      expect(await scrolled(page)).toEqual(before);
    });
  });
}
