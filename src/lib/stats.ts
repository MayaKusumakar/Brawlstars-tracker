import { KNOWN_BRAWLERS } from './brawlerData';
import { BRAWLERS, TIER_PCT, isTier } from './constants';
import type { MatchSet, ModeId, Performance, Player, SetResult, Settings, Tier } from './types';

export const resultValue = (r: SetResult | 'W' | 'L' | 'D') => (r === 'win' || r === 'W' ? 1 : r === 'draw' || r === 'D' ? 0.5 : 0);

/** Share of sets won (draws count half), or null with none. */
export const setWinRate = (sets: MatchSet[]) =>
  sets.length ? sets.reduce((s, x) => s + resultValue(x.result), 0) / sets.length : null;

/** Share of rounds won across sets. */
export function roundWinRate(sets: MatchSet[]): number | null {
  let w = 0, n = 0;
  for (const s of sets) for (const r of s.rounds) { w += resultValue(r); n++; }
  return n ? w / n : null;
}

export const playedIn = (s: MatchSet, p: Player) => s.brawlers[p] != null;
export const isDuo = (s: MatchSet) => s.brawlers.a != null && s.brawlers.b != null;
/** The player played in this set but hasn't entered their stat line yet. */
export const awaitingStats = (s: MatchSet, p: Player) => playedIn(s, p) && !s.perf[p];

export type Who = 'both' | Player;
export const setsFor = (sets: MatchSet[], who: Who) => (who === 'both' ? sets : sets.filter(s => playedIn(s, who)));

/** A player's line in a set, with the set (for per-round normalisation). */
export interface Line { set: MatchSet; player: Player; brawler: string; perf: Performance | undefined }
export function linesFor(sets: MatchSet[], who: Who): Line[] {
  const out: Line[] = [];
  for (const s of sets) for (const p of ['a', 'b'] as Player[]) {
    if ((who === 'both' || who === p) && s.brawlers[p]) out.push({ set: s, player: p, brawler: s.brawlers[p]!, perf: s.perf[p] });
  }
  return out;
}

/** Mean of a per-round stat (set total ÷ rounds), skipping lines where it wasn't entered. */
export function perRound(lines: Line[], pick: (p: Performance) => number | null): number | null {
  let sum = 0, n = 0;
  for (const l of lines) {
    const v = l.perf ? pick(l.perf) : null;
    if (v != null && Number.isFinite(v)) { sum += v / l.set.rounds.length; n++; }
  }
  return n ? sum / n : null;
}

/** Kills per death over lines where both were entered. */
export function killDeath(lines: Line[]): number | null {
  let k = 0, d = 0, n = 0;
  for (const l of lines) if (l.perf?.kills != null && l.perf.deaths != null) { k += l.perf.kills; d += l.perf.deaths; n++; }
  return n ? k / Math.max(1, d) : null;
}

/** "W3", "L2" or "–" from sets sorted oldest first. */
export function streak(sorted: MatchSet[]): string {
  if (!sorted.length) return '–';
  const last = sorted[sorted.length - 1].result;
  let n = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].result === last; i--) n++;
  return (last === 'win' ? 'W' : last === 'loss' ? 'L' : 'D') + n;
}

export const record = (sets: MatchSet[]) => {
  const w = sets.filter(s => s.result === 'win').length, l = sets.filter(s => s.result === 'loss').length;
  const d = sets.length - w - l;
  return `${w}–${l}${d ? `–${d}` : ''}`;
};

export function allBrawlers(sets: MatchSet[]): string[] {
  const all = new Set([...BRAWLERS, ...KNOWN_BRAWLERS]);
  for (const s of sets) for (const b of [s.brawlers.a, s.brawlers.b, ...s.allies, ...s.enemies]) if (b) all.add(b);
  return [...all].sort((a, b) => a.localeCompare(b));
}

/** Match a typed name to a known brawler, ignoring case; keep custom names as typed. */
export function normalizeBrawler(input: string, known: string[]): string {
  const name = input.trim();
  if (!name) return '';
  return known.find(b => b.toLowerCase() === name.toLowerCase()) ?? name.slice(0, 40);
}

export const tierOf = (settings: Settings, mode: ModeId, brawler: string): Tier => {
  const t = settings.tiers[mode]?.[brawler];
  return isTier(t) ? t : 'B';
};

export const logit = (p: number) => Math.log(p / (1 - p));
export const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
/** A tier as a log-odds shift from an even matchup (S ≈ +0.24, D ≈ −0.24). */
export const tierLogit = (settings: Settings, mode: ModeId, brawler: string) => logit(TIER_PCT[tierOf(settings, mode, brawler)]);
