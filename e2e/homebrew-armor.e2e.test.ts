import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { equip } from './support/inventory';

/*
 * Homebrew armor and shields (A5, docs/plans/2026-12-14-armadura-homebrew-preparo.md): made on the
 * Homebrew page, carried and equipped, and added up by the sheet's own AC, part by part.
 */

const field = (page: Page) => page.getByLabel('AC', { exact: true });
const acDialog = (page: Page) => page.getByRole('dialog', { name: 'Armor class' });

async function newItem(
  page: Page,
  name: string,
  fill: (dialog: ReturnType<Page['getByRole']>) => Promise<void>,
) {
  await (await hydrated(page.getByRole('button', { name: 'New item' }).first())).click();
  const dialog = page.getByRole('dialog', { name: 'New homebrew item' });
  await dialog.getByLabel('Name').fill(name);
  await fill(dialog);
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/homebrew/items') && r.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Create item' }).click();
  expect((await created).status()).toBe(201);
  await expect(dialog).toBeHidden();
}

async function choose(
  page: Page,
  dialog: ReturnType<Page['getByRole']>,
  label: string,
  option: string,
) {
  await dialog.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** A new sheet (automatic AC) with DEX 16, carrying these homebrew entries, equipped. */
async function wearing(page: Page, keys: string[]) {
  const id = await createCharacter(page, 'Brewer');
  const updated = await page.request.put(`/api/characters/${id}`, {
    data: { updates: { class: 'fighter', edition: '2024', attributes: { DEX: 16 } } },
  });
  expect(updated.ok()).toBe(true);
  const inventory = await (await page.request.get(`/api/characters/${id}/inventory`)).json();
  const backpack = inventory.containers.find((c: { kind: string }) => c.kind === 'backpack');
  for (const ref of keys) {
    const added = await page.request.post(`/api/characters/${id}/inventory/items`, {
      data: { ref, containerId: backpack.id, quantity: 1 },
    });
    expect(added.ok()).toBe(true);
    await equip(page, id, ref.slice(ref.lastIndexOf(':') + 1));
  }
  return id;
}

test.describe('armadura e escudo homebrew (#91)', () => {
  test('cria armadura e escudo, equipa, e a CA soma cada parte', async ({ page, user: _ }) => {
    await page.goto('/homebrew');
    await newItem(page, 'Star mail', async (dialog) => {
      await choose(page, dialog, 'Type', 'Armor');
      await choose(page, dialog, 'Armor category', 'Medium');
      await dialog.getByLabel('Base AC').fill('14');
      await dialog.getByLabel('Magic bonus').fill('1');
      await dialog.getByLabel('Disadvantage on Stealth').check();
    });
    await newItem(page, 'Buckler', async (dialog) => {
      await choose(page, dialog, 'Type', 'Shield');
      await dialog.getByLabel('AC bonus').fill('1');
      await dialog.getByLabel('Magic bonus').fill('1');
    });
    const list = page.getByRole('list', { name: 'Weapons and items' });
    await expect(list).toContainText('Medium armor');
    await expect(list).toContainText('AC +1');

    const own = await (await page.request.get('/api/homebrew/items')).json();
    const keyOf = (name: string) => own.find((item: { name: string }) => item.name === name).key;
    const id = await wearing(page, [keyOf('Star mail'), keyOf('Buckler')]);

    await page.goto(characterUrl(id));
    await hydrated(field(page));
    // 14 + DEX (+3, at most +2 in medium armor) + 1, and the shield's 1 + 1
    await expect(field(page)).toHaveValue('19');
    await page.getByRole('button', { name: /where the AC comes from/ }).click();
    await expect(acDialog(page).getByRole('term')).toHaveText([
      'Star mail',
      'Dexterity (at most +2)',
      'Magic bonus of Star mail',
      'Buckler',
      'Magic bonus of Buckler',
      'Total',
    ]);
    await expect(acDialog(page).getByRole('definition')).toHaveText([
      '14',
      '+2',
      '+1',
      '+1',
      '+1',
      '19',
    ]);
    await acDialog(page).getByRole('button', { name: 'Done' }).click();

    // The armor's reminders are in its details
    await page.goto(characterUrl(id, '/inventory'));
    await (await hydrated(page.getByRole('button', { name: 'Details for Star mail' }))).click();
    await expect(page.getByText('Disadvantage', { exact: true })).toBeVisible();
  });

  test('armadura +1: a CA pede a armadura, e feita de cota de malha dá 17 (AC-M)', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Knight');
    const updated = await page.request.put(`/api/characters/${id}`, {
      data: { updates: { class: 'fighter', edition: '2014', attributes: { DEX: 10 } } },
    });
    expect(updated.ok()).toBe(true);
    const inventory = await (await page.request.get(`/api/characters/${id}/inventory`)).json();
    const backpack = inventory.containers.find((c: { kind: string }) => c.kind === 'backpack');
    const added = await page.request.post(`/api/characters/${id}/inventory/items`, {
      data: { ref: 'dnd5e:srd-5.1:item:1-armor', containerId: backpack.id, quantity: 1 },
    });
    expect(added.ok()).toBe(true);
    await equip(page, id, '1-armor');

    await page.goto(characterUrl(id));
    await hydrated(field(page));
    await expect(field(page)).toHaveValue('');
    await page.getByRole('button', { name: /where the AC comes from/ }).click();
    await expect(acDialog(page)).toContainText("doesn't say which yet");

    const saved = page.waitForResponse(
      (r) => r.url().includes('/inventory/items/') && r.request().method() === 'PATCH',
    );
    await choose(page, acDialog(page), 'Made from', 'Chain Mail (AC 16)');
    expect((await saved).status()).toBe(200);
    // Chain Mail 16 and the armor's +1 (SRD 5.1 pp. 63 and 208)
    await expect(acDialog(page).getByRole('definition')).toHaveText(['16', '+1', '17']);
    await expect(acDialog(page).getByRole('term')).toHaveText([
      '+1 Armor (Chain Mail)',
      'Magic bonus of +1 Armor (Chain Mail)',
      'Total',
    ]);
    await acDialog(page).getByRole('button', { name: 'Done' }).click();
    await expect(field(page)).toHaveValue('17');
  });
});
