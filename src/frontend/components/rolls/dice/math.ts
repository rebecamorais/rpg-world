/** The little vector math the dice need, on plain tuples: no renderer, no physics engine. */
export type V3 = readonly [number, number, number];
/** x, y, z, w: the order three.js and cannon-es use. */
export type Quat = readonly [number, number, number, number];

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => scale(a, 1 / length(a));
export const mean = (points: readonly V3[]): V3 =>
  scale(
    points.reduce((sum, p) => add(sum, p), [0, 0, 0] as V3),
    1 / points.length,
  );

const IDENTITY: Quat = [0, 0, 0, 1];

export function multiply(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function rotate(q: Quat, v: V3): V3 {
  const axis: V3 = [q[0], q[1], q[2]];
  const t = scale(cross(axis, v), 2);
  return add(add(v, scale(t, q[3])), cross(axis, t));
}

export function aroundAxis(axis: V3, angle: number): Quat {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
}

/** The shortest rotation that takes unit vector `from` to unit vector `to`. */
export function between(from: V3, to: V3): Quat {
  const w = 1 + dot(from, to);
  if (w < 1e-6) {
    const side = Math.abs(from[0]) < 0.9 ? ([1, 0, 0] as V3) : ([0, 1, 0] as V3);
    return aroundAxis(unit(cross(from, side)), Math.PI);
  }
  const c = cross(from, to);
  const n = Math.hypot(c[0], c[1], c[2], w);
  return [c[0] / n, c[1] / n, c[2] / n, w / n];
}

/** Slerp from no rotation to `q`. */
export function partial(q: Quat, t: number): Quat {
  const [x, y, z, w] = q[3] < 0 ? ([-q[0], -q[1], -q[2], -q[3]] as Quat) : q;
  const angle = 2 * Math.acos(Math.min(1, w));
  if (angle < 1e-6) return IDENTITY;
  return aroundAxis(unit([x, y, z]), angle * t);
}

/** A repeatable random source for the throw's look. Never for a result: those come from the roll. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
