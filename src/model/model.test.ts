import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, EVIDENCE, resultOf } from '../lib/constants';
import { makeSampleSets } from '../lib/sample';
import type { MatchSet, Round } from '../lib/types';
import { brawlerProfile, duoPairs, verdict } from './insights';
import { cholesky, counterPrior, fitModel, FitReader, PRIORS, setWinChance } from './model';
import { betaCdf, probRateAbove } from './prob';
import { detectTrends } from './trends';

const NOW = Date.UTC(2026, 11, 9);
let n = 0;
function set(partial: Partial<MatchSet> & { rounds: Round[] }): MatchSet {
  return {
    id: `t${n++}`, mode: 'ko', map: 'Out in the Open', format: 'bo3', result: resultOf(partial.rounds),
    brawlers: { a: 'Piper' }, allies: ['Poco', 'Bea'], enemies: ['Mandy', 'Byron', 'Angelo'], ourBans: [], enemyBans: [],
    firstPick: null, notes: '', createdBy: 'a', playedAt: NOW - n * 3_600_000, perf: {}, ...partial,
  };
}

describe('evidence gates', () => {
  it('two losses on a brawler is not a verdict', () => {
    const sets = [set({ rounds: ['L', 'L'], brawlers: { a: 'Mortis' } }), set({ rounds: ['L', 'L'], brawlers: { a: 'Mortis' } })];
    const reader = new FitReader(fitModel(sets, DEFAULT_SETTINGS, NOW));
    const row = brawlerProfile(reader, sets, 'a').find(r => r.brawler === 'Mortis')!;
    expect(row.verdict.kind).toBe('early');
    // The estimate moves a little, but stays well inside the prior.
    expect(Math.abs(row.est.mean)).toBeLessThan(0.35);
  });

  it('a coin-flip record over many sets is "no clear difference", not a weakness', () => {
    let seed = 3;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const sets = Array.from({ length: 40 }, () => {
      const rounds: Round[] = [];
      let w = 0, l = 0;
      while (w < 2 && l < 2) { const r: Round = rand() < 0.5 ? 'W' : 'L'; rounds.push(r); if (r === 'W') w++; else l++; }
      return set({ rounds, brawlers: { a: 'Gene' } });
    });
    const reader = new FitReader(fitModel(sets, DEFAULT_SETTINGS, NOW));
    const row = brawlerProfile(reader, sets, 'a')[0];
    expect(row.sets).toBe(40);
    expect(['neutral', 'strength', 'weakness']).toContain(row.verdict.kind);
    expect(row.verdict.kind).toBe('neutral');
  });

  it('verdict needs both enough sets and an interval that clears zero', () => {
    expect(verdict({ mean: 1, sd: 0.1, sets: EVIDENCE.brawlerSets - 1, learned: true }, EVIDENCE.brawlerSets).kind).toBe('early');
    expect(verdict({ mean: 0.3, sd: 0.25, sets: 30, learned: true }, EVIDENCE.brawlerSets).kind).toBe('neutral');
    expect(verdict({ mean: 0.6, sd: 0.2, sets: 30, learned: true }, EVIDENCE.brawlerSets).kind).toBe('strength');
    expect(verdict({ mean: -0.6, sd: 0.2, sets: 30, learned: true }, EVIDENCE.brawlerSets).kind).toBe('weakness');
  });
});

