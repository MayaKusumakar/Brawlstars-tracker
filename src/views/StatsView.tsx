import { useMemo, useState } from 'react';
import { BarList, WinRateRow, type BarDatum } from '../charts/Bars';
import { Heatmap, type HeatColumn, type HeatPick } from '../charts/Heatmap';
import { RadarChart } from '../charts/RadarChart';
import { TrendChart } from '../charts/TrendChart';
import { useData } from '../data/DataContext';
import { useNow } from '../hooks/useNow';
import { DAY_MS, MODE, MODES, PLAYERS } from '../lib/constants';
import { fmtK, pct } from '../lib/format';
import { makeSampleSets } from '../lib/sample';
import { isDuo, killDeath, linesFor, perRound, playedIn, roundWinRate, setWinRate, setsFor, type Line, type Who } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { MatchSet, ModeId, Performance } from '../lib/types';
import { Seg } from '../ui/Seg';

type Range = '7' | '30' | 'all';
type Metric = 'wr' | 'n' | 'damage' | 'healing' | 'damageTaken' | 'kd' | 'objective' | 'deaths';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'wr', label: 'Set win rate' }, { value: 'n', label: 'Sets played' }, { value: 'damage', label: 'Damage per round' },
  { value: 'healing', label: 'Healing per round' }, { value: 'damageTaken', label: 'Damage taken per round' },
  { value: 'deaths', label: 'Deaths per round' }, { value: 'kd', label: 'K/D' }, { value: 'objective', label: 'Objective per round' },
];

const pickOf: Record<Exclude<Metric, 'wr' | 'n' | 'kd'>, (p: Performance) => number | null> = {
  damage: p => p.damage, healing: p => p.healing, damageTaken: p => p.damageTaken, objective: p => p.objective, deaths: p => p.deaths,
};

const groupLines = (lines: Line[]) => {
  const m = new Map<string, Line[]>();
  for (const l of lines) m.set(l.brawler, [...(m.get(l.brawler) ?? []), l]);
  return m;
};

