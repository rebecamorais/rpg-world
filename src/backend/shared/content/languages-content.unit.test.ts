import { describe, expect, it, vi } from 'vitest';

import {
  languageDataSchema,
  languageTextSchema,
  languageTranslationSchema,
} from '@shared/systems/dnd5e/content/language.schema';
import {
  speciesDataSchema,
  speciesTextSchema,
  speciesTranslationSchema,
} from '@shared/systems/dnd5e/content/species.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const languages = loadSources(
  'language',
  { data: languageDataSchema, text: languageTextSchema, translation: languageTranslationSchema },
  (value) => value,
);
const species = loadSources(
  'species',
  { data: speciesDataSchema, text: speciesTextSchema, translation: speciesTranslationSchema },
  (value) => value,
);

const byType = (source: string) =>
  Object.fromEntries(
    Object.entries(
      Object.groupBy(languages.find((s) => s.source === source)?.data ?? [], (l) => l.type),
    ).map(([type, list]) => [type, list?.map((l) => l.id)]),
  );

// No catalog reads them yet (the sheet comes last): this keeps a bad hand edit or Weblate push out of CI
describe('idiomas pelo carregador', () => {
  it('as duas fontes carregam e passam nos schemas, em en e pt', () => {
    expect(languages.map((s) => [s.source, s.data.length, Object.keys(s.translations)])).toEqual([
      ['srd-5.1', 18, ['pt']],
      ['srd-5.2', 19, ['pt']],
    ]);
  });

  it('SRD 5.1: oito padrão, oito exóticos e os dois secretos das classes', () => {
    expect(byType('srd-5.1')).toEqual({
      standard: ['common', 'dwarvish', 'elvish', 'giant', 'gnomish', 'goblin', 'halfling', 'orc'],
      exotic: [
        'abyssal',
        'celestial',
        'deep-speech',
        'draconic',
        'infernal',
        'primordial',
        'sylvan',
        'undercommon',
      ],
      secret: ['druidic', 'thieves-cant'],
    });
  });

  it('SRD 5.2.1: Língua de Sinais Comum e Dracônico entre os padrão, os secretos entre os raros', () => {
    expect(byType('srd-5.2')).toEqual({
      standard: [
        'common',
        'common-sign-language',
        'draconic',
        'dwarvish',
        'elvish',
        'giant',
        'gnomish',
        'goblin',
        'halfling',
        'orc',
      ],
      rare: [
        'abyssal',
        'celestial',
        'deep-speech',
        'druidic',
        'infernal',
        'primordial',
        'sylvan',
        'thieves-cant',
        'undercommon',
      ],
    });
  });

  it('a escrita é um idioma do mesmo arquivo', () => {
    for (const source of languages) {
      const ids = new Set(source.data.map((l) => l.id));
      const scripts = source.data.flatMap((l) => l.script ?? []);
      expect(scripts.filter((id) => !ids.has(id))).toEqual([]);
    }
  });

  it('todo dialeto tem nome em inglês', () => {
    for (const source of languages)
      for (const language of source.data)
        for (const dialect of language.dialects ?? [])
          expect(source.texts[language.id].dialects?.[dialect]).toBeTruthy();
  });

  it('os idiomas das espécies existem no arquivo da mesma fonte', () => {
    for (const source of species) {
      const ids = new Set(languages.find((s) => s.source === source.source)?.data.map((l) => l.id));
      const spoken = source.data.flatMap((s) => [
        ...(s.languages?.fixed ?? []),
        ...(s.subraces ?? []).flatMap((sub) => sub.languages?.fixed ?? []),
      ]);
      expect(spoken.filter((id) => !ids.has(id))).toEqual([]);
    }
  });
});
