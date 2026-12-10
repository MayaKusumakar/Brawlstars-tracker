import { pct } from '../lib/format';
import { setWinRate } from '../lib/stats';
import type { MatchSet } from '../lib/types';

/** One horizontal set-win-rate bar with a 50% line, or a dash with no sets. */
export function WinRateRow({ label, sets }: { label: string; sets: MatchSet[] }) {
  if (!sets.length) {
    return (
      <div className="br">
        <span className="bn">{label}</span><span className="bt half" /><span className="bv muted">–</span>
      </div>
    );
  }
  const p = setWinRate(sets) ?? 0;
  return (
    <div className="br" data-tip={`${label}: ${pct(p)} set win rate over ${sets.length} set${sets.length > 1 ? 's' : ''}`}>
      <span className="bn">{label}</span>
      <span className="bt half"><i style={{ width: `${(p * 100).toFixed(1)}%` }} /></span>
      <span className="bv">{pct(p)} <small>{sets.length}</small></span>
    </div>
  );
}

export interface BarDatum { label: string; value: number; display: string; n: number; tip: string }

/** Ranked list of horizontal bars, scaled to the largest value (or to 100% for rates). */
export function BarList({ rows, max, halfLine }: { rows: BarDatum[]; max: number; halfLine?: boolean }) {
  return (
    <>
      {rows.map(r => (
        <div className="br" key={r.label} data-tip={r.tip}>
          <span className="bn">{r.label}</span>
          <span className={`bt${halfLine ? ' half' : ''}`}><i style={{ width: `${((r.value / max) * 100).toFixed(1)}%` }} /></span>
          <span className="bv">{r.display}{r.n >= 0 && <> <small>{r.n}</small></>}</span>
        </div>
      ))}
    </>
  );
}
