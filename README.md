# Ranked Duo Tracker

A Brawl Stars **Ranked** tracker for a duo. You log each set once, and each of you adds your own stat line. The app works out what's really working: performance profiles per player, duo synergy, a draft assistant, trend flags and training drills. All of it is opponent-adjusted and held back until there's enough evidence.

**Stack:** React 19 · Vite · TypeScript · Supabase (Postgres + Realtime) · Chart.js · Vitest

## Setup

1. **Create the tables.** In your Supabase project, open **SQL Editor** and run these in order:
   - [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql)
   - [`supabase/migrations/0002_sets.sql`](supabase/migrations/0002_sets.sql)

   Both are safe to run more than once. `0002` renames the old per-game table to `games_legacy`. The data stays in it, but the app no longer reads it.
2. **Add your keys.** Copy `.env.example` to `.env.local` and fill in the **Project URL** and the **anon/publishable** key from Project Settings › API. Never use the `service_role` key.
3. **Install, sync the brawler list, run:**
   ```bash
   npm install
   npm run sync:brawlers   # gadgets + Star Powers from Brawlify into src/data/brawlers.json
   npm run dev
   ```
   To use it from a phone on the same Wi-Fi, run `npm run dev -- --host` and open the network URL.

With no keys, the app shows these steps and offers a **sample data** mode (in memory, nothing saved).

## How logging works

- **One set = one Ranked match** (best of 3, or best of 1). It holds the mode, map, round results, both teams' brawlers (all **three enemy picks are required**), optional bans and first pick, and shared notes.
- **Each player has their own stat line** for the whole set: gadget, Star Power, kills, deaths, damage, healing, damage taken, the mode objective, star player rounds and Elo after the set.
- **Whoever logs first creates the set.** The other player sees it under **Add your stats** on the Log tab, with a badge on the tab, and adds only their own line. If they start logging the same set anyway (same mode and map, same brawler, within 45 minutes), the app offers to attach their stats to the existing set instead.
- In the database, stat lines are upserts on `(set_id, player)`, so a set can't have two lines for one player.

## The model

All the analysis comes from one **Bayesian logistic regression on round outcomes** (`src/model/model.ts`). It runs in a Web Worker and refits whenever data or settings change, in about 100 ms for a few hundred sets.

```
log-odds(win round) = meta-tier offset (ours − theirs, fixed)
                    + base
                    + Σ players [ brawler skill + mode skill + brawler-on-map skill ]
                    + duo pair synergy
                    + map
                    − Σ enemies [ enemy strength + counter(your brawler, enemy) ]
```

- **Priors.** Every learned term starts at 0 with a Gaussian prior (`PRIORS` in `model.ts`). The one exception is counters, which start from your **counter table** in Setup. The priors are why two losses don't sink a brawler.
- **Fit.** Newton–Raphson to the posterior mode, then a Laplace approximation for 90% ranges.
- **Recency.** A set's weight halves every 45 days (`HALF_LIFE_DAYS`).
- **Set chance.** A set win chance comes from the round chance: p²(3 − 2p) for a best of 3.
- **Profiles are contrasts.** "Your Piper is +6 points" means +6 compared with *your own* average across the brawlers you play. On its own, the model can't separate "good player" from "good on everything".
- **Collinearity.** If one of you almost always plays a brawler with the same partner pick, the model can't separate skill from synergy. The total win chance still reflects it.

### Evidence gates

`EVIDENCE` in `src/lib/constants.ts`:

| Label | Needs |
| --- | --- |
| Brawler Strength / Weakness | 15+ sets **and** a 90% range that clears zero |
| Mode Strength / Weakness | 12+ sets and the same |
| Proven synergy / Anti-synergy | 12+ sets together and the same |
| Learned counter (Draft) | 8+ sets against that enemy and the same |
| Trend flags (Coach) | 10+ sets in the comparison and 97.5% one-sided confidence |

Anything short of these shows **Too early (n/15 sets)** or **No clear difference**.

