import { useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { brawlerDataSyncedAt, KNOWN_BRAWLERS } from '../lib/brawlerData';
import { DEFAULT_TIERS, MODE, MODES, PLAYERS, TIERS, TIERS_SOURCE } from '../lib/constants';
import { fmtDateTime, toLocalInput } from '../lib/format';
import { linesFor, normalizeBrawler, tierOf } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { ModeId, Player, SettingKey, Settings, Tier } from '../lib/types';
import { BrawlerChips } from '../ui/Bits';
import { Seg } from '../ui/Seg';
import { useToast } from '../ui/Toast';

export function SetupView() {
  const { settings, brawlers, saveSetting } = useData();
  const toast = useToast();

  async function save<K extends SettingKey>(key: K, value: Settings[K], done?: string) {
    try { await saveSetting(key, value); if (done) toast(done); }
    catch (e) { toast(`Couldn't save that setting: ${e instanceof Error ? e.message : 'try again.'}`); }
  }

  return (
    <section className="view" id="v-setup">
      <Names key={`${settings.players.a}|${settings.players.b}`} settings={settings} onSave={players => save('players', players, 'Names saved')} />
      <Tiers settings={settings} brawlers={brawlers} onSave={tiers => save('tiers', tiers)} />
      <MapPool settings={settings} onSave={maps => save('maps', maps)} />
      <Roster settings={settings} brawlers={brawlers} onSave={roster => save('roster', roster)} />
      <Counters settings={settings} brawlers={brawlers} onSave={counters => save('counters', counters)} />
      <BrawlerData />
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

/** Tier maps with keys in a fixed order, so two can be compared as JSON. */
const sortTiers = (t: Settings['tiers']) =>
  Object.fromEntries(Object.keys(t).sort().map(m => [m, Object.fromEntries(Object.entries(t[m as ModeId] ?? {}).sort(([x], [y]) => x.localeCompare(y)))]));

function Tiers({ settings, brawlers, onSave }: { settings: Settings; brawlers: string[]; onSave: (t: Settings['tiers']) => void }) {
  const [mode, setMode] = useState<ModeId>('gem');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const current = settings.tiers[mode] ?? {};
  const [armed, setArmed] = useState(false);
  const sameAsSeason = JSON.stringify(sortTiers(settings.tiers)) === JSON.stringify(sortTiers(DEFAULT_TIERS));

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
      <p className="muted small">Each brawler's starting round win chance in a mode, before your own sets count: S 56%, A 53%, B 50% (default), C 47%, D 44%. The model also uses these for enemy picks, so a loss to an S-tier comp counts against you less.</p>
      <p className="muted small">
        Season tiers: {TIERS_SOURCE}. {sameAsSeason ? 'You are using them as-is.' : 'You have your own edits saved.'}
        {' '}Tap a brawler below to send it back to B, or add one above.
      </p>
      {!sameAsSeason && (
        <div className="actions" style={{ marginTop: 8 }}>
          <button type="button" className="btn ghost" onClick={() => {
            if (armed) { onSave(DEFAULT_TIERS); setArmed(false); } else setArmed(true);
          }}>{armed ? 'Tap again to replace all your tiers' : 'Use the season tiers'}</button>
        </div>
      )}
      <div style={{ marginTop: 12 }}><Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode} onChange={setMode} /></div>
      <div className="tadd">
        <input className="in" list="brawlerList" autoComplete="off" placeholder="Brawler" aria-label="Brawler" value={name} onChange={e => { setName(e.target.value); setErr(''); }} />
        <div className="seg">
          {TIERS.map(t => (
            <button key={t} type="button" className="chip" aria-label={`Set tier ${t}`} onClick={() => {
              const b = normalizeBrawler(name, brawlers);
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
      <p className="muted small">Ranked needs Power 11. Tap the brawlers each of you has there, and the Draft assistant can stick to them.</p>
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

function Counters({ settings, brawlers, onSave }: { settings: Settings; brawlers: string[]; onSave: (c: Settings['counters']) => void }) {
  const [enemy, setEnemy] = useState('');
  const [err, setErr] = useState('');
  const [pending, setPending] = useState('');
  const norm = (x: string) => normalizeBrawler(x, brawlers);
  const entries = Object.entries(settings.counters).filter(([, list]) => list.length).sort(([a], [b]) => a.localeCompare(b));
  const put = (e: string, list: string[]) => {
    const next = { ...settings.counters };
    if (list.length) next[e] = list; else delete next[e];
    onSave(next);
  };
  return (
    <div className="panel">
      <h2>Counter table</h2>
      <p className="muted small">
        Your own notes on what beats what. Each entry means “pick one of these into that enemy”. The Draft assistant lists them under Counterpicks,
        and the model treats them as a starting guess that your logged sets can confirm or overrule. It starts empty, so add the matchups you trust.
      </p>
      <div className="tadd">
        <input className="in" list="brawlerList" autoComplete="off" placeholder="Enemy brawler" aria-label="Enemy brawler to add counters for" value={enemy}
          onChange={e => { setEnemy(e.target.value); setErr(''); }}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />
        <button type="button" className="chip" onClick={() => {
          const e = norm(enemy);
          if (!e) { setErr('Type an enemy brawler first.'); return; }
          if (!settings.counters[e]?.length) setErr(`Now add at least one counter for ${e} below.`);
          setEnemy(''); setPending(e);
        }}>Add enemy</button>
      </div>
      <div className="err">{err}</div>
      {[...entries.map(([e]) => e), ...(pending && !settings.counters[pending]?.length ? [pending] : [])].map(e => (
        <div className="mrow" key={e}>
          <b>vs {e}</b>
          <div style={{ marginTop: 8 }}>
            <BrawlerChips values={settings.counters[e] ?? []} max={6} normalize={norm} label={`Add a counter to ${e}`}
              onChange={list => { put(e, list); if (pending === e) { setPending(''); setErr(''); } }} />
          </div>
        </div>
      ))}
      {!entries.length && !pending && <p className="muted small" style={{ marginTop: 10 }}>No counters yet.</p>}
    </div>
  );
}

function BrawlerData() {
  return (
    <div className="panel">
      <h2>Brawler list, gadgets and Star Powers</h2>
      {brawlerDataSyncedAt ? (
        <p className="muted small">{KNOWN_BRAWLERS.length} brawlers from Brawlify, last synced {fmtDateTime(Date.parse(brawlerDataSyncedAt))}. Gadget and Star Power menus on the Log tab come from this list.</p>
      ) : (
        <p className="muted small">Not synced yet, so gadget and Star Power boxes are free text. To fill them in, run <code>npm run sync:brawlers</code> in the project folder, then restart <code>npm run dev</code>.</p>
      )}
      <p className="muted small">Run it again after a new brawler comes out. A new brawler also works right away if you just type its name.</p>
    </div>
  );
}

function Export() {
  const { sets, settings } = useData();
  const toast = useToast();
  const csv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const cols = ['set_id', 'played_at', 'player', 'mode', 'map', 'format', 'rounds', 'result', 'brawler', 'teammates', 'enemies', 'our_bans', 'enemy_bans',
      'gadget', 'star_power', 'kills', 'deaths', 'damage', 'healing', 'damage_taken', 'objective', 'star_player_rounds', 'elo_after', 'notes', 'set_notes'];
    const rows = linesFor(sets, 'both').map(({ set: s, player: p, brawler, perf }) => [
      s.id, toLocalInput(new Date(s.playedAt)).replace('T', ' '), settings.players[p], MODE[s.mode].name, s.map, s.format, s.rounds.join(''), s.result, brawler,
      [...PLAYERS.filter(x => x !== p).map(x => s.brawlers[x]).filter(Boolean), ...s.allies].join('; '), s.enemies.join('; '), s.ourBans.join('; '), s.enemyBans.join('; '),
      perf?.gadget, perf?.starPower, perf?.kills, perf?.deaths, perf?.damage, perf?.healing, perf?.damageTaken, perf?.objective, perf?.starPlayerRounds, perf?.eloAfter, perf?.notes, s.notes,
    ].map(q).join(','));
    return [cols.join(','), ...rows].join('\n');
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `ranked-sets-${toLocalInput(new Date()).slice(0, 10)}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(csv()); toast(`Copied ${sets.length} sets`); }
    catch { toast("Couldn't copy here. Use Download instead."); }
  };
  return (
    <div className="panel">
      <h2>Export</h2>
      <p className="muted small">One row per player per set, as a spreadsheet file. The same data is always in your Supabase project's sets and performances tables.</p>
      <div className="actions">
        <button className="btn" type="button" onClick={download}>Download CSV</button>
        <button className="btn ghost" type="button" onClick={copy}>Copy CSV</button>
      </div>
    </div>
  );
}
