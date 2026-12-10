import { BRAWLERS, DAY_MS, DEFAULT_MAPS, HALF_LIFE_DAYS, MODES, PRIOR_GAMES, TIER_PCT, isTier } from './constants';
import type { Game, ModeId, Player, Result, Settings, Tier } from './types';

export const resultValue = (r: Result) => (r === 'win' ? 1 : r === 'draw' ? 0.5 : 0);

/** Share of games won (draws count half), or null with no games. */
export const winRate = (games: Game[]) =>
  games.length ? games.reduce((s, g) => s + resultValue(g.result), 0) / games.length : null;

/** Mean of a stat, skipping games where it wasn't entered. */
export function average(games: Game[], pick: (g: Game) => number | null): number | null {
  let sum = 0, n = 0;
  for (const g of games) {
    const v = pick(g);
    if (v != null && Number.isFinite(v)) { sum += v; n++; }
  }
  return n ? sum / n : null;
}

/** Kills per death over games where both were entered. */
export function killDeath(games: Game[]): number | null {
  let k = 0, d = 0, n = 0;
  for (const g of games) if (g.kills != null && g.deaths != null) { k += g.kills; d += g.deaths; n++; }
  return n ? k / Math.max(1, d) : null;
}

/** "W3", "L2" or "–" from games sorted oldest first. */
export function streak(sorted: Game[]): string {
  if (!sorted.length) return '–';
  const last = sorted[sorted.length - 1].result;
  let n = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].result === last; i--) n++;
  return (last === 'win' ? 'W' : last === 'loss' ? 'L' : 'D') + n;
}

export const byBrawler = (games: Game[]) => {
  const out: Record<string, Game[]> = {};
  for (const g of games) (out[g.brawler] ??= []).push(g);
  return out;
};

export const allBrawlers = (games: Game[]) => {
  const set = new Set(BRAWLERS);
  for (const g of games) if (g.brawler) set.add(g.brawler);
  return [...set].sort((a, b) => a.localeCompare(b));
};

/** Match a typed name to a known brawler, ignoring case; keep custom names as typed. */
export function normalizeBrawler(input: string, games: Game[]): string {
  const name = input.trim();
  if (!name) return '';
  return allBrawlers(games).find(b => b.toLowerCase() === name.toLowerCase()) ?? name.slice(0, 40);
}

export const tierOf = (settings: Settings, mode: ModeId, brawler: string): Tier => {
  const t = settings.tiers[mode]?.[brawler];
  return isTier(t) ? t : 'B';
};

/* ---------------------------------------------------------------- pick score */

/** [weighted wins, weighted games, wins, losses, games] */
type Tally = [number, number, number, number, number];
const ZERO: Tally = [0, 0, 0, 0, 0];
interface BrawlerTally { all: Tally; mode: Partial<Record<ModeId, Tally>>; map: Record<string, Tally> }

export function tallyForPlayer(games: Game[], player: Player, now = Date.now()): Record<string, BrawlerTally> {
  const out: Record<string, BrawlerTally> = {};
  for (const g of games) {
    if (g.player !== player || !g.brawler) continue;
    const w = Math.pow(0.5, Math.max(0, now - g.playedAt) / (HALF_LIFE_DAYS * DAY_MS));
    const v = resultValue(g.result);
    const b = (out[g.brawler] ??= { all: [0, 0, 0, 0, 0], mode: {}, map: {} });
    const mapKey = `${g.mode}|${g.map}`;
    for (const t of [b.all, (b.mode[g.mode] ??= [0, 0, 0, 0, 0]), (b.map[mapKey] ??= [0, 0, 0, 0, 0])]) {
      t[0] += w * v; t[1] += w;
      if (g.result === 'win') t[2]++;
      if (g.result === 'loss') t[3]++;
      t[4]++;
    }
  }
  return out;
}

export interface PickScore {
  brawler: string;
  tier: Tier;
  /** Estimated win chance on this map. */
  p: number;
  /** One standard error. */
  sd: number;
  all: Tally;
  inMode: Tally;
  here: Tally;
}

/**
 * Blend from broad to narrow, counting each game once:
 * tier prior -> games on other modes -> other maps of this mode -> this map.
 * Each step: (weighted wins + K * step above) / (weighted games + K).
 */
