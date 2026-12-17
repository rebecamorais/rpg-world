import type { Page } from '@playwright/test';

import { characterUrl, createCharacter, expect, hydrated, test } from './support/fixtures';
import { adminClient } from './support/supabase';

// Pact Magic's slots apart from the ordinary ones (FICHA-5). At level 5 both books give two slots of
// level 3, back on a short or long rest (SRD 5.1 pp. 46-47, SRD 5.2.1 p. 71).

const KEY = 'class:warlock:pact-slots';
const HELLISH_REBUKE = 'dnd5e:srd-5.1:spell:hellish-rebuke';

async function sheetOf(page: Page, id: string) {
  const body = await (await page.request.get(`/api/characters/${id}`)).json();
  return (body.character ?? body) as {
    spellSlots?: Record<string, { max: number; used: number }>;
    resources?: Record<string, { used: number; hidden?: boolean }>;
    ac: number;
  };
}
const pactUsed = async (page: Page, id: string) => (await sheetOf(page, id)).resources?.[KEY]?.used;

async function update(page: Page, id: string, updates: object) {
  const res = await page.request.put(`/api/characters/${id}`, { data: { updates } });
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
      .insert({ character_id: id, spell_ref: HELLISH_REBUKE, is_prepared: true });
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
    expect(await pactUsed(page, id)).toBe(1);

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
  expect(after.resources?.[KEY]).toEqual({ used: 1 });
});
