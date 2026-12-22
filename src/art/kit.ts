import { between, rng } from '../rng';

/**
 * What the pictures have in common: a few flat colors with dark carved lines, waves, and the wood showing through. All
 * are laid out at 1280 units to the meter, so a line is as thick on one puzzle as on another.
 */
export const UNITS = 1280;
export const INK = '#21140d', CREAM = '#f1dfb6', OCHRE = '#dd9430', RED = '#b33a20', TEAL = '#14707a', DEEP = '#0c4652', LEAF = '#5b8a3a', FOREST = '#2f5a35', SAND = '#e7c27d', SKY = '#79b9b0';

export type Ctx = CanvasRenderingContext2D;

export const poly = (c: Ctx, pts: [number, number][]) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};
export const paint = (c: Ctx, fill: string, line = 9) => {
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = INK;
    c.lineWidth = line;
    c.stroke();
  }
};

export function wave(c: Ctx, y: number, amp: number, n: number, shift: number, fill: string, foam: string, w: number) {
  const step = w / n;
  c.beginPath();
  c.moveTo(-100, 2100);
  for (let i = -2; i <= n + 1; i++) {
    const x = i * step + shift;
    c.lineTo(x, y + amp * 0.55);
    c.bezierCurveTo(x + step * 0.35, y + amp * 0.5, x + step * 0.42, y - amp * 0.8, x + step * 0.82, y - amp * 0.55);
    c.bezierCurveTo(x + step * 1.06, y - amp * 0.4, x + step * 1.0, y + amp * 0.22, x + step * 0.8, y + amp * 0.06);
    c.bezierCurveTo(x + step * 0.74, y + amp * 0.35, x + step * 0.86, y + amp * 0.55, x + step, y + amp * 0.55);
  }
  c.lineTo(w + 100, 2100);
  c.closePath();
  paint(c, fill, 10);
  for (let i = -2; i <= n + 1; i++) {
    const x = i * step + shift;
    c.beginPath();
    c.moveTo(x + step * 0.2, y + amp * 0.75);
    c.bezierCurveTo(x + step * 0.45, y + amp * 0.55, x + step * 0.5, y - amp * 0.3, x + step * 0.78, y - amp * 0.3);
    c.strokeStyle = foam;
    c.lineWidth = amp * 0.13;
    c.lineCap = 'round';
    c.stroke();
  }
}

/** The wood under the paint: grain through every color, and paint worn off in flecks along it. */
export function weather(c: Ctx, W: number, H: number, wood: HTMLCanvasElement, flecks = 900) {
  c.globalCompositeOperation = 'multiply';
  for (let y = 0; y < H; y += 768) for (let x = 0; x < W; x += 1024) c.drawImage(wood, x, y, 1024, 768);
  c.globalCompositeOperation = 'source-over';
  const r = rng(77);
  for (let i = 0; i < flecks; i++) {
    c.fillStyle = `rgba(214, 170, 112, ${between(r, 0.2, 0.75)})`;
    c.fillRect(r() * W, r() * H, between(r, 6, 60), between(r, 1, 3.5));
  }
}
