import type { P2 } from '../cut';
import { LEAP, LIFT, SCALE, WHALE, WHALE_SIZE } from '../whale';
import { CREAM, DEEP, INK, OCHRE, RED, SAND, SKY, TEAL, LEAF, UNITS, paint, poly, wave, weather, type Ctx } from './kit';

/**
 * The third picture, an original: the whale itself, its hide printed like barkcloth. The bands run nose to tail along its
 * body, and change pattern on the way, so there's something to go by on every piece. Under it a heavy sea breaks to both
 * sides, and runs right to the sawn edge.
 */
type P = [number, number];
const S = SCALE * UNITS, H0 = WHALE_SIZE.h * UNITS;
/** From the outline's own drawing units (see src/whale.ts) to the picture's. */
const X = (x: number, y: number): P => [x * S, H0 - (y + LIFT) * S];

// The body without its fin and flukes: belly and back, level with each other from nose to tail.
const BELLY: P[] = [[0.02, 0.62], [0.09, 0.44], [0.3, 0.32], [0.58, 0.26], [0.86, 0.25], [1.2, 0.31], [1.5, 0.35], [1.8, 0.42], [2.06, 0.55], [2.22, 0.7], [2.33, 0.83]];
const BACK: P[] = [[0.02, 0.62], [0.16, 0.86], [0.44, 1.05], [0.78, 1.17], [1.1, 1.175], [1.4, 1.12], [1.62, 1.05], [1.82, 0.94], [1.98, 0.92], [2.07, 0.95], [2.13, 1.02]];

function along(line: P[], t: number): P {
  const k = Math.min(line.length - 1.0001, Math.max(0, t * (line.length - 1))), i = Math.floor(k), f = k - i;
  const [a, b, c, d] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]];
  return [0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f ** 3)) as P;
}
/** On the body: t from nose (0) to tail (1), s from belly (0) to back (1), each a little past its end if need be. */
const M = (t: number, s: number): P => {
  const a = along(BELLY, t), b = along(BACK, t);
  return X(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s);
};

function band(c: Ctx, t0: number, t1: number, s0: number, s1: number, fill: string, line = 0) {
  const pts: P[] = [], n = 30;
  for (let i = 0; i <= n; i++) pts.push(M(t0 + ((t1 - t0) * i) / n, s0));
  for (let i = n; i >= 0; i--) pts.push(M(t0 + ((t1 - t0) * i) / n, s1));
  poly(c, pts);
  paint(c, fill, line);
}
/** A row of figures along the body; each is drawn from corners given within its own square, 0..1 each way. */
function row(c: Ctx, t0: number, t1: number, s0: number, s1: number, n: number, figure: P[], fill: (i: number) => string, line = 0) {
  for (let i = 0; i < n; i++) {
    poly(c, figure.map(([u, v]) => M(t0 + ((i + u) / n) * (t1 - t0), s0 + v * (s1 - s0))));
    paint(c, fill(i), line);
  }
}
function stroke(c: Ctx, pts: P[], colour: string, width: number) {
  c.beginPath();
  pts.forEach(([x, y]) => c.lineTo(x, y));
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke();
}
const run = (t0: number, t1: number, s: number | ((t: number) => number)) => Array.from({ length: 41 }, (_, i): P => { const t = t0 + ((t1 - t0) * i) / 40; return M(t, typeof s === 'number' ? s : s(t)); });

const TRI: P[] = [[0.06, 0], [0.94, 0], [0.5, 1]], DOWN: P[] = [[0.06, 1], [0.94, 1], [0.5, 0]], GEM: P[] = [[0.5, 0], [0.95, 0.5], [0.5, 1], [0.05, 0.5]];
const LEAN: P[] = [[0, 0], [0.5, 0], [1, 1], [0.5, 1]], CHEVRON: P[] = [[0, 0], [0.45, 0], [0.95, 0.5], [0.45, 1], [0, 1], [0.5, 0.5]];

function medallion(c: Ctx, [x, y]: P, r: number, rays: number, tones: [string, string, string]) {
  c.save();
  c.translate(x, y);
  for (let i = 0; i < rays; i++) {
    c.save();
    c.rotate((i / rays) * Math.PI * 2 + 0.1);
    poly(c, [[-r * 0.13, r * 0.7], [0, r * (i % 2 ? 1.22 : 1.42)], [r * 0.13, r * 0.7]]);
    paint(c, i % 2 ? tones[0] : tones[1], 7);
    c.restore();
  }
  c.beginPath();
  c.arc(0, 0, r * 0.84, 0, 7);
  paint(c, tones[1], 10);
  c.beginPath();
  c.arc(0, 0, r * 0.64, 0, 7);
  paint(c, tones[2], 8);
  c.restore();
}

