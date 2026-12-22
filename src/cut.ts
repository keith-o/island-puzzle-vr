import { ShapeUtils, Vector2 } from 'three';
import { between, rng } from './rng';

/**
 * How a board is sawn up: here into a grid, and in cut-free.ts into any shape at all. Every shared edge is made once and used by both neighbors (one of them reversed), so the
 * pieces always meet exactly. Coordinates are in meters; a piece's own outline is centered on its cell.
 */
export type P2 = [number, number];
export type Side = 'bottom' | 'right' | 'top' | 'left';

export interface Knob {
  /** Where along the edge (0..1), which way it bulges (+1: left of the edge's direction). */
  t: number;
  dir: 1 | -1;
  neck: number; // half width of the neck
  rx: number; // the head, along the edge and out from it
  ry: number;
  out: number; // the head's center, out from the edge
}

interface Edge {
  a: P2;
  b: P2;
  knob: Knob | null;
  line: P2[]; // from a to b, both included
}

/** A side of a piece as its collision shape needs it. `bulge`: +1 a tab, -1 a socket, 0 the board's straight edge. */
export interface SideShape {
  bulge: -1 | 0 | 1;
  t: number;
  half: number;
  reach: number;
}

/** What the game needs to know of a piece, however it was cut. */
export interface PieceCut {
  index: number;
  /** Its middle on the board, from the board's bottom left corner. */
  center: P2;
  /** Counterclockwise, seen from the front. */
  outline: P2[];
  /** Its collision shape: convex outlines, to be given the piece's thickness. */
  blocks: P2[][];
  /** The pieces it's joined to. */
  neighbors: number[];
  /** Whether the edge of the opening holds it up from below. */
  grounded: boolean;
}

export interface GridPiece extends PieceCut {
  col: number;
  row: number; // 0 at the bottom
  /** The cell's corners without tabs: bottom left, bottom right, top right, top left. */
  corners: [P2, P2, P2, P2];
  sides: Record<Side, SideShape>;
}

export interface Grid {
  cols: number;
  rows: number;
  cell: number;
  seed: number;
}

export function trace(a: P2, b: P2, knob: Knob | null): P2[] {
  if (!knob) return [a, b];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len;
  const at = (along: number, out: number): P2 => [
    a[0] + ux * along - uy * out * knob.dir,
    a[1] + uy * along + ux * out * knob.dir,
  ];
  const mid = knob.t * len;
  const { neck, rx, ry, out } = knob;
  // Where the head's ellipse is as narrow as the neck: that's where they join.
  const join = Math.asin(neck / rx);
  const joinOut = out - ry * Math.cos(join);
  const pts: P2[] = [a];
  // A small rounded shoulder into the neck, as a jigsaw blade leaves.
  const shoulder = Math.min(0.012, joinOut * 0.8);
  for (let i = 0; i <= 3; i++) {
    const q = (i / 3) * (Math.PI / 2);
    pts.push(at(mid - neck - shoulder + shoulder * Math.sin(q), shoulder * (1 - Math.cos(q))));
  }
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const q = join + ((2 * Math.PI - 2 * join) * i) / steps;
    pts.push(at(mid - rx * Math.sin(q), out - ry * Math.cos(q)));
  }
  for (let i = 3; i >= 0; i--) {
    const q = (i / 3) * (Math.PI / 2);
    pts.push(at(mid + neck + shoulder - shoulder * Math.sin(q), shoulder * (1 - Math.cos(q))));
  }
  pts.push(b);
  return pts;
}

