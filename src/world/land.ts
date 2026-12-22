import * as THREE from 'three';
import { between, pick, rng, type Rng } from '../rng';
import { LEVELS } from '../levels';
import { DECK } from '../tuning';
import { tileNoise } from '../wood';
import { Geo, leafy, wind } from './geo';
import { HAZE } from './sky';

/**
 * The meadow round the platform, jungle at its edge, ridges behind it, and a gap in the trees to the front left where
 * the reef and the sea show. Everything that repeats is instanced, so the whole view is about twenty draws.
 */
const n1 = tileNoise(11, 16, 16), n2 = tileNoise(12, 48, 48), n3 = tileNoise(13, 24, 24);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const SEA_AT = -1.0; // radians left of straight ahead
const SEA = -3.4;

/** How open to the sea it is in this direction, 0..1. */
const opening = (x: number, z: number) => {
  let d = Math.atan2(x, -z) - SEA_AT;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return 1 - smooth(0.32, 0.62, Math.abs(d));
};

export function groundAt(x: number, z: number) {
  const r = Math.hypot(x, z), sea = opening(x, z);
  const bumps = (n1(x / 60 + 0.5, z / 60 + 0.5) - 0.5) * 0.7 * smooth(5, 16, r);
  const rise = smooth(16, 110, r) * (10 + 16 * n1(x / 260, z / 260)) * (1 - sea);
  const ridge = 1 - Math.abs(2 * n3(x / 420 + 0.13, z / 420 + 0.4) - 1), crag = 1 - Math.abs(2 * n2(x / 420, z / 420) - 1);
  const peaks = smooth(110, 260, r) * (1 - smooth(300, 420, r)) * (28 + 88 * ridge * ridge + 26 * crag * ridge) * (1 - sea);
  const beach = smooth(20, 70, r) * -5 * sea;
  return DECK.ground + bumps + rise + peaks + beach;
}

