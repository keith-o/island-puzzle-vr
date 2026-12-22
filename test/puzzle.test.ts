import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, Puzzle, type GrabHand, type Piece } from '../src/puzzle';
import { between, rng } from '../src/rng';
import { COUNT, FEEL, FRAME, PUZZLE, TABLE } from '../src/tuning';

const DT = 1 / 72;
const T = PUZZLE.thick;

const hand = (side: 'left' | 'right'): GrabHand => ({
  side, connected: true, palm: new THREE.Vector3(0, 1.2, 0), quat: new THREE.Quaternion(), probes: [new THREE.Vector3(0, 1.2, 0)], grab: false, grabDown: false,
});

/** A scripted player: moves a hand smoothly, as a person would, stepping the puzzle as it goes. */
class Player {
  hands = [hand('left'), hand('right')];
  constructor(public g: Puzzle) {}
  step(n = 1) {
    for (let i = 0; i < n; i++) {
      this.g.update(DT, this.hands);
      for (const h of this.hands) h.grabDown = false;
    }
  }
  put(i: number, pos: THREE.Vector3, quat = this.hands[i].quat) {
    const h = this.hands[i];
    h.palm.copy(pos);
    h.probes[0].copy(pos);
    h.quat.copy(quat);
  }
  move(i: number, to: THREE.Vector3, seconds = 0.4, turn?: THREE.Quaternion) {
    const h = this.hands[i];
    const from = h.palm.clone(), q0 = h.quat.clone(), n = Math.ceil(seconds / DT);
    for (let k = 1; k <= n; k++) {
      this.put(i, from.clone().lerp(to, k / n), turn ? q0.clone().slerp(turn, k / n) : q0);
      this.step();
    }
  }
  grab(i: number) { this.hands[i].grab = this.hands[i].grabDown = true; this.step(); }
  drop(i: number) { this.hands[i].grab = false; this.step(); }
  /** Pick a piece up by its middle and hold it, squared up, `gap` in front of a slot. */
  bring(p: Piece, slot = p, gap = 0.15, sure = true) {
    this.put(1, p.pos.clone(), p.quat.clone());
    this.grab(1);
    if (sure) expect(p.state).toBe('held');
    else if (p.state !== 'held') return;
    // Off the deck, and out from under a table, before lifting it.
    if (p.pos.y < 0.6) this.move(1, new THREE.Vector3(0, 0.5, 0.2), 0.5);
    this.move(1, p.pos.clone().setY(1.5), 0.3);
    const at = this.g.slotAt(slot, 0, new THREE.Vector3());
    at.z += gap;
    this.move(1, new THREE.Vector3(0, 1.4, -0.5), 0.4, new THREE.Quaternion());
    this.move(1, at, 0.5);
    this.step(30);
  }
  push(d: number, seconds = 0.4) { this.move(1, this.hands[1].palm.clone().add(new THREE.Vector3(0, 0, -d)), seconds); }
}

const fresh = (seed = 1, events = {}) => {
  const g = new Puzzle(events, seed);
  g.settle();
  return new Player(g);
};

beforeAll(initPhysics);

describe('the heap', () => {
  it('comes to rest on the tables, picture up, whatever the shuffle', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { g } = fresh(seed);
      for (const p of g.pieces) {
        expect(p.pos.y).toBeGreaterThan(TABLE.top);
        expect(p.pos.y).toBeLessThan(TABLE.top + 0.45);
        const face = new THREE.Vector3(0, 0, 1).applyQuaternion(p.quat);
        expect(face.y).toBeGreaterThan(0.6);
        const v = p.body.linvel();
        expect(Math.hypot(v.x, v.y, v.z)).toBeLessThan(0.05);
      }
    }
  });
});

