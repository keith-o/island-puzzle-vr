/**
 * The sizes and feel numbers that every puzzle shares. Meters, seconds, radians. The deck is y = 0, the player starts at the
 * origin facing -Z, and the puzzle's open face looks back at them along +Z.
 */
/** How thick each piece is, which is also how far it has to slide in. */
export const THICK = 0.1;

/** The plane of the frame's mouth, and how stout its timbers are. */
export const FRAME = { front: -1.15, beam: 0.13 } as const;
/** How deep the cradle under a free-standing puzzle is, front to back. */
export const CRADLE_DEPTH = 0.24;

/** The platform, but for its width, which goes with the puzzle (levels.ts). */
export const DECK = { back: -2.05, front: 1.95, ground: -0.95 } as const;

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
  /** With no backboard, how far past home it can be pushed and still be caught. */
  beyond: 0.14,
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
