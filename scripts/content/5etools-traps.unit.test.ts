import { describe, expect, it } from 'vitest';

import { toDisease } from './5etools-diseases';
import { toHazard, toTrap } from './5etools-traps';

const entries = ['Some text.'];

describe('armadilhas, perigos e doenças do 5etools', () => {
  it('a armadilha de 2014 guarda se é mecânica ou mágica', () => {
    expect(
      toTrap({ name: 'Poison Needle', source: 'DMG', trapHazType: 'MECH', entries }, 'srd-5.1')
        .data,
    ).toEqual({
      id: 'poison-needle',
      kind: 'mechanical',
    });
  });

  it('a de 2024 guarda ameaça por patamar, gatilho e a duração impressa', () => {
    const trap = toTrap(
      {
        name: 'Rolling Stone',
        source: 'XDMG',
        trapHazType: 'TRP',
        rating: [
          { tier: 3, threat: 'deadly' },
          { tier: 4, threat: 'nuisance' },
        ],
        trigger: ['A creature moves onto a pressure plate'],
        duration: [{ type: 'special', condition: 'Until the stone stops rolling' }],
        entries,
      },
      'srd-5.2',
    );
    expect(trap.data).toEqual({
      id: 'rolling-stone',
      rating: [
        { tier: 3, threat: 'deadly' },
        { tier: 4, threat: 'nuisance' },
      ],
      duration: 'special',
    });
    expect(trap.text).toMatchObject({
      trigger: 'A creature moves onto a pressure plate',
      duration: 'Until the stone stops rolling',
    });
  });

  it('a duração que o PDF imprime e o 5etools perde (a armadilha reinicia) vai para o texto', () => {
    const trap = toTrap(
      {
        name: 'Fire-Casting Statue',
        source: 'XDMG',
        trapHazType: 'TRP',
        rating: [{ tier: 1, threat: 'deadly' }],
        trigger: ['A creature moves onto a pressure plate'],
        duration: [{ type: 'instant' }],
        entries,
      },
      'srd-5.2',
    );
    expect(trap.text.duration).toBe(
      'Instantaneous, and the trap resets at the start of the next turn',
    );
  });

  it('campo, ameaça ou duração desconhecidos param a importação', () => {
    expect(() =>
      toTrap(
        { name: 'X', source: 'DMG', trapHazType: 'MECH', entries, foo: 1 } as never,
        'srd-5.1',
      ),
    ).toThrow("fields the importer doesn't know: foo");
    expect(() =>
      toTrap(
        {
          name: 'X',
          source: 'XDMG',
          trapHazType: 'TRP',
          rating: [{ tier: 1, threat: 'annoying' }],
          duration: [{ type: 'instant' }],
          entries,
        },
        'srd-5.2',
      ),
    ).toThrow('threat annoying');
    expect(() =>
      toTrap(
        {
          name: 'X',
          source: 'XDMG',
          trapHazType: 'TRP',
          rating: [{ tier: 1, threat: 'deadly' }],
          duration: [{ type: 'timed' }],
          entries,
        },
        'srd-5.2',
      ),
    ).toThrow("duration the importer doesn't know");
  });

  it('perigo ambiental leva a marca; os do glossário não', () => {
    expect(
      toHazard({ name: 'Deep Water', source: 'XDMG', trapHazType: 'ENV', entries }, 'srd-5.2').data,
    ).toEqual({
      id: 'deep-water',
      environmental: true,
    });
    expect(toHazard({ name: 'Burning', source: 'XPHB', entries }, 'srd-5.2').data).toEqual({
      id: 'burning',
    });
  });

  it('a doença de 2024 leva o subtítulo; a correção do SRD para quando o 5etools muda o texto', () => {
    expect(
      toDisease(
        { name: 'Sight Rot', source: 'XDMG', type: 'Magical Contagion', entries },
        'srd-5.2',
      ).text,
    ).toEqual({ name: 'Sight Rot', type: 'Magical Contagion', description: 'Some text.' });
    expect(() => toDisease({ name: 'Cackle Fever', source: 'DMG', entries }, 'srd-5.1')).toThrow(
      "the text to replace with the SRD's is no longer in the 5etools text",
    );
  });
});
