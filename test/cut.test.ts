import { describe, expect, it } from 'vitest';
import { area, blocks, cutBoard, signedDistance, type P2 } from '../src/cut';
import { BOARD, COUNT, PUZZLE } from '../src/tuning';

const pieces = cutBoard();
const hit = (a: P2, b: P2, c: P2, d: P2) => {
  const o = (p: P2, q: P2, r: P2) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};

describe('the cut', () => {
  it('has between 15 and 25 pieces', () => {
    expect(pieces).toHaveLength(COUNT);
    expect(COUNT).toBeGreaterThanOrEqual(15);
    expect(COUNT).toBeLessThanOrEqual(25);
  });

  it('covers the whole board with nothing left over', () => {
    expect(pieces.reduce((s, p) => s + area(p.outline), 0)).toBeCloseTo(BOARD.w * BOARD.h, 6);
    for (const p of pieces) expect(area(p.outline)).toBeGreaterThan(0);
  });

  it('never crosses its own outline, and leaves sound wood between sockets', () => {
    for (const p of pieces) {
      const o = p.outline, n = o.length;
      for (let i = 0; i < n; i++)
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          expect(hit(o[i], o[(i + 1) % n], o[j], o[(j + 1) % n])).toBe(false);
        }
      expect(signedDistance(o, 0, 0)).toBeLessThan(-0.05);
    }
  });

  it('gives neighbors opposite sides: every tab has its socket', () => {
    const at = (c: number, r: number) => pieces[r * PUZZLE.cols + c];
    for (const p of pieces) {
      if (p.col + 1 < PUZZLE.cols) expect(p.sides.right.bulge).toBe(-at(p.col + 1, p.row).sides.left.bulge);
      else expect(p.sides.right.bulge).toBe(0);
      if (p.row + 1 < PUZZLE.rows) expect(p.sides.top.bulge).toBe(-at(p.col, p.row + 1).sides.bottom.bulge);
      else expect(p.sides.top.bulge).toBe(0);
    }
  });

  it('has a collision shape that stays on the wood', () => {
    for (const p of pieces) {
      const bs = blocks(p);
      expect(bs.length).toBeGreaterThan(0);
      let sum = 0;
      for (const b of bs) {
        sum += area(b);
        const cx = b.reduce((s, q) => s + q[0], 0) / 4, cy = b.reduce((s, q) => s + q[1], 0) / 4;
        expect(signedDistance(p.outline, cx, cy)).toBeLessThan(0);
      }
      expect(sum / area(p.outline)).toBeGreaterThan(0.85);
      expect(sum / area(p.outline)).toBeLessThan(1.08);
    }
  });
});
