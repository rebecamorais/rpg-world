import { cleanup, screen, within } from '@testing-library/react';
import { messages, renderWithProviders } from '@tests/helpers/render';
import { describe, expect, it, vi } from 'vitest';

import type { Spell } from '@frontend/types/spells';

import type { Spellcasting } from '@shared/systems/dnd5e/dice/spell-roll';

import { SpellCards } from './SpellCards';

const t = messages.rolls.battle;
const base = {
  casting: null,
  spells: [],
  ready: false,
  system: 'slots' as const,
  slots: {},
  roller: { press: vi.fn() } as never,
};

// While the class data or the list is on its way, nothing says "no spellcasting" or "no spells"
// (review of 14/12): they would flip a moment later, or stay wrong if the request failed silently
describe('SpellCards: carregando', () => {
  it('classe a caminho: diz que está lendo, não "sem conjuração"', () => {
    renderWithProviders(<SpellCards {...base} castingLoading />);
    expect(screen.getByText(t.castingLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.noCasting)).not.toBeInTheDocument();
  });

  it('lista a caminho: diz que está carregando, não "nenhuma magia"', () => {
    renderWithProviders(<SpellCards {...base} />);
    expect(screen.getByText(t.spellsLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.spellsEmpty)).not.toBeInTheDocument();
  });

  it('lista lida e vazia: aí sim diz que não há magias', () => {
    renderWithProviders(<SpellCards {...base} ready />);
    expect(screen.getByText(t.spellsEmpty)).toBeInTheDocument();
    expect(screen.queryByText(t.spellsLoading)).not.toBeInTheDocument();
  });
});

