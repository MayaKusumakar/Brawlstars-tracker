import { Line as LineChart } from 'react-chartjs-2';
import './setup';
import { DAY_MS } from '../lib/constants';
import { fmtDateTime, fmtDay } from '../lib/format';
import { setWinRate, type Line } from '../lib/stats';
import { THEME } from '../lib/theme';
import type { Player } from '../lib/types';

interface Point { x: number; y: number; l: Line; n?: number }

/** Rolling 10-set win rate (or typed-in Elo) over time, one line per player. */
export function TrendChart({ lines, players, names, kind }: {
  lines: Line[];
  players: Player[];
  names: Record<Player, string>;
  kind: 'wr' | 'elo';
}) {
  const datasets = players
    .map(p => {
      const list = lines.filter(l => l.player === p);
      const data: Point[] = kind === 'elo'
        ? list.filter(l => l.perf?.eloAfter != null).map(l => ({ x: l.set.playedAt, y: l.perf!.eloAfter!, l }))
        : list.map((l, i) => {
            const window = list.slice(Math.max(0, i - 9), i + 1).map(x => x.set);
            return { x: l.set.playedAt, y: Math.round((setWinRate(window) ?? 0) * 100), l, n: window.length };
          });
      return {
        label: names[p], data,
        borderColor: THEME.player[p], backgroundColor: THEME.player[p],
        borderWidth: 2, cubicInterpolationMode: 'monotone' as const,
        pointRadius: data.length > 60 ? 0 : 3, pointHoverRadius: 6,
        pointBorderColor: THEME.solid, pointBorderWidth: 2, clip: false as const,
      };
    })
    .filter(d => d.data.length);

  if (!datasets.length) {
    return <div className="empty">{kind === 'elo' ? 'Add “Elo after the set” to your stats to see this line.' : 'Log a few sets to see the trend.'}</div>;
  }

  // Give the time axis at least a day of width, so one set doesn't stretch it across months.
  const xs = datasets.flatMap(d => d.data.map(pt => pt.x));
  const lo = Math.min(...xs), hi = Math.max(...xs);
  const pad = hi - lo < DAY_MS ? DAY_MS / 2 : 0;

  return (
    <LineChart
      aria-label={kind === 'elo' ? 'Line chart of Elo over time' : 'Line chart of set win rate over time'}
      data={{ datasets }}
      options={{
        responsive: true, maintainAspectRatio: false, animation: { duration: 350 },
        layout: { padding: { top: 8, right: 8 } },
        interaction: { mode: 'nearest', intersect: false },
        parsing: { xAxisKey: 'x', yAxisKey: 'y' },
        scales: {
          x: { type: 'linear', min: pad ? lo - pad : undefined, max: pad ? hi + pad : undefined, ticks: { maxTicksLimit: 6, callback: v => fmtDay(Number(v)) }, grid: { color: THEME.grid } },
          y: kind === 'elo'
            ? { grid: { color: THEME.grid } }
            : { min: 0, max: 100, ticks: { stepSize: 25, callback: v => `${v}%` }, grid: { color: c => (c.tick?.value === 50 ? THEME.line2 : THEME.grid) } },
        },
        plugins: {
          legend: { display: datasets.length > 1, align: 'start', labels: { usePointStyle: true, boxWidth: 8, color: THEME.ink } },
          tooltip: {
            callbacks: {
              title: items => fmtDateTime((items[0].raw as Point).x),
              label: item => {
                const pt = item.raw as Point;
                return `${item.dataset.label}: ${kind === 'elo' ? `${pt.y} Elo` : `${pt.y}% over last ${pt.n} sets`}`;
              },
              afterLabel: item => {
                const l = (item.raw as Point).l;
                return `${l.brawler} on ${l.set.map}: ${l.set.result} (${l.set.rounds.join(' ')})`;
              },
            },
          },
        },
      }}
    />
  );
}
