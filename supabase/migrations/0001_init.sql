-- Ranked Duo Tracker: initial schema.
-- Run once in the Supabase dashboard (SQL Editor > New query > paste > Run),
-- or with the Supabase CLI: `supabase db push`.
--
-- No auth: the anon role can read and write both tables. Anyone with the site
-- URL (and so the anon key bundled in it) can add, edit or delete games.

-- ---------------------------------------------------------------- games
create table if not exists public.games (
  id               uuid primary key default gen_random_uuid(),
  player           text not null check (player in ('a', 'b')),
  mode             text not null check (mode in ('gem', 'ball', 'heist', 'bounty', 'zone', 'ko')),
  map              text not null check (char_length(map) between 1 and 60),
  brawler          text not null check (char_length(brawler) between 1 and 40),
  result           text not null check (result in ('win', 'loss', 'draw')),
  star_player      boolean not null default false,
  duo              boolean not null default false,
  partner_brawler  text check (char_length(partner_brawler) between 1 and 40),
  kills            integer check (kills >= 0),
  deaths           integer check (deaths >= 0),
  damage           integer check (damage >= 0),
  healing          integer check (healing >= 0),
  damage_taken     integer check (damage_taken >= 0),
  objective        integer check (objective >= 0),
  elo              integer check (elo >= 0),
  notes            text not null default '' check (char_length(notes) <= 500),
  played_at        timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table  public.games is 'One row per Ranked game (each game of a best-of-3 is its own row).';
comment on column public.games.player    is '''a'' = Player 1, ''b'' = Player 2. Display names live in settings.players.';
comment on column public.games.mode      is 'gem = Gem Grab, ball = Brawl Ball, heist, bounty, zone = Hot Zone, ko = Knockout.';
comment on column public.games.objective is 'Mode objective: gems held at end, goals, safe damage, bounty stars, seconds in zone, or rounds won.';
comment on column public.games.duo       is 'True when both players were in the same match.';

create index if not exists games_player_played_at_idx on public.games (player, played_at desc);
create index if not exists games_mode_map_idx         on public.games (mode, map);

-- ------------------------------------------------------------- settings
-- Small shared settings, one row per key:
--   players -> {"a": "Name", "b": "Name"}
--   tiers   -> {"<mode>": {"<brawler>": "S" | "A" | "C" | "D"}}   (missing = B)
--   maps    -> {"<mode>": ["Map", ...]}                             (Ranked map pool)
--   roster  -> {"a": ["Brawler", ...], "b": [...]}                  (Power 11 roster)
create table if not exists public.settings (
  key         text primary key check (key in ('players', 'tiers', 'maps', 'roster')),
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- ------------------------------------------------------- updated_at stamp
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists games_set_updated_at on public.games;
create trigger games_set_updated_at
  before update on public.games
  for each row execute function public.set_updated_at();

drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- -------------------------------------------------- access (no logins)
alter table public.games    enable row level security;
alter table public.settings enable row level security;

drop policy if exists "Anyone can use games" on public.games;
create policy "Anyone can use games" on public.games
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "Anyone can use settings" on public.settings;
create policy "Anyone can use settings" on public.settings
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.games, public.settings to anon, authenticated;

-- ------------------------------------------------------ live updates
-- Lets both screens update live when either player logs a game.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'games') then
    alter publication supabase_realtime add table public.games;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'settings') then
    alter publication supabase_realtime add table public.settings;
  end if;
end;
$$;
