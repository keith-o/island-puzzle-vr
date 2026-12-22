import * as THREE from 'three';
import { rng } from './rng';

/** Tiling value noise on a lattice `nx` by `ny` over the unit square. */
export function tileNoise(seed: number, nx: number, ny: number) {
  const r = rng(seed);
  const g = Float32Array.from({ length: nx * ny }, () => r());
  const s = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = (u - Math.floor(u)) * nx, y = (v - Math.floor(v)) * ny;
    const x0 = Math.floor(x) % nx, y0 = Math.floor(y) % ny, x1 = (x0 + 1) % nx, y1 = (y0 + 1) % ny;
    const fx = s(x - Math.floor(x)), fy = s(y - Math.floor(y));
    const a = g[y0 * nx + x0], b = g[y0 * nx + x1], c = g[y1 * nx + x0], d = g[y1 * nx + x1];
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
  };
}

export interface Wood {
  /** Light, neutral grain running along the texture's u: tint it with vertex colors. */
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
}

/** Weathered, sun-dried boards, made once and shared by everything wooden here. */
export function makeWood(size = 512): Wood {
  const long = tileNoise(1, 5, 26), fine = tileNoise(2, 14, 150), fibre = tileNoise(3, 30, 256), warp = tileNoise(4, 4, 5), stain = tileNoise(5, 4, 4);
  const h = new Float32Array(size * size);
  const colour = document.createElement('canvas'), bump = document.createElement('canvas');
  colour.width = colour.height = bump.width = bump.height = size;
  const cc = colour.getContext('2d')!, bc = bump.getContext('2d')!;
  const ci = cc.createImageData(size, size), bi = bc.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size + (warp(x / size, y / size) - 0.5) * 0.05;
      const ring = 0.5 + 0.5 * Math.sin((long(u, v) * 3.2 + v * 9) * Math.PI * 2);
      const crack = Math.max(0, fine(u, v) - 0.8) * 4;
      h[y * size + x] = 0.45 * ring + 0.35 * fine(u, v) + 0.25 * fibre(u, v) - 0.9 * crack;
      const t = 0.7 + 0.14 * ring + 0.12 * fine(u, v) + 0.1 * (fibre(u, v) - 0.5) + 0.12 * (stain(u, v) - 0.5) - 0.4 * crack;
      const i = (y * size + x) * 4;
      ci.data[i] = 255 * Math.min(1, t * 1.04);
      ci.data[i + 1] = 255 * Math.min(1, t * 0.985);
      ci.data[i + 2] = 255 * Math.min(1, t * 0.92);
      ci.data[i + 3] = 255;
    }
  }
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 0.9, ny = (at(x, y + 1) - at(x, y - 1)) * 0.9;
      const k = 1 / Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
      bi.data[i] = 127.5 + 127.5 * nx * k;
      bi.data[i + 1] = 127.5 - 127.5 * ny * k;
      bi.data[i + 2] = 127.5 + 127.5 * k;
      bi.data[i + 3] = 255;
    }
  }
  cc.putImageData(ci, 0, 0);
  bc.putImageData(bi, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: tex(colour, true), normal: tex(bump, false), canvas: colour };
}
