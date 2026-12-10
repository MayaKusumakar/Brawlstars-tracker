import { gadgetsOf, starPowersOf } from '../lib/brawlerData';
import { EVIDENCE, Z_CREDIBLE, otherPlayer } from '../lib/constants';
import { linesFor, playedIn, sigmoid, tierLogit } from '../lib/stats';
import type { MatchSet, ModeId, Player, Settings } from '../lib/types';
import { counterPrior, PRIORS, setWinChance, type Estimate, type FitReader, type Lineup } from './model';
import { meanVar, welchZ } from './prob';

/* ------------------------------------------------------------------ verdicts */

export type VerdictKind = 'strength' | 'weakness' | 'neutral' | 'early';
export interface Verdict { kind: VerdictKind; label: string }

/**
 * Only call something a strength or weakness with enough sets AND an interval that clears zero.
 * Otherwise say how much more data is needed, or that there's no clear difference.
 */
export function verdict(est: Estimate, minSets: number, words: [string, string] = ['Strength', 'Weakness']): Verdict {
  if (est.sets < minSets) return { kind: 'early', label: `Too early (${est.sets}/${minSets} sets)` };
  if (est.mean - Z_CREDIBLE * est.sd > 0) return { kind: 'strength', label: words[0] };
  if (est.mean + Z_CREDIBLE * est.sd < 0) return { kind: 'weakness', label: words[1] };
  return { kind: 'neutral', label: 'No clear difference' };
}

/** A log-odds effect as win-chance points around an even 50% matchup, with its 90% range. */
export const effectPoints = (e: Estimate) => ({
  mid: sigmoid(e.mean) - 0.5,
  lo: sigmoid(e.mean - Z_CREDIBLE * e.sd) - 0.5,
  hi: sigmoid(e.mean + Z_CREDIBLE * e.sd) - 0.5,
});

/** Predicted set win chance (best-of-3) with a 90% range. */
export function setChance(reader: FitReader, l: Lineup, settings: Settings) {
  const { eta, sd } = reader.predict(l, settings);
  return { p: setWinChance(sigmoid(eta)), lo: setWinChance(sigmoid(eta - Z_CREDIBLE * sd)), hi: setWinChance(sigmoid(eta + Z_CREDIBLE * sd)), eta, sd };
}

/* ------------------------------------------------------------------- profiles */

export interface BrawlerRow { brawler: string; sets: number; wins: number; est: Estimate; verdict: Verdict }

/**
 * How you do on a brawler compared with your own average across your brawlers (a contrast, so
 * "you're good overall" doesn't leak into every brawler), opponent-adjusted and relative to its
 * meta tier. It also folds in, averaged over the sets you actually played it, its map terms and
 * half of each duo-pair term (the other half belongs to your partner).
 */
export function personalEffect(reader: FitReader, list: MatchSet[], player: Player, brawler: string, mine: MatchSet[]): Estimate {
  const parts: { key: string; coef: number; prior?: { mean: number; sd: number } }[] = [{ key: `pb:${player}:${brawler}`, coef: 1 }];
  const share = new Map<string, number>();
  for (const s of mine) share.set(s.brawlers[player]!, (share.get(s.brawlers[player]!) ?? 0) + 1 / mine.length);
  for (const [b, w] of share) parts.push({ key: `pb:${player}:${b}`, coef: -w });
  const k = 1 / list.length;
  for (const s of list) {
    parts.push({ key: `pbm:${player}:${brawler}:${s.map}`, coef: k, prior: { mean: 0, sd: 0 } });
    if (s.brawlers.a && s.brawlers.b) parts.push({ key: `pair:${s.brawlers.a}|${s.brawlers.b}`, coef: k / 2, prior: { mean: 0, sd: 0 } });
  }
  const est = reader.combo(parts);
  return { ...est, sets: list.length };
}

export function brawlerProfile(reader: FitReader, sets: MatchSet[], player: Player): BrawlerRow[] {
  const mine = sets.filter(s => playedIn(s, player));
  const by = new Map<string, MatchSet[]>();
  for (const s of mine) { const b = s.brawlers[player]!; by.set(b, [...(by.get(b) ?? []), s]); }
  return [...by.entries()].map(([brawler, list]) => {
    const est = personalEffect(reader, list, player, brawler, mine);
    return { brawler, sets: list.length, wins: list.filter(s => s.result === 'win').length, est, verdict: verdict(est, EVIDENCE.brawlerSets) };
  }).sort((a, b) => b.est.mean - a.est.mean || b.sets - a.sets);
}

