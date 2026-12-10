import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { MODE, MODES, PLAYERS, isMode } from '../lib/constants';
import { fmtDateTime, fmtK, pct } from '../lib/format';
import { awaitingStats, playedIn, setWinRate } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { MatchSet, ModeId, Performance, Player, SetResult } from '../lib/types';
import { useToast } from '../ui/Toast';

export interface HistoryFilter { player: 'all' | Player; mode: 'all' | ModeId; brawler: string; map: string; nonce: number }

const statLine = (p: Performance, s: MatchSet) => [
  p.kills != null || p.deaths != null ? `K/D ${p.kills ?? '–'}/${p.deaths ?? '–'}` : '',
  p.damage != null ? `${fmtK(p.damage)} dmg` : '',
  p.healing != null ? `${fmtK(p.healing)} heal` : '',
  p.damageTaken != null ? `${fmtK(p.damageTaken)} taken` : '',
  p.objective != null ? `${s.mode === 'heist' ? fmtK(p.objective) : p.objective}${s.mode === 'zone' ? '' : ' '}${MODE[s.mode].short}` : '',
  p.starPlayerRounds ? `★ ${p.starPlayerRounds}` : '',
  p.gadget ? p.gadget : '', p.starPower ? p.starPower : '',
  p.eloAfter != null ? `Elo ${p.eloAfter}` : '',
].filter(Boolean).join(' · ');

const ROUND_CLASS = { W: 'w', L: 'l', D: 'd' } as const;

/** Remounted (via key) when a heatmap cell hands over new filters. */
export function HistoryView({ seed, onEdit }: { seed: HistoryFilter | null; onEdit: (s: MatchSet) => void }) {
  const { sets, settings, deleteSet, kind } = useData();
  const toast = useToast();
  const [player, setPlayer] = useState<'all' | Player>(seed?.player ?? 'all');
  const [mode, setMode] = useState<'all' | ModeId>(seed?.mode ?? 'all');
  const [result, setResult] = useState<'all' | SetResult | 'pending'>('all');
  const [brawler, setBrawler] = useState(seed?.brawler ?? '');
  const [map, setMap] = useState(seed?.map ?? '');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const [armed, setArmed] = useState<string | null>(null);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(null), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sets
      .filter(s => (player === 'all' || playedIn(s, player)) && (mode === 'all' || s.mode === mode)
        && (result === 'all' || (result === 'pending' ? PLAYERS.some(p => awaitingStats(s, p)) : s.result === result))
        && (!brawler || (player === 'all' ? PLAYERS.some(p => s.brawlers[p] === brawler) : s.brawlers[player] === brawler))
        && (!map || s.map === map)
        && (!needle || [s.brawlers.a, s.brawlers.b, ...s.enemies, ...s.allies, s.map, s.notes, s.perf.a?.notes, s.perf.b?.notes]
          .some(x => (x ?? '').toLowerCase().includes(needle))))
      .reverse();
  }, [sets, player, mode, result, brawler, map, q]);

  async function remove(id: string) {
    setArmed(null);
    try { await deleteSet(id); } catch (e) { toast(`Couldn't delete: ${e instanceof Error ? e.message : 'try again.'}`); }
  }

  return (
    <section className="view">
      <div className="panel">
        <div className="phead">
          <h2>Match log</h2>
          <span className="muted small">{list.length} set{list.length === 1 ? '' : 's'}{list.length ? `, ${pct(setWinRate(list))} won` : ''}</span>
        </div>
        <div className="hf">
          <select className="in" aria-label="Player" value={player} onChange={e => setPlayer(e.target.value as 'all' | Player)}>
            <option value="all">Both players</option><option value="a">{settings.players.a}</option><option value="b">{settings.players.b}</option>
          </select>
          <select className="in" aria-label="Mode" value={mode} onChange={e => setMode(isMode(e.target.value) ? e.target.value : 'all')}>
            <option value="all">All modes</option>{MODES.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="in" aria-label="Result" value={result} onChange={e => setResult(e.target.value as typeof result)}>
            <option value="all">Any result</option><option value="win">Wins</option><option value="loss">Losses</option><option value="draw">Draws</option>
            <option value="pending">Missing someone's stats</option>
          </select>
          <input className="in" placeholder="Search brawler, enemy, map or notes" aria-label="Search" value={q} onChange={e => { setQ(e.target.value); setLimit(60); }} />
        </div>
        {(brawler || map) && (
          <div className="fchips">
            {brawler && <button type="button" className="chip sm" onClick={() => setBrawler('')}>{brawler} ✕</button>}
            {map && <button type="button" className="chip sm" onClick={() => setMap('')}>{map} ✕</button>}
          </div>
        )}
        <div id="hList">
          {!list.length ? (
            <p className="muted" style={{ marginTop: 14 }}>{sets.length ? 'No sets match these filters.' : 'No sets yet. Log your first one and it shows up here.'}</p>
          ) : (
            list.slice(0, limit).map(s => (
              <div className="hr" key={s.id}>
                <span className={`rb r-${s.result}`}>{s.result === 'win' ? 'Win' : s.result === 'loss' ? 'Loss' : 'Draw'}</span>
                <div>
                  <div>
                    <b>{s.map}</b> <span className="muted">· {MODE[s.mode].name} · {fmtDateTime(s.playedAt)}</span>{' '}
                    <span className="pips inline" title="Rounds">{s.rounds.map((r, i) => <i key={i} className={ROUND_CLASS[r]} />)}</span>
                  </div>
                  <div className="teamline">
                    {PLAYERS.filter(p => s.brawlers[p]).map(p => <span key={p}><b>{s.brawlers[p]}</b> </span>)}
                    {s.allies.map(a => <span key={a}>{a} </span>)}
                    <span>vs {s.enemies.join(', ')}</span>
                    {(s.ourBans.length > 0 || s.enemyBans.length > 0) && <span> · bans {[...s.ourBans, ...s.enemyBans].join(', ')}</span>}
                  </div>
                  {PLAYERS.filter(p => playedIn(s, p)).map(p => (
                    <div className="statline" key={p}>
                      <span className="who"><i className="dot" style={{ '--c': playerVar(p) } as CSSProperties} />{settings.players[p]}</span>{' '}
                      {s.perf[p] ? <span className="small">{statLine(s.perf[p]!, s) || 'No stats entered'}{s.perf[p]!.notes && <span className="muted"> · “{s.perf[p]!.notes}”</span>}</span>
                        : <span className="waiting">Waiting for {settings.players[p]}'s stats</span>}
                    </div>
                  ))}
                  {s.notes && <div className="small muted">“{s.notes}”</div>}
                </div>
                <div className="ha">
                  <button type="button" className="chip sm" onClick={() => onEdit(s)}>Edit</button>
                  <button type="button" className="chip sm" onClick={() => (armed === s.id ? remove(s.id) : setArmed(s.id))}>
                    {armed === s.id ? 'Tap again to delete' : 'Delete'}
                  </button>
                </div>
              </div>
            ))
          )}
          {list.length > limit && (
            <div className="actions"><button type="button" className="btn ghost" onClick={() => setLimit(limit + 60)}>Show {Math.min(60, list.length - limit)} more</button></div>
          )}
        </div>
        <p className="muted small">Deleting a set removes both players' stat lines with it. Edit opens the set on the Log tab with your own stats.</p>
        {kind === 'sample' && <p className="muted small">Sample mode: edits and deletes here aren't saved.</p>}
      </div>
    </section>
  );
}
