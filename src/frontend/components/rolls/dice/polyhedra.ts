import {
  type Quat,
  type V3,
  add,
  aroundAxis,
  between,
  cross,
  dot,
  length,
  mean,
  multiply,
  rotate,
  scale,
  sub,
  unit,
} from './math';

/**
 * A die as a solid. A d100 is two of them: the tens ("00" to "90") and the units ("0" to "9").
 * Capitals on purpose: a lower-case name would be taken for a game icon by `scripts/game-icons.ts`.
 */
export type DieKind = 'D4' | 'D6' | 'D8' | 'D10' | 'D12' | 'D20' | 'tens' | 'units';

export interface DieFace {
  /** Corners, counterclockwise seen from outside. */
  corners: number[];
  normal: V3;
  center: V3;
  /** The way the number's top points, along the face. */
  top: V3;
  /** What is printed. The d4 prints three numbers, one by each corner, so it has none here. */
  label: string;
}

/** A direction that is "up" when the die shows `value`: a face, or a corner on the d4. */
export interface Reading {
  direction: V3;
  value: number;
  /** The way the number's top points when it is read. */
  top: V3;
}

export interface Die {
  kind: DieKind;
  corners: V3[];
  faces: DieFace[];
  readings: Reading[];
  /** From the center to the table when it lies flat. */
  restHeight: number;
}

const PHI = (1 + Math.sqrt(5)) / 2;
const signs = [-1, 1];
const cyclic = ([a, b, c]: V3): V3[] => [
  [a, b, c],
  [c, a, b],
  [b, c, a],
];

const CUBE: V3[] = signs.flatMap((x) => signs.flatMap((y) => signs.map((z): V3 => [x, y, z])));
const AXES: V3[] = signs.flatMap((s) => cyclic([s, 0, 0]));
const ICOSA: V3[] = signs.flatMap((a) => signs.flatMap((b) => cyclic([0, a, b * PHI])));
const DODECA: V3[] = [
  ...CUBE,
  ...signs.flatMap((a) => signs.flatMap((b) => cyclic([0, a * PHI, b / PHI]))),
];
const TETRA: V3[] = [
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
];

// A pentagonal trapezohedron: the height of the ring's zigzag that keeps each kite flat
const COS36 = Math.cos(Math.PI / 5);
const ZIGZAG = (1 - COS36) / (1 + COS36);
const ring = (i: number): V3 => {
  const angle = (i * Math.PI) / 5;
  return [Math.cos(angle), i % 2 === 0 ? ZIGZAG : -ZIGZAG, Math.sin(angle)];
};
const TRAPEZO: V3[] = [[0, 1, 0], [0, -1, 0], ...Array.from({ length: 10 }, (_, i) => ring(i))];
const TRAPEZO_NORMALS: V3[] = Array.from({ length: 10 }, (_, i) => {
  // The kite of the upper pole hangs from an odd (low) tip; the lower pole's from an even one
  const pole = TRAPEZO[i % 2 === 1 ? 0 : 1];
  const normal = unit(cross(sub(ring(i + 1), pole), sub(ring(i + 9), pole)));
  return dot(normal, ring(i)) > 0 ? normal : scale(normal, -1);
});

/** Corners and outward normals; the radius is the die's size in the scene. */
const SOLIDS: Record<DieKind, { corners: V3[]; normals: V3[]; radius: number }> = {
  D4: { corners: TETRA, normals: TETRA.map((c) => scale(c, -1)), radius: 1.3 },
  D6: { corners: CUBE, normals: AXES, radius: 1.28 },
  D8: { corners: AXES, normals: CUBE, radius: 1.22 },
  D10: { corners: TRAPEZO, normals: TRAPEZO_NORMALS, radius: 1.2 },
  D12: { corners: DODECA, normals: ICOSA, radius: 1.18 },
  D20: { corners: ICOSA, normals: DODECA, radius: 1.25 },
  tens: { corners: TRAPEZO, normals: TRAPEZO_NORMALS, radius: 1.2 },
  units: { corners: TRAPEZO, normals: TRAPEZO_NORMALS, radius: 1.2 },
};

/** The value and the print of the n-th number of a die (0-based). */
function numberOf(kind: DieKind, n: number): { value: number; label: string } {
  if (kind === 'tens') return { value: n * 10, label: n === 0 ? '00' : String(n * 10) };
  if (kind === 'units') return { value: n, label: String(n) };
  return { value: n + 1, label: String(n + 1) };
}