export function pickScore(tally: Record<string, BrawlerTally>, settings: Settings, brawler: string, mode: ModeId, map: string): PickScore {
  const K = PRIOR_GAMES;
  const tier = tierOf(settings, mode, brawler);
  const t = tally[brawler];
  const all = t?.all ?? ZERO, inMode = t?.mode[mode] ?? ZERO, here = t?.map[`${mode}|${map}`] ?? ZERO;
  const otherModes = [all[0] - inMode[0], Math.max(0, all[1] - inMode[1])];
  const otherMaps = [inMode[0] - here[0], Math.max(0, inMode[1] - here[1])];
  const p1 = (otherModes[0] + K * TIER_PCT[tier]) / (otherModes[1] + K);
  const p2 = (otherMaps[0] + K * p1) / (otherMaps[1] + K);
  const p = (here[0] + K * p2) / (here[1] + K);
  const effective = K + here[1] + 0.5 * otherMaps[1] + 0.25 * otherModes[1];
  return { brawler, tier, p, sd: Math.sqrt((p * (1 - p)) / effective), all, inMode, here };
}

export const record = (t: Tally) => {
  const draws = t[4] - t[2] - t[3];
  return `${t[2]}–${t[3]}${draws > 0 ? `–${draws}` : ''}`;
};

/* ------------------------------------------------------------ sample games */

/** Made-up games for previewing the graphs. Never saved. */
export function makeSampleGames(): Game[] {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const fav: Record<Player, Record<ModeId, string[]>> = {
    a: { gem: ['Gene', 'Sandy', 'Tara'], ball: ['Melodie', 'Draco', 'Bibi'], heist: ['Colt', 'Rico'], bounty: ['Piper', 'Belle'], zone: ['Sandy', 'Lou', 'Emz'], ko: ['Piper', 'Mandy', 'Byron'] },
    b: { gem: ['Sandy', 'Gus', 'Pam'], ball: ['Draco', 'Frank', 'Mortis'], heist: ['Rico', 'Bull'], bounty: ['Belle', 'Angelo'], zone: ['Lou', 'Squeak', 'Bea'], ko: ['Mandy', 'Angelo', 'Spike'] },
  };
  const healers = ['Pam', 'Byron', 'Gus', 'Berry', 'Poco', 'Kit'];
  const out: Game[] = [];
  const now = Date.now();
  for (const player of ['a', 'b'] as Player[]) {
    let elo = 1400 + Math.floor(rand() * 200);
    for (let i = 0; i < 70; i++) {
      const mode = pick(MODES).id;
      const brawler = pick(fav[player][mode]);
      const edge = (brawler === fav[player][mode][0] ? 0.12 : 0) + (i > 40 ? 0.06 : 0);
      const result: Result = rand() < 0.47 + edge ? 'win' : 'loss';
      elo += result === 'win' ? 22 : -18;
      const back = 70 - i;
      const duo = rand() < 0.55;
      out.push({
        id: `sample-${player}-${i}`, player, mode, map: pick(DEFAULT_MAPS[mode]), brawler, result,
        starPlayer: result === 'win' && rand() < 0.3, duo,
        partnerBrawler: duo ? pick(fav[player === 'a' ? 'b' : 'a'][mode]) : null,
        kills: Math.round(rand() * 7) + (result === 'win' ? 2 : 0),
        deaths: Math.round(rand() * 5) + (result === 'loss' ? 2 : 0),
        damage: Math.round(6000 + rand() * 14000 + (result === 'win' ? 3000 : 0)),
        healing: healers.includes(brawler) ? Math.round(2000 + rand() * 6000) : rand() < 0.7 ? 0 : Math.round(rand() * 1500),
        damageTaken: Math.round(5000 + rand() * 12000),
        objective: mode === 'heist' ? Math.round(rand() * 30000) : Math.round(rand() * (mode === 'zone' ? 60 : 6)),
        elo: i % 2 ? elo : null,
        notes: '',
        playedAt: now - Math.floor(back / 6) * DAY_MS * 2.4 - ((6 - (back % 6)) * 14 + Math.round(rand() * 5)) * 60_000 - (player === 'b' ? 3 * 3_600_000 : 0),
      });
    }
  }
  return out;
}
