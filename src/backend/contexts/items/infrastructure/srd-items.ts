import 'server-only';

import { loadSources } from '@backend/shared/content/load-source';

import { toEdition } from '@shared/systems/dnd5e/content/editions';
import {
  itemDataSchema,
  itemTextSchema,
  itemTranslationSchema,
} from '@shared/systems/dnd5e/content/item.schema';

import { FileItemCatalog } from './file-item-catalog';

let catalog: FileItemCatalog | undefined;

/** The official common items (SRD 5.1 and 5.2), loaded and checked once per server instance. */
export function getItemCatalog(): FileItemCatalog {
  catalog ??= new FileItemCatalog(
    loadSources(
      'item',
      { data: itemDataSchema, text: itemTextSchema, translation: itemTranslationSchema },
      toEdition,
    ),
  );
  return catalog;
}