function body(c: Ctx, W: number, H: number) {
  c.fillStyle = DEEP;
  c.fillRect(0, 0, W, H);
  // Back: four stretches, nose to tail.
  band(c, 0, 0.22, 0.4, 1.06, TEAL);
  band(c, 0.22, 0.5, 0.74, 1.06, DEEP);
  band(c, 0.5, 0.74, 0.74, 1.06, RED);
  band(c, 0.74, 1.03, 0.6, 1.06, TEAL);
  row(c, 0.22, 0.5, 0.86, 1.03, 9, DOWN, (i) => (i % 4 === 1 ? OCHRE : CREAM));
  row(c, 0.22, 0.5, 0.76, 0.85, 14, GEM, (i) => (i % 3 ? SKY : RED));
  row(c, 0.5, 0.74, 0.87, 1.04, 11, LEAN, (i) => (i % 5 === 3 ? OCHRE : INK));
  row(c, 0.5, 0.74, 0.75, 0.86, 8, TRI, () => CREAM);
  row(c, 0.75, 1, 0.8, 1.02, 7, CHEVRON, (i) => (i % 3 === 1 ? RED : CREAM));
  row(c, 0.75, 1, 0.61, 0.78, 9, TRI, (i) => (i % 2 ? INK : OCHRE));
  // Flank.
  band(c, 0.2, 0.44, 0.38, 0.74, OCHRE, 8);
  band(c, 0.44, 0.62, 0.38, 0.74, CREAM, 8);
  band(c, 0.62, 0.8, 0.36, 0.74, LEAF, 8);
  band(c, 0.8, 1.03, 0.32, 0.6, SAND, 8);
  // Bars, like a print block's edge, where one stretch meets the next.
  for (const [t, s0, s1, a, b] of [[0.2, 0.38, 1.05, INK, CREAM], [0.44, 0.38, 0.74, RED, INK], [0.62, 0.36, 0.74, INK, OCHRE], [0.8, 0.3, 1.05, RED, CREAM]] as const) {
    band(c, t - 0.012, t + 0.012, s0, s1, a, 6);
    row2(c, t, s0, s1, 9, b);
  }
  // Along the flank: a woven field, fish, and leaves.
  row(c, 0.45, 0.61, 0.4, 0.55, 6, TRI, (i) => (i % 3 === 2 ? RED : INK));
  row(c, 0.45, 0.61, 0.57, 0.72, 6, DOWN, (i) => (i % 3 === 0 ? TEAL : INK));
  for (const [t, s, k] of [[0.665, 0.62, 1], [0.725, 0.47, -1], [0.765, 0.64, 1]] as const) fish(c, M(t, s), k * 0.82, t === 0.725 ? CREAM : OCHRE);
  row(c, 0.815, 1, 0.34, 0.58, 6, [[0, 0.5], [0.5, 0.08], [1, 0.5], [0.5, 0.92]], (i) => (i % 3 === 1 ? TEAL : RED), 6);
  row(c, 0.815, 1, 0.42, 0.5, 6, [[0.35, 0.5], [0.5, 0], [0.65, 0.5], [0.5, 1]], () => CREAM);
  // Belly: pale and pleated, darker behind the fin.
  band(c, -0.02, 0.6, -0.06, 0.38, CREAM, 10);
  for (let i = 0; i < 9; i++) stroke(c, run(0.03 + i * 0.004, 0.52 - Math.abs(i - 4) * 0.022, 0.02 + i * 0.041), i % 4 === 2 ? RED : INK, 9);
  band(c, 0.58, 0.8, -0.06, 0.36, TEAL, 9);
  row(c, 0.59, 0.79, 0.02, 0.32, 5, GEM, (i) => (i % 2 ? CREAM : OCHRE), 6);
  row(c, 0.59, 0.79, 0.11, 0.23, 5, GEM, (i) => (i % 2 ? RED : INK));
  band(c, 0.8, 1.03, -0.06, 0.32, RED, 9);
  row(c, 0.81, 1.0, 0.03, 0.28, 8, DOWN, () => CREAM);

  // Head: woven bands across it, narrowing to the nose. Nothing round and no long line, or it turns into a face.
  const bands: [number, number, string, P[], string, string][] = [
    [-0.02, 0.045, OCHRE, TRI, INK, INK], [0.045, 0.092, CREAM, LEAN, RED, INK], [0.092, 0.14, TEAL, DOWN, CREAM, OCHRE], [0.14, 0.19, RED, GEM, OCHRE, CREAM],
  ];
  bands.forEach(([t0, t1, ground, figure, one, two], k) => {
    band(c, t0, t1, 0.38, 1.08, ground, 9);
    const n = 5 + k, pad = (t1 - t0) * 0.12;
    if (k) for (let i = 0; i < n; i++) {
      poly(c, figure.map(([u, v]) => M(t0 + pad + v * (t1 - t0 - 2 * pad), 0.4 + ((i + u) / n) * 0.62)));
      paint(c, i % 2 ? one : two, 5);
    }
  });

  // A sun on its shoulder, with a turtle-shell spiral; and a hibiscus farther back.
  const at = M(0.325, 0.57);
  medallion(c, at, 172, 18, [RED, INK, CREAM]);
  c.beginPath();
  for (let a = 0; a < Math.PI * 4.6; a += 0.1) c.lineTo(at[0] + Math.cos(a) * (8 + a * 6), at[1] + Math.sin(a) * (8 + a * 6));
  c.strokeStyle = RED;
  c.lineWidth = 17;
  c.stroke();
}

