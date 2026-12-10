import { Fragment } from 'react';
import { pct } from '../lib/format';
import { byBrawler, winRate } from '../lib/stats';
import { winRateCellStyle } from '../lib/theme';
import type { Game, ModeId } from '../lib/types';

export interface HeatColumn { label: string; mode?: ModeId; map?: string; match: (g: Game) => boolean }
export interface HeatPick { brawler: string; mode?: ModeId; map?: string }

/** Brawlers (rows) by mode or map (columns), colored by win rate. Click a cell to open those games. */
export function Heatmap({ games, columns, allMode, onPick }: {
  games: Game[];
  columns: HeatColumn[];
  allMode?: ModeId;
  onPick: (pick: HeatPick) => void;
}) {
  const groups = byBrawler(games);
  const rows = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || a.localeCompare(b)).slice(0, 12);
  if (!rows.length) return <p className="muted small" style={{ marginTop: 10 }}>No games in this view yet.</p>;

  const cell = (list: Game[], brawler: string, label: string, mode?: ModeId, map?: string) => {
    if (!list.length) return <td className="nil">·</td>;
    const p = winRate(list) ?? 0;
    const w = list.filter(g => g.result === 'win').length;
    const l = list.filter(g => g.result === 'loss').length;
    return (
      <td>
        <button type="button" className="hc" style={winRateCellStyle(p)} data-tip={`${brawler}, ${label}: ${w}–${l}, ${pct(p)} win rate`}
          onClick={() => onPick({ brawler, mode, map })}>
          <b>{pct(p)}</b><span>{list.length}</span>
        </button>
      </td>
    );
  };

  return (
    <table className="heat">
      <thead>
        <tr><th />{columns.map(c => <th key={c.label}>{c.label}</th>)}<th>All</th></tr>
      </thead>
      <tbody>
        {rows.map(b => (
          <tr key={b}>
            <th>{b}</th>
            {columns.map(c => <Fragment key={c.label}>{cell(groups[b].filter(c.match), b, c.label, c.mode, c.map)}</Fragment>)}
            {cell(groups[b], b, 'all', allMode)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