describe('model recovers the effects planted in the sample data', () => {
  const sets = makeSampleSets();
  const reader = new FitReader(fitModel(sets, DEFAULT_SETTINGS));
  const row = (p: 'a' | 'b', b: string) => brawlerProfile(reader, sets, p).find(r => r.brawler === b)!;

  it('orders personal brawler effects the right way round', () => {
    expect(row('a', 'Piper').est.mean).toBeGreaterThan(row('a', 'Mortis').est.mean);
    expect(row('b', 'Sandy').est.mean).toBeGreaterThan(row('b', 'Bull').est.mean);
  });

  it('only labels a strength once there is plenty of evidence', () => {
    expect(row('b', 'Sandy').sets).toBeGreaterThan(80);
    expect(row('b', 'Sandy').verdict.kind).toBe('strength');
    for (const r of brawlerProfile(reader, sets, 'a')) if (r.sets < EVIDENCE.brawlerSets) expect(r.verdict.kind).toBe('early');
  });

  it('ranks the real synergy above the anti-synergy', () => {
    expect(reader.term('pair:Gene|Sandy').mean).toBeGreaterThan(reader.term('pair:Piper|Bull').mean);
    const pairs = duoPairs(reader, sets, DEFAULT_SETTINGS);
    expect(pairs.find(p => p.a === 'Gene' && p.b === 'Sandy')!.sets).toBeGreaterThan(20);
  });

  it('flags the recent rise in deaths', () => {
    const flags = detectTrends(sets, 'a');
    expect(flags.map(f => f.issue)).toContain('deaths');
  });
});

describe('trend rules stay quiet on noise', () => {
  it('raises at most a rare false flag on stationary random data', () => {
    let flagged = 0;
    for (let trial = 0; trial < 40; trial++) {
      let seed = 1000 + trial;
      const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const normal = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
      const sets = Array.from({ length: 60 }, (_, i) => {
        const rounds: Round[] = [];
        let w = 0, l = 0;
        while (w < 2 && l < 2) { const r: Round = rand() < 0.5 ? 'W' : 'L'; rounds.push(r); if (r === 'W') w++; else l++; }
        const k = rounds.length;
        return set({
          rounds, playedAt: NOW - (60 - i) * 5 * 3_600_000,
          perf: { a: { player: 'a', gadget: null, starPower: null, kills: Math.max(0, Math.round(k * (2 + normal()))), deaths: Math.max(0, Math.round(k * (1.5 + normal() * 0.7))),
            damage: Math.round(k * (7000 + normal() * 2000)), healing: 0, damageTaken: Math.round(k * 6000), objective: Math.max(0, Math.round(k * (2 + normal()))),
            starPlayerRounds: 0, eloAfter: null, notes: '' } },
        });
      });
      flagged += detectTrends(sets, 'a', NOW).length;
    }
    // Seven rules, each needing 97.5%+ one-sided evidence and a minimum effect size.
    expect(flagged / 40).toBeLessThan(0.2);
  });
});

describe('counter table', () => {
  // counters[X] lists brawlers that beat X.
  const settings = { ...DEFAULT_SETTINGS, counters: { Piper: ['Mortis'], Mandy: ['Piper'] } };
  it('penalises your brawler when the enemy is listed as its counter', () => {
    expect(counterPrior(settings, 'Piper', 'Mortis')).toBeCloseTo(PRIORS.counterTable);
  });
  it('rewards your brawler when it is listed as a counter to the enemy', () => {
    expect(counterPrior(settings, 'Piper', 'Mandy')).toBeCloseTo(-PRIORS.counterTable);
  });
  it('is neutral for unlisted matchups', () => {
    expect(counterPrior(settings, 'Gene', 'Mortis')).toBe(0);
  });
});

describe('math helpers', () => {
  it('Cholesky reproduces the matrix', () => {
    const A = new Float64Array([4, 2, 0.6, 2, 2, 0.5, 0.6, 0.5, 3]);
    const L = cholesky(A, 3);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += L[i * 3 + k] * L[j * 3 + k];
      expect(s).toBeCloseTo(A[i * 3 + j], 10);
    }
  });

  it('set win chance from round win chance', () => {
    expect(setWinChance(0.5)).toBeCloseTo(0.5);
    expect(setWinChance(0.6)).toBeCloseTo(0.648);
  });

  it('beta CDF', () => {
    expect(betaCdf(0.5, 2, 2)).toBeCloseTo(0.5);
    expect(probRateAbove(0, 0, 0.5)).toBeCloseTo(0.5);
    expect(probRateAbove(9, 10, 0.5)).toBeGreaterThan(0.99);
  });
});