/** Low growth, seen from above: overlapping light and dark blades, so the ground isn't a flat color. */
function thatch() {
  const n = 512, k = document.createElement('canvas'), r = rng(31);
  k.width = k.height = n;
  const x = k.getContext('2d')!;
  x.fillStyle = '#c4c4bc';
  x.fillRect(0, 0, n, n);
  for (let i = 0; i < 3800; i++) {
    const px = r() * n, py = r() * n, a = r() * 7, l = between(r, 8, 26), w = between(r, 1.5, 5), v = Math.floor(between(r, 120, 255));
    x.fillStyle = `rgba(${v}, ${v}, ${v - 12}, 0.6)`;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) {
      if (Math.abs(px + ox - n / 2) > n / 2 + 30 || Math.abs(py + oy - n / 2) > n / 2 + 30) continue;
      x.beginPath();
      x.ellipse(px + ox, py + oy, l, w, a, 0, 7);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(k);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function terrain() {
  const around = 144, rings = 56;
  const pos: number[] = [], col: number[] = [], idx: number[] = [], uv: number[] = [];
  const c = new THREE.Color(), grass = new THREE.Color(0x7d9a3c), dry = new THREE.Color(0xa9a552), jungle = new THREE.Color(0x3a6a30), high = new THREE.Color(0x4c7d3a), sand = new THREE.Color(0xe6d2a0), rock = new THREE.Color(0x6a6a4c);
  for (let i = 0; i <= rings; i++) {
    const r = i === 0 ? 0 : 1.2 * Math.pow(420 / 1.2, (i - 1) / (rings - 1));
    for (let k = 0; k <= around; k++) {
      const a = (k / around) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
      pos.push(x, groundAt(x, z), z);
      uv.push(x / 7, z / 7);
      const patch = n2(x / 40, z / 40);
      c.copy(grass).lerp(dry, 0.55 * patch);
      // The ground darkens under the trees, and in the platform's shade.
      c.lerp(jungle, smooth(12, 22, r) * (1 - 0.8 * opening(x, z)) * (0.72 + 0.28 * n3(x / 50, z / 50)));
      c.lerp(high, smooth(120, 240, r) * n2(x / 130, z / 130));
      // Sand only down by the water; steep ground shows its rock.
      const y = groundAt(x, z), steep = Math.hypot(groundAt(x + 2, z) - y, groundAt(x, z + 2) - y) / 2;
      c.lerp(rock, smooth(1.1, 2.8, steep) * 0.38);
      c.lerp(sand, smooth(30, 40, r) * (1 - smooth(SEA + 1.4, SEA + 2.6, y)));
      if (r < 3.4) c.multiplyScalar(0.55);
      col.push(c.r, c.g, c.b);
      if (i && k) {
        const a1 = i * (around + 1) + k, a0 = a1 - 1, b1 = a1 - around - 1, b0 = b1 - 1;
        idx.push(b0, a0, a1, b0, a1, b1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: thatch() }));
  m.receiveShadow = true;
  return m;
}

function sea() {
  // Lagoon green near the beach, deep blue past the reef, and a slow glitter.
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: wind, haze: { value: HAZE.clone().convertLinearToSRGB() } },
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform float uTime; uniform vec3 haze;
      void main() {
        float r = length(vW.xz);
        vec3 c = mix(vec3(0.36, 0.78, 0.74), vec3(0.10, 0.52, 0.62), smoothstep(48.0, 130.0, r));
        c = mix(c, vec3(0.08, 0.34, 0.55), smoothstep(150.0, 210.0, r));
        float reef = smoothstep(150.0, 158.0, r + 6.0 * sin(vW.x * 0.07) + 4.0 * sin(vW.z * 0.11)) * (1.0 - smoothstep(160.0, 172.0, r + 6.0 * sin(vW.x * 0.07)));
        float foam = reef * (0.6 + 0.4 * sin(uTime * 0.7 + vW.x * 0.25 + vW.z * 0.1));
        float g = sin(vW.x * 0.9 + uTime * 1.1) * sin(vW.z * 1.1 - uTime * 0.8) * sin((vW.x + vW.z) * 0.37 + uTime * 0.5);
        c += 0.09 * smoothstep(0.35, 0.9, g) * (1.0 - smoothstep(120.0, 400.0, r));
        c = mix(c, vec3(0.97), foam * 0.85);
        c = mix(c, haze, smoothstep(180.0, 780.0, r) * 0.9);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const s = new THREE.Mesh(new THREE.CircleGeometry(880, 64), m);
  s.rotation.x = -Math.PI / 2;
  s.position.y = SEA;
  return s;
}

/** Far islands on the horizon, already the color of distance. */
function islets() {
  const g = new Geo();
  for (const [a, d, w, h] of [[-0.78, 620, 60, 30], [-0.92, 700, 110, 52], [-1.2, 560, 42, 20]] as const) {
    const peak = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => c.set(0x86aab4).lerp(HAZE, 0.35 - p.y * 0.2);
    g.add(new THREE.ConeGeometry(1, 1, 9, 3), peak, { at: [Math.sin(a) * d, SEA + h / 2 - 2, -Math.cos(a) * d], scale: [w, h, w] });
    g.add(new THREE.ConeGeometry(1, 1, 7, 2), peak, { at: [Math.sin(a + 0.07) * d, SEA + h * 0.28 - 2, -Math.cos(a + 0.07) * d], scale: [w * 0.9, h * 0.6, w * 0.9], turn: [0, 1, 0] });
  }
  return new THREE.Mesh(g.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

// --- plants ----------------------------------------------------------------------------------------------------------

/** A frond: a drooping rib with leaflets down both sides, as single triangles. */
function frond(g: Geo, r: Rng, len: number, width: number, droop: number, yaw: number, lift: number, from: THREE.Vector3, light: number, dark: number, leaflets = 11) {
  const pts: number[] = [];
  const at = (t: number) => {
    const out = t * len * (1 - 0.18 * t * droop), y = Math.sin(lift) * t * len * 0.8 - droop * len * 0.62 * t * t;
    return new THREE.Vector3(Math.sin(yaw) * out * Math.cos(lift), y, Math.cos(yaw) * out * Math.cos(lift));
  };
  const side = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  for (let i = 0; i < leaflets; i++) {
    const t = 0.1 + (0.86 * i) / leaflets, a = at(t), b = at(t + 0.075), w = width * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.9)) * between(r, 0.85, 1.1);
    for (const s of [-1, 1]) {
      const tip = at(Math.min(1, t + 0.17)).addScaledVector(side, s * w);
      tip.y -= w * 0.45;
      pts.push(...a.toArray(), ...b.toArray(), ...tip.toArray());
    }
  }
  const p0 = at(0.92), p1 = at(1.06);
  pts.push(...p0.clone().addScaledVector(side, 0.04 * len).toArray(), ...p1.toArray(), ...p0.clone().addScaledVector(side, -0.04 * len).toArray());
  const L = new THREE.Color(light), D = new THREE.Color(dark);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  // Lit as one soft crown rather than leaflet by leaflet.
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(pts.map((_, i) => (i % 3 === 1 ? 0.85 : pts[i] / (len * 1.6))), 3));
  g.add(geo, (p, _n, c) => c.copy(D).lerp(L, Math.min(1, Math.hypot(p.x, p.z) / len + 0.15)), { at: from.toArray(), sway: (p) => 0.06 * p.lengthSq() / len });
}

function palm(r: Rng, tall: number) {
  const g = new Geo();
  const lean = between(r, 0.6, 1.8), pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 5; i++) pts.push(new THREE.Vector3(lean * Math.pow(i / 5, 1.7), (tall * i) / 5, 0));
  for (let i = 0; i < 5; i++) g.pole(pts[i], pts[i + 1], 0.17 - i * 0.016 + (i ? 0 : 0.08), 0.155 - i * 0.016, i % 2 ? 0x9a8468 : 0x8a7459, 7);
  const top = pts[5];
  for (let i = 0; i < 15; i++) {
    const upper = i < 6;
    frond(g, r, between(r, 2.7, 3.4), 0.62, upper ? between(r, 0.35, 0.65) : between(r, 0.85, 1.25), i * 2.399, upper ? 0.75 : 0.2, top, 0x9cb943, 0x44702c);
  }
  for (let i = 0; i < 6; i++) g.ball([top.x + Math.sin(i * 1.05) * 0.24, top.y - 0.2, top.z + Math.cos(i * 1.05) * 0.24], 0.15, i % 2 ? 0x8a9a35 : 0x9a6f33, 6);
  return g.build();
}

function treeFern(r: Rng) {
  const g = new Geo();
  g.pole({ x: 0, y: -0.3, z: 0 }, { x: 0.1, y: 2.4, z: 0 }, 0.14, 0.09, 0x4a3524, 7);
  for (let i = 0; i < 13; i++) frond(g, r, between(r, 1.5, 1.9), 0.36, between(r, 0.5, 0.9), i * 2.399, 0.55, new THREE.Vector3(0.1, 2.35, 0), 0x86b84a, 0x2f6430, 9);
  return g.build();
}

function broadleaf(r: Rng, near: boolean) {
  const g = new Geo();
  const tall = between(r, 4.2, 5.5);
  g.pole({ x: 0, y: -0.5, z: 0 }, { x: 0.2, y: tall, z: 0.1 }, 0.42, 0.2, 0x6a5743, 7);
  const L = new THREE.Color(0x7fa73f), D = new THREE.Color(0x2f5c2b);
  const mid = new THREE.Vector3(0.2, tall + 0.8, 0.1);
  for (let i = 0; i < 8; i++) {
    const a = i * 2.399, d = i ? between(r, 1.3, 2.1) : 0, R = between(r, 1.25, 1.75);
    const at = new THREE.Vector3(mid.x + Math.sin(a) * d, mid.y + between(r, -0.7, 0.9) + (i ? 0 : 0.9), mid.z + Math.cos(a) * d);
    if (i) g.pole({ x: 0.15, y: tall - 1.2, z: 0.05 }, at, 0.12, 0.05, 0x5d4b39, 5);
    const leafs: number[] = [], normals: number[] = [];
    const n = near ? 96 : 50;
    for (let k = 0; k < n; k++) {
      // Leaf clumps scattered over each cushion, standing out from it a little: a ragged edge against the sky.
      const y = 1 - (2 * (k + 0.5)) / n, q = Math.sqrt(1 - y * y), th = k * 2.399;
      const dir = new THREE.Vector3(Math.cos(th) * q, y, Math.sin(th) * q);
      const c = dir.clone().multiplyScalar(R * between(r, 0.86, 1.1));
      const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(dir).normalize(), v = dir.clone().cross(u);
      const s = near ? between(r, 0.2, 0.32) : between(r, 0.3, 0.44);
      // Near trees get whole pointed leaves; far ones a single triangle does.
      const a = c.clone().addScaledVector(u, s), b = c.clone().addScaledVector(v, s * 0.5), d2 = c.clone().addScaledVector(v, -s * 0.5), e = c.clone().addScaledVector(u, -s);
      const tip = near ? [a, b, d2, e, d2, b] : [a, c.clone().addScaledVector(u, -s * 0.5).addScaledVector(v, s * 0.8), c.clone().addScaledVector(u, -s * 0.5).addScaledVector(v, -s * 0.8)];
      for (const t of tip) leafs.push(...t.toArray()), normals.push(dir.x, dir.y * 0.8 + 0.35, dir.z);
    }
    const tone = (p: THREE.Vector3, _n: THREE.Vector3, c: THREE.Color) => c.copy(D).lerp(L, Math.max(0.12, Math.min(1, 0.52 + (p.y / R) * 0.45)));
    g.add(new THREE.IcosahedronGeometry(R * 0.93, 1), (_p, nn, c) => c.copy(D).lerp(L, Math.max(0.05, 0.34 + nn.y * 0.36)), { at: at.toArray(), sway: 0.02 });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(leafs, 3));
    lg.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.add(lg, tone, { at: at.toArray(), sway: 0.045 });
  }
  return g.build();
}

