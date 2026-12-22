import { cutGrid, type P2, type PieceCut } from './cut';
import { cutShape } from './cut-free';
import { WHALE, WHALE_SIZE } from './whale';

/**
 * The puzzles, easiest first. Each has its own frame and its own size of platform to go round it. Meters; x is to the
 * right of the middle.
 */
export interface Level {
  /** Which leaderboard its times go on. Change it whenever the cut or the picture changes. */
  id: string;
  /** What players see. It doesn't say what the picture is: finding out is part of the fun. */
  name: string;
  /** A line about it, for the web page. */
  about: string;
  count: number;
  /** The space the finished puzzle fills. */
  size: { w: number; h: number };
  /** Roughly how big a piece is. */
  cell: number;
  /** The opening, if it isn't simply the whole rectangle. */
  hole: P2[] | null;
  /** The bottom of the puzzle, above the deck. */
  sill: number;
  /** What's sawn away is the same for everyone, so times can be compared. Only the scatter on the tables is random. */
  cut(): PieceCut[];
  table: { inner: number; depth: number; length: number; z: number; top: number };
  /** Half the platform's width. */
  deck: number;
  /** Where the timer's post and the notice board stand. */
  timer: number;
  notice: { x: number; yaw: number };
}

/** Wood left round an opening that isn't a rectangle. */
export const MARGIN = 0.12;
/** The space between the frame's two uprights. */
export const span = (l: Level) => l.size.w + (l.hole ? 2 * MARGIN : 0);

const CELL = 0.32;
const grid = (cols: number, rows: number, seed: number) => ({
  count: cols * rows,
  size: { w: cols * CELL, h: rows * CELL },
  cell: CELL,
  hole: null,
  sill: 0.52,
  cut: () => cutGrid({ cols, rows, cell: CELL, seed }),
});
/** For the wide ones: longer tables, set back so there's room to walk along in front of the frame. */
const WIDE = { inner: 0.85, depth: 0.96, length: 2.1, z: 0.72, top: 0.72 };

export const LEVELS: readonly Level[] = [
  {
    id: 'vonu-20', name: 'Puzzle 1', ...grid(5, 4, 20),
    about: 'Twenty heavy wooden pieces, one upright frame.',
    table: { inner: 0.76, depth: 0.96, length: 1.72, z: 0.18, top: 0.72 },
    deck: 2.35, timer: 1.33, notice: { x: -1.62, yaw: 0.72 },
  },
  {
    id: 'canoe-32', name: 'Puzzle 2', ...grid(8, 4, 32),
    about: 'Thirty-two pieces in a frame too wide to reach across.',
    table: WIDE,
    deck: 2.85, timer: 1.81, notice: { x: -2.1, yaw: 0.85 },
  },
  {
    id: 'whale-36', name: 'Puzzle 3',
    about: 'Thirty-six pieces, no two alike, and no square corners to start from.',
    count: 36, size: WHALE_SIZE, cell: 0.25, hole: WHALE, sill: 0.42,
    cut: () => cutShape(WHALE, 36, 31)!,
    table: WIDE,
    deck: 3.2, timer: 2.15, notice: { x: -2.44, yaw: 0.92 },
  },
];
