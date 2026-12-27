import { srdClass } from '@tests/helpers/class-content';
import { level } from '@tests/helpers/dnd5e-arbitraries';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { ResourceState } from './class-resources';
import type { ClassResourcesContent } from './class-resources';
import { EDITIONS, type Edition } from './content/editions';
import { createDnD5eCharacter } from './factory';
import {
  arcanumFor,
  initialPactState,
  isSeparatePactState,
  keepPactTogether,
  pactContentOf,
  pactRowOf,
  pactSlotsBackFrom,
  pactSlotsOf,
  rejoinPactSlots,
  separatePactLevel,
  separatePactSlots,
  setPactMax,
  setPactUsed,
  sheetMagicSystem,
  staleWriteIgnored,
  withoutStalePactWrites,
} from './pact-slots';
import type { DnD5eCharacter } from './types';

const KEY = 'class:warlock:pact-slots';
const WARLOCK = { '2014': srdClass('2014', 'warlock'), '2024': srdClass('2024', 'warlock') };
const warlock = WARLOCK['2014'];

const sheet = (overrides: Partial<DnD5eCharacter> = {}): DnD5eCharacter => ({
  ...createDnD5eCharacter('o', 'Morrigan'),
  id: 'c1',
  class: 'warlock',
  edition: '2014',
  level: 5,
  ...overrides,
});
/** A sheet whose pact slots have a row of their own. */
const pactSheet = (state: ResourceState, overrides: Partial<DnD5eCharacter> = {}) =>
  sheet({ resources: { [KEY]: state }, ...overrides });
const apply = (character: DnD5eCharacter, ...patches: ((c: DnD5eCharacter) => object)[]) =>
  patches.reduce((now, patch) => ({ ...now, ...patch(now) }), character);

// SRD 5.1 p. 46 and SRD 5.2.1 p. 71, the Warlock table: Spell Slots and Slot Level, levels 1 to 20
const SLOTS = [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4];
const SPELL_LEVEL = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];

describe.each(EDITIONS)('espaços de pacto em %s', (edition) => {
  it('quantidade e nível seguem a tabela do SRD, nível 1 a 20, e voltam nos dois descansos', () => {
    SLOTS.forEach((max, i) => {
      const pact = pactSlotsOf(pactSheet({ used: 0 }, { edition, level: i + 1 }), WARLOCK[edition]);
      expect(pact).toEqual({
        key: KEY,
        max,
        classMax: max,
        spellLevel: SPELL_LEVEL[i],
        used: 0,
        manualMax: false,
        separate: true,
        undecided: false,
        classLevel: i + 1,
        recovery: [
          { rest: 'short', amount: 'all' },
          { rest: 'long', amount: 'all' },
        ],
      });
    });
  });
});

describe('quem tem espaços de pacto', () => {
  it.each<[string, Partial<DnD5eCharacter>]>([
    ['sem edição', { edition: undefined }],
    ['edição diferente da do conteúdo', { edition: '2024' }],
    ['classe com mais de uma no campo (multiclasse fica à mão)', { class: 'Warlock/Paladin' }],
    ['ficha com pontos de magia escolhidos', { spellcastingSystem: 'points' }],
    ['ficha com pontos de magia salvos', { spellPoints: { max: 6, current: 2 } }],
  ])('%s: não', (_, overrides) => {
    expect(pactSlotsOf(pactSheet({ used: 1 }, overrides), warlock)).toBeNull();
  });

  it('sem o conteúdo da classe, ou de classe sem Magia de Pacto: não', () => {
    expect(pactSlotsOf(sheet(), null)).toBeNull();
    const wizard = srdClass('2014', 'wizard');
    const mage = sheet({ class: 'wizard', spellSlots: { '3': { max: 2, used: 1 } } });
    expect(pactSlotsOf(mage, wizard)).toBeNull();
    for (const patch of [separatePactSlots, keepPactTogether, rejoinPactSlots]) {
      expect(patch(wizard)(mage)).toEqual({});
    }
    expect(setPactUsed(wizard, () => 1)(mage)).toEqual({});
    expect(setPactMax(wizard, 3)(mage)).toEqual({});
    expect(initialPactState(mage, wizard)).toBeUndefined();
  });

  it('ficha nova nasce com o estado, sem nada gasto', () => {
    expect(initialPactState(sheet(), warlock)).toEqual({ [KEY]: { used: 0 } });
  });

  it('ficha nova com mais de uma classe no campo não nasce com o estado', () => {
    expect(initialPactState(sheet({ class: 'Warlock/Paladin' }), warlock)).toBeUndefined();
  });

  it('o nível para rolar vem do pacto separado, menos em quem conjura com pontos', () => {
    const separate = pactSheet({ used: 2 });
    expect(separatePactLevel(separate, warlock)).toEqual({ level: 3 });
    expect(separatePactLevel({ ...separate, castsWithPoints: true }, warlock)).toBeNull();
  });

  it('o estado faz a ficha ter espaços; sem ele, vale o que está salvo', () => {
    const born = pactSheet({ used: 0 });
    expect(sheetMagicSystem(born, pactSlotsOf(born, warlock))).toBe('slots');
    const old = sheet();
    expect(sheetMagicSystem(old, pactSlotsOf(old, warlock))).toBeNull();
    expect(sheetMagicSystem(old, null)).toBeNull();
    const points = sheet({ spellcastingSystem: 'points' });
    expect(sheetMagicSystem(points, null)).toBe('points');
  });
});

