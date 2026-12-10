import type { RealtimeChannel } from '@supabase/supabase-js';
import { PLAYERS, isMode, resultOf } from './constants';
import type { Json, PerformanceInsert, PerformanceRow, SetInsert, SetRow } from './database.types';
import { makeSampleSets } from './sample';
import { getSupabase } from './supabase';
import type { MatchSet, Performance, Player, Round, SettingKey, Settings, SyncStatus } from './types';

export interface BackendListener {
  sets(sets: MatchSet[]): void;
  settings(partial: Partial<Settings>): void;
  status(status: SyncStatus, detail?: string): void;
}

/** Where sets and settings live: your Supabase project, or sample data in memory. */
export interface Backend {
  kind: 'supabase' | 'sample';
  start(listener: BackendListener): () => void;
  /** Create or update a set's shared details (not stat lines). */
  saveSet(set: MatchSet): Promise<void>;
  deleteSet(id: string): Promise<void>;
  /** Create or update one player's stat line in a set. */
  savePerformance(setId: string, perf: Performance): Promise<void>;
  saveSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void>;
}

/* ------------------------------------------------------------ row mapping */

const isPlayer = (v: unknown): v is Player => v === 'a' || v === 'b';
const ROUND_SET = new Set(['W', 'L', 'D']);

export function rowToSet(r: SetRow): MatchSet | null {
  if (!isMode(r.mode) || !isPlayer(r.created_by)) return null;
  const rounds = (r.rounds ?? []).filter((x): x is Round => ROUND_SET.has(x));
  if (!rounds.length) return null;
  const brawlers: MatchSet['brawlers'] = {};
  if (r.brawler_a) brawlers.a = r.brawler_a;
  if (r.brawler_b) brawlers.b = r.brawler_b;
  return {
    id: r.id, mode: r.mode, map: r.map, format: r.format === 'bo1' ? 'bo1' : 'bo3', rounds, result: resultOf(rounds), brawlers,
    allies: r.ally_brawlers ?? [], enemies: r.enemy_brawlers ?? [], ourBans: r.our_bans ?? [], enemyBans: r.enemy_bans ?? [],
    firstPick: r.first_pick, notes: r.notes ?? '', createdBy: r.created_by, playedAt: Date.parse(r.played_at), perf: {},
  };
}

export function setToRow(s: MatchSet): SetInsert {
  return {
    id: s.id, mode: s.mode, map: s.map, format: s.format, rounds: s.rounds,
    brawler_a: s.brawlers.a ?? null, brawler_b: s.brawlers.b ?? null,
    ally_brawlers: s.allies, enemy_brawlers: s.enemies, our_bans: s.ourBans, enemy_bans: s.enemyBans,
    first_pick: s.firstPick, notes: s.notes, created_by: s.createdBy, played_at: new Date(s.playedAt).toISOString(),
  };
}

export function rowToPerformance(r: PerformanceRow): Performance | null {
  if (!isPlayer(r.player)) return null;
  return {
    player: r.player, gadget: r.gadget, starPower: r.star_power, kills: r.kills, deaths: r.deaths, damage: r.damage,
    healing: r.healing, damageTaken: r.damage_taken, objective: r.objective, starPlayerRounds: r.star_player_rounds,
    eloAfter: r.elo_after, notes: r.notes ?? '',
  };
}

export function performanceToRow(setId: string, p: Performance): PerformanceInsert {
  return {
    set_id: setId, player: p.player, gadget: p.gadget, star_power: p.starPower, kills: p.kills, deaths: p.deaths,
    damage: p.damage, healing: p.healing, damage_taken: p.damageTaken, objective: p.objective,
    star_player_rounds: p.starPlayerRounds, elo_after: p.eloAfter, notes: p.notes,
  };
}

/** Keep only well-formed settings values; anything else falls back to the defaults. */
export function parseSetting(key: string, value: Json): Partial<Settings> {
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
      return { maps };
    }
    case 'roster':
      return { roster: { a: strList(v.a), b: strList(v.b) } };
    case 'counters':
      return { counters: Object.fromEntries(Object.entries(v).map(([k, list]) => [k, strList(list)])) };
    default:
      return {};
  }
}

/** Join stat lines onto their sets, newest last. */
class Store {
  sets = new Map<string, MatchSet>();
  perf = new Map<string, Partial<Record<Player, Performance>>>();
  list(): MatchSet[] {
    return [...this.sets.values()]
      .map(s => ({ ...s, perf: { ...(this.perf.get(s.id) ?? {}) } }))
      .sort((a, b) => a.playedAt - b.playedAt);
  }
  putPerf(setId: string, p: Performance) { this.perf.set(setId, { ...(this.perf.get(setId) ?? {}), [p.player]: p }); }
  dropPerf(setId: string, player: Player) {
    const cur = { ...(this.perf.get(setId) ?? {}) };
    delete cur[player];
    this.perf.set(setId, cur);
  }
}

