/**
 * Recurring-problem detection. Every rule needs EVIDENCE.trendSets recent sets and a
 * one-sided 97.5%+ probability before it flags anything, so a couple of bad games never
 * trigger it on their own.
 */
import type { Issue } from '../data/drills';
import { EVIDENCE, MODE } from '../lib/constants';
import { playedIn } from '../lib/stats';
import type { MatchSet, ModeId, Performance, Player } from '../lib/types';
import { meanVar, normalCdf, probRateAbove, probRateLower, welchZ } from './prob';

export interface Flag {
  id: string;
  issue: Issue;
  player: Player;
  title: string;
  /** Plain-language evidence, including sample sizes. */
  detail: string;
  /** Sets the flag is based on. */
  n: number;
  /** Probability the problem is real, from the rule's test (0–1). */
  confidence: number;
}

const RECENT = EVIDENCE.trendSets * 2;
/** Probability a rule's test must reach before it flags (one-sided). */
export const TREND_CONFIDENCE = 0.975;
/** z for the mean-shift rules (one-sided 97.5%; Welch z runs a little hot on small samples). */
const TREND_Z = 1.96;
const SESSION_GAP_MS = 3 * 3_600_000;
const pct = (x: number) => `${Math.round(x * 100)}%`;

interface Line { s: MatchSet; perf: Performance }

/** Per-mode z-scores of a stat per round, against the player's own history in that mode. */
function zByMode(lines: Line[], pick: (p: Performance) => number | null): Map<Line, number> {
  const byMode = new Map<ModeId, { l: Line; v: number }[]>();
  for (const l of lines) {
    const raw = pick(l.perf);
    if (raw == null) continue;
    const list = byMode.get(l.s.mode) ?? [];
    list.push({ l, v: raw / l.s.rounds.length });
    byMode.set(l.s.mode, list);
  }
  const out = new Map<Line, number>();
  for (const list of byMode.values()) {
    if (list.length < 5) continue;
    const { mean, variance } = meanVar(list.map(x => x.v));
    const sd = Math.sqrt(variance);
    if (sd > 0) for (const x of list) out.set(x.l, (x.v - mean) / sd);
  }
  return out;
}

