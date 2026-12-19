import { describe, expect, it, vi } from 'vitest';

import type { DnD5eCharacter } from '@shared/systems/dnd5e/types';

import type { SheetChanges } from './character-changes';
import { QuietSaver, applyChanges, revertChanges, withoutLaterKeys } from './quiet-save';
import { mergeChanges } from './save-batcher';

const RAGE = 'class:barbarian:rage';
const KI = 'class:monk:ki';
const saved = {
  id: 'c1',
  level: 5,
  hpCurrent: 10,
  spellSlots: { '1': { max: 4, used: 0 }, '2': { max: 3, used: 0 } },
  hitDice: { die: 'd8', spent: 0 },
  spellPoints: { max: 10, current: 10 },
  resources: { [RAGE]: { used: 0, overrides: { max: 5 } } },
} as unknown as DnD5eCharacter;

const everything: SheetChanges = {
  hpCurrent: 3,
  play: {
    spellSlotsUsed: { '1': 2 },
    hitDiceSpent: 1,
    spellPointsCurrent: 4,
    resourcesUsed: { [RAGE]: 1, [KI]: 1 },
  },
};

describe('toques que só levam o gasto', () => {
  it('aplica por cima da ficha e desfaz só o que o toque mudou', () => {
    const shown = applyChanges(saved, everything);
    expect(shown).toEqual({
      ...saved,
      hpCurrent: 3,
      spellSlots: { '1': { max: 4, used: 2 }, '2': { max: 3, used: 0 } },
      hitDice: { die: 'd8', spent: 1 },
      spellPoints: { max: 10, current: 4 },
      resources: { [RAGE]: { used: 1, overrides: { max: 5 } }, [KI]: { used: 1 } },
    });
    const withOther = applyChanges(shown, { play: { spellSlotsUsed: { '2': 1 } } });
    expect(revertChanges(withOther, saved, everything)).toEqual({
      ...saved,
      spellSlots: { '1': { max: 4, used: 0 }, '2': { max: 3, used: 1 } },
    });
  });

  it('junta dois toques chave por chave, e o último número vale', () => {
    expect(
      mergeChanges(everything, { play: { spellSlotsUsed: { '1': 3, '2': 1 }, hitDiceSpent: 2 } }),
    ).toEqual({
      hpCurrent: 3,
      play: {
        spellSlotsUsed: { '1': 3, '2': 1 },
        hitDiceSpent: 2,
        spellPointsCurrent: 4,
        resourcesUsed: { [RAGE]: 1, [KI]: 1 },
      },
    });
  });

  it('um campo salvo inteiro depois leva os gastos dele', () => {
    const whole: SheetChanges = {
      spellSlots: { '1': { max: 2, used: 0 } },
      hitDice: { die: 'd10', spent: 0 },
      spellPoints: { max: 5, current: 5 },
      resources: { [RAGE]: { used: 0 } },
    };
    expect(mergeChanges(everything, whole)).toEqual({
      hpCurrent: 3,
      ...whole,
      play: { resourcesUsed: { [KI]: 1 } },
    });
    expect(withoutLaterKeys(everything, whole)).toEqual({
      hpCurrent: 3,
      play: { resourcesUsed: { [KI]: 1 } },
    });
  });

  it('tirados todos os gastos, não sobra um play vazio', () => {
    expect(withoutLaterKeys({ play: everything.play }, everything)).toEqual({});
  });

  it('o toque que falha volta; o do outro círculo, feito depois, fica', async () => {
    let shown = saved;
    const sent: SheetChanges[] = [];
    const onFail = vi.fn();
    const answers: ((ok: boolean) => void)[] = [];
    const saver = new QuietSaver({
      send: (changes) => {
        sent.push(changes);
        return new Promise((resolve, reject) =>
          answers.push((ok) => (ok ? resolve({}) : reject(new Error('x')))),
        );
      },
      read: () => shown,
      write: (update) => (shown = update(shown)!),
      onFail,
    });
    const tap = (changes: SheetChanges) => saver.push(applyChanges(shown, changes), changes);

    const first = tap({ play: { spellSlotsUsed: { '1': 1 } } });
    const second = tap({ play: { spellSlotsUsed: { '2': 1 } } });
    answers[0](false);
    await expect(first).rejects.toThrow();
    expect(onFail).toHaveBeenCalledWith(expect.anything(), {
      play: { spellSlotsUsed: { '1': 1 } },
    });
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1](true);
    await second;

    expect(sent[1]).toEqual({ play: { spellSlotsUsed: { '2': 1 } } });
    expect(shown.spellSlots).toEqual({ '1': { max: 4, used: 0 }, '2': { max: 3, used: 1 } });
  });
});
