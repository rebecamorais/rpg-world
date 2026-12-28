import type { Locator, Page } from '@playwright/test';

import {
  bring,
  characterUrl,
  createCharacter,
  createParty,
  expect,
  hydrated,
  joinParty,
  person,
  test,
} from './support/fixtures';
import { adminClient } from './support/supabase';

/*
 * Homebrew spells (docs/plans/2026-12-13-homebrew-magias.md): Create → Save → Find → Use → Edit →
 * Delete, through the Homebrew page and a character's spell search, with what the sheet already
 * does for an SRD spell (learn, prepare, read, the GM's read-only view). Its mechanics in numbers
 * (docs/plans/2026-12-14-dados-de-magia-estruturados.md, M6) are written and shown; rolling them is
 * #400.
 */

async function openSpellsTab(page: Page) {
  await page.goto('/homebrew?category=spells');
  await expect(page.getByRole('tab', { name: 'Spells' })).toHaveAttribute('data-state', 'active');
}

/** Creates a spell from the Homebrew page; `wizard` puts it on the Wizard's list. */
async function createSpell(page: Page, name: string, { wizard = false } = {}) {
  await openSpellsTab(page);
  await (await hydrated(page.getByRole('button', { name: 'New spell' }).first())).click();
  const dialog = page.getByRole('dialog', { name: 'New homebrew spell' });
  await dialog.getByLabel('Name').fill(name);
  if (wizard) await dialog.getByLabel('Wizard').check();
  await dialog.getByRole('combobox', { name: 'School' }).click();
  await page.getByRole('option', { name: 'Illusion' }).click();
  await dialog.getByLabel('Description').fill(`${name}: a ribbon of {@condition blinded} light.`);
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/homebrew/spells') && r.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Create spell' }).click();
  expect((await created).status()).toBe(201);
  await expect(dialog).toBeHidden();
}

async function editSpell(page: Page, name: string) {
  await openSpellsTab(page);
  await (await hydrated(page.getByRole('button', { name: `Edit ${name}` }))).click();
  return page.getByRole('dialog', { name: 'Edit homebrew spell' });
}

