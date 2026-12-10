import type { Locator, Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// UX pass of the sheet (#396): what matters is on the first screen, and reading never edits

const DRUID = {
  class: 'druid',
  race: 'gnome',
  edition: '2014',
  level: 9,
  hpMax: 60,
  hpCurrent: 41,
  spellcastingSystem: 'slots',
  spellSlots: { '1': { max: 4, used: 1 }, '2': { max: 3, used: 0 } },
};
const FIGHTER = { class: 'fighter', race: 'human', edition: '2024', level: 3, hpMax: 28 };

async function openSheet(page: Page, name: string, updates: object) {
  const id = await createCharacter(page, name);
  const saved = await page.request.put(`/api/characters/${id}`, { data: { updates } });
  expect(saved.ok()).toBe(true);
  await page.goto(characterUrl(id));
  return id;
}

/** The whole element is on screen before any scroll, above whatever is fixed at the bottom. */
async function expectOnFirstScreen(page: Page, target: Locator, bottomBar = 0) {
  await expect(target).toBeVisible();
  const box = (await target.boundingBox())!;
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height - bottomBar);
}

test.describe('no desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('os PV estão na primeira tela', async ({ page, user: _ }) => {
    await openSheet(page, 'Mirela', DRUID);
    await hydrated(page.getByRole('button', { name: 'Adjust HP' }));
    await expectOnFirstScreen(page, page.locator('#sheet-hp'));
  });

  test('com 0 PV os testes contra a morte vêm primeiro, e voltam a recolher com a cura', async ({
    page,
    user: _,
  }) => {
    await openSheet(page, 'Falling Fighter', { ...FIGHTER, hpCurrent: 0 });
    const mark = page.getByRole('button', { name: 'Death save success 1' });
    await expectOnFirstScreen(page, mark);

    await (await hydrated(page.getByRole('button', { name: 'Heal 1 HP' }))).click();

    await expect(mark).toBeHidden();
    await expect(page.getByRole('button', { name: 'Show death saves' })).toBeVisible();
  });

  test('a perícia só muda pela configuração do card', async ({ page, user: _ }) => {
    await openSheet(page, 'Careful Hero', FIGHTER);
    const edit = await hydrated(page.getByRole('button', { name: 'Edit skill proficiencies' }));
    await page.getByTestId('skill-STEALTH').click();
    await expect(page.getByText('Unsaved changes')).toHaveCount(0);

    await edit.click();
    await page.getByRole('button', { name: 'No proficiency in Stealth' }).click();
    await page.getByRole('button', { name: 'Done' }).click();

    await expect(page.getByText('Proficient in Stealth')).toBeVisible();
    await expect(page.getByText('Unsaved changes').first()).toBeVisible();
  });
});

test.describe('no celular', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  const TAB_BAR = 57;

  test('PV e espaços de magia estão perto do topo, com a conta escrita', async ({
    page,
    user: _,
  }) => {
    await openSheet(page, 'Mirela', DRUID);
    await expectOnFirstScreen(page, page.getByText('41 / 60').first(), TAB_BAR);
    await expect(page.getByText('3 of 4')).toBeVisible();
    const slots = (await page.locator('#sheet-spell-slots').boundingBox())!;
    expect(slots.y).toBeLessThanOrEqual(1_000);
  });

  test('com 0 PV os testes contra a morte cabem na primeira tela', async ({ page, user: _ }) => {
    await openSheet(page, 'Falling Fighter', { ...FIGHTER, hpCurrent: 0 });
    await expectOnFirstScreen(
      page,
      page.getByRole('button', { name: 'Death save failure 3' }),
      TAB_BAR,
    );
  });
});

// Healing from 0 HP with the "+" of the hit points card: people tap it again and again, so it can't
// move under the finger
for (const [screen, viewport] of Object.entries({
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  celular: { width: 390, height: 844 },
})) {
  test.describe(`curar de 0 PV no ${screen}`, () => {
    test.use({ viewport, hasTouch: screen !== 'desktop' });

    test('o "+" não sai do lugar, e os testes contra a morte continuam acessíveis', async ({
      page,
      user: _,
    }) => {
      await openSheet(page, 'Getting Up', { ...FIGHTER, hpCurrent: 0 });
      const heal = await hydrated(page.getByRole('button', { name: 'Heal 1 HP' }));
      await expect(page.getByRole('button', { name: 'Death save success 1' })).toBeVisible();
      await expect(page.locator('#sheet-resources')).toBeVisible();
      await heal.scrollIntoViewIfNeeded();
      const top = async () => (await heal.boundingBox())!.y;
      const scroll = () => page.evaluate(() => window.scrollY);
      const before = { top: await top(), scroll: await scroll() };

      for (const hp of ['1', '2', '3']) {
        await heal.click();
        await expect(page.getByLabel('Hit points', { exact: true })).toHaveValue(hp);
        expect(Math.abs((await top()) - before.top)).toBeLessThan(1);
        expect(await scroll()).toBe(before.scroll);
      }
      // Desktop: folded at once, beside the hit points. One column: open where it was, until hidden
      const mark = page.getByRole('button', { name: 'Death save success 1' });
      const toggle = page.getByRole('button', { name: /^(Show|Hide) death saves$/ });
      await expect(mark).toBeVisible({ visible: screen !== 'desktop' });
      await toggle.click();
      await expect(mark).toBeVisible({ visible: screen === 'desktop' });
    });
  });
}
