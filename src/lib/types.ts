export type Player = 'a' | 'b';
export type ModeId = 'gem' | 'ball' | 'heist' | 'bounty' | 'zone' | 'ko';
export type Result = 'win' | 'loss' | 'draw';
export type Tier = 'S' | 'A' | 'B' | 'C' | 'D';

/** One Ranked game (each game of a best-of-3 is its own row). */
export interface Game {
  id: string;
  player: Player;
  mode: ModeId;
  map: string;
  brawler: string;
  result: Result;
  starPlayer: boolean;
  duo: boolean;
  partnerBrawler: string | null;
  kills: number | null;
  deaths: number | null;
  damage: number | null;
  healing: number | null;
  damageTaken: number | null;
  objective: number | null;
  elo: number | null;
  notes: string;
  /** Epoch milliseconds. */
  playedAt: number;
}

export interface Settings {
  players: Record<Player, string>;
  /** Per mode, brawler -> tier. Missing means B. */
  tiers: Partial<Record<ModeId, Record<string, Tier>>>;
  /** Ranked map pool per mode. */
  maps: Record<ModeId, string[]>;
  /** Power 11 roster per player. */
  roster: Record<Player, string[]>;
}

export type SettingKey = keyof Settings;

export type SyncStatus = 'connecting' | 'live' | 'reconnecting' | 'slow' | 'error' | 'sample';