/** Picks an option of one of the form's lists. */
async function choose(page: Page, inside: Locator, list: string, option: string) {
  await inside.getByRole('combobox', { name: list, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

async function saveEdit(dialog: Locator) {
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toBeHidden();
}

/** What is saved for the person's only spell, straight from the table. */
async function savedSpell(ownerId: string) {
  const { data } = await adminClient()
    .from('homebrew_entries')
    .select('id, data')
    .eq('owner_id', ownerId)
    .single()
    .throwOnError();
  return { id: data!.id as string, data: data!.data as Record<string, unknown> };
}

async function openSpellSearch(page: Page, characterId: string) {
  await page.goto(characterUrl(characterId, '/spells'));
  await (await hydrated(page.getByRole('button', { name: 'Add Spell' }).first())).click();
  return page.getByRole('dialog', { name: 'Add Spell' });
}

test.describe('homebrew: magias próprias (#91)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('cria, filtra por classe, aprende, prepara, edita e exclui sem tirar da ficha', async ({
    page,
    user: _,
  }) => {
    test.slow();
    await openSpellsTab(page);
    await expect(page.getByText('No homebrew spells yet')).toBeVisible();

    // A mistake first: the form says what is wrong and saves nothing
    await (await hydrated(page.getByRole('button', { name: 'New spell' }).first())).click();
    const draft = page.getByRole('dialog', { name: 'New homebrew spell' });
    await draft.getByRole('combobox', { name: 'Duration' }).click();
    await page.getByRole('option', { name: 'Minutes' }).click();
    await draft.getByRole('button', { name: 'Create spell' }).click();
    await expect(draft.getByText('Write a name of up to 80 characters.')).toBeVisible();
    await expect(draft.getByText('Write how long as a whole number.')).toBeVisible();
    await expect(draft.getByText(/Write a description of up to 4000/)).toBeVisible();
    // Something was chosen: closing asks before dropping it
    await draft.getByRole('button', { name: 'Cancel' }).click();
    await page
      .getByRole('alertdialog', { name: 'Discard your changes?' })
      .getByRole('button', { name: 'Discard' })
      .click();
    await expect(draft).toBeHidden();

    await createSpell(page, 'Moonlit Ribbon', { wizard: true });
    await createSpell(page, 'Loose Ribbon');
    const list = page.getByRole('list', { name: 'Spells' });
    await expect(list).toContainText('Moonlit Ribbon');
    await expect(list).toContainText('Wizard');
    await expect(list).toContainText('No class list');

    // Find: the library's search, and the tab kept in the address
    await page.getByRole('searchbox', { name: 'Search your homebrew' }).fill('moonlit');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Spells' })).toHaveAttribute('data-state', 'active');

    // Use: a Wizard's search shows the Wizard's homebrew spell, and says where the other one is.
    // The sheet is 2014 and the spell was written for 2024: homebrew is found from both (M3)
    const id = await createCharacter(page, 'Brewer');
    const update = await page.request.put(`/api/characters/${id}`, {
      data: { updates: { class: 'Wizard', edition: '2014' } },
    });
    expect(update.ok()).toBe(true);
    let search = await openSpellSearch(page, id);
    const own = search.getByRole('region', { name: 'My homebrew' });
    await expect(own.getByRole('article')).toHaveCount(1);
    await expect(own.getByRole('article', { name: /Moonlit Ribbon/ })).toBeVisible();
    await expect(search.getByRole('combobox', { name: 'Edition' })).toContainText('2014');
    await expect(own).toContainText("1 of your spells doesn't match these filters.");
    await search.getByRole('combobox', { name: 'Class' }).click();
    await page.getByRole('option', { name: 'All classes' }).click();
    await expect(own.getByRole('article')).toHaveCount(2);

    const ribbon = own.getByRole('article', { name: /Moonlit Ribbon/ });
    await ribbon.getByRole('button', { name: 'Learn spell' }).click();
    await expect(page.getByText('Spell learned!')).toBeVisible();
    await page.keyboard.press('Escape');

    // The spellbook treats it like an SRD spell: prepared, kept after a reload, Homebrew marked
    const card = page.getByRole('article', { name: /Moonlit Ribbon/ });
    await card.getByRole('button', { name: 'Prepare spell' }).click();
    await expect(page.getByText('Spell prepared.')).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 prepared')).toBeVisible();
    await expect(card).toContainText('Homebrew');
    await card.getByRole('button', { name: /Expand Moonlit Ribbon/ }).click();
    await expect(card).toContainText('a ribbon of blinded light');

    // Edit: the change reaches the sheet
    await openSpellsTab(page);
    await (await hydrated(page.getByRole('button', { name: 'Edit Moonlit Ribbon' }))).click();
    const edit = page.getByRole('dialog', { name: 'Edit homebrew spell' });
    await edit.getByLabel('Name').fill('Sunlit Ribbon');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await page.goto(characterUrl(id, '/spells'));
    await expect(page.getByRole('article', { name: /Sunlit Ribbon/ })).toBeVisible();

    // Delete: out of the library and the search, but the character keeps it, also after a reload
    await openSpellsTab(page);
    await (await hydrated(page.getByRole('button', { name: 'Delete Sunlit Ribbon' }))).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByRole('list', { name: 'Spells' })).not.toContainText('Sunlit Ribbon');
    search = await openSpellSearch(page, id);
    await search.getByRole('combobox', { name: 'Class' }).click();
    await page.getByRole('option', { name: 'All classes' }).click();
    await expect(
      search.getByRole('region', { name: 'My homebrew' }).getByRole('article'),
    ).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.reload();
    await expect(page.getByRole('article', { name: /Sunlit Ribbon/ })).toBeVisible();
    await expect(page.getByText('1 prepared')).toBeVisible();
  });

  test('nível salvo estragado: não passa por truque, dá para despreparar e para corrigir (#420)', async ({
    page,
    user: _,
  }) => {
    await createSpell(page, 'Broken Ribbon');
    const id = await createCharacter(page, 'Brewer');
    const search = await openSpellSearch(page, id);
    const own = search.getByRole('region', { name: 'My homebrew' });
    await expect(search.getByRole('status')).toContainText('and 1 of your own');
    await own.getByRole('button', { name: 'Learn spell' }).click();
    await expect(page.getByText('Spell learned!')).toBeVisible();
    await page.keyboard.press('Escape');
    const card = page.getByRole('article', { name: /Broken Ribbon/ });
    await card.getByRole('button', { name: 'Prepare spell' }).click();
    await expect(page.getByText('Spell prepared.')).toBeVisible();

    // Damaged outside the app, as the Data API allows
    const [{ id: key }] = await (await page.request.get('/api/homebrew/spells')).json();
    const entries = adminClient().from('homebrew_entries');
    const entryId = key.split(':').at(-1);
    const { data: entry } = await entries.select('data').eq('id', entryId).single().throwOnError();
    await adminClient()
      .from('homebrew_entries')
      .update({ data: { ...(entry!.data as object), level: 'third' } })
      .eq('id', entryId)
      .throwOnError();

    await page.reload();
    const unknown = page.getByRole('region', { name: 'Level unknown' });
    await expect(unknown.getByRole('article')).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Cantrips' })).toHaveCount(0);
    await (await hydrated(unknown.getByRole('button', { name: 'Unprepare spell' }))).click();
    await expect(page.getByText('Spell unprepared.')).toBeVisible();

    // The author is asked for the level instead of saving a cantrip
    await openSpellsTab(page);
    await expect(page.getByRole('list', { name: 'Spells' })).toContainText('Level unknown');
    await (await hydrated(page.getByRole('button', { name: 'Edit Broken Ribbon' }))).click();
    const edit = page.getByRole('dialog', { name: 'Edit homebrew spell' });
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit.getByText("Choose the level: the saved one can't be read.")).toBeVisible();
    await edit.getByRole('combobox', { name: 'Level' }).click();
    await page.getByRole('option', { name: 'Level 3' }).click();
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit).toBeHidden();
    await page.goto(characterUrl(id, '/spells'));
    await expect(page.getByRole('region', { name: 'Level 3 Spells' })).toContainText(
      'Broken Ribbon',
    );
  });

  test('mecânica: salvaguarda com dano que cresce, editada, levada a truque e removida (R401)', async ({
    page,
    user,
  }) => {
    test.slow();
    await openSpellsTab(page);
    await (await hydrated(page.getByRole('button', { name: 'New spell' }).first())).click();
    const form = page.getByRole('dialog', { name: 'New homebrew spell' });
    await form.getByLabel('Name').fill('Ember Ring');
    await choose(page, form, 'Level', 'Level 3');
    await form.getByLabel('Description').fill('A ring of embers: 5d12 to whoever is near.');
    await form.getByRole('button', { name: 'Add attack, save or damage' }).click();
    await choose(page, form, 'Attack or save', 'Saving throw');
    await choose(page, form, 'Ability of the save', 'Dexterity');
    await choose(page, form, 'On a success', 'Half the damage');
    await form.getByRole('button', { name: 'Damage', exact: true }).click();
    await form.getByLabel('Dice', { exact: true }).fill('6d6 + DEX');
    await choose(page, form, 'Type', 'Fire');
    await choose(page, form, 'Growth', 'With every slot level');
    await form.getByLabel('Added per slot level').fill('1d6');
    await form.getByRole('button', { name: 'Create spell' }).click();
    await expect(form.getByText('Write only dice and numbers.')).toBeVisible();
    await expect(form.getByLabel('Dice', { exact: true })).toBeFocused();
    await form.getByLabel('Dice', { exact: true }).fill('6d6');
    await form.getByRole('button', { name: 'Create spell' }).click();
    await expect(form).toBeHidden();

    const list = page.getByRole('list', { name: 'Spells' });
    await expect(list).toContainText(
      'Dexterity save, half on a success · Fire damage: 6d6 (+1d6 per slot level above 3)',
    );
    const { data } = await savedSpell(user.id);
    expect(data.mechanics).toEqual({
      save: { ability: 'DEX', onSuccess: 'half' },
      effects: [
        {
          kind: 'damage',
          damageType: 'fire',
          formula: '6d6',
          scaling: { by: 'slot', every: 1, add: '1d6' },
        },
      ],
    });

    // The open card on the sheet says it too
    const id = await createCharacter(page, 'Brewer');
    const search = await openSpellSearch(page, id);
    await search
      .getByRole('region', { name: 'My homebrew' })
      .getByRole('button', { name: 'Learn spell' })
      .click();
    await expect(page.getByText('Spell learned!')).toBeVisible();
    await page.keyboard.press('Escape');
    const card = page.getByRole('article', { name: /Ember Ring/ });
    await card.getByRole('button', { name: /Expand Ember Ring/ }).click();
    await expect(card).toContainText(
      'Mechanics: Dexterity save, half on a success · Fire damage: 6d6',
    );

    // A cantrip takes no slot: the form says so, keeps what was written and waits for the fix
    let edit = await editSpell(page, 'Ember Ring');
    await choose(page, edit, 'Level', 'Cantrip');
    await expect(edit.getByText("The growth under Mechanics doesn't fit this level")).toBeVisible();
    await expect(edit.getByLabel('Added per slot level')).toHaveValue('1d6');
    await edit.getByRole('button', { name: 'Save changes' }).click();
    await expect(edit.getByRole('combobox', { name: 'Growth' })).toBeFocused();
    await choose(page, edit, 'Growth', 'At levels 5, 11 and 17');
    await edit.getByLabel('Dice', { exact: true }).fill('1d6');
    await edit.getByLabel('Level 5').fill('2d6');
    await edit.getByLabel('Level 11').fill('3d6');
    await edit.getByLabel('Level 17').fill('4d6');
    await saveEdit(edit);
    await expect(list).toContainText('Fire damage: 1d6 (2d6 at level 5, 3d6 at 11, 4d6 at 17)');

    // Removed on purpose: gone from the list and from what is saved
    edit = await editSpell(page, 'Ember Ring');
    await edit.getByRole('button', { name: 'Remove mechanics' }).click();
    await expect(edit.getByRole('button', { name: 'Bring them back' })).toBeFocused();
    await saveEdit(edit);
    await expect(list).toContainText('Ember Ring');
    await expect(list).not.toContainText('Dexterity save');
    expect((await savedSpell(user.id)).data).not.toHaveProperty('mechanics');
  });

  test('mecânica: a magia de antes fica como estava, e o que o formulário não mostra não se perde', async ({
    page,
    user,
  }) => {
    await createSpell(page, 'Old Ribbon');
    const before = await savedSpell(user.id);
    expect(before.data).not.toHaveProperty('mechanics');
    let edit = await editSpell(page, 'Old Ribbon');
    await expect(edit.getByRole('button', { name: 'Add attack, save or damage' })).toBeVisible();
    await edit.getByRole('button', { name: 'Cancel' }).click();
    expect((await savedSpell(user.id)).data).toEqual(before.data);
    edit = await editSpell(page, 'Old Ribbon');
    await saveEdit(edit);
    expect((await savedSpell(user.id)).data).toEqual(before.data);

    const mechanics = {
      attack: 'melee',
      effects: [{ kind: 'damage', damageType: 'force', formula: '1d8', addAbility: true }],
      repeats: true,
      partial: ['later-effect'],
    };
    await adminClient()
      .from('homebrew_entries')
      .update({ data: { ...before.data, mechanics } as never })
      .eq('id', before.id)
      .throwOnError();
    edit = await editSpell(page, 'Old Ribbon');
    await expect(edit.getByText("This form doesn't change that: saving keeps it.")).toBeVisible();
    await edit.getByLabel('Dice', { exact: true }).fill('2d8');
    await saveEdit(edit);
    expect((await savedSpell(user.id)).data.mechanics).toEqual({
      ...mechanics,
      effects: [{ ...mechanics.effects[0], formula: '2d8' }],
    });
  });

  test('o mestre lê a magia homebrew da ficha da jogadora, e outra pessoa não acha', async ({
    page,
    browser,
    user: _,
  }) => {
    const { id: partyId, code } = await createParty(page, 'Mesa das Magias');
    const player = await person(browser, 'homebrew-spell-player');
    await joinParty(page, player.page, player.user.id, partyId, code);
    await createSpell(player.page, 'Starfall Whisper');
    await createSpell(player.page, 'Secret Whisper');
    const lyra = await createCharacter(player.page, 'Lyra');
    const search = await openSpellSearch(player.page, lyra);
    await search
      .getByRole('region', { name: 'My homebrew' })
      .getByRole('article', { name: /Starfall Whisper/ })
      .getByRole('button', { name: 'Learn spell' })
      .click();
    await expect(player.page.getByText('Spell learned!')).toBeVisible();
    await bring(player.page, partyId, [lyra]);

    // The GM's read-only spellbook shows it by name, never as a key
    await page.goto(`/parties/${partyId}/characters/${lyra}/spells`);
    const card = page.getByRole('article', { name: /Starfall Whisper/ });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Homebrew');
    await expect(page.getByText(/dnd5e:homebrew/)).toHaveCount(0);
    await expect(page.getByText('Secret Whisper')).toHaveCount(0);

    // Not the player's library: the GM's own Homebrew is empty, and the API finds nothing
    await page.goto('/homebrew?category=spells');
    await expect(page.getByText('No homebrew spells yet')).toBeVisible();
    expect(await (await page.request.get('/api/homebrew/spells')).json()).toEqual([]);
  });
});

