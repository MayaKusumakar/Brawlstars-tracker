import type { RealtimeChannel } from '@supabase/supabase-js';
import { isMode } from './constants';
import type { GameInsert, GameRow, Json } from './database.types';
import { makeSampleGames } from './stats';
import { getSupabase } from './supabase';
import type { Game, Player, Result, SettingKey, Settings, SyncStatus } from './types';

export interface BackendListener {
  games(games: Game[]): void;
  settings(partial: Partial<Settings>): void;
  status(status: SyncStatus, detail?: string): void;
}

/** Where games and settings live: your Supabase project, or sample data in memory. */
export interface Backend {
  kind: 'supabase' | 'sample';
  start(listener: BackendListener): () => void;
  saveGame(game: Game): Promise<void>;
  deleteGame(id: string): Promise<void>;
  saveSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void>;
}

/* ------------------------------------------------------------ row mapping */

const RESULTS: Result[] = ['win', 'loss', 'draw'];

export function rowToGame(r: GameRow): Game | null {
  if ((r.player !== 'a' && r.player !== 'b') || !isMode(r.mode) || !RESULTS.includes(r.result as Result)) return null;
  return {
    id: r.id,
    player: r.player as Player,
    mode: r.mode,
    map: r.map,
    brawler: r.brawler,
    result: r.result as Result,
    starPlayer: r.star_player,
    duo: r.duo,
    partnerBrawler: r.partner_brawler,
    kills: r.kills,
    deaths: r.deaths,
    damage: r.damage,
    healing: r.healing,
    damageTaken: r.damage_taken,
    objective: r.objective,
    elo: r.elo,
    notes: r.notes ?? '',
    playedAt: Date.parse(r.played_at),
  };
}

export function gameToRow(g: Game): GameInsert {
  return {
    id: g.id,
    player: g.player,
    mode: g.mode,
    map: g.map,
    brawler: g.brawler,
    result: g.result,
    star_player: g.starPlayer,
    duo: g.duo,
    partner_brawler: g.partnerBrawler,
    kills: g.kills,
    deaths: g.deaths,
    damage: g.damage,
    healing: g.healing,
    damage_taken: g.damageTaken,
    objective: g.objective,
    elo: g.elo,
    notes: g.notes,
    played_at: new Date(g.playedAt).toISOString(),
  };
}

/** Keep only well-formed settings values; anything else falls back to the defaults. */
function parseSetting(key: string, value: Json): Partial<Settings> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const v = value as Record<string, unknown>;
  const strList = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  switch (key) {
    case 'players':
      return { players: { a: String(v.a || 'Player 1').slice(0, 24), b: String(v.b || 'Player 2').slice(0, 24) } };
    case 'tiers':
      return { tiers: v as Settings['tiers'] };
    case 'maps': {
      const maps = {} as Settings['maps'];
      for (const [m, list] of Object.entries(v)) if (isMode(m)) maps[m] = strList(list);
      return { maps: maps };
    }
    case 'roster':
      return { roster: { a: strList(v.a), b: strList(v.b) } };
    default:
      return {};
  }
}

/* --------------------------------------------------------------- Supabase */

export function supabaseBackend(): Backend {
  const sb = getSupabase();
  const games = new Map<string, Game>();
  let listener: BackendListener | null = null;
  const emit = () => listener?.games([...games.values()]);

  async function loadAll() {
    const page = 1000;
    const rows: GameRow[] = [];
    for (let from = 0; ; from += page) {
      const { data, error } = await sb.from('games').select('*').order('played_at', { ascending: true }).range(from, from + page - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < page) break;
    }
    games.clear();
    for (const r of rows) { const g = rowToGame(r); if (g) games.set(g.id, g); }
    emit();
    const { data: settingsRows, error } = await sb.from('settings').select('*');
    if (error) throw error;
    for (const s of settingsRows) listener?.settings(parseSetting(s.key, s.value));
  }

  return {
    kind: 'supabase',
    start(l) {
      listener = l;
      let channel: RealtimeChannel | null = null;
      let stopped = false;
      let joinedOnce = false;
      const slow = setTimeout(() => l.status('slow'), 10_000);

      const fail = (e: unknown) => {
        clearTimeout(slow);
        l.status('error', e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e));
      };

      loadAll()
        .then(() => {
          if (stopped) return;
          clearTimeout(slow);
          l.status('live');
          channel = sb
            .channel('ranked-duo-tracker')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'games' }, payload => {
              if (payload.eventType === 'DELETE') {
                const id = (payload.old as Partial<GameRow>).id;
                if (id) games.delete(id);
              } else {
                const g = rowToGame(payload.new as GameRow);
                if (g) games.set(g.id, g);
              }
              emit();
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, payload => {
              if (payload.eventType !== 'DELETE') {
                const row = payload.new as { key: string; value: Json };
                l.settings(parseSetting(row.key, row.value));
              }
            })
            .subscribe(status => {
              if (stopped) return;
              if (status === 'SUBSCRIBED') {
                // After a reconnect, catch up on anything missed while offline.
                if (joinedOnce) loadAll().then(() => l.status('live')).catch(fail);
                joinedOnce = true;
                l.status('live');
              } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                l.status('reconnecting');
              }
            });
        })
        .catch(fail);

      return () => {
        stopped = true;
        clearTimeout(slow);
        listener = null;
        if (channel) void sb.removeChannel(channel);
      };
    },

    async saveGame(game) {
      const prev = games.get(game.id);
      games.set(game.id, game); emit();
      const { error } = await sb.from('games').upsert(gameToRow(game));
      if (error) {
        if (prev) games.set(game.id, prev); else games.delete(game.id);
        emit();
        throw error;
      }
    },

    async deleteGame(id) {
      const prev = games.get(id);
      games.delete(id); emit();
      const { error } = await sb.from('games').delete().eq('id', id);
      if (error) {
        if (prev) { games.set(id, prev); emit(); }
        throw error;
      }
    },

    async saveSetting(key, value) {
      listener?.settings({ [key]: value } as Partial<Settings>);
      const { error } = await sb.from('settings').upsert({ key, value: value as unknown as Json });
      if (error) throw error;
    },
  };
}

/* ------------------------------------------------------- sample (memory) */

/** Sample games kept in memory, for trying the app before Supabase is set up. Nothing is saved. */
export function sampleBackend(): Backend {
  const games = new Map(makeSampleGames().map(g => [g.id, g]));
  let listener: BackendListener | null = null;
  const emit = () => listener?.games([...games.values()]);
  return {
    kind: 'sample',
    start(l) {
      listener = l;
      l.status('sample');
      setTimeout(emit, 0);
      return () => { listener = null; };
    },
    async saveGame(g) { games.set(g.id, g); emit(); },
    async deleteGame(id) { games.delete(id); emit(); },
    async saveSetting(key, value) { listener?.settings({ [key]: value } as Partial<Settings>); },
  };
}
