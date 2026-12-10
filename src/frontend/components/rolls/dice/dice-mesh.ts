import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three';

import { type V3, cross, dot, length, sub } from './math';
import { type Die, type DieKind, dieOf, insetFace } from './polyhedra';

/** Plain sRGB colors: the caller resolves the design tokens. */
export interface DiceTheme {
  body: string;
  shade: string;
  edge: string;
  ink: string;
  glow: string;
  font: string;
}

/** What a natural 20 and a natural 1 turn the die into. */
export type Metal = 'gold' | 'red';

/** Dark numbers on the gold, where white can't be read; white ones on the red. */
const METALS: Record<Metal, Pick<DiceTheme, 'body' | 'shade' | 'edge' | 'ink'>> = {
  gold: {
    body: 'rgb(255, 196, 64)',
    shade: 'rgb(214, 144, 28)',
    edge: 'rgb(255, 222, 130)',
    ink: 'rgb(38, 20, 0)',
  },
  red: {
    body: 'rgb(190, 16, 28)',
    shade: 'rgb(120, 4, 14)',
    edge: 'rgb(255, 96, 96)',
    ink: 'rgb(255, 255, 255)',
  },
};

const COLUMNS = 5;
const ROWS = 4;
const SHEET = 1024;
const CELL = { width: SHEET / COLUMNS, height: SHEET / ROWS };
const HALF = Math.min(CELL.width, CELL.height) / 2;
const BEVEL = 0.1;

const cellCenter = (i: number) => ({
  x: ((i % COLUMNS) + 0.5) * CELL.width,
  y: (Math.floor(i / COLUMNS) + 0.5) * CELL.height,
});
const reach = (die: Die, i: number) =>
  Math.max(...die.faces[i].corners.map((n) => length(sub(die.corners[n], die.faces[i].center))));

/** How tall the number is, as a share of the face's reach. */
const NUMBER_SIZE: Record<DieKind, number> = {
  D4: 0.46,
  D6: 0.95,
  D8: 0.72,
  D10: 0.62,
  D12: 0.82,
  D20: 0.74,
  tens: 0.5,
  units: 0.66,
};

/** All the faces of one die, drawn once on a canvas: no image files, so no asset licenses. */
function drawFaces(kind: DieKind, theme: DiceTheme): HTMLCanvasElement {
  const die = dieOf(kind);
  const canvas = document.createElement('canvas');
  canvas.width = SHEET;
  canvas.height = SHEET;
  const ink = canvas.getContext('2d')!;
  ink.fillStyle = theme.edge;
  ink.fillRect(0, 0, SHEET, SHEET);
  ink.textAlign = 'center';
  ink.textBaseline = 'alphabetic';

  const write = (text: string, x: number, y: number, size: number) => {
    ink.font = `700 ${size}px ${theme.font}`;
    const box = ink.measureText(text);
    const middle = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
    ink.fillStyle = theme.ink;
    ink.fillText(text, x, y + middle);
    if (text === '6' || text === '9') {
      ink.fillRect(x - size * 0.24, y + middle + size * 0.1, size * 0.48, size * 0.07);
    }
  };

  die.faces.forEach((face, i) => {
    const { x, y } = cellCenter(i);
    // A soft light in each face, so the resin doesn't look like flat paint
    const light = ink.createRadialGradient(x, y - HALF * 0.35, 0, x, y, HALF * 1.1);
    light.addColorStop(0, theme.body);
    light.addColorStop(1, theme.shade);
    ink.fillStyle = light;
    ink.fillRect(x - CELL.width / 2, y - CELL.height / 2, CELL.width, CELL.height);
    const size = NUMBER_SIZE[kind] * HALF;
    if (kind !== 'D4') {
      write(face.label, x, y, size);
      return;
    }
    // The d4 is read at its top corner: each face carries its three corners' numbers
    const right = cross(face.top, face.normal);
    for (const n of face.corners) {
      const arm = sub(die.corners[n], face.center);
      const angle = Math.atan2(dot(arm, right), dot(arm, face.top));
      ink.save();
      ink.translate(x, y);
      ink.rotate(angle);
      write(String(die.readings[n].value), 0, -HALF * 0.42, size);
      ink.restore();
    }
  });
  return canvas;
}

/**
 * The solid with rounded edges: each face is pulled in, and the gaps are filled with strips whose
 * normals run from one face to the next, which catch the light like a worn edge.
 */
