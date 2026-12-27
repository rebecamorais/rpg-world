import type { Page } from '@playwright/test';

import {
  bring,
  characterUrl,
  createCharacter,
  createEnemySheet,
  createParty,
  expect,
  hydrated,
  joinParty,
  openRow,
  partyUrl,
  person,
  test,
} from './support/fixtures';
import { adminClient } from './support/supabase';

// Causa 2 da fase 1 (ultima-escrita-vence): two tabs, or the GM and a player, writing the same
// thing at once. Each blocker of docs/revisao-telas/fase-1-resultados.md has its test here.

/** Waits for the write `action` triggers to succeed (the screen changes before the server does). */
async function written(page: Page, path: string, method: string, action: () => Promise<void>) {
  const response = page.waitForResponse(
    (r) => r.url().includes(path) && r.request().method() === method && r.ok(),
  );
  await action();
  await response;
}

async function receiveOneGold(page: Page) {
  await (await hydrated(page.getByRole('button', { name: 'Receive' }))).click();
  const dialog = page.getByRole('dialog', { name: 'Receive' });
  await dialog.getByLabel('Amount').fill('1');
  await written(page, '/chest/coins', 'PATCH', () =>
    dialog.getByRole('button', { name: 'Confirm' }).click(),
  );
  await expect(dialog).toBeHidden();
}

const armorClass = (tab: Page) => tab.getByLabel('AC', { exact: true });

const inspiration = (tab: Page) =>
  tab.getByRole('checkbox', { name: 'I have it: Inspiration', exact: true });

/** The sheet open in `page` and in the second tab this returns, both ready before either writes. */
async function twinTab(page: Page, id: string) {
  const other = await page.context().newPage();
  for (const tab of [page, other]) {
    await tab.goto(characterUrl(id));
    await hydrated(armorClass(tab));
    // A new sheet calculates its AC, which waits for the equipped items
    await expect(armorClass(tab)).toHaveValue('10');
  }
  return other;
}

/** The GM's party with a player who brought Arani, at 20 / 20 HP. */
async function playerWithArani(page: Page, browser: Parameters<typeof person>[0], label: string) {
  const { id: partyId, code } = await createParty(page, 'Mesa Disputada');
  const player = await person(browser, label);
  const heroId = await createCharacter(player.page, 'Arani');
  const full = { data: { updates: { hpMax: 20, hpCurrent: 20 } } };
  expect((await player.page.request.put(`/api/characters/${heroId}`, full)).ok()).toBe(true);
  await joinParty(page, player.page, player.user.id, partyId, code);
  await bring(player.page, partyId, [heroId]);
  return { partyId, heroId, player };
}

