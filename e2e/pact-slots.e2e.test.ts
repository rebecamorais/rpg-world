import type { Browser, Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { adminClient } from './support/supabase';

// Pact Magic's slots apart from the ordinary ones (FICHA-5). At level 5 both books give two slots of
// level 3, back on a short or long rest (SRD 5.1 pp. 46-47, SRD 5.2.1 p. 71).

const KEY = 'class:warlock:pact-slots';
const HELLISH_REBUKE = 'dnd5e:srd-5.1:spell:hellish-rebuke';

async function sheetOf(page: Page, id: string) {
  const body = await (await page.request.get(`/api/characters/${id}`)).json();
  return (body.character ?? body) as {
    revision: number;
    spellSlots?: Record<string, { max: number; used: number }>;
    resources?: Record<string, { used: number; hidden?: boolean }>;
    ac: number;
  };
}
const pactUsed = async (page: Page, id: string) => (await sheetOf(page, id)).resources?.[KEY]?.used;

/** As the Save button: with the revision, so it may add a level of slots. */
async function update(page: Page, id: string, updates: object) {
  const { revision } = await sheetOf(page, id);
  const res = await page.request.put(`/api/characters/${id}`, { data: { updates, revision } });
  expect(res.ok()).toBe(true);
}

/** A Warlock from before: everything in the ordinary slots, no pact state. */
async function oldWarlock(page: Page): Promise<string> {
  const id = await createCharacter(page, 'Old Warlock');
  await update(page, id, {
    class: 'warlock',
    edition: '2014',
    level: 5,
    spellcastingSystem: 'slots',
    spellSlots: { '1': { max: 4, used: 1 }, '3': { max: 2, used: 1 } },
  });
  return id;
}

const slots = (page: Page) => page.locator('#sheet-spell-slots');
const invite = (page: Page) => page.getByRole('region', { name: 'Separate your pact slots?' });

for (const edition of ['2014', '2024'] as const) {
  test(`bruxo novo em ${edition}: gasta, vê na Batalha sem gastar, e o descanso curto devolve`, async ({
    page,
    user: _,
  }) => {
    const created = await page.request.post('/api/characters', {
      data: { name: 'New Warlock', class: 'warlock', edition },
    });
    expect(created.status()).toBe(201);
    const { id } = await created.json();
    await update(page, id, { level: 5, spellSlots: { '1': { max: 4, used: 1 } } });
    const learned = await adminClient()
      .from('character_spells')
      .insert(
        [
          HELLISH_REBUKE,
          `dnd5e:${edition === '2014' ? 'srd-5.1' : 'srd-5.2'}:spell:eldritch-blast`,
        ].map((spell_ref) => ({ character_id: id, spell_ref, is_prepared: true })),
      );
    expect(learned.error).toBeNull();

    await page.goto(characterUrl(id));
    await expect(slots(page).getByText('Pact · Lv 3')).toBeVisible();
    await expect(invite(page)).toHaveCount(0);
    await (
      await hydrated(page.getByRole('button', { name: 'Level 3 pact slot 1, available' }))
    ).click();
    await expect(page.getByRole('button', { name: 'Level 3 pact slot 2, spent' })).toBeVisible();
    await expect.poll(() => pactUsed(page, id)).toBe(1);

    await page.goto(characterUrl(id, '/spells'));
    await expect(page.getByText('Pact slots: 1 of 2 left.', { exact: false })).toBeVisible();

    await page.goto(characterUrl(id, '/battle'));
    await hydrated(page.getByRole('button', { name: /^Initiative / }));
    await page.getByRole('tab', { name: 'Spells', exact: true }).click();
    const spells = page.getByTestId('battle-spells');
    await expect(spells.getByText('Pact slot, cast at level 3: 1 of 2 left')).toBeVisible();
    await expect(spells.getByText('3 of 4 slots left')).toBeVisible();
    // Rolling a spell attack spends no slot (R400)
    const rolled = page.waitForResponse(
      (r) => r.url().endsWith('/api/rolls') && r.request().method() === 'POST',
    );
    await spells
      .getByRole('listitem')
      .filter({ hasText: 'Eldritch Blast' })
      .getByRole('button', { name: /^Spell attack / })
      .click();
    expect((await rolled).status()).toBe(200);
    const after = await sheetOf(page, id);
    expect(after.resources?.[KEY]).toEqual({ used: 1 });
    expect(after.spellSlots).toEqual({ '1': { max: 4, used: 1 } });

    await page.goto(characterUrl(id));
    await (await hydrated(page.getByRole('button', { name: 'Short rest' }))).click();
    const checklist = page.getByRole('complementary', { name: /^Short rest/ });
    await checklist.getByRole('button', { name: 'Recover' }).click();
    await expect(checklist.getByRole('checkbox', { name: 'Pact slots return' })).toBeChecked();
    await expect.poll(() => pactUsed(page, id)).toBe(0);
    // The ordinary ones wait for the long rest
    expect((await sheetOf(page, id)).spellSlots).toEqual({ '1': { max: 4, used: 1 } });

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: 'Level 3 pact slot 2, spent' })).toBeVisible();
    await expect.poll(() => pactUsed(page, id)).toBe(1);
  });
}

