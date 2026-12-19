import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, person, test } from './support/fixtures';
import { equip } from './support/inventory';
import { adminClient } from './support/supabase';

/*
 * Homebrew, the first slice (docs/plans/homebrew-gap-analysis.md): Create → Save → Find → Use →
 * Edit, with a weapon that goes from the Homebrew page to a backpack, the Battle and a roll the
 * server makes, and survives a reload and its own deletion.
 */

async function createWeapon(page: Page, name: string) {
  await page.goto('/homebrew');
  await (await hydrated(page.getByRole('button', { name: 'New item' }).first())).click();
  const dialog = page.getByRole('dialog', { name: 'New homebrew item' });

  // A mistake first: the form says what's wrong and saves nothing
  await dialog.getByLabel('Damage', { exact: true }).fill('1d7');
  await dialog.getByRole('button', { name: 'Create item' }).click();
  await expect(dialog.getByText('Write a name of up to 80 characters.')).toBeVisible();
  await expect(dialog.getByText(/Use dice like 1d8 or 2d6/)).toBeVisible();

  await dialog.getByLabel('Name').fill(name);
  await dialog.getByLabel('Damage', { exact: true }).fill('1d8');
  await dialog.getByRole('combobox', { name: 'Damage type' }).click();
  await page.getByRole('option', { name: 'Radiant' }).click();
  await dialog.getByLabel('Versatile').check();
  await dialog.getByLabel('Two-handed damage').fill('1d10');
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/homebrew/items') && r.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Create item' }).click();
  expect((await created).status()).toBe(201);
  await expect(dialog).toBeHidden();
}

/** A level 1 fighter with DEX 16 (+3) and STR 10, with this homebrew weapon equipped. */
async function fighterWith(page: Page, entryId: string) {
  const id = await createCharacter(page, 'Thrower');
  const admin = adminClient();
  const { data } = await admin
    .from('characters')
    .select('system_data')
    .eq('id', id)
    .single()
    .throwOnError();
  await admin
    .from('characters')
    .update({
      attributes: { STR: 10, DEX: 16, CON: 12, INT: 10, WIS: 10, CHA: 10 },
      system_data: { ...(data!.system_data as object), class: 'Fighter', edition: '2024' },
    })
    .eq('id', id)
    .throwOnError();
  const inventory = await (await page.request.get(`/api/characters/${id}/inventory`)).json();
  const backpack = inventory.containers.find((c: { kind: string }) => c.kind === 'backpack');
  const added = await page.request.post(`/api/characters/${id}/inventory/items`, {
    data: { ref: `dnd5e:homebrew:item:${entryId}`, containerId: backpack.id, quantity: 1 },
  });
  expect(added.ok()).toBe(true);
  await equip(page, id, entryId);
  return id;
}

