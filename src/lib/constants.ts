import type { ModeId, Player, Settings, Tier } from './types';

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

/** Starting A picks: TrophyCoach's best brawlers per mode, November 2026. */
export const DEFAULT_TIERS: Settings['tiers'] = {
  gem: { Gene: 'A', Sandy: 'A' },
  ball: { Melodie: 'A', Draco: 'A' },
  heist: { Colt: 'A', Rico: 'A' },
  bounty: { Piper: 'A', Belle: 'A' },
  zone: { Sandy: 'A', Lou: 'A' },
  ko: { Piper: 'A', Mandy: 'A' },
};

export const DEFAULT_SETTINGS: Settings = {
  players: { a: 'Player 1', b: 'Player 2' },
  tiers: DEFAULT_TIERS,
  maps: DEFAULT_MAPS,
  roster: { a: [], b: [] },
};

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
/** Pick score: a game's weight halves every this many days. */
export const HALF_LIFE_DAYS = 21;
export const DAY_MS = 86_400_000;
