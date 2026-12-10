-- Ranked Duo Tracker: duo-aware sets.
-- Run once, after 0001_init.sql, in the Supabase SQL Editor (or `supabase db push`).
--
-- A Ranked best-of-3 is one row in `sets` (map, rounds, both teams' picks and bans).
-- Each tracked player adds their own stat line in `performances`, so a match you
-- both played counts once, and whoever logs second only fills in their own stats.

-- --------------------------------------------- archive the per-game table
do $$
begin
  if to_regclass('public.games') is not null and to_regclass('public.games_legacy') is null then
    alter table public.games rename to games_legacy;
  end if;
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'games_legacy') then
    alter publication supabase_realtime drop table public.games_legacy;
  end if;
end;
$$;

-- ------------------------------------------------------------------ sets
create table if not exists public.sets (
  id              uuid primary key default gen_random_uuid(),
  mode            text not null check (mode in ('gem', 'ball', 'heist', 'bounty', 'zone', 'ko')),
  map             text not null check (char_length(map) between 1 and 60),
  format          text not null default 'bo3' check (format in ('bo1', 'bo3')),
  -- Round results in order, from our side: W, L or D.
  rounds          text[] not null check (cardinality(rounds) between 1 and 3 and rounds <@ array['W', 'L', 'D']),
  -- Brawler each tracked player used (null = that player wasn't in this match).
  brawler_a       text check (char_length(brawler_a) between 1 and 40),
  brawler_b       text check (char_length(brawler_b) between 1 and 40),
  -- Teammates we don't track (randoms): 1 when you duo, 2 when solo.
  ally_brawlers   text[] not null default '{}' check (cardinality(ally_brawlers) <= 2),
  enemy_brawlers  text[] not null check (cardinality(enemy_brawlers) = 3),
  our_bans        text[] not null default '{}' check (cardinality(our_bans) <= 3),
  enemy_bans      text[] not null default '{}' check (cardinality(enemy_bans) <= 3),
  first_pick      boolean,
  notes           text not null default '' check (char_length(notes) <= 500),
  created_by      text not null check (created_by in ('a', 'b')),
  played_at       timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint sets_someone_played check (brawler_a is not null or brawler_b is not null)
);

comment on table  public.sets        is 'One row per Ranked set (best-of-3, or best-of-1 in lower ranks). Both players share it.';
comment on column public.sets.rounds is 'Round results in order from our side, e.g. {W,L,W}.';

create index if not exists sets_played_at_idx on public.sets (played_at desc);
create index if not exists sets_mode_map_idx  on public.sets (mode, map);

-- Set result from the rounds (a trigger, so it stays a plain column for filters).
alter table public.sets add column if not exists result text;

create or replace function public.set_result_from_rounds()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  w int := cardinality(array_positions(new.rounds, 'W'));
  l int := cardinality(array_positions(new.rounds, 'L'));
begin
  new.result := case when w > l then 'win' when l > w then 'loss' else 'draw' end;
  return new;
end;
$$;

drop trigger if exists sets_result on public.sets;
create trigger sets_result
  before insert or update of rounds on public.sets
  for each row execute function public.set_result_from_rounds();

drop trigger if exists sets_set_updated_at on public.sets;
create trigger sets_set_updated_at
  before update on public.sets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------- performances
-- One stat line per tracked player per set: totals across all rounds of the set.
create table if not exists public.performances (
  set_id              uuid not null references public.sets (id) on delete cascade,
  player              text not null check (player in ('a', 'b')),
  gadget              text check (char_length(gadget) between 1 and 60),
  star_power          text check (char_length(star_power) between 1 and 60),
  kills               integer check (kills >= 0),
  deaths              integer check (deaths >= 0),
  damage              integer check (damage >= 0),
  healing             integer check (healing >= 0),
  damage_taken        integer check (damage_taken >= 0),
  objective           integer check (objective >= 0),
  star_player_rounds  smallint check (star_player_rounds between 0 and 3),
  elo_after           integer check (elo_after >= 0),
  notes               text not null default '' check (char_length(notes) <= 500),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (set_id, player)
);

comment on table public.performances is 'Each tracked player''s stat totals for one set. Brawler comes from sets.brawler_<player>.';

-- A stat line only for a player who was in that set.
create or replace function public.check_performance_player()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  played boolean;
begin
  select case new.player when 'a' then s.brawler_a is not null else s.brawler_b is not null end
    into played
    from public.sets s where s.id = new.set_id;
  if not coalesce(played, false) then
    raise exception 'Player % did not play in set %', new.player, new.set_id using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists performances_player_played on public.performances;
create trigger performances_player_played
  before insert or update on public.performances
  for each row execute function public.check_performance_player();

drop trigger if exists performances_set_updated_at on public.performances;
create trigger performances_set_updated_at
  before update on public.performances
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------ settings: counters
-- counters -> {"<brawler>": ["<brawler that counters it>", ...]}  (hand-edited priors)
alter table public.settings drop constraint if exists settings_key_check;
alter table public.settings add constraint settings_key_check
  check (key in ('players', 'tiers', 'maps', 'roster', 'counters'));

-- -------------------------------------------------- access (no logins)
alter table public.sets         enable row level security;
alter table public.performances enable row level security;

drop policy if exists "Anyone can use sets" on public.sets;
create policy "Anyone can use sets" on public.sets
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "Anyone can use performances" on public.performances;
create policy "Anyone can use performances" on public.performances
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.sets, public.performances to anon, authenticated;

-- ------------------------------------------------------ live updates
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sets') then
    alter publication supabase_realtime add table public.sets;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'performances') then
    alter publication supabase_realtime add table public.performances;
  end if;
end;
$$;