### Trend rules (Coach)

`src/model/trends.ts` compares your last 20 sets with your history and looks for:

- deaths per round rising
- objective output falling (scored against your own average in each mode)
- damage that doesn't turn into objective
- losing after winning Round 1, compared with what your round win rate predicts
- slow starts
- tilt after a loss in the same session
- an Elo slide

On simulated random data, they raise about 0.1 false flags per 60-set history. Each flag maps to drills in **`src/data/drills.ts`**, a plain list you can edit. Tag a drill with the problems it fixes.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run typecheck` | `tsc -b` only |
| `npm run lint` | oxlint |
| `npm test` | Vitest: evidence gates, recovery of effects planted in sample data, trend false-alarm rate, math |
| `npm run sync:brawlers` | Refresh `src/data/brawlers.json` from Brawlify (run it after new brawlers come out) |
| `npm run preview` | Serve the production build locally |

## Deploying

`npm run build` produces a static site in `dist/` that works on any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build-time environment variables on the host. Routing uses the URL hash (`#log`, `#draft`, …), so no rewrite rules are needed.

## Data model

See the migrations for the full schema.

- **`sets`**: one row per Ranked set. Key columns:
  - `mode` and `map`
  - `format`: `bo3` or `bo1`
  - `rounds`: an array of `W`/`L`/`D`
  - `result`: set by a trigger from `rounds`
  - `brawler_a` and `brawler_b`: null if that player wasn't in the set
  - `ally_brawlers`, `enemy_brawlers` (exactly 3), `our_bans`, `enemy_bans`
  - `first_pick`, `notes`, `created_by`, `played_at`
- **`performances`**: one row per player per set, primary key `(set_id, player)`, deleted along with its set. Columns: `gadget`, `star_power`, `kills`, `deaths`, `damage`, `healing`, `damage_taken`, `objective`, `star_player_rounds`, `elo_after`, `notes`. A trigger rejects a line for a player whose brawler is empty in that set.
- **`settings`**: key-value JSONB.
  - `players`: display names
  - `tiers`: meta tier per brawler per mode
  - `maps`: Ranked map pool
  - `roster`: each player's Power 11 roster
  - `counters`: `{ "Mortis": ["Bull", "Shelly"] }` means Bull and Shelly beat Mortis
- **Live sync:** all three tables are in the `supabase_realtime` publication.

**Access:** there's no auth by design. RLS is on, with policies that let the `anon` role read and write. Anyone who has the deployed URL (and so the anon key in it) can edit or delete data. To lock it down later, add Supabase Auth and tighten the policies to `authenticated`.

## Project layout

```
src/
  App.tsx                 shell, tabs, missing-keys screen
  data/DataContext.tsx    sets + settings state, mutations
  data/drills.ts          training drill library (edit freely)
  data/brawlers.json      brawler list, gadgets, Star Powers (npm run sync:brawlers)
  lib/backend.ts          Supabase backend (load, realtime, upserts) + in-memory sample backend
  lib/stats.ts            raw win rates, per-round stats, streaks
  lib/sample.ts           seeded sample data with known planted effects (used by tests)
  model/model.ts          the Bayesian model: terms, fit, predictions
  model/insights.ts       profiles, duo pairs, draft picks/bans/counters, loadouts
  model/trends.ts         Coach trend rules
  model/fit.worker.ts     fits the model off the main thread
  views/                  Log, Draft, Profiles, Duo, Coach, Graphs, Match log, Setup
supabase/migrations/      SQL schema
scripts/sync-brawlers.mjs Brawlify sync
```

## Not done yet

- Auto-importing matches from the official Brawl Stars API. API keys are tied to registered IP addresses, so it needs a host with a fixed outgoing IP or a proxy.
- Online meta win rates to replace the hand-set tiers.

Fan-made, not affiliated with Supercell. Brawler data from [Brawlify](https://brawlify.com) when synced. The Ranked map pool and starting tiers are as of December 2026.
