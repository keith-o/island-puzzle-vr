import { describe, expect, it } from 'vitest';
import { LocalStore, SupabaseStore, cleanName, placeOf, ranked } from '../src/leaderboard';
import { RunClock, formatTime } from '../src/clock';

describe('ranking', () => {
  const rows = [{ name: 'Ana', ms: 90000 }, { name: 'ana', ms: 80000 }, { name: 'Bo', ms: 85000 }];
  it('keeps each person at their best, fastest first', () => {
    expect(ranked(rows)).toEqual([{ name: 'ana', ms: 80000 }, { name: 'Bo', ms: 85000 }]);
  });
  it('places a time', () => {
    expect(placeOf(82000, ranked(rows))).toBe(2);
    expect(placeOf(1, [])).toBe(1);
  });
  it('tidies names', () => expect(cleanName('  a   very long name here ')).toBe('a very long'));
});

describe('stores', () => {
  it('keeps times on the headset', async () => {
    const m = new Map<string, string>();
    const s = new LocalStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) });
    await s.add('whale-36', { name: 'Ana', ms: 61234.6 });
    expect(await s.list('whale-36')).toEqual([{ name: 'Ana', ms: 61235 }]);
    expect(await s.list('vonu-20')).toEqual([]); // Each puzzle has its own.
  });
  it('talks to Supabase, and says when it failed', async () => {
    const calls: [string, RequestInit][] = [];
    let status = 201;
    const s = new SupabaseStore('https://x.test/', 'k', (async (u: string, i: RequestInit) => {
      calls.push([u, i]);
      return new Response(i.method ? null : '[{"name":"Bo","ms":5}]', { status: i.method ? status : 200 });
    }) as typeof fetch);
    await s.add('whale-36', { name: ' Bo ', ms: 61000.4 });
    expect(calls[0][0]).toBe('https://x.test/rest/v1/island_puzzle_scores');
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ puzzle: 'whale-36', name: 'Bo', ms: 61000 });
    expect(await s.list('whale-36')).toEqual([{ name: 'Bo', ms: 5 }]);
    status = 500;
    await expect(s.add('whale-36', { name: 'Bo', ms: 1 })).rejects.toThrow('500');
  });
});

describe('the clock', () => {
  it('counts up from the start, once, and stops', () => {
    let t = 1000;
    const c = new RunClock(() => t);
    expect(c.ms).toBe(0);
    c.start();
    t = 2500;
    c.start();
    expect(c.ms).toBe(1500);
    expect(c.stop()).toBe(1500);
    t = 9000;
    expect(c.ms).toBe(1500);
    c.reset();
    expect(c.ms).toBe(0);
  });
  it('reads like a stopwatch', () => {
    expect(formatTime(0)).toBe('00:00.00');
    expect(formatTime(187459)).toBe('03:07.45');
    expect(formatTime(59999)).toBe('00:59.99');
    expect(formatTime(3_787_450)).toBe('1:03:07.45');
  });
});