test.describe('escritas concorrentes', () => {
  test('baú em duas abas: +1 PO em cada uma, partindo de 250, dá 252', async ({
    page,
    user: _,
  }) => {
    const { id: partyId } = await createParty(page, 'Mesa do Baú Disputado');
    const { error } = await adminClient()
      .from('containers')
      .update({ coins: { cp: 0, sp: 0, ep: 0, gp: 250, pp: 0 } })
      .eq('party_id', partyId)
      .eq('kind', 'party_chest');
    expect(error).toBeNull();

    // Both tabs open (and showing 250) before either one writes
    const other = await page.context().newPage();
    for (const tab of [page, other]) {
      await tab.goto(partyUrl(partyId, '/inventory'));
      await expect(tab.getByRole('textbox', { name: 'Gold pieces' })).toHaveValue('250');
    }

    await receiveOneGold(page);
    await receiveOneGold(other);

    const { data } = await adminClient()
      .from('containers')
      .select('coins')
      .eq('party_id', partyId)
      .eq('kind', 'party_chest')
      .single();
    expect((data?.coins as { gp: number }).gp).toBe(252);
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Gold pieces' })).toHaveValue('252');
  });

  test('a mesma ficha em duas abas: A salva CA 20, B (ainda com 12) salva 18 e é avisada', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Twin Tabs');
    const ac = (tab: Page) => tab.getByLabel('AC', { exact: true });
    const other = await page.context().newPage();
    for (const tab of [page, other]) await tab.goto(characterUrl(id));
    // A new sheet calculates its AC, which waits for the equipped items: B is ready when it shows it
    await hydrated(ac(other));
    await expect(ac(other)).toHaveValue('10');

    await (await hydrated(ac(page))).fill('20');
    await page.keyboard.press('ControlOrMeta+s');
    await expect(page.getByText('Character saved successfully!')).toBeVisible();

    // B still shows the old value and saves on top of it
    await expect(ac(other)).toHaveValue('10');
    await (await hydrated(ac(other))).fill('18');
    const conflict = other.waitForResponse(
      (r) => r.url().endsWith(`/api/characters/${id}`) && r.request().method() === 'PUT',
    );
    await other.keyboard.press('ControlOrMeta+s');
    expect((await conflict).status()).toBe(409);
    await expect(other.getByText(/^Changed somewhere else/)).toBeVisible();

    // The server kept A's save
    const { data } = await adminClient()
      .from('characters')
      .select('system_data')
      .eq('id', id)
      .single();
    expect((data?.system_data as { ac: number }).ac).toBe(20);
  });

  test('um espaço gasto numa página antiga não desfaz o máximo mudado no outro aparelho, e Recarregar junta os dois (CONC-D1)', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Two Screens');
    const url = `/api/characters/${id}`;
    const stored = async () => (await page.request.get(url)).json();
    const spellSlots = { '1': { max: 4, used: 0 }, '2': { max: 2, used: 0 } };
    expect((await page.request.put(url, { data: { updates: { spellSlots } } })).ok()).toBe(true);
    await page.goto(characterUrl(id));
    const slot = await hydrated(page.getByRole('button', { name: 'Level 1 slot 1, available' }));

    // The other device: one slot fewer, while this page still shows four
    const { revision } = await stored();
    const fewer = { ...spellSlots, '1': { max: 3, used: 0 } };
    const other = await page.request.put(url, {
      data: { updates: { spellSlots: fewer }, revision },
    });
    expect(other.ok()).toBe(true);

    await written(page, url, 'PUT', () => slot.click());
    expect((await stored()).spellSlots).toEqual({ ...fewer, '1': { max: 3, used: 1 } });

    // Save says the sheet changed; after Reload it keeps what both devices did
    await page.getByLabel('AC', { exact: true }).fill('18');
    await page.keyboard.press('ControlOrMeta+s');
    await page.getByRole('button', { name: 'Reload' }).click();
    await expect(page.getByText(/^Changed somewhere else/)).toBeHidden();
    await written(page, url, 'PUT', () => page.keyboard.press('ControlOrMeta+s'));
    expect(await stored()).toMatchObject({
      ac: 18,
      spellSlots: { ...fewer, '1': { max: 3, used: 1 } },
    });
  });

  test('Inspiração marcada em A não vira conflito em B: B salva a CA e ficam as duas (#283)', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Inspired Twin');
    const other = await twinTab(page, id);
    const url = `/api/characters/${id}`;

    await written(page, url, 'PUT', () => inspiration(page).click());
    // B's page is from before the mark
    await expect(inspiration(other)).not.toBeChecked();
    await armorClass(other).fill('18');
    const saved = other.waitForResponse(
      (r) => r.url().endsWith(url) && r.request().method() === 'PUT',
    );
    await other.keyboard.press('ControlOrMeta+s');
    expect((await saved).status()).toBe(200);
    await expect(other.getByText('Character saved successfully!')).toBeVisible();
    await expect(other.getByText(/^Changed somewhere else/)).toBeHidden();

    expect(await (await page.request.get(url)).json()).toMatchObject({ ac: 18, inspiration: true });
    // The save reads the sheet again: B now shows A's mark too
    await expect(inspiration(other)).toBeChecked();
  });

  test('Inspiração marcada numa página antiga com rascunho: salva só ela, e o Salvar ouve o conflito de verdade (#283)', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Stale Twin');
    const other = await twinTab(page, id);
    const url = `/api/characters/${id}`;
    const stored = async () => (await page.request.get(url)).json();
    const initiative = other.getByRole('main').first().getByLabel('Initiative', { exact: true });

    await armorClass(page).fill('20');
    await written(page, url, 'PUT', () => page.keyboard.press('ControlOrMeta+s'));

    // B still has the old AC on screen, and another field in its draft
    await expect(armorClass(other)).toHaveValue('10');
    await initiative.fill('7');
    await written(other, url, 'PUT', () => inspiration(other).click());

    const afterTap = await stored();
    expect(afterTap).toMatchObject({ ac: 20, inspiration: true });
    expect(afterTap.initiative).not.toBe(7);
    await expect(inspiration(other)).toBeChecked();
    await expect(initiative).toHaveValue('+7');
    await expect(other.getByRole('button', { name: 'Save changes' })).toBeEnabled();
    // The tap alone says nothing of a conflict
    await expect(other.getByText(/^Changed somewhere else/)).toBeHidden();

    const conflict = other.waitForResponse(
      (r) => r.url().endsWith(url) && r.request().method() === 'PUT',
    );
    await other.keyboard.press('ControlOrMeta+s');
    expect((await conflict).status()).toBe(409);
    await expect(other.getByText(/^Changed somewhere else/)).toBeVisible();
    await expect(inspiration(other)).toBeChecked();
    await expect(initiative).toHaveValue('+7');
    expect(await stored()).toEqual(afterTap);
  });

  test('mestre e jogadora com Condições do mesmo participante abertas: cada um liga uma, ficam as duas', async ({
    page,
    browser,
    user: _,
  }) => {
    const { id: partyId, code } = await createParty(page, 'Mesa das Condições');
    const player = await person(browser, 'cond-race-player');
    const heroId = await createCharacter(player.page, 'Arani');
    await joinParty(page, player.page, player.user.id, partyId, code);
    await bring(player.page, partyId, [heroId]);
    const base = `/api/parties/${partyId}/encounter`;
    expect((await page.request.post(base)).status()).toBe(201);
    await page.request.post(`${base}/participants`, { data: { characterId: heroId } });
    expect((await page.request.post(`${base}/start`)).status()).toBe(204);

    // Both pickers open before either switch is touched
    await page.goto(partyUrl(partyId, '/combat'));
    const edits = await openRow(page, 'Arani');
    await (await hydrated(edits.getByRole('button', { name: 'Conditions of Arani' }))).click();
    const gmPicker = page.getByRole('dialog', { name: 'Conditions' });

    await player.page.goto(partyUrl(partyId, '/combat'));
    const mine = player.page
      .getByRole('list', { name: 'Combat order' })
      .getByRole('listitem')
      .filter({ hasText: 'Arani' });
    await (await hydrated(mine.getByRole('button', { name: 'Conditions of Arani' }))).click();
    const playerPicker = player.page.getByRole('dialog', { name: 'Conditions' });

    await written(page, '/conditions', 'PATCH', () =>
      gmPicker.getByRole('switch', { name: 'Prone' }).click(),
    );
    await written(player.page, '/conditions', 'PATCH', () =>
      playerPicker.getByRole('switch', { name: 'Poisoned' }).click(),
    );

    const { data } = await adminClient()
      .from('encounter_participants')
      .select('conditions')
      .eq('party_id', partyId)
      .single();
    const keys = (data?.conditions as { key: string }[]).map((c) => c.key.split(':').pop()).sort();
    expect(keys).toEqual(['poisoned', 'prone']);

    // Both screens end up with both, without reloading
    await page.keyboard.press('Escape');
    await player.page.keyboard.press('Escape');
    for (const tab of [page, player.page]) {
      const row = tab
        .getByRole('list', { name: 'Combat order' })
        .getByRole('listitem')
        .filter({ hasText: 'Arani' });
      await expect(row.getByRole('button', { name: 'Prone, condition' })).toBeVisible();
      await expect(row.getByRole('button', { name: 'Poisoned, condition' })).toBeVisible();
    }

    await player.context.close();
  });

  test('o mestre digita os PV de um inimigo e a vez passa: o número é salvo nele', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, heroId, player } = await playerWithArani(page, browser, 'gm-typing');
    const goblinId = await createEnemySheet(page, 'Goblin', 30);
    const base = `/api/parties/${partyId}/encounter`;
    expect((await page.request.post(base)).status()).toBe(201);
    await page.request.post(`${base}/participants`, { data: { characterId: heroId } });
    await page.request.post(`${base}/participants`, { data: { characterId: goblinId, count: 2 } });
    expect((await page.request.post(`${base}/start`)).status()).toBe(204);

    await page.goto(partyUrl(partyId, '/combat'));
    await player.page.goto(partyUrl(partyId, '/combat'));
    const hp = (await openRow(page, 'Goblin 2')).getByLabel("Goblin 2's HP");
    await hp.fill('1');

    await (await hydrated(player.page.getByRole('button', { name: "End Arani's turn" }))).click();
    const order = page.getByRole('list', { name: 'Combat order' });
    await expect(order.locator('[aria-current="true"]')).toContainText('Goblin 1');

    // The panel stayed, with the focus and what was typed: the rest of the number goes in it
    await expect(hp).toBeFocused();
    await page.keyboard.type('2');
    await written(page, '/participants/', 'PATCH', () => hp.blur());
    await page.reload();
    await expect(order.getByRole('listitem').filter({ hasText: 'Goblin 2' })).toContainText(
      '12 / 30',
    );
    await expect(order.getByRole('listitem').filter({ hasText: 'Goblin 1' })).toContainText(
      '30 / 30',
    );
    await player.context.close();
  });

  test.describe('no celular, a linha aberta', () => {
    test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('perde a vez enquanto o mestre digita nela: fica aberta, salva o número inteiro e fecha no turno seguinte', async ({
      page,
      browser,
      user: _,
    }) => {
      const { partyId, heroId, player } = await playerWithArani(page, browser, 'gm-phone');
      const goblinId = await createEnemySheet(page, 'Goblin', 30);
      const base = `/api/parties/${partyId}/encounter`;
      expect((await page.request.post(base)).status()).toBe(201);
      await page.request.post(`${base}/participants`, { data: { characterId: heroId } });
      await page.request.post(`${base}/participants`, {
        data: { characterId: goblinId, count: 2 },
      });
      expect((await page.request.post(`${base}/start`)).status()).toBe(204);

      await page.goto(partyUrl(partyId, '/combat'));
      await player.page.goto(partyUrl(partyId, '/combat'));
      const order = page.getByRole('list', { name: 'Combat order' });
      const current = order.locator('[aria-current="true"]');
      const chevron = (name: string) => page.getByRole('button', { name: `Details of ${name}` });

      // The player ends their turn while the GM types their initiative
      const initiative = (await openRow(page, 'Arani')).getByLabel("Arani's initiative");
      await initiative.fill('1');
      await (await hydrated(player.page.getByRole('button', { name: "End Arani's turn" }))).click();
      await expect(current).toContainText('Goblin 1');
      await expect(initiative).toBeFocused();
      await page.keyboard.type('2');
      await written(page, '/participants/', 'PATCH', () => initiative.blur());

      // The GM's other device ends the goblin's turn while its HP is typed on the phone
      const hp = (await openRow(page, 'Goblin 1')).getByLabel("Goblin 1's HP");
      await hp.fill('1');
      const laptop = await page.context().newPage();
      await laptop.goto(partyUrl(partyId, '/combat'));
      await (await hydrated(laptop.getByRole('button', { name: 'End turn', exact: true }))).click();
      await expect(current).toContainText('Goblin 2');
      await expect(chevron('Arani')).toHaveAttribute('aria-expanded', 'false');
      await expect(hp).toBeFocused();
      await page.keyboard.type('2');
      await written(page, '/participants/', 'PATCH', () => hp.blur());

      const { data } = await adminClient()
        .from('encounter_participants')
        .select('initiative, hp_current')
        .eq('party_id', partyId)
        .order('position');
      expect(data).toEqual([
        { initiative: 12, hp_current: null },
        { initiative: null, hp_current: 12 },
        { initiative: null, hp_current: 30 },
      ]);
      await player.context.close();
    });
  });

  test('trocar de personagem com a saída falhando no meio: a tela mostra os dois e a troca termina', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, heroId, player } = await playerWithArani(page, browser, 'swap');
    const otherId = await createCharacter(player.page, 'Brisa');
    await player.page.goto(partyUrl(partyId, '/'));
    await (
      await hydrated(player.page.getByRole('button', { name: 'My party membership' }))
    ).click();
    const dialog = player.page.getByRole('dialog', { name: 'My party membership' });
    const arani = dialog.getByRole('checkbox', { name: /Arani/ });
    const brisa = dialog.getByRole('checkbox', { name: /Brisa/ });
    await expect(arani).toBeChecked();
    await brisa.check();
    await arani.uncheck();

    // What the server leaves when Brisa came in and taking Arani out failed
    await player.page.route('**/my-characters', async (route) => {
      await bring(player.page, partyId, [heroId, otherId]);
      await route.fulfill({ status: 500, json: { error: 'common_error_server' } });
    });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(player.page.locator('[data-sonner-toast]')).toBeVisible();
    await expect(arani).toBeChecked();
    await expect(brisa).toBeChecked();

    await player.page.unroute('**/my-characters');
    await arani.uncheck();
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toBeHidden();
    const { data } = await adminClient()
      .from('party_characters')
      .select('character_id')
      .eq('party_id', partyId);
    expect(data).toEqual([{ character_id: otherId }]);
    await player.context.close();
  });

  test('Ajustar PV pelo combate com a ficha atrás: o dano espera a leitura e sai dos PV novos', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, heroId, player } = await playerWithArani(page, browser, 'old-sheet');
    const sheet = `/api/characters/${heroId}`;
    const base = `/api/parties/${partyId}/encounter`;
    expect((await page.request.post(base)).status()).toBe(201);
    await page.request.post(`${base}/participants`, { data: { characterId: heroId } });
    expect((await page.request.post(`${base}/start`)).status()).toBe(204);

    await player.page.goto(partyUrl(partyId, '/combat'));
    const mine = player.page
      .getByRole('list', { name: 'Combat order' })
      .getByRole('listitem')
      .filter({ hasText: 'Arani' });
    const adjust = await hydrated(mine.getByRole('button', { name: 'Adjust HP Arani' }));
    await expect(adjust).toBeEnabled();

    // From here on the sheet takes as long as the test wants to be read
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await player.page.route(`**${sheet}`, async (route) => {
      if (route.request().method() === 'GET') await released;
      await route.continue();
    });
    // The person's other device: 20 → 12
    const update = { data: { updates: { hpCurrent: 12 } } };
    expect((await player.page.request.put(sheet, update)).ok()).toBe(true);
    await expect(mine).toContainText('12 / 20');

    await adjust.click();
    const dialog = player.page.getByRole('dialog', { name: 'Adjust HP' });
    await dialog.getByLabel('How much?').fill('5');
    const damage = dialog.getByRole('button', { name: 'Damage' });
    await expect(damage).toBeDisabled();

    release();
    await written(player.page, sheet, 'PUT', () => damage.click());
    await player.page.reload();
    await expect(mine).toContainText('7 / 20');
    await player.context.close();
  });
});