export function detectTrends(allSets: MatchSet[], player: Player, now = Date.now()): Flag[] {
  const sets = allSets.filter(s => playedIn(s, player)).sort((a, b) => a.playedAt - b.playedAt);
  const lines: Line[] = sets.filter(s => s.perf[player]).map(s => ({ s, perf: s.perf[player]! }));
  const recentLines = lines.slice(-RECENT), baseLines = lines.slice(0, -RECENT);
  const flags: Flag[] = [];
  const min = EVIDENCE.trendSets;

  // 1. Dying more than you used to.
  {
    const dpr = (ls: Line[]) => ls.filter(l => l.perf.deaths != null).map(l => l.perf.deaths! / l.s.rounds.length);
    const r = dpr(recentLines), b = dpr(baseLines);
    if (r.length >= min && b.length >= min) {
      const z = welchZ(r, b), mr = meanVar(r).mean, mb = meanVar(b).mean;
      if (z > TREND_Z && mr >= mb * 1.15) {
        flags.push({
          id: `${player}-deaths`, issue: 'deaths', player, n: r.length, confidence: normalCdf(z),
          title: 'Dying more than usual',
          detail: `${mr.toFixed(2)} deaths per round over your last ${r.length} sets, up from ${mb.toFixed(2)} across your ${b.length} sets before that.`,
        });
      }
    }
  }

  // 2. Objective output dropping (relative to your own average in each mode).
  const objZ = zByMode(lines, p => p.objective);
  {
    const r = recentLines.filter(l => objZ.has(l)).map(l => objZ.get(l)!);
    const b = baseLines.filter(l => objZ.has(l)).map(l => objZ.get(l)!);
    if (r.length >= min && b.length >= min) {
      const z = welchZ(r, b);
      if (z < -TREND_Z) {
        const modes = [...new Set(recentLines.filter(l => (objZ.get(l) ?? 0) < -0.5).map(l => MODE[l.s.mode].name))].slice(0, 3);
        flags.push({
          id: `${player}-objective`, issue: 'objective', player, n: r.length, confidence: normalCdf(-z),
          title: 'Objective output is down',
          detail: `Over your last ${r.length} sets, your objective numbers (gems, goals, safe damage, zone time…) are about ${Math.abs(meanVar(r).mean - meanVar(b).mean).toFixed(1)} standard deviations below your own average for each mode${modes.length ? `, mostly in ${modes.join(', ')}` : ''}.`,
        });
      }
    }
  }

  // 3. Winning fights but not converting them into objective.
  {
    const dmgZ = zByMode(lines, p => p.damage);
    const miss = (ls: Line[]) => {
      const scored = ls.filter(l => objZ.has(l) && dmgZ.has(l));
      return { k: scored.filter(l => dmgZ.get(l)! > 0.5 && objZ.get(l)! < -0.5).length, n: scored.length };
    };
    const r = miss(recentLines), b = miss(baseLines);
    if (r.n >= min && r.k / r.n >= 0.3) {
      const confidence = b.n >= min ? probRateLower(b.k, b.n, r.k, r.n) : probRateAbove(r.k, r.n, 0.2);
      if (confidence > TREND_CONFIDENCE) {
        flags.push({
          id: `${player}-convert`, issue: 'fighting-not-objective', player, n: r.n, confidence,
          title: 'Damage isn\'t turning into objective',
          detail: `In ${r.k} of your last ${r.n} sets, your damage was well above your usual while your objective number was well below it${b.n >= min ? ` (before: ${b.k} of ${b.n})` : ''}.`,
        });
      }
    }
  }

  const window = sets.slice(-40);
  const bo3 = window.filter(s => s.format === 'bo3' && s.rounds.length >= 2);

  // 4. Losing sets after winning Round 1.
  {
    let rw = 0, rn = 0;
    for (const s of sets) for (const x of s.rounds) { rn++; if (x === 'W') rw++; else if (x === 'D') rw += 0.5; }
    const q = rn ? rw / rn : 0.5, expected = (1 - q) ** 2;
    const wonR1 = bo3.filter(s => s.rounds[0] === 'W');
    const lost = wonR1.filter(s => s.result === 'loss').length;
    if (wonR1.length >= 8) {
      const confidence = probRateAbove(lost, wonR1.length, expected);
      if (confidence > TREND_CONFIDENCE && lost / wonR1.length >= expected + 0.1) {
        flags.push({
          id: `${player}-r1`, issue: 'r1-collapse', player, n: wonR1.length, confidence,
          title: 'Losing sets after winning Round 1',
          detail: `You went on to lose ${lost} of the ${wonR1.length} recent sets where you won Round 1 (${pct(lost / wonR1.length)}). With your ${pct(q)} round win rate, about ${pct(expected)} would be normal.`,
        });
      }
    }
  }

  // 5. Slow starts: Round 1 worse than later rounds.
  {
    let k1 = 0, n1 = 0, k2 = 0, n2 = 0;
    for (const s of bo3) s.rounds.forEach((x, i) => {
      const v = x === 'W' ? 1 : x === 'D' ? 0.5 : 0;
      if (i === 0) { k1 += v; n1++; } else { k2 += v; n2++; }
    });
    if (n1 >= min && n2 >= min) {
      const confidence = probRateLower(k1, n1, k2, n2);
      if (confidence > TREND_CONFIDENCE && k2 / n2 - k1 / n1 >= 0.1) {
        flags.push({
          id: `${player}-slow`, issue: 'slow-start', player, n: n1, confidence,
          title: 'Slow starts',
          detail: `You win ${pct(k1 / n1)} of first rounds but ${pct(k2 / n2)} of later rounds (last ${n1} best-of-3 sets).`,
        });
      }
    }
  }

  // 6. Tilt: worse right after a loss in the same session.
  {
    const recent = sets.slice(-60);
    let ka = 0, na = 0, ko = 0, no = 0;
    recent.forEach((s, i) => {
      const prev = recent[i - 1];
      const afterLoss = prev && prev.result === 'loss' && s.playedAt - prev.playedAt < SESSION_GAP_MS;
      const v = s.result === 'win' ? 1 : s.result === 'draw' ? 0.5 : 0;
      if (afterLoss) { ka += v; na++; } else { ko += v; no++; }
    });
    if (na >= 8 && no >= 8) {
      const confidence = probRateLower(ka, na, ko, no);
      if (confidence > TREND_CONFIDENCE && ko / no - ka / na >= 0.1) {
        flags.push({
          id: `${player}-tilt`, issue: 'tilt', player, n: na, confidence,
          title: 'Results drop right after a loss',
          detail: `You win ${pct(ka / na)} of sets queued right after a loss (${na} sets), compared with ${pct(ko / no)} otherwise.`,
        });
      }
    }
  }

  // 7. Elo sliding.
  {
    const readings = lines.filter(l => l.perf.eloAfter != null).slice(-12).map(l => ({ t: (l.s.playedAt - now) / 86_400_000, y: l.perf.eloAfter! }));
    if (readings.length >= 6) {
      const n = readings.length, mt = readings.reduce((s, r) => s + r.t, 0) / n, my = readings.reduce((s, r) => s + r.y, 0) / n;
      const sxx = readings.reduce((s, r) => s + (r.t - mt) ** 2, 0), sxy = readings.reduce((s, r) => s + (r.t - mt) * (r.y - my), 0);
      if (sxx > 0) {
        const slope = sxy / sxx;
        const resid = readings.reduce((s, r) => s + (r.y - my - slope * (r.t - mt)) ** 2, 0) / Math.max(1, n - 2);
        const t = slope / Math.sqrt(resid / sxx || 1e-9);
        const drop = readings[0].y - readings[n - 1].y;
        if (t < -2.5 && drop >= 50) {
          flags.push({
            id: `${player}-elo`, issue: 'elo-slide', player, n, confidence: normalCdf(-t),
            title: 'Elo trending down',
            detail: `Your last ${n} Elo readings fell from ${readings[0].y} to ${readings[n - 1].y}.`,
          });
        }
      }
    }
  }

  return flags.sort((a, b) => b.confidence - a.confidence);
}
