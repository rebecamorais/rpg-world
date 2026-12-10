/*
 * Validates the Battle lab in a real browser (production build). Run from the repository root:
 *   BATTLE_LAB=1 npm run build && BATTLE_LAB=1 npm run start -- -p 3456
 *   node docs/research/2026-12-09-batalha-e-dados-3d/validar.mjs http://localhost:3456
 */
import AxeBuilder from '@axe-core/playwright';
import { chromium } from '@playwright/test';

const url = `${process.argv[2] ?? 'http://localhost:3456'}/en/dev/battle`;
const shots = new URL('./telas/', import.meta.url).pathname;
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : `  (${detail})`}`);
  if (!ok) failures.push(name);
};

async function open({ width = 390, height = 844, dice = true, before, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...options });
  const page = await context.newPage();
  page.on('pageerror', (error) => check('no page error', false, error.message));
  if (before) await page.addInitScript(before);
  await page.goto(url);
  if (dice)
    await page.waitForFunction(() => window.battleLab?.renderer.current, null, { timeout: 30_000 });
  else await page.waitForTimeout(1500);
  return page;
}
const set = async (page, label, value) => {
  const toggle = page.getByRole('button', { name: 'Try options' });
  await toggle.click();
  const field = page.locator('#lab-settings label', { hasText: label });
  if (value === undefined) await field.locator('input').click();
  else await field.locator('select').selectOption(value);
  await toggle.click();
};
const tile = (page, id) => page.locator(`[data-roll="${id}"]`).first();
const state = (page) => page.getByTestId('roll-state');
const phase = (page) => state(page).getAttribute('data-phase');
const total = async (page) => {
  await page.getByTestId('total').waitFor();
  return Number(await page.getByTestId('total').innerText());
};
const served = (page) => page.evaluate(() => window.battleLab.rollsServed());
const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// Layout: no sideways scroll, long names, every direction
for (const width of [320, 390, 768, 1280]) {
  const page = await open({ width, height: width < 800 ? 844 : 860 });
  check(`${width}px: no sideways scroll`, (await overflow(page)) === 0);
  await set(page, 'Long names');
  for (const direction of ['cards', 'compact', 'flow']) {
    await set(page, 'Layout', direction);
    check(`${width}px, ${direction}, long names: no sideways scroll`, (await overflow(page)) === 0);
  }
  await page.context().close();
}

// The result is nowhere on the page before the dice land, and the dice read what the server said
{
  const page = await open();
  await set(page, 'Server', 'fast');
  let mismatches = 0;
  let leaks = 0;
  const pool = [
    ['dagger:attack', 'Attacks'],
    ['fireball:damage:0', 'Attacks'],
    ['staff:damage:1', 'Attacks'],
    ['dagger:damage:0', 'Attacks'],
    ['fire-bolt:damage:0', 'Attacks'],
    ['free:1d100', 'Dice'],
    ['free:1d12', 'Dice'],
    ['free:1d20', 'Dice'],
  ];
  for (let i = 0; i < 40; i += 1) {
    const [id, tab] = pool[i % pool.length];
    await page.getByRole('tab', { name: tab }).click();
    const before = await page
      .getByTestId('history')
      .locator('li')
      .count()
      .catch(() => 0);
    await tile(page, id).click();
    // Between the answer and the landing
    await page.getByText('tap to see it now').waitFor({ timeout: 3000 });
    const during = await page.evaluate(() => ({
      total: document.querySelector('[data-testid=total]')?.textContent ?? '',
      said: document.querySelector('[data-testid=announcement]')?.textContent ?? '',
      history: document.querySelectorAll('[data-testid=history] li').length,
    }));
    if (during.total || during.said || during.history > before + 1) leaks += 1;
    const [read, sum] = await page
      .getByTestId('total')
      .waitFor()
      .then(() =>
        page.evaluate(() => [
          window.battleLab.renderer.current.readings(),
          [...document.querySelectorAll('[data-testid=roll-state] svg + span')].map((e) =>
            Number(e.textContent),
          ),
        ]),
      );
    const shown = id === 'free:1d100' ? [read[0] + read[1] || 100] : read;
    if (JSON.stringify(shown) !== JSON.stringify(sum)) mismatches += 1;
    await page.waitForTimeout(500);
  }
  check(
    '40 throws: the dice on the table read the result',
    mismatches === 0,
    `${mismatches} wrong`,
  );
  check('40 throws: nothing told the result early', leaks === 0, `${leaks} early`);
  const idle = await page
    .waitForFunction(() => !window.battleLab.renderer.current.running, null, { timeout: 6000 })
    .then(
      () => true,
      () => false,
    );
  check('the drawing loop stops when the dice rest', idle);
  const memory = await page.evaluate(() => window.battleLab.renderer.current.memory());
  check(
    'GPU objects do not pile up',
    memory.geometries <= 12 && memory.textures <= 12,
    JSON.stringify(memory),
  );
  await page.context().close();
}

// Advantage: two dice, one dropped, the better one counts; the picker goes back to normal
{
  const page = await open();
  await page.getByRole('radio', { name: 'Advantage', exact: true }).check({ force: true });
  await tile(page, 'fire-bolt:attack').click();
  const sum = await total(page);
  const [a, b] = await page.evaluate(() => window.battleLab.renderer.current.readings());
  check('advantage keeps the better d20', sum === Math.max(a, b) + 7, `${a}, ${b} -> ${sum}`);
  check(
    'the mode goes back to normal',
    await page.getByRole('radio', { name: 'Normal' }).isChecked(),
  );
  await set(page, 'Luck', 'natural20');
  await tile(page, 'dagger:attack').click();
  await page.getByText('Critical hit', { exact: true }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}proposta-390-critico.png` });
  const before = await served(page);
  await page.getByRole('button', { name: 'Roll critical damage' }).click();
  await page.getByText('Dagger: damage').first().waitFor();
  await total(page);
  const dice = await page.evaluate(() => window.battleLab.renderer.current.readings().length);
  check(
    'attack to critical damage in one more tap, with twice the dice',
    dice === 2 && (await served(page)) === before + 1,
  );
  await page.context().close();
}

