import { useEffect } from 'react';

import { act, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@tests/helpers/render';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RollSession } from '../RollSession';
import { useDiceStage } from '../useDiceStage';
import DiceTray from './DiceTray';

const fake = vi.hoisted(() => ({
  made: [] as {
    lose: () => void;
    start: ReturnType<typeof vi.fn>;
    land: ReturnType<typeof vi.fn>;
    finish: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[],
  refuses: false,
}));
vi.mock('./dice-theme', () => ({ diceTheme: vi.fn(() => ({})) }));
vi.mock('./dice-renderer', () => ({
  DiceRenderer: class {
    start = vi.fn();
    land = vi.fn();
    finish = vi.fn();
    clear = vi.fn();
    dispose = vi.fn();
    warm = vi.fn();
    constructor(
      _canvas: unknown,
      _theme: unknown,
      public lose: () => void,
    ) {
      if (fake.refuses) throw new Error('no WebGL');
      fake.made.push(this);
    }
  },
}));

type State = RollSession['state'];
const request = { what: 'a', title: 'A', mode: 'normal', party: null } as const;
const rolling = (over: object = {}) =>
  ({
    phase: 'rolling',
    id: 'r1',
    request,
    look: 'immersive',
    answered: false,
    slow: false,
    ...over,
  }) as State;
const roll = {
  parts: [
    {
      kind: 'dice',
      sign: 1,
      count: 1,
      faces: 20,
      rolls: [17],
      subtotal: 17,
      principal: { kept: 0, natural: 17 },
    },
  ],
};
const landing = rolling({ answered: true, landing: { roll, ms: 700 } });

const seen: { stage?: ReturnType<typeof useDiceStage> } = {};
const stageNow = () => seen.stage!;
function Harness({ state }: { state: State }) {
  const stage = useDiceStage();
  useEffect(() => {
    seen.stage = stage;
  });
  return <DiceTray session={{ state, stage } as RollSession} />;
}
const show = async (state: State = { phase: 'idle' }) => {
  const view = renderWithProviders(<Harness state={state} />);
  await waitFor(() => expect(stageNow().status).not.toBe('off'));
  return { to: (next: State) => view.rerender(<Harness state={next} />), ...view };
};

describe('DiceTray', () => {
  beforeEach(() => {
    fake.made.length = 0;
    fake.refuses = false;
    Object.defineProperty(document, 'fonts', {
      value: { ready: Promise.resolve() },
      configurable: true,
    });
  });

  it('lança com o pedido, pousa no valor da resposta, uma vez cada', async () => {
    const { to } = await show();
    const [dice] = fake.made;
    to(rolling());
    to(rolling({ slow: true }));
    expect(dice.start).toHaveBeenCalledExactlyOnceWith(['D20'], expect.any(Number));
    expect(dice.land).not.toHaveBeenCalled();
    to(landing);
    expect(dice.start).toHaveBeenCalledOnce();
    expect(dice.land).toHaveBeenCalledExactlyOnceWith(
      [{ kind: 'D20', value: 17, kept: true, principal: true }],
      700,
      { critical: undefined, metal: null },
    );
    to({ phase: 'result', request, roll } as State);
    expect(dice.finish).toHaveBeenCalledOnce();
  });

  it.each([
    ['20 natural', { natural20: true, natural1: false, critical: true }, 'gold'],
    ['20 natural fora de ataque', { natural20: true, natural1: false, critical: false }, 'gold'],
    ['1 natural', { natural20: false, natural1: true, critical: false }, 'red'],
    ['crítico no 19', { natural20: false, natural1: false, critical: true }, null],
  ])('%s: o metal do dado', async (_, markers, metal) => {
    const { to } = await show();
    to(rolling());
    to(rolling({ answered: true, landing: { roll: { ...roll, markers }, ms: 700 } }));
    expect(fake.made[0].land).toHaveBeenCalledExactlyOnceWith(expect.any(Array), 700, {
      critical: markers.critical,
      metal,
    });
  });

  it('sem resposta ou recusa: tira os dados da tela', async () => {
    const { to } = await show();
    to(rolling());
    const [dice] = fake.made;
    dice.clear.mockClear();
    to({ phase: 'unknown', request, checking: true } as State);
    expect(dice.clear).toHaveBeenCalledOnce();
  });

  it('WebGL perdido no meio: avisa, sai, e as próximas são planas', async () => {
    const { to } = await show();
    to(rolling());
    expect(stageNow().accepts(request)).toBe(true);
    act(() => fake.made[0].lose());
    expect(stageNow().status).toBe('unavailable');
    expect(stageNow().accepts(request)).toBe(false);
    expect(screen.queryByTestId('dice-tray')).not.toBeInTheDocument();
    expect(() => to(landing)).not.toThrow();
  });

  it('sem WebGL: indisponível, sem erro', async () => {
    fake.refuses = true;
    await show();
    expect(stageNow().status).toBe('unavailable');
  });

  it('um erro ao desenhar não passa daqui', async () => {
    const { to } = await show();
    fake.made[0].start.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => to(rolling())).not.toThrow();
  });

  it('ao sair, libera tudo', async () => {
    const { unmount } = await show();
    unmount();
    expect(fake.made[0].dispose).toHaveBeenCalledOnce();
  });
});
