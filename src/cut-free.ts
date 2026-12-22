import { area, convexParts, signedDistance, simplified, trace, type Knob, type P2, type PieceCut } from './cut';
import { between, rng } from './rng';

/**
 * Sawing up a shape that isn't a rectangle. Centers are scattered inside it and nudged apart, each piece is the wood
 * nearest its own center, and the seams between them get tabs wherever there's room for one. No two pieces are alike,
 * and none has a square corner to go by.
 */
interface Corner {
  p: P2;
  /** What the side starting here runs along: another piece, or -1 for the shape's own edge. */
  along: number;
}

const inside = (poly: P2[], x: number, y: number) => signedDistance(poly, x, y) < 0;

function spread(shape: P2[], count: number, r: () => number, rounds: number): P2[] {
  const xs = shape.map((p) => p[0]), ys = shape.map((p) => p[1]);
  const dots: P2[] = [], rough = simplified(shape, 0.004);
  for (let y = Math.min(...ys); y < Math.max(...ys); y += 0.02) for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.02) if (inside(rough, x, y)) dots.push([x, y]);
  let at: P2[] = Array.from({ length: count }, () => dots[Math.floor(r() * dots.length)]);
  for (let k = 0; k < rounds; k++) {
    const sum = at.map(() => [0, 0, 0]);
    for (const [x, y] of dots) {
      let best = 0, d = Infinity;
      at.forEach(([ax, ay], i) => {
        const e = (x - ax) ** 2 + (y - ay) ** 2;
        if (e < d) (d = e), (best = i);
      });
      sum[best][0] += x, sum[best][1] += y, sum[best][2]++;
    }
    at = sum.map(([x, y, n]) => (n ? [x / n, y / n] : dots[Math.floor(r() * dots.length)]));
  }
  return at;
}

/** The part of the shape nearer to center i than to any other. */
function cellOf(shape: P2[], at: P2[], i: number): Corner[] {
  let cell: Corner[] = shape.map((p) => ({ p, along: -1 }));
  at.forEach((q, j) => {
    if (j === i || !cell.length) return;
    const [cx, cy] = at[i], nx = q[0] - cx, ny = q[1] - cy, m = nx * ((cx + q[0]) / 2) + ny * ((cy + q[1]) / 2);
    const side = (p: P2) => nx * p[0] + ny * p[1] - m;
    if (cell.every((c) => side(c.p) <= 0)) return;
    const out: Corner[] = [];
    cell.forEach((a, k) => {
      const b = cell[(k + 1) % cell.length], da = side(a.p), db = side(b.p), t = da / (da - db);
      const cross = (): P2 => [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t];
      if (da <= 0) out.push(a);
      if (da <= 0 && db > 0) out.push({ p: cross(), along: j });
      if (da > 0 && db <= 0) out.push({ p: cross(), along: a.along });
    });
    cell = out;
  });
  return cell;
}

const length = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function centroid(poly: P2[]): P2 {
  let x = 0, y = 0;
  poly.forEach(([ax, ay], i) => {
    const [bx, by] = poly[(i + 1) % poly.length], k = ax * by - bx * ay;
    x += (ax + bx) * k;
    y += (ay + by) * k;
  });
  const a = 6 * area(poly);
  return [x / a, y / a];
}

