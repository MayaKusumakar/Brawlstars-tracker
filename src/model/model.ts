/**
 * Bayesian logistic model of round outcomes.
 *
 * Each round of a set is one observation (W = 1, L = 0, D = 0.5). Its log-odds is
 *
 *   η = offset + base
 *       + Σ_players [ skill(player, brawler) + mode(player, mode) + mapSkill(player, brawler, map) ]
 *       + pair(brawlerA, brawlerB)                      (only when you duo)
 *       + map(mode, map)
 *       − Σ_enemies [ enemy(e) + Σ_players counter(brawler, e) ]
 *
 * offset = meta tiers of our three brawlers − meta tiers of the enemy's three (fixed, not learned).
 * Every learned term has a Gaussian prior centred on 0, except counters, which start from the
 * hand-edited counter table (see counterPrior). That shrinkage is what keeps two losses from becoming a verdict.
 *
 * Fit: Newton–Raphson to the posterior mode (MAP), then a Laplace approximation for the
 * uncertainty. Older games count less (weight halves every HALF_LIFE_DAYS).
 */
import { DAY_MS, HALF_LIFE_DAYS } from '../lib/constants';
import { tierLogit } from '../lib/stats';
import type { MatchSet, ModeId, Player, Settings } from '../lib/types';

export interface Term {
  key: string;
  /** Feature value (+1 helps us, −1 hurts us). */
  x: number;
  priorMean: number;
  priorSd: number;
  /** Sets needed before this term is learned rather than left at its prior. */
  minSets: number;
}

/** The parts of a set the model needs. Draft and duo views build hypothetical ones. */
export interface Lineup {
  mode: ModeId;
  map?: string;
  brawlers: Partial<Record<Player, string>>;
  allies?: string[];
  enemies?: string[];
}

export const PRIORS = {
  base: 0.5, skill: 0.45, mode: 0.25, mapSkill: 0.25, pair: 0.3, map: 0.2, enemy: 0.3, counter: 0.3,
  /** Prior log-odds shift when the counter table lists a matchup (either direction). */
  counterTable: 0.35,
} as const;

/**
 * Prior for the counter term of our brawler `b` against enemy `e`, from the counter table
 * (`counters[X]` lists brawlers that beat X): positive when the enemy is listed as beating
 * your brawler, negative when your brawler is listed as beating the enemy.
 */
export function counterPrior(settings: Settings, b: string, e: string): number {
  return ((settings.counters[b]?.includes(e) ? 1 : 0) - (settings.counters[e]?.includes(b) ? 1 : 0)) * PRIORS.counterTable;
}

export function lineupTerms(l: Lineup, settings: Settings): { offset: number; terms: Term[] } {
  const terms: Term[] = [{ key: 'base', x: 1, priorMean: 0, priorSd: PRIORS.base, minSets: 1 }];
  let offset = 0;
  const enemies = l.enemies ?? [];
  for (const p of ['a', 'b'] as Player[]) {
    const b = l.brawlers[p];
    if (!b) continue;
    offset += tierLogit(settings, l.mode, b);
    terms.push({ key: `pb:${p}:${b}`, x: 1, priorMean: 0, priorSd: PRIORS.skill, minSets: 1 });
    terms.push({ key: `pm:${p}:${l.mode}`, x: 1, priorMean: 0, priorSd: PRIORS.mode, minSets: 1 });
    if (l.map) terms.push({ key: `pbm:${p}:${b}:${l.map}`, x: 1, priorMean: 0, priorSd: PRIORS.mapSkill, minSets: 2 });
    for (const e of enemies) {
      terms.push({ key: `ctr:${b}:${e}`, x: -1, priorMean: counterPrior(settings, b, e), priorSd: PRIORS.counter, minSets: 2 });
    }
  }
  if (l.brawlers.a && l.brawlers.b) terms.push({ key: `pair:${l.brawlers.a}|${l.brawlers.b}`, x: 1, priorMean: 0, priorSd: PRIORS.pair, minSets: 1 });
  if (l.map) terms.push({ key: `map:${l.mode}:${l.map}`, x: 1, priorMean: 0, priorSd: PRIORS.map, minSets: 1 });
  for (const a of l.allies ?? []) offset += tierLogit(settings, l.mode, a);
  for (const e of enemies) {
    offset -= tierLogit(settings, l.mode, e);
    terms.push({ key: `en:${e}`, x: -1, priorMean: 0, priorSd: PRIORS.enemy, minSets: 1 });
  }
  return { offset, terms };
}

