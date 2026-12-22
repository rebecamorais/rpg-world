import { createParty, expect, hydrated, partyUrl, test } from './support/fixtures';

// The GM's rolls on a phone: five tabs in the bar, the panel above them, nothing cut.
test('aba Rolagens a 320 px: cabe, e a escondida se revela com o polegar', async ({
  page,
  user: _,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { id } = await createParty(page, 'Mesa de bolso com um nome comprido');
  await page.goto(partyUrl(id, '/rolls'));
  const toggle = page.getByRole('checkbox', { name: /^Hidden/ });
  await hydrated(toggle);

  const bar = page.getByRole('navigation', { name: 'Party tabs' }).last();
  await expect(bar.getByRole('link')).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await toggle.check();
  await page.getByRole('button', { name: /^d20, roll/ }).click();
  const reveal = page.getByRole('button', { name: /^Reveal the total/ });
  await expect(reveal).toBeVisible();
  expect((await reveal.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const panel = (await page.getByTestId('roll-panel').boundingBox())!;
  const tabs = (await bar.boundingBox())!;
  expect(Math.round(panel.y + panel.height)).toBeLessThanOrEqual(Math.round(tabs.y) + 1);
  await reveal.click();
  await expect(page.getByText('Total revealed to the table')).toBeVisible();

  // The next one, from the history's sheet
  await page.getByRole('button', { name: /^d20, roll/ }).click();
  await expect(reveal).toBeVisible();
  await page.getByTestId('roll-panel').getByRole('button', { name: 'History' }).click();
  const sheet = page.getByRole('dialog', { name: 'Roll history' });
  await expect(sheet.getByRole('listitem')).toHaveCount(2);
  const inList = sheet.getByRole('button', { name: /^Reveal the total/ });
  expect((await inList.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await inList.click();
  await expect(sheet.getByText('Revealed', { exact: true })).toHaveCount(2);
  // What it did takes the button's place, and the focus
  await expect(sheet.getByRole('status')).toBeFocused();
});
