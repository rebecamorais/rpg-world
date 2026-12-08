import { contentIdFromName } from '@shared/content/content-key';
import type { DiseaseData, DiseaseText } from '@shared/systems/dnd5e/content/disease.schema';

import {
  type SrdFixes,
  applySrdFixes,
  checkFields,
  renderSrd,
  unusedFixKeys,
} from './5etools-common';
import type { Entry } from './5etools-spells';

/*
 * Converts the 5etools diseases (`disease` in data/conditionsdiseases.json) to the content format.
 * Only the fields the conversion reads are typed; any other field stops the import.
 */

export interface FiveToolsDisease {
  name: string;
  source: string;
  page?: number;
  srd?: boolean;
  srd52?: boolean;
  reprintedAs?: string[];
  /** SRD 5.2.1 subtitle: "Magical Contagion". */
  type?: string;
  entries: Entry[];
}

/** The SRD prints its diseases in the GM's chapters, not the player's: the DMG and the XDMG. */
const BOOKS = {
  'srd-5.1': { source: 'DMG', flag: 'srd' },
  'srd-5.2': { source: 'XDMG', flag: 'srd52' },
} as const;

export type DiseaseBook = keyof typeof BOOKS;

const IGNORED = ['page', 'srd', 'srd52', 'reprintedAs'];

export const isSrdDisease = (disease: FiveToolsDisease, book: DiseaseBook) =>
  disease.source === BOOKS[book].source && disease[BOOKS[book].flag] === true;

/**
 * Where the 5etools text isn't the SRD's, found by comparing every sentence with the SRD 5.1 and
 * 5.2.1 PDFs (decision 5 of the plan 2026-12-08-armadilhas-perigos-doencas-em-arquivo). A reference
 * to another section is written as the glossary does (`as described in "Madness."`).
 */
const SRD_FIXES: Readonly<Record<DiseaseBook, SrdFixes>> = {
  'srd-5.1': {
    'disease:Cackle Fever': [
      {
        // SRD 5.1, p. 199: "form of indefinite madness, as described later." The SRD 5.1 has no
        // glossary for the tag to find.
        from: 'form of {@variantrule Madness|DMG|indefinite madness}.',
        to: 'form of indefinite madness, as described in "Madness."',
      },
    ],
  },
  'srd-5.2': {},
};

export const unusedSrdFixes = (book: DiseaseBook, seen: string[]) =>
  unusedFixKeys(
    SRD_FIXES[book],
    seen.map((name) => `disease:${name}`),
  );

export function toDisease(
  disease: FiveToolsDisease,
  book: DiseaseBook,
): { data: DiseaseData; text: DiseaseText } {
  checkFields(disease, ['name', 'source', 'type', 'entries'], IGNORED);
  return {
    data: { id: contentIdFromName(disease.name) },
    text: {
      name: disease.name,
      ...(disease.type ? { type: disease.type } : {}),
      description: applySrdFixes(
        SRD_FIXES[book],
        `disease:${disease.name}`,
        renderSrd(disease.entries),
      ),
    },
  };
}
