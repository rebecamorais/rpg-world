import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * Components use the semantic tokens from app/globals.css (bg-card, text-muted-foreground,
 * text-danger-flare...), never the raw Tailwind palette or hard-coded colors, so a color
 * decision lives in one place.
 */
const ROOTS = ['app', 'src/frontend'];

const PALETTE =
  'zinc|slate|gray|grey|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black';
const UTILITY =
  'bg|text|border|border-[trblxy]|ring|ring-offset|outline|from|via|to|fill|stroke|shadow|divide|placeholder|decoration|caret|accent';
const RAW_PALETTE = new RegExp(
  `\\b(?:${UTILITY})-(?:${PALETTE})(?:-\\d{2,3})?(?:/[\\d.]+)?\\b`,
  'g',
);
// Arbitrary colors in a class, e.g. bg-[#08080a] or shadow-[0_0_8px_rgba(0,0,0,0.5)]
const ARBITRARY_COLOR = /\b[a-z-]+-\[[^\]]*(?:#[0-9a-fA-F]{3,8}|rgba?\()[^\]]*\]/g;

// A status color as text or icon in any way but its `-flare`: `text-destructive`, `text-danger-muted`,
// a see-through `text-danger-flare/40`, and the same through a CSS variable: `text-(--danger)`,
// `text-[var(--destructive)]`, `[color:var(--danger)]`
const STATUS = 'danger|warning|success|info|destructive';
const NOT_FLARE = `(?:${STATUS})(?:-(?:surface|muted))?(?![\\w-])`;
const VARIABLE = `--(?:color-)?${NOT_FLARE}`;
const LOW_CONTRAST_STATUS = new RegExp(
  [
    `\\b(?:text|fill|stroke|placeholder|decoration|caret)-(?:${NOT_FLARE}(?:/[\\w.%[\\]]+)?`,
    `(?:${STATUS})-flare/[\\w.%[\\]]+`,
    `\\((?:color:)?${VARIABLE}\\)`,
    `\\[(?:color:)?var\\(${VARIABLE}[^\\]]*\\])`,
  ].join('|') + `|\\[(?:color|fill|stroke):var\\(${VARIABLE}[^\\]]*\\]`,
  'g',
);

// The line that shows a control's state (the empty death-save circles, an invalid field's outline)
// needs 3:1 against the surface (WCAG 1.4.11): a see-through status color falls under it
// (`border-danger/60` was 2.47:1 on the dark card). Lines use the plain or `-flare` status color,
// whole; the frame of a card uses `-muted`. `border-destructive` itself would pass (3.67:1 to 4.83:1),
// but by convention `destructive` is the fill token, the one under white text, and lines and text take
// the status colors: one name per job keeps a later change to the fill from moving the lines.
const BOUNDARY = 'border(?:-[trblxyse])?|outline|ring|ring-offset|divide';
const LOW_CONTRAST_BOUNDARY = new RegExp(
  `\\b(?:${BOUNDARY})-(?:(?:${STATUS})(?:-flare)?/[\\w.%[\\]]+|destructive(?![\\w-]))`,
  'g',
);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [full] : [];
  });
}

function violations(pattern: RegExp) {
  return ROOTS.flatMap(sourceFiles).flatMap((file) => {
    const matches = readFileSync(file, 'utf8').match(pattern) ?? [];
    return matches.map((match) => `${file}: ${match}`);
  });
}

describe('design tokens', () => {
  it('nenhum componente usa a paleta crua do Tailwind', () => {
    expect(violations(RAW_PALETTE)).toEqual([]);
  });

  it('nenhum componente usa cor fixa em classe arbitrária', () => {
    expect(violations(ARBITRARY_COLOR)).toEqual([]);
  });

  // `destructive` is a fill for white text: as text it stays under 4.5:1 on every dark surface
  // (3.7:1 to 4.1:1) and on the light theme's cards (4.39:1), and the plain status colors do on the
  // light surfaces. Text and icons use the adjusted variant, `text-danger-flare` for an error, which
  // passes WCAG AA in both themes.
  it('texto de erro ou de estado usa a variante -flare, nunca a cor de preenchimento', () => {
    expect(violations(LOW_CONTRAST_STATUS)).toEqual([]);
  });

  it.each([
    'text-destructive',
    'hover:text-danger',
    'text-danger/80',
    'text-danger-muted',
    'text-warning-surface',
    'text-danger-flare/40',
    'fill-success',
    'text-(--danger)',
    'text-(color:--destructive)',
    'text-(--color-danger-muted)',
    'text-[var(--destructive)]',
    'text-[color:var(--danger)]',
    '[color:var(--danger)]',
  ])('a regra do texto de estado pega %s', (name) => {
    expect(`flex ${name} text-sm`.match(LOW_CONTRAST_STATUS)).toHaveLength(1);
  });

  it.each([
    'text-danger-flare',
    'hover:text-warning-flare',
    'text-destructive-foreground',
    'bg-destructive',
    'border-danger-muted',
    'text-information',
    'text-(--danger-flare)',
    'text-[var(--danger-flare)]',
    '[color:var(--danger-flare)]',
    'bg-[var(--danger)]',
  ])('a regra do texto de estado deixa passar %s', (name) => {
    expect(`flex ${name} text-sm`.match(LOW_CONTRAST_STATUS)).toBeNull();
  });

  it('borda, contorno e anel de estado usam a cor inteira, nunca transparente nem destructive', () => {
    expect(violations(LOW_CONTRAST_BOUNDARY)).toEqual([]);
  });

  it.each([
    'border-danger/60',
    'hover:border-success/50',
    'border-t-warning/40',
    'border-danger-flare/70',
    'outline-destructive',
    'focus-visible:outline-destructive',
    'ring-destructive/20',
    'border-destructive',
    'ring-offset-info/30',
  ])('a regra da borda de estado pega %s', (name) => {
    expect(`flex ${name} rounded`.match(LOW_CONTRAST_BOUNDARY)).toHaveLength(1);
  });

  it.each([
    'border-danger',
    'border-danger-flare',
    'border-danger-muted',
    'border-warning-muted/50',
    'outline-danger-flare',
    'ring-success',
    'bg-destructive/95',
    'border-destructive-foreground',
  ])('a regra da borda de estado deixa passar %s', (name) => {
    expect(`flex ${name} rounded`.match(LOW_CONTRAST_BOUNDARY)).toBeNull();
  });

  // Tailwind v4 reads `max-h-[--x]` as the literal `--x`, an invalid value the browser drops: the
  // select's height cap vanished this way and the list of weapons grew past the screen. Write
  // `max-h-(--x)` or `max-h-[var(--x)]`. Arbitrary properties (`md:[--x:1rem]`) don't match.
  it('nenhuma classe usa variável CSS sem var() (sintaxe do Tailwind v3)', () => {
    expect(violations(/\b[a-z][a-z-]*-\[--[\w-]+\]/g)).toEqual([]);
  });
});
