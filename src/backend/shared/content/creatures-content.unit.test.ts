import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { itemKey } from '@shared/content/content-key';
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

const CONTENT = path.join(import.meta.dirname, '../../../../content/dnd5e');

const bySource = (source: string) => creatures.find((s) => s.source === source);

// No catalog reads them yet (the bestiary comes later): this keeps a bad hand edit or Weblate push out of CI
describe('criaturas pelo carregador', () => {
  it('SRD 5.1: as 323 criaturas do PDF, as de ND 0 a 1 da parte 1 entre elas', () => {
    const srd51 = bySource('srd-5.1');
    // 323 marked in 5etools, less one: the SRD prints the Succubus and the Incubus as one block
    // (p. 349); plus the Giant Fly, unmarked, that the SRD prints under the Ebony Fly (p. 222)
    expect(srd51?.data).toHaveLength(323);
    const low = srd51?.data.filter(
      (c) => c.challenge !== undefined && ['0', '1/8', '1/4', '1/2', '1'].includes(c.challenge),
    );
    expect(low).toHaveLength(137);
    // Some of each kind the SRD prints: a beast, an NPC, a variant box's swarm, a legendary
    // creature, the Avatar of Death
    expect(srd51?.data.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'giant-rat',
        'acolyte',
        'swarm-of-beetles',
        'deep-gnome-svirfneblin',
        'ancient-red-dragon',
        'avatar-of-death',
        'giant-fly',
        'succubus-incubus',
      ]),
    );
  });

  it('SRD 5.2.1: as 336 criaturas do PDF, com as que as magias invocam e o Avatar da Morte', () => {
    const srd52 = bySource('srd-5.2');
    expect(srd52?.data).toHaveLength(336);
    expect(srd52?.data.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'aboleth',
        'adult-black-dragon',
        'animated-object',
        'avatar-of-death',
        'giant-fly',
        'otherworldly-steed',
        'succubus',
        'incubus',
        'swarm-of-insects',
      ]),
    );
    // Every 2024 block prints an initiative, except the creatures a spell summons
    const summoned = ['animated-object', 'draconic-spirit', 'giant-insect', 'otherworldly-steed'];
    for (const c of srd52?.data ?? [])
      expect(c.initiative === undefined).toBe(summoned.includes(c.id));
  });

  it('o equipamento aponta para itens do SRD 5.2.1 que existem', () => {
    const items = new Set(
      (
        JSON.parse(readFileSync(path.join(CONTENT, 'srd-5.2/items.json'), 'utf8')) as {
          id: string;
        }[]
      ).map(({ id }) => itemKey('srd-5.2', id)),
    );
    const gear = (bySource('srd-5.2')?.data ?? []).flatMap((c) => c.gear ?? []);
    expect(gear.length).toBeGreaterThan(0);
    for (const { item } of gear) expect(items).toContain(item);
  });

  it('as lendárias têm o número de ações e o parágrafo do SRD', () => {
    for (const source of creatures)
      for (const c of source.data) {
        const text = source.texts[c.id];
        expect(Boolean(c.legendaryActions)).toBe(Boolean(text.legendaryActions?.length));
        expect(Boolean(c.legendaryActions)).toBe(Boolean(text.legendaryIntro));
      }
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
