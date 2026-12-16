import type { Page } from '@playwright/test';

import { violations } from './support/axe';
import {
  bring,
  characterUrl,
  createCharacter,
  createEnemySheet,
  createParty,
  expect,
  hydrated,
  joinParty,
  partyUrl,
  person,
  test,
} from './support/fixtures';

// The GM at the table (#367): hidden rolls, the receipt and the reveal, with two people.

const rolling = (page: Page) =>
  page.waitForResponse(
    (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST' && r.ok(),
  );
const hidden = (page: Page) =>
  page.getByRole('checkbox', { name: 'Hidden only you see the result' });
const history = (page: Page) => page.getByTestId('roll-history').getByRole('listitem');
const reveal = (page: Page) =>
  page.getByTestId('roll-state').getByRole('button', { name: /^Reveal the total/ });

async function table(gm: Page, browser: Parameters<typeof person>[0], label: string) {
  const { id: partyId, code } = await createParty(gm, `Mesa ${label}`);
  const player = await person(browser, label);
  const heroId = await createCharacter(player.page, 'Arani');
  await joinParty(gm, player.page, player.user.id, partyId, code);
  await bring(player.page, partyId, [heroId]);
  return { partyId, heroId, player };
}

test.describe('rolagem do mestre (#367)', () => {
  test('rola escondido, a mesa não vê; revela, e a mesa vê só o total', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, heroId, player } = await table(page, browser, 'secret');
    // The player listens from their own Battle, set to this table
    await player.page.goto(characterUrl(heroId, `/battle?party=${partyId}`));
    await expect(player.page.getByTestId('roll-target')).toContainText('Mesa secret');
    await expect(hidden(player.page)).toHaveCount(0);

    await page.goto(partyUrl(partyId));
    await page.getByRole('link', { name: 'Rolls', exact: true }).first().click();
    const d20 = await hydrated(page.getByRole('button', { name: /^d20, roll/ }));

    // A public one first: it shows the player's channel is listening
    await expect(async () => {
      const rolled = rolling(page);
      await d20.click();
      await rolled;
      await expect(history(player.page).first()).toContainText('GM', { timeout: 2000 });
    }).toPass();
    const before = await history(player.page).count();

    await hidden(page).check();
    const rolled = rolling(page);
    // 401 to 420: the player's history also shows times (HH:MM), where two digits such as 45 can
    // appear by chance. No time has three digits in a row, so this total only shows up if it leaked.
    await page.getByRole('textbox').fill('1d20 + 400');
    await page.getByRole('button', { name: 'Roll', exact: true }).click();
    const body = await (await rolled).json();
    expect(body).toMatchObject({ hidden: true, published: false });
    await expect(page.getByTestId('roll-total')).toHaveText(String(body.displayTotal));
    await expect(page.getByText('Hidden: only you saw it.')).toBeVisible();

    // The next public roll arrives, the hidden one never did
    await hidden(page).uncheck();
    const open = rolling(page);
    await page.getByRole('button', { name: /^d4, roll/ }).click();
    await open;
    await expect(history(player.page)).toHaveCount(before + 1);
    await expect(player.page.getByTestId('roll-history')).not.toContainText(
      String(body.displayTotal),
    );

    // From the history, since another roll is on screen now
    await page
      .getByRole('button', { name: `Reveal the total: 1d20 + 400, ${body.displayTotal}` })
      .click();
    await expect(page.getByText('Revealed', { exact: true })).toBeVisible();
    const row = history(player.page).filter({ hasText: 'Hidden roll revealed' });
    await expect(row).toContainText('GM');
    await expect(row).toContainText(String(body.displayTotal));
    await expect(row).not.toContainText('1d20');

    // It stays revealed in this browser
    await page.reload();
    await hydrated(page.getByRole('button', { name: /^d20, roll/ }));
    await expect(page.getByText('Revealed', { exact: true })).toBeVisible();
  });

  test('rola pela ficha de um jogador e pela de um NPC, já na mesa, e a escolha de esconder vai junto', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, heroId } = await table(page, browser, 'sheets');
    await createEnemySheet(page, 'Goblin', 7);
    await page.goto(partyUrl(partyId, '/rolls'));
    await hydrated(hidden(page));
    await hidden(page).check();

    await page.getByRole('link', { name: 'Arani' }).click();
    await expect(page).toHaveURL(new RegExp(`/parties/${partyId}/characters/${heroId}/battle$`));
    await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await expect(page.getByTestId('roll-target')).toContainText('Mesa sheets');
    await expect(hidden(page)).toBeChecked();
    const rolled = rolling(page);
    await page.getByRole('button', { name: /^Initiative .* hidden$/ }).click();
    expect(await (await rolled).json()).toMatchObject({
      hidden: true,
      characterId: heroId,
      target: `party:${partyId}`,
    });
    await reveal(page).click();
    await expect(page.getByText('Total revealed to the table')).toBeVisible();

    await page.goto(partyUrl(partyId, '/rolls'));
    await page.getByRole('link', { name: 'Goblin' }).click();
    await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await expect(page.getByTestId('roll-target')).toContainText('Mesa sheets');
    await expect(hidden(page)).toBeChecked();
  });

  test('o jogador não tem a aba, e o endereço dela leva à mesa', async ({
    page,
    browser,
    user: _,
  }) => {
    const { partyId, player } = await table(page, browser, 'door');
    await player.page.goto(partyUrl(partyId, '/rolls'));
    await expect(player.page).toHaveURL(new RegExp(`/parties/${partyId}$`));
    await expect(
      player.page.getByRole('link', { name: 'Combat', exact: true }).first(),
    ).toBeVisible();
    await expect(player.page.getByRole('link', { name: 'Rolls', exact: true })).toHaveCount(0);
  });

  test('acessível nos dois temas, com uma escondida na tela', async ({ page, user: _ }) => {
    const { id } = await createParty(page, 'Mesa axe');
    await page.goto(partyUrl(id, '/rolls'));
    await hydrated(hidden(page));
    await hidden(page).check();
    for (const die of ['d20', 'd6']) {
      const rolled = rolling(page);
      await page.getByRole('button', { name: new RegExp(`^${die}, roll`) }).click();
      await rolled;
      await expect(reveal(page)).toBeVisible();
    }
    expect(await violations(page)).toEqual([]);
  });
});
