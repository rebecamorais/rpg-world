import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

/*
 * A long list (the 40 weapons of the proficiency picker) used to grow past the screen: the select's
 * height cap was written in Tailwind v3 syntax, which v4 drops. Every Select in the app shares
 * `SelectContent`, so this one list stands for all of them.
 */

async function openWeaponPicker(page: Page, at: 'as-is' | 'top' | 'bottom') {
  const id = await createCharacter(page, 'Picker');
  await page.goto(characterUrl(id));
  await (await hydrated(page.getByRole('button', { name: 'Add to Weapons' }))).click();
  const trigger = page.locator('#proficiency-add-weapons');
  if (at === 'bottom') {
    // The field sits at the bottom edge of the screen: the list has to open upwards or shrink
    await trigger.evaluate((el) => {
      window.scrollBy(0, el.getBoundingClientRect().bottom - window.innerHeight + 8);
    });
  }
  if (at === 'top') {
    // Room below the field: the list opens without moving the page (see the keyboard test)
    await trigger.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  }
  await trigger.focus();
  await page.keyboard.press('Enter');
  const listbox = page.getByRole('listbox');
  await expect(listbox).toBeVisible();
  // The weapons come from a request of their own: until it answers, the list has only its few fixed
  // options, and the 40 weapons then land between them, under the focused one
  await expect(page.getByRole('option', { name: 'Whip' })).toBeAttached();
  // Radix moves focus into the list once it is placed
  await expect(page.getByRole('option').first()).toBeFocused();
  return { trigger, listbox };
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
      const scrollY = await page.evaluate(() => window.scrollY);
      const last = page.getByRole('option').last();
      await expect(async () => {
        const box = (await listbox.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.wheel(0, 2000);
        await expect(last).toBeInViewport({ ratio: 1, timeout: 500 });
      }).toPass();
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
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
        const focused = async (option: ReturnType<Page['getByRole']>) => {
          await expect(option).toBeFocused();
          await expect(option).toBeInViewport({ ratio: 1 });
        };

        // Radix 2.4 keeps the list off screen (`translate(0, -200%)`) until it is placed, and every
        // time it is placed again it focuses the selected item (`isPositioned` →
        // `focusSelectedItem`): a key pressed before that is undone. Opened low on a phone, the
        // first opening also scrolls the page and the list is placed again
        // (docs/plans/homebrew-gap-analysis.md, "Riscos"). The test presses keys at a person's
        // pace: once the list is placed, the page has stopped moving and an option has focus.
        // Then every key is checked once: a lost key fails
        const settle = async (expected: ReturnType<Page['getByRole']>) => {
          await expect
            .poll(() =>
              page
                .locator('[data-radix-popper-content-wrapper]')
                .evaluate((el) => (el as HTMLElement).style.transform),
            )
            .not.toContain('-200%');
          await expect(async () => {
            const before = await page.evaluate(() => window.scrollY);
            await page.waitForTimeout(150);
            expect(await page.evaluate(() => window.scrollY)).toBe(before);
          }).toPass();
          await expect(expected).toBeFocused();
        };
        await settle(options.first());
        await page.keyboard.press('End');
        await focused(options.last());
        await expectInsideViewport(page, listbox);
        await page.keyboard.press('Home');
        await focused(options.first());
        await page.keyboard.press('ArrowDown');
        await focused(options.nth(1));
        await page.keyboard.press('ArrowDown');
        await focused(options.nth(2));
        await page.keyboard.press('ArrowUp');
        await focused(options.nth(1));

        const name = (await options.nth(1).textContent())!.trim();
        await page.keyboard.press('Enter');
        await expect(listbox).toBeHidden();
        await expect(trigger).toHaveText(name);
        await expect(trigger).toBeFocused();

        // Escape closes without changing the choice
        await page.keyboard.press('Enter');
        await settle(page.getByRole('option', { name, exact: true }));
        await expect(page.getByRole('option', { name, exact: true })).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('End');
        await focused(options.last());
        await page.keyboard.press('Escape');
        await expect(listbox).toBeHidden();
        await expect(trigger).toHaveText(name);
        await expect(trigger).toBeFocused();
      });
    }

    test('perto do fim da tela, a lista continua inteira à vista', async ({ page, user: _ }) => {
      const { listbox } = await openWeaponPicker(page, 'bottom');
      await expectInsideViewport(page, listbox);
    });
  });
}