/** Broad paddle leaves (wild ginger, heliconia), with or without a red flower spike. */
function paddle(r: Rng, flowers: boolean) {
  const g = new Geo();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399, len = between(r, 0.8, 1.35), w = 0.17, tilt = between(r, 0.35, 0.85), pts: number[] = [];
    const at = (t: number, s: number) => {
      const out = Math.sin(tilt) * t * len + 0.25 * t * t, y = Math.cos(tilt) * t * len * 1.1 - 0.28 * t * t - Math.abs(s) * 0.05;
      return [Math.sin(a) * out + Math.cos(a) * s, y, Math.cos(a) * out - Math.sin(a) * s];
    };
    const wide = (t: number) => w * Math.sin(Math.PI * Math.max(0, (t - 0.25) / 0.75) ** 0.8);
    for (const s of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const t0 = 0.2 + k * 0.16, t1 = t0 + 0.16;
        pts.push(...at(t0, 0), ...at(t1, 0), ...at(t1, s * wide(t1)), ...at(t0, 0), ...at(t1, s * wide(t1)), ...at(t0, s * wide(t0)));
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(pts.map((_, j) => (j % 3 === 1 ? 0.8 : pts[j] * 0.5)), 3));
    const L = new THREE.Color(0x86b545), D = new THREE.Color(0x27562c);
    g.add(geo, (p, _n, c) => c.copy(D).lerp(L, Math.min(1, p.y * 0.8)), { sway: (p) => 0.035 * p.y });
  }
  if (flowers)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.5, x = Math.sin(a) * 0.35, z = Math.cos(a) * 0.35, h = between(r, 0.9, 1.25);
      g.pole({ x: x * 0.3, y: 0, z: z * 0.3 }, { x, y: h, z }, 0.012, 0.01, 0x4f7a33, 4, (p) => 0.03 * p.y);
      for (let k = 0; k < 5; k++) g.add(new THREE.ConeGeometry(0.055 - k * 0.007, 0.13, 5), k % 2 ? 0xd8331f : 0xef5a2a, { at: [x, h + k * 0.055, z], turn: [0, k * 1.3, k % 2 ? 0.5 : -0.5], sway: 0.035 });
    }
  return g.build();
}