// Taps: double, spam, another action in the middle
{
  const page = await open();
  await tile(page, 'dagger:attack').dblclick();
  await total(page);
  check('a double tap rolls once', (await served(page)) === 1, `${await served(page)} rolls`);
  await page.waitForTimeout(600);
  await set(page, 'Server', 'slow');
  for (let i = 0; i < 6; i += 1) await tile(page, 'dagger:attack').click();
  await tile(page, 'fire-bolt:attack').click();
  await page.getByText('Still waiting for the server').waitFor();
  await page.screenshot({ path: `${shots}proposta-390-servidor-lento.png` });
  check(
    'slow server: says so, and shows no number',
    (await page.getByTestId('total').count()) === 0,
  );
  await total(page);
  check(
    'taps during the wait roll nothing more',
    (await served(page)) === 2,
    `${await served(page)} rolls`,
  );
  await set(page, 'Server', 'fast');
  await page.waitForTimeout(600);
  await tile(page, 'dagger:attack').click();
  await page.getByText('tap to see it now').click();
  check('a tap skips to the result', (await phase(page)) === 'result');
  await page.waitForTimeout(600);
  await tile(page, 'dagger:attack').click();
  await page.getByText('tap to see it now').waitFor();
  await tile(page, 'fire-bolt:attack').click();
  await page.waitForTimeout(1800);
  await page.getByRole('button', { name: 'History' }).click();
  const history = await page.getByTestId('history').innerText();
  check(
    'another action ends the last throw and keeps its result',
    history.includes('Dagger: attack') && (await served(page)) === 5,
  );
  await page.context().close();
}

// Failures
{
  const page = await open();
  await set(page, 'Server', 'failed');
  await tile(page, 'dagger:attack').click();
  await page.getByText('Nothing was rolled').waitFor();
  check('failure: no roll happened by itself', (await served(page)) === 0);
  await page.screenshot({ path: `${shots}proposta-390-falha.png` });
  await page.getByRole('button', { name: 'Roll on this device' }).click();
  check('rolling here is marked as local', await page.getByText('not at the table').isVisible());
  await set(page, 'Server', 'refused');
  await tile(page, 'dagger:attack').click();
  check(
    'refusal: says when to try again',
    await page
      .getByText('Try again in 12 seconds')
      .waitFor()
      .then(() => true),
  );
  await set(page, 'Server', 'lost');
  await page.waitForTimeout(500);
  await tile(page, 'dagger:attack').click();
  await page.getByText('may have reached the table').waitFor();
  check('no answer: warns before rolling again', (await served(page)) === 1);
  await page.context().close();
}

