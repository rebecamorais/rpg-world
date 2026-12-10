import { Body, ContactMaterial, ConvexPolyhedron, Material, Plane, Vec3, World } from 'cannon-es';

import { type Quat, type V3, aroundAxis, seeded, unit } from './math';
import { type DieKind, dieOf, readUp } from './polyhedra';

const STEP = 1 / 60;
const MAX_STEPS = 200;
const ATTEMPTS = 3;
/** Position and orientation. */
const STRIDE = 7;

export interface Throw {
  kinds: DieKind[];
  steps: number;
  /** `steps` × dice × STRIDE: where each die is at each step. */
  frames: Float32Array;
  /** When a die hits the table, from 0 to 1 of the throw, for the optional sound. */
  hits: { at: number; force: number }[];
}

const shapes = new Map<DieKind, ConvexPolyhedron>();
function shapeOf(kind: DieKind) {
  const known = shapes.get(kind);
  if (known) return known;
  const die = dieOf(kind);
  const shape = new ConvexPolyhedron({
    vertices: die.corners.map((c) => new Vec3(...c)),
    faces: die.faces.map((f) => [...f.corners]),
  });
  shapes.set(kind, shape);
  return shape;
}

function simulate(kinds: readonly DieKind[], area: { width: number; depth: number }, seed: number) {
  const random = seeded(seed);
  const between = (low: number, high: number) => low + random() * (high - low);
  const die = new Material('die');
  const table = new Material('tabletop');
  const edge = new Material('edge');
  // Heavy gravity: small dice seen from close fall fast
  const world = new World({ gravity: new Vec3(0, -62, 0), allowSleep: false });
  world.addContactMaterial(new ContactMaterial(die, table, { friction: 0.22, restitution: 0.38 }));
  // Slippery dice and edges: nothing stops leaning on them
  world.addContactMaterial(new ContactMaterial(die, die, { friction: 0, restitution: 0.5 }));
  world.addContactMaterial(new ContactMaterial(die, edge, { friction: 0, restitution: 0.5 }));

  const floor = new Body({ mass: 0, material: table, shape: new Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);
  const walls: [V3, number][] = [
    [[-area.width / 2, 0, 0], Math.PI / 2],
    [[area.width / 2, 0, 0], -Math.PI / 2],
    [[0, 0, -area.depth / 2], 0],
    [[0, 0, area.depth / 2], Math.PI],
  ];
  for (const [position, turn] of walls) {
    const wall = new Body({ mass: 0, material: edge, shape: new Plane() });
    wall.position.set(...position);
    wall.quaternion.setFromEuler(0, turn, 0);
    world.addBody(wall);
  }

  // From the near edge (the player's side), in loose rows, toward the middle
  const perRow = Math.max(1, Math.min(4, Math.floor(area.width / 2.7)));
  const bodies = kinds.map((kind, i) => {
    const inRow = Math.min(perRow, kinds.length - Math.floor(i / perRow) * perRow);
    const body = new Body({ mass: 1, material: die, shape: shapeOf(kind) });
    const x = ((i % perRow) - (inRow - 1) / 2) * 2.6;
    body.position.set(x, 2.6 + Math.floor(i / perRow) * 2.7, area.depth / 2 - 1.5);
    const [qx, qy, qz, qw] = aroundAxis(
      unit([between(-1, 1), between(-1, 1), between(-1, 1) + 0.01]),
      between(0, Math.PI * 2),
    );
    body.quaternion.set(qx, qy, qz, qw);
    // Each row slower than the one before, and the outer dice outward: the pool opens as it flies
    const row = Math.floor(i / perRow);
    const pace = (1.25 - row * 0.3) * between(0.85, 1.05);
    body.velocity.set(x * 0.9 + between(-2, 2), between(0, 4), -area.depth * pace);
    body.angularVelocity.set(between(-26, -14), between(-9, 9), between(-12, 12));
    body.linearDamping = 0.12;
    body.angularDamping = 0.16;
    world.addBody(body);
    return body;
  });

  const hits: { step: number; force: number }[] = [];
  let step = 0;
  bodies.forEach((body) =>
    body.addEventListener(
      'collide',
      (event: { contact: { getImpactVelocityAlongNormal(): number } }) => {
        const force = Math.abs(event.contact.getImpactVelocityAlongNormal());
        if (force > 3) hits.push({ step, force });
      },
    ),
  );

  const frames = new Float32Array(MAX_STEPS * kinds.length * STRIDE);
  let calm = 0;
  for (; step < MAX_STEPS && calm < 6; step += 1) {
    bodies.forEach((body, i) => {
      const { position: p, quaternion: q } = body;
      frames.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], (step * kinds.length + i) * STRIDE);
    });
    world.step(STEP);
    const still = bodies.every(
      (body) => body.velocity.lengthSquared() < 0.12 && body.angularVelocity.lengthSquared() < 0.2,
    );
    calm = still ? calm + 1 : 0;
  }
  return { steps: step, frames, hits };
}

export const poseAt = (thrown: Throw, step: number, die: number): { position: V3; turn: Quat } => {
  const at = (step * thrown.kinds.length + die) * STRIDE;
  const f = thrown.frames;
  return {
    position: [f[at], f[at + 1], f[at + 2]],
    turn: [f[at + 3], f[at + 4], f[at + 5], f[at + 6]],
  };
};

/**
 * A whole throw, computed before it plays: how the dice fly and where they stop. It knows nothing
 * of the roll's numbers. A throw where a die stops leaning on another is thrown again (another
 * seed): this is only motion, so it costs no roll.
 */
export function makeThrow(
  kinds: readonly DieKind[],
  area: { width: number; depth: number },
  seed: number,
): Throw {
  let best: Throw | null = null;
  let bestFlatness = -1;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const { steps, frames, hits } = simulate(kinds, area, seed + attempt * 7919);
    const thrown: Throw = {
      kinds: [...kinds],
      steps,
      frames,
      hits: hits.map((h) => ({ at: h.step / steps, force: h.force })),
    };
    const flatness = Math.min(
      ...kinds.map((kind, i) => {
        const { turn, position } = poseAt(thrown, steps - 1, i);
        const die = dieOf(kind);
        // On top of another die: flat, but not on the table
        return position[1] > die.restHeight + 0.25 ? 0 : readUp(die, turn).flatness;
      }),
    );
    if (flatness > bestFlatness) [best, bestFlatness] = [thrown, flatness];
    if (flatness > 0.93) break;
  }
  return best!;
}
