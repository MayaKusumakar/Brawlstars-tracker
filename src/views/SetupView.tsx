import { useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { MODE, MODES, PLAYERS, TIERS } from '../lib/constants';
import { toLocalInput } from '../lib/format';
import { allBrawlers, normalizeBrawler, tierOf } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Game, ModeId, Player, SettingKey, Settings, Tier } from '../lib/types';
import { Seg } from '../ui/Seg';
import { useToast } from '../ui/Toast';

export function SetupView() {
  const { games, settings, saveSetting } = useData();
  const toast = useToast();
  const brawlers = useMemo(() => allBrawlers(games), [games]);

  async function save<K extends SettingKey>(key: K, value: Settings[K], done?: string) {
    try { await saveSetting(key, value); if (done) toast(done); }
    catch (e) { toast(`Couldn't save that setting: ${e instanceof Error ? e.message : 'try again.'}`); }
  }

  return (
    <section className="view" id="v-setup">
      <Names key={`${settings.players.a}|${settings.players.b}`} settings={settings} onSave={players => save('players', players, 'Names saved')} />
      <Tiers settings={settings} games={games} onSave={tiers => save('tiers', tiers)} />
      <MapPool settings={settings} onSave={maps => save('maps', maps)} />
      <Roster settings={settings} brawlers={brawlers} onSave={roster => save('roster', roster)} />
      <Export />
    </section>
  );
}

function Names({ settings, onSave }: { settings: Settings; onSave: (p: Settings['players']) => void }) {
  const [a, setA] = useState(settings.players.a);
  const [b, setB] = useState(settings.players.b);
  return (
    <div className="panel">
      <h2>Players</h2>
      <div className="grid2" style={{ marginTop: 12 }}>
        <label className="num"><span><i className="dot" style={{ '--c': playerVar('a') } as CSSProperties} />Player 1 (violet)</span>
          <input className="in" maxLength={24} value={a} onChange={e => setA(e.target.value)} />
        </label>
        <label className="num"><span><i className="dot" style={{ '--c': playerVar('b') } as CSSProperties} />Player 2 (orange)</span>
          <input className="in" maxLength={24} value={b} onChange={e => setB(e.target.value)} />
        </label>
      </div>
      <div className="actions">
        <button className="btn" type="button" onClick={() => onSave({ a: a.trim().slice(0, 24) || 'Player 1', b: b.trim().slice(0, 24) || 'Player 2' })}>Save names</button>
      </div>
      <p className="muted small">Tap your card at the top to choose who you're logging as. Each phone or browser remembers its own choice.</p>
    </div>
  );
}

function Tiers({ settings, games, onSave }: { settings: Settings; games: Game[]; onSave: (t: Settings['tiers']) => void }) {
  const [mode, setMode] = useState<ModeId>('gem');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const current = settings.tiers[mode] ?? {};

  function setTier(brawler: string, tier: Tier) {
    const next: Settings['tiers'] = JSON.parse(JSON.stringify(settings.tiers));
    const m = { ...(next[mode] ?? {}) };
    if (tier === 'B') delete m[brawler]; else m[brawler] = tier;
    next[mode] = m;
    onSave(next);
  }

  return (
    <div className="panel">
      <h2>Meta tiers</h2>
      <p className="muted small">Each brawler's starting win chance in a mode, before your own games count: S 56%, A 53%, B 50% (default), C 47%, D 44%. The starting A picks are TrophyCoach's best brawlers per mode for November 2026. Change them as the meta moves.</p>
      <div style={{ marginTop: 12 }}><Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode} onChange={setMode} /></div>
      <div className="tadd">
        <input className="in" list="brawlerList" autoComplete="off" placeholder="Brawler" aria-label="Brawler" value={name} onChange={e => { setName(e.target.value); setErr(''); }} />
        <div className="seg">
          {TIERS.map(t => (
            <button key={t} type="button" className="chip" aria-label={`Set tier ${t}`} onClick={() => {
              const b = normalizeBrawler(name, games);
              if (!b) { setErr('Type a brawler first.'); return; }
              setTier(b, t); setName('');
            }}>{t}</button>
          ))}
        </div>
      </div>
      <div className="err">{err}</div>
      {TIERS.filter(t => t !== 'B').some(t => Object.values(current).includes(t)) ? (
        TIERS.filter(t => t !== 'B').map(t => {
          const list = Object.keys(current).filter(b => tierOf(settings, mode, b) === t).sort();
          return list.length ? (
            <div className="trow" key={t}>
              <span className={`tier t${t}`}>{t}</span>
              {list.map(b => <button key={b} type="button" className="chip sm" aria-label={`Reset ${b} to B`} onClick={() => setTier(b, 'B')}>{b} ✕</button>)}
            </div>
          ) : null;
        })
      ) : <p className="muted small" style={{ marginTop: 10 }}>Every brawler is at B in {MODE[mode].name}.</p>}
    </div>
  );
}

