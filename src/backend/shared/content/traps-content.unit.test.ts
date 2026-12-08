import { describe, expect, it, vi } from 'vitest';

import {
  hazardDataSchema,
  hazardTextSchema,
  hazardTranslationSchema,
  trapDataSchema,
  trapTextSchema,
  trapTranslationSchema,
} from '@shared/systems/dnd5e/content/trap.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const traps = loadSources(
  'trap',
  { data: trapDataSchema, text: trapTextSchema, translation: trapTranslationSchema },
  (value) => value,
);
const hazards = loadSources(
  'hazard',
  { data: hazardDataSchema, text: hazardTextSchema, translation: hazardTranslationSchema },
  (value) => value,
);

const ids = (sources: { source: string; data: { id: string }[] }[]) =>
  sources.map((s) => [s.source, s.data.map((d) => d.id)]);

// No catalog reads them yet (the table comes later): this keeps a bad hand edit or Weblate push out of CI
describe('armadilhas e perigos pelo carregador', () => {
  it('as armadilhas das duas edições, as do PDF', () => {
    // SRD 5.1, p. 196-198 ("Sample Traps"); SRD 5.2.1, p. 199-201 ("Traps")
    expect(ids(traps)).toEqual([
      [
        'srd-5.1',
        [
          'collapsing-roof',
          'falling-net',
          'fire-breathing-statue',
          'pits',
          'poison-darts',
          'poison-needle',
          'rolling-sphere',
          'sphere-of-annihilation',
        ],
      ],
      [
        'srd-5.2',
        [
          'collapsing-roof',
          'falling-net',
          'fire-casting-statue',
          'hidden-pit',
          'poisoned-darts',
          'poisoned-needle',
          'rolling-stone',
          'spiked-pit',
        ],
      ],
    ]);
  });

  it('perigos só no 5.2: os 9 efeitos ambientais e os 5 do glossário', () => {
    // SRD 5.2.1, p. 195 ("Environmental Effects") and the Rules Glossary's [Hazard] entries
    expect(hazards.map((s) => s.source)).toEqual(['srd-5.2']);
    const [only] = hazards;
    expect(only.data.filter((h) => !h.environmental).map((h) => h.id)).toEqual([
      'burning',
      'dehydration',
      'falling',
      'malnutrition',
      'suffocation',
    ]);
    expect(only.data.filter((h) => h.environmental)).toHaveLength(9);
  });

  it('cada armadilha de 2024 tem gatilho e duração; as de 2014 não', () => {
    for (const source of traps) {
      const texts = Object.values(source.texts);
      const in2024 = source.source === 'srd-5.2';
      expect(texts.every((t) => Boolean(t.trigger && t.duration) === in2024)).toBe(true);
    }
  });

  it('só texto do SRD: nenhum texto cita os livros pagos nem os capítulos deles', () => {
    const cited = [...traps, ...hazards].flatMap((s) =>
      Object.entries(s.texts)
        .filter(([, t]) =>
          /Player's Handbook|Dungeon Master's Guide|\{@book |chapter \d/.test(t.description),
        )
        .map(([id]) => `${s.source}/${id}`),
    );
    expect(cited).toEqual([]);
  });
});
