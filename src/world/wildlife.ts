import * as THREE from 'three';
import { between, pick, rng } from '../rng';
import { LEVELS } from '../levels';
import { DECK } from '../tuning';
import { Geo } from './geo';
import { groundAt } from './land';

/**
 * The neighbors. All real Fijian animals:
 *   collared lory (kula)      red, green and purple parrots, in a small noisy band between the posts and the trees
 *   orange dove               a male, glowing on a rail
 *   Fiji crested iguana       basking on the railing, bobbing its head
 *   flying foxes (beka)       out over the forest by daylight, as they are in Fiji
 *   lesser frigatebirds       high up, hardly moving
 *   Fiji swallowtails         over the flowers
 *   land crabs (lairo)        sidling about the deck, and off when you come near
 */
const C = (h: number) => new THREE.Color(h);
const Y = new THREE.Vector3(0, 1, 0);
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

export interface Calls {
  /** Somewhere a lory squawks. */
  squawk(at: THREE.Vector3): void;
  flutter(at: THREE.Vector3): void;
}

interface Plumage {
  body(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): void;
  head(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): void;
  wing: number;
  wingTip: number;
  tail: number;
  /** The paler margin of each wing and tail feather. */
  edge: number;
  thigh: number;
  iris: number;
  ring: number;
  bill: number;
  hooked: boolean;
}

const LORY: Plumage = {
  // Scarlet below, green above, a purple belly, and a bright green shawl across the nape.
  body: (p, n, c) => c.set(n.y > 0.25 && p.z < 0.045 ? (p.z > 0.01 ? 0x8fd63a : 0x1f8a36) : p.z < -0.035 ? 0x3b1f6e : 0xd31a26),
  head: (p, n, c) => c.set(p.y > 0.008 && n.y > 0.1 ? 0x24123f : 0xd31a26),
  wing: 0x1f8f3a, wingTip: 0x0d4d2c, tail: 0x2c9a3c, edge: 0x63c24a, thigh: 0x3b1f6e, iris: 0xe8842a, ring: 0x3a1420, bill: 0xf08a1c, hooked: true,
};
const DOVE: Plumage = {
  body: (_p, _n, c) => c.set(0xff7a0a),
  head: (_p, _n, c) => c.set(0xb7a52a),
  wing: 0xff7a0a, wingTip: 0xe85f06, tail: 0xf06c08, edge: 0xffa63c, thigh: 0xff8a1c, iris: 0xfff6d8, ring: 0x2c5a3c, bill: 0x3f8a5c, hooked: false,
};

type V3 = [number, number, number];

/** One feather: a rounded blade from root to tip, paler round its margin. `at` places a point along it and across it. */
function feather(g: Geo, at: (along: number, across: number, lift: number) => V3, main: number, edge: number) {
  const shape = [[0, 0.45], [0.3, 0.85], [0.65, 1], [0.88, 0.72], [1, 0.12]];
  for (const [k, lift, tone] of [[1, 0, edge], [0.7, 0.0005, main]] as const) {
    const pts: number[] = [];
    for (let i = 0; i + 1 < shape.length; i++) {
      const [a, w] = shape[i], [b, v] = shape[i + 1], e = k < 1 ? 0.95 : 1;
      const q = [at(a * e, -w * k, lift), at(a * e, w * k, lift), at(b * e, v * k, lift), at(b * e, -v * k, lift)];
      pts.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    }
    g.tris(pts, tone);
  }
}

/** An eye that catches the light: skin round it, iris, pupil and a glint. */
function eye(g: Geo, s: number, [x, y, z]: V3, r: number, ring: number, iris: number) {
  g.ball([s * (x - r * 0.35), y, z], [r * 0.8, r * 1.22, r * 1.22], ring, 10);
  g.ball([s * x, y, z], [r * 0.75, r, r], iris, 10);
  g.ball([s * (x + r * 0.42), y, z + r * 0.1], [r * 0.45, r * 0.62, r * 0.62], 0x0d0806, 10);
  g.ball([s * (x + r * 0.8), y + r * 0.3, z + r * 0.32], r * 0.17, 0xffffff, 6);
}

/** A bird about 20 cm long, facing +Z, feet at the origin. Wings are drawn twice, folded and open, and one set is hidden. */
class Bird {
  readonly root = new THREE.Group();
  private pitch = new THREE.Group();
  private head = new THREE.Group();
  private folded: THREE.Mesh;
  private wings: THREE.Mesh[] = [];
  private flap = 0;
  private look = 0;
  private lookFor = 0;
  private r = rng((Math.random() * 1e9) | 0);

