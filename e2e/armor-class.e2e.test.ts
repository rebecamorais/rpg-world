import type { Page } from '@playwright/test';

import {
  bring,
  characterUrl,
  createCharacter,
  createParty,
  expect,
  hydrated,
  joinParty,
  openRow,
  partyUrl,
  person,
  test,
} from './support/fixtures';
import { equip, packBackpack } from './support/inventory';
import { adminClient } from './support/supabase';

/** A sheet as it was before FICHA-12: the AC is the saved number and nothing says automatic. */
async function makeOld(id: string, systemData: Record<string, unknown>) {
  const { error } = await adminClient()
    .from('characters')
    .update({ system_data: systemData })
    .eq('id', id);
  if (error) throw error;
}

const field = (page: Page) => page.getByLabel('AC', { exact: true });
const opener = (page: Page) => page.getByRole('button', { name: /where the AC comes from/ });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Armor class' });

async function save(page: Page) {
  const saved = page.waitForResponse(
    (res) => res.url().includes('/api/characters/') && res.request().method() === 'PUT',
  );
  await page.keyboard.press('ControlOrMeta+s');
  expect((await saved).ok()).toBe(true);
  // The header and the save bar may both say it
  await expect(page.getByText('Unsaved changes')).toHaveCount(0);
}

test.describe('CA automática e manual', () => {
  test('ficha de antes não muda; vai para o automático, fixa um número e volta', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Old Guard');
    await makeOld(id, { class: 'fighter', edition: '2024', race: 'human', ac: 14 });
    await packBackpack(page, id, [
      { id: 'chain-mail', quantity: 1 },
      { id: 'shield', quantity: 1 },
    ]);
    await equip(page, id, 'chain-mail');
    await equip(page, id, 'shield');

    await page.goto(characterUrl(id));
    await hydrated(field(page));
    await expect(field(page)).toHaveValue('14');
    await expect(opener(page)).toHaveText('Manual');

    // Automatic: the number and where it comes from
    await opener(page).click();
    await dialog(page).getByRole('button', { name: 'Use automatic (18)' }).click();
    await expect(dialog(page).getByRole('term')).toHaveText(['Chain Mail', 'Shield', 'Total']);
    await expect(dialog(page).getByRole('definition')).toHaveText(['16', '+2', '18']);
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    await expect(field(page)).toHaveValue('18');
    await save(page);
    await page.reload();
    await expect(field(page)).toHaveValue('18');
    await expect(opener(page)).toHaveText('Automatic');

    // By hand again: the typed number wins over what is equipped
    await (await hydrated(field(page))).fill('20');
    await expect(opener(page)).toHaveText('Manual');
    await save(page);
    await page.reload();
    await expect(field(page)).toHaveValue('20');

    await hydrated(field(page));
    await opener(page).click();
    await dialog(page).getByRole('button', { name: 'Use automatic (18)' }).click();
    await dialog(page).getByRole('button', { name: 'Done' }).click();
    await save(page);
    await page.reload();
    await expect(field(page)).toHaveValue('18');
  });

  test('bárbaro novo sem armadura: Defesa sem Armadura, pelo nome', async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Rager');
    const updated = await page.request.put(`/api/characters/${id}`, {
      data: {
        updates: { class: 'barbarian', edition: '2014', attributes: { DEX: 14, CON: 16 } },
      },
    });
    expect(updated.ok()).toBe(true);

    await page.goto(characterUrl(id));
    await hydrated(field(page));
    await expect(field(page)).toHaveValue('15');
    await opener(page).click();
    await expect(dialog(page).getByRole('term')).toHaveText([
      'Unarmored Defense (Barbarian)',
      'Dexterity',
      'Constitution',
      'Total',
    ]);
  });

  test('o combate segue o equipamento na hora, e duas armaduras mostram o motivo', async ({
    page,
    browser,
    user: _,
  }) => {
    const { id: partyId, code } = await createParty(page, 'Mesa da Armadura');
    const player = await person(browser, 'armor-player');
    const heroId = await createCharacter(player.page, 'Arani');
    await packBackpack(player.page, heroId, [
      { id: 'chain-mail', quantity: 1 },
      { id: 'leather-armor', quantity: 1 },
    ]);
    await joinParty(page, player.page, player.user.id, partyId, code);
    await bring(player.page, partyId, [heroId]);
    const encounter = `/api/parties/${partyId}/encounter`;
    expect((await page.request.post(encounter)).status()).toBe(201);
    await page.request.post(`${encounter}/participants`, { data: { characterId: heroId } });

    await page.goto(partyUrl(partyId, '/combat'));
    const row = await openRow(page, 'Arani');
    const ac = row.getByText('AC', { exact: true }).locator('..');
    await expect(ac).toContainText('10');

    // The GM's page is never reloaded: the player's equipment reaches it
    await equip(player.page, heroId, 'chain-mail');
    await expect(ac).toContainText('16');
    await equip(player.page, heroId, 'leather-armor');
    await expect(ac).toContainText('Unknown');

    await player.page.goto(characterUrl(heroId));
    await hydrated(field(player.page));
    await expect(field(player.page)).toHaveValue('');
    await opener(player.page).click();
    await expect(
      dialog(player.page).getByText(
        /More than one armor is equipped: (Chain Mail, Leather Armor|Leather Armor, Chain Mail)\./,
      ),
    ).toBeVisible();
    await player.context.close();
  });
});

test('o número que chega enquanto se digita a CA não emenda no que foi digitado', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Quick Typist');
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/api/characters/${id}/inventory*`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(characterUrl(id));
  const ac = await hydrated(page.getByLabel('AC', { exact: true }));
  await ac.focus();
  await expect(ac).toHaveValue('');

  // The equipped items arrive with the cursor already in the field
  release();
  await expect(ac).toHaveValue('10');
  await page.keyboard.type('15');

  await expect(ac).toHaveValue('15');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
});