function MapPool({ settings, onSave }: { settings: Settings; onSave: (m: Settings['maps']) => void }) {
  const [draft, setDraft] = useState<Partial<Record<ModeId, string>>>({});
  const add = (mode: ModeId) => {
    const n = (draft[mode] ?? '').trim().slice(0, 60);
    const list = settings.maps[mode] ?? [];
    if (!n || list.includes(n)) return;
    onSave({ ...settings.maps, [mode]: [...list, n] });
    setDraft(d => ({ ...d, [mode]: '' }));
  };
  return (
    <div className="panel">
      <h2>Ranked map pool</h2>
      <p className="muted small">Loaded with the pool for the Ranked season that started November 19, 2026. Add or remove maps when it changes.</p>
      {MODES.map(m => (
        <div className="mrow" key={m.id}>
          <b>{m.name}</b>
          <div className="seg" style={{ marginTop: 8 }}>
            {(settings.maps[m.id] ?? []).map(n => (
              <button key={n} type="button" className="chip sm" aria-label={`Remove ${n}`}
                onClick={() => onSave({ ...settings.maps, [m.id]: (settings.maps[m.id] ?? []).filter(x => x !== n) })}>{n} ✕</button>
            ))}
          </div>
          <div className="addm">
            <input className="in" maxLength={60} placeholder={`Add a ${m.name} map`} aria-label={`Add a ${m.name} map`} value={draft[m.id] ?? ''}
              onChange={e => setDraft(d => ({ ...d, [m.id]: e.target.value }))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(m.id); } }} />
            <button type="button" className="chip" onClick={() => add(m.id)}>Add</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Roster({ settings, brawlers, onSave }: { settings: Settings; brawlers: string[]; onSave: (r: Settings['roster']) => void }) {
  const [player, setPlayer] = useState<Player>('a');
  const [q, setQ] = useState('');
  const mine = settings.roster[player];
  const needle = q.trim().toLowerCase();
  return (
    <div className="panel">
      <h2>Power 11 roster</h2>
      <p className="muted small">Ranked needs Power 11. Tap the brawlers each of you has there, and Map picks can stick to them.</p>
      <div style={{ marginTop: 12 }}><Seg label="Player" options={PLAYERS.map(p => ({ value: p, label: settings.players[p], dot: playerVar(p) }))} value={player} onChange={setPlayer} /></div>
      <input className="in" placeholder="Search brawlers" aria-label="Search brawlers" style={{ marginTop: 12 }} value={q} onChange={e => setQ(e.target.value)} />
      <div className="seg roster">
        {brawlers.filter(b => !needle || b.toLowerCase().includes(needle)).map(b => (
          <button key={b} type="button" className="chip sm" aria-pressed={mine.includes(b)}
            onClick={() => onSave({ ...settings.roster, [player]: mine.includes(b) ? mine.filter(x => x !== b) : [...mine, b].sort() })}>{b}</button>
        ))}
      </div>
    </div>
  );
}

function Export() {
  const { games, settings } = useData();
  const toast = useToast();
  const csv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const cols = ['played_at', 'player', 'mode', 'map', 'brawler', 'result', 'star_player', 'duo', 'partner_brawler', 'kills', 'deaths', 'damage', 'healing', 'damage_taken', 'objective', 'elo', 'notes'];
    const rows = games.map(g => [toLocalInput(new Date(g.playedAt)).replace('T', ' '), settings.players[g.player], MODE[g.mode].name, g.map, g.brawler, g.result,
      g.starPlayer ? 'yes' : '', g.duo ? 'yes' : '', g.partnerBrawler, g.kills, g.deaths, g.damage, g.healing, g.damageTaken, g.objective, g.elo, g.notes].map(q).join(','));
    return [cols.join(','), ...rows].join('\n');
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `ranked-games-${toLocalInput(new Date()).slice(0, 10)}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(csv()); toast(`Copied ${games.length} games`); }
    catch { toast("Couldn't copy here. Use Download instead."); }
  };
  return (
    <div className="panel">
      <h2>Export</h2>
      <p className="muted small">Every game as a spreadsheet file. The same data is always in your Supabase project's games table too.</p>
      <div className="actions">
        <button className="btn" type="button" onClick={download}>Download CSV</button>
        <button className="btn ghost" type="button" onClick={copy}>Copy CSV</button>
      </div>
    </div>
  );
}