describe('estado salvo e estado efetivo', () => {
  it('nv 11 com 3 gastos, desce para o 5 e volta: aparecem 2, e os 3 voltam', () => {
    const at = (lvl: number) => pactSlotsOf(pactSheet({ used: 3 }, { level: lvl }), warlock);
    expect(at(11)).toMatchObject({ used: 3, max: 3, spellLevel: 5 });
    expect(at(5)).toMatchObject({ used: 2, max: 2, spellLevel: 3 });
    expect(at(11)).toMatchObject({ used: 3 });
  });

  it('gastar no nível menor grava a partir do que a ficha mostra', () => {
    const seen: number[][] = [];
    const patch = setPactUsed(warlock, (used, max) => {
      seen.push([used, max]);
      return used - 1;
    })(pactSheet({ used: 3 }));
    expect(seen).toEqual([[2, 2]]);
    expect(patch).toEqual({ resources: { [KEY]: { used: 1 } } });
  });

  it('trocar de edição leva o mesmo estado; sair da classe guarda, e voltar traz de volta', () => {
    const c = pactSheet({ used: 1, overrides: { max: 4 } });
    const moved = { ...c, edition: '2024' as Edition };
    expect(pactSlotsOf(moved, WARLOCK['2024'])).toMatchObject({ used: 1, max: 4 });
    const bard = { ...c, class: 'bard' };
    expect(pactSlotsOf(bard, srdClass('2014', 'bard'))).toBeNull();
    expect(pactSlotsOf({ ...bard, class: 'warlock' }, warlock)).toMatchObject({ used: 1, max: 4 });
  });

  it('máximo à mão vale em qualquer nível, 0 incluído, e "o da classe" volta sem perder os gastos', () => {
    const manual = apply(pactSheet({ used: 2 }), setPactMax(warlock, 1));
    expect(manual.resources).toEqual({ [KEY]: { used: 2, overrides: { max: 1 } } });
    expect(pactSlotsOf(manual, warlock)).toMatchObject({ max: 1, used: 1, manualMax: true });
    expect(pactSlotsOf({ ...manual, level: 17 }, warlock)).toMatchObject({ max: 1, classMax: 4 });
    const back = apply(manual, setPactMax(warlock, undefined));
    expect(back.resources).toEqual({ [KEY]: { used: 2 } });
    const none = apply(manual, setPactMax(warlock, 0));
    expect(pactSlotsOf(none, warlock)).toMatchObject({ max: 0, used: 0, manualMax: true });
  });

  it.each([-5, 99])('gastar %i fica entre 0 e o máximo', (n) => {
    const { resources } = setPactUsed(warlock, () => n)(pactSheet({ used: 1 }));
    expect(resources).toEqual({ [KEY]: { used: n < 0 ? 0 : 2 } });
  });

  it.each<[string, unknown, object]>([
    ['usado que não é número', { used: 'x' }, { used: 0, max: 2, separate: true }],
    ['usado NaN', { used: NaN }, { used: 0, max: 2 }],
    ['usado negativo', { used: -3 }, { used: 0, max: 2 }],
    ['usado quebrado', { used: 1.9 }, { used: 1, max: 2 }],
    ['ajuste estragado', { used: 1, overrides: 7 }, { used: 1, max: 2, manualMax: false }],
    ['ajuste nulo', { used: 1, overrides: null }, { used: 1, max: 2, manualMax: false }],
    ['máximo estragado', { used: 1, overrides: { max: 'muitos' } }, { max: 2, manualMax: false }],
    ['máximo absurdo', { used: 1, overrides: { max: 1e9 } }, { max: 100 }],
    ['estado nulo', null, { used: 0, max: 2, separate: false, undecided: true }],
    ['estado em texto', 'x', { separate: false, undecided: true }],
    ['estado em lista', [], { separate: false, undecided: true }],
  ])('dado estragado no banco não quebra a ficha: %s', (_, state, expected) => {
    const c = pactSheet(state as ResourceState);
    expect(pactSlotsOf(c, warlock)).toMatchObject(expected);
    // And what is saved from it is clean, so the server takes it
    if (pactSlotsOf(c, warlock)!.separate) {
      const saved = setPactUsed(warlock, (used) => used)(c).resources![KEY];
      expect(Object.keys(saved).every((k) => ['used', 'overrides'].includes(k))).toBe(true);
      expect(Number.isInteger(saved.used)).toBe(true);
    }
  });
});

