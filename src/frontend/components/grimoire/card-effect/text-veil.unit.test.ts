import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

import {
  type Rgb,
  SURFACES,
  contrastRatio,
  flare,
  fromOklch,
  over,
  parseHex,
  toHex,
} from '@frontend/lib/contrast';

// The veil under the text of an open card, read from the CSS itself, against the worst an effect
// could paint behind it: pure white on the dark theme, pure black on the light one. What passes
// here passes over every drawing, also one added later. e2e/spell-contrast.e2e.test.ts checks on
// the real card that the text does sit on the veil.
const css = readFileSync(join(import.meta.dirname, 'effects.module.css'), 'utf-8');
const veils = [...css.matchAll(/--veil: color-mix\(in srgb, ([^,]+), transparent (\d+)%\)/g)].map(
  ([, color, gone]) => ({ color, alpha: 1 - Number(gone) / 100 }),
);
const tinted = () => {
  const colors: Rgb[] = [];
  for (let h = 0; h < 360; h += 10)
    for (let l = 0.05; l <= 0.97; l += 0.08)
      for (const c of [0, 0.12, 0.2, 0.37]) colors.push(fromOklch({ l, c, h }));
  return colors;
};

it.each([
  ['dark', '#ffffff', 'var(--card)', ['#fafafa', '#a1a1aa']],
  ['light', '#000000', 'var(--card)', ['#09090b', '#52525b']],
  ['light', '#000000', '#e4e4e7', ['#09090b', '#52525b']],
] as const)('%s theme, over %s, veil of %s: all text at 4.5:1', (theme, worst, color, inks) => {
  const { alpha } = veils.find((veil) => veil.color === color)!;
  const base = color === 'var(--card)' ? SURFACES[theme].card : parseHex(color);
  const behind = over(base, alpha, parseHex(worst));
  const texts = [...inks.map(parseHex), ...tinted().map((c) => flare(c, theme))];
  expect(
    texts
      .filter((text) => contrastRatio(text, behind) < 4.5)
      .map((text) => `${toHex(text)}: ${contrastRatio(text, behind).toFixed(2)}`),
  ).toEqual([]);
  // The rules text, the one people read for long: the stricter 7:1
  expect(contrastRatio(over(parseHex(inks[0]), 0.9, behind), behind)).toBeGreaterThanOrEqual(7);
});
