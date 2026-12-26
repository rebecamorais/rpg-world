import type { Page } from '@playwright/test';

import { violations } from './support/axe';
import {
  characterUrl,
  createCharacter,
  editProficiencies,
  expect,
  hydrated,
  test,
} from './support/fixtures';

/*
 * Proficiencies and languages on Lore (docs/plans/2026-12-22-proficiencias-e-seletores.md, P1 to
 * P6), on the narrowest phone.
 */

test.use({ viewport: { width: 360, height: 640 } });

const EDIT = 'Edit proficiencies and languages';

async function sheetWith(page: Page, updates: Record<string, unknown> = {}) {
  const id = await createCharacter(page, 'Lore Keeper');
  const res = await page.request.put(`/api/characters/${id}`, { data: { updates } });
  expect(res.ok()).toBe(true);
  await page.goto(characterUrl(id, '/lore'));
  await hydrated(page.getByRole('button', { name: EDIT }));
  return id;
}

const group = (page: Page, name: string) => page.getByRole('region', { name });
const done = (page: Page) => page.getByRole('button', { name: 'Done' }).tap();

async function save(page: Page, name = 'Save') {
  await page.getByRole('button', { name, exact: true }).last().tap();
  await expect(page.getByText('Character saved successfully!')).toBeVisible();
}

const DRUID = { edition: '2014', class: 'druid' };

test('desativar a última de um grupo, salvar, recarregar e restaurar sem duplicar', async ({
  page,
  user: _,
}) => {
  await sheetWith(page, DRUID);
  await group(page, 'Languages').getByRole('button', { name: 'Druidic' }).tap();
  const details = page.getByRole('dialog', { name: 'Druidic' });
  await expect(details).toContainText('Languages · Active');
  await expect(details).toContainText('From the class feature');
  await page.keyboard.press('Escape');
  // Looking changes nothing
  await expect(page.getByText('Unsaved sheet changes')).toHaveCount(0);

  await editProficiencies(page);
  await page.getByRole('button', { name: 'Turn off Druidic' }).tap();
  await done(page);
  await expect(group(page, 'Languages')).toHaveCount(0);
  await save(page);
  await page.reload();
  await expect(group(page, 'Armor')).toBeVisible();
  await expect(group(page, 'Languages')).toHaveCount(0);

  await editProficiencies(page);
  await page.getByRole('button', { name: 'Restore Druidic' }).tap();
  await done(page);
  await save(page);
  await page.reload();
  await expect(group(page, 'Languages').getByRole('listitem')).toHaveText(['Druidic']);
});

test('ficha sem nada: a edição mostra os quatro grupos; cancelar não muda, adicionar fica salvo', async ({
  page,
  user: _,
}) => {
  await sheetWith(page);
  await expect(page.getByText(/^No proficiencies or languages yet/)).toBeVisible();
  const dialog = await editProficiencies(page);
  await expect(dialog.getByRole('button', { name: /^Add to/ })).toHaveCount(4);

  const pick = async () => {
    await dialog.getByRole('button', { name: 'Add to Languages' }).tap();
    await dialog.getByRole('combobox', { name: 'New in Languages' }).tap();
    await page.getByRole('option', { name: 'Elvish' }).tap();
  };
  await pick();
  await dialog.getByRole('button', { name: 'Cancel' }).tap();
  await expect(group(page, 'Languages')).toContainText('None yet');
  await pick();
  await dialog.getByRole('button', { name: 'Add', exact: true }).tap();
  await done(page);
  await save(page);
  await page.reload();
  await expect(group(page, 'Languages').getByRole('listitem')).toHaveText(['Elvish']);
});