/** Teeth across a bar, belly to back. */
function row2(c: Ctx, t: number, s0: number, s1: number, n: number, fill: string) {
  for (let i = 0; i < n; i++) {
    const a = s0 + ((i + 0.2) / n) * (s1 - s0), b = s0 + ((i + 0.8) / n) * (s1 - s0);
    poly(c, [M(t - 0.006, a), M(t + 0.006, a), M(t + 0.006, b), M(t - 0.006, b)]);
    paint(c, fill, 0);
  }
}

function fish(c: Ctx, [x, y]: P, k: number, fill: string) {
  c.save();
  c.translate(x, y);
  c.rotate(0.22);
  c.scale(k, Math.abs(k));
  c.beginPath();
  c.moveTo(-82, 0);
  c.quadraticCurveTo(-10, -56, 62, 0);
  c.lineTo(102, -34);
  c.lineTo(94, 36);
  c.lineTo(62, 0);
  c.quadraticCurveTo(-10, 56, -82, 0);
  paint(c, fill, 9);
  c.beginPath();
  c.arc(-46, -6, 8, 0, 7);
  c.fillStyle = INK;
  c.fill();
  for (const q of [-14, 14, 40]) stroke(c, [[q, -22], [q + 9, 0], [q, 22]], INK, 7);
  c.restore();
}

/** A limb: patterned across, from root to tip. `lead` and `trail` are its two edges, in step. */
function limb(c: Ctx, lead: P[], trail: P[], tones: string[], marks: string[], vein: string) {
  const L = lead.map(([x, y]) => X(x, y)), R = trail.map(([x, y]) => X(x, y)), n = tones.length;
  const at = (k: number, s: number): P => {
    const a = along(L, k), b = along(R, k);
    return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
  };
  for (let i = 0; i < n; i++) {
    const quad = (k0: number, k1: number, s0: number, s1: number) => [0, 1, 2, 3, 4].map((q) => at(k0 + ((k1 - k0) * q) / 4, s0)).concat([4, 3, 2, 1, 0].map((q) => at(k0 + ((k1 - k0) * q) / 4, s1)));
    const k0 = i / n, k1 = (i + 1) / n;
    poly(c, quad(k0, k1, -0.12, 1.12));
    paint(c, tones[i], 9);
    if (i % 2) {
      for (let j = 0; j < 3; j++) {
        poly(c, [at(k0 + 0.12 / n, 0.08 + j * 0.3), at(k0 + 0.12 / n, 0.32 + j * 0.3), at(k1 - 0.14 / n, 0.2 + j * 0.3)]);
        paint(c, marks[i % marks.length], 0);
      }
    } else {
      poly(c, [at(k0 + 0.2 / n, 0.5), at((k0 + k1) / 2, 0.16), at(k1 - 0.2 / n, 0.5), at((k0 + k1) / 2, 0.84)]);
      paint(c, marks[i % marks.length], 7);
    }
  }
  stroke(c, Array.from({ length: 21 }, (_, i) => at(i / 20, 0.02)), vein, 13);
}