describe('ficha de antes: o convite "Separar espaços de pacto"', () => {
  const old = sheet({ spellSlots: { '3': { max: 2, used: 1 } } });
  const state = (c: DnD5eCharacter) => pactSlotsOf(c, warlock);

  it('sem aceitar, nada muda: só a linha de espaços de magia, e o convite a mostrar', () => {
    expect(state(old)).toMatchObject({ separate: false, undecided: true });
    expect(pactRowOf(old, state(old)!)).toEqual({ max: 2, used: 1 });
    expect(setPactUsed(warlock, () => 2)(old)).toEqual({});
    expect(setPactMax(warlock, 3)(old)).toEqual({});
    expect(rejoinPactSlots(warlock)(old)).toEqual({});
  });

  it('aceitar dá pacto com 1 usado e nenhuma linha de 3º; desfazer devolve a linha', () => {
    const separated = apply(old, separatePactSlots(warlock));
    expect(separated.spellSlots).toEqual({});
    expect(separated.resources).toEqual({ [KEY]: { used: 1, hidden: false } });
    expect(state(separated)).toMatchObject({ separate: true, undecided: false, used: 1, max: 2 });

    const undone = apply(separated, rejoinPactSlots(warlock));
    expect(undone.spellSlots).toEqual({ '3': { max: 2, used: 1 } });
    expect(undone.resources).toEqual({ [KEY]: { used: 0, hidden: true } });
    expect(state(undone)).toMatchObject({ separate: false, undecided: false });
  });

  it('gastar mais um depois do convite e desfazer devolve used: 2', () => {
    const undone = apply(
      old,
      separatePactSlots(warlock),
      setPactUsed(warlock, (used) => used + 1),
      rejoinPactSlots(warlock),
    );
    expect(undone.spellSlots).toEqual({ '3': { max: 2, used: 2 } });
  });

  it('só mexe na linha do nível de pacto', () => {
    const mixed = sheet({
      spellSlots: { '1': { max: 4, used: 3 }, '2': { max: 2, used: 0 }, '3': { max: 2, used: 2 } },
    });
    const separated = apply(mixed, separatePactSlots(warlock));
    expect(separated.spellSlots).toEqual({ '1': { max: 4, used: 3 }, '2': { max: 2, used: 0 } });
    expect(apply(separated, rejoinPactSlots(warlock)).spellSlots).toEqual(mixed.spellSlots);
  });

  it.each<[string, DnD5eCharacter['spellSlots']]>([
    ['sem espaços', undefined],
    ['sem linha no nível', { '1': { max: 4, used: 1 } }],
    ['linha com máximo 0', { '3': { max: 0, used: 1 } }],
    ['linha estragada', { '3': null as never }],
  ])(
    '%s: o pacto começa com 0 usados e a linha comum não muda; desfazer também não',
    (_, slots) => {
      const c = sheet({ spellSlots: slots });
      expect(pactRowOf(c, state(c)!)).toBeNull();
      expect(separatePactSlots(warlock)(c)).toEqual({
        resources: { [KEY]: { used: 0, hidden: false } },
      });
      const undo = rejoinPactSlots(warlock, { hadRow: false });
      expect(apply(c, separatePactSlots(warlock), undo).spellSlots).toEqual(slots);
      // One spent meanwhile isn't lost
      const spent = apply(
        c,
        separatePactSlots(warlock),
        setPactUsed(warlock, () => 1),
        undo,
      );
      expect(spent.spellSlots).toEqual({ ...slots, '3': { max: 2, used: 1 } });
    },
  );

  it('máximo diferente do da tabela vira ajuste do pacto, e volta igual', () => {
    const house = sheet({ spellSlots: { '3': { max: 3, used: 1 } } });
    const separated = apply(house, separatePactSlots(warlock));
    expect(separated.resources).toEqual({
      [KEY]: { used: 1, overrides: { max: 3 }, hidden: false },
    });
    expect(apply(separated, rejoinPactSlots(warlock)).spellSlots).toEqual(house.spellSlots);
  });

  it('linha com mais gastos que espaços: leva os que aparecem', () => {
    const c = sheet({ spellSlots: { '3': { max: 2, used: 9 } } });
    expect(separatePactSlots(warlock)(c).resources).toEqual({
      [KEY]: { used: 2, hidden: false },
    });
  });

  it('juntar com uma linha comum do mesmo nível, criada depois, soma as duas', () => {
    const c = pactSheet({ used: 1 }, { spellSlots: { '3': { max: 3, used: 2 } } });
    expect(rejoinPactSlots(warlock)(c).spellSlots).toEqual({ '3': { max: 5, used: 3 } });
    const full = { ...c, spellSlots: { '3': { max: 100, used: 100 } } };
    expect(rejoinPactSlots(warlock)(full).spellSlots).toEqual({ '3': { max: 100, used: 100 } });
  });

  it('juntar com máximo 0 não cria linha', () => {
    const c = pactSheet({ used: 0, overrides: { max: 0 } });
    expect(rejoinPactSlots(warlock)(c)).toEqual({
      resources: { [KEY]: { used: 0, hidden: true } },
    });
  });

  it('"deixar como está" guarda a resposta e não mexe nos espaços; dá para separar depois', () => {
    const kept = apply(old, keepPactTogether(warlock));
    expect(kept.spellSlots).toEqual(old.spellSlots);
    expect(state(kept)).toMatchObject({ separate: false, undecided: false });
    expect(keepPactTogether(warlock)(kept)).toEqual({});
    expect(apply(kept, separatePactSlots(warlock)).resources).toEqual({
      [KEY]: { used: 1, hidden: false },
    });
  });

  it('aceitar duas vezes não leva uma segunda linha', () => {
    const once = {
      ...apply(old, separatePactSlots(warlock)),
      spellSlots: { '3': { max: 3, used: 0 } },
    };
    expect(separatePactSlots(warlock)(once)).toEqual({});
    expect(keepPactTogether(warlock)(once)).toEqual({});
  });

  it('os outros recursos da ficha ficam como estavam', () => {
    const other = { 'class:warlock:eldritch-master': { used: 1 } };
    const c = { ...old, resources: other };
    expect(apply(c, separatePactSlots(warlock)).resources).toEqual({
      ...other,
      [KEY]: { used: 1, hidden: false },
    });
    expect(apply(c, separatePactSlots(warlock), rejoinPactSlots(warlock)).resources).toMatchObject(
      other,
    );
  });
});

