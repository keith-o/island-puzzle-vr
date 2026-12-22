import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { initPhysics } from '../src/puzzle';
import { FRAME } from '../src/tuning';
import { T, fresh } from './play';

beforeAll(initPhysics);

describe('a puzzle that stands free', () => {
  const level = LEVELS.find((l) => l.free)!;
  const start = (grounded: boolean) => {
    const pl = fresh(3, {}, level);
    // One that nothing lies on top of, so it comes straight up.
    const p = pl.g.pieces.filter((q) => q.cut.grounded === grounded).sort((a, b) => b.pos.y - a.pos.y)[0];
    pl.bring(p);
    return { pl, p, at: pl.g.slotAt(p, 0, new THREE.Vector3()) };
  };

  it('snaps in from in front, on the cradle, and stops where a backboard would be', () => {
    const { pl, p } = start(true);
    pl.push(0.5, 0.6);
    pl.drop(1);
    pl.step(40);
    expect(p.state).toBe('seated');
    expect(p.pos.z).toBeCloseTo(FRAME.front - T / 2, 5);
  });

  it('takes a piece that was pushed right through beside its place, once it is brought into line', () => {
    const { pl, p, at } = start(true);
    pl.move(1, at.clone().add(new THREE.Vector3(0, 0.12, 0.15)), 0.3);
    pl.move(1, at.clone().add(new THREE.Vector3(0, 0.12, -T - 0.08)), 0.4);
    pl.step(20);
    expect(p.state).toBe('held');
    expect(p.pos.z).toBeLessThan(FRAME.front - T / 2 - 0.05);
    pl.move(1, at.clone().add(new THREE.Vector3(0, 0.03, -T - 0.08)), 0.3);
    pl.step(40);
    expect(p.state).toBe('seated');
    expect(p.pos.z).toBeCloseTo(FRAME.front - T / 2, 5);
  });

  it('gives nothing away about a place in mid-air', () => {
    const { pl, p } = start(false);
    pl.push(0.2, 0.5);
    pl.step(30);
    expect(p.state).toBe('held');
  });
});
