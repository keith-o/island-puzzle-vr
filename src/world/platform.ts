import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { between, rng } from '../rng';
import type { Level } from '../levels';
import { CRADLE_DEPTH, DECK, FRAME, THICK } from '../tuning';
import type { Wood } from '../wood';
import { Geo, wind } from './geo';

/** Where the timer's post and the notice board stand. */
export const timerAt = (l: Level) => new THREE.Vector3(l.timer, 0.98, -1.3);
export const NOTICE = { w: 0.92, h: 1.15 };
export const noticeAt = (l: Level) => new THREE.Vector3(l.notice.x, 1.5, -1.36);

const BEAM = 0x9a7650, DARK = 0x6d5038, DECKING = 0xbd9a6c, ROPE = 0xc9ac78, STAIN = 0xc8713a;

/** The middle of the posts and crossbeam: the puzzle's own frame, or for one that stands free, a gateway well behind it. */
export const beamAt = (l: Level) => (l.free ? DECK.back + 0.12 : FRAME.front - (THICK + 0.09) / 2);

/** The raised platform and everything built on it that never moves: one mesh, one draw. */
export function makePlatform(level: Level, wood: Wood) {
  const g = new Geo(), r = rng(21);
  const { back, front } = DECK, X = level.deck, TABLE = level.table;

  // Decking: boards of two lengths butted at staggered joints, on beams and posts.
  const w = 0.19;
  for (let z = back + w / 2, i = 0; z < front; z += w + 0.008, i++) {
    const joint = (i % 2 ? 0.55 : -0.7) + between(r, -0.1, 0.1);
    for (const [a, b] of [[-X, joint - 0.003], [joint + 0.003, X]]) {
      const over = between(r, 0, 0.035);
      const a1 = a === -X ? a - over : a, b1 = b === X ? b + over : b;
      g.board(b1 - a1, 0.045, w, DECKING, { at: [(a1 + b1) / 2, -0.0225 - between(r, 0, 0.003), z] }, r, 0.16);
    }
  }
  for (const z of [back + 0.15, 0, front - 0.15]) g.board(X * 2 - 0.1, 0.16, 0.12, DARK, { at: [0, -0.13, z] }, r);
  for (const x of [-X + 0.02, X - 0.02]) g.board(0.08, 0.2, front - back, BEAM, { at: [x, -0.14, (front + back) / 2] }, r);
  for (const z of [back + 0.02, front - 0.02]) g.board(X * 2, 0.2, 0.08, BEAM, { at: [0, -0.14, z] }, r);
  for (const x of [-X + 0.1, -0.8, 0.8, X - 0.1]) for (const z of [back + 0.1, 0, front - 0.1]) g.pole({ x, y: DECK.ground - 0.2, z }, { x, y: -0.05, z }, 0.09, 0.085, DARK, 8);
  // Steps up at the back.
  for (let i = 0; i < 4; i++) g.board(1.3, 0.05, 0.28, DECKING, { at: [0, -0.22 - i * 0.21, front + 0.14 + i * 0.25] }, r);
  for (const x of [-0.62, 0.62]) g.board(0.06, 0.16, 1.45, BEAM, { at: [x, -0.55, front + 0.55], turn: [0.7, 0, 0] }, r);

  // Railing: lashed posts with two slack ropes, open at the steps.
  const half = (s: number): [number, number][] => [[X - 0.08, back + 0.08], [X - 0.08, -0.55], [X - 0.08, 0.75], [X - 0.08, front - 0.08], ...(X > 2.5 ? [[(X + 0.77) / 2, front - 0.08]] : []), [0.85, front - 0.08]].map(([x, z]) => [s * x, z]);
  const left = half(-1), posts = [...left, ...half(1).reverse()];
  for (const [x, z] of posts) {
    g.pole({ x, y: -0.1, z }, { x, y: 1.02, z }, 0.05, 0.043, BEAM, 8);
    for (const y of [0.55, 0.92]) for (let k = 0; k < 3; k++) g.add(new THREE.TorusGeometry(0.052, 0.009, 5, 10), ROPE, { at: [x, y + k * 0.017, z], turn: [Math.PI / 2, 0, 0] });
  }
  posts.slice(1).forEach(([x1, z1], i) => {
    if (i === left.length - 1) return; // The gap over the steps.
    const [x0, z0] = posts[i];
    for (const y of [0.56, 0.93]) {
      const pts = [0, 0.25, 0.5, 0.75, 1].map((t) => new THREE.Vector3(x0 + (x1 - x0) * t, y - 0.07 * 4 * t * (1 - t), z0 + (z1 - z0) * t));
      g.tube(pts, 0.013, ROPE, 6, 14);
    }
  });

  // A driftwood rail along the right side, for basking on.
  g.tube([new THREE.Vector3(X - 0.07, 1.03, -0.72), new THREE.Vector3(X - 0.09, 1.035, -0.2), new THREE.Vector3(X - 0.07, 1.03, 0.3), new THREE.Vector3(X - 0.09, 1.03, 0.92)], 0.045, 0xb9a486, 9, 20);

  // The puzzle's frame: heavy squared timber, a planked back, and struts behind to hold it up. One that stands free has a
  // cradle instead, and the posts and crossbeam are a gateway at the back of the platform.
  const { beam, front: fz } = FRAME, { sill, size, free } = level, wide = free ? size.w + 1.1 : size.w, T = THICK;
  const depth = T + 0.09, cz = beamAt(level), top = sill + size.h;
  for (const s of [-1, 1]) {
    const x = s * (wide / 2 + beam / 2);
    g.board(beam, 2.62, depth, BEAM, { at: [x, 1.31, cz] }, r, 0.06);
    if (!free) g.board(0.1, 0.1, 1.5, DARK, { at: [x, 0.62, cz - 0.55], turn: [1.05, 0, 0] }, r);
    g.board(beam + 0.16, 0.12, free ? 0.32 : 0.75, DARK, { at: [x, 0.06, free ? cz + 0.04 : cz - 0.1] }, r);
  }
  if (free) {
    // Splayed feet, and bearers across the deck to keep it from tipping.
    const z = fz - T / 2;
    for (const s of [-1, 1]) {
      const x = s * 0.62 - 0.15;
      g.board(0.42, 0.13, CRADLE_DEPTH - 0.05, STAIN, { at: [x + s * 0.1, 0.1, z], turn: [0, 0, -s * 0.22] }, r, 0.05);
      g.board(0.2, 0.07, 0.62, DARK, { at: [x + s * 0.22, 0.035, z - 0.06] }, r);
    }
  } else {
    for (const y of [sill - beam / 2, top + beam / 2]) g.board(wide, beam, depth, BEAM, { at: [0, y, cz] }, r, 0.06);
    const planks = 8;
    for (let i = 0; i < planks; i++) g.board(wide, size.h / planks - 0.004, 0.03, 0x584230, { at: [0, sill + ((i + 0.5) * size.h) / planks, fz - T - 0.016] }, r, 0.1);
    g.board(wide + 0.1, size.h + 0.1, 0.012, 0x2c2018, { at: [0, sill + size.h / 2, fz - T - 0.038] }, r, 0);
    // Dark, so the empty opening reads as a hole; and pegs in the joints.
    for (const s of [-1, 1]) for (const y of [sill - beam / 2, top + beam / 2]) for (const q of [-0.03, 0.03]) g.add(new THREE.CylinderGeometry(0.013, 0.013, 0.02, 8), DARK, { at: [s * (wide / 2 + beam / 2) + q, y + q, fz + 0.004], turn: [Math.PI / 2, 0, 0] });
  }
  // Crossbeam and its lashings.
  const reach = wide / 2 + 0.62;
  g.pole({ x: -reach, y: 2.42, z: cz + 0.13 }, { x: reach, y: 2.42, z: cz + 0.13 }, 0.062, 0.055, DARK, 10);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.add(new THREE.TorusGeometry(0.115, 0.012, 5, 14), ROPE, { at: [s * (wide / 2 + beam / 2) + (k - 2.5) * 0.024, 2.42, cz + 0.05], turn: [0, Math.PI / 2 + (k % 2 ? 0.14 : -0.14), 0], scale: [1.3, 0.85, 1] });

  // Two tables.
  for (const s of [-1, 1]) {
    const x = s * (TABLE.inner + TABLE.depth / 2), n = 5;
    for (let i = 0; i < n; i++) g.board(TABLE.depth / n - 0.004, 0.05, TABLE.length, 0xa8845a, { at: [x + ((i + 0.5) / n - 0.5) * TABLE.depth, TABLE.top - 0.025, TABLE.z] }, r, 0.13);
    for (const e of [-1, 1]) {
      g.board(0.03, 0.09, TABLE.length + 0.06, BEAM, { at: [x + (e * TABLE.depth) / 2, TABLE.top - 0.005, TABLE.z] }, r);
      g.board(TABLE.depth + 0.03, 0.09, 0.03, BEAM, { at: [x, TABLE.top - 0.005, TABLE.z + (e * TABLE.length) / 2] }, r);
      g.board(0.09, 0.09, TABLE.length - 0.2, DARK, { at: [x + e * 0.36, 0.22, TABLE.z] }, r);
      for (const q of [-1, 1]) g.board(0.1, TABLE.top - 0.05, 0.1, DARK, { at: [x + e * 0.36, (TABLE.top - 0.05) / 2, TABLE.z + q * (TABLE.length / 2 - 0.14)] }, r);
    }
  }

  // The timer's carved post.
  const { x: tx, z: tz, y: ty } = timerAt(level);
  g.board(0.34, 0.07, 0.34, DARK, { at: [tx, 0.035, tz], turn: [0, -0.7, 0] }, r);
  g.add(new THREE.CylinderGeometry(0.09, 0.12, ty - 0.1, 8), BEAM, { at: [tx, ty / 2, tz] });
  for (const y of [0.25, 0.32, 0.72, 0.79]) g.add(new THREE.TorusGeometry(0.112, 0.014, 5, 16), 0xb2442a, { at: [tx, y, tz], turn: [Math.PI / 2, 0, 0] });
  g.board(0.32, 0.05, 0.32, BEAM, { at: [tx, ty - 0.025, tz], turn: [0, -0.7, 0] }, r);

  // The notice board's posts and planks.
  const N = { ...NOTICE, at: noticeAt(level) };
  g.group({ at: [N.at.x, 0, N.at.z], turn: [0, level.notice.yaw, 0] }, () => {
    for (const s of [-1, 1]) g.pole({ x: s * (N.w / 2 + 0.03), y: 0, z: -0.04 }, { x: s * (N.w / 2 + 0.03), y: N.at.y + N.h / 2 + 0.1, z: -0.04 }, 0.045, 0.038, BEAM, 8);
    for (let i = 0; i < 6; i++) g.board(N.w + between(r, 0.08, 0.16), N.h / 6 - 0.006, 0.03, 0x8a6a48, { at: [between(r, -0.015, 0.015), N.at.y + ((i + 0.5) / 6 - 0.5) * N.h, -0.022] }, r, 0.1);
  });

  // Torches: on the frame's shoulders and the back corners.
  const lights: THREE.Vector3[] = [];
  const torch = (x: number, y0: number, y1: number, z: number) => {
    g.pole({ x, y: y0, z }, { x, y: y1, z }, 0.024, 0.03, DARK, 7);
    g.add(new THREE.CylinderGeometry(0.075, 0.04, 0.15, 8), ROPE, { at: [x, y1 + 0.04, z] });
    lights.push(new THREE.Vector3(x, y1 + 0.11, z));
  };
  torch(-reach + 0.1, 2.4, 2.72, cz + 0.13);
  torch(reach - 0.1, 2.4, 2.72, cz + 0.13);
  torch(-X + 0.08, 0.95, 1.6, front - 0.08);
  torch(X - 0.08, 0.95, 1.6, front - 0.08);

  const mesh = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normal, vertexColors: true, roughness: 0.88 }));
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh, bunting(cz + 0.13, wide), ...flames(lights));
  if (free) group.add(cradle(level, wood));
  return group;
}