describe('sliding in', () => {
  it('goes in only by being pushed, and seats at full depth', () => {
    const seen: string[] = [];
    const pl = fresh(2, { touch: () => seen.push('touch'), catch: () => seen.push('catch'), seat: () => seen.push('seat') });
    const p = pl.g.pieces[2];
    pl.bring(p);
    expect(p.state).toBe('held');
    pl.push(0.13);
    expect(p.state).toBe('sliding');
    pl.step(100); // Held still in front of the mouth, it must not creep in by itself.
    expect(p.state).toBe('sliding');
    expect(p.depth).toBeLessThan(0.03);
    pl.push(0.04);
    expect(p.pos.x).toBeCloseTo(pl.g.slotAt(p, 0, new THREE.Vector3()).x, 3);
    expect(p.state).toBe('sliding');
    pl.push(0.09);
    expect(p.state).toBe('seated');
    expect(p.pos.z).toBeCloseTo(FRAME.front - T / 2, 5);
    expect(seen).toEqual(['touch', 'catch', 'seat']);
  });

  it('can be pulled back out before it is home', () => {
    const pl = fresh(3);
    const p = pl.g.pieces[1];
    pl.bring(p);
    pl.push(0.18);
    expect(p.state).toBe('sliding');
    pl.push(-0.3);
    expect(p.state).toBe('held');
  });

  it('refuses the wrong opening and a piece turned the wrong way', () => {
    const pl = fresh(4);
    const p = pl.g.pieces[0];
    pl.bring(p, pl.g.pieces[3]);
    pl.push(0.22);
    expect(p.state).toBe('held');
    pl.push(-0.3);
    const at = pl.g.slotAt(p, 0, new THREE.Vector3());
    pl.move(1, at.clone().setZ(at.z + 0.2), 0.5, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    pl.step(30);
    pl.push(0.18);
    expect(p.state).toBe('held');
  });

  it('let go part way, it glides home or drops out, and never stays in between', () => {
    for (const [push, ends] of [[0.2, 'seated'], [0.165, 'loose']] as const) {
      const pl = fresh(5);
      const p = pl.g.pieces[2];
      pl.bring(p);
      pl.push(push);
      pl.step(20);
      expect(p.state).toBe('sliding');
      pl.drop(1);
      pl.step(72);
      expect(p.state).toBe(ends);
    }
  });

  it('falls out again with nothing to hang on', () => {
    const pl = fresh(6);
    const p = pl.g.pieces[2 * PUZZLE.cols + 2];
    pl.bring(p);
    pl.push(0.3);
    expect(p.state).toBe('sliding');
    pl.drop(1);
    pl.put(1, new THREE.Vector3(0, 1.8, 0.5));
    pl.step(200);
    expect(p.state).toBe('loose');
    expect(p.pos.y).toBeLessThan(pl.g.slotAt(p, 0, new THREE.Vector3()).y - 0.1);
  });
});

describe('holding', () => {
  it('turns with two hands, and passes from one to the other without a jump', () => {
    const pl = fresh(7);
    const p = pl.g.pieces[4];
    pl.put(1, p.pos.clone(), p.quat.clone());
    pl.grab(1);
    pl.move(1, new THREE.Vector3(0, 1.4, -0.3), 0.6, new THREE.Quaternion());
    pl.step(60);
    pl.drop(1);
    pl.put(0, p.pos.clone().add(new THREE.Vector3(-0.14, 0, 0)), new THREE.Quaternion());
    pl.grab(0);
    pl.put(1, p.pos.clone().add(new THREE.Vector3(0.14, 0, 0)), new THREE.Quaternion());
    pl.grab(1);
    expect(p.holds).toHaveLength(2);
    const c = p.pos.clone();
    const n = 60;
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * (Math.PI / 2), d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(0.14);
      pl.put(0, c.clone().sub(d));
      pl.put(1, c.clone().add(d));
      pl.step();
    }
    pl.step(40);
    const x = new THREE.Vector3(1, 0, 0).applyQuaternion(p.quat);
    expect(x.y).toBeGreaterThan(0.98);
    const before = p.pos.clone();
    pl.drop(0);
    pl.step(20);
    expect(p.state).toBe('held');
    expect(p.pos.distanceTo(before)).toBeLessThan(0.02);
  });

  it('cannot be carried through the frame', () => {
    const pl = fresh(8);
    const p = pl.g.pieces[7];
    pl.bring(p, pl.g.pieces[9], 0.2);
    pl.push(0.45, 0.5);
    expect(p.pos.z).toBeGreaterThan(FRAME.front - T);
  });

  it('comes back when thrown off the platform', () => {
    const pl = fresh(9);
    const p = pl.g.pieces[3];
    p.body.setTranslation({ x: 4, y: 1, z: 0 }, true);
    pl.step(400);
    expect(p.pos.y).toBeGreaterThan(TABLE.top);
    expect(Math.abs(p.pos.x)).toBeLessThan(TABLE.inner + TABLE.depth);
  });
});

