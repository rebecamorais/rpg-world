import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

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
