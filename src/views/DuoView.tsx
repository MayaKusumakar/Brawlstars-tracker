import { useMemo, useState } from 'react';
import { useData } from '../data/DataContext';
import { EVIDENCE, MODES } from '../lib/constants';
import { isDuo, setWinRate } from '../lib/stats';
import { pct } from '../lib/format';
import type { ModeId } from '../lib/types';
import { duoPairs } from '../model/insights';
import { useModel } from '../model/ModelContext';
import { ChanceBar, EffectBar, ModelStatus, VerdictBadge } from '../ui/Bits';
import { Seg } from '../ui/Seg';

export function DuoView() {
  const { sets, settings } = useData();
  const { reader, fitting, error } = useModel();
  const [mode, setMode] = useState<'any' | ModeId>('any');
  const [mapChoice, setMapChoice] = useState('');
  const maps = mode === 'any' ? [] : settings.maps[mode] ?? [];
  const map = maps.includes(mapChoice) ? mapChoice : '';

  const duoSets = useMemo(() => sets.filter(isDuo), [sets]);
  const rows = useMemo(() => {
    if (!reader) return [];
    const list = duoPairs(reader, mode === 'any' ? sets : sets.filter(s => s.mode === mode), settings, mode !== 'any' && map ? { mode, map } : undefined);
    // Rank by the low end of the range, so a 2–0 pair can't outrank a well-tested one on luck.
    return list.sort((x, y) => (y.chance?.lo ?? 0) - (x.chance?.lo ?? 0));
  }, [reader, sets, settings, mode, map]);

  return (
    <section className="view">
      <div className="panel">
        <div className="phead"><h2>Duo synergy</h2><ModelStatus fitting={fitting} error={error} /></div>
        <p className="muted small">
          Each pair you've played together: {settings.players.a}'s brawler + {settings.players.b}'s brawler.
          <b> Win chance</b> is the predicted chance to take a best-of-3 against an average comp{map ? ` on ${map}` : ''}, built from both your personal effects plus the pair term.
          <b> Synergy</b> is the part that only exists when you play this pair together, and it's already adjusted for maps and the enemy comps you faced.
        </p>
        <div className="kpis">
          <div className="kpi"><span className="k">Sets together</span><span className="v">{duoSets.length}</span></div>
          <div className="kpi"><span className="k">Win rate together</span><span className="v">{pct(setWinRate(duoSets))}</span></div>
          <div className="kpi"><span className="k">Pairs tried</span><span className="v">{new Set(duoSets.map(s => `${s.brawlers.a}|${s.brawlers.b}`)).size}</span></div>
        </div>
        <span className="lbl">Mode</span>
        <Seg label="Mode" options={[{ value: 'any' as const, label: 'All modes' }, ...MODES.map(m => ({ value: m.id, label: m.name }))]} value={mode} onChange={m => { setMode(m); setMapChoice(''); }} />
        {mode !== 'any' && (
          <>
            <span className="lbl">Map (optional)</span>
            <Seg label="Map" options={[{ value: '', label: 'Any map' }, ...maps.map(n => ({ value: n, label: n }))]} value={map} onChange={setMapChoice} />
          </>
        )}
      </div>

      <div className="panel">
        <div className="rows">
          <div className="row rowhead" style={{ gridTemplateColumns: 'minmax(150px,28%) 64px minmax(0,1fr) minmax(0,1fr)' }}><span>Pair</span><span>Record</span><span>Win chance (90%)</span><span>Synergy</span></div>
          {rows.length ? rows.map(r => (
            <div className="row" key={`${r.a}|${r.b}`} style={{ gridTemplateColumns: 'minmax(150px,28%) 64px minmax(0,1fr) minmax(0,1fr)' }}>
              <span className="nm2 combo">{r.a}<i>+</i>{r.b}</span>
              <span className="rec">{r.wins}–{r.sets - r.wins}</span>
              {r.chance ? <ChanceBar {...r.chance} /> : <span />}
              <div><EffectBar est={r.synergy} /><div style={{ marginTop: 4 }}><VerdictBadge v={r.verdict} /></div></div>
            </div>
          )) : <p className="muted small">No sets together yet{mode !== 'any' ? ' in this mode' : ''}.</p>}
        </div>
        <p className="muted small">
          Sorted by the low end of the win-chance range, so well-tested pairs rank above pairs that got lucky in a couple of sets.
          A pair is called <b>Proven synergy</b> or <b>Anti-synergy</b> only after {EVIDENCE.pairSets}+ sets together, and only when the synergy range clears zero.
        </p>
        <p className="muted small">
          If one of you nearly always plays a brawler with the same partner pick, the model can't tell “good together” apart from “good on that brawler”,
          so synergy stays near zero and the win chance carries the signal. Mixing partners now and then sharpens it.
        </p>
      </div>
    </section>
  );
}
