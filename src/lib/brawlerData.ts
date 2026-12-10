import data from '../data/brawlers.json';

interface BrawlerInfo { name: string; class: string | null; rarity: string | null; gadgets: string[]; starPowers: string[] }

const list = (data as { brawlers: BrawlerInfo[]; syncedAt: string | null }).brawlers;
const byName = new Map(list.map(b => [b.name.toLowerCase(), b]));

/** When src/data/brawlers.json was last synced from Brawlify (null = names only). */
export const brawlerDataSyncedAt = (data as { syncedAt: string | null }).syncedAt;

export const KNOWN_BRAWLERS: string[] = list.map(b => b.name);

export const brawlerInfo = (name: string): BrawlerInfo | undefined => byName.get(name.toLowerCase());
export const gadgetsOf = (name: string) => brawlerInfo(name)?.gadgets ?? [];
export const starPowersOf = (name: string) => brawlerInfo(name)?.starPowers ?? [];
export const classOf = (name: string) => brawlerInfo(name)?.class ?? null;
