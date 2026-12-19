import { readFileSync } from 'node:fs';
import path from 'node:path';

import { type SpellCoverage, spellCoverageSchema } from './spell-mechanics';

/** Which SRD spells have `mechanics` (checked in the PDF) and why each of the others doesn't. */
export const SPELL_COVERAGE_FILE = path.join(
  import.meta.dirname,
  '../../content/dnd5e/spell-mechanics-coverage.json',
);

export const readSpellCoverage = (): SpellCoverage =>
  spellCoverageSchema.parse(JSON.parse(readFileSync(SPELL_COVERAGE_FILE, 'utf8')));