test('a narrativa que não carrega não esconde as proficiências, e tentar de novo a traz', async ({
  page,
  user: _,
}) => {
  let held = Promise.resolve();
  await page.route('**/lore', async (route) => {
    if (route.request().resourceType() !== 'fetch') return route.continue();
    await held;
    return route.fulfill({ status: 404, json: {} });
  });
  await sheetWith(page, DRUID);
  await expect(page.getByText('The character’s lore couldn’t be loaded.')).toBeVisible();
  await editProficiencies(page);
  await page.getByRole('button', { name: 'Turn off Druidic' }).tap();
  await done(page);
  await save(page);

  // Failing again, the button keeps the focus; the lore, once there, takes it. The answer is held
  // until the button says it is loading: while it is, the button ignores a second press
  let answer = () => {};
  held = new Promise((resolve) => (answer = resolve));
  const retry = page.getByRole('button', { name: 'Try again' });
  await retry.press('Enter');
  await expect(page.getByRole('button', { name: 'Loading…' })).toBeFocused();
  answer();
  await expect(retry).toBeFocused();
  await page.unroute('**/lore');
  await retry.press('Enter');
  const age = page.getByLabel('Age', { exact: true });
  await expect(age).toBeVisible();
  await expect
    .poll(() =>
      age.evaluate(
        (el) => document.activeElement !== document.body && document.activeElement!.contains(el),
      ),
    )
    .toBe(true);
  await page.keyboard.press('Tab');
  await expect(age).toBeFocused();
  await expect(group(page, 'Languages')).toHaveCount(0);
});

test('com a narrativa falhando ao salvar, a ficha salva e o texto continua como rascunho', async ({
  page,
  user: _,
}) => {
  await sheetWith(page, DRUID);
  await page.getByLabel('Age', { exact: true }).fill('111');
  await editProficiencies(page);
  await page.getByRole('button', { name: 'Turn off Druidic' }).tap();
  await done(page);
  await expect(page.getByText('Unsaved lore and sheet changes')).toBeVisible();

  let refuse = true;
  await page.route('**/api/characters/*/lore', (route) =>
    refuse && route.request().method() === 'PUT'
      ? route.fulfill({ status: 500, json: {} })
      : route.continue(),
  );
  await save(page, 'Save all');
  await expect(page.getByText('Unsaved lore changes')).toBeVisible();
  await expect(page.getByLabel('Age', { exact: true })).toHaveValue('111');

  refuse = false;
  await page.getByRole('button', { name: 'Save', exact: true }).last().tap();
  await expect(page.getByText('Lore saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Age', { exact: true })).toHaveValue('111');
  await expect(group(page, 'Languages')).toHaveCount(0);
});

test('nomes longos cabem, as ações têm 44 px e o formulário aberto fica inteiro à vista', async ({
  page,
  user: _,
}) => {
  await sheetWith(page, {
    ...DRUID,
    proficiencies: {
      armor: { off: ['light'] },
      tools: { own: [`Unbroken${'name'.repeat(20)}`, 'Kit of the Seven Wandering Cartographers'] },
      languages: { own: Array.from({ length: 12 }, (_, i) => `Dialect ${i + 1}`) },
    },
  });
  const overflow = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role="dialog"], [role="dialog"] *')]
        .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 1)
        .filter((el) => getComputedStyle(el).overflowX !== 'visible')
        .map((el) => el.className),
    );
  // The page itself: what sticks out of it scrolls it sideways, whatever its own overflow says
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  expect(await violations(page)).toEqual([]);

  const dialog = await editProficiencies(page);
  expect(await overflow()).toEqual([]);
  expect(await violations(page)).toEqual([]);
  const actions = dialog.getByRole('button', { name: /^(Add to|Turn off|Restore|Remove) / });
  const boxes = await actions.evaluateAll((all) =>
    all.map((el) => {
      const { left, top, right, bottom } = el.getBoundingClientRect();
      return { name: el.getAttribute('aria-label'), left, top, right, bottom };
    }),
  );
  expect(boxes.length).toBeGreaterThan(20);
  expect(boxes.filter((b) => b.right - b.left < 44 || b.bottom - b.top < 44)).toEqual([]);
  const overlapping = boxes.filter((a, i) =>
    boxes.some(
      (b, j) =>
        i < j &&
        a.left < b.right - 0.5 &&
        b.left < a.right - 0.5 &&
        a.top < b.bottom - 0.5 &&
        b.top < a.bottom - 0.5,
    ),
  );
  expect(overlapping).toEqual([]);

  // The last group's form, and the field "Other…" adds to it, stay clear of the dialog's footer
  await dialog.getByRole('button', { name: 'Add to Languages' }).tap();
  const confirm = dialog.getByRole('button', { name: 'Add', exact: true });
  const footer = dialog.getByRole('button', { name: 'Done' });
  const clear = () =>
    expect(async () => {
      const [form, below] = [(await confirm.boundingBox())!, (await footer.boundingBox())!];
      expect(form.y + form.height).toBeLessThanOrEqual(below.y);
    }).toPass();
  await expect(dialog.getByRole('combobox')).toBeInViewport({ ratio: 1 });
  await clear();
  await dialog.getByRole('combobox').tap();
  await page.getByRole('option', { name: 'Other…' }).tap();
  await expect(page.getByRole('textbox', { name: 'Write it as you want it' })).toBeFocused();
  await clear();
});

