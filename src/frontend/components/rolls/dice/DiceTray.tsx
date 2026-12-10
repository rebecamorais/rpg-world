'use client';

import { useEffect, useRef, useState } from 'react';

import { createPortal } from 'react-dom';

import type { RollSession } from '../RollSession';
import { ONE_D20 } from '../roll-request';
import type { DiceRenderer } from './dice-renderer';
import { diceTheme } from './dice-theme';
import { plannedKinds, tableDice } from './table-dice';

/**
 * The 3D dice over the page. It only watches the session: the press already asked the server, the
 * controller's timer shows the number, and nothing here can change, hold or repeat a roll. All of
 * it, three.js and the physics included, is downloaded only for who chose it, once the page is
 * idle; until it is ready, and if it ever fails, rolls look like Quick.
 */
export default function DiceTray({
  session,
  color = 'var(--character-color)',
}: {
  session: RollSession;
  /** Any CSS color. The character's today; where a color picked by the player goes. */
  color?: string;
}) {
  const { state, stage } = session;
  const { open, close } = stage;
  const canvas = useRef<HTMLCanvasElement>(null);
  const here = useRef<HTMLSpanElement>(null);
  const renderer = useRef<DiceRenderer | null>(null);
  const thrown = useRef<string | null>(null);
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (lost) return;
    let gone = false;
    let made: DiceRenderer | null = null;
    const fail = () => {
      renderer.current = null;
      made?.dispose();
      made = null;
      if (gone) return;
      setLost(true);
      close('unavailable');
    };
    const load = async () => {
      try {
        const [{ DiceRenderer: Renderer }] = await Promise.all([
          import('./dice-renderer'),
          document.fonts.ready,
        ]);
        if (gone || !canvas.current || !here.current) return;
        made = new Renderer(canvas.current, diceTheme(here.current, color), fail);
        made.warm();
        renderer.current = made;
        open((request) => plannedKinds(request.dice ?? ONE_D20, request.mode) !== null);
      } catch {
        fail();
      }
    };
    // Safari has no requestIdleCallback
    const later = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const ticket = later(() => void load());
    return () => {
      gone = true;
      cancel(ticket);
      renderer.current = null;
      made?.dispose();
      close('off');
    };
  }, [color, lost, open, close]);

  useEffect(() => {
    const dice = renderer.current;
    if (!dice) return;
    try {
      if (state.phase === 'rolling' && state.look === 'immersive') {
        if (thrown.current !== state.id) {
          thrown.current = state.id;
          const kinds = plannedKinds(state.request.dice ?? ONE_D20, state.request.mode);
          if (kinds) dice.start(kinds, Date.now() % 100_000);
        }
        if (state.landing) {
          const { roll, ms } = state.landing;
          const down = tableDice(roll);
          if (down)
            dice.land(down, ms, {
              critical: roll.markers?.critical,
              metal: roll.markers?.natural20 ? 'gold' : roll.markers?.natural1 ? 'red' : null,
            });
          else dice.clear();
        }
      } else if (state.phase === 'result') dice.finish();
      else dice.clear();
    } catch {
      // The number comes by the controller's timer, with or without a drawing
      dice.clear();
    }
  }, [state]);

  return (
    <>
      <span ref={here} hidden />
      {!lost &&
        createPortal(
          <canvas
            // A canvas gives one WebGL context in its life: another color, another canvas
            key={color}
            ref={canvas}
            aria-hidden="true"
            data-testid="dice-tray"
            data-ready={stage.status === 'ready'}
            className="pointer-events-none fixed inset-0 z-40 size-full"
          />,
          document.body,
        )}
    </>
  );
}
