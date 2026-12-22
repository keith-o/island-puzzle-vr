import { drawCanoe } from './canoe';
import { UNITS, type Ctx } from './kit';
import { drawTurtle } from './turtle';
import { drawWhale } from './whale';

type Picture = (c: Ctx, W: number, H: number, wood: HTMLCanvasElement) => void;

/** Each puzzle's picture, by its id. */
const PICTURES: Record<string, Picture> = { 'vonu-20': drawTurtle, 'canoe-32': drawCanoe, 'breach-36': drawWhale };

/** Paint a puzzle's picture into the top left w by h of a canvas, over wood. `size` is the puzzle's, in meters. */
export function drawArt(c: Ctx, id: string, size: { w: number }, w: number, h: number, wood: HTMLCanvasElement) {
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  const W = size.w * UNITS;
  c.scale(w / W, w / W);
  PICTURES[id](c, W, (h * W) / w, wood);
  c.restore();
}