test('bruxo de antes: aceita o convite, gasta, desfaz, e a ficha volta com os usados de agora', async ({
  page,
  user: _,
}) => {
  const id = await oldWarlock(page);
  const before = await sheetOf(page, id);
  await page.goto(characterUrl(id));

  // Opening changes nothing
  await hydrated(page.getByRole('button', { name: 'Separate pact slots' }));
  await expect(slots(page).getByText('Pact · Lv 3')).toHaveCount(0);
  expect((await sheetOf(page, id)).spellSlots).toEqual(before.spellSlots);

  await page.getByRole('button', { name: 'Separate pact slots' }).click();
  await expect(slots(page).getByText('Pact · Lv 3')).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
  await expect.poll(() => pactUsed(page, id)).toBe(1);
  expect((await sheetOf(page, id)).spellSlots).toEqual({ '1': { max: 4, used: 1 } });

  await page.getByRole('button', { name: 'Level 3 pact slot 1, available' }).click();
  await expect.poll(() => pactUsed(page, id)).toBe(2);

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(slots(page).getByText('Pact · Lv 3')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Level 3 slot 1, spent' })).toBeVisible();
  await expect
    .poll(async () => (await sheetOf(page, id)).spellSlots)
    .toEqual({ '1': { max: 4, used: 1 }, '3': { max: 2, used: 2 } });

  // Answered: it doesn't ask again, and the settings still offer it
  await page.reload();
  await (await hydrated(page.getByRole('button', { name: 'Configure magic system' }))).click();
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Separate pact slots' }),
  ).toBeVisible();
  await expect(invite(page)).toHaveCount(0);
});

test('depois de separar, a próxima edição da ficha salva sem conflito', async ({
  page,
  user: _,
}) => {
  const id = await oldWarlock(page);
  await page.goto(characterUrl(id));
  await (await hydrated(page.getByRole('button', { name: 'Separate pact slots' }))).click();
  await expect.poll(() => pactUsed(page, id)).toBe(1);
  // The focus went to the pact slots, not to the top of the page
  await expect(page.getByRole('button', { name: 'Level 3 pact slot 1, available' })).toBeFocused();

  await page.getByRole('textbox', { name: 'AC', exact: true }).fill('17');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.getByText('Unsaved changes')).toHaveCount(0);
  const after = await sheetOf(page, id);
  expect(after.ac).toBe(17);
  expect(after.resources?.[KEY]).toEqual({ used: 1, hidden: false });
});