/** Opposite faces add up to the same sum, as on a real die. */
function numberFaces(normals: readonly V3[]): number[] {
  const numbers = new Array<number>(normals.length).fill(-1);
  let pair = 0;
  normals.forEach((normal, i) => {
    if (numbers[i] !== -1) return;
    const opposite = normals.findIndex((other) => dot(normal, other) < -0.999);
    const low = pair;
    const high = normals.length - 1 - pair;
    [numbers[i], numbers[opposite]] = pair % 2 === 0 ? [low, high] : [high, low];
    pair += 1;
  });
  return numbers;
}

function build(kind: DieKind): Die {
  const solid = SOLIDS[kind];
  const size = solid.radius / Math.max(...solid.corners.map(length));
  const corners = solid.corners.map((c) => scale(c, size));
  const normals = solid.normals.map(unit);
  const numbers = kind === 'D4' ? [] : numberFaces(normals);

  const faces = normals.map((normal, i): DieFace => {
    const furthest = Math.max(...corners.map((c) => dot(c, normal)));
    const own = corners.flatMap((c, n) => (dot(c, normal) > furthest - 1e-6 ? [n] : []));
    const center = mean(own.map((n) => corners[n]));
    const right = unit(sub(corners[own[0]], center));
    const up = cross(normal, right);
    const angle = (n: number) => {
      const arm = sub(corners[n], center);
      return Math.atan2(dot(arm, up), dot(arm, right));
    };
    own.sort((a, b) => angle(a) - angle(b));
    // A cube's number faces an edge, a d10's the pole, the others' a corner
    const top =
      kind === 'D6'
        ? mean([corners[own[0]], corners[own[1]]])
        : corners[own.find((n) => solid.corners === TRAPEZO && n < 2) ?? own[0]];
    return {
      corners: own,
      normal,
      center,
      top: unit(sub(top, center)),
      label: kind === 'D4' ? '' : numberOf(kind, numbers[i]).label,
    };
  });

  const readings =
    kind === 'D4'
      ? corners.map((c, i): Reading => {
          const direction = unit(c);
          const side = corners[(i + 1) % 4];
          const along = sub(side, scale(direction, dot(side, direction)));
          return { direction, value: i + 1, top: unit(along) };
        })
      : faces.map((face, i): Reading => ({
          direction: face.normal,
          value: numberOf(kind, numbers[i]).value,
          top: face.top,
        }));
  return { kind, corners, faces, readings, restHeight: dot(faces[0].center, faces[0].normal) };
}

const built = new Map<DieKind, Die>();
export function dieOf(kind: DieKind): Die {
  const known = built.get(kind) ?? build(kind);
  built.set(kind, known);
  return known;
}

const UP: V3 = [0, 1, 0];

/** The reading that points up with the die turned this way, and how straight up it is (1 = flat). */
export function readUp(die: Die, orientation: Quat): { reading: Reading; flatness: number } {
  let reading = die.readings[0];
  let flatness = -1;
  for (const candidate of die.readings) {
    const height = dot(rotate(orientation, candidate.direction), UP);
    if (height > flatness) [reading, flatness] = [candidate, height];
  }
  return { reading, flatness };
}

/**
 * The turn of the solid onto itself that puts `value` where the die landed. The throw keeps its
 * motion and its outline: only which number sits on which face changes, before anybody can read
 * it. This is what lets the animation end on a result that was already decided.
 */
export function relabel(die: Die, landed: Reading, value: number): Quat {
  const wanted = die.readings.find((r) => r.value === value);
  if (!wanted) throw new RangeError(`${die.kind} has no ${value}`);
  const first = between(wanted.direction, landed.direction);
  // Number over number and top over top: on these solids that is always one of their own turns
  const spin = alignTop(rotate(first, wanted.top), landed.top, landed.direction);
  return multiply(aroundAxis(landed.direction, spin), first);
}

/** The signed angle, around `axis`, that takes `from` to `to` (both across the axis). */
export function alignTop(from: V3, to: V3, axis: V3): number {
  return Math.atan2(dot(cross(from, to), axis), dot(from, to));
}

/** A face's corners pulled toward its center: the gap becomes the rounded edge. */
export function insetFace(die: Die, face: DieFace, by: number): V3[] {
  return face.corners.map((n) => add(die.corners[n], scale(sub(face.center, die.corners[n]), by)));
}