export interface Fit {
  keys: string[];
  /** Posterior mode for each learned term. */
  mean: Float64Array;
  /** Inverse Cholesky factor of the posterior precision (dense, row-major, lower). Var(cᵀθ) = ‖L⁻¹c‖². */
  linv: Float64Array;
  /** Distinct sets each learned term appears in. */
  sets: Record<string, number>;
  rounds: number;
  setCount: number;
  iterations: number;
}

export interface Estimate { mean: number; sd: number; sets: number; learned: boolean }

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export function fitModel(sets: MatchSet[], settings: Settings, now = Date.now()): Fit {
  // 1. Features per set, and how many sets each term appears in.
  const rows = sets.map(s => ({ s, ...lineupTerms(s, settings) }));
  const count: Record<string, number> = {};
  for (const r of rows) for (const k of new Set(r.terms.map(t => t.key))) count[k] = (count[k] ?? 0) + 1;

  // 2. Learn a term once it has enough sets; otherwise fold its prior mean into the offset.
  const index = new Map<string, number>();
  const prior: { mean: number; sd: number }[] = [];
  for (const r of rows) for (const t of r.terms) {
    if ((count[t.key] ?? 0) >= t.minSets && !index.has(t.key)) { index.set(t.key, prior.length); prior.push({ mean: t.priorMean, sd: t.priorSd }); }
  }
  const n = prior.length;
  const obs = rows.map(r => {
    let offset = r.offset;
    const idx: number[] = [], val: number[] = [];
    for (const t of r.terms) {
      const i = index.get(t.key);
      if (i == null) offset += t.x * t.priorMean;
      else { idx.push(i); val.push(t.x); }
    }
    const w = Math.pow(0.5, Math.max(0, now - r.s.playedAt) / (HALF_LIFE_DAYS * DAY_MS));
    let y = 0;
    for (const x of r.s.rounds) y += x === 'W' ? 1 : x === 'D' ? 0.5 : 0;
    return { offset, idx, val, w, y, k: r.s.rounds.length };
  });

  // 3. Newton–Raphson on the log posterior.
  const theta = new Float64Array(prior.map(p => p.mean));
  const tau = prior.map(p => 1 / (p.sd * p.sd));
  const A = new Float64Array(n * n);
  const g = new Float64Array(n);
  const build = () => {
    A.fill(0);
    for (let i = 0; i < n; i++) { A[i * n + i] = tau[i]; g[i] = -tau[i] * (theta[i] - prior[i].mean); }
    for (const o of obs) {
      let eta = o.offset;
      for (let j = 0; j < o.idx.length; j++) eta += theta[o.idx[j]] * o.val[j];
      const p = sigmoid(eta);
      const resid = o.w * (o.y - o.k * p), curv = o.w * o.k * p * (1 - p);
      for (let j = 0; j < o.idx.length; j++) {
        const a = o.idx[j], va = o.val[j];
        g[a] += resid * va;
        for (let m = 0; m < o.idx.length; m++) A[a * n + o.idx[m]] += curv * va * o.val[m];
      }
    }
  };
  let iterations = 0;
  for (; iterations < 30; iterations++) {
    build();
    const L = cholesky(A, n);
    const step = solveCholesky(L, g, n);
    let maxStep = 0;
    for (let i = 0; i < n; i++) { theta[i] += step[i]; maxStep = Math.max(maxStep, Math.abs(step[i])); }
    if (maxStep < 1e-7) break;
  }

  // 4. Laplace approximation: covariance = (posterior precision)⁻¹ at the mode.
  build();
  const linv = invertLower(cholesky(A, n), n);
  const keys = [...index.keys()];
  const setsOut: Record<string, number> = {};
  for (const k of keys) setsOut[k] = count[k] ?? 0;
  return { keys, mean: theta, linv, sets: setsOut, rounds: obs.reduce((s, o) => s + o.k, 0), setCount: sets.length, iterations: iterations + 1 };
}