/** Hibiscus: a leafy mound with open flowers. */
function hibiscus(r: Rng, flower: number) {
  const g = new Geo();
  const L = new THREE.Color(0x6f9e3c), D = new THREE.Color(0x24502a), leaf: number[] = [], nor: number[] = [];
  for (let k = 0; k < 130; k++) {
    const y = (k + 0.5) / 130, q = Math.sqrt(1 - y * y), th = k * 2.399;
    const dir = new THREE.Vector3(Math.cos(th) * q, y, Math.sin(th) * q), c = dir.clone().multiplyScalar(between(r, 0.62, 0.86));
    const u = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(dir).normalize(), v = dir.clone().cross(u), s = between(r, 0.11, 0.17);
    for (const t of [c.clone().addScaledVector(u, s), c.clone().addScaledVector(v, s * 0.7), c.clone().addScaledVector(v, -s * 0.7)]) leaf.push(...t.toArray()), nor.push(...dir.toArray());
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3));
  lg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.add(new THREE.SphereGeometry(0.66, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), D);
  g.add(lg, (p, _n, c) => c.copy(D).lerp(L, 0.25 + p.y * 0.9), { sway: 0.012 });
  for (let i = 0; i < 9; i++) {
    const y = between(r, 0.3, 0.95), q = Math.sqrt(1 - y * y), a = i * 2.399 + 0.4, d = new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), 'YXZ');
    g.group({ at: d.clone().multiplyScalar(0.84).toArray(), turn: [turn.x, turn.y, turn.z] }, () => {
      const pts: number[] = [];
      for (let k = 0; k < 5; k++) {
        const b = (k / 5) * Math.PI * 2, e = 0.5;
        pts.push(0, 0, 0, Math.cos(b - e) * 0.095, 0.035, Math.sin(b - e) * 0.095, Math.cos(b + e) * 0.095, 0.035, Math.sin(b + e) * 0.095);
      }
      const heart = new THREE.Color(0x8c1026), petal = new THREE.Color(flower);
      g.tris(pts, (p, _n, c) => c.copy(p.length() < 0.02 ? heart : petal), { sway: 0.012 });
      g.pole({ x: 0, y: 0, z: 0 }, { x: 0, y: 0.09, z: 0.01 }, 0.006, 0.009, 0xf4d24a, 4, 0.012);
    });
  }
  return g.build();
}