const attacksOf = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^To hit .*Roll Attack: ${name} \\(`) });

test.describe('homebrew: armas e itens próprios (#91)', () => {
  test('cria, usa na mochila e na Batalha, edita, e a ficha guarda depois de excluir', async ({
    page,
    user: _,
  }) => {
    // The whole journey in one test: five screens and three saves
    test.slow();
    await page.goto('/homebrew');
    await expect(page.getByText('No homebrew items yet')).toBeVisible();
    await createWeapon(page, 'Moonblade');
    const list = page.getByRole('list', { name: 'Weapons and items' });
    await expect(list).toContainText('Moonblade');
    await expect(list).toContainText('1d8 Radiant');

    // Use: the backpack's Add item has it apart, with the Homebrew tag
    const id = await createCharacter(page, 'Brewer');
    await page.goto(characterUrl(id, '/inventory'));
    await (await hydrated(page.getByRole('button', { name: 'Add item' }).first())).click();
    const add = page.getByRole('dialog', { name: 'Add item' });
    const own = add.getByRole('region', { name: 'My homebrew' });
    await expect(own.getByRole('button', { name: 'Add Moonblade' })).toContainText('Homebrew');
    // The row is there at once, but can be equipped only once the server saved it
    const saved = page.waitForResponse(
      (r) => r.url().includes('/inventory/items') && r.request().method() === 'POST' && r.ok(),
    );
    await own.getByRole('button', { name: 'Add Moonblade' }).click();
    await expect(add).toBeHidden();
    await saved;

    await (await hydrated(page.getByRole('button', { name: 'Details for Moonblade' }))).click();
    const equipped = page.waitForResponse(
      (r) => r.url().includes('/inventory/items/') && r.request().method() === 'PATCH' && r.ok(),
    );
    await page.getByRole('button', { name: 'Equip Moonblade' }).click();
    await equipped;
    await expect(page.getByText('Made by you, not from the SRD.', { exact: false })).toBeVisible();

    // The Battle builds the actions as for an SRD weapon, and the server rolls it
    await page.goto(characterUrl(id, '/battle'));
    const attack = page.getByRole('button', {
      name: /^To hit .*Roll Attack: Moonblade \(melee\)$/,
    });
    await expect(attack).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Damage \(two hands\) 1d10.*Moonblade \(melee\)$/ }),
    ).toBeVisible();
    // Damage, not the attack: a natural 20 would switch the next damage to a critical (4d6)
    const rolled = page.waitForResponse(
      (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST',
    );
    await page
      .getByRole('button', { name: /^Damage 1d8.*Roll Damage: Moonblade \(melee\)$/ })
      .click();
    expect((await rolled).status()).toBe(200);

    // Edit: the change reaches the sheet that uses it
    await page.goto('/homebrew');
    await (await hydrated(page.getByRole('button', { name: 'Edit Moonblade' }))).click();
    const edit = page.getByRole('dialog', { name: 'Edit homebrew item' });
    await edit.getByLabel('Damage', { exact: true }).fill('2d6');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await page.goto(characterUrl(id, '/battle'));
    await expect(
      page.getByRole('button', { name: /^Damage 2d6.*Roll Damage: Moonblade \(melee\)$/ }),
    ).toBeVisible();

    // Delete: out of the list, but the character keeps it, also after a reload
    await page.goto('/homebrew');
    await (await hydrated(page.getByRole('button', { name: 'Delete Moonblade' }))).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('No homebrew items yet')).toBeVisible();
    await page.goto(characterUrl(id, '/inventory'));
    await page.reload();
    await expect(page.getByRole('button', { name: 'Details for Moonblade' })).toBeVisible();
  });

  test('nome repetido é recusado com uma mensagem clara', async ({ page, user: _ }) => {
    await createWeapon(page, 'Twin blade');
    await page.getByRole('button', { name: 'New item' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New homebrew item' });
    await dialog.getByLabel('Name').fill('twin blade');
    await dialog.getByRole('button', { name: 'Create item' }).click();
    await expect(
      dialog.getByText('You already have a homebrew item with this name.'),
    ).toBeVisible();
  });

  test('editado em outra aba: nada se perde, e a pessoa escolhe a versão que fica', async ({
    page,
    user: _,
  }) => {
    await createWeapon(page, 'Moonblade');
    const open = async (tab: Page) => {
      await tab.goto('/homebrew');
      await (await hydrated(tab.getByRole('button', { name: 'Edit Moonblade' }))).click();
      return tab.getByRole('dialog', { name: 'Edit homebrew item' });
    };
    const mine = await open(page);
    const tab = await page.context().newPage();
    const theirs = await open(tab);
    await theirs.getByLabel('Damage', { exact: true }).fill('2d6');
    await theirs.getByRole('button', { name: 'Save changes' }).click();
    await expect(theirs).toBeHidden();

    await mine.getByLabel('Description').fill('Glows near the undead.');
    await mine.getByRole('button', { name: 'Save changes' }).click();
    const notice = mine.getByRole('alert').filter({ hasText: 'changed after you opened it' });
    await expect(notice).toContainText('Changed meanwhile: Damage.');
    await expect(notice).toBeFocused();
    await expect(notice).toBeInViewport();
    await expect(mine.getByLabel('Description')).toHaveValue('Glows near the undead.');
    const saved = async () =>
      (await (await page.request.get('/api/homebrew/items')).json())[0] as {
        description: string | null;
        damage: { dice: string };
      };
    expect(await saved()).toMatchObject({ description: null, damage: { dice: '2d6' } });

    await notice.getByRole('button', { name: 'Replace it with mine' }).click();
    await expect(mine).toBeHidden();
    expect(await saved()).toMatchObject({
      description: 'Glows near the undead.',
      damage: { dice: '1d8' },
    });

    // Deleted in the other tab: what was typed can still be saved, as a new entry
    const again = await open(page);
    await (await hydrated(tab.getByRole('button', { name: 'Delete Moonblade' }))).click();
    await tab.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(tab.getByText('No homebrew items yet')).toBeVisible();
    await again.getByLabel('Weight (lb)').fill('4');
    await again.getByRole('button', { name: 'Save changes' }).click();
    await again.getByRole('button', { name: 'Save as new' }).click();
    await expect(again).toBeHidden();
    await expect(page.getByRole('list', { name: 'Weapons and items' })).toContainText('Moonblade');
  });

  test('dardo salvo à distância pela versão que pergunta: editar aqui mantém o tipo, e ele nunca rola corpo a corpo', async ({
    page,
    user,
  }) => {
    test.slow();
    // As the version that asks for melee or ranged (#419) saves a dart
    const admin = adminClient();
    const { data: inserted } = await admin
      .from('homebrew_entries')
      .insert({
        owner_id: user.id,
        system: 'dnd_5e',
        type: 'item',
        name: 'Star dart',
        data: {
          edition: '2024',
          category: 'weapon',
          weapon: {
            weaponCategory: 'simple',
            weaponKind: 'ranged',
            damage: { dice: '1d4', type: 'piercing' },
            properties: ['F', 'T'],
            range: '20/60',
          },
        },
      })
      .select('id')
      .single()
      .throwOnError();
    const entryId = inserted!.id as string;
    const stored = async () => {
      const { data } = await admin
        .from('homebrew_entries')
        .select('data')
        .eq('id', entryId)
        .single()
        .throwOnError();
      return data!.data as { weapon: Record<string, unknown> };
    };

    // This version builds the actions from the properties: shown as damaged, nothing to roll
    const id = await fighterWith(page, entryId);
    const expectNoAttack = async () => {
      await page.goto(characterUrl(id, '/battle'));
      // The Battle opens on Checks only once the sheet is read and it has no action at all
      await expect(page.getByRole('tab', { name: 'Checks' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await expect(attacksOf(page, 'Star dart')).toHaveCount(0);
    };
    await expectNoAttack();

    // Edited and saved by this version's form, which doesn't know the field
    await page.goto('/homebrew');
    await expect(page.getByRole('list', { name: 'Weapons and items' })).toContainText(
      "Part of this entry's saved data is damaged",
    );
    await (await hydrated(page.getByRole('button', { name: 'Edit Star dart' }))).click();
    const edit = page.getByRole('dialog', { name: 'Edit homebrew item' });
    await edit.getByLabel('Damage', { exact: true }).fill('1d6');
    const put = page.waitForResponse(
      (r) => r.url().includes('/api/homebrew/items/') && r.request().method() === 'PUT',
    );
    await edit.getByRole('button', { name: 'Save changes' }).click();
    expect((await put).status()).toBe(200);
    await expect(edit).toBeHidden();

    expect((await stored()).weapon).toEqual({
      weaponCategory: 'simple',
      weaponKind: 'ranged',
      damage: { dice: '1d6', type: 'piercing' },
      properties: ['F', 'T'],
      range: '20/60',
    });
    await expectNoAttack();
  });

  test('outra pessoa não lista, não edita e não usa o item de alguém', async ({
    page,
    browser,
    user: _,
  }) => {
    await createWeapon(page, 'Secret blade');
    const items = (await (await page.request.get('/api/homebrew/items')).json()) as {
      id: string;
      key: string;
      homebrew: { updatedAt: string };
    }[];
    const [{ id, key, homebrew }] = items;

    const stranger = await person(browser, 'homebrew-stranger');
    expect(await (await stranger.page.request.get('/api/homebrew/items')).json()).toEqual([]);
    const put = await stranger.page.request.put(`/api/homebrew/items/${id}`, {
      // A valid edit, with the version: the item is still someone else's
      data: { name: 'Stolen', edition: '2024', category: 'gear', updatedAt: homebrew.updatedAt },
    });
    expect(put.status()).toBe(404);
    expect((await stranger.page.request.delete(`/api/homebrew/items/${id}`)).status()).toBe(404);

    // Their backpack refuses the key: they can't read the item
    const theirs = await createCharacter(stranger.page, 'Thief');
    const inventory = await (
      await stranger.page.request.get(`/api/characters/${theirs}/inventory`)
    ).json();
    const backpack = inventory.containers.find((c: { kind: string }) => c.kind === 'backpack');
    const added = await stranger.page.request.post(`/api/characters/${theirs}/inventory/items`, {
      data: { ref: key, containerId: backpack.id, quantity: 1 },
    });
    expect(added.status()).toBe(404);
    await stranger.context.close();
  });
});
