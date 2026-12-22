import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { convexParts, signedDistance, simplified, type PieceCut } from './cut';
import type { Level } from './levels';
import { between, rng, shuffled, type Rng } from './rng';
import { CRADLE_DEPTH, DECK, FEEL, FRAME, THICK } from './tuning';

/**
 * The puzzle itself: heavy wooden pieces as real rigid bodies, hands that hold them, and the upright frame they slide
 * into. No drawing and no sound here (see main.ts for what listens), so all of it runs in the tests.
 *
 * A piece is one of:
 *   loose    a rigid body, lying or falling wherever physics takes it
 *   held     still a rigid body, but driven after the hand(s), so it knocks against the frame, tables and other pieces
 *   sliding  caught by its own opening: it can only travel straight in and out, pushed by the hands
 *   seated   home for good
 */
export type PieceState = 'loose' | 'held' | 'sliding' | 'seated';

/** What the puzzle needs to know of a hand. Positions are in the world. */
export interface GrabHand {
  side: 'left' | 'right';
  connected: boolean;
  /** Middle of the palm, where a held thing sits. */
  palm: THREE.Vector3;
  quat: THREE.Quaternion;
  /** The points that can touch and push: fingertips and the palm. */
  probes: THREE.Vector3[];
  grab: boolean;
  grabDown: boolean;
}

interface Hold {
  hand: GrabHand;
  /** The palm in the piece's frame, taken when it was gripped. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
}

export interface Piece {
  cut: PieceCut;
  body: RAPIER.RigidBody;
  state: PieceState;
  holds: Hold[];
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  /** How far in it has slid: 0 with its back at the mouth, `thick` when home. */
  depth: number;
  slideSpeed: number;
  /** What's left of its misalignment, eased away once the opening has it. */
  off: THREE.Vector3;
  offTurn: THREE.Quaternion;
  /** Hand travel to depth: depth asked for = push0 - (hands' z). */
  push0: number;
  /** Pulled back out past this depth, it's free again. */
  freeAt: number;
  side0: THREE.Vector2;
  radius: number;
  /** Seconds before the opening may take it again, after it was pulled out. */
  wait: number;
  lostFor: number;
  /** Seconds it's been caught on something, far behind the hand. */
  stuck: number;
  /** Seconds it's been lying still in its own place without having been caught. */
  still: number;
  bin: 0 | 1;
}

export interface PuzzleEvents {
  touch?(hand: GrabHand, piece: Piece): void;
  grab?(hand: GrabHand, piece: Piece): void;
  drop?(piece: Piece): void;
  /** The opening has taken it: it's square to its slot and can be pushed in. */
  catch?(piece: Piece): void;
  /** Each frame it moves in its slot; `speed` in m/s. */
  slide?(piece: Piece, speed: number): void;
  seat?(piece: Piece, count: number): void;
  knock?(piece: Piece, speed: number): void;
  complete?(): void;
}

const T = THICK;
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const IDENTITY = new THREE.Quaternion();

export async function initPhysics() {
  await RAPIER.init();
}

export class Puzzle {
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly pieces: Piece[] = [];
  seated = 0;
  /** While false (before a run is ready, and after it's done), hands go through the pieces. */
  live = true;
  /** Seated players can't reach the deck, so pieces dropped there come back to the table. */
  returnFromDeck = false;
  /** Seconds since the pieces were tipped out. For the first few, any that slide off the heap go straight back. */
  private tipped = 0;
  private touching = { left: -1, right: -1 };
  /** The piece each hand has just let go of: its fingers are still round the wood, which isn't pushing it. */
  private leaving: Record<'left' | 'right', Piece | null> = { left: null, right: null };
  private random: Rng;
  private queue = new RAPIER.EventQueue(true);
  private byCollider = new Map<number, Piece>();
  /** Pieces that were found resting in place: physics is already holding them up, so they need nothing more. */
  private settling = new Set<Piece>();

  constructor(readonly level: Level, private events: PuzzleEvents = {}, seed = (Math.random() * 2 ** 32) >>> 0) {
    this.random = rng(seed);
    this.buildStatics();
    for (const cut of level.cut()) this.pieces.push(this.makePiece(cut));
    this.scatter();
  }

