import { Fragment } from 'react';
import { pct } from '../lib/format';
import { setWinRate, type Line } from '../lib/stats';
import { winRateCellStyle } from '../lib/theme';
import type { MatchSet, ModeId } from '../lib/types';

export interface HeatColumn { label: string; mode?: ModeId; map?: string; match: (s: MatchSet) => boolean }
export interface HeatPick { brawler: string; mode?: ModeId; map?: string }

/** Brawlers (rows) by mode or map (columns), colored by raw set win rate. Click a cell to open those sets. */
export function Heatmap({ lines, columns, allMode, onPick }: {
  lines: Line[];
  columns: HeatColumn[];
  allMode?: ModeId;
  onPick: (pick: HeatPick) => void;
}) {
  const groups = new Map<string, MatchSet[]>();
  for (const l of lines) groups.set(l.brawler, [...(groups.get(l.brawler) ?? []), l.set]);
  const rows = [...groups.keys()].sort((a, b) => groups.get(b)!.length - groups.get(a)!.length || a.localeCompare(b)).slice(0, 12);
  if (!rows.length) return <p className="muted small" style={{ marginTop: 10 }}>No sets in this view yet.</p>;

  const cell = (list: MatchSet[], brawler: string, label: string, mode?: ModeId, map?: string) => {
    if (!list.length) return <td className="nil">·</td>;
    const p = setWinRate(list) ?? 0;
    const w = list.filter(s => s.result === 'win').length;
    const l = list.filter(s => s.result === 'loss').length;
    return (
      <td>
        <button type="button" className="hc" style={winRateCellStyle(p)} data-tip={`${brawler}, ${label}: ${w}–${l} in sets, ${pct(p)} (raw, not opponent-adjusted)`}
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
            {columns.map(c => <Fragment key={c.label}>{cell(groups.get(b)!.filter(c.match), b, c.label, c.mode, c.map)}</Fragment>)}
            {cell(groups.get(b)!, b, 'all', allMode)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
