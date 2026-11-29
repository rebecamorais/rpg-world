import { describe, expect, it, vi } from 'vitest';

import {
  speciesDataSchema,
  speciesTextSchema,
  speciesTranslationSchema,
} from '@shared/systems/dnd5e/content/species.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const schemas = {
  data: speciesDataSchema,
  text: speciesTextSchema,
  translation: speciesTranslationSchema,
};

// No catalog reads the species yet (#178): this keeps a bad hand edit or Weblate push out of CI
describe('arquivos das espécies pelo carregador', () => {
  it('as duas fontes carregam e passam nos schemas, em en e pt', () => {
    const sources = loadSources('species', schemas, (value) => value);
    expect(sources.map((s) => [s.source, s.data.length, Object.keys(s.translations)])).toEqual([
      ['srd-5.1', 9, ['pt']],
      ['srd-5.2', 9, ['pt']],
    ]);
  });
});