test('conflito com outro aparelho: Recarregar traz o que mudou lá e mantém a proficiência editada aqui', async ({
  page,
  user: _,
}) => {
  const id = await sheetWith(page, DRUID);
  // The other device adds a language; this page still shows the sheet as it was
  const { revision } = await (await page.request.get(`/api/characters/${id}`)).json();
  const other = await page.request.put(`/api/characters/${id}`, {
    data: { updates: { proficiencies: { languages: { added: ['elvish'] } } }, revision },
  });
  expect(other.ok()).toBe(true);

  await editProficiencies(page);
  await page.getByRole('button', { name: 'Turn off Druidic' }).tap();
  await done(page);
  await page.getByRole('button', { name: 'Save', exact: true }).last().tap();
  await expect(page.getByText(/^Changed somewhere else/)).toBeVisible();
  await page.getByRole('button', { name: 'Reload', exact: true }).tap();
  await expect(group(page, 'Languages')).toHaveCount(1);
  await save(page);
  await page.reload();
  await expect(group(page, 'Languages').getByRole('listitem')).toHaveText(['Elvish']);
});

test('com todas desativadas: a ficha orienta, e a restaurada volta uma vez só depois de salvar', async ({
  page,
  user: _,
}) => {
  await sheetWith(page, { edition: '2014', class: 'wizard' });
  const dialog = await editProficiencies(page);
  const off = dialog.getByRole('button', { name: /^Turn off / });
  // Counted once the class has answered with what it gives
  await expect(off).not.toHaveCount(0);
  for (let left = await off.count(); left > 0; left -= 1) {
    await off.first().tap();
    await expect(off).toHaveCount(left - 1);
  }
  await done(page);
  await save(page);
  await page.reload();
  await expect(page.getByText(/^All proficiencies and languages are turned off/)).toBeVisible();
  await expect(page.getByText('Dagger')).toHaveCount(0);

  await editProficiencies(page);
  await dialog.getByRole('button', { name: 'Restore Dagger' }).tap();
  await done(page);
  await save(page);
  await page.reload();
  await expect(group(page, 'Weapons').getByRole('listitem')).toHaveText(['Dagger']);
  await expect(page.locator('#sheet-proficiencies').getByRole('region')).toHaveCount(1);
});

test('com os dois rascunhos: trocar de aba avisa antes de perder a narrativa, e Descartar desfaz os dois', async ({
  page,
  user: _,
}) => {
  await sheetWith(page, DRUID);
  const age = page.getByLabel('Age', { exact: true });
  await age.fill('111');
  await editProficiencies(page);
  await page.getByRole('button', { name: 'Turn off Druidic' }).tap();
  await done(page);

  const messages: string[] = [];
  page.once('dialog', (dialog) => {
    messages.push(dialog.message());
    void dialog.dismiss();
  });
  await page.getByRole('link', { name: 'Status' }).tap();
  await expect.poll(() => messages).toEqual([expect.stringContaining('unsaved changes')]);
  await expect(age).toHaveValue('111');
  await expect(group(page, 'Languages')).toHaveCount(0);

  await page.getByRole('button', { name: 'Discard' }).tap();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).tap();
  await expect(age).toHaveValue('');
  await expect(group(page, 'Languages').getByRole('listitem')).toHaveText(['Druidic']);
  await expect(page.getByText(/^Unsaved/)).toHaveCount(0);
});