/* --------------------------------------------------------------- Supabase */

export function supabaseBackend(): Backend {
  const sb = getSupabase();
  const store = new Store();
  let listener: BackendListener | null = null;
  const emit = () => listener?.sets(store.list());

  async function pageAll<T>(table: 'sets' | 'performances', order: string): Promise<T[]> {
    const page = 1000, rows: T[] = [];
    for (let from = 0; ; from += page) {
      const { data, error } = await sb.from(table).select('*').order(order, { ascending: true }).range(from, from + page - 1);
      if (error) throw error;
      rows.push(...(data as T[]));
      if (data.length < page) break;
    }
    return rows;
  }

  async function loadAll() {
    const [sets, perfs] = await Promise.all([pageAll<SetRow>('sets', 'played_at'), pageAll<PerformanceRow>('performances', 'created_at')]);
    store.sets.clear(); store.perf.clear();
    for (const r of sets) { const s = rowToSet(r); if (s) store.sets.set(s.id, s); }
    for (const r of perfs) { const p = rowToPerformance(r); if (p) store.putPerf(r.set_id, p); }
    emit();
    const { data: settingsRows, error } = await sb.from('settings').select('*');
    if (error) throw error;
    for (const s of settingsRows) listener?.settings(parseSetting(s.key, s.value));
  }

  return {
    kind: 'supabase',
    start(l) {
      listener = l;
      let channel: RealtimeChannel | null = null, stopped = false, joinedOnce = false;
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
            .on('postgres_changes', { event: '*', schema: 'public', table: 'sets' }, payload => {
              if (payload.eventType === 'DELETE') {
                const id = (payload.old as Partial<SetRow>).id;
                if (id) { store.sets.delete(id); store.perf.delete(id); }
              } else {
                const s = rowToSet(payload.new as SetRow);
                if (s) store.sets.set(s.id, s);
              }
              emit();
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'performances' }, payload => {
              if (payload.eventType === 'DELETE') {
                const old = payload.old as Partial<PerformanceRow>;
                if (old.set_id && isPlayer(old.player)) store.dropPerf(old.set_id, old.player);
              } else {
                const row = payload.new as PerformanceRow;
                const p = rowToPerformance(row);
                if (p) store.putPerf(row.set_id, p);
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

    async saveSet(set) {
      const prev = store.sets.get(set.id);
      store.sets.set(set.id, { ...set, perf: {} }); emit();
      const { error } = await sb.from('sets').upsert(setToRow(set));
      if (error) {
        if (prev) store.sets.set(set.id, prev); else store.sets.delete(set.id);
        emit();
        throw error;
      }
      // An edit that takes a player out of the set also removes their stat line.
      for (const p of PLAYERS) {
        if (set.brawlers[p] || !store.perf.get(set.id)?.[p]) continue;
        store.dropPerf(set.id, p); emit();
        const res = await sb.from('performances').delete().eq('set_id', set.id).eq('player', p);
        if (res.error) throw res.error;
      }
    },

    async deleteSet(id) {
      const prev = store.sets.get(id), prevPerf = store.perf.get(id);
      store.sets.delete(id); store.perf.delete(id); emit();
      const { error } = await sb.from('sets').delete().eq('id', id);
      if (error) {
        if (prev) store.sets.set(id, prev);
        if (prevPerf) store.perf.set(id, prevPerf);
        emit();
        throw error;
      }
    },

    async savePerformance(setId, perf) {
      const prev = store.perf.get(setId)?.[perf.player];
      store.putPerf(setId, perf); emit();
      const { error } = await sb.from('performances').upsert(performanceToRow(setId, perf), { onConflict: 'set_id,player' });
      if (error) {
        if (prev) store.putPerf(setId, prev); else store.dropPerf(setId, perf.player);
        emit();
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

/** Sample sets kept in memory, for trying the app before Supabase is set up. Nothing is saved. */
export function sampleBackend(): Backend {
  const store = new Store();
  for (const s of makeSampleSets()) {
    store.sets.set(s.id, { ...s, perf: {} });
    for (const p of Object.values(s.perf)) if (p) store.putPerf(s.id, p);
  }
  let listener: BackendListener | null = null;
  const emit = () => listener?.sets(store.list());
  return {
    kind: 'sample',
    start(l) {
      listener = l;
      l.status('sample');
      setTimeout(emit, 0);
      return () => { listener = null; };
    },
    async saveSet(s) {
      store.sets.set(s.id, { ...s, perf: {} });
      for (const p of PLAYERS) if (!s.brawlers[p]) store.dropPerf(s.id, p);
      emit();
    },
    async deleteSet(id) { store.sets.delete(id); store.perf.delete(id); emit(); },
    async savePerformance(setId, p) { store.putPerf(setId, p); emit(); },
    async saveSetting(key, value) { listener?.settings({ [key]: value } as Partial<Settings>); },
  };
}