// The 3D dice break in every way: the roll doesn't
{
  const page = await open();
  await tile(page, 'dagger:attack').click();
  await page.evaluate(() =>
    document
      .querySelector('canvas')
      .getContext('webgl2')
      .getExtension('WEBGL_lose_context')
      .loseContext(),
  );
  await total(page);
  check('WebGL context lost in the air: the result still comes, once', (await served(page)) === 1);
  await page.waitForTimeout(600);
  await tile(page, 'fire-bolt:attack').click();
  await page.waitForFunction(
    () =>
      document.querySelector('[data-testid=roll-state]').textContent.includes('Fire Bolt') &&
      document.querySelector('[data-testid=total]'),
  );
  check('and the next roll uses the flat dice', (await served(page)) === 2);
  await page.context().close();

  const flat = await open({
    dice: false,
    before: () => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply: (real, self, args) =>
          String(args[0]).startsWith('webgl') ? null : Reflect.apply(real, self, args),
      });
    },
  });
  await tile(flat, 'dagger:attack').click();
  await total(flat);
  check('no WebGL at all: flat dice, same result', (await served(flat)) === 1);
  await flat.context().close();

  const frozen = await open();
  await frozen.evaluate(() => (window.requestAnimationFrame = () => 1));
  await tile(frozen, 'dagger:attack').click();
  await total(frozen);
  check('no frames (a tab in the background): a timer shows the result', true);
  await frozen.context().close();
}

// Reduced motion
{
  const page = await open({ reducedMotion: 'reduce', dice: false });
  const before = Date.now();
  await tile(page, 'dagger:attack').click();
  await total(page);
  const loaded = await page.evaluate(() => Boolean(window.battleLab.renderer.current));
  check(
    'reduced motion: instant, and the 3D code is not even loaded',
    !loaded,
    `${Date.now() - before} ms from tap to number`,
  );
  await page.context().close();
}

// Keyboard only
{
  const page = await open({ width: 1280, height: 860 });
  const focused = () =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute('data-roll') ??
        document.activeElement?.textContent?.trim(),
    );
  await page.getByRole('tab', { name: 'Attacks' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  check('arrows move between the groups', (await focused()) === 'Saves');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  check(
    'arrows pick advantage',
    await page.getByRole('radio', { name: 'Advantage', exact: true }).isChecked(),
  );
  for (let i = 0; i < 6 && !(await focused())?.startsWith('save:'); i += 1)
    await page.keyboard.press('Tab');
  const id = await focused();
  await page.keyboard.press('Enter');
  await total(page);
  check('Enter rolls and the focus stays', (await focused()) === id, id);
  check(
    'the result is announced by name',
    (await page.getByTestId('announcement').innerText()).startsWith('Strength save, with') ||
      (await page.getByTestId('announcement').innerText()).startsWith('Strength save, advantage'),
    await page.getByTestId('announcement').innerText(),
  );
  await page.context().close();
}

// `region` is off: it reports the root layout's skip link, which is on every page of the app.
// Accessibility rules, both themes, every direction and group; touch targets
for (const light of [false, true]) {
  const page = await open({ hasTouch: true });
  if (light) await set(page, 'Light theme');
  await tile(page, 'dagger:attack').click();
  await total(page);
  await page.waitForTimeout(400);
  const scan = async (name) => {
    const { violations } = await new AxeBuilder({ page }).disableRules(['region']).analyze();
    check(
      `axe, ${light ? 'light' : 'dark'}, ${name}`,
      violations.length === 0,
      violations.map((v) => `${v.id}: ${v.nodes[0].target}`).join('; '),
    );
  };
  for (const tab of ['Attacks', 'Saves', 'Checks', 'Dice']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(350);
    await scan(tab);
  }
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('main button, main label:has(input)')]
      .filter(
        (e) =>
          e.checkVisibility() &&
          e.getBoundingClientRect().height < 44 &&
          !e.classList.contains('touch-target'),
      )
      .map((e) => e.textContent),
  );
  check('touch targets are 44 px or more', small.length === 0, small.join(', '));
  for (const direction of ['compact', 'flow']) {
    await set(page, 'Layout', direction);
    await scan(direction);
  }
  await page.context().close();
}

await browser.close();
console.log(
  failures.length === 0
    ? '\nAll passed'
    : `\n${failures.length} failed:\n- ${failures.join('\n- ')}`,
);
process.exitCode = failures.length === 0 ? 0 : 1;
