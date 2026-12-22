import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drawArt } from './art/index';
import type { PieceCut } from './cut';
import type { Puzzle } from './puzzle';
import type { Level } from './levels';
import { THICK } from './tuning';
import type { Wood } from './wood';

/** How the pieces look: the picture on their faces, raw sawn wood everywhere else. All share one texture. */
const TALL = 2048;
/** The picture fills the texture's width; bare wood fills the rest below it. */
const layout = ({ size }: Level) => {
  const wide = size.w > 2 ? 3072 : 2048;
  return { wide, art: (wide * size.h) / size.w };
};

function pieceTexture(level: Level, wood: Wood) {
  const { wide, art } = layout(level);
  const c = document.createElement('canvas');
  c.width = wide;
  c.height = TALL;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d9b27c';
  x.fillRect(0, art, wide, TALL - art);
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < wide; i += 512) x.drawImage(wood.canvas, i, art, 512, 512);
  x.globalCompositeOperation = 'source-over';
  drawArt(x, level.id, level.size, wide, art, wood.canvas);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function pieceGeometry(level: Level, cut: PieceCut) {
  const { art } = layout(level), { w, h } = level.size;
  const T = THICK, bevel = 0.0045, kerf = 0.0007;
  const shape = new THREE.Shape(cut.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: T - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel - kerf, bevelSegments: 2 });
  g.translate(0, 0, -T / 2 + bevel);
  g = toCreasedNormals(g, 0.75);
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const shade = new Float32Array(pos.count * 3);
  const bare = (TALL - art) / TALL; // the wood strip, as a share of the texture's height, at its foot
  for (let i = 0; i < pos.count; i += 3) {
    // Whole triangles go to the picture or to the wood, so nothing smears between them.
    const face = [0, 1, 2].every((k) => pos.getZ(i + k) > T / 2 - bevel * 1.01) && nor.getZ(i) > 0.35;
    const back = nor.getZ(i) < -0.6;
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      if (face) uv.setXY(k, (cut.center[0] + x) / w, 1 - (1 - (cut.center[1] + y) / h) * (art / TALL));
      else if (back) uv.setXY(k, 0.5 + (x + (cut.index % 5) * 0.1) * 0.6, 0.02 + (y + 0.27) * (bare - 0.04) * 1.8);
      else uv.setXY(k, 0.5 + (x * 0.7 + y * 0.7) * 0.9 + (cut.index % 7) * 0.05, 0.02 + (z / T + 0.5) * (bare - 0.04) * 0.5 + (cut.index % 4) * 0.02);
      // Sawn edges are darker than the face, and a rounded lip catches the light.
      const s = face ? 1 : back ? 0.92 : 0.8;
      shade.set([s, s, s], k * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return g;
}

export class PieceView {
  readonly group = new THREE.Group();
  private meshes: THREE.Mesh[];
  readonly material: THREE.MeshStandardMaterial;

  constructor(private puzzle: Puzzle, wood: Wood) {
    this.material = new THREE.MeshStandardMaterial({ map: pieceTexture(puzzle.level, wood), vertexColors: true, roughness: 0.78 });
    this.meshes = puzzle.pieces.map((p) => {
      const m = new THREE.Mesh(pieceGeometry(puzzle.level, p.cut), this.material);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      return m;
    });
    this.update();
  }

  dispose() {
    this.meshes.forEach((m) => m.geometry.dispose());
    this.material.map!.dispose();
    this.material.dispose();
  }

  /** Follow the pieces. True if anything moved (so the shadows need redrawing). */
  update() {
    let moved = false;
    this.puzzle.pieces.forEach((p, i) => {
      const m = this.meshes[i];
      if (m.position.distanceToSquared(p.pos) < 1e-9 && m.quaternion.angleTo(p.quat) < 1e-4) return;
      m.position.copy(p.pos);
      m.quaternion.copy(p.quat);
      moved = true;
    });
    return moved;
  }
}