// Only the save DC set by hand: there is no attack to roll, and why depends on the class
describe('SpellCards: CD à mão, sem ataque', () => {
  const casting: Spellcasting = {
    ability: null,
    abilityFromClass: false,
    attack: null,
    dc: { total: 15, fixed: true, automatic: null },
    prepares: false,
  };
  const bolt = { id: 'dnd5e:srd-5.1:spell:fire-bolt', name: 'Fire Bolt', level: 0 } as Spell;
  const show = (over: object = {}) =>
    renderWithProviders(<SpellCards {...base} casting={casting} spells={[bolt]} ready {...over} />);

  it('com a classe lida, mostra a CD e diz por que não há ataque para rolar', () => {
    show();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText(t.noSpellAttack)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('com a classe a caminho, diz que está lendo, não que falta o ataque', () => {
    show({ castingLoading: true });
    expect(screen.getByText(t.castingLoading)).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText(t.noSpellAttack)).not.toBeInTheDocument();
  });

  it.each([casting, null])(
    'se a classe não pôde ser lida, diz isso e mais nada',
    (sheetCasting) => {
      show({ casting: sheetCasting, castingFailed: true });
      expect(screen.getByRole('alert')).toHaveTextContent(t.castingFailed);
      expect(screen.queryByText(t.noSpellAttack)).not.toBeInTheDocument();
      expect(screen.queryByText(t.noCasting)).not.toBeInTheDocument();
    },
  );
});

// What each spell level can be cast with, read from the sheet: pact slots cast levels 1 to 5 at
// their own level, the Mystic Arcanum casts 6 to 9 without a slot
describe('SpellCards: com que espaço', () => {
  const spellAt = (level: number) =>
    ({ id: `dnd5e:srd-5.1:spell:l${level}`, name: `Spell ${level}`, level }) as Spell;
  const PACT = {
    key: 'class:warlock:pact-slots',
    spellLevel: 3,
    max: 2,
    used: 1,
    classMax: 2,
    manualMax: false,
    recovery: [],
    separate: true,
    undecided: false,
  };
  const lineOf = (level: number, over: object = {}) => {
    renderWithProviders(<SpellCards {...base} spells={[spellAt(level)]} ready {...over} />);
    return within(screen.getByRole('region', { name: `Level ${level}` }));
  };

  it.each([1, 2, 3])('bruxo nv 5, magia de nível %i: espaço de pacto, no nível 3', (level) => {
    const line = lineOf(level, { pact: PACT });
    expect(line.getByText('Pact slot, cast at level 3: 1 of 2 left')).toBeInTheDocument();
    expect(line.queryByText(/slots on the sheet/)).not.toBeInTheDocument();
  });

  it('todos gastos: diz 0, em tom de aviso, e nada mais', () => {
    const line = lineOf(1, { pact: { ...PACT, used: 2 } });
    expect(line.getByText('Pact slot, cast at level 3: 0 of 2 left')).toHaveClass(
      'text-warning-flare',
    );
  });

  it('magia acima do nível dos espaços de pacto: não promete que dá', () => {
    expect(
      lineOf(4, { pact: PACT }).getByText('Your pact slots are level 3, too low for these'),
    ).toBeInTheDocument();
  });

  it.each([
    ['pacto de nível baixo demais', 4, PACT] as const,
    ['pacto gasto', 2, { ...PACT, used: 2 }] as const,
  ])('%s, e um espaço comum maior livre: aponta para ele', (_, level, pact) => {
    const HIGHER = /With a level 5 slot/;
    const free = lineOf(level, { pact, slots: { '5': { max: 1, used: 0 } } });
    expect(free.getByText('With a level 5 slot: 1 of 1 left')).toBeInTheDocument();
    cleanup();
    // One with nothing left is no way to cast it: not worth a second line
    const spent = lineOf(level, { pact, slots: { '5': { max: 1, used: 1 } } });
    expect(spent.queryByText(HIGHER)).not.toBeInTheDocument();
  });

  it('pacto que serve: não fala dos espaços maiores', () => {
    const line = lineOf(1, { pact: PACT, slots: { '5': { max: 1, used: 0 } } });
    expect(line.queryByText(/With a level 5 slot/)).not.toBeInTheDocument();
  });

  it('pacto e espaços comuns do mesmo nível: uma linha para cada reserva', () => {
    const line = lineOf(1, { pact: PACT, slots: { '1': { max: 4, used: 1 } } });
    expect(line.getByText('Pact slot, cast at level 3: 1 of 2 left')).toBeInTheDocument();
    expect(line.getByText('3 of 4 slots left')).toBeInTheDocument();
  });

  it('Arcana Mística: o uso da caixinha, sem falar de espaço de pacto', () => {
    const arcanumOf = () => ({ name: 'Mystic Arcanum (6th)', fromLevel: 11, max: 1, left: 1 });
    const line = lineOf(6, { pact: { ...PACT, spellLevel: 5 }, arcanumOf });
    expect(line.getByText('Mystic Arcanum (6th): 1 of 1 left, spends no slot')).toBeInTheDocument();
    expect(line.queryByText(/[Pp]act slot/)).not.toBeInTheDocument();
  });

  it('Arcana Mística antes do nível que a dá: diz a partir de quando', () => {
    const arcanumOf = () => ({ name: 'Mystic Arcanum (6th)', fromLevel: 11, max: 0, left: null });
    expect(
      lineOf(6, { pact: PACT, arcanumOf }).getByText('Mystic Arcanum (6th): from class level 11'),
    ).toBeInTheDocument();
  });

  it('bruxo de antes, com os espaços na linha de 3º: aponta para ela, não "nenhum espaço"', () => {
    const line = lineOf(1, {
      pact: { ...PACT, separate: false },
      slots: { '3': { max: 2, used: 1 } },
    });
    expect(line.getByText('With a level 3 slot: 1 of 2 left')).toBeInTheDocument();
    expect(line.queryByText(/slots on the sheet/)).not.toBeInTheDocument();
  });

  it('entre os níveis acima, o mais baixo que ainda tem espaço', () => {
    const slots = { '2': { max: 2, used: 2 }, '3': { max: 2, used: 0 }, '4': { max: 1, used: 0 } };
    expect(lineOf(1, { slots }).getByText('With a level 3 slot: 2 of 2 left')).toBeInTheDocument();
  });

  it('sem espaço nenhum que sirva: aí sim diz que não há, menos com a classe a caminho', () => {
    const slots = { '1': { max: 4, used: 0 } };
    expect(lineOf(2, { slots }).getByText('No level 2 slots on the sheet')).toBeInTheDocument();
  });

  it.each([{ castingLoading: true }, { castingFailed: true }])(
    'classe desconhecida (%o): não afirma que não há espaço',
    (over) => {
      expect(lineOf(2, over).queryByText(/slots on the sheet/)).not.toBeInTheDocument();
    },
  );

  it('com pontos de magia, nenhuma linha de espaço', () => {
    expect(lineOf(1, { system: 'points' }).queryByText(/slot/)).not.toBeInTheDocument();
  });
});
