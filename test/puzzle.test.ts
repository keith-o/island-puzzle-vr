import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../src/puzzle';
import { FRAME } from '../src/tuning';
import { T, TABLE, fresh } from './play';

beforeAll(initPhysics);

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
    const p = pl.g.pieces[12];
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

  it('stays in the hand through a quick sweep, but tears loose when something is in the way', () => {
    const pl = fresh(8);
    const p = pl.g.pieces[7];
    pl.bring(p, p, 0.5);
    pl.move(1, new THREE.Vector3(1.3, 1.4, -0.4), 0.2);
    pl.step(40);
    pl.move(1, new THREE.Vector3(-1.3, 1.4, -0.4), 0.26); // 10 m/s, twice what a piece can do.
    pl.step(40);
    expect(p.state).toBe('held');
    expect(p.pos.x).toBeLessThan(-1.2);
    pl.move(1, new THREE.Vector3(-1.3, 0.2, 0.2), 0.4); // Down through the table.
    pl.step(40);
    expect(p.state).toBe('loose');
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
