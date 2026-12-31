import type { Page } from '@playwright/test';

import { violations } from './support/axe';
import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';

// MULTI-D1: the level in each class. Until the player sets them apart, the first class counts for
// every level; after, the sheet and the server's rolls follow each one.

/**
 * Whether the server still raises this character's low Stealth dice (Reliable Talent, Rogue 11).
 * The answer names the rule only on a die below 10: with disadvantage, ten rolls all miss one
 * about six times in a million.
 */
const raisesLowDice = async (page: Page, characterId: string) => {
  const answers = await Promise.all(
    Array.from({ length: 10 }, async () => {
      const res = await page.request.post('/api/rolls', {
        data: { characterId, target: 'self', what: 'skill:stealth', mode: 'disadvantage' },
      });
      expect(res.ok()).toBe(true);
      return res.text();
    }),
  );
  return answers.some((answer) => answer.includes('reliable-talent'));
};

test('Ladino/Mago: separar os níveis tira o Talento Confiável que o Ladino 1 não tem, e juntar devolve', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Two Trades');
  const url = `/api/characters/${id}`;
  const updates = {
    class: 'Ladino/Mago',
    level: 11,
    edition: '2014',
    skills: { STEALTH: { isProficient: true } },
  };
  expect((await page.request.put(url, { data: { updates } })).ok()).toBe(true);
  expect(await raisesLowDice(page, id)).toBe(true);

  await page.goto(characterUrl(id));
  await expect(
    page.getByText('Class features count as if all 11 levels were Rogue.'),
  ).toBeVisible();
  await (await hydrated(page.getByRole('button', { name: 'Separate levels' }))).click();
  const dialog = page.getByRole('dialog', { name: 'Levels by class' });
  await dialog.getByLabel('Level in Rogue').fill('1');
  await dialog.getByLabel('Level in Wizard').fill('10');
  await expect(dialog.getByText('Total level: 11')).toBeVisible();
  expect(await violations(page, { include: '[role="dialog"]' })).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('dialog.png') });
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Character saved successfully!')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Rogue 1 / Wizard 10 · Level 11')).toBeVisible();
  expect(await (await page.request.get(url)).json()).toMatchObject({
    level: 11,
    classLevels: [
      { classId: 'rogue', level: 1 },
      { classId: 'wizard', level: 10 },
    ],
  });
  expect(await raisesLowDice(page, id)).toBe(false);

  await (await hydrated(page.getByRole('button', { name: 'Edit', exact: true }))).click();
  await page.getByRole('button', { name: 'Edit levels' }).click();
  await page.getByRole('button', { name: 'Join levels' }).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('More than one class')).toBeVisible();
  await expect
    .poll(async () => (await (await page.request.get(url)).json()).classLevels)
    .toBeUndefined();
  expect(await raisesLowDice(page, id)).toBe(true);
});

test('Guerreiro/Ladino: dados de vida por tipo e as proficiências da segunda classe', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Two Dice');
  const url = `/api/characters/${id}`;
  const updates = {
    class: 'Guerreiro/Ladino',
    level: 8,
    edition: '2014',
    classLevels: [
      { classId: 'fighter', level: 5 },
      { classId: 'rogue', level: 3 },
    ],
  };
  expect((await page.request.put(url, { data: { updates } })).ok()).toBe(true);
  const spentByDie = async () => (await (await page.request.get(url)).json()).hitDice;

  await page.goto(characterUrl(id));
  const d8 = await hydrated(page.getByLabel('d8 hit dice remaining'));
  await expect(d8).toHaveValue('3');
  await expect(page.getByLabel('d10 hit dice remaining')).toHaveValue('5');
  await d8.fill('1');
  await d8.blur();
  await expect.poll(spentByDie).toMatchObject({ spent: 2, spentByDie: { d10: 0, d8: 2 } });
  await page.reload();
  await expect(page.getByLabel('d8 hit dice remaining')).toHaveValue('1');
  await expect(page.getByLabel('d10 hit dice remaining')).toHaveValue('5');
  expect(await violations(page, { include: '[data-testid="combat-stats"]' })).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('hit-dice.png') });

  await (await hydrated(page.getByRole('button', { name: 'Short rest' }))).click();
  await expect(page.getByText(/d10.*5 left/)).toBeVisible();
  await expect(page.getByText(/d8.*1 left/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('short-rest.png') });
  // Each "go" lands on its own die, so typing there never spends the other one
  await page.getByRole('button', { name: /^go.*d8/ }).click();
  await expect(page.getByLabel('d8 hit dice remaining')).toBeFocused();
  await page.keyboard.press('Escape');
  for (const [name, width] of [
    ['mobile', 390],
    ['small-mobile', 320],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByLabel('d8 hit dice remaining').scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath(`hit-dice-${name}.png`) });
  }
});