  constructor(f: Plumage, size = 1) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const mesh = (g: Geo, to: THREE.Object3D) => {
      const m = new THREE.Mesh(g.build(), mat);
      to.add(m);
      return m;
    };
    const body = new Geo();
    body.loft([[0, 0.035, -0.085, 0.004, 0.004], [0, 0.047, -0.06, 0.022, 0.02], [0, 0.056, -0.025, 0.036, 0.034], [0, 0.064, 0.012, 0.039, 0.038], [0, 0.074, 0.042, 0.032, 0.032], [0, 0.088, 0.064, 0.021, 0.021], [0, 0.096, 0.074, 0.004, 0.004]], f.body, 14);
    // Tail feathers in a shallow fan, the middle ones longest and on top.
    for (const k of [-2, 2, -1, 1, 0]) {
      const len = 0.102 - Math.abs(k) * 0.011, a = k * 0.13, top = 0.0012 * (2 - Math.abs(k));
      feather(body, (t, w, up) => [k * 0.004 + Math.sin(a) * len * t + w * 0.0095 * Math.cos(a), 0.047 - 0.034 * t + top + up, -0.058 - Math.cos(a) * len * t], k ? f.tail : f.wingTip, f.edge);
    }
    for (const s of [-1, 1]) {
      const x = s * 0.0155, grey = 0x5f5048;
      body.ball([s * 0.015, 0.036, 0.004], [0.0095, 0.014, 0.0115], f.thigh, 9);
      body.pole({ x: s * 0.015, y: 0.028, z: 0.004 }, { x, y: 0.005, z: 0.004 }, 0.0034, 0.0027, grey, 6);
      for (const [dx, dz] of [[-0.007, 0.017], [0, 0.021], [0.007, 0.017], [0, -0.013]]) {
        body.pole({ x, y: 0.005, z: 0.004 }, { x: x + dx, y: 0.0035, z: 0.004 + dz }, 0.0028, 0.0021, grey, 5);
        body.pole({ x: x + dx, y: 0.0035, z: 0.004 + dz }, { x: x + dx * 1.25, y: 0, z: 0.004 + dz * 1.28 }, 0.0017, 0.0004, 0x1d1613, 4);
      }
    }
    mesh(body, this.pitch);
    const head = new Geo();
    head.ball([0, 0.012, 0.01], [0.0235, 0.0235, 0.027], f.head, 12);
    if (f.hooked) {
      head.loft([[0, 0.016, 0.03, 0.0095, 0.0105], [0, 0.014, 0.04, 0.0082, 0.0095], [0, 0.007, 0.048, 0.0056, 0.0066], [0, -0.002, 0.0505, 0.003, 0.004], [0, -0.009, 0.0475, 0.0008, 0.0008]], (p, _n, c) => c.set(f.bill).lerp(C(0xffc45a), Math.max(0, p.y * 40)), 10);
      head.loft([[0, 0, 0.026, 0.007, 0.006], [0, -0.003, 0.036, 0.005, 0.0045], [0, -0.0035, 0.042, 0.0012, 0.001]], 0xc9680f, 8);
      for (const s of [-1, 1]) head.ball([s * 0.004, 0.0215, 0.0365], 0.0013, 0x4a1a08, 5);
    } else {
      head.loft([[0, 0.011, 0.03, 0.0062, 0.0062], [0, 0.01, 0.04, 0.0042, 0.0042], [0, 0.009, 0.049, 0.0038, 0.0038], [0, 0.006, 0.056, 0.0008, 0.0008]], f.bill, 8);
      head.ball([0, 0.014, 0.036], [0.0046, 0.003, 0.0055], 0x8fc79c, 7);
    }
    for (const s of [-1, 1]) eye(head, s, [0.0212, 0.0168, 0.0185], 0.0052, f.ring, f.iris);
    this.head.position.set(0, 0.09, 0.06);
    mesh(head, this.head);
    this.pitch.add(this.head);
    const fold = new Geo();
    for (const s of [-1, 1]) {
      const tone = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => c.set(f.wing).lerp(C(f.wingTip), Math.min(1, Math.max(0, -p.z * 9)));
      const rings = [[0.026, 0.078, 0.046, 0.002, 0.006], [0.037, 0.072, 0.02, 0.006, 0.021], [0.036, 0.061, -0.03, 0.006, 0.02], [0.022, 0.047, -0.08, 0.004, 0.012], [0.01, 0.04, -0.115, 0.001, 0.002]];
      fold.loft(rings.map(([x, y, z, w, h]) => [s * x, y, z, w, h]), tone, 10);
      /** On the outside of the folded wing: along it from shoulder to tip, and across it from its lower edge (-1) to the back (1). */
      const on = (u: number, v: number, out: number): V3 => {
        const k = Math.min(3, Math.max(0, Math.floor(u * 4))), t = u * 4 - k;
        const [x, y, z, w, h] = rings[k].map((a, i) => a + (rings[k + 1][i] - a) * t), q = Math.max(-1, Math.min(1, v));
        return [s * (x + Math.max(0.001, w) * Math.sqrt(1 - q * q * 0.8) + out), y + Math.max(0.002, h) * v, z];
      };
      // Long flight feathers underneath, then two rows of shorter ones overlapping down from the shoulder.
      for (let i = 0; i < 5; i++) feather(fold, (t, w, up) => on(0.46 + t * (0.5 - 0.035 * i), -0.62 + i * 0.32 + w * 0.24 - t * 0.12, 0.0008 + i * 0.0003 + up), f.wingTip, f.wing);
      for (let i = 0; i < 4; i++) feather(fold, (t, w, up) => on(0.3 + t * 0.32, -0.66 + i * 0.44 + w * 0.27, 0.0026 + up), f.wing, f.edge);
      for (let i = 0; i < 4; i++) feather(fold, (t, w, up) => on(0.13 + t * 0.27, -0.62 + i * 0.42 + w * 0.27, 0.0042 + up), f.wing, f.edge);
    }
    this.folded = mesh(fold, this.pitch);
    for (const s of [-1, 1]) {
      const w = new Geo();
      // Open: the arm, then flight feathers fanned from straight back at the body to nearly straight out at the tip.
      for (let i = 0; i < 10; i++) {
        const k = i / 9, x = 0.008 + 0.088 * k, a = 0.05 + 1.12 * k ** 1.7, len = 0.072 + 0.03 * k;
        const z = 0.02 + 0.016 * Math.sin(k * Math.PI);
        feather(w, (t, v, up) => [s * (x + Math.sin(a) * len * t + Math.cos(a) * v * 0.0098), 0.0012 * k + up + 0.008 * k * t, z - Math.cos(a) * len * t + Math.sin(a) * v * 0.0098], f.wingTip, f.wing);
      }
      for (let i = 0; i < 7; i++) {
        const k = i / 6, x = 0.004 + 0.09 * k, a = 0.05 + 0.75 * k;
        feather(w, (t, v, up) => [s * (x + Math.sin(a) * 0.045 * t + Math.cos(a) * v * 0.0105), 0.0032 + up, 0.032 + 0.014 * Math.sin(k * Math.PI) - Math.cos(a) * 0.045 * t + Math.sin(a) * v * 0.0105], f.wing, f.edge);
      }
      w.loft([[0, 0, 0.03, 0.004, 0.008], [s * 0.05, 0.001, 0.046, 0.0035, 0.007], [s * 0.098, 0.001, 0.032, 0.002, 0.003]], f.wing, 7);
      const m = mesh(w, this.pitch);
      m.position.set(s * 0.022, 0.082, 0.012);
      this.wings.push(m);
    }
    this.pitch.children[0].castShadow = true;
    this.root.add(this.pitch);
    this.root.scale.setScalar(size);
    this.pose(0, false);
  }

  pose(dt: number, flying: boolean, effort = 1) {
    this.folded.visible = !flying;
    for (const w of this.wings) w.visible = flying;
    if (flying) {
      this.flap += dt * 46 * (0.45 + 0.55 * effort);
      const a = Math.sin(this.flap) * 0.95 + 0.15;
      this.wings[0].rotation.z = -a;
      this.wings[1].rotation.z = a;
      this.pitch.rotation.x = 0.12;
      this.pitch.position.y = Math.sin(this.flap) * -0.006;
      this.head.rotation.set(-0.1, 0, 0);
      return;
    }
    // Perched: upright, glancing about in quick turns, as birds do.
    this.pitch.rotation.x = -0.5;
    this.pitch.position.y = 0.004;
    this.lookFor -= dt;
    if (this.lookFor < 0) this.look = between(this.r, -1.1, 1.1), (this.lookFor = between(this.r, 0.5, 2.6));
    const k = 1 - Math.exp(-dt * 16);
    this.head.rotation.y += (this.look - this.head.rotation.y) * k;
    this.head.rotation.x = 0.42;
    this.head.rotation.z = this.head.rotation.y * 0.35;
  }
}

