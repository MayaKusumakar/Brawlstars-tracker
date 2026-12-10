import { useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { DRILLS, drillsFor, type Drill, type Issue } from '../data/drills';
import { useNow } from '../hooks/useNow';
import { EVIDENCE, MODE, MODES, PLAYERS, otherPlayer } from '../lib/constants';
import { pct } from '../lib/format';
import { playedIn } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Player } from '../lib/types';
import { brawlerProfile, duoPairs, modeProfile } from '../model/insights';
import { useModel } from '../model/ModelContext';
import { detectTrends, TREND_CONFIDENCE } from '../model/trends';
import { ModelStatus } from '../ui/Bits';
import { Seg } from '../ui/Seg';

interface Reason { issue: Issue; title: string; detail: string; confidence?: number }
interface Planned { drill: Drill; because: Reason }

const PLAN_SIZE = 3;

/** Pick up to three drills, one per problem, most certain problem first, never the same drill twice. */
function plan(reasons: Reason[]): Planned[] {
  const out: Planned[] = [], used = new Set<string>();
  for (const r of reasons) {
    const d = drillsFor(r.issue).find(x => !used.has(x.id));
    if (!d) continue;
    used.add(d.id); out.push({ drill: d, because: r });
    if (out.length === PLAN_SIZE) break;
  }
  return out;
}

export function CoachView({ me }: { me: Player }) {
  const { sets, settings } = useData();
  const { reader, fitting, error } = useModel();
  const [player, setPlayer] = useState<Player>(me);
  const now = useNow();
  const partner = otherPlayer(player);
  const name = settings.players[player];

  const mine = useMemo(() => sets.filter(s => playedIn(s, player)), [sets, player]);
  const withStats = mine.filter(s => s.perf[player]).length;
  const flags = useMemo(() => detectTrends(sets, player, now), [sets, player, now]);

  const reasons = useMemo(() => {
    const list: Reason[] = flags.map(f => ({ issue: f.issue, title: f.title, detail: f.detail, confidence: f.confidence }));
    if (reader) {
      for (const b of brawlerProfile(reader, sets, player).filter(r => r.verdict.kind === 'weakness')) {
        list.push({ issue: 'weak-brawler', title: `${b.brawler} is a clear weak spot`, detail: `${b.wins}–${b.sets - b.wins} over ${b.sets} sets, below your own average even after adjusting for opponents and the meta.` });
      }
      for (const m of modeProfile(reader, sets, player, MODES.map(x => x.id)).filter(r => r.verdict.kind === 'weakness')) {
        list.push({ issue: 'weak-mode', title: `${MODE[m.mode].name} is a clear weak spot`, detail: `${m.wins}–${m.sets - m.wins} over ${m.sets} sets, below your average across modes after adjusting for opponents.` });
      }
      for (const p of duoPairs(reader, sets, settings).filter(r => r.verdict.kind === 'weakness')) {
        list.push({ issue: 'duo-coordination', title: `${p.a} + ${p.b} underperforms together`, detail: `${p.wins}–${p.sets - p.wins} over ${p.sets} sets together, worse than your two individual results would predict.` });
      }
    }
    return list;
  }, [flags, reader, sets, settings, player]);

  const planned = useMemo(() => {
    const p = plan(reasons);
    // Nothing flagged: keep improving with the general drills.
    if (p.length < PLAN_SIZE) {
      const used = new Set(p.map(x => x.drill.id));
      for (const d of DRILLS.filter(x => x.issues.includes('general') && !used.has(x.id)).slice(0, PLAN_SIZE - p.length)) {
        p.push({ drill: d, because: { issue: 'general', title: 'General improvement', detail: '' } });
      }
    }
    return p;
  }, [reasons]);

  return (
    <section className="view">
      <div className="panel">
        <div className="phead"><h2>Coach</h2><ModelStatus fitting={fitting} error={error} /></div>
        <div style={{ marginTop: 12 }}>
          <Seg label="Player" options={PLAYERS.map(p => ({ value: p, label: settings.players[p], dot: playerVar(p) }))} value={player} onChange={setPlayer} />
        </div>
        <p className="muted small" style={{ marginTop: 12 }}>
          Checks run on {name}'s {mine.length} sets ({withStats} with stats). Trend checks compare the last {EVIDENCE.trendSets * 2} sets with everything before,
          and flag something only at {(TREND_CONFIDENCE * 100).toFixed(1)}%+ confidence with at least {EVIDENCE.trendSets} sets behind it. A bad night won't trigger them.
        </p>
      </div>

      <div className="panel">
        <h3>This week's training plan</h3>
        <p className="muted small">{reasons.length ? 'One drill per problem, most certain first.' : `Nothing is flagged for ${name} right now, so these are general drills.`} Each has a target you can check in the next block of sets.</p>
        {planned.map(({ drill, because }) => (
          <div className="drill" key={drill.id} style={{ '--c': playerVar(player) } as CSSProperties}>
            <h3>{drill.title}<span className="mins">{drill.minutes} min · {drill.solo ? 'solo' : `with ${settings.players[partner]}`}</span></h3>
            {because.issue !== 'general' && <p className="small" style={{ margin: '4px 0 0' }}>For: <b>{because.title}</b></p>}
            <p className="why">{drill.why}</p>
            <ol>{drill.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
            <p className="tgt"><b>Target:</b> {drill.target}</p>
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>What's flagged</h3>
        {reasons.length ? reasons.map((r, i) => (
          <div className="flag" key={i}>
            <h3 style={{ fontSize: 16 }}>{r.title}{r.confidence != null && <span className="conf">{r.confidence >= 0.995 ? '>99%' : pct(r.confidence)} sure</span>}</h3>
            <p>{r.detail}</p>
          </div>
        )) : (
          <p className="muted small">
            Nothing yet. Checked: deaths per round, objective output, damage that doesn't turn into objective, losing after winning Round 1,
            slow starts, tilt after a loss, Elo trend, weak brawlers, weak modes and duo pairs.
            {withStats < EVIDENCE.trendSets * 2 && ` Most trend checks need about ${EVIDENCE.trendSets * 2} sets with stats to compare against your history.`}
          </p>
        )}
      </div>
      <p className="muted small foot">Drills live in <code>src/data/drills.ts</code>. Edit or add your own there, and tag each with the problems it fixes.</p>
    </section>
  );
}
