import { faceSource } from '@tests/helpers/dice-random';
import type { Mesh, MeshStandardMaterial, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parse } from '@shared/dice/parse';
import { type RollMode, evaluate } from '@shared/dice/roll';

import type { DiceTheme } from './dice-mesh';
import { DiceRenderer } from './dice-renderer';
import { tableDice } from './table-dice';

const drawn = vi.hoisted(() => ({ scene: null as unknown }));
// Everything of three.js is real but the two that need a graphics card
vi.mock('three', async (original) => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    shadowMap = {};
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    render = (scene: unknown) => {
      drawn.scene = scene;
    };
  },
  PMREMGenerator: class {
    fromScene = () => ({ texture: null });
    dispose = vi.fn();
  },
}));
vi.mock('./dice-mesh', async () => {
  const { BufferGeometry, MeshStandardMaterial: Material } = await import('three');
  return {
    DiceMeshes: class {
      of = () => ({ geometry: new BufferGeometry(), material: new Material() });
      metal = (name: string) => new Material({ name });
    },
  };
});

type Die = Mesh<Mesh['geometry'], MeshStandardMaterial>;
const isMesh = (object: unknown): object is Die => (object as Mesh).isMesh;

let now = 0;
let frame: FrameRequestCallback | null = null;
const tick = (ms: number) => {
  now += ms;
  const run = frame;
  frame = null;
  run?.(now);
};

/** The table once the dice stopped: what the engine rolled, drawn by the real renderer. */
function rest(formula: string, mode: RollMode, faces: number[], type: 'free' | 'attack' = 'free') {
  const result = evaluate(parse(formula, { tags: [] }), {
    type,
    mode,
    resolve: () => ({ value: 0, label: '' }),
    critThreshold: 19,
    random: faceSource(...faces),
  });
  const dice = tableDice(result)!;
  const { natural20, natural1, critical } = result.markers!;
  const renderer = new DiceRenderer(
    {
      clientWidth: 1280,
      clientHeight: 800,
      style: {},
      dataset: {},
      addEventListener: vi.fn(),
    } as unknown as HTMLCanvasElement,
    { glow: 'rgb(255, 200, 0)' } as DiceTheme,
    vi.fn(),
  );
  renderer.start(
    dice.map((die) => die.kind),
    7,
  );
  renderer.land(dice, 500, { critical, metal: natural20 ? 'gold' : natural1 ? 'red' : null });
  tick(500);
  tick(130);
  tick(2000);
  const [, halo, ...meshes] = (drawn.scene as Scene).children.filter(isMesh);
  return {
    looks: meshes.map((mesh) => ({
      size: mesh.scale.x,
      metal: mesh.children.filter(isMesh).map((coat) => coat.material.name)[0] ?? null,
      pale: mesh.material.opacity < 1,
    })),
    haloOn: halo.visible
      ? meshes.findIndex(
          (mesh) => mesh.position.x === halo.position.x && mesh.position.z === halo.position.z,
        )
      : null,
    glows: meshes.map((mesh) => mesh.material.emissiveIntensity < 1),
  };
}

const plain = { size: 1, metal: null, pale: false };
const dropped = { size: 0.75, metal: null, pale: true };
const chosen = (metal: string | null = null) => ({ size: 1.3, metal, pale: false });

describe('DiceRenderer at rest', () => {
  beforeEach(() => {
    now = 1000;
    frame = null;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      frame = run;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      frame = null;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // The faces are what each die rolls, in the order of the formula
  it.each([
    ['1d20 + 1d4', 'advantage', [5, 17, 3], [dropped, chosen(), plain], 1],
    ['1d20 + 1d4', 'advantage', [20, 6, 4], [chosen('gold'), dropped, plain], 0],
    ['1d20 + 1d4', 'disadvantage', [12, 1, 2], [dropped, chosen('red'), plain], 1],
    ['1d4 + 1d20', 'disadvantage', [2, 9, 15], [plain, chosen(), dropped], 1],
    // The other d20s rolled the same number: only the principal one answers to it
    ['2d20 + 1d20', 'advantage', [20, 1, 4, 20], [plain, plain, dropped, chosen('gold')], 3],
    ['2d20 + 1d20', 'disadvantage', [1, 20, 1, 8], [plain, plain, chosen('red'), dropped], 2],
  ] as const)('%s %s %j: only the principal die stands out', (formula, mode, faces, looks, on) => {
    const table = rest(formula, mode, [...faces]);
    expect(table.looks).toEqual(looks);
    expect(table.haloOn).toBe(on);
  });

  it.each([
    ['2d20 + 1d20', [1, 20, 20], [null, null, 'gold']],
    ['2d20 + 1d20', [20, 1, 1], [null, null, 'red']],
    ['2d20 + 1d20', [20, 1, 11], [null, null, null]],
    ['1d20 + 2d20', [20, 20, 1], ['gold', null, null]],
  ] as const)('%s normal %j: the metal is on the principal die', (formula, faces, metals) => {
    const table = rest(formula, 'normal', [...faces]);
    expect(table.looks).toEqual(metals.map((metal) => ({ ...plain, metal })));
    expect(table.haloOn).toBeNull();
  });

  it('a critical on a 19 warms up only the principal die', () => {
    expect(rest('1d20 + 1d4', 'normal', [19, 4], 'attack').glows).toEqual([true, false]);
  });
});