/** A lory that sits, gets bored, flies a loop out over the meadow and comes back to some free perch. */
class Flier {
  private path: THREE.CatmullRomCurve3 | null = null;
  private t = 0;
  private length = 1;
  private wait: number;
  private to: number;

  constructor(readonly bird: Bird, private perches: THREE.Vector3[], private taken: Set<number>, private at: number, private r: () => number, private calls: Calls) {
    taken.add(at);
    this.to = at;
    this.wait = between(r, 6, 40);
    bird.root.position.copy(perches[at]);
    bird.root.rotation.y = this.facing(perches[at]);
  }
  /** Perched birds mostly watch the platform. */
  private facing(p: THREE.Vector3) {
    return Math.atan2(-p.x, -p.z) + between(this.r, -0.7, 0.7);
  }
  /** Its perch has been moved: go with it. */
  settle() {
    this.path = null;
    this.at = this.to;
    const o = this.bird.root;
    o.position.copy(this.perches[this.at]);
    o.rotation.set(0, this.facing(o.position), 0);
  }
  startle() {
    this.wait = Math.min(this.wait, between(this.r, 0, 0.7));
  }
  update(dt: number) {
    const o = this.bird.root;
    if (!this.path) {
      this.bird.pose(dt, false);
      if ((this.wait -= dt) > 0) return;
      const free = this.perches.map((_, i) => i).filter((i) => !this.taken.has(i));
      this.to = pick(this.r, free);
      this.taken.delete(this.at);
      this.taken.add(this.to);
      const a = this.perches[this.at], b = this.perches[this.to], out = Math.atan2(a.x, a.z), turn = this.r() < 0.5 ? 1 : -1;
      const pts = [a.clone()];
      for (let i = 1; i <= 4; i++) {
        const q = out + turn * i * between(this.r, 0.55, 0.9), d = between(this.r, 8, 15);
        pts.push(new THREE.Vector3(Math.sin(q) * d, between(this.r, 3.2, 6.5), Math.cos(q) * d));
      }
      pts.push(b.clone().add(new THREE.Vector3(b.x * 0.3, 0.45, b.z * 0.3)), b.clone());
      this.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      this.length = this.path.getLength();
      this.t = 0;
      this.calls.flutter(o.position);
      this.calls.squawk(o.position);
      return;
    }
    const left = (1 - this.t) * this.length;
    const speed = Math.min(8.5, 1.6 + this.t * this.length * 3, 1.1 + left * 2.4);
    this.t += (speed * dt) / this.length;
    if (this.t >= 1) {
      this.path = null;
      this.at = this.to;
      this.wait = between(this.r, 15, 70);
      o.position.copy(this.perches[this.at]);
      o.rotation.set(0, this.facing(o.position), 0);
      return;
    }
    this.path.getPointAt(this.t, v1);
    this.path.getPointAt(Math.min(1, this.t + 0.01), v2);
    o.position.copy(v1);
    v2.sub(v1);
    const yaw = Math.atan2(v2.x, v2.z);
    let d = yaw - o.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    o.rotation.order = 'YXZ';
    o.rotation.y += d * (1 - Math.exp(-dt * 7));
    o.rotation.z = Math.max(-0.8, Math.min(0.8, -d * 1.6));
    o.rotation.x = -Math.atan2(v2.y, Math.hypot(v2.x, v2.z)) * 0.7;
    this.bird.pose(dt, true, v2.y > -0.01 ? 1 : 0.5);
  }
}