describe('o "sim" de quem separou', () => {
  it('fica gravado ao gastar e ao mudar o máximo: um toque não mexe na revisão da ficha', () => {
    const spent = apply(
      sheet(),
      separatePactSlots(warlock),
      setPactUsed(warlock, () => 1),
    );
    expect(spent.resources).toEqual({ [KEY]: { used: 1, hidden: false } });
    expect(setPactMax(warlock, 4)(spent).resources![KEY]).toMatchObject({ hidden: false });
    // And a sheet born with them apart gets none from a tap
    expect(setPactUsed(warlock, () => 1)(pactSheet({ used: 0 })).resources).toEqual({
      [KEY]: { used: 1 },
    });
  });
});

describe('um toque de uma página que não sabe onde estão os espaços de pacto', () => {
  const ROW = { max: 2, used: 1 };
  const separate = pactSheet(
    { used: 2, hidden: false },
    { spellSlots: { '1': { max: 4, used: 1 } } },
  );
  const together = pactSheet(
    { used: 0, hidden: true },
    { spellSlots: { '1': { max: 4, used: 1 }, '3': ROW } },
  );
  const guard = (
    stored: DnD5eCharacter,
    updates: object,
    content: ClassResourcesContent | null = warlock,
  ) => withoutStalePactWrites(stored, updates, content);

  it('separados lá: gasta o espaço comum e não traz de volta a linha que virou pacto', () => {
    const old = { '1': { max: 4, used: 2 }, '3': ROW };
    expect(guard(separate, { spellSlots: old, ac: 15 })).toEqual({
      spellSlots: { '1': { max: 4, used: 2 } },
      ac: 15,
    });
  });

  it('juntos lá: um espaço de pacto gasto não os separa de novo (a)', () => {
    const tap = { resources: { [KEY]: { used: 2, hidden: false } } };
    expect(guard(together, tap)).toEqual({ resources: {} });
  });

  it('juntos lá: o descanso curto volta o resto, e não separa o pacto (b)', () => {
    const rest = {
      resources: { [KEY]: { used: 0, hidden: false }, 'class:warlock:x': { used: 0 } },
    };
    expect(guard(together, rest)).toEqual({ resources: { 'class:warlock:x': { used: 0 } } });
  });

  it('juntos lá: um espaço comum gasto não apaga a linha que voltou (c)', () => {
    const tap = { spellSlots: { '1': { max: 4, used: 2 } } };
    expect(guard(together, tap)).toEqual({ spellSlots: { '1': { max: 4, used: 2 }, '3': ROW } });
  });

  it('sem resposta lá: o toque não responde por ela', () => {
    const tap = { resources: { [KEY]: { used: 1 } } };
    expect(guard(sheet({ spellSlots: { '3': ROW } }), tap)).toEqual({ resources: {} });
  });

  it('a página está em dia: tudo vai como veio', () => {
    const pactTap = { resources: { [KEY]: { used: 1, hidden: false } } };
    expect(guard(separate, pactTap)).toEqual(pactTap);
    const slotTap = { spellSlots: { '1': { max: 4, used: 2 }, '3': { max: 2, used: 2 } } };
    expect(guard(together, slotTap)).toEqual(slotTap);
    // Saved before `hidden: false` was written: still separate
    expect(guard(pactSheet({ used: 2 }), pactTap)).toEqual(pactTap);
    const togetherTap = { resources: { [KEY]: { used: 0, hidden: true } } };
    expect(guard(together, togetherTap)).toEqual(togetherTap);
  });

  it('esconder outro recurso da ficha não é resposta do pacto: entra', () => {
    const rage = { 'class:barbarian:rage': { used: 1, hidden: true } };
    const stored = {
      ...separate,
      resources: { ...separate.resources, 'class:barbarian:rage': { used: 1 } },
    };
    expect(guard(stored, { resources: rage })).toEqual({ resources: rage });
  });

  it('um estado de pacto que não é um estado não entra', () => {
    expect(guard(separate, { resources: { [KEY]: 3 } })).toEqual({ resources: {} });
  });

  it.each<[string, DnD5eCharacter, ClassResourcesContent | null]>([
    ['sem o conteúdo da classe', together, null],
    ['outra classe', { ...together, class: 'wizard' }, srdClass('2014', 'wizard')],
    ['pontos de magia', { ...together, spellcastingSystem: 'points' }, warlock],
    ['multiclasse', { ...together, class: 'warlock / sorcerer' }, warlock],
  ])('%s: passa como veio', (_, stored, content) => {
    const updates = { spellSlots: {}, resources: { [KEY]: { used: 1, hidden: true } } };
    expect(guard(stored, updates, content)).toBe(updates);
  });

  it.each<[string, DnD5eCharacter, ClassResourcesContent | null]>([
    ['outra classe agora', { ...together, class: 'wizard' }, srdClass('2014', 'wizard')],
    ['sem o conteúdo da classe', together, null],
    ['pontos de magia', { ...together, spellcastingSystem: 'points' }, warlock],
    ['multiclasse', { ...together, class: 'warlock / sorcerer' }, warlock],
  ])('%s: a resposta guardada também não muda por um toque', (_, stored, content) => {
    const tap = { resources: { [KEY]: { used: 2, hidden: false }, 'class:wizard:x': { used: 1 } } };
    expect(guard(stored, tap, content)).toEqual({ resources: { 'class:wizard:x': { used: 1 } } });
    // A state with nothing stored, on a class without pact slots, isn't an answer
    const fresh = { resources: { [KEY]: { used: 1 } } };
    expect(guard({ ...stored, resources: {} }, fresh, content)).toBe(fresh);
  });
});

