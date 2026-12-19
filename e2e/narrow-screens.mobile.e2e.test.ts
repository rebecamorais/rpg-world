import { BASE_URL } from './support/env';
import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// Narrow phones (320 and 360 px): nothing is cut and nothing makes iOS zoom in
for (const locale of ['en', 'pt']) {
  for (const width of [320, 360]) {
    test(`${locale} a ${width} px: abas da Batalha inteiras e campos de 16 px`, async ({
      page,
      context,
      user: _,
    }) => {
      await context.addCookies([{ name: 'NEXT_LOCALE', value: locale, url: BASE_URL }]);
      await page.setViewportSize({ width, height: 700 });
      const id = await createCharacter(page, 'Narrow');

      await page.goto(characterUrl(id, '/battle'));
      await hydrated(page.getByTestId('battle').locator('button').first());
      const cut = await page
        .getByRole('tablist')
        .first()
        .evaluate((list) =>
          [...list.querySelectorAll('[role=tab] > span')]
            .filter((label) => label.scrollWidth > label.clientWidth)
            .map((label) => label.textContent),
        );
      expect(cut, 'tab labels that are cut').toEqual([]);

      // Level and XP sit in the sheet header: under 16px, focusing them zooms the page
      await page.goto(characterUrl(id));
      await hydrated(page.locator('#char-xp'));
      for (const field of ['#char-level', '#char-xp']) {
        const size = await page.locator(field).evaluate((el) => getComputedStyle(el).fontSize);
        expect(parseFloat(size), field).toBeGreaterThanOrEqual(16);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  }
}
