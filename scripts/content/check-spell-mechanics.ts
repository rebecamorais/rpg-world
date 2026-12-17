/**
 * Compares the `mechanics` of every SRD spell (R401) with the spell's own entry in the SRD PDF of
 * its edition, and records each one checked (page and digest) in spell-mechanics-coverage.json.
 *
 *   npm run content:check-spells -- <SRD 5.1 text> <SRD 5.2.1 text>
 *
 * The texts come from the official PDFs (docs/plans/2026-12-08-fechamento-do-srd.md has the links
 * and hashes), extracted with pypdf and one `=== page N ===` line before each page. They are not in
 * the repository, so this runs by hand, after `npm run content:spells`; content/dnd5e/spell-mechanics.unit.test.ts refuses
 * a block that wasn't compared since it last changed.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

import { stripTags } from '@shared/content/tags';
import { spellDataSchema, spellTextSchema } from '@shared/systems/dnd5e/content/spell.schema';

import { writeFormatted } from '../write-formatted';
import { CONTENT_ROOT } from './5etools-common';
import { SPELL_COVERAGE_FILE, readSpellCoverage } from './spell-coverage';
import {
  type SpellCoverage,
  type SpellSourceId,
  diceLeftOut,
  digestOf,
  hasRollSigns,
  mechanicsFromText,
} from './spell-mechanics';
import { pdfSpells } from './srd-pdf-spells';

/** The extracted text of these runs into a neighbour's (5.2.1 p. 109-110: Antipathy/Sympathy's save). */
const RUNS_INTO_ANOTHER = new Set(['srd-5.2 antilife-shell']);

const read = (file: string): unknown =>
  JSON.parse(readFileSync(path.join(CONTENT_ROOT, file), 'utf8'));

function check(source: SpellSourceId, pdfFile: string, coverage: SpellCoverage[SpellSourceId]) {
  const { leftOut } = coverage;
  const spells = z.array(spellDataSchema).parse(read(`${source}/spells.json`));
  const texts = z.record(z.string(), spellTextSchema).parse(read(`${source}/i18n/en/spells.json`));
  const entries = pdfSpells(
    readFileSync(pdfFile, 'utf8'),
    spells.map(({ id }) => texts[id].name),
  );
  const problems: string[] = [];
  const checked: SpellCoverage[SpellSourceId]['checked'] = {};
  for (const spell of spells) {
    const { id, level, mechanics } = spell;
    const entry = entries.get(texts[id].name);
    const problem = (what: string) => problems.push(`${source} ${id}: ${what}`);
    if (!entry) {
      problem('no entry in the PDF');
      continue;
    }
    if (entry.level !== level) problem(`level ${entry.level} in the PDF, p. ${entry.page}`);
    if (!mechanics) {
      const said = id in leftOut || RUNS_INTO_ANOTHER.has(`${source} ${id}`);
      const served = stripTags(`${texts[id].description} ${texts[id].higherLevel ?? ''}`);
      if (!said && (hasRollSigns(entry.text) || hasRollSigns(served)))
        problem('a roll with no reason');
      continue;
    }
    const inPdf = mechanicsFromText(source, spell, entry.text);
    if (!isDeepStrictEqual(inPdf, mechanics)) problem(`the PDF gives ${JSON.stringify(inPdf)}`);
    const missing = diceLeftOut(source, id, mechanics, entry.text);
    if (missing.length) problem(`dice not in the block: ${missing.join(', ')}`);
    checked[id] = { page: entry.page, digest: digestOf(mechanics) };
  }
  for (const id of Object.keys(coverage.checked)) {
    if (!checked[id]) problems.push(`${source} ${id}: had \`mechanics\`, and coverage only grows`);
  }
  console.log(`${source}: ${Object.keys(checked).length} spells compared with the PDF`);
  return { problems, checked };
}

const [pdf51, pdf52] = process.argv.slice(2);
if (!pdf51 || !pdf52) throw new Error('usage: check-spell-mechanics.ts <5.1 text> <5.2.1 text>');
const coverage = readSpellCoverage();
const results = {
  'srd-5.1': check('srd-5.1', pdf51, coverage['srd-5.1']),
  'srd-5.2': check('srd-5.2', pdf52, coverage['srd-5.2']),
};
const problems = Object.values(results).flatMap((result) => result.problems);
if (problems.length) throw new Error(`Not as the PDF says:\n${problems.join('\n')}`);
for (const source of ['srd-5.1', 'srd-5.2'] as const) {
  coverage[source].checked = results[source].checked;
}
await writeFormatted(SPELL_COVERAGE_FILE, JSON.stringify(coverage));
