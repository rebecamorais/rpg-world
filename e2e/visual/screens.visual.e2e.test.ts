import type { Page } from '@playwright/test';

import { BASE_URL } from '../support/env';
import {
  characterUrl,
  createCharacter,
  createEnemySheet,
  createParty,
  expect,
  partyUrl,
  test,
} from '../support/fixtures';
import { SPELLS } from '../support/global-setup';
import { equip, packBackpack } from '../support/inventory';
import { fillRollHistory } from '../support/roll-history';

/**
 * Visual baselines of the main screens, desktop and phone (`npm run test:visual`).
 * Not part of `test:e2e`: font rendering differs between machines, so the baselines are
 * compared on the machine that made them. Update them on purpose with `-- --update-snapshots`
 * and commit the new images, so the PR shows the visual diff.
 */

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  // Filling fields scrolls the page to reach them, and where it stops varies: the sidebar is
  // sticky, so on a scrolled page the full-page shot draws it lower. Always shoot from the top
  await page.evaluate(() => window.scrollTo(0, 0));
  // Turnstile draws a third-party widget (in a shadow root) that may or may not have loaded by
  // now. Its slot keeps the same reserved height either way, so making it transparent makes the
  // screen the same in both cases.
  await page.addStyleTag({ content: '[data-turnstile] { opacity: 0 !important; }' });
  // A toast from the step before (an item added, a profile saved) may still be on screen or
  // already gone, depending on timing. The screens are what is compared, not the toasts.
  await page.addStyleTag({ content: '[data-sonner-toaster] { display: none !important; }' });
  // Client data (profile, character) and image decoding settle
  await page.waitForTimeout(800);
}

