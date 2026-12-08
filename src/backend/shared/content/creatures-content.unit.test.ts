import { describe, expect, it, vi } from 'vitest';

import {
  creatureDataSchema,
  creatureTextSchema,
  creatureTranslationSchema,
} from '@shared/systems/dnd5e/content/creature.schema';

import { loadSources } from './load-source';

vi.mock('server-only', () => ({}));

const creatures = loadSources(
  'creature',
  { data: creatureDataSchema, text: creatureTextSchema, translation: creatureTranslationSchema },
  (value) => value,
);

const bySource = (source: string) => creatures.find((s) => s.source === source);

// No catalog reads them yet (the bestiary comes later): this keeps a bad hand edit or Weblate push out of CI
describe('criaturas pelo carregador', () => {
  it('SRD 5.1, parte 1: as 137 criaturas de ND 0 a 1', () => {
    const srd51 = bySource('srd-5.1');
    expect(srd51?.data).toHaveLength(137);
    // Some of each kind the SRD prints: a beast, an NPC, a variant box's swarm
    expect(srd51?.data.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'giant-rat',
        'acolyte',
        'swarm-of-beetles',
        'deep-gnome-svirfneblin',
      ]),
    );
  });

  it('cada criatura tem texto, e o enxame de variante aponta para uma criatura que existe', () => {
    for (const source of creatures) {
      const ids = new Set(source.data.map((c) => c.id));
      expect(Object.keys(source.texts).sort()).toEqual([...ids].sort());
      for (const c of source.data) if (c.variantOf) expect(ids).toContain(c.variantOf);
    }
  });

  it('só texto do SRD: nenhum texto cita os livros pagos nem os capítulos deles', () => {
    const cited = creatures.flatMap((s) =>
      Object.entries(s.texts)
        .filter(([, t]) =>
          /Monster Manual|Player's Handbook|Dungeon Master's Guide|\{@book |chapter \d/.test(
            JSON.stringify(t),
          ),
        )
        .map(([id]) => `${s.source}/${id}`),
    );
    expect(cited).toEqual([]);
  });
});
