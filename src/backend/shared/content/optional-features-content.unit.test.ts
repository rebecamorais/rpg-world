import { describe, expect, it, vi } from 'vitest';

import {
  classDataSchema,
  classTextSchema,
  classTranslationSchema,
} from '@shared/systems/dnd5e/content/class.schema';
import {
  optionalFeatureDataSchema,
  optionalFeatureTextSchema,
  optionalFeatureTranslationSchema,
} from '@shared/systems/dnd5e/content/optional-feature.schema';
import {
  spellDataSchema,
  spellTextSchema,
  spellTranslationSchema,
} from '@shared/systems/dnd5e/content/spell.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const features = loadSources(
  'optional-feature',
  {
    data: optionalFeatureDataSchema,
    text: optionalFeatureTextSchema,
    translation: optionalFeatureTranslationSchema,
  },
  (value) => value,
);
const classes = loadSources(
  'class',
  { data: classDataSchema, text: classTextSchema, translation: classTranslationSchema },
  (value) => value,
);
const spells = loadSources(
  'spell',
  { data: spellDataSchema, text: spellTextSchema, translation: spellTranslationSchema },
  (value) => value,
);

// No catalog reads them yet (the sheet comes last): this keeps a bad hand edit or Weblate push out of CI
describe('características opcionais pelo carregador', () => {
  it('as duas fontes carregam e passam nos schemas, em en e pt', () => {
    expect(features.map((s) => [s.source, s.data.length, Object.keys(s.translations)])).toEqual([
      ['srd-5.1', 49, ['pt']],
      ['srd-5.2', 38, ['pt']],
    ]);
  });

  it('toda categoria que uma classe oferece tem opções na mesma fonte', () => {
    for (const source of classes) {
      const offered = new Set(
        features.find((s) => s.source === source.source)?.data.flatMap((f) => f.categories),
      );
      const asked = source.data
        .flatMap((c) => c.choices)
        .filter((choice) => choice.kind === 'optional-feature')
        .flatMap((choice) => choice.categories);
      expect(asked.filter((category) => !offered.has(category))).toEqual([]);
    }
  });

  it('magias concedidas existem no spells.json da mesma fonte', () => {
    for (const source of features) {
      const known = new Set(spells.find((s) => s.source === source.source)?.data.map((s) => s.id));
      const granted = source.data.flatMap((f) => [
        ...(f.spells ?? []).map((s) => s.id),
        ...(f.prerequisite?.spell ? [f.prerequisite.spell] : []),
      ]);
      expect(granted.filter((id) => !known.has(id))).toEqual([]);
    }
  });

  it('invocações exigidas existem no arquivo', () => {
    for (const source of features) {
      const ids = new Set(source.data.map((f) => f.id));
      const required = source.data.flatMap((f) => f.prerequisite?.invocation ?? []);
      expect(required.filter((id) => !ids.has(id))).toEqual([]);
    }
  });
});