async function snap(page: Page, name: string, mask: ReturnType<Page['locator']>[] = []) {
  await settle(page);
  // No screen may scroll sideways: it hides content and breaks fixed controls on phones
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${name} scrolls horizontally`).toBe(0);
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, mask });
}

/** A fixed answer of the roll route, so the result's image never depends on the dice. */
const FIXED_ROLL = {
  rollId: 'visual-roll',
  actorId: 'visual',
  characterId: null,
  target: 'self',
  hidden: false,
  what: 'skill:stealth',
  type: 'check',
  mode: 'advantage',
  parts: [
    {
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [6, 15],
      subtotal: 15,
      principal: { kept: 1, natural: 15 },
    },
    { kind: 'tag', sign: 1, tag: 'DEX', label: 'attributes.DEX', value: 2 },
  ],
  markers: { natural20: false, natural1: false, critical: false },
  total: 17,
  displayTotal: 17,
  warnings: [{ code: 'remarkable-athlete-advantage' }],
  published: false,
};

/** The Battle tab with an equipped dagger, then its result panel (`sheet-battle`, `sheet-battle-result`). */
async function battleShots(page: Page, id: string, suffix = '') {
  await packBackpack(page, id, [{ id: 'dagger', quantity: 1 }]);
  await equip(page, id, 'dagger');
  await page.route('**/api/rolls', (route) => route.fulfill({ json: FIXED_ROLL }));
  await page.goto(characterUrl(id, '/battle'));
  await expect(page.getByText('Dagger (melee)')).toBeVisible();
  await snap(page, `sheet-battle${suffix}`);
  await page.getByRole('tab', { name: 'Checks' }).click();
  await page.getByRole('radio', { name: 'Advantage', exact: true }).check();
  await page.getByRole('button', { name: /^Stealth .* with advantage$/ }).click();
  await expect(page.getByTestId('roll-total')).toHaveText('17');
  await snap(page, `sheet-battle-result${suffix}`, [page.getByTestId('roll-time')]);
  // Each kind of roll with its color: a sheet on a phone, beside the buttons on a desktop.
  // The same times of day on every run: the mask over each time is as wide as its digits, so with
  // the hour of the run the shot changed with it.
  await fillRollHistory(page, 0, { steadyTimes: true });
  const open = page.getByTestId('roll-panel').getByRole('button', { name: 'History' });
  if (await open.isVisible()) await open.click();
  await expect(page.getByTestId('roll-history').getByRole('listitem')).toHaveCount(8);
  await settle(page);
  // Only the window: a full-page shot goes on past the sheet and its overlay
  await expect(page).toHaveScreenshot(`sheet-battle-history${suffix}.png`, {
    mask: [page.getByTestId('roll-time')],
  });
}

/** The GM's Rolls tab with a hidden roll on screen, the server's answer fixed. */
async function gmRollsShot(page: Page, suffix = '') {
  const { id } = await createParty(page, 'Mesa dos Dados');
  await page.route('**/api/rolls', (route) =>
    route.fulfill({
      json: {
        rollId: 'visual-gm',
        actorId: 'gm',
        characterId: null,
        target: `party:${id}`,
        hidden: true,
        published: false,
        receipt: { token: 'visual', until: Date.now() + 3_600_000 },
        what: 'free:1d20',
        type: 'free',
        mode: 'normal',
        parts: [{ kind: 'dice', sign: 1, count: 1, faces: 20, rolls: [14], subtotal: 14 }],
        total: 14,
        displayTotal: 14,
        warnings: [],
      },
    }),
  );
  await page.goto(partyUrl(id, '/rolls'));
  await page.getByRole('checkbox', { name: /^Hidden/ }).check();
  await page.getByRole('button', { name: /^d20, roll/ }).click();
  await expect(page.getByRole('button', { name: /^Reveal the total/ })).toBeVisible();
  await snap(page, `party-rolls${suffix}`, [page.getByTestId('roll-time')]);
}

async function heroCharacter(page: Page): Promise<string> {
  const id = await createCharacter(page, 'Arani the Bold');
  const res = await page.request.put(`/api/characters/${id}`, {
    data: {
      updates: {
        class: 'Wizard',
        race: 'High Elf',
        background: 'Sage',
        alignment: 'Neutral Good',
        level: 5,
        xp: 7200,
        accentColor: '#6d28d9',
        ac: 13,
        initiative: 2,
        hpMax: 32,
        hpCurrent: 24,
        hpTemp: 5,
        attributes: { STR: 8, DEX: 14, CON: 13, INT: 18, WIS: 12, CHA: 10 },
        savingThrowProficiencies: { INT: true, WIS: true },
        skills: { ARCANA: { isProficient: true }, HISTORY: { isProficient: true } },
        spellcastingSystem: 'slots',
        spellSlots: {
          '1': { max: 4, used: 1 },
          '2': { max: 3, used: 0 },
          '3': { max: 2, used: 2 },
        },
      },
    },
  });
  expect(res.ok(), `PUT character failed with ${res.status()}`).toBe(true);

  const lore = await page.request.put(`/api/characters/${id}/lore`, {
    data: {
      age: '142',
      eyes: 'Silver',
      backstory: 'Raised among the archives of Candlekeep, Arani left to find a lost spellbook.',
      ideals: 'Knowledge is the path to power and self-improvement.',
    },
  });
  expect(lore.ok(), `PUT lore failed with ${lore.status()}`).toBe(true);

  for (const spell of Object.values(SPELLS)) {
    const learn = await page.request.post(`/api/characters/${id}/spells`, {
      data: { id: spell.id, action: 'learn' },
    });
    expect(learn.ok()).toBe(true);
  }
  const prepare = await page.request.post(`/api/characters/${id}/spells`, {
    data: { id: SPELLS.shield.id, action: 'prepare' },
  });
  expect(prepare.ok()).toBe(true);
  return id;
}

test.describe('telas públicas', () => {
  for (const [name, path] of [
    ['home', '/'],
    ['features', '/features'],
    ['login', '/login'],
    ['register', '/register'],
  ] as const) {
    test(name, async ({ page }) => {
      await page.goto(path);
      await page.getByRole('heading').first().waitFor();
      await snap(page, name);
    });
  }
});

test.describe('telas logadas', () => {
  test.beforeEach(async ({ page, user: _ }, testInfo) => {
    // Fixed username so the sidebar looks the same on every run (the DB is reset per run)
    const res = await page.request.patch('/api/profile', {
      data: {
        username: `${testInfo.project.name}_${testInfo.title}`.replace(/\W+/g, '_').slice(0, 30),
      },
    });
    expect(res.ok(), `PATCH profile failed with ${res.status()}`).toBe(true);
  });

  test('lista vazia', async ({ page, user: _ }) => {
    await page.goto('/characters');
    await page.getByRole('link', { name: 'Create first character' }).waitFor();
    await snap(page, 'characters-empty');
  });

  test('lista, ficha, lore, magias e perfil', async ({ page, user }) => {
    const id = await heroCharacter(page);
    await createCharacter(page, 'Borin Ironfist');

    await page.goto('/characters');
    await expect(page.getByText('Borin Ironfist')).toBeVisible();
    await snap(page, 'characters');

    await page.goto(characterUrl(id));
    await expect(page.getByRole('heading', { name: 'Arani the Bold' })).toBeVisible();
    await snap(page, 'sheet-status');

    await page.goto(characterUrl(id, '/lore'));
    await expect(page.getByText(/Candlekeep/).first()).toBeVisible();
    await snap(page, 'sheet-lore');

    await page.goto(characterUrl(id, '/spells'));
    await expect(page.getByText(SPELLS.light.name).first()).toBeVisible();
    await snap(page, 'sheet-spells');

    await page.getByRole('button', { name: /Expand Fireball/ }).click();
    await snap(page, 'sheet-spells-open');
    // On the header: the open card's chips cover the middle of the toggle
    await page
      .getByRole('button', { name: /Collapse Fireball/ })
      .click({ position: { x: 40, y: 24 } });
    await expect(page.getByRole('button', { name: /Expand Fireball/ })).toBeVisible();

    await page.getByRole('button', { name: 'Add Spell' }).click();
    const catalog = page.getByRole('dialog', { name: 'Add Spell' });
    // The first page of the official catalog
    await expect(catalog.getByRole('article')).toHaveCount(12);
    await snap(page, 'spells-search');
    await page.keyboard.press('Escape');

    await page.goto(characterUrl(id, '/inventory'));
    await page.getByRole('button', { name: 'Add item' }).click();
    for (const name of ['Rope', 'Torch']) {
      const catalog = page.getByRole('dialog', { name: 'Add item' });
      await catalog.getByRole('searchbox', { name: 'Search items' }).fill(name);
      await catalog.getByRole('button', { name: `Add ${name}`, exact: true }).click();
      await expect(page.getByLabel(`Quantity of ${name}`)).toBeVisible();
      if (name === 'Rope') await page.getByRole('button', { name: 'Add item' }).click();
    }
    await page.getByLabel('Gold pieces').fill('42');
    await page.getByLabel('Silver pieces').fill('7');
    await page.getByLabel('Silver pieces').blur();
    await page.getByLabel('Gold pieces').blur();
    await expect(page.getByLabel('Gold pieces')).toHaveValue('42');
    await snap(page, 'sheet-inventory');

    await page.goto('/settings/profile');
    await page.getByRole('main').first().waitFor();
    await snap(page, 'profile', [page.getByText(user.email)]);
  });

  // Lower case: the title is the username, and a username takes no capitals
  test('aba batalha', async ({ page, user: _ }) => {
    await battleShots(page, await heroCharacter(page));
    await gmRollsShot(page);
  });
});

test.describe('tema claro', () => {
  // The inline script reads the cookie before paint, so the page never renders dark first
  test.beforeEach(async ({ context }) => {
    await context.addCookies([{ name: 'theme', value: 'light', url: BASE_URL }]);
  });

  // The phase 4 fixes reworked these public pages: their light tones need their own shots
  for (const [name, path] of [
    ['home', '/'],
    ['features', '/features'],
    ['login', '/login'],
    ['register', '/register'],
  ] as const) {
    test(name, async ({ page }) => {
      await page.goto(path);
      await page.getByRole('heading').first().waitFor();
      await snap(page, `${name}-light`);
    });
  }

  test('ficha e combate', async ({ page, user }, testInfo) => {
    const res = await page.request.patch('/api/profile', {
      data: {
        username: `${testInfo.project.name}_light`.replace(/\W+/g, '_').slice(0, 30),
      },
    });
    expect(res.ok(), `PATCH profile failed with ${res.status()}`).toBe(true);

    const id = await heroCharacter(page);
    await page.goto(characterUrl(id));
    await expect(page.getByRole('heading', { name: 'Arani the Bold' })).toBeVisible();
    await snap(page, 'sheet-status-light');

    // The spell cards wear the Grimoire (emblems, effects): their light tones need their own shots
    await page.goto(characterUrl(id, '/spells'));
    // By the heading: the hidden "Use light theme" text would match the spell's name first
    await expect(page.getByRole('heading', { name: SPELLS.light.name, exact: true })).toBeVisible();
    await snap(page, 'sheet-spells-light');
    await page.getByRole('button', { name: /Expand Fireball/ }).click();
    await snap(page, 'sheet-spells-open-light');
    await page
      .getByRole('button', { name: /Collapse Fireball/ })
      .click({ position: { x: 40, y: 24 } });
    await expect(page.getByRole('button', { name: /Expand Fireball/ })).toBeVisible();
    await page.getByRole('button', { name: 'Add Spell' }).click();
    const catalog = page.getByRole('dialog', { name: 'Add Spell' });
    await expect(catalog.getByRole('article')).toHaveCount(12);
    await snap(page, 'spells-search-light');
    await page.keyboard.press('Escape');

    // The phase 3 fixes changed these (Lore fields, the character's fill tone, the Account card)
    await page.goto(characterUrl(id, '/lore'));
    await expect(page.getByText(/Candlekeep/).first()).toBeVisible();
    await snap(page, 'sheet-lore-light');
    await page.goto(characterUrl(id, '/inventory'));
    await expect(page.getByLabel('Gold pieces')).toBeVisible();
    await snap(page, 'sheet-inventory-light');
    await page.goto('/characters');
    await expect(page.getByText('Arani the Bold')).toBeVisible();
    await snap(page, 'characters-light');
    await page.goto('/settings/profile');
    await page.getByRole('main').first().waitFor();
    await snap(page, 'profile-light', [page.getByText(user.email)]);

    const { id: partyId } = await createParty(page, 'Mesa do Tema');
    const goblinId = await createEnemySheet(page, 'Goblin', 7);
    const base = `/api/parties/${partyId}/encounter`;
    expect((await page.request.post(base)).status()).toBe(201);
    await page.request.post(`${base}/participants`, { data: { characterId: goblinId, count: 2 } });
    expect((await page.request.post(`${base}/start`)).status()).toBe(204);

    await page.goto(partyUrl(partyId, '/combat'));
    await expect(
      page.getByRole('list', { name: 'Combat order' }).getByRole('listitem'),
    ).toHaveCount(2);
    await snap(page, 'combat-light');
  });

  test('aba batalha', async ({ page, user: _ }, testInfo) => {
    // Fixed username so the sidebar looks the same on every run
    const res = await page.request.patch('/api/profile', {
      data: { username: `${testInfo.project.name}_light_battle`.replace(/\W+/g, '_') },
    });
    expect(res.ok(), `PATCH profile failed with ${res.status()}`).toBe(true);
    await battleShots(page, await heroCharacter(page), '-light');
    await gmRollsShot(page, '-light');
  });
});
