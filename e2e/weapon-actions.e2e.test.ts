import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { packBackpack } from './support/inventory';

test.describe('ações da arma (#365)', () => {
  test('equipa a adaga, ajusta a ação e a ficha guarda depois de recarregar', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Blade');
    await packBackpack(page, id, [{ id: 'dagger', quantity: 1 }]);
    await page.goto(characterUrl(id, '/inventory'));

    await (await hydrated(page.getByRole('button', { name: 'Details for Dagger' }))).click();
    const equipped = page.waitForResponse(
      (r) => r.url().includes('/inventory/items/') && r.request().method() === 'PATCH' && r.ok(),
    );
    await page.getByRole('button', { name: 'Equipped: Dagger' }).click();
    await equipped;

    await page.getByRole('button', { name: 'Adjust Dagger (melee)' }).click();
    const dialog = page.getByRole('dialog', { name: 'Adjust action' });
    await expect(dialog.getByLabel('Attack')).toHaveValue('1d20 + STR');
    await dialog.getByLabel('Name').fill('Poisoned dagger');
    await dialog.getByLabel('Damage formula 1').fill('1d4 + STR + 1d6');
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();

    const saved = page.waitForResponse(
      (r) => r.url().endsWith(`/api/characters/${id}`) && r.request().method() === 'PUT' && r.ok(),
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await saved;

    await page.reload();
    await (await hydrated(page.getByRole('button', { name: 'Details for Dagger' }))).click();
    await expect(page.getByRole('button', { name: 'Equipped: Dagger' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByText('Poisoned dagger', { exact: true })).toBeVisible();
    await expect(page.getByText(/replaced by Poisoned dagger/)).toBeVisible();
  });

  test('o servidor recusa uma fórmula com tag desconhecida', async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Strict');
    const res = await page.request.put(`/api/characters/${id}`, {
      data: {
        updates: {
          actions: [
            {
              id: crypto.randomUUID(),
              name: 'Broken',
              attack: { v: 1, formula: '1d20 + DES' },
            },
          ],
        },
      },
    });
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({
      error: 'character_error_action_invalid',
      index: 0,
      field: 'attack',
      diceCode: 'unknown-tag',
    });
  });
});