function buildGeometry(kind: DieKind): BufferGeometry {
  const die = dieOf(kind);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const push = (p: V3, n: V3, u: number, v: number) => {
    positions.push(...p);
    normals.push(...n);
    uvs.push(u, v);
  };
  // A spot of plain edge color: between the last cell's drawing and the sheet's corner
  const plain = (p: V3, n: V3) => push(p, n, 0.5 / SHEET, 0.5 / SHEET);
  const triangle = (points: [V3, V3][]) => {
    const [[a], [b], [c]] = points;
    const outward = dot(cross(sub(b, a), sub(c, a)), a) > 0;
    for (const [p, n] of outward ? points : [points[0], points[2], points[1]]) plain(p, n);
  };

  const inset = die.faces.map((face) => insetFace(die, face, BEVEL));
  die.faces.forEach((face, i) => {
    const { x, y } = cellCenter(i);
    const right = cross(face.top, face.normal);
    const k = HALF / reach(die, i);
    const corner = (p: V3) => {
      const arm = sub(p, face.center);
      push(
        p,
        face.normal,
        (x + dot(arm, right) * k) / SHEET,
        1 - (y - dot(arm, face.top) * k) / SHEET,
      );
    };
    const points = inset[i];
    for (let n = 1; n < points.length - 1; n += 1) {
      corner(points[0]);
      corner(points[n]);
      corner(points[n + 1]);
    }
  });

  const at = (face: number, corner: number): [V3, V3] => [
    inset[face][die.faces[face].corners.indexOf(corner)],
    die.faces[face].normal,
  ];
  die.corners.forEach((_, corner) => {
    const around = die.faces.flatMap((f, i) => (f.corners.includes(corner) ? [i] : []));
    // The faces around this corner, each next to the one before
    const order = [around[0]];
    while (order.length < around.length) {
      const last = die.faces[order.at(-1)!];
      order.push(
        around.find(
          (i) =>
            !order.includes(i) &&
            die.faces[i].corners.filter((n) => last.corners.includes(n)).length === 2,
        )!,
      );
    }
    for (let n = 1; n < order.length - 1; n += 1) {
      triangle([at(order[0], corner), at(order[n], corner), at(order[n + 1], corner)]);
    }
  });
  die.faces.forEach((face, i) => {
    for (let other = i + 1; other < die.faces.length; other += 1) {
      const shared = face.corners.filter((n) => die.faces[other].corners.includes(n));
      if (shared.length !== 2) continue;
      const [a, b] = shared;
      triangle([at(i, a), at(i, b), at(other, b)]);
      triangle([at(i, a), at(other, b), at(other, a)]);
    }
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  return geometry;
}

function texture(drawing: HTMLCanvasElement) {
  const map = new CanvasTexture(drawing);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Geometry and drawing of each kind, made on first use and freed together. */
export class DiceMeshes {
  private readonly made = new Map<
    DieKind,
    { geometry: BufferGeometry; map: CanvasTexture; material: MeshStandardMaterial }
  >();

  private readonly metals = new Map<Metal, MeshStandardMaterial>();

  constructor(private readonly theme: DiceTheme) {}

  /** The d20 in metal. A metal shows what is around it: without `around` it would be almost black. */
  metal(metal: Metal, around: Texture) {
    const known = this.metals.get(metal);
    if (known) return known;
    const made = new MeshStandardMaterial({
      map: texture(drawFaces('D20', { ...this.theme, ...METALS[metal] })),
      envMap: around,
      metalness: 0.9,
      roughness: 0.24,
      transparent: true,
    });
    this.metals.set(metal, made);
    return made;
  }

  of(kind: DieKind) {
    const known = this.made.get(kind);
    if (known) return known;
    const map = texture(drawFaces(kind, this.theme));
    const made = {
      geometry: buildGeometry(kind),
      map,
      // Transparent from the start: turned on later, without a new shader, it does nothing
      material: new MeshStandardMaterial({ map, roughness: 0.48, metalness: 0, transparent: true }),
    };
    this.made.set(kind, made);
    return made;
  }

  dispose() {
    for (const { geometry, map, material } of this.made.values()) {
      geometry.dispose();
      map.dispose();
      material.dispose();
    }
    for (const material of this.metals.values()) {
      material.map?.dispose();
      material.dispose();
    }
    this.made.clear();
    this.metals.clear();
  }
}
