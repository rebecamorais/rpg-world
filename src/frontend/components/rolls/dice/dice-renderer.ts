import {
  AmbientLight,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  RingGeometry,
  Scene,
  ShadowMaterial,
  type WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { DiceMeshes, type DiceTheme, type Metal } from './dice-mesh';
import { type Landing, planLanding, poseOf } from './landing';
import { type Quat, type V3, aroundAxis, multiply, partial, unit } from './math';
import { type DieKind, dieOf, readUp } from './polyhedra';
import type { TableDie } from './table-dice';
import { type Throw, makeThrow } from './throw';

const CAMERA_HEIGHT = 30;
/** CSS pixels per scene unit; a die is about 2.4 units across. */
const ZOOM = { few: 34, many: 25 };
/** How long the dice lie on their values before they fade; the next roll takes them away sooner. */
const REST_MS = 4000;
const FADE_MS = 240;
const SPIN = 13;
const SETTLE_MS = 260;
/** One pass of light over the metal of a natural 20 or 1. */
const SHINE_MS = 1100;

interface Flying {
  mesh: Mesh<Mesh['geometry'], MeshStandardMaterial>;
  axis: V3;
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
  /** Around the d20 that counts, when advantage or disadvantage drops the other. */
  private readonly halo: Mesh<RingGeometry, MeshBasicMaterial>;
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
  private metal: Metal | null = null;
  /** The metal, over the die that counts. */
  private coat: Mesh<Mesh['geometry'], MeshStandardMaterial> | null = null;
  /** A room with lamps, never drawn: only what the metal reflects. */
  private readonly room: WebGLRenderTarget;
  private frame = 0;
  private restTimer: ReturnType<typeof setTimeout> | undefined;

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
    const mirror = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.room = mirror.fromScene(room, 0.04);
    room.dispose();
    mirror.dispose();
    this.scene.add(new AmbientLight(0xffffff, 0.75), new HemisphereLight(0xffffff, 0x555566, 1.1));
    this.sun.position.set(-7, 20, -5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 5;
    Object.assign(this.sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, far: 50 });
    this.floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.42 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.halo = new Mesh(
      new RingGeometry(1.8, 2.05, 64),
      new MeshBasicMaterial({ color: theme.glow, transparent: true }),
    );
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.visible = false;
    this.scene.add(this.sun, this.floor, this.halo);
    canvas.addEventListener('webglcontextlost', this.handleLost);
  }

  /** Compiles the shaders and draws the d20 once, in each material, so the first roll is smooth. */
  warm() {
    this.resize(1);
    const { geometry, material } = this.meshes.of('D20');
    const mesh = new Mesh(geometry, material);
    mesh.position.set(0, -50, 0);
    mesh.castShadow = true;
    const coats = (['gold', 'red'] as const).map(
      (metal) => new Mesh(geometry, this.meshes.metal(metal, this.room.texture)),
    );
    mesh.add(...coats);
    this.scene.add(mesh);
    this.renderer.render(this.scene, this.camera);
    this.scene.remove(mesh);
    this.renderer.render(this.scene, this.camera);
  }

  start(kinds: readonly DieKind[], seed: number) {
    this.clear();
    const many = kinds.length > 4;
    const size = this.resize(kinds.length);
    this.thrown = makeThrow(
      kinds,
      {
        width: Math.max(5, Math.min(many ? 12.5 : 9, size.width - 1)),
        depth: Math.max(6, Math.min(many ? 14 : 11, size.depth - 1)),
      },
      seed,
    );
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

  /**
   * Brings the dice in the air down on these values, in `ms`. With a `metal`, the d20 that counts
   * turns into it, but only once it stops: before that it would tell the number.
   */
  land(
    dice: readonly TableDie[],
    ms: number,
    { critical = false, metal = null }: { critical?: boolean; metal?: Metal | null } = {},
  ) {
    if (!this.thrown || this.phase !== 'air') return;
    // Not the dice that were thrown: better none than a wrong one
    if (dice.map((die) => die.kind).join() !== this.thrown.kinds.join()) return this.clear();
    this.dice = dice;
    this.landings = planLanding(this.thrown, dice, this.thrown.steps);
    this.landMs = ms;
    this.critical = critical;
    this.metal = metal;
    this.spinAtRelease = ((performance.now() - this.since) / 1000) * SPIN;
    this.enter('landing');
  }

  /** Ends the flight now: the dice are already lying on their values. */
  finish() {
    if (this.phase === 'landing') this.since = performance.now() - this.landMs;
    // Still in the air: there is no value to lie on
    else if (this.phase === 'air') this.clear();
  }

  clear() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.restTimer);
    this.frame = 0;
    for (const { mesh } of this.flying) {
      this.scene.remove(mesh);
      mesh.material.dispose();
    }
    this.halo.visible = false;
    this.coat?.removeFromParent();
    this.coat?.material.dispose();
    this.coat = null;
    const wasDrawn = this.flying.length > 0;
    this.flying = [];
    this.thrown = null;
    this.landings = null;
    this.phase = 'idle';
    delete this.canvas.dataset.reads;
    this.canvas.style.opacity = '1';
    if (wasDrawn) this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.handleLost);
    this.clear();
    this.meshes.dispose();
    this.room.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.halo.geometry.dispose();
    this.halo.material.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
    // Browsers allow few contexts at once, and wait for the collector to take one back
    this.renderer.forceContextLoss();
  }

  /** What the dice on the table really read, measured from how they lie. */
  private readings() {
    return this.flying.map(({ mesh }, i) => {
      const { x, y, z, w } = mesh.quaternion;
      return readUp(dieOf(this.dice[i].kind), [x, y, z, w]).reading.value;
    });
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
    if (this.frame === 0) this.frame = requestAnimationFrame(this.draw);
  }

  private readonly draw = (now: number) => {
    const moving = this.pose(Math.max(0, now - this.since));
    if (this.phase !== 'idle') this.renderer.render(this.scene, this.camera);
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
    if (this.phase === 'rest') return this.poseRest(elapsed);
    return true;
  }

  private enterRest() {
    this.phase = 'rest';
    this.since = performance.now();
    this.putCoat();
    this.restTimer = setTimeout(() => this.enter('fade'), REST_MS);
    this.canvas.dataset.reads = this.readings().join(' ');
  }

  private putCoat() {
    const which = this.dice.findIndex((die) => die.principal);
    if (!this.metal || which < 0) return;
    const { mesh } = this.flying[which];
    const material = this.meshes.metal(this.metal, this.room.texture).clone();
    material.opacity = 0;
    this.coat = new Mesh(mesh.geometry, material);
    this.coat.renderOrder = 1;
    mesh.add(this.coat);
  }

  /**
   * Of two d20, the dropped one goes pale and small, and the principal one grows inside a ring; the
   * other dice of the formula stay as they fell. The principal die turns to gold on a natural 20 and
   * to red metal on a natural 1, with one pass of light, or warms up on a critical with another
   * number. Then everything stops.
   */
  private poseRest(elapsed: number): boolean {
    const t = Math.min(1, elapsed / SETTLE_MS);
    const choice = this.dice.some((die) => !die.kept);
    this.flying.forEach(({ mesh }, i) => {
      if (this.dice[i]?.kept === false) {
        mesh.material.opacity = 1 - 0.65 * t;
        mesh.castShadow = false;
        mesh.scale.setScalar(1 - 0.25 * t);
        return;
      }
      if (!this.dice[i]?.principal) return;
      if (choice) {
        mesh.scale.setScalar(1 + 0.3 * t);
        // Over the other die, when they stopped side by side
        mesh.position.y = this.landings![i].height + 1.5 * t;
        this.halo.visible = true;
        this.halo.position.copy(mesh.position);
        this.halo.material.opacity = t;
      }
      if (this.critical && !this.coat) {
        mesh.material.emissive = new Color(this.theme.glow);
        mesh.material.emissiveIntensity = 0.3 * Math.sin(Math.PI * Math.min(1, t) * 0.75);
      }
    });
    if (!this.coat) return t < 1;
    const shine = Math.min(1, elapsed / SHINE_MS);
    this.coat.material.opacity = t;
    this.coat.material.envMapRotation.y = 2 * Math.PI * (1 - (1 - shine) ** 3);
    return shine < 1;
  }
}
