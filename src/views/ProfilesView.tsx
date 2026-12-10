import { useMemo, useState } from 'react';
import { useData } from '../data/DataContext';
import { EVIDENCE, MODE, MODES, PLAYERS } from '../lib/constants';
import { pct } from '../lib/format';
import { playedIn, setWinRate } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Player } from '../lib/types';
import { brawlerProfile, modeProfile, statHighlights } from '../model/insights';
import { useModel } from '../model/ModelContext';
import { EffectBar, EvidenceNote, ModelStatus, VerdictBadge } from '../ui/Bits';
import { Seg } from '../ui/Seg';

export function ProfilesView({ me }: { me: Player }) {
  const { sets, settings } = useData();
  const { reader, fitting, error } = useModel();
  const [player, setPlayer] = useState<Player>(me);
  const color = playerVar(player);

  const mine = useMemo(() => sets.filter(s => playedIn(s, player)), [sets, player]);
  const brawlers = useMemo(() => (reader ? brawlerProfile(reader, sets, player) : []), [reader, sets, player]);
  const modes = useMemo(() => (reader ? modeProfile(reader, sets, player, MODES.map(m => m.id)).filter(m => m.sets > 0) : []), [reader, sets, player]);
  const highlights = useMemo(() => statHighlights(sets, player), [sets, player]);

  const strengths = [...brawlers.filter(b => b.verdict.kind === 'strength').map(b => b.brawler), ...modes.filter(m => m.verdict.kind === 'strength').map(m => MODE[m.mode].name)];
  const weaknesses = [...brawlers.filter(b => b.verdict.kind === 'weakness').map(b => b.brawler), ...modes.filter(m => m.verdict.kind === 'weakness').map(m => MODE[m.mode].name)];

  return (
    <section className="view">
      <div className="panel">
        <div className="phead"><h2>Performance profile</h2><ModelStatus fitting={fitting} error={error} /></div>
        <div style={{ marginTop: 12 }}>
          <Seg label="Player" options={PLAYERS.map(p => ({ value: p, label: settings.players[p], dot: playerVar(p) }))} value={player} onChange={setPlayer} />
        </div>
        <div className="kpis">
          <div className="kpi"><span className="k">Sets</span><span className="v">{mine.length}</span></div>
          <div className="kpi"><span className="k">Set win rate</span><span className="v">{pct(setWinRate(mine))}</span></div>
          <div className="kpi"><span className="k">Strengths</span><span className="v" style={{ fontSize: 18 }}>{strengths.length ? strengths.join(', ') : '—'}</span></div>
          <div className="kpi"><span className="k">Weaknesses</span><span className="v" style={{ fontSize: 18 }}>{weaknesses.length ? weaknesses.join(', ') : '—'}</span></div>
        </div>
        {!strengths.length && !weaknesses.length && (
          <p className="note">No verdicts yet, and that's on purpose: nothing has enough sets with a clear enough difference. Keep logging. Main brawlers usually reach a verdict after a few dozen sets.</p>
        )}
      </div>

      <div className="panel">
        <h3>Brawlers</h3>
        <p className="muted small">Your opponent-adjusted result on each brawler compared with your own average, in win-chance points. It's already corrected for the enemy comps you faced and each brawler's meta tier.</p>
        <div className="rows">
          <div className="row rowhead"><span>Brawler</span><span>Record</span><span>Effect (90% range)</span><span className="vcell">Verdict</span></div>
          {brawlers.length ? brawlers.map(r => (
            <div className="row" key={r.brawler}>
              <span className="nm2">{r.brawler}</span>
              <span className="rec">{r.wins}–{r.sets - r.wins}</span>
              <EffectBar est={r.est} color={color} />
              <span className="vcell"><VerdictBadge v={r.verdict} /></span>
            </div>
          )) : <p className="muted small">No sets yet.</p>}
        </div>
      </div>

      <div className="cols2">
        <div className="panel">
          <h3>Modes</h3>
          <div className="rows">
            {modes.length ? modes.map(m => (
              <div className="row" key={m.mode} style={{ gridTemplateColumns: 'minmax(90px,30%) 56px minmax(0,1fr)' }}>
                <span className="nm2">{MODE[m.mode].name}</span>
                <span className="rec">{m.wins}–{m.sets - m.wins}</span>
                <div><EffectBar est={m.est} color={color} /><div style={{ marginTop: 4 }}><VerdictBadge v={m.verdict} /></div></div>
              </div>
            )) : <p className="muted small">No sets yet.</p>}
          </div>
        </div>
        <div className="panel">
          <h3>Stat patterns</h3>
          <p className="muted small">Per-round stats on one brawler that differ clearly from your other brawlers (needs {EVIDENCE.trendSets}+ sets each, 95% one-sided).</p>
          {highlights.length ? highlights.map((h, i) => (
            <div className="flag" key={i}>
              <h3 style={{ fontSize: 15 }}><span className={`vb ${h.good ? 'strength' : 'weakness'}`}>{h.good ? 'Good' : 'Watch'}</span>{h.brawler}</h3>
              <p>{h.text} ({h.n} sets)</p>
            </div>
          )) : <p className="muted small">Nothing clear yet.</p>}
        </div>
      </div>
      <EvidenceNote />
    </section>
  );
}
