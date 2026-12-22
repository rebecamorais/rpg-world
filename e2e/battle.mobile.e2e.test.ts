import { violations } from './support/axe';
import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { fillRollHistory } from './support/roll-history';

// The Battle tab on a phone: five tabs in the bar, the panel above them, big targets.
test.describe('aba Batalha no celular', () => {
  test('cinco abas cabem a 320 px, o painel fica acima delas sem cobrir o botão, e os botões têm 44 px', async ({
    page,
    user: _,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const id = await createCharacter(page, 'Pocket');
    await page.goto(characterUrl(id, '/battle'));
    const initiative = await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await page.getByRole('tab', { name: 'Checks' }).click();
    const stealth = page.getByRole('button', { name: /^Stealth / });

    const bar = page.getByRole('navigation', { name: 'Sheet tabs' });
    await expect(bar.getByRole('link')).toHaveCount(5);
    for (const link of await bar.getByRole('link').all()) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);

    for (const button of [stealth, initiative]) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await stealth.click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    const panel = (await page.getByTestId('roll-panel').boundingBox())!;
    const tabs = (await bar.boundingBox())!;
    expect(Math.round(panel.y + panel.height)).toBeLessThanOrEqual(Math.round(tabs.y) + 1);
    expect(panel.height).toBeLessThanOrEqual(640 * 0.55 + 1);

    // The last button of the list can still be brought out from under the panel
    const last = page.getByRole('button', { name: /Roll Charisma check/ });
    await last.focus();
    const box = (await last.boundingBox())!;
    const now = (await page.getByTestId('roll-panel').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(now.y + 1);
  });

  // The bars are fixed inside the sheet's own stacking context: "Copy Pix key" was painted over the
  // roll's result, and a tap on the result copied the key
  test('o rodapé passa por baixo do painel e das abas, e continua clicável', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Footer');
    await page.goto(characterUrl(id, '/battle'));
    const initiative = await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await initiative.click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    const pix = page.getByRole('button', { name: 'Copy Pix key' });

    for (const bar of [
      page.getByTestId('roll-panel'),
      page.getByRole('navigation', { name: 'Sheet tabs' }),
    ]) {
      const { y, height } = (await bar.boundingBox())!;
      // Brings the button to the same place as the middle of the bar
      const top = await pix.evaluate(
        (button, middle) => {
          const box = button.getBoundingClientRect();
          window.scrollBy({ top: box.y + box.height / 2 - middle, behavior: 'instant' });
          const now = button.getBoundingClientRect();
          const there = document.elementFromPoint(now.x + now.width / 2, now.y + now.height / 2);
          return {
            offBy: Math.abs(now.y + now.height / 2 - middle),
            overBar: button.contains(there),
          };
        },
        y + height / 2,
      );
      expect(top.offBy).toBeLessThan(2);
      expect(top.overBar).toBe(false);
    }

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await pix.click({ trial: true });
  });

  // Two scrolls at once, the history's and the page's behind it, confused who used it (22 Dec)
  test('o histórico abre numa folha: só a lista rola, a página fica parada, e fechar devolve o foco', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/demo/characters/mirela/battle');
    await (await hydrated(page.getByRole('button', { name: /^Initiative / }))).click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    // The result is behind the sheet, so the list has it too
    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await fillRollHistory(page, 25);
    await page.evaluate(() => window.scrollTo(0, 60));
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(0);

    const open = page.getByRole('button', { name: 'History' });
    await open.click();
    const sheet = page.getByRole('dialog', { name: 'Roll history' });
    const rows = sheet.getByRole('listitem');
    await expect(rows).toHaveCount(33);
    await expect(page.getByTestId('roll-history')).toHaveCount(1);
    // Each kind in words, not by color alone
    for (const [i, kind] of [
      'Dice',
      'Attack · Critical hit',
      'Damage',
      'Healing',
      'Save',
      'Check',
    ].entries()) {
      await expect(rows.nth(i)).toContainText(kind);
    }
    await expect.poll(() => violations(page, { include: '[role="dialog"]' })).toEqual([]);

    // Saves keep their own violet, whatever the character's color
    const color = (row: number) =>
      rows.nth(row).evaluate((el) => getComputedStyle(el.lastElementChild!).color);
    const violet = await color(4);
    await sheet.evaluate((el) =>
      (el as HTMLElement).style.setProperty('--character-color', '#ff0000'),
    );
    expect(await color(4)).toBe(violet);

    // Over the list, past its end, and over the dimmed page
    const box = (await sheet.boundingBox())!;
    expect(box.y).toBeGreaterThan(0);
    for (const y of [box.y + box.height / 2, box.y / 2]) {
      await page.mouse.move(160, y);
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 1500);
    }
    await expect(rows.last()).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // The way out stays in sight at the end of the list
    const close = sheet.getByRole('button', { name: 'Close' });
    await expect(close).toBeInViewport({ ratio: 1 });
    expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await close.click();
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });

  test('com espaço ao lado (tablet virado), a folha dá lugar à lista no painel', async ({
    page,
  }) => {
    await page.goto('/demo/characters/mirela/battle');
    await (await hydrated(page.getByRole('button', { name: /^Initiative / }))).click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    await fillRollHistory(page);
    await page.getByRole('button', { name: 'History' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByTestId('roll-panel').getByRole('listitem')).toHaveCount(8);
    await expect(page.getByTestId('roll-panel')).toBeFocused();
    // Turned back, it doesn't open by itself
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(page.getByRole('button', { name: 'History' })).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  for (const [name, size] of [
    ['deitado', { width: 740, height: 360 }],
    ['com zoom de 400%', { width: 320, height: 256 }],
  ] as const) {
    test(`${name}: o resultado aparece sem a pessoa rolar a página`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto('/demo/characters/mirela/battle');
      const hit = await hydrated(page.getByRole('button', { name: /^To hit/ }));
      await hit.click();
      await expect(page.getByTestId('roll-total')).toBeInViewport();
      // Whole, not behind the tab bar
      const bar = (await page.getByRole('navigation', { name: 'Sheet tabs' }).boundingBox())!;
      const total = (await page.getByTestId('roll-total').boundingBox())!;
      expect(total.y).toBeGreaterThanOrEqual(0);
      expect(total.y + total.height).toBeLessThanOrEqual(bar.y);
    });
  }
});