/* ------------------------------------------------------------- reading a fit */

export class FitReader {
  private index: Map<string, number>;
  readonly n: number;
  readonly fit: Fit;
  constructor(fit: Fit) {
    this.fit = fit;
    this.index = new Map(fit.keys.map((k, i) => [k, i]));
    this.n = fit.keys.length;
  }

  /** One term's estimate (its prior if it hasn't been learned yet). */
  term(key: string, prior: { mean: number; sd: number } = { mean: 0, sd: PRIORS.skill }): Estimate {
    const i = this.index.get(key);
    if (i == null) return { mean: prior.mean, sd: prior.sd, sets: 0, learned: false };
    return { mean: this.fit.mean[i], sd: Math.sqrt(this.variance([[i, 1]])), sets: this.fit.sets[key] ?? 0, learned: true };
  }

  /**
   * Estimate of a weighted sum of terms, e.g. "your Piper effect including the pairs and maps
   * you actually play it with". Terms not learned yet contribute their prior.
   */
  combo(parts: { key: string; coef: number; prior?: { mean: number; sd: number } }[]): Estimate {
    let mean = 0, extraVar = 0, sets = 0;
    const c = new Map<number, number>();
    for (const { key, coef, prior = { mean: 0, sd: PRIORS.skill } } of parts) {
      const i = this.index.get(key);
      if (i == null) { mean += coef * prior.mean; extraVar += coef * coef * prior.sd * prior.sd; }
      else { mean += coef * this.fit.mean[i]; c.set(i, (c.get(i) ?? 0) + coef); }
    }
    for (const p of parts) sets = Math.max(sets, this.fit.sets[p.key] ?? 0);
    return { mean, sd: Math.sqrt(this.variance([...c.entries()]) + extraVar), sets, learned: c.size > 0 };
  }

  /** Predicted log-odds of winning a round with this lineup, with its standard deviation. */
  predict(l: Lineup, settings: Settings): { eta: number; sd: number } {
    const { offset, terms } = lineupTerms(l, settings);
    let eta = offset, extraVar = 0;
    const c: [number, number][] = [];
    for (const t of terms) {
      const i = this.index.get(t.key);
      if (i == null) { eta += t.x * t.priorMean; extraVar += t.priorSd * t.priorSd; }
      else { eta += t.x * this.fit.mean[i]; c.push([i, t.x]); }
    }
    return { eta, sd: Math.sqrt(this.variance(c) + extraVar) };
  }

  /** Var(Σ c_i θ_i) = ‖L⁻¹c‖² for a sparse c. */
  private variance(c: [number, number][]): number {
    const n = this.n, Li = this.fit.linv;
    let v = 0;
    const lo = c.length ? Math.min(...c.map(([i]) => i)) : n;
    for (let r = lo; r < n; r++) {
      let z = 0;
      for (const [i, x] of c) if (i <= r) z += Li[r * n + i] * x;
      v += z * z;
    }
    return v;
  }
}

/** Chance of winning a best-of-3 set when each round is won with probability p. */
export const setWinChance = (p: number) => p * p * (3 - 2 * p);

/* ---------------------------------------------------------------- linear algebra */

/** Cholesky factor (lower, row-major) of a symmetric positive-definite matrix. */
export function cholesky(A: Float64Array, n: number): Float64Array {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k];
      if (i === j) L[i * n + i] = Math.sqrt(Math.max(s, 1e-12));
      else L[i * n + j] = s / L[j * n + j];
    }
  }
  return L;
}

function solveCholesky(L: Float64Array, b: Float64Array, n: number): Float64Array {
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * x[k]; x[i] = s / L[i * n + i]; }
  return x;
}

function invertLower(L: Float64Array, n: number): Float64Array {
  const X = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    X[i * n + i] = 1 / L[i * n + i];
    for (let j = 0; j < i; j++) {
      let s = 0;
      for (let k = j; k < i; k++) s += L[i * n + k] * X[k * n + j];
      X[i * n + j] = -s / L[i * n + i];
    }
  }
  return X;
}