export function StatsView({ onOpenSets }: { onOpenSets: (pick: HeatPick & { player: Who }) => void }) {
  const { sets: realSets, settings, kind } = useData();
  const [who, setWho] = useState<Who>('both');
  const [mode, setMode] = useState<'all' | ModeId>('all');
  const [range, setRange] = useState<Range>('all');
  const [trend, setTrend] = useState<'wr' | 'elo'>('wr');
  const [metric, setMetric] = useState<Metric>('wr');
  const [radarPick, setRadarPick] = useState('');
  const [sampleOff, setSampleOff] = useState(false);
  const now = useNow();

  const sample = useMemo(() => makeSampleSets().sort((a, b) => a.playedAt - b.playedAt), []);
  const showingSample = kind === 'supabase' && !realSets.length && !sampleOff;
  const source = showingSample ? sample : realSets;

  const S = useMemo(() => {
    const span = range === 'all' ? Infinity : Number(range) * DAY_MS;
    return setsFor(source, who).filter(s => (mode === 'all' || s.mode === mode) && now - s.playedAt <= span);
  }, [source, who, mode, range, now]);
  const L = useMemo(() => linesFor(S, who), [S, who]);
  const groups = useMemo(() => groupLines(L), [L]);
  const brawlersBySets = useMemo(() => [...groups.keys()].sort((a, b) => groups.get(b)!.length - groups.get(a)!.length || a.localeCompare(b)), [groups]);

  const kd = killDeath(L);
  const starRounds = L.reduce((n, l) => n + (l.perf?.starPlayerRounds ?? 0), 0);
  const roundsWithPerf = L.reduce((n, l) => n + (l.perf?.starPlayerRounds != null ? l.set.rounds.length : 0), 0);
  const tiles: [string, string, string?][] = [
    ['Sets', String(S.length)],
    ['Set win rate', pct(setWinRate(S)), S.length > 10 ? `last 10: ${pct(setWinRate(S.slice(-10)))}` : undefined],
    ['Round win rate', pct(roundWinRate(S))],
    ['K/D', kd == null ? '–' : kd.toFixed(2)],
    ['Damage / round', fmtK(perRound(L, p => p.damage))],
    ['Star player', roundsWithPerf ? pct(starRounds / roundsWithPerf) : '–', 'of rounds'],
  ];

  const columns: HeatColumn[] = mode === 'all'
    ? MODES.map(m => ({ label: m.name, mode: m.id, match: (s: MatchSet) => s.mode === m.id }))
    : [...new Set([...(settings.maps[mode] ?? []), ...S.map(s => s.map)])].map(n => ({ label: n, mode, map: n, match: (s: MatchSet) => s.map === n }));

  const bars = useMemo(() => {
    const rows: BarDatum[] = [];
    for (const [b, ls] of groups) {
      const sets = ls.map(l => l.set);
      const value = metric === 'wr' ? setWinRate(sets) : metric === 'n' ? ls.length : metric === 'kd' ? killDeath(ls) : perRound(ls, pickOf[metric]);
      if (value == null) continue;
      const display = metric === 'wr' ? pct(value) : metric === 'n' ? String(value) : metric === 'kd' || metric === 'deaths' ? value.toFixed(2) : fmtK(value);
      rows.push({ label: b, value, display, n: metric === 'n' ? -1 : ls.length, tip: `${b}: ${display} over ${ls.length} set${ls.length > 1 ? 's' : ''}` });
    }
    rows.sort((x, y) => (metric === 'deaths' ? x.value - y.value : y.value - x.value) || y.n - x.n);
    return rows.slice(0, 10);
  }, [groups, metric]);
  const barMax = metric === 'wr' ? 1 : Math.max(...bars.map(r => r.value), 1e-9);

  const radarBrawler = brawlersBySets.includes(radarPick) ? radarPick : brawlersBySets[0];
  const radar = useMemo(() => {
    if (!radarBrawler) return null;
    const mine = groups.get(radarBrawler)!;
    const metrics: [string, (p: Performance) => number | null, 1 | -1][] = [
      ['Kills', p => p.kills, 1], ['Damage', p => p.damage, 1], ['Healing', p => p.healing, 1],
      ['Damage taken', p => p.damageTaken, 1], ['Survival', p => p.deaths, -1],
    ];
    if (mode !== 'all') metrics.push([MODE[mode].objective, p => p.objective, 1]);
    const labels: string[] = [], values: number[] = [];
    for (const [label, f, dir] of metrics) {
      const all = perRound(L, f), me = perRound(mine, f);
      if (all == null || me == null) continue;
      let v: number;
      if (dir > 0) { if (!all) continue; v = (me / all) * 100; } else v = me ? (all / me) * 100 : all ? 200 : 100;
      labels.push(label); values.push(Math.round(Math.min(250, v)));
    }
    return labels.length >= 3 ? { labels, values } : null;
  }, [radarBrawler, groups, L, mode]);

  const tilt = useMemo(() => {
    const buckets: MatchSet[][] = [[], [], [], []];
    for (const p of who === 'both' ? PLAYERS : [who]) {
      const list = S.filter(s => playedIn(s, p));
      let run = 0;
      list.forEach((s, i) => {
        if (i && s.playedAt - list[i - 1].playedAt > 3 * 3_600_000) run = 0; // a 3-hour break starts a fresh session
        buckets[Math.min(3, run)].push(s);
        run = s.result === 'loss' ? run + 1 : 0;
      });
    }
    return buckets;
  }, [S, who]);

  const afterR1 = useMemo(() => {
    const bo3 = S.filter(s => s.format === 'bo3' && s.rounds.length >= 2);
    return { won: bo3.filter(s => s.rounds[0] === 'W'), lost: bo3.filter(s => s.rounds[0] === 'L') };
  }, [S]);

  return (
    <section className="view">
      {showingSample && (
        <div className="demo">
          <span>Showing <b>sample sets</b> so you can see the graphs. They aren't saved and aren't yours.</span>
          <button type="button" className="chip sm" onClick={() => setSampleOff(true)}>Back to our sets</button>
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
          <h3>{trend === 'elo' ? 'Elo over time' : 'Set win rate over time'}</h3>
          <Seg label="Line" value={trend} onChange={setTrend} options={[{ value: 'wr', label: 'Win rate' }, { value: 'elo', label: 'Elo' }]} />
        </div>
        <div className="fig">
          <TrendChart lines={L} players={who === 'both' ? PLAYERS : [who]} names={settings.players} kind={trend} />
        </div>
        <p className="muted small">{trend === 'elo' ? 'Elo each of you typed in after a set.' : "Each point is the set win rate over that player's last 10 sets (fewer at the start)."}</p>
      </div>

      <div className="panel">
        <div className="phead"><h3>{mode === 'all' ? 'Set win rate by brawler and mode' : `Set win rate by brawler and map, ${MODE[mode].name}`}</h3></div>
        <div className="scroll">
          <Heatmap lines={L} columns={columns} allMode={mode === 'all' ? undefined : mode}
            onPick={pick => { if (!showingSample) onOpenSets({ ...pick, player: who }); }} />
        </div>
        <div className="legend"><span>Losing more</span><i /><span>Winning more</span><span>· raw win rate and sets played, not opponent-adjusted (Profiles is) · tap a square to open those sets</span></div>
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
                <p className="muted small">Small number: sets played. These are raw numbers, so a few lucky sets can top the list. Profiles has the adjusted view.</p>
              </>
            ) : <p className="muted small">Nothing logged for this yet.</p>}
          </div>
        </div>

        <div className="panel">
          <div className="phead">
            <h3>Stat profile</h3>
            {brawlersBySets.length > 0 && (
              <select className="in" aria-label="Brawler" value={radarBrawler} onChange={e => setRadarPick(e.target.value)}>
                {brawlersBySets.map(b => <option key={b} value={b}>{b}</option>)}
              </select>
            )}
          </div>
          <div className="fig sq">
            {radar && radarBrawler
              ? <RadarChart brawler={radarBrawler} labels={radar.labels} values={radar.values} />
              : <div className="empty">{radarBrawler ? 'Fill in kills, damage and the other stats for a few sets to see a profile.' : 'Log a few sets to see a profile.'}</div>}
          </div>
          <p className="muted small">100 = average per round across every brawler in this view. Survival goes up when you die less.</p>
        </div>
      </div>

      <div className="two">
        <div className="panel">
          <h3>Tilt check</h3>
          <p className="muted small">Set win rate in the set right after a losing streak. A 3-hour break starts a fresh session.</p>
          {S.length ? ['Fresh or after a win', 'After 1 loss', 'After 2 losses', 'After 3+ losses'].map((l, i) => <WinRateRow key={l} label={l} sets={tilt[i]} />)
            : <p className="muted small">No sets in this view yet.</p>}
          <div className="sub">Best of 3, after Round 1</div>
          <WinRateRow label="Won Round 1" sets={afterR1.won} />
          <WinRateRow label="Lost Round 1" sets={afterR1.lost} />
        </div>
        <div className="panel">
          <h3>Together, solo and by mode</h3>
          {S.length ? (
            <>
              <div className="sub">Who you queued with</div>
              <WinRateRow label="Together" sets={S.filter(isDuo)} />
              <WinRateRow label="Without each other" sets={S.filter(s => !isDuo(s))} />
              {mode === 'all' ? (
                <><div className="sub">By mode</div>{MODES.map(m => <WinRateRow key={m.id} label={m.name} sets={S.filter(s => s.mode === m.id)} />)}</>
              ) : (
                <><div className="sub">By map, {MODE[mode].name}</div>{(settings.maps[mode] ?? []).map(n => <WinRateRow key={n} label={n} sets={S.filter(s => s.map === n)} />)}</>
              )}
            </>
          ) : <p className="muted small">No sets in this view yet.</p>}
        </div>
      </div>
    </section>
  );
}
