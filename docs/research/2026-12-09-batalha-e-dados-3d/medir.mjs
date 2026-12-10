/*
 * Measures the Battle lab (production build, same server as validar.mjs):
 *   node docs/research/2026-12-09-batalha-e-dados-3d/medir.mjs http://localhost:3456
 * Headless Chromium here draws WebGL on the CPU (SwiftShader): its frame times are a floor, not
 * what a phone or a graphics card does.
 */
import { chromium } from '@playwright/test';

const url = `${process.argv[2] ?? 'http://localhost:3456'}/en/dev/battle`;
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const at = (list, p) => [...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * p)];
const scripts = () =>
  performance
    .getEntriesByType('resource')
    .filter((r) => r.name.includes('.js'))
    .map((r) => [r.name, r.encodedBodySize, r.decodedBodySize]);

// Payload: with the flat dice nothing of the 3D may load
{
  const flat = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
  await flat.goto(url);
  await flat.waitForTimeout(2500);
  const base = await flat.evaluate(scripts);
  const rich = await (await browser.newContext()).newPage();
  await rich.goto(url);
  await rich.waitForFunction(() => window.battleLab?.renderer.current);
  const names = new Set(base.map(([name]) => name));
  const lazy = (await rich.evaluate(scripts)).filter(([name]) => !names.has(name));
  const sum = (list, i) => list.reduce((total, row) => total + row[i], 0);
  console.log('page scripts', kb(sum(base, 1)), 'compressed;', base.length, 'files');
  console.log(
    '3D scripts, lazy',
    kb(sum(lazy, 1)),
    'compressed,',
    kb(sum(lazy, 2)),
    'raw;',
    lazy.length,
    'files',
  );
  console.log('3D models, images, sounds: 0 files');
}

async function session(name, { throttle = 1, width = 390, height = 844 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.goto(url);
  await page.waitForFunction(() => window.battleLab?.renderer.current, null, { timeout: 60_000 });
  const toggle = page.getByRole('button', { name: 'Try options' });
  const facts = async () => {
    await toggle.click();
    const text = await page.getByTestId('lab-facts').innerText();
    await toggle.click();
    return text;
  };
  console.log(`\n${name}: ${(await facts()).split('.')[0]}`);
  for (const look of ['instant', 'quick', 'immersive']) {
    await toggle.click();
    await page
      .locator('#lab-settings label', { hasText: 'Dice' })
      .first()
      .locator('select')
      .selectOption(look);
    await toggle.click();
    if (look === 'immersive')
      await page.waitForFunction(() => window.battleLab.renderer.current, null, {
        timeout: 60_000,
      });
    const shown = [];
    const cost = { throwMs: [], drawMs: [], frameMs: [] };
    for (let i = 0; i < 8; i += 1) {
      await page
        .locator(`[data-roll="${i % 2 ? 'fireball:damage:0' : 'fire-bolt:attack'}"]`)
        .click();
      await page.getByTestId('total').waitFor({ timeout: 20_000 });
      shown.push(Number(/shown in (\d+)/.exec(await facts())[1]));
      if (look === 'immersive') {
        const stats = await page.evaluate(() => window.battleLab.renderer.current.stats);
        cost.throwMs.push(stats.throwMs);
        cost.drawMs.push(...stats.drawMs);
        cost.frameMs.push(...stats.frameMs);
      }
      await page.waitForTimeout(500);
    }
    console.log(
      `  ${look}: tap to number, first ${shown[0]} ms, then ${at(shown.slice(1), 0.5)} ms (middle), ${at(shown, 1)} ms (worst)`,
    );
    if (look === 'immersive') {
      for (const [key, list] of Object.entries(cost)) {
        console.log(
          `    ${key}: middle ${at(list, 0.5).toFixed(1)}, p95 ${at(list, 0.95).toFixed(1)}`,
        );
      }
      const before = await cdp.send('Runtime.getHeapUsage');
      for (let i = 0; i < 30; i += 1) {
        await page
          .locator(`[data-roll="${i % 2 ? 'fireball:damage:0' : 'fire-bolt:attack'}"]`)
          .click();
        await page.getByTestId('total').waitFor({ timeout: 20_000 });
        await page.waitForTimeout(460);
      }
      await cdp.send('HeapProfiler.collectGarbage');
      const after = await cdp.send('Runtime.getHeapUsage');
      console.log(
        `    30 more throws: heap ${kb(before.usedSize)} -> ${kb(after.usedSize)} after collecting, GPU ${JSON.stringify(await page.evaluate(() => window.battleLab.renderer.current.memory()))}`,
      );
    }
  }
  await context.close();
}

await session('Phone size, this computer');
await session('Phone size, CPU 4x slower', { throttle: 4 });
await browser.close();
