-- The Island Puzzle leaderboard. Paste this into the Supabase SQL editor and run it once.
-- Friends' headsets talk to it with the project's public key, so the rules below are all that guards it:
-- anyone with the link can read times and add one, and nobody can change or delete them.

create table if not exists public.island_puzzle_scores (
  id         bigint generated always as identity primary key,
  puzzle     text        not null check (puzzle ~ '^[a-z0-9-]{1,32}$'),
  name       text        not null check (char_length(btrim(name)) between 1 and 12),
  ms         integer     not null check (ms between 15000 and 21600000), -- 15 seconds to 6 hours
  created_at timestamptz not null default now()
);

create index if not exists island_puzzle_scores_best on public.island_puzzle_scores (puzzle, ms);

alter table public.island_puzzle_scores enable row level security;

drop policy if exists "anyone can read times" on public.island_puzzle_scores;
create policy "anyone can read times" on public.island_puzzle_scores for select to anon, authenticated using (true);

drop policy if exists "anyone can add a time" on public.island_puzzle_scores;
create policy "anyone can add a time" on public.island_puzzle_scores for insert to anon, authenticated with check (true);

revoke all on public.island_puzzle_scores from anon, authenticated;
grant select on public.island_puzzle_scores to anon, authenticated;
grant insert (puzzle, name, ms) on public.island_puzzle_scores to anon, authenticated;

-- To take a time off the board: delete from public.island_puzzle_scores where name = '...';
