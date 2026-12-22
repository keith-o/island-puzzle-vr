import { WHALE, WHALE_SIZE } from '../whale';
import { CREAM, DEEP, INK, OCHRE, RED, SAND, SKY, TEAL, LEAF, UNITS, paint, poly, weather, type Ctx } from './kit';

/**
 * The third picture, an original: the whale itself, its hide printed like barkcloth. The bands run nose to tail along its
 * body, and change pattern on the way, so there's something to go by on every piece, but no border and no horizon.
 */
type P = [number, number];
const S = 1.07 * UNITS, H0 = WHALE_SIZE.h * UNITS;
/** From the outline's own drawing units (see src/whale.ts) to the picture's. */
const X = (x: number, y: number): P => [x * S, H0 - y * S];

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

  // Head: the long mouth, the eye, and the knobs along its snout.
  const mouth = run(0.012, 0.185, (t) => 0.5 - 0.03 * Math.sin((t / 0.185) * 5) - 0.1 * (t / 0.185) ** 4);
  stroke(c, mouth, INK, 34);
  stroke(c, mouth, SAND, 12);
  for (const [t, s, r] of [[0.05, 0.86, 17], [0.075, 0.74, 21], [0.11, 0.9, 20], [0.125, 0.78, 17], [0.16, 0.88, 21], [0.175, 0.74, 17], [0.045, 0.66, 15], [0.1, 0.66, 14]]) {
    c.beginPath();
    c.arc(...M(t, s), r, 0, 7);
    paint(c, r > 18 ? OCHRE : CREAM, 7);
  }
  const [ex, ey] = M(0.152, 0.6);
  for (const [r, f, line] of [[52, OCHRE, 9], [34, CREAM, 7], [19, INK, 0]] as const) {
    c.beginPath();
    c.ellipse(ex, ey, r * 1.18, r, 0.25, 0, 7);
    paint(c, f, line);
  }
  c.beginPath();
  c.arc(ex - 7, ey - 7, 6, 0, 7);
  c.fillStyle = CREAM;
  c.fill();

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

/** 3840 by 1856 units. */
export function drawWhale(c: Ctx, W: number, H: number, wood: HTMLCanvasElement) {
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

  // Its outline, in cream and ink, so an edge piece looks like one.
  const edge = WHALE.map(([x, y]): P => [x * UNITS, H0 - y * UNITS]);
  edge.push(edge[0], edge[1]);
  stroke(c, edge, INK, 78);
  stroke(c, edge, CREAM, 60);
  stroke(c, edge, INK, 24);
  weather(c, W, H, wood, 1500);
}

/** The timber round it, painted: planks, with the night above and the sea below. `pad` is the wood beyond the picture. */
export function drawWall(c: Ctx, w: number, h: number, wood: HTMLCanvasElement, pad: number) {
  const W = (WHALE_SIZE.w + 2 * pad) * UNITS, H = (WHALE_SIZE.h + 2 * pad) * UNITS, off = pad * UNITS;
  c.save();
  c.scale(w / W, h / H);
  const planks = 8, tall = H / planks, tones = ['#a5815a', '#957250', '#ab8860', '#9b7853', '#8f6d4b'];
  for (let i = 0; i < planks; i++) {
    c.fillStyle = tones[(i * 3) % 5];
    c.fillRect(0, i * tall, W, tall);
  }
  // Stars and birds burned into the upper boards, swells into the lower.
  const burnt = 'rgba(52, 28, 12, 0.62)';
  c.fillStyle = burnt;
  for (const [x, y, r, n] of [[250, 210, 58, 8], [520, 420, 30, 4], [150, 560, 34, 5], [700, 160, 32, 5], [2660, 200, 34, 4], [2480, 380, 0, 4], [3890, 260, 60, 8], [3560, 150, 30, 5], [3930, 620, 32, 4], [3700, 1010, 30, 5]]) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / n) * Math.PI - Math.PI / 2, k = i % 2 ? r * 0.36 : r;
      c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    c.fill();
  }
  c.strokeStyle = burnt;
  c.lineWidth = 15;
  c.lineCap = 'round';
  for (const [y, shift] of [[H - 250, 0], [H - 165, 90], [H - 80, 30]])
    for (let i = -1; i < W / 230 + 1; i++) {
      const x = i * 230 + shift;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + 80, y, x + 96, y - 74, x + 172, y - 58);
      c.bezierCurveTo(x + 214, y - 46, x + 196, y - 8, x + 166, y - 24);
      c.stroke();
    }
  // A worn painted line follows the opening.
  const edge = WHALE.map(([x, y]): P => [off + x * UNITS, H - off - y * UNITS]);
  edge.push(edge[0], edge[1]);
  stroke(c, edge, RED, 96);
  stroke(c, edge, CREAM, 62);
  stroke(c, edge, INK, 22);
  for (let i = 1; i < planks; i++) {
    c.fillStyle = 'rgba(24, 12, 6, 0.8)';
    c.fillRect(0, i * tall - 4, W, 8);
    c.fillStyle = 'rgba(255, 226, 176, 0.18)';
    c.fillRect(0, i * tall + 4, W, 5);
  }
  weather(c, W, H, wood, 1700);
  c.restore();
}
