/*
 * The spell entries in the text of an SRD PDF, to compare the content files with the rules' own
 * words. The text is what `pypdf` extracts, with a line `=== page 144 ===` before each page.
 */

interface PdfSpell {
  page: number;
  level: number;
  /** From the duration on, in one line, hyphenation undone. */
  text: string;
}

const PAGE = /^=== (?:.* )?page (\d+) ===$/i;
/** The line under a spell's name: "3rd-level evocation", "Level 3 Evocation (Sorcerer, Wizard)". */
const LEVEL =
  /^(?:(\d)(?:st|nd|rd|th)-level [a-z]+|Level (\d) [A-Z][a-z]+ \(|[A-Z][a-z]+ cantrip$|[A-Z][a-z]+ Cantrip \()/;
/** A stat block the two-column page prints in the middle of a spell ("Otherworldly Steed", p. 131). */
const STAT_BLOCK = /\n[^\n]+\n(?:Tiny|Small|Medium|Large|Huge)[^\n]*, (?:Unaligned|Neutral)\n/;

/** Letters only: the PDF breaks and spaces some names its own way. */
const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

/** The entry of each named spell, by its name. A name with no entry is left out. */
export function pdfSpells(pdfText: string, names: readonly string[]): Map<string, PdfSpell> {
  const byKey = new Map(names.map((name) => [nameKey(name), name]));
  // The 5.1 writes a space as a tab, a return and two spaces, and a hyphen as four characters
  const lines = pdfText
    .replace(/[^\S\n]+/g, ' ')
    .replace(/[-\u00ad\u2010\u2011]+/g, '-')
    .split('\n')
    .map((line) => line.trim());
  const spells = new Map<string, PdfSpell>();
  const starts: { name: string; line: number; page: number; level: number }[] = [];
  let page = 0;
  lines.forEach((line, i) => {
    page = Number(PAGE.exec(line)?.[1] ?? page);
    const level = LEVEL.exec(lines[i + 1] ?? '');
    if (!level) return;
    const name = byKey.get(nameKey(line));
    if (name) starts.push({ name, line: i, page, level: Number(level[1] ?? level[2] ?? 0) });
  });
  starts.forEach(({ name, line, page: on, level }, i) => {
    const body = lines
      .slice(line, starts[i + 1]?.line ?? line + 80)
      .filter((l) => !PAGE.test(l) && !/^System Reference Document/.test(l))
      .join('\n');
    const own = body.slice(Math.max(0, body.indexOf('\nDuration:'))).split(STAT_BLOCK)[0];
    const text = own.replace(/([a-z])-\n(?=[a-z])/g, '$1').replace(/\s+/g, ' ');
    if (!spells.has(name)) spells.set(name, { page: on, level, text });
  });
  return spells;
}
