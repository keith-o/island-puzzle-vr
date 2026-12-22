import type { P2 } from './cut';

/**
 * The third puzzle's outline: a humpback going over the top of its leap, nose down to the left and flukes up behind it.
 * Meters from the bottom left of the space it fills. The cut and the picture are both laid out from these lines.
 */
export const WHALE_SIZE = { w: 3, h: 1.45 } as const;

/** Counterclockwise from the nose. A third value of 1 marks a sharp corner; everywhere else the line runs smoothly. */
const LINE: [number, number, 1?][] = [
  [0.02, 0.62], [0.09, 0.44], [0.3, 0.32], [0.58, 0.26], [0.82, 0.25, 1],
  // The long fin, swept back.
  [0.94, 0.12], [1.12, 0.03], [1.32, 0.01], [1.38, 0.09], [1.27, 0.19], [1.2, 0.32, 1],
  [1.5, 0.35], [1.8, 0.42], [2.06, 0.55], [2.22, 0.7], [2.33, 0.83, 1],
  // Flukes.
  [2.54, 0.76], [2.78, 0.72, 1], [2.74, 0.92], [2.58, 1.04], [2.4, 1.05, 1],
  [2.41, 1.21], [2.26, 1.32], [2.03, 1.34, 1], [2.08, 1.19], [2.13, 1.02, 1],
  // Along the back, over its little dorsal fin.
  [1.98, 0.92], [1.82, 0.93], [1.75, 1.05, 1], [1.5, 1.09], [1.15, 1.17], [0.78, 1.17], [0.44, 1.05], [0.16, 0.86],
];

/** A smooth line through the points, stopping short at the corners. */
function smooth(line: typeof LINE, scale: number, step = 0.02): P2[] {
  const n = line.length, out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const b = line[i], c = line[(i + 1) % n];
    const a = b[2] ? b : line[(i + n - 1) % n], d = c[2] ? c : line[(i + 2) % n];
    const steps = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const at = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
      out.push([at(0) * scale, at(1) * scale]);
    }
  }
  return out;
}

export const WHALE: P2[] = smooth(LINE, 1.07);
