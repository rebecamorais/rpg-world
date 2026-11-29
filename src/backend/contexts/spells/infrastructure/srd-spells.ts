import 'server-only';

import { loadSources } from '@backend/shared/content/load-source';

import { toEdition } from '@shared/systems/dnd5e/content/editions';
import {
  spellDataSchema,
  spellTextSchema,
  spellTranslationSchema,
} from '@shared/systems/dnd5e/content/spell.schema';

import { FileSpellCatalog } from './file-spell-catalog';

let catalog: FileSpellCatalog | undefined;

/** The official spells (SRD 5.1 and 5.2), loaded and checked once per server instance. */
export function getSpellCatalog(): FileSpellCatalog {
  catalog ??= new FileSpellCatalog(
    loadSources(
      'spell',
      { data: spellDataSchema, text: spellTextSchema, translation: spellTranslationSchema },
      toEdition,
    ),
  );
  return catalog;
}
