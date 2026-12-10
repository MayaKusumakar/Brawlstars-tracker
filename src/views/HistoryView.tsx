import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { MODE, MODES, isMode } from '../lib/constants';
import { fmtDateTime, fmtK, pct } from '../lib/format';
import { winRate } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Game, ModeId, Player, Result } from '../lib/types';
import { useToast } from '../ui/Toast';

export interface HistoryFilter { player: 'all' | Player; mode: 'all' | ModeId; brawler: string; map: string; nonce: number }

const statLine = (g: Game) => [
  g.kills != null || g.deaths != null ? `K/D ${g.kills ?? '–'}/${g.deaths ?? '–'}` : '',
  g.damage != null ? `${fmtK(g.damage)} dmg` : '',
  g.healing != null ? `${fmtK(g.healing)} heal` : '',
  g.damageTaken != null ? `${fmtK(g.damageTaken)} taken` : '',
  g.objective != null ? `${g.mode === 'heist' ? fmtK(g.objective) : g.objective}${g.mode === 'zone' ? '' : ' '}${MODE[g.mode].short}` : '',
  g.elo != null ? `Elo ${g.elo}` : '',
].filter(Boolean).join(' · ');

/** Remounted (via key) when a heatmap cell hands over new filters. */
export function HistoryView({ seed, onEdit }: { seed: HistoryFilter | null; onEdit: (g: Game) => void }) {
  const { games, settings, deleteGame, kind } = useData();
  const toast = useToast();
  const [player, setPlayer] = useState<'all' | Player>(seed?.player ?? 'all');
  const [mode, setMode] = useState<'all' | ModeId>(seed?.mode ?? 'all');
  const [result, setResult] = useState<'all' | Result>('all');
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
    return games
      .filter(g => (player === 'all' || g.player === player) && (mode === 'all' || g.mode === mode) && (result === 'all' || g.result === result)
        && (!brawler || g.brawler === brawler) && (!map || g.map === map)
        && (!needle || [g.brawler, g.map, g.notes, g.partnerBrawler].some(x => (x ?? '').toLowerCase().includes(needle))))
      .reverse();
  }, [games, player, mode, result, brawler, map, q]);

  async function remove(id: string) {
    setArmed(null);
    try { await deleteGame(id); } catch (e) { toast(`Couldn't delete: ${e instanceof Error ? e.message : 'try again.'}`); }
  }

  return (
    <section className="view">
      <div className="panel">
        <div className="phead">
          <h2>Match log</h2>
          <span className="muted small">{list.length} game{list.length === 1 ? '' : 's'}{list.length ? `, ${pct(winRate(list))} wins` : ''}</span>
        </div>
        <div className="hf">
          <select className="in" aria-label="Player" value={player} onChange={e => setPlayer(e.target.value as 'all' | Player)}>
            <option value="all">Both players</option><option value="a">{settings.players.a}</option><option value="b">{settings.players.b}</option>
          </select>
          <select className="in" aria-label="Mode" value={mode} onChange={e => setMode(isMode(e.target.value) ? e.target.value : 'all')}>
            <option value="all">All modes</option>{MODES.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select className="in" aria-label="Result" value={result} onChange={e => setResult(e.target.value as 'all' | Result)}>
            <option value="all">Any result</option><option value="win">Wins</option><option value="loss">Losses</option><option value="draw">Draws</option>
          </select>
          <input className="in" placeholder="Search brawler, map or notes" aria-label="Search" value={q} onChange={e => { setQ(e.target.value); setLimit(60); }} />
        </div>
        {(brawler || map) && (
          <div className="fchips">
            {brawler && <button type="button" className="chip sm" onClick={() => setBrawler('')}>{brawler} ✕</button>}
            {map && <button type="button" className="chip sm" onClick={() => setMap('')}>{map} ✕</button>}
          </div>
        )}
        <div id="hList">
          {!list.length ? (
            <p className="muted" style={{ marginTop: 14 }}>{games.length ? 'No games match these filters.' : 'No games yet. Log your first one and it shows up here.'}</p>
          ) : (
            list.slice(0, limit).map(g => {
              const stats = statLine(g);
              return (
                <div className="hr" key={g.id}>
                  <span className={`rb r-${g.result}`}>{g.result === 'win' ? 'Win' : g.result === 'loss' ? 'Loss' : 'Draw'}</span>
                  <div>
                    <div><b>{g.brawler}</b>{g.starPlayer && <> <span className="star" title="Star player">★</span></>} <span className="muted">on {g.map} · {MODE[g.mode].name}</span></div>
                    <div className="small muted">
                      <i className="dot" style={{ '--c': playerVar(g.player) } as CSSProperties} />
                      {settings.players[g.player]}{g.duo ? ` with ${g.partnerBrawler ?? 'partner'}` : ''} · {fmtDateTime(g.playedAt)}
                    </div>
                    {stats && <div className="small">{stats}</div>}
                    {g.notes && <div className="small muted">“{g.notes}”</div>}
                  </div>
                  <div className="ha">
                    <button type="button" className="chip sm" onClick={() => onEdit(g)}>Edit</button>
                    <button type="button" className="chip sm" onClick={() => (armed === g.id ? remove(g.id) : setArmed(g.id))}>
                      {armed === g.id ? 'Tap again to delete' : 'Delete'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
          {list.length > limit && (
            <div className="actions"><button type="button" className="btn ghost" onClick={() => setLimit(limit + 60)}>Show {Math.min(60, list.length - limit)} more</button></div>
          )}
        </div>
        {kind === 'sample' && <p className="muted small">Sample mode: edits and deletes here aren't saved.</p>}
      </div>
    </section>
  );
}