describe('a página sabe que o servidor deixou parte do toque de fora', () => {
  const slots = { '1': { max: 4, used: 2 } };
  const state = { used: 1, overrides: { max: 3 }, hidden: false };

  it.each<[string, object, object | null, boolean]>([
    ['os mesmos níveis', { spellSlots: slots }, { spellSlots: slots }, false],
    [
      'um nível a menos',
      { spellSlots: { ...slots, '3': slots['1'] } },
      { spellSlots: slots },
      true,
    ],
    ['um nível a mais', { spellSlots: slots }, { spellSlots: { ...slots, '3': slots['1'] } }, true],
    [
      'o mesmo pacto',
      { resources: { [KEY]: state } },
      { resources: { [KEY]: { ...state } } },
      false,
    ],
    [
      'o mesmo pacto, sem hidden lá',
      { resources: { [KEY]: { used: 1 } } },
      { resources: { [KEY]: { used: 1, hidden: false } } },
      false,
    ],
    [
      'outro used',
      { resources: { [KEY]: state } },
      { resources: { [KEY]: { ...state, used: 0 } } },
      true,
    ],
    [
      'outro max',
      { resources: { [KEY]: state } },
      { resources: { [KEY]: { used: 1, hidden: false } } },
      true,
    ],
    [
      'juntos lá',
      { resources: { [KEY]: state } },
      { resources: { [KEY]: { ...state, hidden: true } } },
      true,
    ],
    ['sem pacto lá', { resources: { [KEY]: state } }, { resources: {} }, true],
    ['outra caixa', { resources: { 'class:warlock:x': { used: 1 } } }, { resources: {} }, false],
    ['resposta sem a ficha', { spellSlots: slots }, null, false],
    [
      'só o pacto mandado',
      { resources: { [KEY]: state } },
      { spellSlots: slots, resources: { [KEY]: state } },
      false,
    ],
    ['resposta sem caixas', { resources: { [KEY]: state } }, { spellSlots: slots }, false],
    [
      'juntos lá e aqui',
      { resources: { [KEY]: { used: 0, hidden: true } } },
      { resources: { [KEY]: { used: 0, hidden: true } } },
      false,
    ],
    [
      'o pacto mudou, a outra caixa não',
      { resources: { 'class:warlock:x': { used: 1 }, [KEY]: state } },
      { resources: { 'class:warlock:x': { used: 1 }, [KEY]: { ...state, used: 0 } } },
      true,
    ],
    [
      'níveis trocados',
      { spellSlots: { ...slots, '2': slots['1'] } },
      { spellSlots: { ...slots, '3': slots['1'] } },
      true,
    ],
    ['nome parecido, antes', { resources: { [`x${KEY}`]: state } }, { resources: {} }, false],
    ['nome parecido, depois', { resources: { [`${KEY}-2`]: state } }, { resources: {} }, false],
  ])('%s', (_, sent, saved, ignored) => {
    expect(staleWriteIgnored(sent, saved)).toBe(ignored);
  });
});

