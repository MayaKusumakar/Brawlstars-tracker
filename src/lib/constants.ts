import type { ModeId, Player, Round, SetResult, Settings, Tier } from './types';

export interface ModeInfo {
  id: ModeId;
  name: string;
  /** Label for the mode's objective stat in the log form. */
  objective: string;
  /** Short unit used in the match log. */
  short: string;
}

export const MODES: ModeInfo[] = [
  { id: 'gem', name: 'Gem Grab', objective: 'Gems held at end', short: 'gems' },
  { id: 'ball', name: 'Brawl Ball', objective: 'Goals scored', short: 'goals' },
  { id: 'heist', name: 'Heist', objective: 'Damage to safe', short: 'safe dmg' },
  { id: 'bounty', name: 'Bounty', objective: 'Bounty stars collected', short: 'stars' },
  { id: 'zone', name: 'Hot Zone', objective: 'Seconds in the zone', short: 's in zone' },
  { id: 'ko', name: 'Knockout', objective: 'Rounds won', short: 'rounds' },
];

export const MODE: Record<ModeId, ModeInfo> = Object.fromEntries(MODES.map(m => [m.id, m])) as Record<ModeId, ModeInfo>;
export const isMode = (v: unknown): v is ModeId => typeof v === 'string' && v in MODE;

export const PLAYERS: Player[] = ['a', 'b'];

/** Ranked pool for the season that started November 19, 2026. */
export const DEFAULT_MAPS: Record<ModeId, string[]> = {
  gem: ['Double Swoosh', 'Gem Fort', 'Hard Rock Mine', 'Undermine'],
  ball: ['Center Stage', 'Pinball Dreams', 'Sneaky Fields', 'Triple Dribble'],
  heist: ['Bridge Too Far', 'Hot Potato', 'Kaboom Canyon', 'Safe Zone'],
  bounty: ['Dry Season', 'Hideout', 'Layer Cake', 'Shooting Star'],
  zone: ['Dueling Beetles', 'Open Business', 'Parallel Plays', 'Ring of Fire'],
  ko: ["Belle's Rock", 'Flaring Phoenix', 'New Horizons', 'Out in the Open'],
};

/**
 * Season tiers from Brawl Time Ninja's mode tier lists (brawltime.ninja/tier-list/mode/…),
 * season starting Nov 23, 2026, read Dec 10, 2026. Their five bands map to S, A, B, C, D.
 * The source counts all battle types at 0–3000+ trophies, not Ranked alone.
 * Anyone not listed is B. Edit these lines to update for a new season.
 */