describe('a whole game', () => {
  it('can be finished from any shuffle, and tipped out again', () => {
    let worst = 0;
    for (const seed of [11, 12, 13, 14, 15, 16]) {
      let done = 0;
      const pl = fresh(seed, { complete: () => done++ });
      let fumbles = 0;
      for (const p of pl.g.pieces) {
        // A piece dragged fast from under the heap can be torn from the hand: pick it up again, as anyone would.
        for (let tries = 0; tries < 4 && p.state !== 'seated'; tries++) {
          if (tries) fumbles++;
          pl.bring(p);
          pl.push(0.3, 0.5);
          pl.drop(1);
          pl.step(60);
        }
        expect(p.state, `piece ${p.cut.index}, seed ${seed}`).toBe('seated');
      }
      worst = Math.max(worst, fumbles);
      expect(pl.g.seated).toBe(COUNT);
      expect(done).toBe(1);
      pl.g.scatter();
      pl.step(250);
      expect(pl.g.seated).toBe(0);
      expect(pl.g.pieces.every((p) => p.state === 'loose' && p.pos.y > TABLE.top)).toBe(true);
    }
    expect(worst).toBeLessThanOrEqual(2);
  });
});

describe('a careless player', () => {
  /** Looks finished to anyone: in its own place, all the way in or nearly. */
  const looksHome = (g: Puzzle, p: Piece) => {
    const h = g.slotAt(p, T, new THREE.Vector3());
    return Math.hypot(p.pos.x - h.x, p.pos.y - h.y) < 0.035 && p.pos.z - h.z < 0.035 && p.quat.angleTo(new THREE.Quaternion()) < 0.2;
  };

  it('has every piece counted that is plainly in its place, however it got there', () => {
    const tally = { home: 0, missed: 0, away: 0 };
    let finished = 0;
    for (let seed = 21; seed <= 28; seed++) {
      const pl = fresh(seed, { complete: () => finished++ });
      const r = rng(seed * 7);
      const { g } = pl;
      for (const p of g.pieces) {
        for (let tries = 0; tries < 6 && p.state !== 'seated'; tries++) {
          pl.bring(p, p, 0.16, false);
          if (p.state !== 'held') { pl.drop(1); pl.step(60); continue; }
          const slot = g.slotAt(p, 0, new THREE.Vector3());
          // Shoved in crooked and off center, then wiggled straight while it's already inside.
          const off = new THREE.Vector3(between(r, -0.07, 0.07), between(r, -0.03, 0.07), 0);
          const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(between(r, -0.25, 0.25), between(r, -0.25, 0.25), between(r, -0.45, 0.45)));
          pl.move(1, slot.clone().add(off).setZ(slot.z + 0.12), 0.25, tilt);
          pl.move(1, slot.clone().add(off).setZ(slot.z - between(r, 0.03, 0.1)), between(r, 0.1, 0.4));
          pl.move(1, slot.clone().setZ(slot.z - between(r, 0.05, 0.12)), 0.35, new THREE.Quaternion());
          pl.step(Math.floor(between(r, 0, 20)));
          pl.drop(1);
          pl.move(1, new THREE.Vector3(0.2, 1.3, -0.3), 0.2);
          pl.step(70);
          expect(g.pieces.filter((o) => o.state === 'sliding' && !o.holds.length)).toHaveLength(0);
          if (looksHome(g, p)) break;
        }
        if (p.state === 'seated') tally.home++;
        else if (looksHome(g, p)) tally.missed++;
        else tally.away++;
      }
    }
    expect({ ...tally, finished }).toEqual({ home: 160, missed: 0, away: 0, finished: 8 });
  });
});
