import * as THREE from 'three';
import { formatTime } from './clock';
import { Geo } from './world/geo';

/**
 * The timer: an hourglass hung in gold rings, like the time-turners of storybooks. Its sand runs through once a minute, and on the minute
 * it turns itself over. The real reading floats above it.
 */
const GOLD = 0xc9851c;
const FLIP = 0.9;

export class Turner {
  readonly root = new THREE.Group();
  private outer = new THREE.Group();
  private inner = new THREE.Group();
  private glass = new THREE.Group();
  private above: THREE.Mesh;
  private below: THREE.Mesh;
  private stream: THREE.Mesh;
  private label: Digits;
  private spin = 0.8;
  private speed = 0;

  constructor(env: THREE.Texture) {
    const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.27, envMap: env, envMapIntensity: 0.85, vertexColors: true });
    const part = (g: Geo, to: THREE.Object3D) => {
      const m = new THREE.Mesh(g.build(), gold);
      m.castShadow = true;
      to.add(m);
    };
    const R1 = 0.205, R2 = 0.168;
    // A stand: a footed ring and two arms up to the outer ring's pivots, left and right.
    const stand = new Geo();
    stand.add(new THREE.CylinderGeometry(0.095, 0.115, 0.022, 28), 0xffffff, { at: [0, 0.011, 0] });
    stand.add(new THREE.CylinderGeometry(0.02, 0.045, 0.05, 16), 0xffffff, { at: [0, 0.045, 0] });
    const arc: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (i / 14) * Math.PI;
      arc.push(new THREE.Vector3(Math.cos(a) * (R1 + 0.026), 0.3 + Math.sin(a) * (R1 + 0.026), 0));
    }
    stand.tube(arc, 0.0075, 0xffffff, 8, 40);
    for (const s of [-1, 1]) stand.ball([s * (R1 + 0.026), 0.31, 0], 0.016, 0xffffff, 12);
    part(stand, this.root);

    const ring = (g: Geo, R: number, thick: number, wide: number, marks: number) => {
      // A flat band, engraved all round.
      g.add(new THREE.LatheGeometry([[R - thick, -wide], [R + thick, -wide], [R + thick * 1.25, 0], [R + thick, wide], [R - thick, wide], [R - thick, -wide]].map(([x, y]) => new THREE.Vector2(x, y)), 72), 0xffffff, { turn: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < marks; i++) {
        const a = (i / marks) * Math.PI * 2;
        g.add(new THREE.BoxGeometry(i % 3 ? 0.003 : 0.0075, i % 3 ? 0.006 : 0.0075, 0.002), 0x4a2c0c, { at: [Math.cos(a) * R, Math.sin(a) * R, wide + 0.0005], turn: [0, 0, a] });
        g.add(new THREE.BoxGeometry(i % 3 ? 0.003 : 0.0075, i % 3 ? 0.006 : 0.0075, 0.002), 0x4a2c0c, { at: [Math.cos(a) * R, Math.sin(a) * R, -wide - 0.0005], turn: [0, 0, a] });
      }
    };
    const o = new Geo();
    ring(o, R1, 0.009, 0.007, 60);
    for (const s of [-1, 1]) o.pole({ x: s * R1, y: 0, z: 0 }, { x: s * (R1 + 0.03), y: 0, z: 0 }, 0.006, 0.006, 0xffffff), o.pole({ x: 0, y: s * R2, z: 0 }, { x: 0, y: s * R1, z: 0 }, 0.005, 0.005, 0xffffff);
    part(o, this.outer);
    const n = new Geo();
    ring(n, R2, 0.0075, 0.006, 48);
    for (const s of [-1, 1]) n.pole({ x: s * 0.062, y: 0, z: 0 }, { x: s * R2, y: 0, z: 0 }, 0.004, 0.004, 0xffffff), n.ball([s * 0.11, 0, 0], 0.009, 0xffffff, 10);
    part(n, this.inner);

    // The hourglass: caps, three posts, two bulbs, and the sand.
    const h = 0.108, cage = new Geo();
    for (const s of [-1, 1]) {
      cage.add(new THREE.CylinderGeometry(0.058, 0.066, 0.012, 28), 0xffffff, { at: [0, s * h, 0], turn: [s > 0 ? 0 : Math.PI, 0, 0] });
      cage.add(new THREE.CylinderGeometry(0.03, 0.046, 0.01, 24), 0xffffff, { at: [0, s * (h + 0.011), 0], turn: [s > 0 ? 0 : Math.PI, 0, 0] });
      cage.ball([0, s * (h + 0.021), 0], 0.009, 0xffffff, 10);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4, x = Math.cos(a) * 0.054, z = Math.sin(a) * 0.054;
      cage.pole({ x, y: -h, z }, { x, y: h, z }, 0.0035, 0.0035, 0xffffff, 8);
      cage.ball([x, 0, z], 0.0068, 0xffffff, 8);
    }
    part(cage, this.glass);
    const curve: THREE.Vector2[] = [];
    for (let i = 0; i <= 28; i++) {
      const y = -1 + (2 * i) / 28, q = Math.abs(y);
      curve.push(new THREE.Vector2(0.004 + 0.041 * Math.pow(Math.sin((Math.PI / 2) * Math.min(1, q * 1.35)), 1.5) * (q > 0.9 ? 1 - (q - 0.9) * 2.5 : 1), y * (h - 0.006)));
    }
    const pane = new THREE.Mesh(new THREE.LatheGeometry(curve, 28), new THREE.MeshStandardMaterial({ color: 0xdff2f4, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.2, envMap: env, envMapIntensity: 1.6, depthWrite: false }));
    pane.renderOrder = 2;
    const sand = new THREE.MeshStandardMaterial({ color: 0xf0a83a, roughness: 0.9, emissive: 0x7a4408, emissiveIntensity: 0.55 });
    const cone = (up: number) => {
      const g = new THREE.ConeGeometry(0.036, 0.075, 20);
      g.translate(0, up * 0.0375, 0);
      if (up < 0) g.rotateX(Math.PI), g.translate(0, 0, 0);
      return g;
    };
    // The upper cone hangs point down at the neck; the lower one is a heap standing on the bottom cap.
    const down = new THREE.ConeGeometry(0.036, 0.075, 20).rotateX(Math.PI).translate(0, 0.0375, 0);
    this.above = new THREE.Mesh(down, sand);
    this.above.position.y = 0.004;
    this.below = new THREE.Mesh(cone(1), sand);
    this.below.position.y = -h + 0.008;
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, h - 0.01, 6), sand);
    this.stream.position.y = -h / 2;
    this.glass.add(this.above, this.below, this.stream, pane);
    this.inner.add(this.glass);
    this.outer.add(this.inner);
    this.outer.position.y = 0.3;
    this.root.add(this.outer);

    this.label = new Digits();
    this.label.mesh.position.y = 0.655;
    this.root.add(this.label.mesh);
    this.update(0, false, 0);
  }

  update(ms: number, running: boolean, dt: number) {
    this.label.set(formatTime(ms));
    this.speed += ((running ? 1 : 0.12) - this.speed) * (1 - Math.exp(-dt / 0.8));
    this.spin += dt * this.speed;
    this.outer.rotation.x = Math.sin(this.spin * 0.7) * 0.32;
    this.inner.rotation.y = this.spin * 0.85;
    const into = (ms / 1000) % 60;
    // On the minute all the sand is below; it turns over, and what was the full lower bulb is the full upper one.
    const flipping = ms >= 60000 && into < FLIP;
    const e = into / FLIP;
    this.glass.rotation.x = flipping ? Math.PI * e * e * (3 - 2 * e) : 0;
    const left = flipping ? 0 : 1 - (into - (ms >= 60000 ? FLIP : 0)) / (60 - (ms >= 60000 ? FLIP : 0));
    this.above.scale.setScalar(Math.max(0.001, Math.cbrt(left)));
    this.below.scale.setScalar(Math.max(0.001, Math.cbrt(1 - left)));
    this.stream.visible = running && !flipping;
  }
}

