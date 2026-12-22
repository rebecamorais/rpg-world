import type { Browser, Locator, Page } from '@playwright/test';

import { violations } from './support/axe';
import {
  bring,
  characterUrl,
  createCharacter,
  createParty,
  expect,
  hydrated,
  joinParty,
  partyUrl,
  person,
  test,
} from './support/fixtures';

// The acceptance of the sheet's UX pass (#396), in every combination: edition, caster or not,
// player or GM, theme, and desktop, tablet or phone

const SCREENS = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};
type Screen = keyof typeof SCREENS;

const CASTER = {
  class: 'druid',
  level: 9,
  hpMax: 60,
  hpCurrent: 41,
  spellcastingSystem: 'slots',
  spellSlots: { '1': { max: 4, used: 1 }, '2': { max: 3, used: 3 } },
  inspiration: false,
};
const MARTIAL = { class: 'fighter', level: 3, hpMax: 28, hpCurrent: 20, inspiration: false };

const SHEETS = (['2014', '2024'] as const).flatMap((edition) => [
  { edition, caster: true, label: `conjurador de ${edition}`, updates: { ...CASTER, edition } },
  {
    edition,
    caster: false,
    label: `não conjurador de ${edition}`,
    // One marked, for the GM to read
    updates: { ...MARTIAL, edition, inspiration: edition === '2024' },
  },
]);

async function save(page: Page, id: string, updates: object) {
  const res = await page.request.put(`/api/characters/${id}`, { data: { updates } });
  expect(res.ok()).toBe(true);
}

/** The cards of the Status, in the order of the page, with where each one is on screen. */
const cards = (page: Page) =>
  page.evaluate(() => {
    const titled = (title: string) =>
      [...document.querySelectorAll('main h2, [role="dialog"] h2')].find(
        (heading) => heading.getClientRects().length > 0 && heading.textContent?.includes(title),
      );
    const find: Record<string, Element | null | undefined> = {
      identity: document.querySelector('#char-identity'),
      numbers: document.querySelector('[data-testid="combat-stats"]'),
      hp: document.querySelector('#sheet-hp'),
      magic: document.querySelector('#sheet-spell-slots'),
      resources: document.querySelector('#sheet-resources'),
      deathSaves: titled('Death saves'),
      inspiration: document.querySelector('#sheet-inspiration'),
      saves: document.querySelector('[data-testid="save-STR"]'),
      attributes: titled('Attributes'),
      skills: document.querySelector('[data-testid="skill-ACROBATICS"]'),
      proficiencies: titled('Proficiencies & Languages'),
    };
    return Object.entries(find)
      .flatMap(([name, element]) => {
        if (!element || (name !== 'identity' && !element.getClientRects().length)) return [];
        const { left, top } = (
          name === 'identity' ? element.parentElement! : element
        ).getBoundingClientRect();
        return [{ name, element, left: Math.round(left), top: Math.round(top) }];
      })
      .sort((a, b) =>
        a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
      )
      .map(({ name, left, top }) => ({ name, left, top }));
  });

/**
 * The page has exactly the `expected` cards, in that order (what the keyboard and a screen reader
 * follow), and on one column that is also the order on screen: top to bottom, then left to right.
 */
async function expectOrder(page: Page, expected: string[], { oneColumn }: { oneColumn: boolean }) {
  const found = await cards(page);
  expect(found.map((c) => c.name)).toEqual(expected);
  if (!oneColumn) return;
  const onScreen = [...found].sort((a, b) => a.top - b.top || a.left - b.left);
  expect(onScreen.map((c) => c.name)).toEqual(expected);
}

/** The cards this sheet should have. Not there: magic that doesn't apply, marks a GM can't make. */
function expectedOrder(screen: Screen, role: 'player' | 'gm', caster: boolean, panel = false) {
  // The player of a sheet with no magic still gets "Set up magic" in its place, after the HP
  const magic = caster || role === 'player' ? ['magic'] : [];
  const deathSaves = role === 'player' ? ['deathSaves'] : [];
  const side = [...deathSaves, 'inspiration', 'saves', 'attributes'];
  const rest = ['skills', 'proficiencies'];
  const numbersFirst = ['numbers', 'hp', ...magic, 'resources'];
  if (screen === 'desktop') return ['identity', ...side, ...numbersFirst, ...rest];
  if (panel) return ['identity', ...numbersFirst, ...side, ...rest];
  const play = caster ? [...magic, 'hp'] : ['hp', ...magic];
  return ['identity', 'resources', ...play, 'numbers', ...side, ...rest];
}

