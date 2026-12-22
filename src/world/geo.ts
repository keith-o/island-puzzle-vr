import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Rng } from '../rng';

/**
 * Builds one mesh out of many simple colored parts, so a whole platform or animal is a single draw. Every vertex has a
 * color, and `sway`: how freely the wind (or a flap) moves it.
 */
type Colour = THREE.ColorRepresentation | ((p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color) => void);

interface Place {
  at?: [number, number, number];
  turn?: [number, number, number];
  scale?: number | [number, number, number];
  sway?: number | ((p: THREE.Vector3) => number);
}

const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();

export class Geo {
  private parts: THREE.BufferGeometry[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  /** Everything added inside `draw` is moved by this too. */
  group(place: Place, draw: () => void) {
    this.stack.push(this.top.clone().multiply(matrix(place)));
    draw();
    this.stack.pop();
    return this;
  }
  private get top() {
    return this.stack[this.stack.length - 1];
  }

  add(g: THREE.BufferGeometry, colour: Colour, place: Place = {}) {
    g = g.index ? g : withIndex(g);
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const col = new Float32Array(pos.count * 3), sway = new Float32Array(pos.count);
    if (typeof colour !== 'function') c.set(colour);
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      n.fromBufferAttribute(nor, i);
      if (typeof colour === 'function') colour(p, n, c);
      col.set([c.r, c.g, c.b], i * 3);
      sway[i] = typeof place.sway === 'function' ? place.sway(p) : (place.sway ?? 0);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', pos.clone());
    out.setAttribute('normal', nor.clone());
    out.setAttribute('uv', g.getAttribute('uv')?.clone() ?? new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
    out.setIndex(g.index!.clone());
    out.applyMatrix4(matrix(place)).applyMatrix4(this.top);
    this.parts.push(out);
    return this;
  }

  /** A sawn board or beam, its grain running along its longest side. */
  board(w: number, h: number, d: number, colour: THREE.ColorRepresentation, place: Place, r: Rng, wear = 0.12) {
    const g = new THREE.BoxGeometry(w, h, d);
    const size = [w, h, d], pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const long = size.indexOf(Math.max(...size));
    const u0 = r(), v0 = r();
    for (let i = 0; i < pos.count; i++) {
      const q = [pos.getX(i), pos.getY(i), pos.getZ(i)], m = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
      const facing = m.indexOf(Math.max(...m));
      const a = facing === long ? (long + 1) % 3 : long;
      const b = 3 - a - facing;
      uv.setXY(i, u0 + q[a] * (facing === long ? 3 : 0.9), v0 + q[b] * 1.6);
    }
    const tone = new THREE.Color(colour).multiplyScalar(1 - wear + 2 * wear * r());
    return this.add(g, tone, place);
  }

  /** A round pole from a to b. */
  pole(a: THREE.Vector3Like, b: THREE.Vector3Like, r0: number, r1: number, colour: Colour, sides = 8, sway: Place['sway'] = 0) {
    const from = new THREE.Vector3().copy(a), to = new THREE.Vector3().copy(b), d = to.clone().sub(from), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, sides);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len, uv.getX(i) * r0 * 10);
    g.applyMatrix4(new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
    return this.add(g, colour, { sway });
  }

  tube(points: THREE.Vector3[], radius: number, colour: Colour, sides = 6, steps = points.length * 4) {
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, radius, sides), colour);
  }

  ball(at: [number, number, number], r: number | [number, number, number], colour: Colour, detail = 10, turn?: [number, number, number]) {
    return this.add(new THREE.SphereGeometry(1, detail, Math.max(4, Math.round(detail * 0.7))), colour, { at, scale: r, turn });
  }

  /**
   * A soft body along a spine: at each ring [x, y, z, half width, half height]. `colour` gets the point and its normal.
   */
  loft(rings: [number, number, number, number, number][], colour: Colour, sides = 12, place: Place = {}) {
    const pts: number[] = [], idx: number[] = [], uv: number[] = [];
    const spine = rings.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    const right = new THREE.Vector3(), up = new THREE.Vector3(), dir = new THREE.Vector3();
    rings.forEach(([, , , w, h], i) => {
      dir.copy(spine[Math.min(i + 1, spine.length - 1)]).sub(spine[Math.max(i - 1, 0)]).normalize();
      right.crossVectors(dir, Math.abs(dir.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)).normalize();
      up.crossVectors(right, dir);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const q = spine[i].clone().addScaledVector(right, Math.cos(a) * w).addScaledVector(up, Math.sin(a) * h);
        pts.push(q.x, q.y, q.z);
        uv.push(i / rings.length, k / sides);
        if (i && k) {
          const a1 = i * (sides + 1) + k, a0 = a1 - 1, b1 = a1 - sides - 1, b0 = b1 - 1;
          idx.push(b0, a0, a1, b0, a1, b1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Close the seam's shading.
    const nor = g.getAttribute('normal');
    for (let i = 0; i < rings.length; i++) {
      const a = i * (sides + 1), b = a + sides;
      n.fromBufferAttribute(nor, a).add(p.fromBufferAttribute(nor, b)).normalize();
      nor.setXYZ(a, n.x, n.y, n.z);
      nor.setXYZ(b, n.x, n.y, n.z);
    }
    return this.add(g, colour, place);
  }

  /** Loose triangles: corners in threes. Seen from both sides, so give the mesh a double-sided material. */
  tris(points: number[], colour: Colour, place: Place = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.computeVertexNormals();
    return this.add(g, colour, place);
  }

  build() {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach((q) => q.dispose());
    return g;
  }
}

function matrix({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Place) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale),
  );
}

function withIndex(g: THREE.BufferGeometry) {
  g.setIndex([...Array(g.getAttribute('position').count).keys()]);
  return g;
}

/** Shared clock for everything the wind moves. */
export const wind = { value: 0 };

/** A matte vertex-colored material that sways: more the higher each vertex's `sway`, out of step from plant to plant. */
export function leafy(opts: THREE.MeshLambertMaterialParameters = {}, strength = 1) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...opts });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float sway;\nuniform float uWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        float gust = 0.6 + 0.4 * sin(uWind * 0.35 + root.x * 0.06 + root.z * 0.04);
        float w1 = uWind * 1.25 + root.x * 0.35 + root.z * 0.27;
        vec3 move = vec3(sin(w1) + 0.35 * sin(w1 * 2.7 + position.y * 2.0 + position.x * 3.0), 0.18 * sin(w1 * 1.9 + position.x * 4.0 + position.z * 3.0), 0.6 * cos(w1 * 0.8 + position.z));
        transformed += move * sway * gust * ${strength.toFixed(3)};`);
    // Leaves are lit from either side alike: don't let the back of a leaf go black.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => `leafy${strength}`;
  return m;
}
