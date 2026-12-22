import type { Locator, Page } from '@playwright/test';

import {
  bring,
  characterUrl,
  createCharacter,
  createEnemySheet,
  createParty,
  editProficiencies,
  expect,
  hydrated,
  joinParty,
  partyUrl,
  person,
  test,
} from './support/fixtures';

/*
 * Every list of choices on a phone (docs/plans/2026-12-22-proficiencias-e-seletores.md, V1): they
 * share `ui/select`, seen here where each fault showed.
 */

test.use({ viewport: { width: 360, height: 640 } });

const LONG_PARTY = 'A Party With a Very Long Name to Read on Phones';

/** The middle of a control, to touch the screen there whatever is on top. */
async function middle(control: Locator) {
  const box = (await control.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** The open list, once its opening animation has settled, whole on the screen. */
async function expectListOnScreen(page: Page) {
  await expect(async () => {
    const box = (await page.getByRole('listbox').boundingBox())!;
    const { width, height } = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }).toPass();
}

test('fechar a lista tocando fora não rola o dado que está embaixo, e nomes longos cabem na tela', async ({
  page,
  browser,
  user,
}) => {
  const id = await createCharacter(page, 'Steady Hand');
  const gm = await person(browser, 'select-gm');
  const party = await createParty(gm.page, LONG_PARTY);
  await joinParty(gm.page, page, user.id, party.id, party.code);
  await bring(page, party.id, [id]);
  let rolls = 0;
  page.on('request', (request) => {
    if (request.url().endsWith('/api/rolls') && request.method() === 'POST') rolls += 1;
  });

  await page.goto(characterUrl(id, '/battle'));
  const initiative = await hydrated(page.getByRole('button', { name: /^Initiative / }));
  const target = page.getByRole('combobox', { name: 'Rolls go to' });
  const roll = (await initiative.boundingBox())!;
  const list = page.getByRole('listbox');

  await target.tap();
  await expect(page.getByRole('option', { name: 'Only me' })).toBeFocused();
  await expect(page.getByRole('option', { name: LONG_PARTY })).toBeVisible();
  await expectListOnScreen(page);

  // Near the top of the button: clear of the list, which opens right under it
  await page.touchscreen.tap(roll.x + roll.width / 2, roll.y + 8);
  await expect(list).toBeHidden();
  await expect(target).toBeFocused();

  // The press that closed the list is spent: the next one rolls, once
  await initiative.tap();
  await expect.poll(() => rolls).toBe(1);
  await gm.context.close();
});

test('tocar de novo no campo fecha a lista', async ({ page, user: _ }) => {
  const id = await createCharacter(page, 'Toggle');
  await page.goto(characterUrl(id, '/lore'));
  const dialog = await editProficiencies(page);
  await dialog.getByRole('button', { name: 'Add to Weapons' }).tap();
  const field = page.locator('#proficiency-add-weapons');
  await field.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const { x, y } = await middle(field);
  await page.touchscreen.tap(x, y);
  await expect(page.getByRole('option').first()).toBeFocused();
  await page.touchscreen.tap(x, y);
  await expect(field).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('listbox')).toBeHidden();
  // And opens again on the next touch
  await page.touchscreen.tap(x, y);
  await expect(page.getByRole('listbox')).toBeVisible();
});

test('no combate, a lista de NPCs de nome longo cabe na tela', async ({ page, user: _ }) => {
  const party = await createParty(page, 'Ambush');
  await createEnemySheet(page, 'Goblin scout of the Broken Tooth clan', 7);
  await createEnemySheet(page, `Unbroken${'name'.repeat(15)}`, 7);
  await page.goto(partyUrl(party.id, '/combat'));
  await (await hydrated(page.getByRole('button', { name: 'Prepare combat' }))).tap();
  await page.getByRole('button', { name: 'Add NPC' }).tap();
  await page.getByRole('combobox', { name: 'NPC' }).tap();
  await expect(page.getByRole('option')).toHaveCount(2);
  await expectListOnScreen(page);
  await page.getByRole('option', { name: /Broken Tooth/ }).tap();
  await expect(page.getByRole('combobox', { name: 'NPC' })).toContainText('Goblin scout');
});

test('três filtros de magia combinados: cada campo guarda a sua escolha', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Filters');
  await page.goto(characterUrl(id, '/spells'));
  await (await hydrated(page.getByRole('button', { name: 'Add Spell' }).first())).tap();
  const catalog = page.getByRole('dialog', { name: 'Add Spell' });
  await catalog.getByRole('button', { name: 'Filters', exact: true }).tap();
  const picks = [
    ['Edition', '2014'],
    ['School', 'Evocation'],
    ['Damage type', 'Fire'],
  ] as const;
  for (const [field, option] of picks) {
    await catalog.getByRole('combobox', { name: field }).tap();
    await page.getByRole('option', { name: option, exact: true }).tap();
    await expect(page.getByRole('listbox')).toBeHidden();
  }
  for (const [field, option] of picks) {
    await expect(catalog.getByRole('combobox', { name: field })).toHaveText(option);
  }
  await expect(catalog.getByRole('button', { name: /^Expand Fireball/ })).toHaveCount(1);
  await expect(catalog.getByRole('button', { name: /^Expand Lightning Bolt/ })).toHaveCount(0);
});
