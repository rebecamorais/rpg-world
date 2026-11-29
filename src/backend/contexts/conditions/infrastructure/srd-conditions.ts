import 'server-only';

import { loadSources } from '@backend/shared/content/load-source';

import {
  conditionDataSchema,
  conditionTextSchema,
  conditionTranslationSchema,
} from '@shared/systems/dnd5e/content/condition.schema';
import { toEdition } from '@shared/systems/dnd5e/content/editions';

import { FileConditionCatalog } from './file-condition-catalog';

let catalog: FileConditionCatalog | undefined;

/** The official conditions (SRD 5.1 and 5.2), loaded and checked once per server instance. */
export function getConditionCatalog(): FileConditionCatalog {
  catalog ??= new FileConditionCatalog(
    loadSources(
      'condition',
      {
        data: conditionDataSchema,
        text: conditionTextSchema,
        translation: conditionTranslationSchema,
      },
      toEdition,
    ),
  );
  return catalog;
}
