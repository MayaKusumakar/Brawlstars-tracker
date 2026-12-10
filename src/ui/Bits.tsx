import { useState, type CSSProperties } from 'react';
import { EVIDENCE } from '../lib/constants';
import { pct } from '../lib/format';
import type { Estimate } from '../model/model';
import { effectPoints, type Verdict } from '../model/insights';

/** Text input with the shared brawler list as suggestions. */
export function BrawlerInput({ value, onChange, placeholder = 'Brawler', label, id, invalid }: {
  value: string; onChange: (v: string) => void; placeholder?: string; label?: string; id?: string; invalid?: boolean;
}) {
  return (
    <input className={`in${invalid ? ' bad' : ''}`} id={id} list="brawlerList" autoComplete="off" maxLength={40}
      placeholder={placeholder} aria-label={label ?? placeholder} value={value} onChange={e => onChange(e.target.value)} />
  );
}

/** Up to `max` brawlers as removable chips (bans). */
export function BrawlerChips({ values, onChange, max = 3, normalize, label }: {
  values: string[]; onChange: (v: string[]) => void; max?: number; normalize: (s: string) => string; label: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const b = normalize(draft);
    if (b && !values.includes(b) && values.length < max) onChange([...values, b]);
    setDraft('');
  };
  return (
    <div className="chipin">
      {values.map(v => <button key={v} type="button" className="chip sm" onClick={() => onChange(values.filter(x => x !== v))} aria-label={`Remove ${v}`}>{v} ✕</button>)}
      {values.length < max && (
        <input className="in" list="brawlerList" autoComplete="off" placeholder={values.length ? 'Add another' : 'Add'} aria-label={label} value={draft}
          onChange={e => setDraft(e.target.value)} onBlur={() => draft.trim() && add()}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      )}
    </div>
  );
}

export function VerdictBadge({ v }: { v: Verdict }) {
  return <span className={`vb ${v.kind}`}>{v.label}</span>;
}

/** An effect in win-chance points around 0, with its 90% range, on a ±25-point track. */
export function EffectBar({ est, color = 'var(--acc)' }: { est: Estimate; color?: string }) {
  const e = effectPoints(est);
  const x = (v: number) => 50 + Math.max(-25, Math.min(25, v * 100)) * 2;
  const sign = (v: number) => {
    const r = Math.round(v * 100);
    return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}`;
  };
  return (
    <div className="eff" style={{ '--c': color } as CSSProperties}
      data-tip={`${sign(e.mid)} points vs your average (90% range ${sign(e.lo)} to ${sign(e.hi)}), ${est.sets} sets`}>
      <span className="track"><span className="mid" />
        <span className="rng" style={{ left: `${x(e.lo)}%`, width: `${x(e.hi) - x(e.lo)}%` }} />
        <span className="pt" style={{ left: `${x(e.mid)}%` }} />
      </span>
      <span className="effv">{sign(e.mid)}<small> pts</small></span>
    </div>
  );
}

/** A predicted set win chance with its 90% range, on a 20–80% track. */
export function ChanceBar({ p, lo, hi, color = 'var(--acc)' }: { p: number; lo: number; hi: number; color?: string }) {
  const x = (v: number) => ((Math.min(0.8, Math.max(0.2, v)) - 0.2) / 0.6) * 100;
  return (
    <div className="eff" style={{ '--c': color } as CSSProperties} data-tip={`${pct(p)} set win chance, 90% range ${pct(lo)}–${pct(hi)}`}>
      <span className="track"><span className="mid" />
        <span className="rng" style={{ left: `${x(lo)}%`, width: `${x(hi) - x(lo)}%` }} />
        <span className="pt" style={{ left: `${x(p)}%` }} />
      </span>
      <span className="effv">{pct(p)}</span>
    </div>
  );
}

export function EvidenceNote() {
  return (
    <p className="muted small">
      Every number is opponent-adjusted and shrunk toward its prior, and the bars show 90% ranges.
      A <b>Strength</b> or <b>Weakness</b> label appears only after {EVIDENCE.brawlerSets}+ sets (brawlers),
      {' '}{EVIDENCE.modeSets}+ (modes) or {EVIDENCE.pairSets}+ (duo pairs), and only when the whole range clears zero.
    </p>
  );
}

export function ModelStatus({ fitting, error }: { fitting: boolean; error?: string }) {
  if (error) return <span className="muted small">Model error: {error}</span>;
  return fitting ? <span className="muted small">Updating the model…</span> : null;
}