for (const size of [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
]) {
  test.describe(`homebrew: magias no celular, ${size.width}×${size.height}`, () => {
    test.use({ viewport: size });

    test('o formulário cabe na largura, as listas abrem e a magia é criada', async ({
      page,
      user: _,
    }) => {
      await openSpellsTab(page);
      await (await hydrated(page.getByRole('button', { name: 'New spell' }).first())).click();
      const dialog = page.getByRole('dialog', { name: 'New homebrew spell' });
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width);

      await dialog.getByLabel('Name').fill('Pocket Spark');
      await dialog.getByRole('combobox', { name: 'Level' }).click();
      await page.getByRole('option', { name: 'Cantrip' }).click();
      // Down the form: the lists still open whole, by touch, near the bottom of the screen
      await dialog.getByRole('combobox', { name: 'Damage type' }).click();
      const options = page.getByRole('listbox');
      await expect(options).toBeInViewport({ ratio: 1 });
      await page.getByRole('option', { name: 'Lightning' }).click();
      await dialog.getByLabel('Description').fill('A spark jumps between your fingers.');
      await dialog.getByRole('button', { name: 'Create spell' }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByRole('list', { name: 'Spells' })).toContainText('Cantrip');
      // No sideways scroll on the page
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    });
  });
}

test.describe('homebrew: mecânica só com o teclado, no celular com o teclado aberto', () => {
  // What is left of 360×640 above the on-screen keyboard
  test.use({ viewport: { width: 360, height: 360 } });

  test('abre, escolhe, escreve, remove uma linha e cria sem tocar', async ({ page, user }) => {
    await openSpellsTab(page);
    const start = await hydrated(page.getByRole('button', { name: 'New spell' }).first());
    await start.focus();
    await page.keyboard.press('Enter');
    const form = page.getByRole('dialog', { name: 'New homebrew spell' });
    await form.getByLabel('Name').fill('Key Spark');
    await form.getByLabel('Description').fill('A spark.');

    /** Whether the focused field is in sight, inside the dialog that scrolls. */
    const focusedInSight = async (field: Locator) => {
      await expect(field).toBeFocused();
      await expect(field).toBeInViewport({ ratio: 1 });
    };
    /** Opens the focused list, types to the option and chooses it: the focus comes back to it. */
    const pick = async (list: Locator, option: string) => {
      await page.keyboard.press('Enter');
      const item = page.getByRole('option', { name: option, exact: true });
      // Typing finds it, and the list scrolls it into sight in the little room left
      await page.keyboard.type(option);
      await expect(item).toBeFocused();
      await expect(item).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Enter');
      await expect(item).toBeHidden();
      await expect(list).toBeFocused();
    };
    // From the description on, the Tab key goes through the form in the order it is read
    const tabTo = async (field: Locator, presses = 1) => {
      for (let i = 0; i < presses; i++) await page.keyboard.press('Tab');
      await focusedInSight(field);
    };

    await form.getByLabel('At higher levels').focus();
    await tabTo(form.getByRole('button', { name: 'Add attack, save or damage' }));
    await page.keyboard.press('Enter');
    const gate = form.getByRole('combobox', { name: 'Attack or save' });
    await focusedInSight(gate);
    await pick(gate, 'Ranged spell attack');
    await tabTo(form.getByRole('button', { name: 'Damage', exact: true }));
    await page.keyboard.press('Enter');
    const dice = form.getByLabel('Dice', { exact: true });
    await focusedInSight(dice);
    await page.keyboard.type('1d8');
    const type = form.getByRole('combobox', { name: 'Type', exact: true });
    await tabTo(type);
    await pick(type, 'Lightning');
    await tabTo(form.getByLabel('Add the spellcasting ability modifier'));
    await page.keyboard.press('Space');
    // A second line, then taken out: the focus goes to where lines are added
    await tabTo(form.getByRole('button', { name: 'Healing', exact: true }), 3);
    await page.keyboard.press('Enter');
    await focusedInSight(dice.last());
    await page.keyboard.press('Shift+Tab');
    await focusedInSight(form.getByRole('button', { name: 'Remove 2. Healing' }));
    await page.keyboard.press('Enter');
    await focusedInSight(form.getByRole('button', { name: 'Damage', exact: true }));
    await tabTo(form.getByRole('button', { name: 'Create spell' }), 5);
    await page.keyboard.press('Enter');
    await expect(form).toBeHidden();
    expect((await savedSpell(user.id)).data.mechanics).toEqual({
      attack: 'ranged',
      effects: [{ kind: 'damage', damageType: 'lightning', formula: '1d8', addAbility: true }],
    });
  });
});