/** A comber: a big curl of water breaking over to one side (`k` < 0 for left), with foam along its lip. */
function comber(c: Ctx, [x, y]: P, k: number, tall: number, fill: string, inner: string) {
  c.save();
  c.translate(x, y);
  c.scale(k, Math.abs(k) * tall);
  c.beginPath();
  c.moveTo(-420, 420);
  c.bezierCurveTo(-330, 60, -170, -190, 70, -200);
  c.bezierCurveTo(230, -200, 320, -90, 290, 30);
  c.bezierCurveTo(250, -50, 160, -70, 110, -10);
  c.bezierCurveTo(40, 80, 90, 260, 260, 420);
  c.closePath();
  paint(c, fill, 11);
  // Lines of the water drawn up its back.
  c.lineCap = 'round';
  for (const [i, tone] of [CREAM, inner, CREAM].entries()) {
    c.beginPath();
    c.moveTo(-300 + i * 105, 400);
    c.bezierCurveTo(-230 + i * 90, 130, -120 + i * 60, -60 + i * 34, 40 + i * 14, -105 + i * 36);
    c.strokeStyle = tone;
    c.lineWidth = 24 - i * 4;
    c.stroke();
  }
  // Foam: a scalloped lip.
  for (const [fx, fy, r] of [[-60, -178, 44], [20, -206, 52], [110, -206, 56], [200, -172, 56], [268, -104, 50], [296, -20, 40]]) {
    c.beginPath();
    c.arc(fx, fy, r, 0, 7);
    paint(c, CREAM, 9);
  }
  c.beginPath();
  c.moveTo(-70, -165);
  c.bezierCurveTo(60, -205, 230, -170, 282, -30);
  c.strokeStyle = CREAM;
  c.lineWidth = 58;
  c.stroke();
  c.strokeStyle = SKY;
  c.lineWidth = 12;
  c.stroke();
  c.restore();
}

/** A great wave breaking: `over` runs up its back and over to the tip of its lip, `under` up its hollow to the same place. */
function breaker(c: Ctx, over: P[], under: P[]) {
  const at = (t: number, s: number): P => {
    const a = along(over, t), b = along(under, t);
    return X(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s);
  };
  const line = (s: number, t0: number, t1: number) => Array.from({ length: 41 }, (_, i) => at(t0 + ((t1 - t0) * i) / 40, s));
  poly(c, [...line(0, 0, 1), ...line(1, 0, 1).reverse()]);
  paint(c, SKY, 12);
  // Water drawn up its face and over, each streak keeping its place between back and hollow.
  poly(c, [...line(0.62, 0, 0.96), ...line(1, 0, 0.96).reverse()]);
  paint(c, TEAL, 0);
  stroke(c, line(0.3, 0.04, 0.62), CREAM, 22);
  stroke(c, line(0.45, 0.02, 0.86), TEAL, 18);
  stroke(c, line(0.62, 0, 0.95), INK, 9);
  stroke(c, line(0.76, 0.05, 0.9), SKY, 18);
  // Foam, scalloped along the lip.
  const foam: P[] = [];
  for (let i = 0; i <= 9; i++) foam.push(at(0.36 + i * 0.066, 0.1));
  foam.forEach((p, i) => {
    c.beginPath();
    c.arc(...p, 46 + 10 * Math.sin((i / 9) * Math.PI) + (i % 2) * 8, 0, 7);
    paint(c, CREAM, 9);
  });
  stroke(c, line(0.03, 0.36, 0.96), CREAM, 70);
}