export const TIERS_SOURCE = 'Brawl Time Ninja, season starting Nov 23, 2026';
const SEASON_TIERS: Record<ModeId, Partial<Record<Exclude<Tier, 'B'>, string>>> = {
  gem: {
    S: 'Bolt, Vince, Starr Nova, Rosa',
    A: 'Damian, Mr. P, Clancy, Bo, Janet, 8-Bit, Hank, Nita, Nori, Emz, Ash, Tara, Griff, Jessie, Gigi, Cosmo, Lou, Bibi, Melodie, El Primo, Ollie, Gale, Pam, Trunk, Edgar, Pearl, Bull, Doug, Draco',
    C: 'Frank, Ziggy, Alli, Wendy, Gray, Brock, Maisie, Max, Bonnie, Sam, Colt, Pierce, Bea, Meeple, Lumi, Buzz, Grom, Kaze, Jae-Yong, Mandy, Barley, Dynamike, Berry, Kit, Willow',
    D: 'Angelo, Piper, Byron, Shade, Gene, Sprout, Nani',
  },
  ball: {
    S: 'Damian, Vince',
    A: 'Starr Nova, Jacky, Lou, Bolt, Ash, Emz, R-T, Rosa, Trunk, Gale, Hank, 8-Bit, Nori, Clancy, Nita, El Primo, Ollie, Griff, Gigi, Cosmo, Tara, Doug, Frank, Bo, Pearl, Bibi, Sirius',
    C: 'Buzz, Pierce, Brock, Meeple, Stu, Mina, Kaze, Belle, Chuck, Jae-Yong, Penny, Max, Squeak, Leon, Colt, Crow, Lily, Grom, Barley, Alli, Ruffs, Berry, Sprout, Wendy, Shade, Mandy, Gray, Dynamike, Mortis',
    D: 'Mico, Kit, Byron, Angelo, Piper, Nani, Gene',
  },
  heist: {
    S: 'Nori, Nita, Hank, Griff, Melodie, Emz, Bibi',
    A: '8-Bit, Gigi, Jessie, Starr Nova, Trunk, Edgar, Bull, Sirius, R-T, Carl, Bolt, Juju, Mico, Cordelius, Gale, Mr. P, Otis, Bo, Eve, Colette, Vince, Cosmo, Squeak, Shade',
    C: 'Fang, Nani, Mina, Leon, Meg, Ollie, Belle, Buster, Pierce, Crow, Bea, Mandy, Moe, Piper, Angelo, Glowy, Pam, Kit, Sprout, Stu, Alli, Grom, Tick, Gus, Sandy, Poco, Wendy, Max, Gray',
    D: 'Byron, Jae-Yong, Meeple, Mortis, Gene',
  },
  bounty: {
    S: 'Bolt, Vince, Rosa, Mr. P, Cosmo, Janet, Hank, Bo, Squeak, 8-Bit, Pearl, Najia',
    A: 'Starr Nova, Emz, Bibi, Carl, Edgar, Eve, Gigi, Jessie, Pam, Trunk, Kenji, Ash, Leon, Griff, Belle, Melodie, Brock, Mandy',
    C: 'Rico, Bea, Fang, Crow, Poco, Chuck, Colt, Buster, Nita, Sirius, Alli, Colette, Chester, Sandy, Max, Darryl, Charlie, Finx, Bull, Maisie, Jae-Yong, Kaze, Byron, Stu, Moe, Berry, Cordelius, Dynamike, Barley',
    D: 'Gene, Ruffs, Lumi, Larry & Lawrie, Jacky, Clancy, Kit, Frank, Buzz, Shade',
  },
  zone: {
    S: 'Hank, Starr Nova, Bolt, Vince, Rosa, Damian',
    A: 'Chuck, Nita, Trunk, Bo, Bibi, Ash, Emz, Cosmo, Nori, Draco, Eve, Griff, Glowy, Lou, El Primo, Doug, Clancy, Gale, Juju, Sirius, Surge, Kenji, Jessie, Edgar, Pam, Mr. P, Finx, Sandy, Amber, R-T',
    C: 'Meeple, Kaze, Janet, Ruffs, Pierce, Mico, Barley, Willow, Max, Bea, Berry, Rico, Crow, Jae-Yong, Buzz, Najia, Alli, Belle, Colt, Shade, Brock, Dynamike',
    D: 'Kit, Piper, Angelo, Sprout, Grom, Byron, Nani, Mandy, Gene',
  },
  ko: {
    S: 'Vince, Pearl, Mr. P, Cosmo, Bolt, Starr Nova, Najia, Rosa',
    A: 'Ash, Ollie, Hank, Gigi, 8-Bit, Glowy, Emz, Squeak, Janet, Nori, Doug, Carl, Otis, R-T, Shelly, Edgar, Buster, Bo, Juju, Bonnie, Sprout, Darryl, Sirius, Brock',
    C: 'Ruffs, Lumi, Clancy, Cordelius, Tara, Bea, Charlie, Chuck, Sam, Sandy, Stu, Jessie, Barley, Colt, Gene, Nani, Nita, Kit, Amber, Mortis, Dynamike, Frank, Byron, Kaze, Buzz, Berry',
    D: 'Max, Crow, Shade',
  },
};

