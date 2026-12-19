import type { Page } from '@playwright/test';
import sharp from 'sharp';

import { type Rgb, contrastRatio, over } from '@frontend/lib/contrast';

import { characterUrl, createCharacter, expect, test } from './support/fixtures';
import { damagedHomebrew } from './support/homebrew';

// The open spell card's text against what is really painted behind it. Instead of trying every
// drawing, the effect is swapped for the worst one there can be: a solid sheet of the color
// nearest to the text's, pure white on the dark theme and pure black on the light one. A drawing
// added later can't be worse. Then the letters are hidden, the card is photographed, and each
// line's color is compared with the worst pixel of its own box.

/** Between them: every chip, the damage, "at higher levels", a condition and the card's buttons. */
const SPELLS = [
  ['detect-magic', 'Detect Magic'],
  ['burning-hands', 'Burning Hands'],
  ['entangle', 'Entangle'],
] as const;

interface Line {
  text: string;
  color: [number, number, number, number];
  box: { x: number; y: number; width: number; height: number };
}

/** Every visible line of the card, with its color; then hides the letters and icons. */
const takeLines = (page: Page, name: string) =>
  page.getByRole('article', { name }).evaluate((card) => {
    const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgba = (color: string) => {
      dot.clearRect(0, 0, 1, 1);
      dot.fillStyle = color;
      dot.fillRect(0, 0, 1, 1);
      return [...dot.getImageData(0, 0, 1, 1).data].map((v) => v / 255);
    };
    const origin = card.getBoundingClientRect();
    const lines = [];
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement!;
      if (!node.textContent?.trim() || parent.closest('.sr-only')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const { x, y, width, height } of range.getClientRects()) {
        if (width < 2 || height < 2) continue;
        lines.push({
          text: node.textContent.trim().slice(0, 30),
          color: rgba(getComputedStyle(parent).color),
          box: { x: x - origin.x, y: y - origin.y, width, height },
        });
      }
    }
    for (const element of card.querySelectorAll<HTMLElement>('*')) {
      element.style.setProperty('transition', 'none', 'important');
      element.style.setProperty('color', 'transparent', 'important');
    }
    return lines;
  }) as Promise<Line[]>;

async function measure(page: Page, name: string) {
  const lines = await takeLines(page, name);
  const photo = await page.getByRole('article', { name }).screenshot({ scale: 'css' });
  const { data, info } = await sharp(photo)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return lines.map(({ text, box, color: [r, g, b, alpha] }) => {
    let ratio = 21;
    const right = Math.min(info.width, Math.ceil(box.x + box.width));
    const bottom = Math.min(info.height, Math.ceil(box.y + box.height));
    for (let y = Math.max(0, Math.floor(box.y)); y < bottom; y += 1) {
      for (let x = Math.max(0, Math.floor(box.x)); x < right; x += 1) {
        const at = (y * info.width + x) * 3;
        const behind: Rgb = { r: data[at] / 255, g: data[at + 1] / 255, b: data[at + 2] / 255 };
        ratio = Math.min(ratio, contrastRatio(over({ r, g, b }, alpha, behind), behind));
      }
    }
    return { spell: name, text, ratio: Math.round(ratio * 100) / 100 };
  });
}

for (const [theme, worst] of [
  ['dark', '#ffffff'],
  ['light', '#000000'],
] as const) {
  for (const width of [1280, 390]) {
    test(`tema ${theme}, ${width} px: o texto da magia aberta passa de 4,5:1 com qualquer desenho atrás`, async ({
      page,
      context,
      baseURL,
      user,
    }) => {
      const id = await createCharacter(page, 'Reader');
      for (const [spell] of SPELLS) {
        const learn = await page.request.post(`/api/characters/${id}/spells`, {
          data: { id: `dnd5e:srd-5.1:spell:${spell}`, action: 'learn' },
        });
        expect(learn.ok()).toBe(true);
      }
      // The card of damaged homebrew adds two red messages, closed and open
      await damagedHomebrew(page, user.id, id);
      await context.addCookies([{ name: 'theme', value: theme, url: baseURL! }]);
      await page.setViewportSize({ width, height: 900 });
      await page.goto(characterUrl(id, '/spells'));
      const lines = [];
      for (const name of [...SPELLS.map(([, name]) => name), 'Cracked Ribbon']) {
        const card = page.getByRole('article', { name });
        await card.getByRole('button', { name: `Expand ${name}` }).click();
        const effect = card.locator('[data-enter]');
        await expect(effect).toBeAttached();
        await effect.evaluate((layer, color) => {
          layer.replaceChildren();
          layer.setAttribute('style', `background: ${color} !important`);
        }, worst);
        await card.evaluate((element) =>
          Promise.all(
            element.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})),
          ),
        );
        lines.push(...(await measure(page, name)));
      }
      expect(lines.map(({ text }) => text)).toEqual(
        expect.arrayContaining([
          'Detect Magic',
          'Concentration',
          'Ritual',
          'Fire',
          'Forget spell',
          'Damaged data',
        ]),
      );
      expect(lines.filter(({ ratio }) => ratio < 4.5)).toEqual([]);
    });
  }
}
