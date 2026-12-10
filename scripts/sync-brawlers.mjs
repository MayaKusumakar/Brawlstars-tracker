#!/usr/bin/env node
// Snapshot every brawler's class, gadgets and Star Powers from Brawlify's public API
// into src/data/brawlers.json, which the draft assistant and log form read.
//
//   npm run sync:brawlers
//
// Run it again after a balance update or a new brawler. Data: Brawlify (https://brawlify.com).
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../src/data/brawlers.json', import.meta.url));
const SOURCES = ['https://api.brawlapi.com/v1/brawlers', 'https://api.brawlify.com/v1/brawlers'];

const names = list => (Array.isArray(list) ? list.map(x => (typeof x === 'string' ? x : x?.name)).filter(Boolean) : []);
const label = v => (typeof v === 'string' ? v : v?.name) ?? null;
const title = s => s.toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase()).replace(/\bMr\. p\b/i, 'Mr. P');

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'ranked-duo-tracker sync script' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

let raw, used;
for (const url of SOURCES) {
  try { raw = await fetchJson(url); used = url; break; }
  catch (e) { console.warn(`Could not use ${url}: ${e.message}`); }
}
if (!raw) {
  console.error('No Brawlify source answered. Your previous src/data/brawlers.json is unchanged.');
  process.exit(1);
}

const list = Array.isArray(raw) ? raw : raw.list ?? raw.items ?? [];
const brawlers = list
  .filter(b => b && b.name && b.released !== false)
  .map(b => ({
    name: title(String(b.name)),
    class: label(b.class),
    rarity: label(b.rarity),
    gadgets: names(b.gadgets).map(title),
    starPowers: names(b.starPowers ?? b.star_powers).map(title),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

if (brawlers.length < 50) {
  console.error(`Only ${brawlers.length} brawlers came back, which looks wrong. Not writing the file.`);
  process.exit(1);
}

await writeFile(OUT, JSON.stringify({ source: used, syncedAt: new Date().toISOString(), brawlers }, null, 2) + '\n');
const withLoadouts = brawlers.filter(b => b.gadgets.length || b.starPowers.length).length;
console.log(`Wrote ${brawlers.length} brawlers (${withLoadouts} with gadgets/Star Powers) to src/data/brawlers.json`);
