import type { DiceTheme } from './dice-mesh';

type Rgb = readonly [number, number, number];

/** Any CSS color as plain sRGB: canvas and three.js don't read `oklch()` or `color-mix()`. */
function toRgb(element: Element, color: string): Rgb {
  const probe = document.createElement('span');
  probe.style.color = color;
  element.append(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  dot.fillStyle = resolved;
  dot.fillRect(0, 0, 1, 1);
  const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const mix = (color: Rgb, other: number, share: number): Rgb => {
  const [r, g, b] = color.map((c) => Math.round(c + (other - c) * share));
  return [r, g, b];
};
const css = (color: Rgb) => `rgb(${color.join(', ')})`;

/** White on this color, as WCAG counts it. */
export function whiteContrast(color: Rgb) {
  const [r, g, b] = color.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/**
 * The closest shade where white numbers still read: the lamp on the top face washes out about half
 * of the contrast, so it asks for twice the usual 4.5:1. Whatever color is picked, it can be read.
 */
export function readableBody(color: Rgb): Rgb {
  let body = color;
  while (whiteContrast(body) < 9) body = mix(body, 0, 0.06);
  return body;
}

/** The look of a set of dice of this color, with the fonts and colors `element` inherits. */
export function diceTheme(element: Element, color: string): DiceTheme {
  const body = readableBody(toRgb(element, color));
  return {
    body: css(body),
    shade: css(mix(body, 0, 0.4)),
    edge: css(mix(body, 255, 0.3)),
    ink: css([255, 255, 255]),
    glow: css(toRgb(element, 'var(--warning)')),
    font: getComputedStyle(element).getPropertyValue('--font-cinzel') || 'serif',
  };
}
