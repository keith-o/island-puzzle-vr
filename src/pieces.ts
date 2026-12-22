import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { drawArt } from './art';
import type { PieceCut } from './cut';
import type { Puzzle } from './puzzle';
import { BOARD, PUZZLE } from './tuning';
import type { Wood } from './wood';

/** How the pieces look: the picture on their faces, raw sawn wood everywhere else. All share one texture. */
const SIZE = 2048;
const ART = (SIZE * BOARD.h) / BOARD.w; // the picture's height in the texture; bare wood fills the rest below it

function pieceTexture(wood: Wood) {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const x = c.getContext('2d')!;
  x.fillStyle = '#d9b27c';
  x.fillRect(0, ART, SIZE, SIZE - ART);
  x.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 4; i++) x.drawImage(wood.canvas, i * 512, ART, 512, 512);
  x.globalCompositeOperation = 'source-over';
  drawArt(x, SIZE, ART, wood.canvas);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function pieceGeometry(cut: PieceCut) {
  const T = PUZZLE.thick, bevel = 0.0045, kerf = 0.0007;
  const shape = new THREE.Shape(cut.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(shape, { depth: T - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel - kerf, bevelSegments: 2 });
  g.translate(0, 0, -T / 2 + bevel);
  g = toCreasedNormals(g, 0.75);
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const shade = new Float32Array(pos.count * 3);
  const bare = (SIZE - ART) / SIZE; // the wood strip, as a share of the texture's height, at its foot
  for (let i = 0; i < pos.count; i += 3) {
    // Whole triangles go to the picture or to the wood, so nothing smears between them.
    const face = [0, 1, 2].every((k) => pos.getZ(i + k) > T / 2 - bevel * 1.01) && nor.getZ(i) > 0.35;
    const back = nor.getZ(i) < -0.6;
    for (let k = i; k < i + 3; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
      if (face) uv.setXY(k, (cut.center[0] + x) / BOARD.w, 1 - (1 - (cut.center[1] + y) / BOARD.h) * (ART / SIZE));
      else if (back) uv.setXY(k, 0.5 + (x + cut.col * 0.1) * 0.6, 0.02 + (y + 0.27) * (bare - 0.04) * 1.8);
      else uv.setXY(k, 0.5 + (x * 0.7 + y * 0.7) * 0.9 + cut.row * 0.07, 0.02 + (z / T + 0.5) * (bare - 0.04) * 0.5 + (cut.index % 4) * 0.02);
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
    this.material = new THREE.MeshStandardMaterial({ map: pieceTexture(wood), vertexColors: true, roughness: 0.78 });
    this.meshes = puzzle.pieces.map((p) => {
      const m = new THREE.Mesh(pieceGeometry(p.cut), this.material);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      return m;
    });
    this.update();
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