  // --- the setting ---------------------------------------------------------------------------------------------

  private box(cx: number, cy: number, cz: number, w: number, h: number, d: number, friction = 0.8) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(cx, cy, cz).setFriction(friction));
  }

  private buildStatics() {
    const { beam, front } = FRAME, { sill, size, free, deck, table } = this.level;
    const depth = T + 0.04;
    // Deck.
    this.box(0, -0.1, (DECK.front + DECK.back) / 2, deck * 2, 0.2, DECK.front - DECK.back);
    if (free) this.cradle();
    else {
      // The frame: uprights to the deck, a sill, a header, and the backboard.
      const z = front - depth / 2, top = sill + size.h;
      for (const s of [-1, 1]) this.box(s * (size.w / 2 + beam / 2), 1.2, z, beam, 2.4, depth + 0.05);
      this.box(0, sill + size.h / 2, front - T - 0.03, size.w, size.h, 0.05);
      for (const y of [sill - beam / 2, top + beam / 2]) this.box(0, y, z, size.w, beam, depth + 0.05);
    }
    // Two tables, each with a low rim.
    for (const s of [-1, 1]) {
      const x = s * (table.inner + table.depth / 2);
      this.box(x, table.top - 0.04, table.z, table.depth, 0.08, table.length);
      for (const e of [-1, 1]) {
        this.box(x + (e * table.depth) / 2, table.top + 0.005, table.z, 0.03, 0.07, table.length + 0.03);
        this.box(x, table.top + 0.005, table.z + (e * table.length) / 2, table.depth + 0.03, 0.07, 0.03);
      }
    }
  }

  /** What a free-standing puzzle is built up from. */
  private cradle() {
    const { size, sill, free } = this.level;
    for (const part of convexParts(simplified(free!.cradle, 0.002))) {
      const pts = part.flatMap(([x, y]) => [-1, 1].flatMap((s) => [x - size.w / 2, sill + y, FRAME.front - T / 2 + (s * CRADLE_DEPTH) / 2]));
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (desc) this.world.createCollider(desc.setFriction(0.8));
    }
  }

  private makePiece(cut: PieceCut): Piece {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(0.15).setAngularDamping(0.6));
    const m = FEEL.mass, { cell } = this.level, a = (m * (cell ** 2 + T ** 2)) / 12, c = (m * cell ** 2) / 6;
    // The weight sits at the piece's center whatever its tabs do, so it turns about the point it's drawn around.
    body.setAdditionalMassProperties(m, { x: 0, y: 0, z: 0 }, { x: a, y: a, z: c }, { x: 0, y: 0, z: 0, w: 1 }, true);
    const h = T / 2 - 0.001;
    const piece: Piece = {
      cut, body, state: 'loose', holds: [], pos: new THREE.Vector3(), quat: new THREE.Quaternion(),
      depth: 0, slideSpeed: 0, off: new THREE.Vector3(), offTurn: new THREE.Quaternion(), push0: 0, freeAt: 0, side0: new THREE.Vector2(),
      radius: Math.hypot(Math.max(...cut.outline.map(([x, y]) => Math.hypot(x, y))), T / 2), wait: 0, lostFor: 0, stuck: 0, still: 0, bin: 0,
    };
    for (const b of cut.blocks) {
      const pts = new Float32Array(b.flatMap(([x, y]) => [x, y, -h, x, y, h]));
      const desc = RAPIER.ColliderDesc.convexHull(pts);
      if (!desc) continue;
      const collider = this.world.createCollider(desc.setDensity(0).setFriction(0.65).setRestitution(0.05), body);
      collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
      this.byCollider.set(collider.handle, piece);
    }
    return piece;
  }

  /** Tip all the pieces out onto the two tables, picture up, turned any which way. */
  scatter() {
    this.seated = this.tipped = 0;
    this.settling.clear();
    this.touching = { left: -1, right: -1 };
    const order = shuffled(this.random, this.pieces);
    const half = order.length / 2;
    order.forEach((p, i) => {
      p.bin = i < half ? 0 : 1;
      p.holds = [];
      p.depth = 0;
      p.lostFor = p.still = 0;
      this.tip(p, i % half);
    });
  }

  private get rows() {
    return Math.floor((this.level.table.length - 0.1) / 0.5);
  }

  /** Drop a piece back on its heap, wherever. */
  private tipOnTop(p: Piece) {
    this.tip(p, 2 * this.rows + Math.floor(this.random() * (2 * this.rows - 2)));
  }

  /** Drop a piece above its table, in the n-th place of the heap. */
  private tip(p: Piece, n: number) {
    const { table } = this.level, x0 = (p.bin ? 1 : -1) * (table.inner + table.depth / 2);
    // Two abreast in as many rows as the table has room for, then a row fewer in each layer above, nearer the middle.
    const rows = this.rows, layer = n < 2 * rows ? 0 : 1 + Math.floor((n - 2 * rows) / (2 * rows - 2));
    const pair = Math.floor((layer ? (n - 2 * rows) % (2 * rows - 2) : n) / 2), pitch = (table.length - 0.6) / (rows - 1);
    const dx = (n % 2 ? 1 : -1) * (layer ? 0.14 : 0.23), dz = (pair - (rows - (layer ? 2 : 1)) / 2) * (layer ? pitch * 1.14 : pitch);
    // Neighbors start at different heights, so no two begin inside each other and burst apart.
    const y = table.top + 0.08 + ((n + Math.floor(n / 2)) % 2) * 0.12 + layer * 0.27;
    p.state = 'loose';
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    p.body.setGravityScale(1, true);
    p.body.setDominanceGroup(0);
    p.pos.set(x0 + dx + between(this.random, -0.02, 0.02), y, table.z + dz + between(this.random, -0.02, 0.02));
    p.quat.setFromAxisAngle(UP, between(this.random, 0, Math.PI * 2)).multiply(q1.setFromAxisAngle(v1.set(1, 0, 0), -Math.PI / 2));
    p.body.setTranslation(p.pos, true);
    p.body.setRotation(p.quat, true);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    p.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  /** Let the heaps come to rest at once (for the first game, before anyone is looking). */
  settle(seconds = 2.5) {
    const events = this.events;
    this.events = {};
    for (let t = 0; t < seconds; t += 1 / 60) this.update(1 / 60, []);
    // Now and then a piece rolls off or stands on edge: drop those again rather than start with one missing.
    for (let tries = 0; tries < 12; tries++) {
      const astray = this.pieces.filter((p) => p.pos.y < this.level.table.top || v1.set(0, 0, 1).applyQuaternion(p.quat).y < 0.75);
      if (!astray.length) break;
      astray.forEach((p) => this.tipOnTop(p));
      for (let t = 0; t < 1.2; t += 1 / 60) this.update(1 / 60, []);
    }
    // One may still be rocking on another: give it a moment more.
    const rocking = () => this.pieces.some((p) => v1.copy(p.body.linvel()).length() > 0.03);
    for (let t = 0; t < 3 && rocking(); t += 1 / 60) this.update(1 / 60, []);
    this.events = events;
  }

  /** Done with: hand the physics engine's memory back. */
  free() {
    this.world.free();
    this.queue.free();
  }

  // --- where things go -----------------------------------------------------------------------------------------

  /** Where a piece's center is at a given depth in its own slot. */
  slotAt(p: Piece, depth: number, out: THREE.Vector3) {
    return out.set(p.cut.center[0] - this.level.size.w / 2, this.level.sill + p.cut.center[1], FRAME.front + T / 2 - depth);
  }

  /** Something to hang on: the edge of the opening under it, or any seated neighbor (jigsaw tabs lock both ways). */
  supported(p: Piece) {
    if (p.cut.grounded) return true;
    return p.cut.neighbors.map((i) => this.pieces[i]).some((o) => o.state === 'seated' || (o.state === 'sliding' && !o.holds.length && o.depth > T / 2));
  }

  /** Distance from a world point to the piece's wood, 0 or less inside it. */
  distance(p: Piece, world: THREE.Vector3) {
    if (world.distanceTo(p.pos) > p.radius + 0.12) return Infinity;
    const l = v3.copy(world).sub(p.pos).applyQuaternion(q2.copy(p.quat).invert());
    const flat = signedDistance(p.cut.outline, l.x, l.y);
    const deep = Math.abs(l.z) - T / 2;
    return flat > 0 && deep > 0 ? Math.hypot(flat, deep) : Math.max(flat, deep);
  }

  private blocked(p: Piece) {
    this.slotAt(p, T, v1);
    return this.pieces.some((o) => o !== p && (o.state === 'loose' || o.state === 'held') && o.pos.z < FRAME.front + 0.02 && Math.hypot(o.pos.x - v1.x, o.pos.y - v1.y) < this.level.cell * 0.75);
  }

  heldBy(hand: GrabHand) {
    return this.pieces.find((p) => p.holds.some((h) => h.hand === hand));
  }

  /** Where a gripping hand belongs on its piece right now: it's drawn there, so it never slips over the wood. */
  gripPose(hand: GrabHand, pos: THREE.Vector3, quat: THREE.Quaternion) {
    const p = this.heldBy(hand);
    const h = p?.holds.find((x) => x.hand === hand);
    if (!p || !h) return false;
    pos.copy(h.at).applyQuaternion(p.quat).add(p.pos);
    quat.copy(p.quat).multiply(h.turn);
    return true;
  }

  // --- each frame ----------------------------------------------------------------------------------------------

  update(dt: number, hands: GrabHand[]) {
    dt = Math.min(Math.max(dt, 1 / 240), 1 / 30);
    this.tipped += dt;
    if (this.live) for (const hand of hands) this.useHand(hand);
    else for (const p of this.pieces) while (p.holds.length) this.letGo(p, p.holds[0]);
    for (const p of this.pieces) {
      p.wait = Math.max(0, p.wait - dt);
      if (p.state === 'held') this.carry(p, dt);
      else if (p.state === 'sliding') this.slide(p, dt, hands);
    }
    this.world.timestep = dt;
    this.world.step(this.queue);
    this.queue.drainCollisionEvents((a, b, started) => {
      if (!started) return;
      for (const p of [this.byCollider.get(a), this.byCollider.get(b)]) {
        if (!p || (p.state !== 'loose' && p.state !== 'held')) continue;
        const v = p.body.linvel();
        const speed = Math.hypot(v.x, v.y, v.z);
        if (speed > 0.25) this.events.knock?.(p, speed);
        break;
      }
    });
    for (const p of this.pieces) {
      if (p.state !== 'loose' && p.state !== 'held') continue;
      const t = p.body.translation(), r = p.body.rotation();
      p.pos.set(t.x, t.y, t.z);
      p.quat.set(r.x, r.y, r.z, r.w);
      if (p.state === 'loose') this.fetchBack(p, dt), this.noticeHome(p, dt);
    }
  }

  private useHand(hand: GrabHand) {
    const held = this.heldBy(hand);
    if (held && (!hand.connected || !hand.grab)) {
      this.letGo(held, held.holds.find((h) => h.hand === hand)!);
      return;
    }
    if (!hand.connected || held) return;

    // Touching (this is what starts the clock).
    const near = this.pieces.find((p) => p.state !== 'seated' && hand.probes.some((q) => this.distance(p, q) < FEEL.touch));
    const id = near ? near.cut.index : -1;
    if (near && this.touching[hand.side] !== id) this.events.touch?.(hand, near);
    this.touching[hand.side] = id;

    if (!hand.grabDown) return;
    let best: Piece | null = null, reach: number = FEEL.grabReach;
    for (const p of this.pieces) {
      if (p.state === 'seated') continue;
      const d = this.distance(p, hand.palm);
      if (d < reach) (best = p), (reach = d);
    }
    if (!best) return;
    if (this.touching[hand.side] !== best.cut.index) this.events.touch?.(hand, best);
    this.touching[hand.side] = best.cut.index;
    const p = best;
    p.holds.push({ hand, at: new THREE.Vector3(), turn: new THREE.Quaternion() });
    if (p.state === 'loose') {
      p.state = 'held';
      p.body.setGravityScale(0, true);
      // In the hand it shoulders loose pieces aside, so one can be drawn out from under the heap.
      p.body.setDominanceGroup(1);
    }
    p.stuck = 0;
    this.regrip(p);
    this.events.grab?.(hand, p);
  }

  /** Take every hand's grip afresh from how the piece is now, so adding or losing a hand never makes it jump. */
  private regrip(p: Piece) {
    const inv = q1.copy(p.quat).invert();
    for (const h of p.holds) {
      h.at.copy(h.hand.palm).sub(p.pos).applyQuaternion(inv);
      h.turn.copy(inv).multiply(h.hand.quat);
    }
    if (p.state === 'sliding') this.rebase(p);
  }

  private rebase(p: Piece) {
    if (!p.holds.length) return;
    const c = this.handsCenter(p, v1);
    p.push0 = p.depth + c.z;
    p.side0.set(c.x, c.y);
  }

  private handsCenter(p: Piece, out: THREE.Vector3) {
    out.set(0, 0, 0);
    for (const h of p.holds) out.add(h.hand.palm);
    return out.divideScalar(p.holds.length || 1);
  }

  private letGo(p: Piece, hold: Hold) {
    p.holds.splice(p.holds.indexOf(hold), 1);
    this.leaving[hold.hand.side] = p;
    if (p.holds.length) return this.regrip(p);
    if (p.state === 'held') {
      p.state = 'loose';
      p.body.setGravityScale(1, true);
      p.body.setDominanceGroup(0);
      this.events.drop?.(p);
    } else if (p.state === 'sliding') {
      // Far enough in, with something to hang on, it slides on home. Otherwise it drops out. There's no in between.
      if (p.depth >= FEEL.hangs && this.supported(p)) return;
      this.release(p, 'loose');
      this.events.drop?.(p);
    }
  }

  /** Out of its slot's keeping, back to being a rigid body. */
  private release(p: Piece, to: 'loose' | 'held') {
    p.state = to;
    p.wait = 0.25;
    this.settling.delete(p);
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    p.body.setGravityScale(to === 'held' ? 0 : 1, true);
    p.body.setDominanceGroup(to === 'held' ? 1 : 0);
    p.body.setTranslation(p.pos, true);
    p.body.setRotation(p.quat, true);
    // Let go in the opening, it topples out toward you.
    p.body.setLinvel({ x: 0, y: 0, z: to === 'loose' ? 0.7 : 0 }, true);
    p.body.setAngvel({ x: to === 'loose' ? 1.2 : 0, y: 0, z: 0 }, true);
  }

  /** Where the hands want the piece. One hand carries it rigidly; two set its position and tilt between them. */
  private wanted(p: Piece, pos: THREE.Vector3, quat: THREE.Quaternion) {
    const [a, b] = p.holds;
    quat.copy(a.hand.quat).multiply(q1.copy(a.turn).invert());
    if (!b) {
      pos.copy(a.at).applyQuaternion(quat).negate().add(a.hand.palm);
      return;
    }
    // Twist from both hands' average, then swung so the line between the grips matches the line between the hands.
    quat.slerp(q2.copy(b.hand.quat).multiply(q1.copy(b.turn).invert()), 0.5);
    const was = v1.copy(b.at).sub(a.at).applyQuaternion(quat);
    const is = v2.copy(b.hand.palm).sub(a.hand.palm);
    if (was.length() > 0.08 && is.length() > 0.08) quat.premultiply(q1.setFromUnitVectors(was.normalize(), is.normalize()));
    pos.copy(a.at).add(b.at).multiplyScalar(0.5).applyQuaternion(quat).negate();
    pos.addScaledVector(a.hand.palm, 0.5).addScaledVector(b.hand.palm, 0.5);
  }

  private carry(p: Piece, dt: number) {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion();
    this.wanted(p, pos, quat);
    // Left behind by a quick sweep of the arm but flying after it isn't stuck: only something in the way is.
    const flying = v1.copy(p.body.linvel()).length() > FEEL.maxSpeed / 2;
    p.stuck = pos.distanceTo(p.pos) > FEEL.tear && !flying ? p.stuck + dt : 0;
    if (p.stuck > 0.3) {
      while (p.holds.length) this.letGo(p, p.holds[0]);
      return;
    }
    if (p.wait === 0 && (this.fits(p) || this.jammed(p, pos, quat)) && this.findable(p) && !this.blocked(p)) return this.enter(p, pos.z);

    // Drive it by velocity, not by placing it, so whatever it runs into can stop it.
    // It trails a slow hand heavily, but a quick reach pulls it along rather than leaving it behind.
    const lag = (p.holds.length > 1 ? FEEL.lagTwo : FEEL.lagOne) * Math.min(1, 0.12 / pos.distanceTo(p.pos));
    const k = (1 - Math.exp(-dt / lag)) / dt;
    const v = pos.sub(p.pos).multiplyScalar(k).clampLength(0, FEEL.maxSpeed);
    p.body.setLinvel(v, true);
    const turn = quat.multiply(q1.copy(p.quat).invert());
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    const angle = 2 * Math.acos(Math.min(1, turn.w));
    const w = v2.set(turn.x, turn.y, turn.z);
    if (angle > 1e-4) w.normalize().multiplyScalar(Math.min(FEEL.maxSpin, angle * k));
    else w.set(0, 0, 0);
    p.body.setAngvel(w, true);
  }

  /** With no frame, a place in mid-air mustn't give itself away: there has to be something next to it to build on. */
  private findable(p: Piece) {
    return !this.level.free || this.supported(p);
  }

  /** How far past home a piece is still caught. With no backboard to stop it, it's easily pushed right through. */
  private get beyond() {
    return this.level.free ? FEEL.beyond : 0.02;
  }

  /**
   * Is it square enough to its own place for the opening to have it? In front of the mouth, or anywhere on the way in:
   * a piece shoved in crooked is caught the moment it's straightened, however deep it already is.
   */
  fits(p: Piece) {
    this.slotAt(p, 0, v1);
    const gap = p.pos.z - v1.z;
    return (
      gap < FEEL.fitGap && gap > -T - this.beyond &&
      Math.hypot(p.pos.x - v1.x, p.pos.y - v1.y) < FEEL.fitOffset &&
      p.quat.angleTo(IDENTITY) < FEEL.fitAngle
    );
  }

  /**
   * Wedged crooked in its own place while the hand is holding it straight: the wood has caught on its neighbors, not the
   * player on the puzzle, so the opening takes it all the same. `pos` and `quat` are where the hand would have it.
   */
  private jammed(p: Piece, pos: THREE.Vector3, quat: THREE.Quaternion) {
    this.slotAt(p, 0, v1);
    return (
      p.pos.z < v1.z + 0.01 && p.pos.z > v1.z - T - this.beyond &&
      Math.hypot(p.pos.x - v1.x, p.pos.y - v1.y) < FEEL.fitOffset * 1.3 && Math.hypot(pos.x - v1.x, pos.y - v1.y) < FEEL.fitOffset &&
      quat.angleTo(IDENTITY) < FEEL.fitAngle * 0.7 && p.quat.angleTo(IDENTITY) < 0.9
    );
  }

  /** A loose piece that has come to rest in its own place is home, whether or not the opening ever caught it. */
  private noticeHome(p: Piece, dt: number) {
    const v = p.body.linvel(), w = p.body.angvel();
    const still = Math.hypot(v.x, v.y, v.z) < 0.12 && Math.hypot(w.x, w.y, w.z) < 0.6;
    p.still = still && p.pos.z < FRAME.front + T / 2 - FEEL.hangs && this.fits(p) ? p.still + dt : 0;
    if (p.still < 0.15) return;
    p.still = 0;
    this.enter(p, p.pos.z);
    this.settling.add(p);
  }

  /** `handsZ`: where the hands would have it by now (it trails them), so the push carries straight on into the slot. */
  private enter(p: Piece, handsZ: number) {
    p.state = 'sliding';
    p.depth = Math.min(T, this.slotAt(p, 0, v1).z - p.pos.z);
    p.freeAt = Math.min(0, p.depth) - FEEL.freeAt;
    p.slideSpeed = 0;
    this.slotAt(p, p.depth, v1);
    p.off.copy(p.pos).sub(v1);
    // Pushed through and out behind, it comes back as if it had met a board there.
    p.off.z = Math.min(0, p.off.z);
    p.offTurn.copy(p.quat);
    p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    this.rebase(p);
    p.push0 += this.slotAt(p, 0, v1).z - handsZ - p.depth;
    this.events.catch?.(p);
  }

  private slide(p: Piece, dt: number, hands: GrabHand[]) {
    const firm = this.settling.has(p) || this.supported(p);
    // Let go of (and not dropped, see letGo), it glides the rest of the way: nothing is ever left looking home without
    // being home.
    let want = !p.holds.length && firm ? T : p.depth;
    if (p.holds.length) {
      const c = this.handsCenter(p, v1);
      want = p.push0 - c.z;
      const aside = Math.hypot(c.x - p.side0.x, c.y - p.side0.y);
      if (want < p.freeAt || (p.depth < 0.015 && aside > 0.08)) {
        this.release(p, 'held');
        this.regrip(p);
        return;
      }
      if (aside > FEEL.tear) {
        while (p.holds.length) this.letGo(p, p.holds[0]);
        return;
      }
    }
    // An open palm or fingertips on its face push it too.
    if (this.live) {
      const face = FRAME.front + T - p.depth;
      for (const hand of hands) {
        if (!hand.connected || p.holds.some((h) => h.hand === hand) || this.heldBy(hand)) continue;
        if (this.leaving[hand.side] === p) {
          if (hand.probes.some((q) => this.distance(p, q) < 0.01)) continue;
          this.leaving[hand.side] = null;
        }
        for (const q of hand.probes) {
          const into = face - q.z;
          if (into <= 0 || into > 0.09) continue;
          this.slotAt(p, 0, v2);
          if (signedDistance(p.cut.outline, q.x - v2.x, q.y - v2.y) < 0) want = Math.max(want, p.depth + into);
        }
      }
    }
    want = Math.max(p.freeAt, Math.min(T, want));
    let step = (want - p.depth) * (1 - Math.exp(-dt / FEEL.slideLag));
    step = Math.max(-FEEL.slideSpeed * dt, Math.min(FEEL.slideSpeed * dt, step));
    const before = p.depth;
    p.depth += step;
    // Never quite home without something to hang on.
    if (!firm) p.depth = Math.min(p.depth, T - FEEL.snap);
    p.slideSpeed = (p.depth - before) / dt;
    if (Math.abs(p.slideSpeed) > 0.01) this.events.slide?.(p, Math.abs(p.slideSpeed));

    const ease = Math.exp(-dt / FEEL.square);
    p.off.multiplyScalar(ease);
    p.offTurn.slerp(IDENTITY, 1 - ease);
    this.slotAt(p, p.depth, p.pos).add(p.off);
    p.quat.copy(p.offTurn);
    p.body.setNextKinematicTranslation(p.pos);
    p.body.setNextKinematicRotation(p.quat);
    if (firm && p.depth >= T - FEEL.snap && p.off.z > -0.004) this.seat(p);
  }

  private seat(p: Piece) {
    this.settling.delete(p);
    p.state = 'seated';
    p.depth = T;
    p.holds = [];
    this.slotAt(p, T, p.pos);
    p.quat.identity();
    p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    p.body.setTranslation(p.pos, true);
    p.body.setRotation(p.quat, true);
    this.seated++;
    this.events.seat?.(p, this.seated);
    if (this.seated === this.pieces.length) this.events.complete?.();
  }

  /** Thrown or dropped off the platform (or out of a seated player's reach), a piece is handed back up to its table. */
  private fetchBack(p: Piece, dt: number) {
    const off = p.pos.y < -0.2 || Math.abs(p.pos.x) > this.level.deck + 0.3 || p.pos.z > DECK.front + 0.3 || p.pos.z < DECK.back - 0.3;
    // Down the back of it, where nobody can reach. With no backboard, one can come to rest leaning right against it.
    const behind = p.pos.z < FRAME.front - T - (this.level.free ? 0 : 0.1);
    const onDeck = (this.returnFromDeck || this.tipped < 4) && p.pos.y < 0.4 && p.pos.z > FRAME.front;
    p.lostFor = off || behind || onDeck ? p.lostFor + dt : 0;
    if (p.lostFor > (this.tipped < 4 ? 0.25 : onDeck ? 3 : 1.2)) {
      p.lostFor = 0;
      this.tipOnTop(p);
    }
  }
}
