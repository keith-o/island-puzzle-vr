import type { P2 } from './cut';

/**
 * The third puzzle's outline: a humpback going over the top of its leap, nose down to the left and flukes up behind it,
 * out of a heavy sea. It stands free, with no frame round it: only the foot of the sea sits in a cradle.
 * The lines below are in drawing units; SCALE and LIFT take them to meters from the bottom left of the space it fills.
 */
export const WHALE_SIZE = { w: 3, h: 1.69 } as const;
export const SCALE = 1.07, LIFT = 0.22;
type Line = [number, number, 1?][];

/** The whale by itself, for the picture. Counterclockwise from the nose. A third value of 1 marks a sharp corner; everywhere else the line runs smoothly. */
const BODY: Line = [
  [0.02, 0.62], [0.09, 0.44], [0.3, 0.32], [0.58, 0.26], [0.82, 0.25, 1],
  // The long fin, swept back.
  [0.94, 0.12], [1.12, 0.03], [1.32, 0.01], [1.38, 0.09], [1.27, 0.19], [1.2, 0.32, 1],
  [1.5, 0.35], [1.8, 0.42], [2.06, 0.55], [2.22, 0.7], [2.33, 0.83, 1],
  // Flukes.
  [2.54, 0.76], [2.78, 0.72, 1], [2.74, 0.92], [2.58, 1.04], [2.4, 1.05, 1],
  [2.41, 1.21], [2.26, 1.32], [2.03, 1.34, 1], [2.08, 1.19], [2.13, 1.02, 1],
  // Along the back.
  [1.98, 0.925], [1.8, 0.965], [1.5, 1.08], [1.15, 1.17], [0.78, 1.17], [0.44, 1.05], [0.16, 0.86],
];

/** The breaking wave at each side: the hollow under its lip, and the lip as far as it curls over. */
export const RIGHT: Line = [[2.24, -0.03, 1], [2.3, 0.02], [2.305, 0.12], [2.345, 0.21], [2.42, 0.262], [2.5, 0.26], [2.555, 0.215], [2.57, 0.14, 1], [2.64, 0.21], [2.66, 0.32], [2.6, 0.425]];
export const LEFT: Line = [[0.05, 0.2], [0.012, 0.11], [0.055, 0.015, 1], [0.085, 0.08], [0.145, 0.11], [0.205, 0.085], [0.235, 0.02], [0.28, -0.03, 1]];

/** What's sawn out: along the foot, up the waves on the right, over the whale, and down the waves on the left. */
const LINE: Line = [
  [0.42, -0.12, 1], [0.84, -0.195], [1.26, -0.22], [1.68, -0.195], [2.1, -0.12, 1], [2.1, -0.03, 1], [2.24, -0.03, 1],
  ...RIGHT.slice(1), [2.5, 0.485], [2.36, 0.51], [2.2, 0.48], [2.07, 0.445], [1.93, 0.476, 1], [1.99, 0.505],
  ...BODY.slice(BODY.findIndex(([x, y]) => x === 2.06 && y === 0.55)), [0.02, 0.62], [0.09, 0.44], [0.3, 0.32], [0.46, 0.284, 1],
  [0.36, 0.25], [0.24, 0.266], [0.13, 0.252], ...LEFT, [0.42, -0.03, 1],
];

/** A smooth line through the points, stopping short at the corners. */
function smooth(line: Line, step = 0.02): P2[] {
  const n = line.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const b = line[i], c = line[(i + 1) % n];
    const a = b[2] ? b : line[(i + n - 1) % n], d = c[2] ? c : line[(i + 2) % n];
    const steps = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const at = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push([at(0) * SCALE, (at(1) + LIFT) * SCALE]);
    }
  }
  return out;
}

export const WHALE: P2[] = smooth(BODY);
export const LEAP: P2[] = smooth(LINE);

/** Edge lower than this is what rests in the cradle. */
export const FOOT = (LIFT - 0.02) * SCALE;
/** The cradle, from the front: a bowl with a horn at each end, a hair clear of the wood it holds. */
export const CRADLE: P2[] = smooth([
  [0.28, -0.034, 1], [0.28, -0.22, 1], [0.7, -0.325], [1.26, -0.365], [1.82, -0.325], [2.24, -0.22, 1], [2.24, -0.034, 1], [2.104, -0.034, 1], [2.104, -0.124, 1],
  [1.68, -0.199], [1.26, -0.224], [0.84, -0.199], [0.416, -0.124, 1], [0.416, -0.034, 1],
], 0.05);