export function cutGrid({ cols, rows, cell, seed }: Grid): GridPiece[] {
  const r = rng(seed);
  const wobble = 0.013;
  const corner: P2[][] = [];
  for (let y = 0; y <= rows; y++) {
    corner.push([]);
    for (let x = 0; x <= cols; x++) {
      const px = x * cell + (x > 0 && x < cols ? between(r, -wobble, wobble) : 0);
      const py = y * cell + (y > 0 && y < rows ? between(r, -wobble, wobble) : 0);
      corner[y].push([px, py]);
    }
  }
  const knob = (): Knob => {
    const rx = between(r, 0.035, 0.047);
    const ry = between(r, 0.034, 0.043);
    const neck = rx * between(r, 0.5, 0.66);
    return { t: between(r, 0.4, 0.6), dir: r() < 0.5 ? 1 : -1, neck, rx, ry, out: ry * between(r, 1.02, 1.14) };
  };
  const edge = (a: P2, b: P2, inner: boolean): Edge => {
    const k = inner ? knob() : null;
    return { a, b, knob: k, line: trace(a, b, k) };
  };
  // Horizontal edges run left to right, vertical ones bottom to top.
  const across: Edge[][] = [];
  for (let y = 0; y <= rows; y++) across.push(Array.from({ length: cols }, (_, x) => edge(corner[y][x], corner[y][x + 1], y > 0 && y < rows)));
  const up: Edge[][] = [];
  for (let y = 0; y < rows; y++) up.push(Array.from({ length: cols + 1 }, (_, x) => edge(corner[y][x], corner[y + 1][x], x > 0 && x < cols)));

  /** `outward`: which way out of this piece is, as the knob's `dir` counts it. */
  const side = (e: Edge, outward: 1 | -1): SideShape =>
    e.knob
      ? { bulge: e.knob.dir === outward ? 1 : -1, t: e.knob.t, half: e.knob.rx, reach: e.knob.out + e.knob.ry }
      : { bulge: 0, t: 0.5, half: 0, reach: 0 };

  const pieces: GridPiece[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const bottom = across[row][col], top = across[row + 1][col];
      const left = up[row][col], right = up[row][col + 1];
      const loop = [
        ...bottom.line.slice(0, -1),
        ...right.line.slice(0, -1),
        ...[...top.line].reverse().slice(0, -1),
        ...[...left.line].reverse().slice(0, -1),
      ];
      const center: P2 = [(col + 0.5) * cell, (row + 0.5) * cell];
      const local = ([x, y]: P2): P2 => [x - center[0], y - center[1]];
      const index = row * cols + col;
      const piece: GridPiece = {
        index,
        col,
        row,
        center,
        outline: loop.map(local),
        corners: [local(corner[row][col]), local(corner[row][col + 1]), local(corner[row + 1][col + 1]), local(corner[row + 1][col])],
        sides: { bottom: side(bottom, -1), top: side(top, 1), left: side(left, 1), right: side(right, -1) },
        blocks: [],
        neighbors: [col > 0 && index - 1, col + 1 < cols && index + 1, row > 0 && index - cols, row + 1 < rows && index + cols].filter((n) => n !== false),
        grounded: row === 0,
      };
      piece.blocks = gridBlocks(piece, cell);
      pieces.push(piece);
    }
  }
  return pieces;
}

export function area(poly: P2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

/** Distance from a point to the outline, negative inside it. */
export function signedDistance(poly: P2[], x: number, y: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i];
    const ex = bx - ax, ey = by - ay;
    const k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    best = Math.min(best, Math.hypot(x - ax - ex * k, y - ay - ey * k));
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside ? -best : best;
}

/**
 * A grid piece's collision shape, with real gaps where the sockets are. Laid out on the cell as a unit square and bent
 * to its true corners.
 */