export interface ModeRow { mode: ModeId; sets: number; wins: number; est: Estimate; verdict: Verdict }

/** Each mode compared with your own average across the modes you play. */
export function modeProfile(reader: FitReader, sets: MatchSet[], player: Player, modes: ModeId[]): ModeRow[] {
  const mine = sets.filter(s => playedIn(s, player));
  return modes.map(mode => {
    const list = mine.filter(s => s.mode === mode);
    const parts = [{ key: `pm:${player}:${mode}`, coef: 1, prior: { mean: 0, sd: PRIORS.mode } }];
    for (const m of modes) {
      const w = mine.filter(s => s.mode === m).length / Math.max(1, mine.length);
      if (w) parts.push({ key: `pm:${player}:${m}`, coef: -w, prior: { mean: 0, sd: PRIORS.mode } });
    }
    const est = { ...reader.combo(parts), sets: list.length };
    return { mode, sets: list.length, wins: list.filter(s => s.result === 'win').length, est, verdict: verdict(est, EVIDENCE.modeSets) };
  });
}

export interface StatHighlight { brawler: string; text: string; good: boolean; n: number }

/** Per-brawler stats that differ clearly from the player's own average on other brawlers. */
export function statHighlights(sets: MatchSet[], player: Player): StatHighlight[] {
  const lines = linesFor(sets, player).filter(l => l.perf);
  const brawlers = [...new Set(lines.map(l => l.brawler))];
  const metrics: { name: string; pick: (l: (typeof lines)[number]) => number | null; higherIsGood: boolean }[] = [
    { name: 'deaths per round', pick: l => (l.perf!.deaths == null ? null : l.perf!.deaths / l.set.rounds.length), higherIsGood: false },
    { name: 'kills per round', pick: l => (l.perf!.kills == null ? null : l.perf!.kills / l.set.rounds.length), higherIsGood: true },
    { name: 'damage per round', pick: l => (l.perf!.damage == null ? null : l.perf!.damage / l.set.rounds.length), higherIsGood: true },
  ];
  const out: StatHighlight[] = [];
  for (const b of brawlers) for (const m of metrics) {
    const mine = lines.filter(l => l.brawler === b).map(m.pick).filter((v): v is number => v != null);
    const rest = lines.filter(l => l.brawler !== b).map(m.pick).filter((v): v is number => v != null);
    if (mine.length < EVIDENCE.trendSets || rest.length < EVIDENCE.trendSets) continue;
    const z = welchZ(mine, rest);
    if (Math.abs(z) < Z_CREDIBLE) continue;
    const a = meanVar(mine).mean, r = meanVar(rest).mean;
    const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(2));
    out.push({ brawler: b, n: mine.length, good: (z > 0) === m.higherIsGood, text: `${fmt(a)} ${m.name} vs ${fmt(r)} on your other brawlers` });
  }
  return out.sort((x, y) => Number(x.good) - Number(y.good));
}

/* ----------------------------------------------------------------------- duo */

export interface PairRow { a: string; b: string; sets: number; wins: number; synergy: Estimate; verdict: Verdict; chance?: ReturnType<typeof setChance> }

export function duoPairs(reader: FitReader, sets: MatchSet[], settings: Settings, map?: { mode: ModeId; map: string }): PairRow[] {
  const by = new Map<string, MatchSet[]>();
  for (const s of sets) if (s.brawlers.a && s.brawlers.b) {
    const k = `${s.brawlers.a}|${s.brawlers.b}`;
    by.set(k, [...(by.get(k) ?? []), s]);
  }
  return [...by.entries()].map(([k, list]) => {
    const [a, b] = k.split('|');
    const synergy = reader.term(`pair:${k}`, { mean: 0, sd: PRIORS.pair });
    const mode = map?.mode ?? mostCommon(list.map(s => s.mode));
    const chance = setChance(reader, { mode, map: map?.map, brawlers: { a, b } }, settings);
    return { a, b, sets: list.length, wins: list.filter(s => s.result === 'win').length, synergy, chance,
      verdict: verdict(synergy, EVIDENCE.pairSets, ['Proven synergy', 'Anti-synergy']) };
  }).sort((x, y) => (y.chance?.p ?? 0) - (x.chance?.p ?? 0));
}

