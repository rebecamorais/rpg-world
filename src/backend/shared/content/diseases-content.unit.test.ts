import { describe, expect, it, vi } from 'vitest';

import {
  diseaseDataSchema,
  diseaseTextSchema,
  diseaseTranslationSchema,
} from '@shared/systems/dnd5e/content/disease.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const diseases = loadSources(
  'disease',
  { data: diseaseDataSchema, text: diseaseTextSchema, translation: diseaseTranslationSchema },
  (value) => value,
);

// No catalog reads them yet (the table comes later): this keeps a bad hand edit or Weblate push out of CI
describe('doenças pelo carregador', () => {
  it('as fontes carregam e passam nos schemas, em en e pt', () => {
    // SRD 5.1, p. 199-200 ("Sample Diseases"); SRD 5.2.1, p. 194-195 ("Contagions")
    expect(
      diseases.map((s) => [s.source, s.data.map((d) => d.id), Object.keys(s.translations)]),
    ).toEqual([
      ['srd-5.1', ['cackle-fever', 'sewer-plague', 'sight-rot'], ['pt']],
      ['srd-5.2', ['cackle-fever', 'sewer-plague', 'sight-rot'], ['pt']],
    ]);
  });

  it('o subtítulo só existe em 2024, e é o do SRD 5.2.1', () => {
    const types = diseases.map((s) => [s.source, Object.values(s.texts).map((t) => t.type)]);
    expect(types).toEqual([
      ['srd-5.1', [undefined, undefined, undefined]],
      ['srd-5.2', ['Magical Contagion', 'Magical Contagion', 'Magical Contagion']],
    ]);
  });

  it('só texto do SRD: nenhum texto cita os livros pagos nem uma tag de regra do livro do mestre', () => {
    const cited = diseases.flatMap((s) =>
      Object.entries(s.texts)
        .filter(([, t]) => /Player's Handbook|Dungeon Master's Guide|\|DMG\b/.test(t.description))
        .map(([id]) => `${s.source}/${id}`),
    );
    expect(cited).toEqual([]);
  });
});