/** A flapping crowd in three draws: bodies, left wings, right wings. */
class Flock {
  readonly group = new THREE.Group();
  private parts: THREE.InstancedMesh[];
  constructor(body: THREE.BufferGeometry, wing: (side: 1 | -1) => THREE.BufferGeometry, count: number, private hinge: number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.parts = [body, wing(-1), wing(1)].map((g) => {
      const m = new THREE.InstancedMesh(g, mat, count);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    });
  }
  tint(i: number, c: THREE.Color) {
    this.parts.forEach((p) => p.setColorAt(i, c));
  }
  set(i: number, at: THREE.Vector3, turn: THREE.Quaternion, size: number, lift: number) {
    m4.compose(at, turn, v2.setScalar(size));
    this.parts[0].setMatrixAt(i, m4);
    for (const s of [-1, 1] as const) {
      const w = new THREE.Matrix4().compose(v2.set(s * this.hinge, 0, 0), q2.setFromAxisAngle(new THREE.Vector3(0, 0, 1), s * lift), ONE);
      this.parts[s < 0 ? 1 : 2].setMatrixAt(i, w.premultiply(m4));
    }
  }
  done() {
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true;
  }
}

function flyingFoxes() {
  const g = new Geo();
  const fur = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => c.set(p.z > 0.02 && p.z < 0.1 ? 0xb98146 : 0x3a271c);
  g.loft([[0, 0, -0.13, 0.01, 0.01], [0, 0, -0.08, 0.04, 0.035], [0, 0, 0, 0.055, 0.05], [0, 0.005, 0.07, 0.05, 0.045], [0, 0.015, 0.11, 0.032, 0.032], [0, 0.015, 0.145, 0.022, 0.022], [0, 0.008, 0.18, 0.008, 0.008]], fur, 9);
  for (const s of [-1, 1]) g.add(new THREE.ConeGeometry(0.01, 0.035, 5), 0x2a1a12, { at: [s * 0.018, 0.05, 0.125] });
  // A membrane stretched on long fingers, scalloped behind.
  const wing = (s: 1 | -1) => {
    const root = [0, 0, 0.05], wrist = [0.24, 0.01, 0.13], tips = [[0.62, -0.02, 0.02], [0.44, -0.01, -0.13], [0.24, 0, -0.17], [0, 0, -0.1]], dips = [[0.5, 0, -0.03], [0.33, 0, -0.11], [0.12, 0, -0.1]];
    const pts: number[] = [], v = (q: number[]) => pts.push(s * q[0], q[1], q[2]);
    v(root), v(wrist), v(tips[3]);
    for (let i = 0; i < 3; i++) v(wrist), v(tips[i]), v(dips[i]), v(wrist), v(dips[i]), v(tips[i + 1]);
    return new Geo().tris(pts, (p, _n, c) => c.set(0x4a2f22).lerp(C(0x2b1a13), Math.min(1, Math.abs(p.x) * 1.5))).build();
  };
  return new Flock(g.build(), wing, 9, 0.04);
}

function frigates() {
  const g = new Geo();
  g.loft([[0, 0, -0.3, 0.01, 0.008], [0, 0, -0.1, 0.05, 0.045], [0, 0, 0.08, 0.055, 0.05], [0, 0.01, 0.2, 0.03, 0.03], [0, 0.01, 0.3, 0.012, 0.01], [0, -0.01, 0.38, 0.003, 0.003]], (_p, n, c) => c.set(n.y < -0.5 ? 0x5a5550 : 0x17161a), 8);
  for (const s of [-1, 1]) g.tris([s * 0.01, 0, -0.18, s * 0.035, 0, -0.18, s * 0.075, 0, -0.55], 0x17161a);
  const wing = (s: 1 | -1) => new Geo().tris([0, 0, 0.12, s * 0.42, 0.05, 0.2, 0, 0, -0.06, s * 0.42, 0.05, 0.2, s * 0.4, 0.04, 0.03, 0, 0, -0.06, s * 0.42, 0.05, 0.2, s * 1.05, -0.02, -0.12, s * 0.4, 0.04, 0.03], 0x1b1a1f).build();
  return new Flock(g.build(), wing, 3, 0.03);
}

function swallowtails() {
  const g = new Geo();
  g.loft([[0, 0, -0.022, 0.001, 0.001], [0, 0, -0.012, 0.0022, 0.0022], [0, 0, 0.004, 0.003, 0.003], [0, 0, 0.013, 0.0022, 0.0022], [0, 0, 0.018, 0.001, 0.001]], 0x1a1410, 6);
  const wing = (s: 1 | -1) => {
    // Black wings, a broad cream-yellow band, a little blue and a stub of tail behind.
    const w = new Geo(), up = 0.0005;
    /** A flat patch, fanned from its first point. */
    const patch = (q: [number, number][], y: number, c: number) => {
      for (let i = 1; i + 1 < q.length; i++) w.tris([q[0], q[i], q[i + 1]].flatMap(([x, z]) => [s * x, y, z]), c);
    };
    const row = (n: number, a: [number, number], b: [number, number], r0: number, r1: number, c: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1), x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k, q = r0 + (r1 - r0) * k;
        patch(Array.from({ length: 7 }, (_, j) => [x + Math.cos((j / 7) * 6.283) * q, z + Math.sin((j / 7) * 6.283) * q]), y, c);
      }
    };
    patch([[0, 0.004], [0, 0.011], [0.018, 0.027], [0.037, 0.037], [0.048, 0.037], [0.052, 0.031], [0.049, 0.021], [0.045, 0.01], [0.038, 0], [0.018, -0.003]], 0.0002, 0x17120f);
    patch([[0, 0.003], [0.02, 0.001], [0.034, -0.002], [0.039, -0.011], [0.037, -0.021], [0.031, -0.028], [0.0315, -0.038], [0.029, -0.046], [0.0255, -0.045], [0.025, -0.037], [0.0235, -0.031], [0.014, -0.029], [0.006, -0.021]], 0, 0x17120f);
    // Across the forewing a line of cream spots, running into one broad band behind; blue and red by the tail.
    row(5, [0.0425, 0.029], [0.027, 0.004], 0.0021, 0.0043, 0xf3e08a, 0.0002 + up);
    patch([[0.007, -0.003], [0.026, -0.003], [0.0285, -0.008], [0.024, -0.0135], [0.0085, -0.014]], up, 0xf3e08a);
    row(3, [0.031, -0.0165], [0.018, -0.0225], 0.0022, 0.0022, 0x3f8fd0, up);
    row(2, [0.0265, -0.0265], [0.033, -0.0225], 0.0014, 0.0014, 0xd9502a, up);
    return w.build();
  };
  return new Flock(g.build(), wing, 12, 0.001);
}