function mostCommon<T>(xs: T[]): T {
  const c = new Map<T, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/* --------------------------------------------------------------------- draft */

export interface DraftInput {
  mode: ModeId;
  map: string;
  picks: Partial<Record<Player, string>>;
  enemies: string[];
  bans: string[];
  rosterOnly: boolean;
}

export interface PickRow { brawler: string; chance: ReturnType<typeof setChance>; personal: Estimate; notes: string[] }

export function recommendPicks(reader: FitReader, settings: Settings, brawlers: string[], input: DraftInput, player: Player, limit = 8): PickRow[] {
  const partner = otherPlayer(player);
  const blocked = new Set([...input.bans, ...input.enemies, input.picks[partner]].filter(Boolean) as string[]);
  const roster = settings.roster[player];
  const pool = (input.rosterOnly && roster.length ? roster : brawlers).filter(b => !blocked.has(b));
  return pool.map(b => {
    const lineup: Lineup = { mode: input.mode, map: input.map, brawlers: { [player]: b, ...(input.picks[partner] ? { [partner]: input.picks[partner] } : {}) }, enemies: input.enemies };
    const chance = setChance(reader, lineup, settings);
    const personal = reader.term(`pb:${player}:${b}`, { mean: 0, sd: PRIORS.skill });
    const notes: string[] = [];
    if (personal.sets) notes.push(`${personal.sets} sets on it`); else notes.push('untested by you');
    for (const e of input.enemies) {
      const c = reader.term(`ctr:${b}:${e}`, { mean: counterPrior(settings, b, e), sd: PRIORS.counter });
      if (settings.counters[b]?.includes(e)) notes.push(`${e} is listed as a counter`);
      else if (c.sets >= EVIDENCE.counterSets && Math.abs(c.mean) > Z_CREDIBLE * c.sd) notes.push(c.mean > 0 ? `struggles vs ${e} (${c.sets} sets)` : `does well vs ${e} (${c.sets} sets)`);
    }
    for (const e of input.enemies) if (settings.counters[e]?.includes(b)) notes.push(`counters ${e} (your table)`);
    return { brawler: b, chance, personal, notes };
  }).sort((x, y) => y.chance.eta - x.chance.eta).slice(0, limit);
}

export interface ComboRow { a: string; b: string; chance: ReturnType<typeof setChance>; synergy: Estimate }

export function recommendCombos(reader: FitReader, settings: Settings, brawlers: string[], input: DraftInput, limit = 5): ComboRow[] {
  const topA = recommendPicks(reader, settings, brawlers, { ...input, picks: {} }, 'a', 10).map(r => r.brawler);
  const topB = recommendPicks(reader, settings, brawlers, { ...input, picks: {} }, 'b', 10).map(r => r.brawler);
  const rows: ComboRow[] = [];
  for (const a of topA) for (const b of topB) {
    if (a === b) continue;
    rows.push({ a, b, chance: setChance(reader, { mode: input.mode, map: input.map, brawlers: { a, b }, enemies: input.enemies }, settings),
      synergy: reader.term(`pair:${a}|${b}`, { mean: 0, sd: PRIORS.pair }) });
  }
  return rows.sort((x, y) => y.chance.eta - x.chance.eta).slice(0, limit);
}

export interface BanRow { brawler: string; threat: number; basis: string }

/** Enemy picks that would lower your chances most, given your current or best picks. */
export function recommendBans(reader: FitReader, settings: Settings, brawlers: string[], input: DraftInput, ours: Partial<Record<Player, string>>, limit = 5): BanRow[] {
  const blocked = new Set([...input.bans, ...input.enemies, ...Object.values(ours)].filter(Boolean) as string[]);
  return brawlers.filter(e => !blocked.has(e)).map(e => {
    const en = reader.term(`en:${e}`, { mean: 0, sd: PRIORS.enemy });
    let threat = tierLogit(settings, input.mode, e) + en.mean;
    const basis: string[] = [];
    for (const b of Object.values(ours)) {
      if (!b) continue;
      const listed = settings.counters[b]?.includes(e) ?? false;
      const c = reader.term(`ctr:${b}:${e}`, { mean: counterPrior(settings, b, e), sd: PRIORS.counter });
      threat += c.mean;
      if (listed) basis.push(`counters ${b} (your table)`);
      else if (c.sets >= EVIDENCE.counterSets && c.mean - Z_CREDIBLE * c.sd > 0) basis.push(`beats your ${b} (${c.sets} sets)`);
    }
    if (en.sets >= EVIDENCE.counterSets && en.mean - Z_CREDIBLE * en.sd > 0) basis.push(`tough for you (${en.sets} sets)`);
    else if (en.sets) basis.push(`faced ${en.sets}×, no clear edge`);
    basis.unshift(`meta tier ${settings.tiers[input.mode]?.[e] ?? 'B'}`);
    return { brawler: e, threat, basis: basis.join(' · ') };
  }).sort((x, y) => y.threat - x.threat).slice(0, limit);
}

export interface CounterRow { enemy: string; picks: { brawler: string; why: string }[] }

export function counterPicks(reader: FitReader, settings: Settings, brawlers: string[], input: DraftInput): CounterRow[] {
  return input.enemies.map(e => {
    const fromTable = (settings.counters[e] ?? []).filter(b => !input.bans.includes(b)).map(b => ({ brawler: b, why: 'your counter table' }));
    const learned = brawlers.map(b => ({ b, c: reader.term(`ctr:${b}:${e}`) }))
      .filter(x => x.c.sets >= EVIDENCE.counterSets && x.c.mean + Z_CREDIBLE * x.c.sd < 0)
      .sort((x, y) => x.c.mean - y.c.mean)
      .map(x => ({ brawler: x.b, why: `you do well vs ${e} (${x.c.sets} sets)` }));
    const seen = new Set<string>();
    return { enemy: e, picks: [...learned, ...fromTable].filter(p => !seen.has(p.brawler) && seen.add(p.brawler)).slice(0, 4) };
  });
}

/* -------------------------------------------------------------------- loadout */

export interface LoadoutOption { name: string; sets: number; wins: number; score: number }
export interface LoadoutAdvice { kind: 'Gadget' | 'Star Power'; options: LoadoutOption[]; pick?: string; why: string }

/** Gadget and Star Power advice from your own logged sets on that brawler (shrunk toward your overall win rate). */
export function loadoutAdvice(sets: MatchSet[], player: Player, brawler: string): LoadoutAdvice[] {
  const lines = linesFor(sets, player).filter(l => l.brawler === brawler && l.perf);
  const base = lines.length ? lines.filter(l => l.set.result === 'win').length / lines.length : 0.5;
  const build = (kind: LoadoutAdvice['kind'], known: string[], pick: (l: (typeof lines)[number]) => string | null): LoadoutAdvice => {
    const names = [...new Set([...known, ...lines.map(pick).filter((x): x is string => !!x)])];
    const options = names.map(name => {
      const ls = lines.filter(l => pick(l) === name);
      const wins = ls.filter(l => l.set.result === 'win').length;
      return { name, sets: ls.length, wins, score: (wins + 4 * base) / (ls.length + 4) };
    }).sort((a, b) => b.score - a.score || b.sets - a.sets);
    const tested = options.filter(o => o.sets >= 5);
    if (tested.length >= 2 && tested[0].score - tested[1].score >= 0.1) {
      return { kind, options, pick: tested[0].name, why: `${tested[0].wins}–${tested[0].sets - tested[0].wins} with it vs ${tested[1].wins}–${tested[1].sets - tested[1].wins} with ${tested[1].name}` };
    }
    const used = [...options].sort((a, b) => b.sets - a.sets)[0];
    return { kind, options, pick: used?.sets ? used.name : undefined, why: used?.sets ? 'Your usual pick. Not enough sets yet to compare options (needs 5+ each).' : 'No sets logged with a choice yet.' };
  };
  return [
    build('Gadget', gadgetsOf(brawler), l => l.perf!.gadget),
    build('Star Power', starPowersOf(brawler), l => l.perf!.starPower),
  ];
}