/** The sea it comes out of. */
function sea(c: Ctx, W: number, H: number) {
  c.fillStyle = TEAL;
  c.fillRect(0, 0, W, H);
  // Swells behind, close under its belly.
  c.save();
  c.translate(0, 200);
  wave(c, H - 1130, 80, 9, 40, SKY, CREAM, W);
  wave(c, H - 980, 90, 7, 150, TEAL, CREAM, W);
  wave(c, H - 790, 84, 8, 20, SKY, TEAL, W);
  wave(c, H - 610, 84, 7, 210, DEEP, SKY, W);
  c.restore();
  // Smaller combers between the two great ones.
  comber(c, X(1.62, 0.12), 0.72, 1.1, TEAL, OCHRE);
  comber(c, X(0.86, 0.0), -0.66, 1, DEEP, SKY);
  comber(c, X(1.2, -0.08), 0.55, 0.9, SKY, DEEP);
  // The nearest swell, along the foot.
  c.save();
  c.translate(0, 200);
  wave(c, H - 330, 62, 11, 70, TEAL, CREAM, W);
  c.restore();
  c.fillStyle = DEEP;
  c.fillRect(0, H - 60, W, 60);
  fish(c, X(0.68, -0.105), 0.62, OCHRE);
  fish(c, X(1.42, -0.145), -0.6, RED);
  fish(c, X(1.86, -0.1), 0.62, CREAM);
  // The two it throws up as it breaks out. The sawn edge follows them, over the lip and in under it.
  breaker(c, [[1.72, -0.24], [1.84, 0.05], [1.98, 0.3], [2.12, 0.45], [2.36, 0.51], [2.5, 0.485], [2.6, 0.425], [2.66, 0.32], [2.64, 0.21], [2.57, 0.14]],
    [[2.24, -0.24], [2.24, -0.03], [2.3, 0.02], [2.305, 0.12], [2.345, 0.21], [2.42, 0.262], [2.5, 0.26], [2.555, 0.215], [2.565, 0.18], [2.57, 0.14]]);
  breaker(c, [[0.74, -0.24], [0.66, 0.0], [0.56, 0.15], [0.46, 0.23], [0.36, 0.25], [0.24, 0.266], [0.13, 0.252], [0.05, 0.2], [0.012, 0.11], [0.055, 0.015]],
    [[0.42, -0.24], [0.4, -0.1], [0.28, -0.03], [0.235, 0.02], [0.205, 0.085], [0.17, 0.105], [0.145, 0.11], [0.085, 0.08], [0.065, 0.05], [0.055, 0.015]]);
  // Spray.
  for (const [x, y, r] of [[0.6, 0.2, 17], [0.7, 0.13, 11], [0.24, 0.27, 14], [1.42, 0.24, 15], [1.5, 0.17, 10], [1.94, 0.36, 16], [2.02, 0.28, 11], [2.3, 0.37, 13], [1.74, 0.31, 12]]) {
    c.beginPath();
    c.arc(...X(x, y), r, 0, 7);
    paint(c, CREAM, 6);
  }
}

/** 3840 by 2163 units. */
export function drawWhale(c: Ctx, W: number, H: number, wood: HTMLCanvasElement) {
  const ring = (line: P2[]) => {
    const e = line.map(([x, y]): P => [x * UNITS, H0 - y * UNITS]);
    return [...e, e[0], e[1]];
  };
  sea(c, W, H);
  const whale = ring(WHALE), edge = ring(LEAP);
  c.save();
  poly(c, whale);
  c.clip();
  body(c, W, H);
  // Flukes: one red, one ochre, meeting at a dark seam.
  limb(c, [[2.13, 1.0], [2.09, 1.16], [2.05, 1.28], [2.0, 1.36]], [[2.4, 1.03], [2.42, 1.19], [2.33, 1.3], [2.1, 1.37]], [RED, CREAM, RED, OCHRE], [CREAM, INK, OCHRE], INK);
  limb(c, [[2.32, 0.82], [2.52, 0.76], [2.68, 0.73], [2.8, 0.71]], [[2.38, 1.06], [2.6, 1.06], [2.73, 0.95], [2.8, 0.76]], [OCHRE, SKY, OCHRE, RED], [INK, RED, CREAM], INK);
  poly(c, [X(2.12, 1.01), X(2.33, 0.82), X(2.42, 1.06)]);
  paint(c, INK, 10);
  poly(c, [X(2.2, 0.99), X(2.32, 0.89), X(2.36, 1.02)]);
  paint(c, CREAM, 0);
  // The fin, over the belly.
  limb(c, [[0.8, 0.27], [0.94, 0.12], [1.12, 0.03], [1.28, 0.0], [1.37, 0.02]], [[1.2, 0.35], [1.22, 0.27], [1.27, 0.19], [1.34, 0.13], [1.4, 0.08]], [TEAL, OCHRE, TEAL, RED, CREAM], [CREAM, INK, OCHRE], INK);
  const root = Array.from({ length: 21 }, (_, i) => X(0.77 + 0.46 * (i / 20), 0.265 + 0.07 * (i / 20) + 0.075 * Math.sin((i / 20) * Math.PI)));
  stroke(c, root, INK, 28);
  stroke(c, root, OCHRE, 11);

  stroke(c, whale, CREAM, 56);
  c.restore();
  stroke(c, whale, INK, 20);
  // The sawn edge, in cream and ink, so an edge piece looks like one.
  stroke(c, edge, INK, 78);
  stroke(c, edge, CREAM, 60);
  stroke(c, edge, INK, 24);
  weather(c, W, H, wood, 1700);
}
