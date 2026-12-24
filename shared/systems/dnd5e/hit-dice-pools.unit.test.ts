import { describe, expect, it } from 'vitest';

import {
  type HitDicePool,
  hitDiceByPool,
  hitDicePools,
  readHitDice,
  recoverHitDice,
  spendHitDice,
} from './hit-dice';

const pool = (die: HitDicePool['die'], total: number): HitDicePool => ({ die, total });
const PALADIN_CLERIC = [pool('d10', 5), pool('d8', 5)];

describe('dados de vida por tipo (MULTI, fase 3)', () => {
  // SRD 5.1, "Hit Points and Hit Dice"; SRD 5.2.1, "Hit Points and Hit Point Dice"
  it('Paladino 5 / Clérigo 5: cinco d10 e cinco d8', () => {
    expect(
      hitDicePools([
        { die: 'd10', level: 5 },
        { die: 'd8', level: 5 },
      ]),
    ).toEqual(PALADIN_CLERIC);
  });

  it('Paladino 5 / Guerreiro 5: dez d10 num grupo só', () => {
    expect(
      hitDicePools([
        { die: 'd10', level: 5 },
        { die: 'd10', level: 5 },
      ]),
    ).toEqual([pool('d10', 10)]);
  });

  it('gastar um tipo não mexe no outro, e o total continua em `spent`', () => {
    const saved = spendHitDice({ spent: 0 }, PALADIN_CLERIC, 'd8', 2);
    expect(saved).toEqual({ spent: 2, spentByDie: { d10: 0, d8: 2 } });
    expect(hitDiceByPool(saved, PALADIN_CLERIC).map((p) => p.spent)).toEqual([0, 2]);
  });

  it('um grupo só é salvo como sempre foi, sem a conta por tipo', () => {
    expect(spendHitDice({ die: 'd12', spent: 1 }, [pool('d12', 4)], 'd12', 3)).toEqual({
      die: 'd12',
      spent: 3,
    });
  });

  it('gastos de antes de separar saem da classe inicial, e o que sobra, da seguinte', () => {
    expect(hitDiceByPool({ spent: 3 }, PALADIN_CLERIC).map((p) => p.spent)).toEqual([3, 0]);
    expect(hitDiceByPool({ spent: 7 }, PALADIN_CLERIC).map((p) => p.spent)).toEqual([5, 2]);
  });

  it('um app antigo que muda só o total: a diferença entra ou sai, sem perder o resto', () => {
    const byDie = { d10: 1, d8: 3 };
    const spent = (total: number) =>
      hitDiceByPool({ spent: total, spentByDie: byDie }, PALADIN_CLERIC).map((p) => p.spent);
    expect(spent(4)).toEqual([1, 3]);
    expect(spent(5)).toEqual([2, 3]);
    expect(spent(2)).toEqual([1, 1]);
    expect(spent(0)).toEqual([0, 0]);
  });

  it('nível que baixa esconde o gasto, e não o passa para o outro dado', () => {
    const saved = { spent: 5, spentByDie: { d10: 5, d8: 0 } } as const;
    expect(hitDiceByPool(saved, [pool('d10', 3), pool('d8', 5)]).map((p) => p.spent)).toEqual([
      3, 0,
    ]);
    expect(hitDiceByPool(saved, PALADIN_CLERIC).map((p) => p.spent)).toEqual([5, 0]);
  });

  it('trocar o dado da classe não devolve o que foi gasto', () => {
    const saved = { spent: 3, spentByDie: { d10: 3, d8: 0 } } as const;
    expect(hitDiceByPool(saved, [pool('d12', 5), pool('d8', 5)]).map((p) => p.spent)).toEqual([
      3, 0,
    ]);
  });

  it('o que sobra só entra no espaço que o dado ainda tem', () => {
    const saved = { spent: 7, spentByDie: { d10: 3, d8: 0 } } as const;
    expect(hitDiceByPool(saved, PALADIN_CLERIC).map((p) => p.spent)).toEqual([5, 2]);
  });

  it('ficha no formato antigo: os gastos contam pela soma dos níveis', () => {
    const legacy = { total: '10d10', current: 7 };
    expect(hitDiceByPool(legacy, PALADIN_CLERIC).map((p) => p.spent)).toEqual([3, 0]);
  });

  it('com um grupo só (classe que não carregou), a conta por tipo já salva fica', () => {
    const saved = { spent: 3, spentByDie: { d10: 1, d8: 2 } } as const;
    expect(spendHitDice(saved, [pool('d10', 10)], 'd10', 4)).toEqual({
      spent: 4,
      spentByDie: { d10: 1, d8: 2 },
    });
  });

  it('o descanso longo devolve os dados maiores primeiro', () => {
    const saved = { spent: 7, spentByDie: { d8: 4, d10: 3 } } as const;
    const pools = [pool('d8', 5), pool('d10', 5)];
    expect(recoverHitDice(saved, pools, 5)).toEqual({ spent: 2, spentByDie: { d8: 2, d10: 0 } });
    expect(recoverHitDice(saved, pools, 10)).toEqual({ spent: 0, spentByDie: { d8: 0, d10: 0 } });
  });

  it('lê do banco só dados conhecidos e números inteiros', () => {
    const raw = { spent: 2, spentByDie: { d10: 2, d20: 4, d8: 'x', d6: -1 } };
    expect(readHitDice(raw as never, 5)).toEqual({
      spent: 2,
      spentByDie: { d10: 2, d8: 0, d6: 0 },
    });
    expect(readHitDice({ spent: 2, spentByDie: null } as never, 5)).toEqual({ spent: 2 });
    expect(readHitDice({ spent: 2, spentByDie: { d20: 1 } } as never, 5)).toEqual({ spent: 2 });
  });
});
