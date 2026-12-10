export type Player = 'a' | 'b';
export type ModeId = 'gem' | 'ball' | 'heist' | 'bounty' | 'zone' | 'ko';
export type Round = 'W' | 'L' | 'D';
export type SetResult = 'win' | 'loss' | 'draw';
export type Tier = 'S' | 'A' | 'B' | 'C' | 'D';
export type Format = 'bo1' | 'bo3';

/** One tracked player's stat totals for a whole set. */
export interface Performance {
  player: Player;
  gadget: string | null;
  starPower: string | null;
  kills: number | null;
  deaths: number | null;
  damage: number | null;
  healing: number | null;
  damageTaken: number | null;
  objective: number | null;
  starPlayerRounds: number | null;
  eloAfter: number | null;
  notes: string;
}

/** One Ranked set (best-of-3, or best-of-1 in lower ranks), shared by both players. */
export interface MatchSet {
  id: string;
  mode: ModeId;
  map: string;
  format: Format;
  /** Round results in order, from our side. */
  rounds: Round[];
  result: SetResult;
  /** Brawler each tracked player used; missing = that player wasn't in the set. */
  brawlers: Partial<Record<Player, string>>;
  /** Untracked teammates (randoms). */
  allies: string[];
  enemies: string[];
  ourBans: string[];
  enemyBans: string[];
  firstPick: boolean | null;
  notes: string;
  createdBy: Player;
  /** Epoch milliseconds. */
  playedAt: number;
  /** Stat lines entered so far. */
  perf: Partial<Record<Player, Performance>>;
}

export interface Settings {
  players: Record<Player, string>;
  /** Per mode, brawler -> tier. Missing means B. */
  tiers: Partial<Record<ModeId, Record<string, Tier>>>;
  /** Ranked map pool per mode. */
  maps: Record<ModeId, string[]>;
  /** Power 11 roster per player. */
  roster: Record<Player, string[]>;
  /** Hand-edited counter priors: brawler -> brawlers that counter it. */
  counters: Record<string, string[]>;
}

export type SettingKey = keyof Settings;

export type SyncStatus = 'connecting' | 'live' | 'reconnecting' | 'slow' | 'error' | 'sample';