/** Numbers that change every frame, cheaply: one texture of figures, and a strip of squares that pick from it. */
class Digits {
  readonly mesh: THREE.Mesh;
  private shown = '';
  private uv: THREE.BufferAttribute;
  private pos: THREE.BufferAttribute;
  private static glyphs = '0123456789:.';
  private static max = 11;

  constructor() {
    const n = Digits.glyphs.length, cell = 128, c = document.createElement('canvas');
    c.width = cell * n;
    c.height = 176;
    const x = c.getContext('2d')!;
    x.font = '700 158px Palatino, "Palatino Linotype", "Noto Serif", serif';
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.lineJoin = 'round';
    [...Digits.glyphs].forEach((ch, i) => {
      const at = cell * (i + 0.5);
      x.strokeStyle = 'rgba(34, 18, 6, 0.95)';
      x.lineWidth = 22;
      x.strokeText(ch, at, 140, cell - 24);
      const g = x.createLinearGradient(0, 20, 0, 145);
      g.addColorStop(0, '#fff6d8');
      g.addColorStop(1, '#ffc95c');
      x.fillStyle = g;
      x.fillText(ch, at, 140, cell - 24);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(Digits.max * 12), 3);
    this.uv = new THREE.BufferAttribute(new Float32Array(Digits.max * 8), 2);
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', this.uv);
    g.setIndex(Array.from({ length: Digits.max }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => k + i * 4)).flat());
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  set(text: string) {
    if (text === this.shown) return;
    const relaid = text.length !== this.shown.length;
    this.shown = text;
    const n = Digits.glyphs.length, h = 0.118, w = h * (128 / 176);
    const wide = (ch: string) => (/\d/.test(ch) ? 0.82 : 0.42) * w;
    let x = -[...text].reduce((s, ch) => s + wide(ch), 0) / 2;
    for (let i = 0; i < Digits.max; i++) {
      const ch = text[i], k = ch ? Digits.glyphs.indexOf(ch) : 0;
      this.uv.setXY(i * 4, k / n, 0), this.uv.setXY(i * 4 + 1, (k + 1) / n, 0), this.uv.setXY(i * 4 + 2, (k + 1) / n, 1), this.uv.setXY(i * 4 + 3, k / n, 1);
      const mid = ch ? x + wide(ch) / 2 : 0, half = ch ? w / 2 : 0;
      this.pos.setXYZ(i * 4, mid - half, -h / 2, 0), this.pos.setXYZ(i * 4 + 1, mid + half, -h / 2, 0), this.pos.setXYZ(i * 4 + 2, mid + half, h / 2, 0), this.pos.setXYZ(i * 4 + 3, mid - half, h / 2, 0);
      if (ch) x += wide(ch);
    }
    this.uv.needsUpdate = true;
    if (relaid) this.pos.needsUpdate = true;
  }
}