function tuft(r: Rng) {
  const pts: number[] = [], nor: number[] = [], blades = 4;
  for (let i = 0; i < blades; i++) {
    const a = r() * 7, d = r() * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 7, h = between(r, 0.24, 0.5), w = 0.016;
    const wx = Math.cos(b) * w, wz = Math.sin(b) * w, bx = -Math.sin(b) * h * between(r, 0.15, 0.5), bz = Math.cos(b) * h * between(r, 0.15, 0.5);
    const m = [x + bx * 0.35, h * 0.58, z + bz * 0.35];
    pts.push(x - wx, 0, z - wz, x + wx, 0, z + wz, m[0] + wx * 0.8, m[1], m[2] + wz * 0.8, x - wx, 0, z - wz, m[0] + wx * 0.8, m[1], m[2] + wz * 0.8, m[0] - wx * 0.8, m[1], m[2] - wz * 0.8);
    pts.push(m[0] - wx * 0.8, m[1], m[2] - wz * 0.8, m[0] + wx * 0.8, m[1], m[2] + wz * 0.8, x + bx, h, z + bz);
    for (let k = 0; k < 9; k++) nor.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const L = new THREE.Color(0xb9c763), D = new THREE.Color(0x5f7d30);
  return new Geo().add(g, (p, _n, c) => c.copy(D).lerp(L, p.y * 2.2), { sway: (p) => p.y * p.y * 0.35 }).build();
}

export function makeLand() {
  const r = rng(7), land = new THREE.Group();
  land.add(terrain(), sea(), islets());

  const spots: [number, number, number][] = [];
  /** Scatter copies in a ring, keeping their distance from each other. */
  const plant = (geos: THREE.BufferGeometry[], count: number, near: number, far: number, gap: number, size: [number, number], strength: number, inOpening: number) => {
    const mat = leafy({}, strength), where: THREE.Matrix4[][] = geos.map(() => []);
    for (let i = 0, tries = 0; i < count && tries < count * 30; tries++) {
      const a = r() * Math.PI * 2, d = near + (far - near) * Math.pow(r(), 1.3), x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (opening(x, z) > 0.25 && r() > inOpening) continue;
      if (opening(x, z) > 0.25 && d > 34) continue;
      if (spots.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + gap)) continue;
      spots.push([x, z, gap]);
      const s = between(r, ...size);
      where[i % geos.length].push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - 0.05, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 7), new THREE.Vector3(s, s * between(r, 0.92, 1.12), s)));
      i++;
    }
    const tint = new THREE.Color();
    geos.forEach((g, k) => {
      const m = new THREE.InstancedMesh(g, mat, where[k].length);
      where[k].forEach((q, i) => {
        m.setMatrixAt(i, q);
        m.setColorAt(i, tint.setHSL(0.2 + 0.05 * r(), 0.12, between(r, 0.82, 1)));
      });
      m.frustumCulled = false;
      land.add(m);
    });
  };
  plant([palm(r, 7.5), palm(r, 6)], 34, 12.5, 48, 1.7, [0.85, 1.25], 1.6, 0.1);
  plant([broadleaf(r, true)], 20, 18, 30, 2.0, [0.9, 1.5], 1, 0);
  plant([broadleaf(r, false), broadleaf(r, false)], 44, 30, 64, 1.9, [1.1, 1.9], 1, 0);
  plant([treeFern(r)], 26, 11.5, 30, 1.2, [0.8, 1.35], 1, 0.02);
  plant([paddle(r, true), paddle(r, false)], 92, 8.5, 30, 0.55, [0.9, 1.7], 1, 0.12);
  plant([hibiscus(r, 0xe2294a), hibiscus(r, 0xf6a531), hibiscus(r, 0xf58fb0)], 30, 7.5, 16, 0.7, [0.9, 1.5], 1, 0.2);

  // Grass, thickest near the platform where it's looked at.
  const count = 5400, grass = new THREE.InstancedMesh(tuft(r), leafy({}, 1), count), tint = new THREE.Color(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; ) {
    const a = r() * Math.PI * 2, d = 2 + 15 * Math.pow(r(), 0.75), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (Math.abs(x) < LEVELS[0].deck + 0.05 && z < DECK.front + 0.05 && z > DECK.back - 0.05) continue;
    const s = between(r, 0.7, 1.5);
    grass.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, groundAt(x, z) - 0.02, z), q.setFromAxisAngle(up, r() * 7), new THREE.Vector3(s, s * between(r, 0.8, 1.3), s)));
    grass.setColorAt(i, tint.setHSL(pick(r, [0.17, 0.2, 0.24]), 0.25, between(r, 0.75, 1)));
    i++;
  }
  grass.frustumCulled = false;
  land.add(grass);
  return { land, grass };
}
