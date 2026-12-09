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
  person,
  test,
} from './support/fixtures';
import { equip, packBackpack } from './support/inventory';

// The Battle tab (#366), with the real roll route: the server rolls, the tab shows and lists.

const result = (page: Page) => page.getByTestId('roll-result');

/** Opens the Battle tab once it can roll (React hydrated). */
async function openBattle(page: Page, id: string, query = '') {
  await page.goto(characterUrl(id, `/battle${query}`));
  await hydrated(page.getByRole('button', { name: /^Roll Stealth/ }));
}

/** A party with a running combat in which the player's character takes part. */
async function combatTable(gm: Page, browser: Parameters<typeof person>[0], label: string) {
  const { id: partyId, code } = await createParty(gm, `Mesa ${label}`);
  const goblinId = await createEnemySheet(gm, 'Goblin', 7);
  const player = await person(browser, label);
  const heroId = await createCharacter(player.page, 'Arani');
  await joinParty(gm, player.page, player.user.id, partyId, code);
  await bring(player.page, partyId, [heroId]);
  const base = `/api/parties/${partyId}/encounter`;
  expect((await gm.request.post(base)).status()).toBe(201);
  await gm.request.post(`${base}/participants`, { data: { characterId: heroId } });
  await gm.request.post(`${base}/participants`, { data: { characterId: goblinId, count: 1 } });
  expect((await gm.request.post(`${base}/start`)).status()).toBe(204);
  return { partyId, heroId, goblinId, player };
}