// Pact Magic goes by the Warlock level once the levels are apart. A level 5 Warlock has two slots of
// level 3, back on a short rest (SRD 5.1 pp. 46-47).
test('Guerreiro/Bruxo: a linha de pacto fica ao separar os níveis, e o descanso curto a devolve', async ({
  page,
  user: _,
}) => {
  const KEY = 'class:warlock:pact-slots';
  const id = await createCharacter(page, 'Pact and Steel');
  const url = `/api/characters/${id}`;
  const sheetNow = async () => (await page.request.get(url)).json();
  const updates = {
    class: 'warlock',
    edition: '2014',
    level: 5,
    spellcastingSystem: 'slots',
    spellSlots: { '1': { max: 4, used: 1 } },
    resources: { [KEY]: { used: 1 } },
  };
  const { revision } = await sheetNow();
  expect((await page.request.put(url, { data: { updates, revision } })).ok()).toBe(true);
  // The class text names two, and the levels aren't apart yet: the pact row waits for them
  expect(
    (
      await page.request.put(url, { data: { updates: { class: 'Guerreiro/Bruxo', level: 10 } } })
    ).ok(),
  ).toBe(true);

  await page.goto(characterUrl(id));
  const slots = page.locator('#sheet-spell-slots');
  await (await hydrated(page.getByRole('button', { name: 'Separate levels' }))).click();
  const dialog = page.getByRole('dialog', { name: 'Levels by class' });
  await dialog.getByLabel('Level in Fighter').fill('5');
  await dialog.getByLabel('Level in Warlock').fill('5');
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Character saved successfully!')).toBeVisible();

  await page.reload();
  await expect(slots.getByText('Pact · Lv 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Level 3 pact slot 2, spent' })).toBeVisible();
  await (
    await hydrated(page.getByRole('button', { name: 'Level 3 pact slot 1, available' }))
  ).click();
  await expect.poll(async () => (await sheetNow()).resources?.[KEY]?.used).toBe(2);

  await page.getByRole('button', { name: 'Short rest' }).click();
  const checklist = page.getByRole('complementary', { name: /^Short rest/ });
  await checklist.getByRole('button', { name: 'Recover' }).click();
  await expect.poll(async () => (await sheetNow()).resources?.[KEY]?.used).toBe(0);
  expect((await sheetNow()).spellSlots).toEqual({ '1': { max: 4, used: 1 } });
});

test('Guerreiro: o botão da ficha adiciona a segunda e a terceira classe', async ({
  page,
  user: _,
}) => {
  const id = await createCharacter(page, 'Three Trades');
  const url = `/api/characters/${id}`;
  const updates = { class: 'fighter', level: 3, edition: '2014' };
  expect((await page.request.put(url, { data: { updates } })).ok()).toBe(true);

  await page.goto(characterUrl(id));
  await (await hydrated(page.getByRole('button', { name: 'Edit', exact: true }))).click();
  await page.getByRole('button', { name: 'Add class' }).click();
  const dialog = page.getByRole('dialog', { name: 'Levels by class' });
  await expect(dialog.getByLabel('Level in Fighter')).toHaveValue('3');
  await dialog.getByRole('combobox', { name: 'Class 2' }).click();
  await page.getByRole('option', { name: 'Rogue' }).click();
  await dialog.getByRole('button', { name: 'Add class' }).click();
  await dialog.getByRole('combobox', { name: 'Class 3' }).click();
  await page.getByRole('option', { name: 'Wizard' }).click();
  await dialog.getByLabel('Level in Wizard').fill('5');
  await expect(dialog.getByText('Total level: 9')).toBeVisible();
  expect(await violations(page, { include: '[role="dialog"]' })).toEqual([]);
  await page.screenshot({ path: test.info().outputPath('three-classes.png') });
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Character saved successfully!')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Fighter 3 / Rogue 1 / Wizard 5 · Level 9')).toBeVisible();
  for (const [die, left] of [
    ['d10', '3'],
    ['d8', '1'],
    ['d6', '5'],
  ])
    await expect(page.getByLabel(`${die} hit dice remaining`)).toHaveValue(left);
  expect(await (await page.request.get(url)).json()).toMatchObject({
    level: 9,
    classLevels: [
      { classId: 'fighter', level: 3 },
      { classId: 'rogue', level: 1 },
      { classId: 'wizard', level: 5 },
    ],
  });
});
