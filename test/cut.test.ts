import { describe, expect, it } from 'vitest';
import { area, cutGrid, signedDistance, type P2 } from '../src/cut';
import { LEVELS } from '../src/levels';

const hit = (a: P2, b: P2, c: P2, d: P2) => {
  const o = (p: P2, q: P2, r: P2) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
};

describe.each(LEVELS)('the cut of $id', (level) => {
  const pieces = level.cut();

  it('has as many pieces as it says', () => expect(pieces).toHaveLength(level.count));

  it('covers the whole opening with nothing left over', () => {
    const all = level.free ? area(level.free.outline) : level.size.w * level.size.h;
    expect(pieces.reduce((s, p) => s + area(p.outline), 0)).toBeCloseTo(all, 6);
    for (const p of pieces) expect(area(p.outline)).toBeGreaterThan((all / level.count) * 0.6);
  });

  it('never crosses its own outline, and leaves sound wood between sockets', () => {
    for (const p of pieces) {
      const o = p.outline, n = o.length;
      for (let i = 0; i < n; i++)
        for (let j = i + 2; j < n; j++) {
          if (i === 0 && j === n - 1) continue;
          expect(hit(o[i], o[(i + 1) % n], o[j], o[(j + 1) % n])).toBe(false);
        }
      expect(signedDistance(o, 0, 0)).toBeLessThan(-0.025);
    }
  });

  it('joins pieces both ways, and leaves none that could never be held up', () => {
    for (const p of pieces) for (const n of p.neighbors) expect(pieces[n].neighbors).toContain(p.index);
    const up = new Set(pieces.filter((p) => p.grounded).map((p) => p.index));
    expect(up.size).toBeGreaterThan(3);
    for (const i of up) for (const n of pieces[i].neighbors) up.add(n);
    expect(up.size).toBe(pieces.length);
  });

  it('has a collision shape that stays on the wood', () => {
    for (const p of pieces) {
      let sum = 0;
      for (const b of p.blocks) {
        sum += area(b);
        expect(area(b)).toBeGreaterThan(0);
        const cx = b.reduce((s, q) => s + q[0], 0) / b.length, cy = b.reduce((s, q) => s + q[1], 0) / b.length;
        expect(signedDistance(p.outline, cx, cy)).toBeLessThan(0.002);
      }
      expect(sum / area(p.outline)).toBeGreaterThan(0.85);
      expect(sum / area(p.outline)).toBeLessThan(1.08);
    }
  });
});

describe('the first puzzle', () => {
  it('is cut as it always was, so its times still compare', () => {
    const text = JSON.stringify(LEVELS[0].cut().map((p) => p.outline.map(([x, y]) => [Math.round(x * 1e6), Math.round(y * 1e6)])));
    expect([...text].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 7)).toBe(1716151982);
  });
  it('gives neighbors opposite sides: every tab has its socket', () => {
    const cols = 5, rows = 4, pieces = cutGrid({ cols, rows, cell: 0.32, seed: 20 });
    const at = (c: number, r: number) => pieces[r * cols + c];
    for (const p of pieces) {
      if (p.col + 1 < cols) expect(p.sides.right.bulge).toBe(-at(p.col + 1, p.row).sides.left.bulge);
      else expect(p.sides.right.bulge).toBe(0);
      if (p.row + 1 < rows) expect(p.sides.top.bulge).toBe(-at(p.col, p.row + 1).sides.bottom.bulge);
      else expect(p.sides.top.bulge).toBe(0);
    }
  });
});
