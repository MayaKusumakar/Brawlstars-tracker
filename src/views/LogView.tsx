import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { StatLineForm } from '../components/StatLineForm';
import { draftFromPerf, EMPTY_STATS, perfFromDraft, type StatDraft } from '../lib/statDraft';
import { useData } from '../data/DataContext';
import { useStoredState } from '../hooks/useStoredState';
import { MODE, MODES, isMode, otherPlayer, resultOf } from '../lib/constants';
import { fmtDateTime, toLocalInput } from '../lib/format';
import { awaitingStats, normalizeBrawler } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Format, MatchSet, ModeId, Player, Round } from '../lib/types';
import { BrawlerChips, BrawlerInput } from '../ui/Bits';
import { Seg } from '../ui/Seg';
import { useToast } from '../ui/Toast';

const decided = (format: Format, rs: Round[]) =>
  format === 'bo1' ? rs.length >= 1 : rs.filter(r => r === 'W').length >= 2 || rs.filter(r => r === 'L').length >= 2 || rs.length >= 3;

const ROUND_LABEL: Record<Round, string> = { W: 'Win', L: 'Loss', D: 'Draw' };

export function LogView({ me, editing, onEditDone }: { me: Player; editing: MatchSet | null; onEditDone: () => void }) {
  const { sets, settings, brawlers, saveSet, savePerformance, deleteSet, kind } = useData();
  const toast = useToast();
  const partner = otherPlayer(me);
  const norm = (s: string) => normalizeBrawler(s, brawlers);

  // Remounted (via key) for each set being edited, so the form starts from that set.
  const [storedMode, storeMode] = useStoredState<ModeId>('rdt-mode', 'gem', isMode);
  const [mode, setModeState] = useState<ModeId>(editing?.mode ?? storedMode);
  const setMode = (m: ModeId) => { setModeState(m); storeMode(m); };
  const [map, setMap] = useState(editing?.map ?? '');
  const [otherMap, setOtherMap] = useState(() => !!editing && !(settings.maps[editing.mode] ?? []).includes(editing.map));
  const [format, setFormat] = useState<Format>(editing?.format ?? 'bo3');
  const [rounds, setRounds] = useState<Round[]>(editing?.rounds ?? []);
  const [mine, setMine] = useState(editing?.brawlers[me] ?? '');
  const [duo, setDuo] = useState(editing ? editing.brawlers[partner] != null : true);
  const [theirs, setTheirs] = useState(editing?.brawlers[partner] ?? '');
  const [allies, setAllies] = useState<string[]>(editing?.allies ?? []);
  const [enemies, setEnemies] = useState<string[]>(editing?.enemies ?? ['', '', '']);
  const [ourBans, setOurBans] = useState<string[]>(editing?.ourBans ?? []);
  const [enemyBans, setEnemyBans] = useState<string[]>(editing?.enemyBans ?? []);
  const [firstPick, setFirstPick] = useState<'unknown' | 'us' | 'them'>(editing?.firstPick == null ? 'unknown' : editing.firstPick ? 'us' : 'them');
  const [setNotes, setSetNotes] = useState(editing?.notes ?? '');
  const [stats, setStats] = useState<StatDraft>(() => draftFromPerf(editing?.perf[me]));
  const [when, setWhen] = useState(() => toLocalInput(new Date(editing?.playedAt ?? Date.now())));
  const [whenEdited, setWhenEdited] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  /** A set the partner already logged that looks like this one, waiting on a decision. */
  const [dupe, setDupe] = useState<MatchSet | null>(null);
  const [dupeChecked, setDupeChecked] = useState(false);

  const iPlayed = !editing || editing.brawlers[me] != null || mine.trim() !== '';
  const maps = settings.maps[mode] ?? [];
  const allyCount = duo ? 1 : 2;

  const pending = useMemo(() => sets.filter(s => awaitingStats(s, me)).reverse().slice(0, 5), [sets, me]);

  function setRound(i: number, r: Round) {
    const next = [...rounds.slice(0, i), r];
    setRounds(next);
    setErrors(e => ({ ...e, rounds: '' }));
  }

  function reset(full: boolean) {
    setDupe(null); setDupeChecked(false);
    setRounds([]); setEnemies(['', '', '']); setOurBans([]); setEnemyBans([]); setFirstPick('unknown'); setSetNotes('');
    setAllies([]); setStats(EMPTY_STATS); setWhen(toLocalInput(new Date())); setWhenEdited(false); setErrors({});
    if (full) { setMine(''); setTheirs(''); setMap(''); setOtherMap(false); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const my = norm(mine), their = duo ? norm(theirs) : '';
    const foes = enemies.map(norm);
    const errs: Record<string, string> = {};
    if (!map.trim()) errs.map = otherMap ? 'Type the map name.' : 'Pick the map.';
    if (!rounds.length || !decided(format, rounds)) errs.rounds = 'Enter every round until the set is decided.';
    if (iPlayed && !my) errs.mine = 'Your brawler is needed.';
    if (duo && !their) errs.theirs = `${settings.players[partner]}'s brawler is needed (or turn off "${settings.players[partner]} played").`;
    if (foes.filter(Boolean).length !== 3) errs.enemies = 'All three enemy brawlers are needed, so results can be adjusted for the opponents.';
    if (!my && !their) errs.mine = 'At least one of you has to be in the set.';
    setErrors(errs);
    if (Object.values(errs).some(Boolean)) return;

    let playedAt = editing?.playedAt ?? Date.now();
    if (whenEdited && when) { const t = new Date(when).getTime(); if (Number.isFinite(t)) playedAt = t; }

    // Guard against both of you logging the same set: offer the partner's copy instead.
    if (!editing && !dupeChecked && my) {
      const twin = sets.find(s => awaitingStats(s, me) && s.mode === mode && s.map === map.trim()
        && Math.abs(s.playedAt - playedAt) < 45 * 60_000 && s.brawlers[me] === my);
      if (twin) { setDupe(twin); return; }
    }
    const set: MatchSet = {
      id: editing?.id ?? crypto.randomUUID(), mode, map: map.trim().slice(0, 60), format, rounds, result: resultOf(rounds),
      brawlers: { ...(my ? { [me]: my } : {}), ...(their ? { [partner]: their } : {}) },
      allies: allies.map(norm).filter(Boolean).slice(0, allyCount), enemies: foes,
      ourBans, enemyBans, firstPick: firstPick === 'unknown' ? null : firstPick === 'us',
      notes: setNotes.trim().slice(0, 500), createdBy: editing?.createdBy ?? me, playedAt, perf: editing?.perf ?? {},
    };

    setSaving(true);
    try {
      await saveSet(set);
      if (my) await savePerformance(set.id, perfFromDraft(me, stats, rounds.length));
    } catch (err) {
      toast(`Couldn't save: ${err instanceof Error ? err.message : 'check the connection and try again.'}`);
      return;
    } finally { setSaving(false); }

    if (editing) { toast('Set updated'); onEditDone(); return; }
    toast(their ? `Saved. ${settings.players[partner]} will see it under “Add your stats”.` : 'Set saved', () => { void deleteSet(set.id); });
    reset(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function joinDupe(twin: MatchSet) {
    setSaving(true);
    try {
      await savePerformance(twin.id, perfFromDraft(me, stats, twin.rounds.length));
      toast(`Added your stats to the set ${settings.players[twin.createdBy]} logged`);
      reset(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      toast(`Couldn't save: ${err instanceof Error ? err.message : 'try again.'}`);
    } finally { setSaving(false); }
  }

  const visibleRounds = format === 'bo1' ? 1 : [0, 1, 2].filter(i => i === 0 || (rounds[i - 1] && !decided(format, rounds.slice(0, i)))).length;

  return (
    <section className="view">
      {!editing && pending.length > 0 && (
        <div className="panel">
          <div className="phead"><h2>Add your stats</h2><span className="muted small">Sets {settings.players[partner]} logged with you in them</span></div>
          {pending.map(s => <PendingCard key={s.id} set={s} me={me} />)}
        </div>
      )}

      <div className="panel">
        <div className="phead">
          <h2>{editing ? 'Edit set' : 'Log a set'}</h2>
          <span className="muted small"><i className="dot" style={{ '--c': playerVar(me) } as CSSProperties} />Logging as {settings.players[me]}</span>
        </div>
        {kind === 'sample' && <div className="note">You're in sample mode, so sets you add here aren't saved. Add your Supabase keys to keep them.</div>}

        <form onSubmit={submit} noValidate>
          <span className="lbl">Mode</span>
          <Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode} onChange={m => { setMode(m); setMap(''); setOtherMap(false); }} />
          <span className="lbl">Map</span>
          <div className="seg" role="group" aria-label="Map">
            {maps.map(n => <button key={n} type="button" className="chip" aria-pressed={!otherMap && map === n} onClick={() => { setMap(n); setOtherMap(false); setErrors(x => ({ ...x, map: '' })); }}>{n}</button>)}
            <button type="button" className="chip" aria-pressed={otherMap} onClick={() => { setOtherMap(true); setMap(''); }}>Other…</button>
          </div>
          {otherMap && <input className="in" style={{ marginTop: 10 }} placeholder="Other map name" maxLength={60} autoFocus value={map} onChange={e => setMap(e.target.value)} />}
          <div className="err">{errors.map}</div>

          <span className="lbl">Rounds</span>
          <div className="rounds">
            <Seg label="Format" options={[{ value: 'bo3' as Format, label: 'Best of 3' }, { value: 'bo1' as Format, label: 'Best of 1' }]} value={format}
              onChange={f => { setFormat(f); setRounds(r => (f === 'bo1' ? r.slice(0, 1) : r)); }} />
          </div>
          <div className="rounds" style={{ marginTop: 10 }}>
            {Array.from({ length: visibleRounds }, (_, i) => (
              <div className="rd" key={i}>
                <span>Round {i + 1}</span>
                <div className="seg res">
                  {(['W', 'L', 'D'] as Round[]).map(r => (
                    <button key={r} type="button" className="chip" data-v={r === 'W' ? 'win' : r === 'L' ? 'loss' : 'draw'} aria-pressed={rounds[i] === r} onClick={() => setRound(i, r)}>{ROUND_LABEL[r]}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {rounds.length > 0 && decided(format, rounds) && <p className="muted small" style={{ marginTop: 8 }}>Set result: <b>{resultOf(rounds)}</b></p>}
          <div className="err">{errors.rounds}</div>

          <div className="fsec">
            <div className="teams">
              <div>
                <h3>Your team</h3>
                <div className="slot"><span><i className="dot" style={{ '--c': playerVar(me) } as CSSProperties} />{settings.players[me]}</span>
                  <BrawlerInput value={mine} onChange={v => { setMine(v); setErrors(x => ({ ...x, mine: '' })); }} label={`${settings.players[me]}'s brawler`} invalid={!!errors.mine} />
                </div>
                <div className="slot"><span><i className="dot" style={{ '--c': playerVar(partner) } as CSSProperties} />{settings.players[partner]}</span>
                  {duo ? <BrawlerInput value={theirs} onChange={v => { setTheirs(v); setErrors(x => ({ ...x, theirs: '' })); }} label={`${settings.players[partner]}'s brawler`} invalid={!!errors.theirs} />
                    : <span className="muted small">Not in this set</span>}
                </div>
                {Array.from({ length: allyCount }, (_, i) => (
                  <div className="slot" key={i}><span>Random</span>
                    <BrawlerInput value={allies[i] ?? ''} onChange={v => setAllies(a => { const n = [...a]; n[i] = v; return n; })} placeholder="Optional" label={`Random teammate ${i + 1}`} />
                  </div>
                ))}
                <label className="chk"><input type="checkbox" checked={duo} onChange={e => setDuo(e.target.checked)} /> {settings.players[partner]} played in this set</label>
                <div className="err">{errors.mine || errors.theirs}</div>
              </div>
              <div>
                <h3>Enemy team</h3>
                {enemies.map((v, i) => (
                  <div className="slot" key={i}><span>Enemy {i + 1}</span>
                    <BrawlerInput value={v} onChange={x => { setEnemies(es => es.map((e, j) => (j === i ? x : e))); setErrors(er => ({ ...er, enemies: '' })); }} label={`Enemy brawler ${i + 1}`} invalid={!!errors.enemies && !v.trim()} />
                  </div>
                ))}
                <div className="err">{errors.enemies}</div>
              </div>
            </div>
          </div>

          <details className="more">
            <summary>Draft: bans and pick order (optional)</summary>
            <div className="teams">
              <div><span className="lbl" style={{ marginTop: 6 }}>Our bans</span><BrawlerChips values={ourBans} onChange={setOurBans} normalize={norm} label="Add one of our bans" /></div>
              <div><span className="lbl" style={{ marginTop: 6 }}>Their bans</span><BrawlerChips values={enemyBans} onChange={setEnemyBans} normalize={norm} label="Add one of their bans" /></div>
            </div>
            <span className="lbl">First pick</span>
            <Seg label="First pick" value={firstPick} onChange={setFirstPick} options={[{ value: 'unknown', label: "Didn't note" }, { value: 'us', label: 'We picked first' }, { value: 'them', label: 'They picked first' }]} />
            <label className="num" style={{ display: 'block', marginTop: 14 }}><span>Set notes (shared)</span>
              <input className="in" maxLength={500} placeholder="e.g. they swapped lanes after Round 1" value={setNotes} onChange={e => setSetNotes(e.target.value)} />
            </label>
            <label className="num" style={{ display: 'block', marginTop: 12, maxWidth: 260 }}><span>When</span>
              <input className="in" type="datetime-local" value={when} onChange={e => { setWhen(e.target.value); setWhenEdited(true); }} />
            </label>
          </details>

          {mine.trim() && (
            <div className="fsec">
              <h3>Your stats</h3>
              <p className="hint">{settings.players[partner]} adds their own from their phone.</p>
              <StatLineForm brawler={norm(mine)} mode={mode} rounds={Math.max(1, rounds.length)} value={stats} onChange={setStats} />
            </div>
          )}

          {dupe && (
            <div className="pend" role="alert" style={{ marginTop: 20 }}>
              <div>
                <b>{settings.players[dupe.createdBy]} already logged this set</b>
                <div className="small muted">
                  {dupe.map} · {dupe.result} ({dupe.rounds.join(' ')}) · {fmtDateTime(dupe.playedAt)}, with you on {dupe.brawlers[me]} vs {dupe.enemies.join(', ')}.
                  Add your stats to it, so it counts once?
                </div>
              </div>
              <div className="ha">
                <button type="button" className="btn sm" disabled={saving} onClick={() => void joinDupe(dupe)}>Add my stats to it</button>
                <button type="button" className="chip sm" onClick={() => { setDupe(null); setDupeChecked(true); }}>It's a different set</button>
              </div>
            </div>
          )}

          <div className="actions">
            <button className="btn" type="submit" disabled={saving}>{editing ? 'Save changes' : dupeChecked ? 'Save as a new set' : 'Save set'}</button>
            {editing && <button className="btn ghost" type="button" onClick={onEditDone}>Cancel</button>}
            {!editing && <button className="btn ghost" type="button" onClick={() => reset(true)}>Clear</button>}
          </div>
        </form>
      </div>
      <p className="muted small foot">One set = one Ranked match. Whoever logs first fills in the shared details. The other person just taps “Add your stats”, so it counts once.</p>
    </section>
  );
}

function PendingCard({ set, me }: { set: MatchSet; me: Player }) {
  const { settings, savePerformance } = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<StatDraft>(EMPTY_STATS);
  const [saving, setSaving] = useState(false);
  const who = settings.players[set.createdBy];
  return (
    <div>
      <div className="pend">
        <div>
          <div><b>{set.map}</b> <span className="muted">· {MODE[set.mode].name} · {set.result} ({set.rounds.join(' ')}) · {fmtDateTime(set.playedAt)}</span></div>
          <div className="small muted">{who} logged it. You played <b style={{ color: 'var(--ink)' }}>{set.brawlers[me]}</b> vs {set.enemies.join(', ')}.</div>
        </div>
        <button type="button" className="btn sm" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Add my stats'}</button>
      </div>
      {open && (
        <div className="pendform">
          <StatLineForm brawler={set.brawlers[me]!} mode={set.mode} rounds={set.rounds.length} value={draft} onChange={setDraft} />
          <div className="actions">
            <button type="button" className="btn" disabled={saving} onClick={async () => {
              setSaving(true);
              try { await savePerformance(set.id, perfFromDraft(me, draft, set.rounds.length)); toast('Your stats are in'); }
              catch (e) { toast(`Couldn't save: ${e instanceof Error ? e.message : 'try again.'}`); }
              finally { setSaving(false); }
            }}>Save my stats</button>
          </div>
        </div>
      )}
    </div>
  );
}