/** Saw `shape` into `count` pieces. Only edge below `foot` has anything under it to rest on. Null if this seed leaves a piece in two parts, or touching another twice. */
export function cutShape(shape: P2[], count: number, seed: number, foot = Infinity, rounds = 9): PieceCut[] | null {
  const r = rng(seed);
  const at = spread(shape, count, r, rounds);
  const cells = at.map((_, i) => cellOf(shape, at, i));
  for (const c of cells) {
    const seams = c.map((q) => q.along).filter((j) => j >= 0);
    if (c.length < 3 || new Set(seams).size < seams.length) return null;
    // One stretch of the shape's edge at most: two would mean a sliver joining separate parts.
    if (c.filter((q, k) => q.along < 0 && c[(k + c.length - 1) % c.length].along >= 0).length > 2) return null;
  }
  const flat = cells.map((c) => c.map((q) => q.p));

  // Every seam is made once, by the lower-numbered of its two pieces.
  const seams = new Map<string, { a: P2; b: P2; knob: Knob | null; line: P2[] }>();
  const heads: { x: number; y: number; r: number; into: number }[] = [];
  cells.forEach((c, i) =>
    c.forEach((q, k) => {
      const j = q.along;
      if (j < i) return;
      const a = q.p, b = c[(k + 1) % c.length].p, len = length(a, b);
      let knob: Knob | null = null;
      const first: 1 | -1 = r() < 0.5 ? 1 : -1;
      for (let tries = 0; tries < 24 && !knob && len > 0.1; tries++) {
        const size = 1 - 0.012 * tries, dir = (tries % 2 ? -first : first) as 1 | -1;
        const rx = Math.min(between(r, 0.031, 0.04), len * 0.27) * size, ry = rx * between(r, 0.9, 1);
        const it: Knob = { t: between(r, 0.38, 0.62), dir, neck: rx * between(r, 0.52, 0.66), rx, ry, out: ry * between(r, 1.02, 1.14) };
        // It bulges to the left of a-b for +1, and piece i lies on that side.
        const into = dir > 0 ? i : j, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len;
        const x = a[0] + ux * it.t * len - uy * it.out * dir, y = a[1] + uy * it.t * len + ux * it.out * dir, big = Math.max(rx, ry);
        // Sound wood all round it: clear of the seam's ends, of the far sides of the piece it goes into, and of other tabs there.
        const ends = Math.min(it.t, 1 - it.t) * len > rx * 0.66 + 0.016;
        const others = flat[into].every((p, m) => {
          const n = flat[into][(m + 1) % flat[into].length];
          if (cells[into][m].along === (into === i ? j : i)) return true;
          const ex = n[0] - p[0], ey = n[1] - p[1], s = Math.max(0, Math.min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey || 1)));
          return Math.hypot(x - p[0] - ex * s, y - p[1] - ey * s) > big + 0.02;
        });
        const room = heads.every((h) => h.into !== into || Math.hypot(h.x - x, h.y - y) > h.r + big + 0.022);
        if (!ends || !others || !room) continue;
        knob = it;
        heads.push({ x, y, r: big, into });
      }
      seams.set(`${i},${j}`, { a, b, knob, line: trace(a, b, knob) });
    }),
  );

  return cells.map((c, index) => {
    const center = centroid(flat[index]);
    const local = ([x, y]: P2): P2 => [x - center[0], y - center[1]];
    const outline: P2[] = [], body: P2[] = [], tabs: P2[][] = [];
    for (const { p, along: j } of c) {
      const seam = j < 0 ? null : seams.get(index < j ? `${index},${j}` : `${j},${index}`)!;
      if (!seam) {
        outline.push(local(p));
        body.push(local(p));
        continue;
      }
      const mine = index < j;
      outline.push(...(mine ? seam.line : [...seam.line].reverse()).slice(0, -1).map(local));
      body.push(local(p));
      if (!seam.knob) continue;
      // To collide with, a tab is a block and a socket a notch.
      const { t, dir, rx, ry, out } = seam.knob, reach = out + ry, len = length(seam.a, seam.b);
      const ux = (seam.b[0] - seam.a[0]) / len, uy = (seam.b[1] - seam.a[1]) / len;
      const at = (along: number, up: number) => local([seam.a[0] + ux * (t * len + along) - uy * up * dir, seam.a[1] + uy * (t * len + along) + ux * up * dir]);
      if (dir > 0 === mine) {
        const notch = [at(-rx, 0), at(-rx, reach * 0.72), at(-rx * 0.5, reach), at(rx * 0.5, reach), at(rx, reach * 0.72), at(rx, 0)];
        body.push(...(mine ? notch : notch.reverse()));
      } else {
        const tab = [at(-0.85 * rx, 0), at(-0.85 * rx, 0.95 * reach), at(0.85 * rx, 0.95 * reach), at(0.85 * rx, 0)];
        tabs.push(area(tab) > 0 ? tab : tab.reverse());
      }
    }
    const next = (k: number) => c[(k + 1) % c.length].p;
    return {
      index,
      center,
      outline,
      blocks: [...convexParts(simplified(body, 0.006)), ...tabs],
      neighbors: c.flatMap((q, k) => (q.along >= 0 && length(q.p, next(k)) > 0.03 ? [q.along] : [])),
      // How much of the shape's own edge lies under it, level enough to rest on.
      grounded: c.reduce((s, q, k) => { const dx = next(k)[0] - q.p[0], dy = next(k)[1] - q.p[1]; return s + (q.along < 0 && q.p[1] < foot && dx > 0 && Math.abs(dy) < dx * 1.2 ? dx : 0); }, 0) > 0.07,
    };
  });
}