describe('as duas reservas são independentes', () => {
  const row = fc.nat(6).chain((max) => fc.record({ max: fc.constant(max), used: fc.nat(max) }));
  const slots = fc.dictionary(fc.constantFrom(...'123456789'), row);

  it('gastar ou recuperar pacto nunca muda os comuns, e o contrário também', async () => {
    await fc.assert(
      fc.property(
        level(),
        fc.constantFrom(...EDITIONS),
        slots,
        fc.nat(4),
        fc.integer(),
        (lvl, edition, spellSlots, used, next) => {
          const content = WARLOCK[edition];
          const c = pactSheet({ used }, { level: lvl, edition, spellSlots });
          const patch = setPactUsed(content, () => next)(c);
          expect(Object.keys(patch)).toEqual(['resources']);
          expect(Object.keys(patch.resources!)).toEqual([KEY]);

          const emptied = { ...c, spellSlots: {} };
          expect(pactSlotsOf(emptied, content)).toEqual(pactSlotsOf(c, content));
        },
      ),
    );
  });

  it('separar e juntar de volta nunca cria nem perde espaço', async () => {
    await fc.assert(
      fc.property(level(), slots, (lvl, spellSlots) => {
        const c = sheet({ level: lvl, spellSlots });
        const hadRow = pactRowOf(c, pactSlotsOf(c, warlock)!) !== null;
        const back = apply(c, separatePactSlots(warlock), rejoinPactSlots(warlock, { hadRow }));
        expect(back.spellSlots).toEqual(spellSlots);
      }),
    );
  });
});

describe('características que devolvem espaços de pacto', () => {
  const back = (edition: Edition, box: string, lvl: number, state: ResourceState) => {
    const c = pactSheet(state, { edition, level: lvl });
    return pactSlotsBackFrom(`class:warlock:${box}`, c, pactSlotsOf(c, WARLOCK[edition]));
  };

  it('2014, Mestre Místico: todos os gastos (SRD 5.1 p. 48)', () => {
    expect(back('2014', 'eldritch-master', 20, { used: 4 })).toBe(4);
    expect(back('2014', 'eldritch-master', 20, { used: 1 })).toBe(1);
  });

  it('2024, Astúcia Mágica: até metade do máximo, arredondada para cima (SRD 5.2.1 p. 72)', () => {
    expect(back('2024', 'magical-cunning', 2, { used: 2 })).toBe(1);
    expect(back('2024', 'magical-cunning', 11, { used: 3 })).toBe(2);
    expect(back('2024', 'magical-cunning', 11, { used: 1 })).toBe(1);
    expect(back('2024', 'magical-cunning', 19, { used: 4 })).toBe(2);
  });

  it('2024, nível 20: todos, pelo Mestre Místico', () => {
    expect(back('2024', 'magical-cunning', 20, { used: 4 })).toBe(4);
  });

  it('outra caixa, nada gasto, a regra da outra edição ou ficha sem pacto separado: 0', () => {
    expect(back('2014', 'mystic-arcanum-6', 20, { used: 4 })).toBe(0);
    expect(back('2014', 'magical-cunning', 20, { used: 4 })).toBe(0);
    expect(back('2024', 'magical-cunning', 5, { used: 0 })).toBe(0);
    expect(back('2014', 'eldritch-master', 20, { used: 4, hidden: true })).toBe(0);
    expect(pactSlotsBackFrom('class:warlock:eldritch-master', sheet(), null)).toBe(0);
    const c = pactSheet({ used: 2 });
    const pact = pactSlotsOf(c, warlock);
    expect(pactSlotsBackFrom('class:warlock:eldritch-master', {}, pact)).toBe(0);
  });
});

