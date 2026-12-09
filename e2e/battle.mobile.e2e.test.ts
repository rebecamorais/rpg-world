import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// The Battle tab on a phone (#366): five tabs in the bar, the result from the bottom, big targets.
test.describe('aba Batalha no celular', () => {
  test('cinco abas cabem a 320 px, o resultado abre de baixo e os botões têm 44 px', async ({
    page,
    user: _,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const id = await createCharacter(page, 'Pocket');
    await page.goto(characterUrl(id, '/battle'));
    const stealth = await hydrated(page.getByRole('button', { name: 'Roll Stealth' }));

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

    for (const button of [stealth, page.getByRole('button', { name: 'Roll Initiative' })]) {
      const box = (await button.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await stealth.click();
    const sheet = page.getByRole('dialog', { name: 'Stealth' });
    await expect(sheet.getByTestId('roll-total')).toBeVisible();
    const box = (await sheet.boundingBox())!;
    const viewport = page.viewportSize()!;
    // From the bottom: its lower edge is the screen's
    expect(Math.round(box.y + box.height)).toBe(viewport.height);
  });
});