function gridBlocks(p: GridPiece, cell: number): P2[][] {
  const [bl, br, tr, tl] = p.corners;
  const warp = (u: number, v: number): P2 => [
    (1 - v) * ((1 - u) * bl[0] + u * br[0]) + v * ((1 - u) * tl[0] + u * tr[0]),
    (1 - v) * ((1 - u) * bl[1] + u * br[1]) + v * ((1 - u) * tl[1] + u * tr[1]),
  ];
  const out: P2[][] = [];
  const add = (u0: number, u1: number, v0: number, v1: number) => {
    if (u1 - u0 > 0.02 && v1 - v0 > 0.02) out.push([warp(u0, v0), warp(u1, v0), warp(u1, v1), warp(u0, v1)]);
  };
  const { bottom, top, left, right } = p.sides;
  const dent = (s: SideShape) => (s.bulge < 0 ? s.reach / cell : 0);
  const b = dent(bottom), t = dent(top), l = dent(left), r = dent(right);
  add(l, 1 - r, b, 1 - t);
  const gap = (s: SideShape): [number, number] => [s.t - s.half / cell, s.t + s.half / cell];
  if (b) add(0, gap(bottom)[0], 0, b), add(gap(bottom)[1], 1, 0, b);
  if (t) add(0, gap(top)[0], 1 - t, 1), add(gap(top)[1], 1, 1 - t, 1);
  if (l) add(0, l, b, gap(left)[0]), add(0, l, gap(left)[1], 1 - t);
  if (r) add(1 - r, 1, b, gap(right)[0]), add(1 - r, 1, gap(right)[1], 1 - t);
  // Tabs: a block a little inside the round head, so two pieces lying side by side don't fight over the corners.
  const tab = (s: SideShape) => ({ g: [s.t - (0.85 * s.half) / cell, s.t + (0.85 * s.half) / cell], d: (0.95 * s.reach) / cell });
  if (bottom.bulge > 0) { const { g, d } = tab(bottom); add(g[0], g[1], -d, 0); }
  if (top.bulge > 0) { const { g, d } = tab(top); add(g[0], g[1], 1, 1 + d); }
  if (left.bulge > 0) { const { g, d } = tab(left); add(-d, 0, g[0], g[1]); }
  if (right.bulge > 0) { const { g, d } = tab(right); add(1, 1 + d, g[0], g[1]); }
  return out;
}

/** Drop the points of a closed outline that a coarser one wouldn't miss, by no more than `slack`. */
export function simplified(poly: P2[], slack: number): P2[] {
  const keep = (from: number, to: number): number[] => {
    const [ax, ay] = poly[from], [bx, by] = poly[to % poly.length];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    let far = 0, at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = Math.abs((poly[i][0] - ax) * (by - ay) - (poly[i][1] - ay) * (bx - ax)) / len;
      if (d > far) (far = d), (at = i);
    }
    return far > slack ? [...keep(from, at), ...keep(at, to)] : [from];
  };
  // Start from two points far apart, so neither end of the walk is arbitrary.
  let half = 0, best = 0;
  poly.forEach(([x, y], i) => {
    const d = Math.hypot(x - poly[0][0], y - poly[0][1]);
    if (d > best) (best = d), (half = i);
  });
  return [...keep(0, half), ...keep(half, poly.length)].map((i) => poly[i]);
}

/** Any outline, holes and all, as few convex ones: cut into triangles, then joined up again wherever that stays convex. */
export function convexParts(outline: P2[], holes: P2[][] = []): P2[][] {
  const all = [outline, ...holes].flat();
  const v = (l: P2[]) => l.map(([x, y]) => new Vector2(x, y));
  const turn = (a: number, b: number, c: number) => (all[b][0] - all[a][0]) * (all[c][1] - all[a][1]) - (all[b][1] - all[a][1]) * (all[c][0] - all[a][0]);
  let parts = ShapeUtils.triangulateShape(v(outline), holes.map(v)).map(([a, b, c]) => (turn(a, b, c) > 0 ? [a, b, c] : [a, c, b]));
  const convex = (l: number[]) => l.every((_, i) => turn(l[i], l[(i + 1) % l.length], l[(i + 2) % l.length]) > -1e-7);
  const join = (p: number[], q: number[]): number[] | null => {
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], j = q.findIndex((x, k) => x === b && q[(k + 1) % q.length] === a);
      if (j < 0) continue;
      const out = [...p.slice(i + 1), ...p.slice(0, i + 1), ...Array.from({ length: q.length - 2 }, (_, k) => q[(j + 2 + k) % q.length])];
      return convex(out) ? out : null;
    }
    return null;
  };
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        const both = join(parts[i], parts[j]);
        if (!both) continue;
        parts[i] = both;
        parts.splice(j--, 1);
        again = true;
      }
  }
  return parts.map((l) => l.map((i) => all[i]));
}