test.describe('aba Batalha (#366)', () => {
  test('Furtividade com vantagem só para mim: os dois d20 na soma, e o modo volta para normal', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Sneaky');
    await openBattle(page, id);
    await expect(page.getByTestId('roll-target')).toHaveText('Only for you');

    await page.getByRole('radio', { name: 'Advantage', exact: true }).check();
    const rolled = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await page.getByRole('button', { name: 'Roll Stealth with advantage' }).click();
    const body = await (await rolled).json();
    expect(body).toMatchObject({ target: 'self', what: 'skill:stealth', mode: 'advantage' });

    await expect(result(page).getByTestId('roll-total')).toHaveText(String(body.displayTotal));
    await result(page).getByText('Show the sum').click();
    const [first, second] = body.parts[0].rolls as number[];
    const sum = result(page).getByTestId('roll-sum');
    await expect(sum).toContainText(String(first));
    await expect(sum).toContainText(String(second));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('radio', { name: 'Normal' })).toBeChecked();
    await expect(page.getByTestId('roll-history').getByRole('listitem')).toHaveCount(1);
  });

  test('adaga equipada: acerto e dano crítico com os dados dobrados', async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Blade');
    await packBackpack(page, id, [{ id: 'dagger', quantity: 1 }]);
    await equip(page, id, 'dagger');
    await openBattle(page, id);

    const attack = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await page.getByRole('button', { name: 'Roll Attack: Dagger (melee)' }).click();
    expect(await (await attack).json()).toMatchObject({
      type: 'attack',
      what: expect.stringMatching(/^action:gen:dnd5e:srd-5\.2:item:dagger:melee:attack$/),
    });
    await page.keyboard.press('Escape');

    const dagger = page.getByTestId('battle-attacks').getByRole('listitem').first();
    await dagger.getByRole('checkbox', { name: /Critical/ }).check();
    const damage = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await dagger.getByRole('button', { name: 'Roll Damage: Dagger (melee) as a critical' }).click();
    const rolled = await (await damage).json();
    expect(rolled).toMatchObject({ type: 'damage', mode: 'critical' });
    expect(rolled.parts[0]).toMatchObject({ kind: 'dice', count: 2, faces: 4 });
    await page.keyboard.press('Escape');
    // Kept for the hit's other damage lines; the next attack (or the person) clears it
    await expect(dagger.getByRole('checkbox', { name: /Critical/ })).toBeChecked();
    await dagger.getByRole('checkbox', { name: /Critical/ }).uncheck();
    await expect(dagger.getByRole('checkbox', { name: /Critical/ })).not.toBeChecked();
  });

  test('em combate: a mesa vem marcada, a iniciativa chega uma vez ao mestre e vai para a linha', async ({
    page,
    browser,
    user: _,
  }) => {
    test.setTimeout(120_000);
    const { partyId, heroId, goblinId, player } = await combatTable(page, browser, 'battle-combat');

    // The GM's Battle of the goblin, listening to the party
    await openBattle(page, goblinId);
    await page.getByRole('radio', { name: /Mesa battle-combat/ }).check();
    await expect(page.getByTestId('roll-target')).toHaveText('To: Mesa battle-combat');

    await openBattle(player.page, heroId);
    await expect(player.page.getByRole('radio', { name: /Mesa battle-combat/ })).toBeChecked();
    const rolled = player.page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await player.page
      .getByRole('button', { name: 'Roll Initiative for Mesa battle-combat' })
      .click();
    const roll = await (await rolled).json();
    expect(roll).toMatchObject({ target: `party:${partyId}`, published: true });

    const gmHistory = page.getByTestId('roll-history').getByRole('listitem');
    await expect(gmHistory).toHaveCount(1, { timeout: 15_000 });
    await expect(gmHistory.first()).toContainText('Initiative');
    await expect(gmHistory.first()).toContainText(String(roll.displayTotal));

    const applied = player.page.waitForResponse(
      (r) => r.url().includes('/initiative') && r.request().method() === 'PUT' && r.ok(),
    );
    await result(player.page).getByRole('button', { name: 'Apply to the combat' }).click();
    await applied;
    const view = await (await player.page.request.get(`/api/parties/${partyId}/encounter`)).json();
    const mine = view.turns.find((t: { isMine: boolean }) => t.isMine);
    expect(mine.initiative).toBe(roll.total);

    // The GM applies the goblin's
    await page.keyboard.press('Escape');
    const gmRolled = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await page.getByRole('button', { name: 'Roll Initiative for Mesa battle-combat' }).click();
    const gmRoll = await (await gmRolled).json();
    await result(page).getByRole('button', { name: 'Apply to the combat' }).click();
    await expect(
      result(page).getByRole('button', { name: `Applied: ${gmRoll.total}` }),
    ).toBeVisible();
    await expect(gmHistory).toHaveCount(2);

    await player.context.close();
  });

  test('preferência antiga e duas mesas em combate: o destino é só para mim', async ({
    page,
    browser,
    user: _,
  }) => {
    test.setTimeout(120_000);
    const first = await combatTable(page, browser, 'battle-pref-a');
    const { id: secondId, code } = await createParty(page, 'Mesa B');
    await joinParty(page, first.player.page, first.player.user.id, secondId, code);
    await bring(first.player.page, secondId, [first.heroId]);
    const base = `/api/parties/${secondId}/encounter`;
    expect((await page.request.post(base)).status()).toBe(201);
    await page.request.post(`${base}/participants`, { data: { characterId: first.heroId } });

    const player = first.player.page;
    await player.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [`rpgworld:roll-target:${first.player.user.id}:${first.heroId}`, first.partyId],
    );
    await openBattle(player, first.heroId);
    await expect(player.getByRole('radio', { name: 'Only me' })).toBeChecked();
    await expect(player.getByText('Last time: Mesa battle-pref-a')).toBeVisible();
    await first.player.context.close();
  });

  test('tirado da mesa com a Batalha aberta: volta para só para mim e a rolagem não vai à mesa', async ({
    page,
    browser,
    user: _,
  }) => {
    test.setTimeout(120_000);
    const { partyId, heroId, player } = await combatTable(page, browser, 'battle-removed');
    await openBattle(player.page, heroId);
    await expect(player.page.getByRole('radio', { name: /Mesa battle-removed/ })).toBeChecked();

    const removed = await page.request.delete(`/api/parties/${partyId}/members/${player.user.id}`);
    expect(removed.ok()).toBe(true);

    await expect(
      player.page.getByText('You’re no longer at Mesa battle-removed.', { exact: false }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(player.page.getByTestId('roll-target')).toHaveText('Only for you');
    const rolled = player.page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await player.page.getByRole('button', { name: 'Roll Stealth' }).click();
    expect(await (await rolled).json()).toMatchObject({ target: 'self', published: false });
    await player.context.close();
  });

  test('tempo esgotado: o painel diz que pode ter chegado à mesa', async ({ page, user: _ }) => {
    test.setTimeout(60_000);
    const id = await createCharacter(page, 'Slow');
    await openBattle(page, id);
    // Held past the 10 s the tab waits
    await page.route('**/api/rolls', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      await route.abort().catch(() => {});
    });
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await expect(result(page).getByRole('alert')).toHaveText(
      'No answer in time: it may have reached the table.',
      { timeout: 20_000 },
    );
  });

  test('sem rede: a falha oferece rolar localmente, e só no toque', async ({
    page,
    context,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Offline');
    await openBattle(page, id);
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await expect(result(page).getByRole('alert')).toHaveText('The roll didn’t reach the server.');
    await expect(result(page).getByText('Local, not verified')).toHaveCount(0);
    await result(page).getByRole('button', { name: 'Roll locally' }).click();
    await expect(result(page).getByText('Local, not verified')).toBeVisible();
    await expect(page.getByTestId('roll-history').getByRole('listitem')).toContainText('local');
    await context.setOffline(false);
  });

  test('sem localStorage: rola e diz que o histórico está indisponível', async ({
    page,
    user: _,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError');
        },
      });
    });
    const id = await createCharacter(page, 'Private');
    await openBattle(page, id);
    await expect(
      page.getByText('History unavailable in this browser. Rolls still work.'),
    ).toBeVisible();
    const rolled = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await rolled;
    await expect(result(page).getByTestId('roll-total')).toBeVisible();
  });

  test('sair apaga o histórico da conta neste navegador', async ({ page, user }) => {
    const id = await createCharacter(page, 'Leaving');
    await openBattle(page, id);
    const rolled = page.waitForResponse((r) => r.url().endsWith('/api/rolls') && r.ok());
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await rolled;
    const key = `rpgworld:rolls:${user.id}`;
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();
    await page.keyboard.press('Escape');

    await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  });

  test('demo: a Batalha da Mirela rola local, sem seletor, e o histórico some ao sair do demo', async ({
    page,
    user: _,
  }) => {
    await page.goto('/demo/characters/mirela/battle');
    await hydrated(page.getByRole('button', { name: /^Roll Stealth/ }));
    await expect(page.getByRole('radio', { name: 'Only me' })).toHaveCount(0);
    await expect(page.getByText('Scimitar (melee)')).toBeVisible();

    let posted = false;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/rolls')) posted = true;
    });
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await expect(result(page).getByText('Local, not verified')).toBeVisible();
    expect(posted).toBe(false);
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('rpgworld:rolls:demo')))
      .not.toBeNull();

    // The signed-in app clears what the demo left
    await page.goto('/characters');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('rpgworld:rolls:demo')))
      .toBeNull();
  });

  test('movimento reduzido: nada do painel anima', async ({ page, user: _ }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const id = await createCharacter(page, 'Still');
    await openBattle(page, id);
    await page.getByRole('button', { name: 'Roll Stealth' }).click();
    await expect(result(page)).toBeVisible();
    // The ui/ popover's own animate-in only gets shortened to 0.01 ms by the global rule
    const longest = await page.evaluate(() =>
      Math.max(
        0,
        ...document
          .getAnimations()
          .map((a) => Number((a.effect?.getTiming().duration as number | undefined) ?? 0)),
      ),
    );
    expect(longest).toBeLessThanOrEqual(0.01);
    // The Battle's own animation only under motion-safe:
    const total = result(page).getByTestId('roll-total');
    expect(await total.getAttribute('class')).not.toMatch(/(^|\s)animate-/);
  });
});
