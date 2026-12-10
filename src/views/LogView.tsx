import { useEffect, useMemo, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import { useData } from '../data/DataContext';
import { useStoredState } from '../hooks/useStoredState';
import { MODE, MODES, isMode } from '../lib/constants';
import { toLocalInput } from '../lib/format';
import { normalizeBrawler } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Game, ModeId, Player, Result } from '../lib/types';
import { Seg } from '../ui/Seg';
import { useToast } from '../ui/Toast';

const STATS = [
  ['kills', 'Kills'],
  ['deaths', 'Deaths'],
  ['damage', 'Damage dealt'],
  ['healing', 'Healing'],
  ['damageTaken', 'Damage taken'],
  ['objective', ''],
] as const;
type StatKey = (typeof STATS)[number][0];
type Numbers = Record<StatKey | 'elo', string>;
const EMPTY_NUMBERS: Numbers = { kills: '', deaths: '', damage: '', healing: '', damageTaken: '', objective: '', elo: '' };

const toNumber = (v: string) => {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

export function LogView({ me, editing, onEditDone }: { me: Player; editing: Game | null; onEditDone: () => void }) {
  const { games, settings, saveGame, deleteGame, kind } = useData();
  const toast = useToast();

  // Remounted (via key) for each game being edited, so the form starts from that game.
  const [storedMode, storeMode] = useStoredState<ModeId>('rdt-mode', 'gem', isMode);
  const [mode, setModeState] = useState<ModeId>(editing?.mode ?? storedMode);
  const setMode = (m: ModeId) => { setModeState(m); storeMode(m); };
  const [map, setMap] = useState(editing?.map ?? '');
  const [otherMap, setOtherMap] = useState(() => !!editing && !(settings.maps[editing.mode] ?? []).includes(editing.map));
  const [brawler, setBrawler] = useState(editing?.brawler ?? '');
  const [result, setResult] = useState<Result | ''>(editing?.result ?? '');
  const [star, setStar] = useState(editing?.starPlayer ?? false);
  const [duo, setDuo] = useState(editing?.duo ?? false);
  const [partner, setPartner] = useState(editing?.partnerBrawler ?? '');
  const [nums, setNums] = useState<Numbers>(() => (editing ? {
    kills: editing.kills?.toString() ?? '', deaths: editing.deaths?.toString() ?? '', damage: editing.damage?.toString() ?? '',
    healing: editing.healing?.toString() ?? '', damageTaken: editing.damageTaken?.toString() ?? '',
    objective: editing.objective?.toString() ?? '', elo: editing.elo?.toString() ?? '',
  } : EMPTY_NUMBERS));
  const [when, setWhen] = useState(() => toLocalInput(new Date(editing?.playedAt ?? Date.now())));
  const [whenEdited, setWhenEdited] = useState(false);
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [errors, setErrors] = useState<{ map?: string; brawler?: string; result?: string }>({});
  const [saving, setSaving] = useState(false);

  const who = editing?.player ?? me;
  const maps = settings.maps[mode] ?? [];

  useEffect(() => { if (editing) window.scrollTo({ top: 0 }); }, [editing]);

  const recent = useMemo(() => {
    const out: string[] = [];
    for (const g of [...games].reverse()) {
      if (g.player !== who || out.includes(g.brawler)) continue;
      out.push(g.brawler);
      if (out.length >= 6) break;
    }
    return out;
  }, [games, who]);

  function resetForm(full: boolean) {
    setResult(''); setStar(false); setNums(EMPTY_NUMBERS); setNotes('');
    setWhen(toLocalInput(new Date())); setWhenEdited(false); setErrors({});
    if (full) { setBrawler(''); setPartner(''); setDuo(false); setMap(''); setOtherMap(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = normalizeBrawler(brawler, games);
    const errs = {
      map: map ? undefined : otherMap ? 'Type the map name.' : 'Pick the map.',
      brawler: name ? undefined : 'Type or pick a brawler.',
      result: result ? undefined : 'Pick win, loss or draw.',
    };
    setErrors(errs);
    if (errs.map || errs.brawler || errs.result || !result) return;

    let playedAt = editing?.playedAt ?? Date.now();
    if (whenEdited && when) {
      const t = new Date(when).getTime();
      if (Number.isFinite(t)) playedAt = t;
    }
    const game: Game = {
      id: editing?.id ?? crypto.randomUUID(),
      player: who, mode, map: map.trim().slice(0, 60), brawler: name, result,
      starPlayer: star, duo, partnerBrawler: duo ? normalizeBrawler(partner, games) || null : null,
      kills: toNumber(nums.kills), deaths: toNumber(nums.deaths), damage: toNumber(nums.damage),
      healing: toNumber(nums.healing), damageTaken: toNumber(nums.damageTaken), objective: toNumber(nums.objective),
      elo: toNumber(nums.elo), notes: notes.trim().slice(0, 500), playedAt,
    };

    setSaving(true);
    try {
      await saveGame(game);
    } catch (err) {
      toast(`Couldn't save: ${err instanceof Error ? err.message : 'check the connection and try again.'}`);
      return;
    } finally {
      setSaving(false);
    }

    if (editing) {
      toast('Changes saved');
      resetForm(true);
      onEditDone();
    } else {
      setBrawler(name);
      toast(`Saved: ${game.brawler} on ${game.map}, ${game.result}`, () => { void deleteGame(game.id); });
      resetForm(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const setNum = (k: keyof Numbers) => (e: ChangeEvent<HTMLInputElement>) => setNums(n => ({ ...n, [k]: e.target.value }));

  return (
    <section className="view">
      <div className="panel">
        <div className="phead">
          <h2>{editing ? 'Edit game' : 'Log a game'}</h2>
          <span className="muted small">
            <i className="dot" style={{ '--c': playerVar(who) } as CSSProperties} />
            {editing ? 'Editing a game by ' : 'Logging as '}{settings.players[who]}
          </span>
        </div>
        {kind === 'sample' && <div className="note">You're in sample mode, so games you add here aren't saved. Add your Supabase keys to keep them.</div>}

        <form onSubmit={submit} noValidate>
          <span className="lbl">Mode</span>
          <Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode}
            onChange={m => { setMode(m); setMap(''); setOtherMap(false); }} />

          <span className="lbl">Map</span>
          <div className="seg" role="group" aria-label="Map">
            {maps.map(n => (
              <button key={n} type="button" className="chip" aria-pressed={!otherMap && map === n}
                onClick={() => { setMap(n); setOtherMap(false); setErrors(x => ({ ...x, map: undefined })); }}>{n}</button>
            ))}
            <button type="button" className="chip" aria-pressed={otherMap}
              onClick={() => { setOtherMap(true); setMap(''); }}>Other…</button>
          </div>
          {otherMap && (
            <input className="in" style={{ marginTop: 10 }} placeholder="Other map name" maxLength={60} autoFocus value={map}
              onChange={e => { setMap(e.target.value.trim() ? e.target.value : ''); setErrors(x => ({ ...x, map: undefined })); }} />
          )}
          <div className="err">{errors.map}</div>

          <label className="lbl" htmlFor="fBrawler">Brawler</label>
          <input className="in" id="fBrawler" list="brawlerList" autoComplete="off" maxLength={40} placeholder="Start typing, e.g. Piper"
            value={brawler} onChange={e => { setBrawler(e.target.value); setErrors(x => ({ ...x, brawler: undefined })); }} />
          {recent.length > 0 && (
            <div className="seg" style={{ marginTop: 8 }}>
              {recent.map(b => <button key={b} type="button" className="chip sm" onClick={() => setBrawler(b)}>{b}</button>)}
            </div>
          )}
          <div className="err">{errors.brawler}</div>

          <span className="lbl">Result</span>
          <div className="seg res" role="group" aria-label="Result">
            {(['win', 'loss', 'draw'] as Result[]).map(r => (
              <button key={r} type="button" className="chip" data-v={r} aria-pressed={result === r}
                onClick={() => { setResult(r); setErrors(x => ({ ...x, result: undefined })); }}>
                {r[0].toUpperCase() + r.slice(1)}
              </button>
            ))}
          </div>
          <div className="err">{errors.result}</div>

          <div className="seg" style={{ marginTop: 14 }}>
            <button type="button" className="chip" aria-pressed={star} onClick={() => setStar(!star)}>★ Star player</button>
            <button type="button" className="chip" aria-pressed={duo} onClick={() => setDuo(!duo)}>We played together</button>
          </div>
          {duo && (
            <>
              <label className="lbl" htmlFor="fPartner">Partner's brawler</label>
              <input className="in" id="fPartner" list="brawlerList" autoComplete="off" maxLength={40} placeholder="What did your duo play?"
                value={partner} onChange={e => setPartner(e.target.value)} />
            </>
          )}

          <span className="lbl">Your stats this game</span>
          <div className="grid2">
            {STATS.map(([k, label]) => (
              <label className="num" key={k}>
                <span>{k === 'objective' ? MODE[mode].objective : label}</span>
                <input className="in" type="number" inputMode="numeric" min={0} value={nums[k]} onChange={setNum(k)} />
              </label>
            ))}
          </div>

          <details className="more">
            <summary>Elo, time and notes</summary>
            <div className="grid2">
              <label className="num"><span>Elo after this game</span>
                <input className="in" type="number" inputMode="numeric" min={0} value={nums.elo} onChange={setNum('elo')} />
              </label>
              <label className="num"><span>When</span>
                <input className="in" type="datetime-local" value={when} onChange={e => { setWhen(e.target.value); setWhenEdited(true); }} />
              </label>
            </div>
            <label className="num" style={{ display: 'block', marginTop: 12 }}><span>Notes</span>
              <input className="in" maxLength={500} placeholder="e.g. got counter-picked by Mortis" value={notes} onChange={e => setNotes(e.target.value)} />
            </label>
          </details>

          <div className="actions">
            <button className="btn" type="submit" disabled={saving}>{editing ? 'Save changes' : 'Save game'}</button>
            {editing && <button className="btn ghost" type="button" onClick={() => { resetForm(true); onEditDone(); }}>Cancel edit</button>}
          </div>
        </form>
      </div>
      <p className="muted small foot">In a best-of-3, log each game. Mode, map and brawler stay filled in for the next one. Leave any stat blank if you didn't catch it.</p>
    </section>
  );
}