/** Stained timber, bowed to take the foot of a puzzle that stands free, with a horn at each end. */
function cradle({ size, sill, free }: Level, wood: Wood) {
  const bevel = 0.008, d = CRADLE_DEPTH - 2 * bevel;
  let g: THREE.BufferGeometry = new THREE.ExtrudeGeometry(new THREE.Shape(free!.cradle.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 });
  g.translate(-size.w / 2, sill, FRAME.front - THICK / 2 - d / 2);
  g = toCreasedNormals(g, 0.6);
  // The grain runs along it, on every side.
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 0.8, (Math.abs(nor.getZ(i)) > 0.5 ? pos.getY(i) : pos.getZ(i)) * 1.6);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normal, color: STAIN, roughness: 0.7 }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** How high the torches burn: 1 usually, more for a moment when the puzzle's done. */
export const flare = { value: 1 };

/** Three nested tongues a torch, licked about in the shader. */
function flames(at: THREE.Vector3[]) {
  const shape = new THREE.LatheGeometry([[0, 0], [0.055, 0.03], [0.07, 0.09], [0.05, 0.18], [0.022, 0.27], [0, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: wind, flare },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 tone; varying vec4 vTone; varying float vH; uniform float uTime, flare;
      void main() {
        vec3 p = position; vH = p.y / 0.36; vTone = tone;
        vec3 root = instanceMatrix[3].xyz;
        float t = uTime * 7.0 + root.x * 9.0 + tone.a * 20.0;
        p.y *= flare * (1.0 + 0.16 * sin(t * 1.3) + 0.1 * sin(t * 2.9));
        p.x += vH * vH * (0.045 * sin(t) + 0.03 * sin(t * 2.3)); p.z += vH * vH * 0.045 * cos(t * 0.8);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'varying vec4 vTone; varying float vH; void main() { gl_FragColor = vec4(vTone.rgb, 0.9 * smoothstep(1.0, 0.55, vH)); }',
  });
  const layers = [[1.0, 1, 0.42, 0.08], [0.72, 1, 0.7, 0.15], [0.42, 1, 0.95, 0.6]];
  const mesh = new THREE.InstancedMesh(shape, mat, at.length * layers.length), tone = new Float32Array(mesh.count * 4);
  let i = 0;
  for (const [s, r, g, b] of layers)
    for (const p of at) {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(s, s, s).setPosition(p));
      tone.set([r, g, b, s], i++ * 4);
    }
  shape.setAttribute('tone', new THREE.InstancedBufferAttribute(tone, 4));
  mesh.frustumCulled = false;
  return [mesh];
}

/** Painted barkcloth pennants along the crossbeam. */
function bunting(z: number, wide: number) {
  const g = new Geo(), tones = [0xf0deb4, 0xb33a20, 0xf0deb4, 0x14707a], n = 2 * Math.floor((wide / 2 + 0.22) / 0.17) + 1;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.17, f = tones[i % 4], h = i % 2 ? 0.17 : 0.21;
    const hang = (p: THREE.Vector3) => Math.max(0, 2.36 - p.y) * 0.13;
    g.tris([x - 0.075, 2.365, z + 0.02, x, 2.365 - h, z + 0.02, x + 0.075, 2.365, z + 0.02], f, { sway: hang });
    g.tris([x - 0.035, 2.35, z + 0.022, x, 2.35 - h * 0.5, z + 0.022, x + 0.035, 2.35, z + 0.022], i % 2 ? 0xf0deb4 : 0x2a1a10, { sway: hang });
  }
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += sway * (1.0 + 1.6 * sin(uWind * 2.6 + position.x * 5.0)); transformed.x += sway * 0.5 * sin(uWind * 1.9 + position.x * 7.0);');
  };
  return new THREE.Mesh(g.build(), m);
}
