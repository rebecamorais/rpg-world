import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  type MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from 'three';

import { DiceMeshes, type DiceTheme } from './dice-mesh';
import { type Landing, planLanding, poseOf } from './landing';
import { type Quat, type V3, aroundAxis, multiply, partial, unit } from './math';
import { type DieKind, dieOf, readUp } from './polyhedra';
import type { TableDie } from './roll-dice';
import { type Throw, makeThrow } from './throw';

const CAMERA_HEIGHT = 30;
/** CSS pixels per scene unit; a die is about 2.4 units across. */
const ZOOM = { few: 34, many: 25 };
const REST_MS = 1500;
const FADE_MS = 240;
const SPIN = 13;

interface Flying {
  mesh: Mesh<Mesh['geometry'], MeshStandardMaterial>;
  axis: V3;
}

/** Numbers for the lab's measurements; nothing in the product reads them. */
export interface DiceStats {
  throwMs: number;
  frameMs: number[];
  drawMs: number[];
}

/**
 * Draws dice over the page. It is told what to show and has no say in it: `start` puts the dice in
 * the air before the answer exists, `land` brings them down on the values of the answer. It draws
 * only while something moves; a resting or empty table costs nothing.
 */
export class DiceRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(30, 1, 1, 80);
  private readonly sun = new DirectionalLight(0xffffff, 2.6);
  private readonly floor: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly meshes: DiceMeshes;
  private flying: Flying[] = [];
  private thrown: Throw | null = null;
  private landings: Landing[] | null = null;
  private dice: readonly TableDie[] = [];
  private phase: 'idle' | 'air' | 'landing' | 'rest' | 'fade' = 'idle';
  private since = 0;
  private spinAtRelease = 0;
  private landMs = 0;
  private critical = false;
  private onLanded: (() => void) | null = null;
  private frame = 0;
  private restTimer: ReturnType<typeof setTimeout> | undefined;
  private lastFrameAt = 0;
  readonly stats: DiceStats = { throwMs: 0, frameMs: [], drawMs: [] };

  /** `onLost` is called once, when the browser takes the WebGL context away. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly theme: DiceTheme,
    private readonly onLost: () => void,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.meshes = new DiceMeshes(theme);
    this.scene.add(new AmbientLight(0xffffff, 0.75), new HemisphereLight(0xffffff, 0x555566, 1.1));
    this.sun.position.set(-7, 20, -5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 5;
    Object.assign(this.sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 50 });
    this.floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.42 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.sun, this.floor);
    canvas.addEventListener('webglcontextlost', this.handleLost);
  }

  /** Compiles the shaders and draws the usual die once, off screen, so the first roll is smooth. */
  warm() {
    this.resize(1);
    const { geometry, material } = this.meshes.of('D20');
    const mesh = new Mesh(geometry, material);
    mesh.position.set(0, -50, 0);
    mesh.castShadow = true;
    this.scene.add(mesh);
    this.renderer.render(this.scene, this.camera);
    this.scene.remove(mesh);
    this.renderer.render(this.scene, this.camera);
  }

  start(kinds: readonly DieKind[], seed: number) {
    this.clear();
    const many = kinds.length > 4;
    const size = this.resize(kinds.length);
    const before = performance.now();
    this.thrown = makeThrow(
      kinds,
      {
        width: Math.max(5, Math.min(many ? 12.5 : 9, size.width - 1)),
        depth: Math.max(6, Math.min(many ? 14 : 11, size.depth - 1)),
      },
      seed,
    );
    this.stats.throwMs = performance.now() - before;
    this.stats.frameMs = [];
    this.stats.drawMs = [];
    this.flying = kinds.map((kind, i) => {
      const { geometry, material } = this.meshes.of(kind);
      const mesh = new Mesh(geometry, material.clone());
      mesh.castShadow = true;
      this.scene.add(mesh);
      const angle = i * 2.4 + seed;
      return { mesh, axis: unit([Math.cos(angle), 0.5, 0.4 * Math.sin(angle)]) };
    });
    this.enter('air');
  }

  /** Brings the dice in the air down on these values, in `ms`. */
  land(
    dice: readonly TableDie[],
    ms: number,
    options: { critical?: boolean; onLanded: () => void },
  ) {
    if (!this.thrown || this.phase !== 'air') return options.onLanded();
    this.dice = dice;
    this.landings = planLanding(this.thrown, dice, this.thrown.steps);
    this.landMs = ms;
    this.critical = options.critical ?? false;
    this.onLanded = options.onLanded;
    this.spinAtRelease = ((performance.now() - this.since) / 1000) * SPIN;
    this.enter('landing');
  }

  /** Ends the flight now: the dice are already lying on their values. */
  finish() {
    if (this.phase === 'landing') this.since = performance.now() - this.landMs;
  }

  hitsOf() {
    return this.thrown?.hits ?? [];
  }

  clear() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.restTimer);
    this.frame = 0;
    for (const { mesh } of this.flying) {
      this.scene.remove(mesh);
      mesh.material.dispose();
    }
    const wasDrawn = this.flying.length > 0;
    this.flying = [];
    this.thrown = null;
    this.landings = null;
    this.onLanded = null;
    this.phase = 'idle';
    this.canvas.style.opacity = '1';
    if (wasDrawn) this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.clear();
    this.meshes.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }

  /** Geometries and textures alive on the GPU, to check that nothing piles up. */
  memory() {
    return { ...this.renderer.info.memory, programs: this.renderer.info.programs?.length ?? 0 };
  }

  /** What the dice on the table really read, measured from how they lie: the check of `land`. */
  readings() {
    return this.flying.map(({ mesh }, i) => {
      const { x, y, z, w } = mesh.quaternion;
      return readUp(dieOf(this.dice[i].kind), [x, y, z, w]).reading.value;
    });
  }

  get running() {
    return this.frame !== 0;
  }

  private readonly handleLost = (event: Event) => {
    event.preventDefault();
    this.clear();
    this.onLost();
  };

  private resize(diceCount: number) {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    const zoom = diceCount > 4 ? ZOOM.many : ZOOM.few;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov = (2 * Math.atan(height / zoom / 2 / CAMERA_HEIGHT) * 180) / Math.PI;
    // Almost from above, so the number that counts faces the player
    this.camera.position.set(0, CAMERA_HEIGHT, 5);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    return { width: width / zoom, depth: height / zoom };
  }

  private enter(phase: DiceRenderer['phase']) {
    this.phase = phase;
    this.since = performance.now();
    if (this.frame === 0) {
      this.lastFrameAt = 0;
      this.frame = requestAnimationFrame(this.draw);
    }
  }

  private readonly draw = (now: number) => {
    if (this.lastFrameAt) this.stats.frameMs.push(now - this.lastFrameAt);
    this.lastFrameAt = now;
    const before = performance.now();
    const moving = this.pose(Math.max(0, now - this.since));
    if (this.phase !== 'idle') this.renderer.render(this.scene, this.camera);
    this.stats.drawMs.push(performance.now() - before);
    this.frame = moving ? requestAnimationFrame(this.draw) : 0;
  };

  /** Places everything for this moment; false when nothing will move until the next call. */
  private pose(elapsed: number): boolean {
    const { thrown } = this;
    if (!thrown) return false;

    if (this.phase === 'fade') {
      this.canvas.style.opacity = String(Math.max(0, 1 - elapsed / FADE_MS));
      if (elapsed < FADE_MS) return true;
      // After this frame: clear() cancels the frame it runs in
      queueMicrotask(() => this.phase === 'fade' && this.clear());
      return false;
    }

    const t = this.phase === 'air' ? 0 : Math.min(1, elapsed / this.landMs);
    if (this.phase !== 'rest') {
      this.flying.forEach(({ mesh, axis }, i) => {
        const { position, turn } = poseOf(thrown, i, t, this.landings?.[i]);
        const angle = this.phase === 'air' ? (elapsed / 1000) * SPIN : this.spinAtRelease;
        // The spin of the wait fades into the throw's own motion
        const wait: Quat = aroundAxis(axis, ((angle + Math.PI) % (2 * Math.PI)) - Math.PI);
        const extra = partial(wait, this.phase === 'air' ? 1 : Math.max(0, 1 - t / 0.35));
        mesh.position.set(...position);
        mesh.quaternion.set(...multiply(extra, turn));
        mesh.scale.setScalar(this.phase === 'air' ? Math.min(1, 0.4 + elapsed / 160) : 1);
      });
    }
    if (this.phase === 'landing' && t >= 1) {
      this.enterRest();
      return true;
    }
    if (this.phase === 'rest') return this.poseRest(Math.min(1, elapsed / 260));
    return true;
  }

  private enterRest() {
    this.phase = 'rest';
    this.since = performance.now();
    this.restTimer = setTimeout(() => this.enter('fade'), REST_MS);
    const landed = this.onLanded;
    this.onLanded = null;
    landed?.();
  }

  /** The dropped d20 goes pale and small; a critical's warms up. Then everything stops. */
  private poseRest(t: number): boolean {
    this.flying.forEach(({ mesh }, i) => {
      if (this.dice[i]?.kept === false) {
        mesh.material.transparent = true;
        mesh.material.opacity = 1 - 0.68 * t;
        mesh.scale.setScalar(1 - 0.16 * t);
      } else if (this.critical) {
        mesh.material.emissive = new Color(this.theme.glow);
        mesh.material.emissiveIntensity = 0.3 * Math.sin(Math.PI * Math.min(1, t) * 0.75);
      }
    });
    return t < 1;
  }
}