export const DEFAULT_TIERS: Settings['tiers'] = Object.fromEntries(
  Object.entries(SEASON_TIERS).map(([mode, bands]) => [
    mode,
    Object.fromEntries(Object.entries(bands).flatMap(([tier, list]) => list.split(', ').map(b => [b, tier as Tier]))),
  ]),
);

export const DEFAULT_SETTINGS: Settings = {
  players: { a: 'Player 1', b: 'Player 2' },
  tiers: DEFAULT_TIERS,
  maps: DEFAULT_MAPS,
  roster: { a: [], b: [] },
  counters: {},
};

export const otherPlayer = (p: Player): Player => (p === 'a' ? 'b' : 'a');

/** Set result from its rounds (mirrors the trigger in 0002_sets.sql). */
export function resultOf(rounds: Round[]): SetResult {
  const w = rounds.filter(r => r === 'W').length, l = rounds.filter(r => r === 'L').length;
  return w > l ? 'win' : l > w ? 'loss' : 'draw';
}

/**
 * How much evidence before the app calls something a strength, weakness or problem.
 * Estimates are always shown with their range; these gates only control verdict labels.
 */
export const EVIDENCE = {
  /** Sets with a brawler before calling it a personal strength or weakness. */
  brawlerSets: 15,
  /** Sets with a player on a mode or map. */
  modeSets: 12,
  /** Sets together on a brawler pair before calling the pair good or bad. */
  pairSets: 12,
  /** Sets facing an enemy brawler with one of yours before trusting a learned counter. */
  counterSets: 8,
  /** Recent sets needed before a trend can be flagged. */
  trendSets: 10,
  /** Two-sided credible level the interval must clear (0.9 = 5th to 95th percentile). */
  credibleLevel: 0.9,
} as const;
/** z for the credible level above. */
export const Z_CREDIBLE = 1.645;

/** Starting win chance for each meta tier. */
export const TIER_PCT: Record<Tier, number> = { S: 0.56, A: 0.53, B: 0.5, C: 0.47, D: 0.44 };
export const TIERS: Tier[] = ['S', 'A', 'B', 'C', 'D'];
export const isTier = (v: unknown): v is Tier => typeof v === 'string' && v in TIER_PCT;

/** Brawlers as of December 2026 (Brawlify). Anything typed in that isn't here is kept as a custom name. */
export const BRAWLERS: string[] = (
  'Shelly,Colt,Bull,Brock,Barley,Nita,El Primo,Poco,Rosa,Rico,Jessie,Dynamike,Darryl,Penny,Tick,Carl,8-Bit,Jacky,Gus,Bo,' +
  'Piper,Pam,Frank,Bibi,Bea,Emz,Gale,Nani,Colette,Edgar,Stu,Belle,Grom,Griff,Ash,Lola,Bonnie,Sam,Mandy,Maisie,Hank,Pearl,' +
  'Larry & Lawrie,Angelo,Berry,Shade,Meeple,Trunk,Bolt,Mortis,Tara,Gene,Mr. P,Max,Sprout,Lou,Byron,Ruffs,Squeak,Buzz,Fang,' +
  'Eve,Janet,Otis,Buster,Gray,R-T,Willow,Doug,Chuck,Charlie,Mico,Melodie,Lily,Clancy,Moe,Juju,Ollie,Lumi,Finx,Jae-Yong,Alli,' +
  'Mina,Ziggy,Gigi,Glowy,Najia,Damian,Starr Nova,Wendy,Cosmo,Vince,Rey,Ruby,Spike,Crow,Leon,Sandy,Surge,Amber,Meg,Chester,' +
  'Cordelius,Kit,Draco,Kenji,Pierce,Nori,Thunder Frogs,Kaze,Sirius'
).split(',').sort((a, b) => a.localeCompare(b));

/** Pick score: how many games' worth of trust the step above carries. */
export const PRIOR_GAMES = 10;
/** Model: a set's weight halves every this many days, so old patches and old habits fade. */
export const HALF_LIFE_DAYS = 45;
export const DAY_MS = 86_400_000;
