/**
 * Finishing times. With a Supabase project set in .env (see README) everyone shares one board; without one, times are
 * kept on this headset only, and the boards say so.
 */
export interface Score {
  name: string;
  ms: number;
}

export interface ScoreStore {
  readonly shared: boolean;
  /** `puzzle` is the level's id: each has a board of its own. */
  list(puzzle: string): Promise<Score[]>;
  add(puzzle: string, score: Score): Promise<void>;
}

export const NAME_MAX = 12;
export const cleanName = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();

/** Fastest first, one line per person: their best. Names match whatever the capitals. */
export function ranked(scores: readonly Score[]): Score[] {
  const best = new Map<string, Score>();
  for (const s of scores) {
    const key = s.name.trim().toLowerCase();
    const had = best.get(key);
    if (!had || s.ms < had.ms) best.set(key, s);
  }
  return [...best.values()].sort((a, b) => a.ms - b.ms);
}

/** The place this time would take among everyone else's bests, from 1. */
export const placeOf = (ms: number, board: readonly Score[]) => 1 + board.filter((s) => s.ms < ms).length;

export class SupabaseStore implements ScoreStore {
  readonly shared = true;
  constructor(private url: string, private key: string, private fetcher: typeof fetch = (...a) => fetch(...a)) {}

  private async call(query: string, init: RequestInit = {}) {
    const res = await this.fetcher(`${this.url.replace(/\/+$/, '')}/rest/v1/island_puzzle_scores${query}`, {
      ...init,
      headers: { apikey: this.key, 'Content-Type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Leaderboard answered ${res.status}: ${await res.text()}`);
    return res;
  }

  async list(puzzle: string) {
    const res = await this.call(`?select=name,ms&puzzle=eq.${puzzle}&order=ms.asc&limit=300`);
    return ranked((await res.json()) as Score[]);
  }

  async add(puzzle: string, score: Score) {
    await this.call('', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ puzzle, name: cleanName(score.name), ms: Math.round(score.ms) }) });
  }
}

export class LocalStore implements ScoreStore {
  readonly shared = false;
  constructor(private storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {}

  private key = (puzzle: string) => `island-puzzle:scores:${puzzle}`;
  private read(puzzle: string): Score[] {
    try {
      return JSON.parse(this.storage.getItem(this.key(puzzle)) ?? '[]');
    } catch {
      return [];
    }
  }
  async list(puzzle: string) {
    return ranked(this.read(puzzle));
  }
  async add(puzzle: string, score: Score) {
    this.storage.setItem(this.key(puzzle), JSON.stringify([...this.read(puzzle), { name: cleanName(score.name), ms: Math.round(score.ms) }]));
  }
}

export function openStore(): ScoreStore {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? new SupabaseStore(url, key) : new LocalStore();
}
