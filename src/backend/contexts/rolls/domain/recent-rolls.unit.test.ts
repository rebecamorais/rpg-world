import { describe, expect, it, vi } from 'vitest';

import { RecentRolls } from './recent-rolls';
import type { PrivateRoll } from './roll-views';

const answer = (rollId: string) => async () => ({ rollId }) as PrivateRoll;

describe('RecentRolls', () => {
  it('guarda por pessoa e pedido, e esquece depois do prazo', async () => {
    let now = 0;
    const rolls = new RecentRolls({ ttlMs: 100, max: 10, now: () => now });
    await rolls.once('a', '1', answer('r1'));
    expect(rolls.find('b', '1')).toBeNull();
    now = 100;
    expect((await rolls.find('a', '1'))?.rollId).toBe('r1');
    now = 101;
    expect(rolls.find('a', '1')).toBeNull();
    const again = vi.fn(answer('r2'));
    expect((await rolls.once('a', '1', again)).rollId).toBe('r2');
    expect(again).toHaveBeenCalledOnce();
    expect(rolls.size).toBe(1);
  });

  it('passou do máximo: sai a mais antiga', async () => {
    const rolls = new RecentRolls({ ttlMs: 100, max: 2, now: () => 0 });
    for (const id of ['1', '2', '3']) await rolls.once('a', id, answer(id));
    expect(rolls.find('a', '1')).toBeNull();
    expect(rolls.find('a', '3')).not.toBeNull();
    expect(rolls.size).toBe(2);
  });

  it('quem pergunta com o pedido a caminho espera a mesma resposta', async () => {
    const rolls = new RecentRolls({ ttlMs: 100, max: 2 });
    let finish!: (roll: PrivateRoll) => void;
    void rolls.once('a', '1', () => new Promise((resolve) => (finish = resolve)));
    const asked = rolls.find('a', '1');
    finish({ rollId: 'r1' } as PrivateRoll);
    expect((await asked)?.rollId).toBe('r1');
  });
});
