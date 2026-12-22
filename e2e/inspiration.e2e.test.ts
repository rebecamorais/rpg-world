import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// Heroic Inspiration on a 2024 Human's sheet (#283): play, saved at once, that must not get in the
// way of the sheet's own Save

/** What the sheet's next save (a tap or the Save button) answers. */
async function put(page: Page, id: string, action: () => Promise<void>) {
  const response = page.waitForResponse(
    (r) => r.url().endsWith(`/api/characters/${id}`) && r.request().method() === 'PUT',
  );
  await action();
  return (await response).status();
}

test('Inspiração Heroica: marca, não atrapalha o Salvar, gasta, e o descanso longo lembra', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Inspired Human');
  const url = `/api/characters/${id}`;
  const stored = async () => (await page.request.get(url)).json();
  const updates = { race: 'human', edition: '2024', class: 'fighter', hpMax: 12, hpCurrent: 12 };
  expect((await page.request.put(url, { data: { updates } })).ok()).toBe(true);
  await page.goto(characterUrl(id));
  const box = page.getByRole('checkbox', { name: 'I have it: Heroic Inspiration' });
  const initiative = page.getByRole('main').first().getByLabel('Initiative', { exact: true });
  const reload = async () => {
    await page.reload();
    await hydrated(box);
  };
  await hydrated(box);
  await expect(box).not.toBeChecked();

  // The mark saves at once, and the Save that follows on the same page is not a conflict
  expect(await put(page, id, () => box.click())).toBe(200);
  await expect(box).toBeChecked();
  await initiative.fill('7');
  const save = page.getByRole('button', { name: 'Save changes' });
  expect(await put(page, id, () => save.click())).toBe(200);
  await expect(page.getByText('Character saved successfully!')).toBeVisible();
  await expect(page.getByText(/^Changed somewhere else/)).toBeHidden();

  await reload();
  await expect(box).toBeChecked();
  await expect(initiative).toHaveValue('+7');

  // Spent
  expect(await put(page, id, () => box.click())).toBe(200);
  await reload();
  await expect(box).not.toBeChecked();
  expect(await stored()).not.toHaveProperty('inspiration');

  // The long rest reminds the Human, and its "go" leaves the keyboard on the box
  await page.getByRole('button', { name: 'Long rest' }).click();
  const reminder = 'Human: mark the Heroic Inspiration you gained';
  await expect(page.getByRole('checkbox', { name: reminder })).toBeVisible();
  await page.getByRole('button', { name: `go: ${reminder}` }).click();
  await expect(box).toBeFocused();
  expect(await put(page, id, () => page.keyboard.press('Space'))).toBe(200);
  await expect(box).toBeChecked();
  expect(await stored()).toMatchObject({ inspiration: true, initiative: 7 });

  // With the list still open, the reminder keeps its words
  await expect(page.getByRole('checkbox', { name: reminder })).toBeVisible();
  await expect(page.getByText(/^Human: you already have Heroic Inspiration/)).toHaveCount(0);
});
