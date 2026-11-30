import { describe, expect, it, vi } from 'vitest';

import {
  backgroundDataSchema,
  backgroundTextSchema,
  backgroundTranslationSchema,
} from '@shared/systems/dnd5e/content/background.schema';
import {
  featDataSchema,
  featTextSchema,
  featTranslationSchema,
} from '@shared/systems/dnd5e/content/feat.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const backgrounds = loadSources(
  'background',
  {
    data: backgroundDataSchema,
    text: backgroundTextSchema,
    translation: backgroundTranslationSchema,
  },
  (value) => value,
);
const feats = loadSources(
  'feat',
  { data: featDataSchema, text: featTextSchema, translation: featTranslationSchema },
  (value) => value,
);

// No catalog reads them yet (the sheet comes last): this keeps a bad hand edit or Weblate push out of CI
describe('antecedentes e talentos pelo carregador', () => {
  it('as duas fontes carregam e passam nos schemas, em en e pt', () => {
    expect(backgrounds.map((s) => [s.source, s.data.length, Object.keys(s.translations)])).toEqual([
      ['srd-5.1', 1, ['pt']],
      ['srd-5.2', 4, ['pt']],
    ]);
    expect(feats.map((s) => [s.source, s.data.length, Object.keys(s.translations)])).toEqual([
      ['srd-5.1', 1, ['pt']],
      ['srd-5.2', 17, ['pt']],
    ]);
  });

  it('o talento de origem de cada antecedente existe na mesma fonte e é de origem', () => {
    for (const source of backgrounds) {
      const sameBook = feats.find((s) => s.source === source.source)?.data ?? [];
      for (const background of source.data.filter((b) => b.feat)) {
        expect(sameBook.find((f) => f.id === background.feat?.id)?.category).toBe('origin');
      }
    }
  });
});