/** Fiji crested iguana: emerald, with narrow pale bands edged dark, a spiny crest, and a very long tail. */
class Iguana {
  readonly root = new THREE.Group();
  private head = new THREE.Group();
  private bob = 0;
  private rest = 3;
  private look = 0;

  constructor() {
    const G = C(0x3fae49), D = C(0x1e6e33), W = C(0xe9f3dc), B = C(0xa9d97c);
    const skin = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => {
      // Mottled like small scales, paler underneath; the bands bend back over its spine and fade out below.
      const scale = Math.sin(p.z * 420 + Math.sin(p.y * 260) * 1.4) * Math.sin(p.y * 330 + p.x * 210);
      c.copy(D).lerp(G, 0.55 + 0.42 * n.y + 0.13 * scale);
      if (n.y < -0.3) c.lerp(B, Math.min(1, (-0.3 - n.y) * 3));
      const k = ((p.z + 1 + 0.018 * Math.max(0, n.y)) * 11.5) % 1;
      if (p.z < 0.1 && n.y > -0.55) {
        if (k < 0.2) c.copy(W);
        else if (k < 0.29 || k > 0.92) c.set(0x15502a);
      }
    };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const g = new Geo();
    const rings: [number, number, number, number, number][] = [];
    // Tail tip to neck; the tail hangs over the post's side in a lazy curve.
    for (let i = 0; i <= 110; i++) {
      const z = -0.62 + (0.76 * i) / 110, t = Math.max(0, (-0.12 - z) / 0.5), w = z < -0.1 ? 0.024 * (1 - t) + 0.0025 : 0.024 + 0.016 * Math.sin(Math.min(1, (z + 0.1) / 0.22) * Math.PI);
      rings.push([0.13 * t * t * Math.sin(1 + t * 2.4), 0.042 - 0.03 * Math.min(1, t * 2) - 0.12 * t * t * t, z, w, w * 0.92]);
    }
    g.loft(rings, skin, 12);
    for (let i = 0; i < 30; i++) {
      const z = 0.135 - i * 0.0125, k = i / 29;
      g.add(new THREE.ConeGeometry(0.0028, 0.021 * (1 - 0.72 * k), 4), 0xd9ecba, { at: [0, 0.082 - Math.max(0, k - 0.3) * 0.026, z], turn: [-0.5, 0, 0] });
    }
    // Legs bent out from the body and back in, feet clasping the rail, long toes over its sides.
    const limb = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => c.copy(D).lerp(G, 0.5 + 0.45 * n.y + 0.12 * Math.sin(p.z * 500) * Math.sin(p.y * 420));
    for (const s of [-1, 1]) for (const [z, k] of [[0.088, 1], [-0.07, -1]]) {
      const thick = k > 0 ? 0.0125 : 0.016, knee: V3 = [s * 0.062, 0.043, z - 0.03 * k], foot: V3 = [s * 0.035, -0.005, z + 0.014];
      g.ball([s * 0.026, 0.045, z], [thick * 1.25, thick * 1.2, thick * 1.5], limb, 10);
      g.pole({ x: s * 0.028, y: 0.047, z }, { x: knee[0], y: knee[1], z: knee[2] }, thick, thick * 0.68, limb, 9);
      g.ball(knee, thick * 0.7, limb, 8);
      g.pole({ x: knee[0], y: knee[1], z: knee[2] }, { x: foot[0], y: foot[1], z: foot[2] }, thick * 0.68, 0.0056, limb, 8);
      g.ball(foot, [0.0075, 0.0055, 0.011], limb, 8);
      for (let t = 0; t < 5; t++) {
        const a = -0.5 + t * 0.42, len = [0.016, 0.024, 0.029, 0.025, 0.015][t];
        const mid: V3 = [foot[0] + s * Math.sin(a) * len * 0.55, foot[1] - 0.002 - 0.006 * Math.max(0, Math.sin(a)), foot[2] + Math.cos(a) * len * 0.6];
        const end: V3 = [mid[0] + s * Math.sin(a) * len * 0.3, mid[1] - 0.003 - 0.013 * Math.max(0, Math.sin(a)), mid[2] + Math.cos(a) * len * 0.5];
        g.pole({ x: foot[0], y: foot[1], z: foot[2] }, { x: mid[0], y: mid[1], z: mid[2] }, 0.0034, 0.0027, 0x2f8a40, 5);
        g.pole({ x: mid[0], y: mid[1], z: mid[2] }, { x: end[0], y: end[1], z: end[2] }, 0.0026, 0.0006, 0x20331f, 5);
      }
    }
    const body = new THREE.Mesh(g.build(), mat);
    const h = new Geo();
    h.loft([[0, -0.002, -0.032, 0.021, 0.024], [0, 0.001, -0.014, 0.0245, 0.0265], [0, 0.005, 0.006, 0.0265, 0.027], [0, 0.007, 0.026, 0.0235, 0.0235], [0, 0.004, 0.044, 0.0185, 0.0175], [0, 0.001, 0.06, 0.0145, 0.0125], [0, -0.002, 0.071, 0.0095, 0.0085], [0, -0.003, 0.077, 0.001, 0.001]],
      (p, n, c) => {
        c.copy(D).lerp(G, 0.62 + 0.36 * n.y + 0.12 * Math.sin(p.z * 520) * Math.sin(p.y * 460 + p.x * 300));
        if (n.y < -0.25) c.lerp(B, Math.min(1, (-0.25 - n.y) * 3));
      }, 18);
    // Mouth, ear, nostrils with their yellow rims, heavy brows, and the row of big scales along the jaw.
    for (const s of [-1, 1]) {
      h.tube([new THREE.Vector3(0, -0.0045, 0.0772), new THREE.Vector3(s * 0.0098, -0.0045, 0.0705), new THREE.Vector3(s * 0.0149, -0.0035, 0.06), new THREE.Vector3(s * 0.0187, -0.0035, 0.044), new THREE.Vector3(s * 0.0232, -0.0045, 0.026)], 0.0009, 0x123d20, 5, 20);
      h.ball([s * 0.0248, 0.001, -0.004], [0.0022, 0.0068, 0.0055], 0x2a7a3b, 9);
      h.ball([s * 0.0072, 0.004, 0.0705], 0.003, 0xf0c84a, 8);
      h.ball([s * 0.0085, 0.0045, 0.0728], 0.0013, 0x1a120a, 5);
      h.ball([s * 0.0185, 0.0235, 0.026], [0.0056, 0.0026, 0.0125], limb, 9, [-0.1, 0, 0]);
      eye(h, s, [0.0222, 0.0145, 0.027], 0.0068, 0x1f6a34, 0xe0702c);
      for (let i = 0; i < 4; i++) h.ball([s * (0.0238 - i * 0.0012), -0.0115, 0.006 + i * 0.0095], [0.0012, 0.0028 - i * 0.0003, 0.0038], 0x7cc765, 6);
    }
    // The dewlap, a soft fold rather than a flap.
    h.loft([[0, -0.021, -0.024, 0.003, 0.004], [0, -0.031, -0.008, 0.0045, 0.0135], [0, -0.029, 0.01, 0.0042, 0.0115], [0, -0.019, 0.032, 0.002, 0.003]], 0x9ad06a, 10);
    for (let i = 0; i < 5; i++) h.add(new THREE.ConeGeometry(0.003, 0.024 - Math.abs(i - 2) * 0.002, 4), 0xd9ecba, { at: [0, 0.0375 - Math.max(0, i - 2) * 0.003, 0.01 - i * 0.0115], turn: [-0.45, 0, 0] });
    this.head.add(new THREE.Mesh(h.build(), mat));
    this.head.position.set(0, 0.052, 0.15);
    this.root.add(body, this.head);
    this.root.traverse((o) => (o.castShadow = true));
  }

