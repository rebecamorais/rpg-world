import { type Quat, type V3, aroundAxis, between, multiply, partial, rotate, seeded } from './math';
import { alignTop, dieOf, readUp, relabel } from './polyhedra';
import type { TableDie } from './table-dice';
import { type Throw, poseAt } from './throw';

const UP: V3 = [0, 1, 0];
/** Away from the player: the top of the screen. */
const AWAY: V3 = [0, 0, -1];

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

/** What turns one die's free motion into a landing on its number. */
export interface Landing {
  /** Which number sits where (a turn of the solid onto itself). */
  numbers: Quat;
  /** A turn around the vertical, spread over the flight, so the number ends upright. */
  yaw: number;
  /** The last degree or two that lays it flat, and its height on the table. */
  settle: Quat;
  height: number;
}

/** Plans the end of a throw on values that are already decided. */
export function planLanding(thrown: Throw, dice: readonly TableDie[], seed = 1): Landing[] {
  const random = seeded(seed);
  return dice.map((target, i) => {
    const die = dieOf(target.kind);
    const { turn } = poseAt(thrown, thrown.steps - 1, i);
    const { reading } = readUp(die, turn);
    const numbers = relabel(die, reading, target.value);
    const settle = between(rotate(turn, reading.direction), UP);
    const wanted = die.readings.find((r) => r.value === target.value)!;
    const top = rotate(multiply(multiply(settle, turn), numbers), wanted.top);
    // Upright, give or take a few degrees: lined up exactly, they look placed, not thrown
    const yaw = alignTop(top, AWAY, UP) + (random() - 0.5) * 0.4;
    return { numbers, yaw, settle, height: die.restHeight };
  });
}

/** Where a die is at `t` (0 to 1) of the throw. With no landing it is still free motion. */
export function poseOf(thrown: Throw, i: number, t: number, landing?: Landing) {
  const last = thrown.steps - 1;
  const at = clamp(t) * last;
  const from = poseAt(thrown, Math.floor(at), i);
  const to = poseAt(thrown, Math.min(last, Math.floor(at) + 1), i);
  const mix = at - Math.floor(at);
  const position = from.position.map(
    (v, axis) => v + (to.position[axis] - v) * mix,
  ) as unknown as V3;
  // Steps are 1/60 s apart: blending the quaternions straight is close enough, renormalized
  const sign = from.turn.reduce((sum, v, k) => sum + v * to.turn[k], 0) < 0 ? -1 : 1;
  const raw = from.turn.map((v, k) => v + (sign * to.turn[k] - v) * mix);
  const n = Math.hypot(...raw);
  const turn = raw.map((v) => v / n) as unknown as Quat;
  if (!landing) return { position, turn };

  const flat = ease(clamp((t - 0.8) / 0.2));
  const yaw = aroundAxis(UP, landing.yaw * ease(clamp(t / 0.7)));
  return {
    position: [position[0], position[1] + (landing.height - position[1]) * flat, position[2]] as V3,
    turn: multiply(multiply(yaw, multiply(partial(landing.settle, flat), turn)), landing.numbers),
  };
}
