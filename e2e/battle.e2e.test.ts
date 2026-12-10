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

// The Battle tab, with the real roll route: the server rolls, the tab shows and lists.

const result = (page: Page) => page.getByTestId('roll-result');
const target = (page: Page) => page.getByRole('combobox', { name: 'Rolls go to' });
const group = (page: Page, name: 'Attacks' | 'Saves' | 'Checks' | 'Dice') =>
  page.getByRole('tab', { name, exact: true }).click();
const stealth = (page: Page) => page.getByRole('button', { name: /^Stealth / });
/** The roll itself, not the search for a lost answer, which is a GET on the same route. */
const rolling = (page: Page) =>
  page.waitForResponse(
    (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST' && r.ok(),
  );

/** Opens the Battle tab once it can roll (React hydrated). */
async function openBattle(page: Page, id: string, query = '') {
  await page.goto(characterUrl(id, `/battle${query}`));
  await hydrated(page.getByRole('button', { name: /^Initiative / }));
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

    await group(page, 'Checks');
    await page.getByRole('radio', { name: 'Advantage', exact: true }).check();
    const rolled = rolling(page);
    await page.getByRole('button', { name: 'Stealth +0, roll with advantage' }).click();
    const body = await (await rolled).json();
    expect(body).toMatchObject({ target: 'self', what: 'skill:stealth', mode: 'advantage' });

    await expect(result(page).getByTestId('roll-total')).toHaveText(String(body.displayTotal));
    const [first, second] = body.parts[0].rolls as number[];
    const sum = result(page).getByTestId('roll-sum');
    await expect(sum).toContainText(String(first));
    await expect(sum).toContainText(String(second));
    await expect(page.getByRole('radio', { name: 'Normal' })).toBeChecked();
    // The roll on screen isn't repeated in the history; the next one sends it there
    const history = page.getByTestId('roll-history').getByRole('listitem');
    await expect(history).toHaveCount(0);
    await page.getByRole('button', { name: /^Arcana / }).click();
    await expect(history).toHaveCount(1);
  });

  test('adaga equipada: acerto e dano crítico com os dados dobrados', async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Blade');
    await packBackpack(page, id, [{ id: 'dagger', quantity: 1 }]);
    await equip(page, id, 'dagger');
    await openBattle(page, id);

    const attack = rolling(page);
    await page.getByRole('button', { name: /^To hit .*Roll Attack: Dagger \(melee\)$/ }).click();
    expect(await (await attack).json()).toMatchObject({
      type: 'attack',
      what: expect.stringMatching(/^action:gen:dnd5e:srd-5\.2:item:dagger:melee:attack$/),
    });

    const dagger = page.getByTestId('battle-attacks').getByRole('listitem').first();
    await dagger.getByRole('checkbox', { name: 'Next damage is a critical hit' }).check();
    const damage = rolling(page);
    await dagger
      .getByRole('button', { name: /^Damage 2d4.*Roll Damage: Dagger \(melee\) as a critical$/ })
      .click();
    const rolled = await (await damage).json();
    expect(rolled).toMatchObject({ type: 'damage', mode: 'critical' });
    expect(rolled.parts[0]).toMatchObject({ kind: 'dice', count: 2, faces: 4 });
    // Kept for the hit's other damage lines; the next attack (or the person) clears it
    await expect(
      dagger.getByRole('checkbox', { name: 'Next damage is a critical hit' }),
    ).toBeChecked();
    await dagger.getByRole('checkbox', { name: 'Next damage is a critical hit' }).uncheck();
    await expect(
      dagger.getByRole('checkbox', { name: 'Next damage is a critical hit' }),
    ).not.toBeChecked();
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
    await target(page).click();
    await page.getByRole('option', { name: /Mesa battle-combat/ }).click();
    await expect(target(page)).toContainText('Mesa battle-combat');

    await openBattle(player.page, heroId);
    await expect(target(player.page)).toContainText('Mesa battle-combat');
    const rolled = rolling(player.page);
    await player.page
      .getByRole('button', { name: /^Initiative .* for Mesa battle-combat$/ })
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
    const gmRolled = rolling(page);
    await page.getByRole('button', { name: /^Initiative .* for Mesa battle-combat$/ }).click();
    const gmRoll = await (await gmRolled).json();
    await result(page).getByRole('button', { name: 'Apply to the combat' }).click();
    await expect(
      result(page).getByRole('button', { name: `Applied: ${gmRoll.total}` }),
    ).toBeVisible();
    // Its own is the one on screen
    await expect(gmHistory).toHaveCount(1);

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
    await expect(target(player)).toHaveText('Only me');
    await target(player).click();
    await expect(
      player.getByRole('option', { name: 'Mesa battle-pref-a (in combat, last time)' }),
    ).toBeVisible();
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
    await expect(target(player.page)).toContainText('Mesa battle-removed');

    // Listening, so the table's own notice is what brings the change
    await expect(player.page.getByText('The connection to the table dropped')).toHaveCount(0);
    const removed = await page.request.delete(`/api/parties/${partyId}/members/${player.user.id}`);
    expect(removed.ok()).toBe(true);

    await expect(
      player.page.getByText('You’re no longer at Mesa battle-removed.', { exact: false }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(player.page.getByTestId('roll-target')).toHaveText('Only for you');
    const rolled = rolling(player.page);
    await group(player.page, 'Checks');
    await stealth(player.page).click();
    expect(await (await rolled).json()).toMatchObject({ target: 'self', published: false });
    await player.context.close();
  });

  test('resposta perdida: acha a rolagem que o servidor fez, sem rolar outra', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Lost answer');
    await openBattle(page, id);
    let rolls = 0;
    let made: { displayTotal: number } | undefined;
    // The server rolls, and its answer never arrives
    await page.route('**/api/rolls', async (route) => {
      rolls += 1;
      made = await (await route.fetch()).json();
      await route.abort();
    });
    await group(page, 'Checks');
    await stealth(page).click();
    await expect(page.getByTestId('roll-total')).toHaveText(/\d/);
    await expect(page.getByTestId('roll-total')).toHaveText(String(made?.displayTotal));
    expect(rolls).toBe(1);
  });

  test('página recarregada no meio: a rolagem feita aparece, sem rolar outra', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Reloaded');
    await openBattle(page, id);
    let rolls = 0;
    let made: { displayTotal: number } | undefined;
    // The server rolls, and its answer never arrives
    await page.route('**/api/rolls', async (route) => {
      rolls += 1;
      made = await (await route.fetch()).json();
    });
    await group(page, 'Checks');
    await stealth(page).click();
    await expect.poll(() => made?.displayTotal).toBeDefined();
    await page.reload();
    await expect(page.getByTestId('roll-total')).toHaveText(String(made?.displayTotal));
    await expect(result(page).getByRole('heading')).toContainText('Stealth');
    // Known now: the next reload has nothing to look for
    await page.reload();
    await expect(page.getByText('Tap a number to roll it.')).toBeVisible();
    expect(rolls).toBe(1);
  });

  test('tempo esgotado: não afirma o que não sabe, e não rola de novo', async ({
    page,
    user: _,
  }) => {
    test.setTimeout(60_000);
    const id = await createCharacter(page, 'Slow');
    await openBattle(page, id);
    let rolls = 0;
    // Held past the 10 s the tab waits, and never made
    await page.route('**/api/rolls', async (route) => {
      rolls += 1;
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      await route.abort().catch(() => {});
    });
    await group(page, 'Checks');
    await stealth(page).click();
    await expect(page.getByText('Still waiting for the server…')).toBeVisible();
    await expect(result(page).getByRole('alert')).toHaveText(
      'No answer from the server, so there is no result to show.',
      { timeout: 20_000 },
    );
    await result(page).getByRole('button', { name: 'Look for the answer' }).click();
    await expect(result(page).getByRole('alert')).toBeVisible();
    expect(rolls).toBe(1);
  });

  test('sem rede: rolar neste aparelho é uma escolha, e fica marcado', async ({
    page,
    context,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Offline');
    await openBattle(page, id);
    await group(page, 'Checks');
    await context.setOffline(true);
    await stealth(page).click();
    await expect(result(page).getByRole('alert')).toBeVisible();
    await expect(page.getByTestId('roll-total')).toHaveCount(0);
    await result(page).getByRole('button', { name: 'Roll on this device' }).click();
    await expect(result(page).getByText('Local, not verified')).toBeVisible();
    await context.setOffline(false);
  });

  test('mudar de aba com a rolagem a caminho: o resultado espera na volta, uma vez', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Wanderer');
    await openBattle(page, id);
    let rolls = 0;
    await page.route('**/api/rolls', async (route) => {
      rolls += 1;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await group(page, 'Checks');
    await stealth(page).click();
    await page.getByRole('link', { name: 'Status', exact: true }).click();
    await expect(page.getByTestId('battle')).toHaveCount(0);
    await page.getByRole('link', { name: 'Battle', exact: true }).click();
    await expect(page.getByTestId('roll-total')).toHaveText(/\d/);
    await expect(page.getByTestId('roll-history')).toHaveCount(0);
    expect(rolls).toBe(1);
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
    const rolled = rolling(page);
    await group(page, 'Checks');
    await stealth(page).click();
    await rolled;
    await expect(result(page).getByTestId('roll-total')).toBeVisible();
  });

  test('sair apaga o histórico da conta neste navegador', async ({ page, user }) => {
    const id = await createCharacter(page, 'Leaving');
    await openBattle(page, id);
    const rolled = rolling(page);
    await group(page, 'Checks');
    await stealth(page).click();
    await rolled;
    const key = `rpgworld:rolls:${user.id}`;
    await expect.poll(() => page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull();

    await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  });

  test('demo: a Batalha da Mirela rola local, sem seletor, e o histórico some ao sair do demo', async ({
    page,
    user: _,
  }) => {
    await page.goto('/demo/characters/mirela/battle');
    await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await expect(target(page)).toHaveCount(0);
    await expect(page.getByText('Scimitar (melee)')).toBeVisible();

    let posted = false;
    page.on('request', (r) => {
      if (r.url().endsWith('/api/rolls')) posted = true;
    });
    await group(page, 'Checks');
    await stealth(page).click();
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

  test('dados 3D: só quem liga baixa, e eles param no número do servidor', async ({
    page,
    user: _,
  }) => {
    // Whatever the files are called: three.js and the physics, by what is written in them
    const heavy = new Set<string>();
    const reading: Promise<void>[] = [];
    page.on('response', (response) => {
      if (response.request().resourceType() !== 'script') return;
      reading.push(
        response.text().then(
          (code) => {
            if (/webglcontextlost|ConvexPolyhedron/.test(code)) heavy.add(response.url());
          },
          () => {},
        ),
      );
    });
    const id = await createCharacter(page, 'Dice');
    await openBattle(page, id);
    await group(page, 'Checks');
    await stealth(page).click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    await page.waitForLoadState('networkidle');
    await Promise.all(reading);
    expect([...heavy]).toEqual([]);
    await expect(page.getByTestId('dice-tray')).toHaveCount(0);

    await group(page, 'Dice');
    await page.getByRole('radio', { name: /^3D dice/ }).check();
    const tray = page.getByTestId('dice-tray');
    await expect(tray).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    expect(heavy.size).toBeGreaterThan(0);

    await group(page, 'Checks');
    await page.getByRole('radio', { name: 'Advantage', exact: true }).check();
    const rolled = rolling(page);
    await stealth(page).click();
    const body = await (await rolled).json();
    // How the dice really lie on the table, read from their position
    await expect(tray).toHaveAttribute('data-reads', (body.parts[0].rolls as number[]).join(' '));
    await expect(page.getByTestId('roll-total')).toHaveText(String(body.displayTotal));
  });

  test('WebGL perdido com os dados no ar: o resultado aparece, com um só pedido', async ({
    page,
    user: _,
  }) => {
    const id = await createCharacter(page, 'Lost');
    await openBattle(page, id);
    await group(page, 'Dice');
    await page.getByRole('radio', { name: /^3D dice/ }).check();
    const tray = page.getByTestId('dice-tray');
    await expect(tray).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
    let rolls = 0;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route('**/api/rolls', async (route) => {
      rolls += 1;
      await held;
      await route.continue();
    });
    await page.getByRole('button', { name: 'd20, roll' }).click();
    await expect(page.getByTestId('roll-state')).toHaveAttribute('data-phase', 'rolling');
    await tray.evaluate((canvas: HTMLCanvasElement) =>
      canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
    );
    await expect(tray).toHaveCount(0);
    answer();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    await expect(page.getByText('3D dice don’t work on this device')).toBeVisible();
    expect(rolls).toBe(1);
  });

  test('sem WebGL: avisa, e a rolagem aparece no modo Rápido', async ({ page, user: _ }) => {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
    const id = await createCharacter(page, 'Flat');
    await openBattle(page, id);
    await group(page, 'Dice');
    await page.getByRole('radio', { name: /^3D dice/ }).check();
    await expect(page.getByText('3D dice don’t work on this device')).toBeVisible();
    await group(page, 'Checks');
    await stealth(page).click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
  });

  test('movimento reduzido: instantâneo, e nada do painel anima', async ({ page, user: _ }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const id = await createCharacter(page, 'Still');
    await openBattle(page, id);
    await group(page, 'Dice');
    await expect(page.getByRole('radio', { name: /^Instant/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: /^Instant/ })).toBeDisabled();
    await page.getByRole('button', { name: 'd20, roll' }).click();
    await expect(page.getByTestId('roll-total')).toBeVisible();
    const animated = await page
      .getByTestId('roll-panel')
      .evaluate(
        (panel) =>
          panel
            .getAnimations({ subtree: true })
            .filter((a) => Number(a.effect?.getTiming().duration ?? 0) > 0.01).length,
      );
    expect(animated).toBe(0);
  });

  test('a escolha de como as rolagens aparecem fica guardada', async ({ page, user: _ }) => {
    const id = await createCharacter(page, 'Chooser');
    await openBattle(page, id);
    await group(page, 'Dice');
    await expect(page.getByRole('radio', { name: /^Quick/ })).toBeChecked();
    await page.getByRole('radio', { name: /^Instant/ }).check();
    await openBattle(page, id);
    await group(page, 'Dice');
    await expect(page.getByRole('radio', { name: /^Instant/ })).toBeChecked();
  });
});