  update(dt: number, watch: THREE.Vector3) {
    this.rest -= dt;
    if (this.rest < 0) this.bob = 2.2, (this.rest = 7 + Math.random() * 12);
    this.bob = Math.max(0, this.bob - dt);
    const nod = this.bob > 0 ? Math.sin(this.bob * 11) * 0.3 * Math.min(1, this.bob) : 0;
    // It keeps an eye on you, slowly.
    v1.copy(watch);
    this.root.worldToLocal(v1);
    const want = Math.max(-0.9, Math.min(0.9, Math.atan2(v1.x, v1.z)));
    this.look += (want - this.look) * (1 - Math.exp(-dt * 0.8));
    this.head.rotation.set(-0.22 - nod, this.look, 0, 'YXZ');
  }
}

class Crab {
  readonly root = new THREE.Group();
  private legs: THREE.Mesh[] = [];
  private claws = new THREE.Group();
  private t = Math.random() * 9;
  private goal = new THREE.Vector3();
  private idle = 1;

  constructor(private spot: () => THREE.Vector3, size: number, shell: number) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const g = new Geo(), pale = C(0xe9c9a4), dark = C(shell).multiplyScalar(0.55);
    // A broad shell, widest toward the front and grooved down the back, over a pale underside.
    g.loft([[0, 0.034, -0.04, 0.012, 0.006], [0, 0.041, -0.033, 0.029, 0.017], [0, 0.046, -0.014, 0.045, 0.0245], [0, 0.048, 0.008, 0.054, 0.0265], [0, 0.047, 0.024, 0.05, 0.022], [0, 0.043, 0.036, 0.036, 0.0135], [0, 0.04, 0.041, 0.02, 0.006]], (p, n, c) => {
      c.set(shell);
      if (n.y < -0.05) return void c.lerp(pale, 0.8);
      const groove = Math.abs(Math.abs(p.x) - 0.017 - 0.25 * Math.abs(p.z)) < 0.004 && p.z < 0.02;
      c.lerp(groove ? dark : C(0xffc08a), groove ? 0.6 : 0.16 * Math.max(0, n.y) + 0.08 * Math.sin(p.x * 210) * Math.sin(p.z * 260));
    }, 20);
    for (const s of [-1, 1]) {
      g.ball([s * 0.017, 0.053, 0.036], [0.0075, 0.005, 0.005], dark.getHex(), 8);
      g.pole({ x: s * 0.017, y: 0.052, z: 0.037 }, { x: s * 0.0195, y: 0.069, z: 0.044 }, 0.0032, 0.0027, shell, 7);
      g.ball([s * 0.0198, 0.073, 0.0452], [0.0054, 0.0066, 0.0054], 0x120c0a, 10);
      g.ball([s * 0.0218, 0.0762, 0.0492], 0.0012, 0xffffff, 5);
      g.pole({ x: s * 0.007, y: 0.046, z: 0.041 }, { x: s * 0.012, y: 0.053, z: 0.06 }, 0.0011, 0.0004, dark.getHex(), 4);
      g.ball([s * 0.005, 0.036, 0.04], [0.006, 0.008, 0.0035], C(shell).multiplyScalar(0.75).getHex(), 8);
    }
    const body = new THREE.Mesh(g.build(), mat);
    this.root.add(body);
    for (const set of [0, 1]) {
      const l = new Geo();
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        if ((i + (s > 0 ? 1 : 0)) % 2 !== set) continue;
        const z = 0.022 - i * 0.018, f = (1.5 - i) * 0.012;
        const hip = { x: s * 0.044, y: 0.04, z }, knee = { x: s * 0.086, y: 0.066, z: z + f }, shin = { x: s * 0.108, y: 0.036, z: z + f * 1.5 }, toe = { x: s * 0.12, y: 0.001, z: z + f * 1.9 };
        l.pole(hip, knee, 0.0074, 0.0062, shell, 8);
        l.ball([knee.x, knee.y, knee.z], 0.0064, shell, 7);
        l.pole(knee, shin, 0.0058, 0.0046, shell, 7);
        l.pole(shin, toe, 0.0045, 0.0009, (p, _n, c) => c.set(shell).lerp(pale, Math.max(0, Math.min(1, 1.15 - p.y * 40))), 7);
      }
      const m = new THREE.Mesh(l.build(), mat);
      this.legs.push(m);
      this.root.add(m);
    }
    const c = new Geo();
    for (const [s, k] of [[-1, 1.25], [1, 0.85]] as const) {
      const wrist: V3 = [s * 0.079, 0.045, 0.047], palm: V3 = [s * 0.064, 0.044, 0.07];
      c.pole({ x: s * 0.044, y: 0.042, z: 0.026 }, { x: wrist[0], y: wrist[1], z: wrist[2] }, 0.0085, 0.009, shell, 9);
      c.ball(wrist, 0.0095, shell, 9);
      // A swollen palm and two curved fingers that meet at the tips, pale and toothed inside.
      c.ball(palm, [0.0125 * k, 0.0155 * k, 0.0195 * k], (p, n, q) => q.set(shell).lerp(pale, n.y < 0 ? 0.55 : 0.12), 12, [0, -s * 0.45, 0]);
      const tip = (y: number, z: number, x = 0): V3 => [palm[0] - s * (x + z * 0.45) * k, palm[1] + y * k, palm[2] + z * k];
      const finger = (q: V3[], w: number) => c.loft(q.map((a, i): [number, number, number, number, number] => [...a, [w, w * 0.85, w * 0.55, 0.0006][i] * k, [w, w * 0.9, w * 0.6, 0.0006][i] * k]), (p, _n, o) => o.set(shell).lerp(pale, Math.max(0, Math.min(1, (p.z - palm[2] - 0.016 * k) / (0.02 * k)))), 8);
      finger([tip(-0.005, 0.01), tip(-0.0085, 0.024), tip(-0.007, 0.037), tip(-0.0005, 0.046)], 0.0068);
      finger([tip(0.0085, 0.01), tip(0.0145, 0.023), tip(0.0125, 0.036), tip(0.0025, 0.0455)], 0.006);
      for (const z of [0.024, 0.031]) c.ball(tip(-0.0025, z), 0.0016 * k, pale.getHex(), 5);
    }
    this.claws.add(new THREE.Mesh(c.build(), mat));
    this.root.add(this.claws);
    body.castShadow = true; // The legs' shadows wouldn't be missed, and each would be another draw.
    this.root.scale.setScalar(size);
    this.root.position.copy(spot());
    this.goal.copy(this.root.position);
  }

  update(dt: number, feet: THREE.Vector3) {
    const p = this.root.position;
    const scared = Math.hypot(p.x - feet.x, p.z - feet.z) < 0.8;
    const dx = this.goal.x - p.x, dz = this.goal.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.03) {
      this.idle -= dt * (scared ? 8 : 1);
      // Standing about: a claw lifts now and then.
      this.claws.rotation.x = -0.12 * Math.max(0, Math.sin(this.t * 1.7));
      this.t += dt;
      if (this.idle < 0) this.goal.copy(this.spot()), (this.idle = 2 + Math.random() * 8);
      return;
    }
    const v = (scared ? 0.75 : 0.22) * dt;
    p.x += (dx / d) * Math.min(v, d);
    p.z += (dz / d) * Math.min(v, d);
    p.y += (this.goal.y - p.y) * Math.min(1, v / d);
    // Crabs go sideways.
    let turn = Math.atan2(dx, dz) + Math.PI / 2 - this.root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.root.rotation.y += turn * (1 - Math.exp(-dt * 6));
    this.t += v * 60;
    this.legs.forEach((l, i) => {
      const s = Math.sin(this.t + i * Math.PI);
      l.position.set(s * 0.008, Math.max(0, s) * 0.006, 0);
    });
  }
}

