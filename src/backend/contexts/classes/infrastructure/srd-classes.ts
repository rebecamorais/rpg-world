import 'server-only';

import { loadSources } from '@backend/shared/content/load-source';

import {
  classDataSchema,
  classTextSchema,
  classTranslationSchema,
} from '@shared/systems/dnd5e/content/class.schema';
import { toEdition } from '@shared/systems/dnd5e/content/editions';

import { FileClassCatalog } from './file-class-catalog';

let catalog: FileClassCatalog | undefined;

/** The official classes (SRD 5.1 and 5.2), loaded and checked once per server instance. */
export function getClassCatalog(): FileClassCatalog {
  catalog ??= new FileClassCatalog(
    loadSources(
      'class',
      { data: classDataSchema, text: classTextSchema, translation: classTranslationSchema },
      toEdition,
    ),
  );
  return catalog;
}
