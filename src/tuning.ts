/**
 * Every size and feel number in one place. Meters, seconds, radians. The deck is y = 0, the player starts at the
 * origin facing -Z, and the puzzle's open face looks back at them along +Z.
 */
export const PUZZLE = {
  /** Which leaderboard this puzzle's times go on. Change it whenever the cut or the picture changes. */
  id: 'vonu-20',
  cols: 5,
  rows: 4,
  cell: 0.32,
  /** How thick each piece is, which is also how far it has to slide in. */
  thick: 0.1,
  /** The cut is the same for everyone, so times can be compared. Only the scatter on the tables is random. */
  seed: 20,
} as const;

export const BOARD = { w: PUZZLE.cols * PUZZLE.cell, h: PUZZLE.rows * PUZZLE.cell } as const;
export const COUNT = PUZZLE.cols * PUZZLE.rows;

export const FRAME = {
  /** The bottom edge of the opening, and the plane of its mouth. */
  sill: 0.52,
  front: -1.15,
  beam: 0.13,
} as const;

export const TABLE = { inner: 0.76, depth: 0.96, length: 1.72, z: 0.18, top: 0.72 } as const;
export const DECK = { x: 2.35, back: -2.05, front: 1.95, ground: -0.95 } as const;

export const FEEL = {
  /** Your hand picks up a piece whose surface is within this of the palm. */
  grabReach: 0.075,
  /** Touching: a fingertip or the palm this close to a piece (starts the clock). */
  touch: 0.012,
  /** How far a held piece trails the hand: heavy in one hand, steadier in two. */
  lagOne: 0.075,
  lagTwo: 0.035,
  maxSpeed: 5,
  maxSpin: 12,
  /** The grip tears loose when the piece is stuck this far behind the hand. */
  tear: 0.42,
  mass: 6,

  /** Lined up well enough for the opening to take the piece: off-center, tilt, and gap in front of the mouth. */
  fitOffset: 0.055,
  fitAngle: 0.34,
  fitGap: 0.05,
  /** Seconds for the piece to square itself up once the opening has it. */
  square: 0.05,
  /** Fastest it slides, and how it trails the push. */
  slideSpeed: 0.9,
  slideLag: 0.045,
  /** The last bit pulls itself home. */
  snap: 0.022,
  /** Pull it back out this far and it comes free. */
  freeAt: 0.035,
  /** Let go shallower than this and it tips back out; deeper, and it glides home. */
  hangs: 0.035,
} as const;