/** Every control of the cards is off or gone; what is left to press only explains or opens. */
async function expectNothingToEdit(scope: Locator) {
  const controls = scope.locator(
    '[data-group] :is(button, input, textarea, select, [role="combobox"]):visible:enabled',
  );
  await expect(scope.locator('[data-group] input').first()).toBeDisabled();
  const names = await controls.evaluateAll((all) =>
    all.map((el) => el.getAttribute('aria-label') ?? el.textContent),
  );
  expect(names).toEqual([]);
}

async function openAsPlayer(page: Page, sheet: (typeof SHEETS)[number]) {
  const id = await createCharacter(page, 'Matrix Hero');
  await save(page, id, sheet.updates);
  await page.goto(characterUrl(id));
}

async function bringToParty(page: Page, browser: Browser, sheet: (typeof SHEETS)[number]) {
  const { id: partyId, code } = await createParty(page, 'Mesa da Matriz');
  const player = await person(browser, 'matrix-player');
  await joinParty(page, player.page, player.user.id, partyId, code);
  const id = await createCharacter(player.page, 'Matrix Hero');
  await save(player.page, id, sheet.updates);
  await bring(player.page, partyId, [id]);
  await player.context.close();
  return { partyId, id };
}

async function openAsGm(page: Page, browser: Browser, sheet: (typeof SHEETS)[number]) {
  const { partyId, id } = await bringToParty(page, browser, sheet);
  await page.goto(partyUrl(partyId, `/characters/${id}`));
}

for (const [name, viewport] of Object.entries(SCREENS) as [
  Screen,
  { width: number; height: number },
][]) {
  test.describe(`Status no ${name}`, () => {
    test.use({ viewport, hasTouch: name !== 'desktop' });

    for (const role of ['player', 'gm'] as const) {
      for (const sheet of SHEETS) {
        // axe runs once per theme in `violations`
        test(`${role === 'gm' ? 'mestre' : 'jogador'}, ${sheet.label}, nos dois temas`, async ({
          page,
          browser,
          user: _,
        }) => {
          test.setTimeout(90_000);
          if (role === 'gm') await openAsGm(page, browser, sheet);
          else await openAsPlayer(page, sheet);
          const main = page.getByRole('main').first();
          await hydrated(main.getByRole('button', { name: 'What is Initiative?' }));
          await expect(page.locator('#sheet-resources')).toBeVisible();

          // Hit points on the first screen
          const { hpCurrent, hpMax } = sheet.updates;
          const hp =
            name === 'desktop'
              ? page.locator('#sheet-hp')
              : page.getByText(`${hpCurrent} / ${hpMax}`).first();
          const box = (await hp.boundingBox())!;
          expect(await page.evaluate(() => window.scrollY)).toBe(0);
          expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

          // The numbers have their names, and nothing is cut sideways
          const numbers = page.getByTestId('combat-stats');
          for (const label of ['AC', 'Initiative', 'Speed', 'Hit dice', 'Pass. Perc.']) {
            await expect(numbers.getByText(label, { exact: true }).first()).toBeVisible();
          }
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ),
          ).toBeLessThanOrEqual(0);

          // What is left is written, and what doesn't apply isn't there
          await expect(
            page
              .locator('#sheet-resources')
              .getByText(/^\d+ of \d+$/)
              .first(),
          ).toBeVisible();
          if (sheet.caster) {
            await expect(page.locator('#sheet-spell-slots')).toContainText('3 of 4');
            await expect(page.locator('#sheet-spell-slots')).toContainText('0 of 3');
          } else {
            await expect(page.getByText(/spell (points|slots)/i)).toHaveCount(0);
            await expect(page.getByRole('button', { name: 'Set up magic' })).toHaveCount(
              role === 'gm' ? 0 : 1,
            );
          }

          // Reading never edits; only the player has the way to edit
          const skill = page.getByTestId('skill-STEALTH');
          const before = await skill.innerText();
          await skill.click();
          await page.getByTestId('save-DEX').click();
          expect(await skill.innerText()).toBe(before);
          await expect(page.getByText('Unsaved changes')).toHaveCount(0);
          await expect(page.getByRole('button', { name: 'Edit skill proficiencies' })).toHaveCount(
            role === 'gm' ? 0 : 1,
          );

          if (role === 'gm') {
            await expectNothingToEdit(main);
            const mark = page.locator('#sheet-inspiration').getByRole('checkbox');
            await expect(mark).toBeChecked({ checked: sheet.updates.inspiration });
            await expect(mark).toBeDisabled();
          }
          await expectOrder(page, expectedOrder(name, role, sheet.caster), {
            oneColumn: name !== 'desktop',
          });
          expect(await violations(page)).toEqual([]);
        });
      }
    }
  });
}