describe('Arcana Mística', () => {
  it.each(EDITIONS)('%s: uma por nível de magia, do 6 ao 9, e nenhuma abaixo', (edition) => {
    const at = (spellLevel: number) => arcanumFor(WARLOCK[edition], spellLevel);
    expect([6, 7, 8, 9].map((l) => [at(l)?.key, at(l)?.fromLevel])).toEqual([
      ['class:warlock:mystic-arcanum-6', 11],
      ['class:warlock:mystic-arcanum-7', 13],
      ['class:warlock:mystic-arcanum-8', 15],
      ['class:warlock:mystic-arcanum-9', 17],
    ]);
    expect(at(6)?.name).toContain('Mystic Arcanum');
    expect([1, 2, 3, 4, 5].map(at)).toEqual([null, null, null, null, null]);
  });

  it('sem conteúdo, nenhuma', () => {
    expect(arcanumFor(null, 6)).toBeNull();
  });
});

describe('isSeparatePactState', () => {
  const key = 'class:warlock:pact-slots';
  it.each([
    ['sem estado', undefined, false],
    ['numa linha própria', { used: 1 }, true],
    ['separado pela pessoa', { used: 1, hidden: false }, true],
    ['junto com os comuns', { used: 0, hidden: true }, false],
  ])('%s', (_, state, separate) => {
    const resources = state && { [key]: state };
    expect(isSeparatePactState({ resources }, key)).toBe(separate);
  });
});

/** Two classes with their levels apart, the class field as the app writes it. */
const apart = (
  classLevels: DnD5eCharacter['classLevels'],
  overrides: Partial<DnD5eCharacter> = {},
) =>
  sheet({
    class: 'Fighter 5 / Warlock 5',
    level: classLevels!.reduce((sum, entry) => sum + entry.level, 0),
    classLevels,
    ...overrides,
  });
const FIGHTER_WARLOCK = [
  { classId: 'fighter' as const, level: 5 },
  { classId: 'warlock' as const, level: 5 },
];
const WARLOCK_ROGUE = [
  { classId: 'warlock' as const, level: 3 },
  { classId: 'rogue' as const, level: 5 },
];

describe.each(EDITIONS)('níveis separados (%s): o pacto é o do bruxo, no nível dele', (edition) => {
  const content = WARLOCK[edition];
  const fighter = srdClass(edition, 'fighter');

  it.each<[string, NonNullable<DnD5eCharacter['classLevels']>, number, number, number]>([
    ['bruxo como segunda classe', FIGHTER_WARLOCK, 2, 3, 5],
    ['bruxo como classe inicial', WARLOCK_ROGUE, 2, 2, 3],
  ])('%s', (_, classLevels, max, spellLevel, classLevel) => {
    const c = apart(classLevels, { edition, resources: { [KEY]: { used: 1 } } });
    expect(pactSlotsOf(c, content)).toMatchObject({
      key: KEY,
      max,
      spellLevel,
      classLevel,
      used: 1,
      separate: true,
    });
    expect(sheetMagicSystem(c, pactSlotsOf(c, content))).toBe('slots');
  });

  it('o conteúdo do pacto é o da classe que o tem, em qualquer posição', () => {
    expect(pactContentOf([fighter, content])).toBe(content);
    expect(pactContentOf([content, fighter])).toBe(content);
    expect(pactContentOf([fighter, null])).toBeNull();
    expect(pactContentOf([])).toBeNull();
  });

  it('nível de bruxo abaixo do que dá espaços, ou nenhum bruxo na lista: nada', () => {
    const none = [
      { classId: 'fighter' as const, level: 5 },
      { classId: 'warlock' as const, level: 0 },
    ];
    expect(pactSlotsOf(apart(none, { edition }), content)).toBeNull();
    const noWarlock = [
      { classId: 'fighter' as const, level: 5 },
      { classId: 'custom:00000000-0000-4000-8000-000000000001' as const, level: 5 },
    ];
    expect(pactSlotsOf(apart(noWarlock, { edition, class: 'warlock' }), content)).toBeNull();
  });

  it.each<[string, unknown]>([
    ['lista de uma classe só', [{ classId: 'warlock', level: 5 }]],
    ['entrada sem nível', [{ classId: 'fighter', level: 5 }, { classId: 'warlock' }]],
    ['o que não é lista', 'warlock 5'],
  ])('níveis estragados (%s): vale o texto, com duas classes à mão', (_, classLevels) => {
    const c = pactSheet(
      { used: 1 },
      { edition, class: 'Fighter / Warlock', classLevels: classLevels as never },
    );
    expect(pactSlotsOf(c, content)).toBeNull();
  });
});

