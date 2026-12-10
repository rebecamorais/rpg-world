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

  it('a cada pedido, as vencidas saem, mesmo com lugar sobrando', async () => {
    let now = 0;
    const rolls = new RecentRolls({ ttlMs: 100, max: 10, now: () => now });
    await rolls.once('a', '1', answer('r1'));
    now = 100;
    await rolls.once('a', '2', answer('r2'));
    expect(rolls.size).toBe(2);
    now = 101;
    await rolls.once('a', '3', answer('r3'));
    expect(rolls.size).toBe(2);
  });

  it('um pedido refeito depois do prazo é novo: não sai antes dos mais antigos', async () => {
    let now = 0;
    const rolls = new RecentRolls({ ttlMs: 100, max: 2, now: () => now });
    await rolls.once('a', '1', answer('r1'));
    now = 50;
    await rolls.once('a', '2', answer('r2'));
    now = 101;
    await rolls.once('a', '1', answer('again'));
    now = 102;
    await rolls.once('a', '3', answer('r3'));
    expect((await rolls.find('a', '1'))?.rollId).toBe('again');
    expect(rolls.find('a', '2')).toBeNull();
  });

  it('uma falha atrasada não apaga a resposta nova, nem quebra se já saiu', async () => {
    let now = 0;
    const rolls = new RecentRolls({ ttlMs: 100, max: 1, now: () => now });
    let fail!: (error: Error) => void;
    const late = () => new Promise<PrivateRoll>((_, reject) => (fail = reject));
    const first = rolls.once('a', '1', late);
    now = 101;
    await rolls.once('a', '1', answer('new'));
    fail(new Error('late'));
    await expect(first).rejects.toThrow('late');
    expect((await rolls.find('a', '1'))?.rollId).toBe('new');

    const second = rolls.once('a', '2', late);
    await rolls.once('a', '3', answer('r3'));
    fail(new Error('gone'));
    await expect(second).rejects.toThrow('gone');
    expect(rolls.size).toBe(1);
  });
});
