import { useMemo, useState } from 'react';
import { BarList, WinRateRow, type BarDatum } from '../charts/Bars';
import { Heatmap, type HeatColumn, type HeatPick } from '../charts/Heatmap';
import { RadarChart } from '../charts/RadarChart';
import { TrendChart } from '../charts/TrendChart';
import { useData } from '../data/DataContext';
import { useNow } from '../hooks/useNow';
import { DAY_MS, MODE, MODES, PLAYERS } from '../lib/constants';
import { fmtK, pct } from '../lib/format';
import { average, byBrawler, killDeath, makeSampleGames, winRate } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Game, ModeId, Player } from '../lib/types';
import { Seg } from '../ui/Seg';

type Who = 'both' | Player;
type Range = '7' | '30' | 'all';
type Metric = 'wr' | 'n' | 'damage' | 'healing' | 'damageTaken' | 'kd' | 'objective';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'wr', label: 'Win rate' }, { value: 'n', label: 'Games played' }, { value: 'damage', label: 'Avg damage' },
  { value: 'healing', label: 'Avg healing' }, { value: 'damageTaken', label: 'Avg damage taken' }, { value: 'kd', label: 'K/D' },
  { value: 'objective', label: 'Avg objective' },
];

export function StatsView({ onOpenGames }: { onOpenGames: (pick: HeatPick & { player: Who }) => void }) {
  const { games: realGames, settings, kind } = useData();
  const [who, setWho] = useState<Who>('both');
  const [mode, setMode] = useState<'all' | ModeId>('all');
  const [range, setRange] = useState<Range>('all');
  const [trend, setTrend] = useState<'wr' | 'elo'>('wr');
  const [metric, setMetric] = useState<Metric>('wr');
  const [radarPick, setRadarPick] = useState('');
  const [sampleOff, setSampleOff] = useState(false);
  const now = useNow();

  const sample = useMemo(() => makeSampleGames().sort((a, b) => a.playedAt - b.playedAt), []);
  const showingSample = kind === 'supabase' && !realGames.length && !sampleOff;
  const source = showingSample ? sample : realGames;

  const G = useMemo(() => {
    const span = range === 'all' ? Infinity : Number(range) * DAY_MS;
    return source.filter(g => (who === 'both' || g.player === who) && (mode === 'all' || g.mode === mode) && now - g.playedAt <= span);
  }, [source, who, mode, range, now]);

  const groups = useMemo(() => byBrawler(G), [G]);
  const brawlersByGames = useMemo(() => Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || a.localeCompare(b)), [groups]);

  const kd = killDeath(G);
  const tiles: [string, string, string?][] = [
    ['Games', String(G.length)],
    ['Win rate', pct(winRate(G)), G.length > 10 ? `last 10: ${pct(winRate(G.slice(-10)))}` : undefined],
    ['K/D', kd == null ? '–' : kd.toFixed(2)],
    ['Avg damage', fmtK(average(G, g => g.damage))],
    ['Avg healing', fmtK(average(G, g => g.healing))],
    ['Star player', G.length ? pct(G.filter(g => g.starPlayer).length / G.length) : '–', 'of games'],
  ];

  const columns: HeatColumn[] = mode === 'all'
    ? MODES.map(m => ({ label: m.name, mode: m.id, match: (g: Game) => g.mode === m.id }))
    : [...new Set([...(settings.maps[mode] ?? []), ...G.map(g => g.map)])].map(n => ({ label: n, mode, map: n, match: (g: Game) => g.map === n }));

  const bars = useMemo(() => {
    const rows: BarDatum[] = [];
    for (const [b, L] of Object.entries(groups)) {
      const value = metric === 'wr' ? winRate(L) : metric === 'n' ? L.length : metric === 'kd' ? killDeath(L) : average(L, g => g[metric]);
      if (value == null) continue;
      const display = metric === 'wr' ? pct(value) : metric === 'n' ? String(value) : metric === 'kd' ? value.toFixed(2) : fmtK(value);
      rows.push({ label: b, value, display, n: metric === 'n' ? -1 : L.length, tip: `${b}: ${display} over ${L.length} game${L.length > 1 ? 's' : ''}` });
    }
    rows.sort((x, y) => y.value - x.value || y.n - x.n);
    return rows.slice(0, 10);
  }, [groups, metric]);
  const barMax = metric === 'wr' ? 1 : Math.max(...bars.map(r => r.value), 1e-9);

  const radarBrawler = brawlersByGames.includes(radarPick) ? radarPick : brawlersByGames[0];
  const radar = useMemo(() => {
    if (!radarBrawler) return null;
    const L = groups[radarBrawler];
    const metrics: [string, (g: Game) => number | null, 1 | -1][] = [
      ['Kills', g => g.kills, 1], ['Damage', g => g.damage, 1], ['Healing', g => g.healing, 1],
      ['Damage taken', g => g.damageTaken, 1], ['Survival', g => g.deaths, -1],
    ];
    if (mode !== 'all') metrics.push([MODE[mode].objective, g => g.objective, 1]);
    const labels: string[] = [], values: number[] = [];
    for (const [label, f, dir] of metrics) {
      const all = average(G, f), mine = average(L, f);
      if (all == null || mine == null) continue;
      let v: number;
      if (dir > 0) { if (!all) continue; v = (mine / all) * 100; } else v = mine ? (all / mine) * 100 : all ? 200 : 100;
      labels.push(label); values.push(Math.round(Math.min(250, v)));
    }
    return labels.length >= 3 ? { labels, values } : null;
  }, [radarBrawler, groups, G, mode]);

  const tilt = useMemo(() => {
    const buckets: Game[][] = [[], [], [], []];
    for (const p of PLAYERS) {
      const L = G.filter(g => g.player === p);
      let run = 0;
      L.forEach((g, i) => {
        if (i && g.playedAt - L[i - 1].playedAt > 3 * 3_600_000) run = 0; // a 3-hour break starts a fresh session
        buckets[Math.min(3, run)].push(g);
        run = g.result === 'loss' ? run + 1 : 0;
      });
    }
    return buckets;
  }, [G]);

  return (
    <section className="view">
      {showingSample && (
        <div className="demo">
          <span>Showing <b>sample games</b> so you can see the graphs. They aren't saved and aren't yours.</span>
          <button type="button" className="chip sm" onClick={() => setSampleOff(true)}>Back to our games</button>
        </div>
      )}
      <div className="panel filters">
        <Seg label="Player" value={who} onChange={setWho} options={[
          { value: 'both', label: 'Both of us' },
          ...PLAYERS.map(p => ({ value: p as Who, label: settings.players[p], dot: playerVar(p) })),
        ]} />
        <Seg label="Mode" value={mode} onChange={setMode} options={[{ value: 'all' as const, label: 'All modes' }, ...MODES.map(m => ({ value: m.id, label: m.name }))]} />
        <Seg label="Time range" value={range} onChange={setRange} options={[
          { value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: 'all', label: 'All time' },
        ]} />
      </div>

      <div className="kpis">
        {tiles.map(([k, v, s]) => (
          <div className="kpi" key={k}><span className="k">{k}</span><span className="v">{v}</span>{s && <span className="s">{s}</span>}</div>
        ))}
      </div>

      <div className="panel">
        <div className="phead">
          <h3>Win rate over time</h3>
          <Seg label="Line" value={trend} onChange={setTrend} options={[{ value: 'wr', label: 'Win rate' }, { value: 'elo', label: 'Elo' }]} />
        </div>
        <div className="fig">
          <TrendChart games={G} players={who === 'both' ? PLAYERS : [who]} names={settings.players} kind={trend} />
        </div>
        <p className="muted small">{trend === 'elo' ? 'Elo you typed in after each game.' : "Each point is the win rate over that player's last 10 games (fewer at the start)."}</p>
      </div>

      <div className="panel">
        <div className="phead"><h3>{mode === 'all' ? 'Win rate by brawler and mode' : `Win rate by brawler and map, ${MODE[mode].name}`}</h3></div>
        <div className="scroll">
          <Heatmap games={G} columns={columns} allMode={mode === 'all' ? undefined : mode}
            onPick={pick => { if (!showingSample) onOpenGames({ ...pick, player: who }); }} />
        </div>
        <div className="legend"><span>Losing more</span><i /><span>Winning more</span><span>· each square: win rate, games played · tap one to open those games</span></div>
      </div>

      <div className="two">
        <div className="panel">
          <div className="phead">
            <h3>Brawlers ranked by</h3>
            <select className="in" aria-label="Metric" value={metric} onChange={e => setMetric(e.target.value as Metric)}>
              {METRICS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div style={{ marginTop: 10 }}>
            {metric === 'objective' && mode === 'all' ? (
              <p className="muted small">Pick one mode above to compare objective numbers.</p>
            ) : bars.length ? (
              <>
                <BarList rows={bars} max={barMax} halfLine={metric === 'wr'} />
                <p className="muted small">Small number: games played. A few lucky games can top this list, so check it.</p>
              </>
            ) : <p className="muted small">Nothing logged for this yet.</p>}
          </div>
        </div>

        <div className="panel">
          <div className="phead">
            <h3>Stat profile</h3>
            {brawlersByGames.length > 0 && (
              <select className="in" aria-label="Brawler" value={radarBrawler} onChange={e => setRadarPick(e.target.value)}>
                {brawlersByGames.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            )}
          </div>
          <div className="fig sq">
            {radar && radarBrawler
              ? <RadarChart brawler={radarBrawler} labels={radar.labels} values={radar.values} />
              : <div className="empty">{radarBrawler ? 'Fill in kills, damage and the other stats for a few games to see a profile.' : 'Log a few games to see a profile.'}</div>}
          </div>
          <p className="muted small">100 = your average per game across every brawler in this view. Survival is higher when you die less.</p>
        </div>
      </div>

      <div className="two">
        <div className="panel">
          <h3>Tilt check</h3>
          <p className="muted small">Win rate in the game right after a losing streak. A 3-hour break starts a fresh session.</p>
          {G.length ? ['Fresh or after a win', 'After 1 loss', 'After 2 losses', 'After 3+ losses'].map((l, i) => <WinRateRow key={l} label={l} games={tilt[i]} />)
            : <p className="muted small">No games in this view yet.</p>}
        </div>
        <div className="panel">
          <h3>Together, solo and by mode</h3>
          {G.length ? (
            <>
              <div className="sub">Who you queued with</div>
              <WinRateRow label="Together" games={G.filter(g => g.duo)} />
              <WinRateRow label="Solo or randoms" games={G.filter(g => !g.duo)} />
              {mode === 'all' ? (
                <><div className="sub">By mode</div>{MODES.map(m => <WinRateRow key={m.id} label={m.name} games={G.filter(g => g.mode === m.id)} />)}</>
              ) : (
                <><div className="sub">By map, {MODE[mode].name}</div>{(settings.maps[mode] ?? []).map(n => <WinRateRow key={n} label={n} games={G.filter(g => g.map === n)} />)}</>
              )}
            </>
          ) : <p className="muted small">No games in this view yet.</p>}
        </div>
      </div>
    </section>
  );
}