describe('níveis separados: o convite e a separação à mão', () => {
  const c = apart(FIGHTER_WARLOCK, {
    spellSlots: { '1': { max: 4, used: 1 }, '3': { max: 6, used: 5 } },
  });
  const state = (now: DnD5eCharacter) => pactSlotsOf(now, warlock)!;

  it('com uma linha comum no nível do pacto, não convida: não se sabe de quem são os espaços', () => {
    expect(state(c)).toMatchObject({ separate: false, undecided: false });
    expect(keepPactTogether(warlock)(c)).toEqual({});
  });

  it('sem linha nesse nível, convida', () => {
    const none = apart(FIGHTER_WARLOCK, { spellSlots: { '1': { max: 4, used: 1 } } });
    expect(state(none)).toMatchObject({ separate: false, undecided: true });
  });

  it('separar leva só a quantidade da classe; o resto da linha fica; juntar devolve tudo', () => {
    const separated = apply(c, separatePactSlots(warlock));
    expect(separated.spellSlots).toEqual({ '1': { max: 4, used: 1 }, '3': { max: 4, used: 3 } });
    expect(separated.resources).toEqual({ [KEY]: { used: 2, hidden: false } });
    expect(apply(separated, rejoinPactSlots(warlock)).spellSlots).toEqual(c.spellSlots);
  });

  it('linha menor que a da classe: vai inteira, e o máximo dela fica como ajuste', () => {
    const small = apart(FIGHTER_WARLOCK, { spellSlots: { '3': { max: 1, used: 1 } } });
    const separated = apply(small, separatePactSlots(warlock));
    expect(separated.spellSlots).toEqual({});
    expect(separated.resources).toEqual({
      [KEY]: { used: 1, overrides: { max: 1 }, hidden: false },
    });
  });

  it('separar e juntar de volta nunca cria nem perde espaço, nem gasto', async () => {
    const row = fc
      .integer({ min: 1, max: 20 })
      .chain((max) => fc.record({ max: fc.constant(max), used: fc.nat(max) }));
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 15 }), row, (lvl, ordinary) => {
        const before = apart(
          [
            { classId: 'fighter', level: 5 },
            { classId: 'warlock', level: lvl },
          ],
          {},
        );
        const spellLevel = pactSlotsOf(before, warlock)!.spellLevel;
        const withRow = { ...before, spellSlots: { [spellLevel]: ordinary } };
        const separated = apply(withRow, separatePactSlots(warlock));
        const pact = pactSlotsOf(separated, warlock)!;
        const left = separated.spellSlots![spellLevel] ?? { max: 0, used: 0 };
        expect(pact.max).toBe(Math.min(ordinary.max, pact.classMax));
        expect(pact.max + left.max).toBe(ordinary.max);
        expect(pact.used + left.used).toBe(ordinary.used);
        expect(left.used).toBeLessThanOrEqual(left.max);
        expect(apply(separated, rejoinPactSlots(warlock)).spellSlots).toEqual(withRow.spellSlots);
      }),
    );
  });

  it('ficha de uma classe: a linha inteira vai, com o ajuste, como sempre', () => {
    const one = sheet({ spellSlots: { '3': { max: 6, used: 5 } } });
    const separated = apply(one, separatePactSlots(warlock));
    expect(separated.spellSlots).toEqual({});
    expect(separated.resources).toEqual({
      [KEY]: { used: 5, overrides: { max: 6 }, hidden: false },
    });
  });

  it('o que devolve espaços conta o nível de bruxo, não o total (Mestre Místico em 2024)', () => {
    const c2024 = apart(
      [
        { classId: 'warlock', level: 19 },
        { classId: 'fighter', level: 1 },
      ],
      { edition: '2024', resources: { [KEY]: { used: 4 } } },
    );
    const pact = pactSlotsOf(c2024, WARLOCK['2024']);
    expect(pactSlotsBackFrom('class:warlock:magical-cunning', c2024, pact)).toBe(2);
  });

  it('o servidor protege o pacto de uma ficha com níveis separados', () => {
    const stored = apart(FIGHTER_WARLOCK, {
      resources: { [KEY]: { used: 1, hidden: false } },
      spellSlots: { '1': { max: 4, used: 0 } },
    });
    const old = { spellSlots: { '1': { max: 4, used: 2 }, '3': { max: 2, used: 0 } } };
    expect(withoutStalePactWrites(stored, old, warlock)).toEqual({
      spellSlots: { '1': { max: 4, used: 2 } },
    });
  });
});