test('o primeiro pedido falha: nada muda, e "Tentar de novo" separa tudo de uma vez', async ({
  page,
  user: _,
}) => {
  const id = await oldWarlock(page);
  const before = await sheetOf(page, id);
  await page.goto(characterUrl(id));
  const accept = await hydrated(page.getByRole('button', { name: 'Separate pact slots' }));
  // Only the first PUT fails: the move reads the sheet first, through the same URL
  let failed = false;
  await page.route(`**/api/characters/${id}`, (route) => {
    if (failed || route.request().method() !== 'PUT') return route.fallback();
    failed = true;
    return route.fulfill({ status: 500 });
  });
  await accept.click();

  const retry = page.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  // The keyboard is where it was
  await expect(accept).toBeFocused();
  await expect(slots(page).getByText('Pact · Lv 3')).toHaveCount(0);
  expect(await sheetOf(page, id)).toEqual(before);

  // A slot spent before trying again is part of what it moves
  await page.getByRole('button', { name: 'Level 3 slot 1, available' }).click();
  await expect
    .poll(async () => (await sheetOf(page, id)).spellSlots?.['3'])
    .toEqual({ max: 2, used: 2 });
  await retry.click();
  await expect(slots(page).getByText('Pact · Lv 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Level 3 slot 1, spent' })).toHaveCount(0);
  const after = await sheetOf(page, id);
  expect(after.spellSlots).toEqual({ '1': { max: 4, used: 1 } });
  expect(after.resources?.[KEY]).toEqual({ used: 2, hidden: false });
});

/** Two devices on the same sheet; the first separates the pact slots, the second still shows them together. */
async function separatedElsewhere(page: Page, browser: Browser) {
  const id = await oldWarlock(page);
  const context = await browser.newContext({ storageState: await page.context().storageState() });
  const phone = await context.newPage();
  for (const tab of [page, phone]) {
    await tab.goto(characterUrl(id));
    await hydrated(tab.getByRole('button', { name: 'Separate pact slots' }));
  }
  await page.getByRole('button', { name: 'Separate pact slots' }).click();
  await page.getByRole('button', { name: 'Level 3 pact slot 1, available' }).click();
  await expect.poll(() => pactUsed(page, id)).toBe(2);

  return { id, phone, context };
}

test('segundo aparelho com a ficha velha: um espaço comum gasto entra, e a tela se atualiza com aviso', async ({
  page,
  browser,
  user: _,
}) => {
  const { id, phone, context } = await separatedElsewhere(page, browser);
  await phone.getByRole('button', { name: 'Level 1 slot 1, available' }).click();
  await expect
    .poll(async () => (await sheetOf(page, id)).spellSlots)
    .toEqual({ '1': { max: 4, used: 2 } });

  await expect(phone.getByText(/^This sheet changed on another device/)).toBeVisible();
  await expect(slots(phone).getByText('Pact · Lv 3')).toBeVisible();
  await expect(invite(phone)).toHaveCount(0);
  expect((await sheetOf(page, id)).resources?.[KEY]).toEqual({ used: 2, hidden: false });
  await context.close();
});

test('segundo aparelho com a ficha velha: responder ao convite não troca a resposta já dada', async ({
  page,
  browser,
  user: _,
}) => {
  const { id, phone, context } = await separatedElsewhere(page, browser);
  await phone.getByRole('button', { name: 'Keep as it is' }).click();
  await expect(phone.getByRole('alert').filter({ hasText: 'This sheet changed' })).toBeVisible();
  const reload = phone.getByRole('button', { name: 'Reload' });
  await expect(reload).toBeFocused();
  expect((await sheetOf(page, id)).resources?.[KEY]).toEqual({ used: 2, hidden: false });

  await reload.click();
  await expect(slots(phone).getByText('Pact · Lv 3')).toBeVisible();
  await expect(invite(phone)).toHaveCount(0);
  await expect(phone.getByRole('button', { name: 'Level 3 pact slot 2, spent' })).toBeVisible();
  await context.close();
});