/** Half the first platform's width, which everything here was placed for. */
const FIRST = LEVELS[0].deck;

export class Wildlife {
  readonly group = new THREE.Group();
  private fliers: Flier[] = [];
  private dove = new Bird(DOVE, 1.15);
  private iguana = new Iguana();
  private crabs: Crab[] = [];
  private foxes = flyingFoxes();
  private frigate = frigates();
  private butterflies = swallowtails();
  private t = 40;
  private perches: THREE.Vector3[];
  /** How much wider than the first platform this one is. */
  private wider = 0;
  private flutter: { home: THREE.Vector3; phase: number; size: number }[] = [];

  constructor(calls: Calls) {
    const r = rng(5), X = FIRST - 0.08;
    // Post tops, the crossbeam, and a few boughs at the meadow's edge.
    const perches = (this.perches = [
      [-X, 1.02, DECK.back + 0.08], [X, 1.02, DECK.back + 0.08], [X, 1.02, 0.75], [-X, 1.02, 0.75], [0.85, 1.02, DECK.front - 0.08],
      [-0.55, 2.48, -1.11], [0.35, 2.48, -1.11], [0.72, 2.48, -1.11],
    ].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
    const taken = new Set<number>();
    for (const at of [1, 5, 6, 3]) {
      const b = new Bird(LORY, 1.25);
      this.group.add(b.root);
      this.fliers.push(new Flier(b, perches, taken, at, r, calls));
    }
    this.dove.root.position.set(-0.85, 1.02, DECK.front - 0.08);
    this.dove.root.rotation.y = Math.PI * 0.95;
    this.iguana.root.position.set(X + 0.0, 0.0, -0.1);
    this.group.add(this.dove.root, this.iguana.root, this.foxes.group, this.frigate.group, this.butterflies.group);
    // Along the top of a timber laid on the right-hand posts for it (see main's rail).
    this.iguana.root.position.set(X, 1.075, 0.02);
    this.iguana.root.rotation.y = -0.04; // Along the rail, so its feet are on it.
    this.iguana.root.scale.setScalar(1.35);
    // Two crabs on the deck, keeping to its edges and under things; three in the grass.
    const deck = () => pick(r, [[-0.4, -1.75], [0.7, -1.8], [-1.9, -0.9], [1.95, -0.85], [1.25, 0.2], [-1.25, 0.1], [-1.95, 1.4], [1.9, 1.5], [0.2, 1.65]]);
    for (let i = 0; i < 2; i++) this.crabs.push(new Crab(() => { const [x, z] = deck(); return new THREE.Vector3(x + (Math.abs(x) > 1 ? Math.sign(x) * this.wider : 0) + between(r, -0.12, 0.12), 0, z + between(r, -0.1, 0.1)); }, 1.25, i ? 0x8a3f5c : 0xb85a32));
    for (let i = 0; i < 3; i++) {
      const a0 = [2.4, -2.2, 1.4][i];
      this.crabs.push(new Crab(() => { const a = a0 + between(r, -0.4, 0.4), d = between(r, 3.6, 5.2), x = Math.sin(a) * d, z = Math.cos(a) * d; return new THREE.Vector3(x, groundAt(x, z) + 0.02, z); }, 1.5, 0x7a4668));
    }
    this.crabs.forEach((c) => this.group.add(c.root));
    for (let i = 0; i < 12; i++) {
      const a = [0.9, -0.7, 2.2, -2.3, 1.6, -1.6][i % 6] + between(r, -0.3, 0.3), d = between(r, 2.7, 5);
      this.flutter.push({ home: new THREE.Vector3(Math.sin(a) * d, between(r, 0.5, 1.7), -Math.cos(a) * d), phase: r() * 50, size: between(r, 1.1, 1.5) });
    }
    this.update(0, new THREE.Vector3(), new THREE.Vector3(0, 1.6, 0));
  }

  /** Move everyone who lives on the platform to suit how wide it is now (half its width), and where its crossbeam is. */
  arrange(half: number, beam: number) {
    const by = half - FIRST - this.wider;
    this.wider += by;
    for (const p of this.perches) if (Math.abs(p.x) > 1) p.x += Math.sign(p.x) * by;
    for (const p of this.perches) if (p.y > 2) p.z = beam;
    this.fliers.forEach((f) => f.settle());
    this.iguana.root.position.x += by;
  }

  /** Everything that can fly, does. */
  startle() {
    this.fliers.forEach((f) => f.startle());
  }

  update(dt: number, feet: THREE.Vector3, eye: THREE.Vector3) {
    this.t += dt;
    const t = this.t;
    this.fliers.forEach((f) => f.update(dt));
    this.dove.pose(dt, false);
    this.iguana.update(dt, eye);
    this.crabs.forEach((c) => c.update(dt, feet));
    for (let i = 0; i < 9; i++) {
      const a = t * 0.075 + i * 0.37 + Math.sin(i * 7) * 0.4, R = 44 + 11 * Math.sin(i * 2.7 + t * 0.05), h = 17 + 3.5 * Math.sin(i * 3.1 + t * 0.13);
      v1.set(Math.sin(a) * R, h, Math.cos(a) * R);
      q1.setFromAxisAngle(Y, a + Math.PI / 2).multiply(q2.setFromAxisAngle(v2.set(0, 0, 1), -0.16));
      const glide = Math.max(0, Math.sin(t * 0.4 + i * 2)) > 0.8 ? 0.15 : 1;
      this.foxes.set(i, v1, q1, 1.7, 0.12 + 0.62 * glide * Math.sin(t * 6.2 + i * 1.9));
    }
    this.foxes.done();
    for (let i = 0; i < 3; i++) {
      const a = -t * 0.055 + i * 1.9, R = 60 + i * 16;
      v1.set(Math.sin(a) * R - 45, 52 + i * 8, Math.cos(a) * R - 45);
      q1.setFromAxisAngle(Y, a - Math.PI / 2).multiply(q2.setFromAxisAngle(v2.set(0, 0, 1), 0.28));
      this.frigate.set(i, v1, q1, 2.4, 0.06 + 0.03 * Math.sin(t * 0.9 + i));
    }
    this.frigate.done();
    this.flutter.forEach((b, i) => {
      const s = t * 0.55 + b.phase;
      const at = (q: number, o: THREE.Vector3) => o.set(b.home.x + 1.0 * Math.sin(q) + 0.4 * Math.sin(q * 2.3), b.home.y + 0.32 * Math.sin(q * 1.7) + 0.05 * Math.sin(q * 13), b.home.z + 1.0 * Math.cos(q * 0.8) + 0.35 * Math.sin(q * 3.1));
      at(s, v1);
      const x = v1.x, z = v1.z;
      at(s + 0.03, v2);
      q1.setFromAxisAngle(Y, Math.atan2(v2.x - x, v2.z - z)).multiply(q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.3));
      this.butterflies.set(i, v1, q1, b.size, 0.35 + 0.85 * Math.sin(t * 21 + i * 4) * (Math.sin(t * 0.9 + i) > 0.7 ? 0.25 : 1));
    });
    this.butterflies.done();
  }
}
