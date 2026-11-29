import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { CharacterRace } from './character-choices';

const CONTENT = path.join(process.cwd(), 'content/dnd5e');
const BOOKS = ['srd-5.1', 'srd-5.2'];

type Species = { id: string; traits: string[]; subraces?: { id: string; traits: string[] }[] };
type Text = {
  traits: Record<string, unknown>;
  subraces?: Record<string, { traits: Record<string, unknown> }>;
};

const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(CONTENT, file), 'utf8'));

// The sheet saves these ids in `system_data.race`: the list and the files must not drift apart
describe('ids das espécies', () => {
  const SRD_51 = [
    'dragonborn',
    'dwarf',
    'elf',
    'gnome',
    'half-elf',
    'half-orc',
    'halfling',
    'human',
    'tiefling',
  ];
  const SRD_52 = [
    'dragonborn',
    'dwarf',
    'elf',
    'gnome',
    'goliath',
    'halfling',
    'human',
    'orc',
    'tiefling',
  ];
  const idsOf = (book: string) => read<Species[]>(`${book}/species.json`).map((s) => s.id);

  it('cada fonte tem as suas 9, e juntas são exatamente a lista da ficha', () => {
    expect(idsOf('srd-5.1')).toEqual(SRD_51);
    expect(idsOf('srd-5.2')).toEqual(SRD_52);
    expect([...new Set([...SRD_51, ...SRD_52])].sort()).toEqual(
      Object.values(CharacterRace).sort(),
    );
  });

  it.each(BOOKS)('todo traço de %s tem texto em inglês', (book) => {
    const texts = read<Record<string, Text>>(`${book}/i18n/en/species.json`);
    const missing = read<Species[]>(`${book}/species.json`).flatMap((species) => [
      ...species.traits.filter((trait) => !texts[species.id]?.traits[trait]),
      ...(species.subraces ?? []).flatMap((sub) =>
        sub.traits.filter((trait) => !texts[species.id]?.subraces?.[sub.id]?.traits[trait]),
      ),
    ]);
    expect(missing).toEqual([]);
  });
});
