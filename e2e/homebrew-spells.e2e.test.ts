import type { Page } from '@playwright/test';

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
 * does for an SRD spell (learn, prepare, read, the GM's read-only view). No rolling: that is #400.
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
    await draft.getByRole('button', { name: 'Cancel' }).click();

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
