import { gadgetsOf, starPowersOf } from './brawlerData';
import { DAY_MS, DEFAULT_MAPS, MODES, resultOf } from './constants';
import { sigmoid } from './stats';
import type { MatchSet, ModeId, Performance, Player, Round } from './types';

/**
 * Made-up sets for previewing the app (never saved). They're drawn from a known
 * "true" model, so you can check the analytics find these effects and ignore noise:
 *   - Player 1 is strong on Piper and weak on Mortis.
 *   - Player 2 is strong on Sandy and weak on Bull.
 *   - Gene + Sandy together is a real synergy; Piper + Bull is an anti-synergy.
 *   - Enemy Mandy is a strong pick; enemy Mortis counters Piper.
 *   - Recently, Player 1 dies more, and the team tends to lose sets after winning Round 1.
 */
export function makeSampleSets(): MatchSet[] {
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const normal = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

  const pool: Record<Player, Record<ModeId, string[]>> = {
    a: { gem: ['Gene', 'Tara', 'Piper'], ball: ['Mortis', 'Gene', 'Melodie'], heist: ['Colt', 'Piper'], bounty: ['Piper', 'Belle'], zone: ['Gene', 'Emz'], ko: ['Piper', 'Mortis', 'Byron'] },
    b: { gem: ['Sandy', 'Pam'], ball: ['Bull', 'Sandy', 'Frank'], heist: ['Bull', 'Rico'], bounty: ['Sandy', 'Angelo'], zone: ['Sandy', 'Lou'], ko: ['Bull', 'Mandy', 'Sandy'] },
  };
  const skill: Record<string, number> = { 'a:Piper': 0.5, 'a:Mortis': -0.5, 'b:Sandy': 0.4, 'b:Bull': -0.4 };
  const synergy: Record<string, number> = { 'Gene|Sandy': 0.6, 'Piper|Bull': -0.5 };
  const enemyPool = ['Mandy', 'Mortis', 'Angelo', 'Byron', 'Rico', 'Gus', 'Belle', 'Tara', 'Pam', 'Draco', 'Melodie', 'Lou', 'Bibi', 'Spike', 'Crow'];
  const enemyStrength: Record<string, number> = { Mandy: 0.3 };
  const counter: Record<string, number> = { 'Piper:Mortis': 0.6 };
  const randoms = ['Poco', 'Bea', 'Gale', 'Max', 'Brock', 'Nita'];

  const N = 240, now = Date.now(), out: MatchSet[] = [];
  // Sessions of 3–6 sets about 20 minutes apart, a day or two between sessions.
  // A separate seeded stream, so the timing doesn't change the outcomes drawn below.
  let tSeed = 7;
  const tRand = () => ((tSeed = (tSeed * 16807) % 2147483647) - 1) / 2147483646;
  const times: number[] = [];
  for (let t = now - 2 * 3_600_000; times.length < N; t -= (0.5 + tRand() * 1.2) * DAY_MS) {
    for (let k = 3 + Math.floor(tRand() * 4); k > 0 && times.length < N; k--) { times.push(t); t -= (14 + tRand() * 12) * 60_000; }
  }
  times.reverse();
  let eloA = 1500, eloB = 1440;
  for (let i = 0; i < N; i++) {
    const recent = i >= N - 40;
    const mode = pick(MODES).id;
    const map = pick(DEFAULT_MAPS[mode]);
    const duo = rand() < 0.85;
    const solo: Player = rand() < 0.5 ? 'a' : 'b';
    const brawlers: Partial<Record<Player, string>> = {};
    if (duo || solo === 'a') brawlers.a = pick(pool.a[mode]);
    if (duo || solo === 'b') {
      // Duos settle into favourite pairs, so pairs get enough sets for the model to judge.
      const fav = brawlers.a === 'Gene' && pool.b[mode].includes('Sandy') ? 'Sandy' : brawlers.a === 'Piper' && pool.b[mode].includes('Bull') ? 'Bull' : null;
      let b = fav && rand() < 0.75 ? fav : pick(pool.b[mode]);
      if (b === brawlers.a) b = pool.b[mode].find(x => x !== brawlers.a) ?? 'Poco';
      brawlers.b = b;
    }
    const taken = new Set(Object.values(brawlers));
    const enemies: string[] = [];
    while (enemies.length < 3) { const e = pick(enemyPool); if (!taken.has(e) && !enemies.includes(e)) enemies.push(e); }
    const allies = Array.from({ length: duo ? 1 : 2 }, () => pick(randoms));

    let eta = 0;
    for (const p of ['a', 'b'] as Player[]) {
      const b = brawlers[p];
      if (!b) continue;
      eta += skill[`${p}:${b}`] ?? 0;
      for (const e of enemies) eta -= counter[`${b}:${e}`] ?? 0;
    }
    if (brawlers.a && brawlers.b) eta += synergy[`${brawlers.a}|${brawlers.b}`] ?? 0;
    for (const e of enemies) eta -= enemyStrength[e] ?? 0;

    const rounds: Round[] = [];
    let w = 0, l = 0;
    while (w < 2 && l < 2) {
      const collapse = recent && rounds[0] === 'W' ? -1.4 : 0;
      const r: Round = rand() < sigmoid(eta + collapse) ? 'W' : 'L';
      rounds.push(r);
      if (r === 'W') w++; else l++;
    }
    const result = resultOf(rounds);
    const perf: Partial<Record<Player, Performance>> = {};
    for (const p of ['a', 'b'] as Player[]) {
      const b = brawlers[p];
      if (!b || (i === N - 1 && p === 'b')) continue; // the newest set is still waiting for Player 2's stats
      const n = rounds.length;
      const extraDeaths = p === 'a' && recent ? 1.2 : 0;
      if (p === 'a') eloA += result === 'win' ? 24 : -20; else eloB += result === 'win' ? 24 : -20;
      perf[p] = {
        player: p,
        gadget: gadgetsOf(b)[i % 2] ?? null,
        starPower: starPowersOf(b)[0] ?? null,
        kills: Math.max(0, Math.round(n * (2.2 + (result === 'win' ? 0.8 : 0) + normal() * 0.8))),
        deaths: Math.max(0, Math.round(n * (1.4 + extraDeaths + (result === 'loss' ? 0.6 : 0) + normal() * 0.6))),
        damage: Math.max(0, Math.round(n * (7000 + normal() * 2200 + (result === 'win' ? 1200 : 0)))),
        healing: ['Pam', 'Byron', 'Poco'].includes(b) ? Math.round(n * (3000 + normal() * 800)) : 0,
        damageTaken: Math.max(0, Math.round(n * (6500 + normal() * 2000))),
        objective: mode === 'heist' ? Math.round(n * (9000 + normal() * 3000)) : Math.max(0, Math.round(n * ((mode === 'zone' ? 20 : 2) + normal()))),
        starPlayerRounds: Math.min(n, Math.round(rand() * (result === 'win' ? 1.6 : 0.6))),
        eloAfter: i % 3 === 0 ? (p === 'a' ? eloA : eloB) : null,
        notes: '',
      };
    }
    out.push({
      id: `sample-${i}`, mode, map, format: 'bo3', rounds, result, brawlers, allies, enemies,
      ourBans: rand() < 0.5 ? [pick(enemyPool)] : [], enemyBans: rand() < 0.5 ? [pick(['Piper', 'Sandy', 'Gene', 'Angelo'])] : [],
      firstPick: rand() < 0.3 ? rand() < 0.5 : null, notes: '', createdBy: brawlers.a ? 'a' : 'b',
      playedAt: Math.round(times[i] - rand() * 120_000), perf,
    });
  }
  return out;
}