for (const [name, viewport] of Object.entries(SCREENS) as [
  Screen,
  { width: number; height: number },
][]) {
  test.describe(`painel da ficha na mesa, no ${name}`, () => {
    test.use({ viewport, hasTouch: name !== 'desktop' });

    test('os PV aparecem ao abrir, e nada se edita', async ({ page, browser, user: _ }) => {
      const { partyId } = await bringToParty(page, browser, SHEETS[0]);
      await page.goto(partyUrl(partyId));
      await (await hydrated(page.getByRole('button', { name: 'View sheet Matrix Hero' }))).click();
      const panel = page.getByRole('dialog', { name: 'Matrix Hero' });
      await expect(panel.locator('#sheet-resources')).toBeVisible();

      const hp = panel.getByLabel('Hit points', { exact: true });
      await expect(hp).toHaveValue('41');
      await expect(hp).toBeInViewport({ ratio: 1 });
      await expect(panel.locator('#sheet-spell-slots')).toContainText('3 of 4');
      await expectNothingToEdit(panel);
      await expect(panel.getByRole('button', { name: 'Adjust HP' })).toHaveCount(0);
      await expectOrder(page, expectedOrder(name, 'gm', true, true), {
        oneColumn: name !== 'desktop',
      });
      expect(await violations(page, { include: '[role="dialog"]' })).toEqual([]);
    });
  });
}

const TAB_ORDER = {
  desktop: ['side', 'numbers', 'hp', 'magic', 'resources', 'rest'],
  tablet: ['resources', 'magic', 'hp', 'numbers', 'side', 'rest'],
  phone: ['resources', 'magic', 'hp', 'numbers', 'side', 'rest'],
};

for (const name of ['desktop', 'tablet', 'phone'] as const) {
  test.describe(`teclado no ${name}`, () => {
    test.use({ viewport: SCREENS[name], hasTouch: name !== 'desktop' });

    for (const hpCurrent of [41, 0]) {
      test(`com ${hpCurrent} PV, o Tab passa uma vez por cada grupo, na ordem da tela`, async ({
        page,
        user: _,
      }) => {
        const [sheet] = SHEETS;
        await openAsPlayer(page, { ...sheet, updates: { ...sheet.updates, hpCurrent } });
        await expect(page.locator('#sheet-resources')).toBeVisible();
        await (await hydrated(page.getByRole('button', { name: 'Long rest' }))).focus();

        const seen: string[] = [];
        for (let i = 0; i < 120; i++) {
          await page.keyboard.press('Tab');
          const group = await page.evaluate(() => {
            const at = document.activeElement!;
            const of: Record<string, string> = {
              resources: '#sheet-resources',
              magic: '#sheet-spell-slots',
              hp: '#sheet-hp',
              numbers: '[data-testid="combat-stats"]',
              side: '[data-group="side"]',
              rest: '[data-group="rest"]',
            };
            const found = Object.keys(of).find((key) => at.closest(of[key]));
            // Above everything at 0 HP, on one column: in no group
            const mark = /^Death save/.test(at.getAttribute('aria-label') ?? '');
            return found ?? (mark ? 'deathSaves' : null);
          });
          if (group && seen.at(-1) !== group) seen.push(group);
          if (group === 'rest') break;
        }

        const raised = hpCurrent === 0 && name !== 'desktop' ? ['deathSaves'] : [];
        expect(seen).toEqual([...raised, ...TAB_ORDER[name]]);
      });
    }
  });
}

for (const name of ['phone', 'tablet'] as const) {
  test.describe(`ajuda no ${name}`, () => {
    test.use({ viewport: SCREENS[name], hasTouch: true });

    test('toda ajuda do Status abre com um toque e com o teclado', async ({ page, user: _ }) => {
      test.setTimeout(90_000); // some thirty helps, twice each
      await openAsPlayer(page, SHEETS[0]);
      await expect(page.locator('#sheet-resources')).toBeVisible();
      const helps = page
        .getByRole('main')
        .first()
        .getByRole('button', { name: /^What is / });
      await hydrated(helps.first());
      // The test's mouse rests at 0,0, over the menu's rail once the header scrolls away, and opens
      // it over the sheet. A finger rests nowhere
      const { width } = page.viewportSize()!;
      await page.mouse.move(width - 1, 300);
      const count = await helps.count();
      expect(count).toBeGreaterThanOrEqual(8);

      for (let i = 0; i < count; i++) {
        const help = helps.nth(i);
        const label = (await help.getAttribute('aria-label'))!;
        for (const open of [() => help.tap(), () => help.press('Enter')]) {
          await open();
          const tip = page.getByRole('tooltip');
          await expect(tip, label).toBeVisible();
          // More than the name: an explanation, and a short one
          const text = (await tip.innerText()).trim();
          expect(text.length, label).toBeGreaterThan(label.length);
          expect(text.length, label).toBeLessThanOrEqual(400);
          await page.keyboard.press('Escape');
          await expect(tip, label).toHaveCount(0);
        }
      }
    });
  });
}
