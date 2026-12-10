import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type RollAnswer, createRollController } from './roll-controller';
import type { Presentation } from './roll-presentation';

type Answer = RollAnswer<number>;

function setup({ recall = vi.fn(async (): Promise<Answer | null> => null) } = {}) {
  let ids = 0;
  const controller = createRollController<{ what: string }, number>({
    recall,
    newId: () => `id${++ids}`,
    now: () => Date.now(),
  });
  const onResult = vi.fn();
  const onNoResult = vi.fn();
  controller.setHandlers({ onResult, onNoResult });
  const asked: { id: string; answer: (a: Answer) => Promise<void> }[] = [];
  const press = (what: string, look: Presentation = 'quick') =>
    controller.roll(
      { what },
      {
        look,
        ask: (id) =>
          new Promise<Answer>((resolve) =>
            asked.push({
              id,
              answer: async (a) => {
                resolve(a);
                await vi.advanceTimersByTimeAsync(0);
              },
            }),
          ),
      },
    );
  return { controller, recall, onResult, onNoResult, asked, press, state: controller.getState };
}

const done = (roll: number): Answer => ({ status: 'done', roll });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('createRollController', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('pede na hora e só entrega o resultado depois do pouso, uma vez', async () => {
    const { press, asked, state, onResult } = setup();
    press('a');
    expect(asked).toHaveLength(1);
    await wait(100);
    await asked[0].answer(done(17));
    expect(state()).toMatchObject({ phase: 'rolling', answered: true });
    await wait(449);
    expect(onResult).not.toHaveBeenCalled();
    await wait(1);
    expect(state()).toMatchObject({ phase: 'result', roll: 17 });
    expect(onResult).toHaveBeenCalledExactlyOnceWith({ what: 'a' }, 17, {
      recovered: false,
      outdated: false,
    });
  });

  it('servidor lento: avisa, não soma a espera, só o pouso mínimo', async () => {
    const { press, asked, state } = setup();
    press('a');
    await wait(1000);
    expect(state()).toMatchObject({ phase: 'rolling', slow: true });
    await wait(800);
    await asked[0].answer(done(3));
    await wait(179);
    expect(state().phase).toBe('rolling');
    await wait(1);
    expect(state().phase).toBe('result');
  });

  it('instantâneo: o resultado aparece com a resposta', async () => {
    const { press, asked, state } = setup();
    press('a', 'instant');
    await asked[0].answer(done(3));
    expect(state().phase).toBe('result');
  });

  it('toque repetido: nem com o pedido a caminho, nem no pouso, nem logo depois', async () => {
    const { press, asked, controller, onResult } = setup();
    expect(press('a')).toBe(true);
    expect(press('a')).toBe(false);
    expect(press('b')).toBe(false);
    await asked[0].answer(done(1));
    expect(press('a')).toBe(false);
    controller.reveal();
    expect(press('a')).toBe(false);
    await wait(450);
    expect(press('a')).toBe(true);
    expect(asked).toHaveLength(2);
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it('outra ação no pouso: mostra o resultado anterior e segue', async () => {
    const { press, asked, onResult, state } = setup();
    press('a');
    await asked[0].answer(done(1));
    expect(press('b')).toBe(true);
    expect(onResult).toHaveBeenCalledWith({ what: 'a' }, 1, { recovered: false, outdated: false });
    expect(state()).toMatchObject({ phase: 'rolling', request: { what: 'b' } });
    await wait(5000);
    expect(onResult).toHaveBeenCalledTimes(1);
  });

  it('recusa: diz o código e não entrega nada', async () => {
    const { press, asked, state, onResult, onNoResult, recall } = setup();
    press('a');
    await asked[0].answer({ status: 'refused', code: 'nope', retryAfter: 3 });
    expect(state()).toEqual({
      phase: 'refused',
      request: { what: 'a' },
      code: 'nope',
      retryAfter: 3,
    });
    expect(onNoResult).toHaveBeenCalledOnce();
    expect(onResult).not.toHaveBeenCalled();
    expect(recall).not.toHaveBeenCalled();
  });

  describe('resposta perdida', () => {
    it('procura a resposta pelo id do pedido, sem pedir outra rolagem', async () => {
      const { press, asked, state, recall, onResult } = setup();
      recall.mockResolvedValue(done(9));
      press('a');
      await asked[0].answer({ status: 'unknown' });
      expect(recall).toHaveBeenCalledExactlyOnceWith(asked[0].id);
      expect(asked).toHaveLength(1);
      expect(state()).toMatchObject({ phase: 'result', roll: 9 });
      expect(onResult).toHaveBeenCalledExactlyOnceWith({ what: 'a' }, 9, {
        recovered: true,
        outdated: false,
      });
    });

    it('não achou: continua sem saber, e dá para procurar de novo', async () => {
      const { press, asked, state, recall, controller } = setup();
      press('a');
      await asked[0].answer({ status: 'unknown' });
      expect(state()).toEqual({ phase: 'unknown', request: { what: 'a' }, checking: false });
      recall.mockResolvedValue(done(9));
      await controller.check();
      expect(state()).toMatchObject({ phase: 'result', roll: 9 });
    });

    it('achou depois que outra rolagem tomou a tela: vai para o histórico, sem trocar a tela', async () => {
      let found!: (a: Answer) => void;
      const recall = vi.fn(() => new Promise<Answer | null>((resolve) => (found = resolve)));
      const { press, asked, state, onResult } = setup({ recall });
      press('a');
      await asked[0].answer({ status: 'unknown' });
      press('b');
      found(done(9));
      await wait(0);
      expect(onResult).toHaveBeenCalledExactlyOnceWith({ what: 'a' }, 9, {
        recovered: true,
        outdated: true,
      });
      expect(state()).toMatchObject({ phase: 'rolling', request: { what: 'b' } });
    });
  });

  describe('o próprio evento da mesa', () => {
    it('antes da resposta: fica guardado, e não aparece antes do pouso', async () => {
      const { press, asked, controller, onResult, state } = setup();
      press('a');
      expect(controller.heard(asked[0].id, 5)).toBe(true);
      expect(state()).toMatchObject({ phase: 'rolling', answered: false });
      await asked[0].answer(done(5));
      expect(controller.heard(asked[0].id, 5)).toBe(true);
      expect(onResult).not.toHaveBeenCalled();
      await wait(550);
      expect(controller.heard(asked[0].id, 5)).toBe(true);
      expect(onResult).toHaveBeenCalledTimes(1);
    });

    it('resposta perdida: o evento que veio antes, ou o que vier depois, é o resultado', async () => {
      for (const early of [true, false]) {
        const { press, asked, controller, onResult, recall } = setup();
        press('a');
        if (early) controller.heard(asked[0].id, 5);
        await asked[0].answer({ status: 'unknown' });
        // The whole answer is looked for first: the event has no warnings
        expect(recall).toHaveBeenCalledTimes(1);
        if (!early) controller.heard(asked[0].id, 5);
        await wait(550);
        expect(onResult).toHaveBeenCalledExactlyOnceWith({ what: 'a' }, 5, expect.anything());
      }
    });

    it('de outro pedido, ou sem id: não é desta rolagem', () => {
      const { press, controller } = setup();
      press('a');
      expect(controller.heard('other', 5)).toBe(false);
      expect(controller.heard(undefined, 5)).toBe(false);
    });
  });

  describe('a página foi recarregada', () => {
    it('procura a resposta do pedido de antes, sem rolar, e entrega uma vez', async () => {
      const { controller, recall, onResult, asked, state } = setup({
        recall: vi.fn(async () => done(12)),
      });
      controller.resume('before', { what: 'a' });
      expect(state()).toMatchObject({ phase: 'unknown', checking: true });
      void controller.check();
      await wait(0);
      expect(recall).toHaveBeenCalledExactlyOnceWith('before');
      expect(state()).toMatchObject({ phase: 'result', roll: 12 });
      expect(onResult).toHaveBeenCalledOnce();
      expect(asked).toHaveLength(0);
    });

    it('não toma o lugar de uma rolagem feita aqui', async () => {
      const { controller, press, recall, state } = setup();
      press('b');
      controller.resume('before', { what: 'a' });
      expect(recall).not.toHaveBeenCalled();
      expect(state()).toMatchObject({ request: { what: 'b' } });
    });
  });

  it('onSettled: no resultado e na recusa; nunca enquanto não se sabe', async () => {
    const onSettled = vi.fn();
    const answers: Answer[] = [done(1), { status: 'refused', code: 'no' }, { status: 'unknown' }];
    for (const [i, answer] of answers.entries()) {
      const controller = createRollController<{ what: string }, number>({
        recall: async () => null,
        onSettled,
        newId: () => `id${i}`,
      });
      controller.roll({ what: 'a' }, { look: 'instant', ask: async () => answer });
      await wait(0);
    }
    expect(onSettled.mock.calls).toEqual([['id0'], ['id1']]);
  });

  describe('a tela some', () => {
    it('no pouso: entrega na hora', async () => {
      const { press, asked, controller, onResult } = setup();
      const leave = controller.attach();
      press('a');
      await asked[0].answer(done(7));
      leave();
      expect(onResult).toHaveBeenCalledExactlyOnceWith({ what: 'a' }, 7, {
        recovered: false,
        outdated: false,
      });
      await wait(5000);
      expect(onResult).toHaveBeenCalledTimes(1);
    });

    it('antes da resposta: entrega quando ela chegar, mesmo recuperada', async () => {
      const { press, asked, controller, onResult, recall } = setup();
      const leave = controller.attach();
      press('a');
      leave();
      await asked[0].answer(done(7));
      expect(onResult).toHaveBeenCalledTimes(1);

      const back = controller.attach();
      await wait(1000);
      press('b');
      back();
      recall.mockResolvedValue(done(8));
      await asked[1].answer({ status: 'unknown' });
      expect(onResult).toHaveBeenLastCalledWith({ what: 'b' }, 8, {
        recovered: true,
        outdated: false,
      });
    });
  });
});
