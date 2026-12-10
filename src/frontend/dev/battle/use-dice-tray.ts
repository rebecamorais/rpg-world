'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';

import type { DiceTheme } from './dice/dice-mesh';
import type { DiceRenderer } from './dice/dice-renderer';

export type TrayStatus = 'off' | 'loading' | 'ready' | 'unavailable';

type Rgb = [number, number, number];

/** A design token as plain sRGB: canvas and three.js don't read `oklch()` or `color-mix()`. */
function resolveColor(element: Element, token: string): Rgb {
  const probe = document.createElement('span');
  probe.style.color = `var(${token})`;
  element.append(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  dot.fillStyle = color;
  dot.fillRect(0, 0, 1, 1);
  const [r, g, b] = dot.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

const mix = (color: Rgb, other: number, share: number) =>
  color.map((c) => Math.round(c + (other - c) * share)) as Rgb;
const css = (color: Rgb) => `rgb(${color.join(', ')})`;

/** White on this color, as WCAG counts it. */
function whiteContrast(color: Rgb) {
  const [r, g, b] = color.map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/**
 * The character's color, dark enough for white numbers under the light: the lamp on the top face
 * washes out about half of the contrast, so it asks for twice the usual 4.5:1.
 */
function themeOf(canvas: HTMLCanvasElement): DiceTheme {
  const holder = canvas.parentElement!;
  let body = resolveColor(holder, '--character-color');
  while (whiteContrast(body) < 9) body = mix(body, 0, 0.06);
  return {
    body: css(body),
    shade: css(mix(body, 0, 0.4)),
    edge: css(mix(body, 255, 0.3)),
    ink: css([255, 255, 255]),
    glow: css(resolveColor(holder, '--warning')),
    font: getComputedStyle(holder).getPropertyValue('--font-cinzel') || 'serif',
  };
}

/**
 * Loads the 3D dice when the person chose them, after the page is idle, and frees them when they
 * stop being used. Anything that goes wrong here ends in `unavailable`, and the flat dice do the
 * job: the tray never holds a roll.
 */
export function useDiceTray(wanted: boolean, canvas: RefObject<HTMLCanvasElement | null>) {
  const renderer = useRef<DiceRenderer | null>(null);
  const [status, setStatus] = useState<TrayStatus>('off');
  const [loadMs, setLoadMs] = useState<number | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    let made: DiceRenderer | null = null;
    const load = async () => {
      setStatus('loading');
      const before = performance.now();
      try {
        const [{ DiceRenderer: Renderer }] = await Promise.all([
          import('./dice/dice-renderer'),
          document.fonts.ready,
        ]);
        if (gone || !canvas.current) return;
        made = new Renderer(canvas.current, themeOf(canvas.current), () => {
          renderer.current = null;
          setStatus('unavailable');
        });
        made.warm();
        renderer.current = made;
        setLoadMs(performance.now() - before);
        setStatus('ready');
      } catch {
        made?.dispose();
        if (!gone) setStatus('unavailable');
      }
    };
    // Safari has no requestIdleCallback
    const later = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const ticket = later(() => void load());
    return () => {
      gone = true;
      cancel(ticket);
      made?.dispose();
      renderer.current = null;
      setStatus('off');
    };
  }, [wanted, canvas]);

  return { renderer, status, loadMs };
}
