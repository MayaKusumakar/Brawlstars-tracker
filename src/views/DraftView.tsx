import { useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { MODES, PLAYERS, otherPlayer } from '../lib/constants';
import { normalizeBrawler } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { ModeId, Player } from '../lib/types';
import { counterPicks, loadoutAdvice, recommendBans, recommendCombos, recommendPicks, type DraftInput } from '../model/insights';
import { useModel } from '../model/ModelContext';
import { BrawlerChips, BrawlerInput, ChanceBar, ModelStatus } from '../ui/Bits';
import { Seg } from '../ui/Seg';

export function DraftView() {
  const { settings, brawlers, sets } = useData();
  const { reader, fitting, error } = useModel();
  const norm = (s: string) => normalizeBrawler(s, brawlers);

  const [mode, setMode] = useState<ModeId>('gem');
  const [mapChoice, setMapChoice] = useState('');
  const [picks, setPicks] = useState<Record<Player, string>>({ a: '', b: '' });
  const [enemies, setEnemies] = useState<string[]>([]);
  const [bans, setBans] = useState<string[]>([]);
  const [rosterOnly, setRosterOnly] = useState(true);

  const maps = settings.maps[mode] ?? [];
  const map = maps.includes(mapChoice) ? mapChoice : (maps[0] ?? '');
  const hasRoster = settings.roster.a.length > 0 || settings.roster.b.length > 0;
  const input: DraftInput = useMemo(() => ({
    mode, map, enemies, bans, rosterOnly: rosterOnly && hasRoster,
    picks: { ...(picks.a.trim() ? { a: normalizeBrawler(picks.a, brawlers) } : {}), ...(picks.b.trim() ? { b: normalizeBrawler(picks.b, brawlers) } : {}) },
  }), [mode, map, enemies, bans, rosterOnly, hasRoster, picks, brawlers]);

  const out = useMemo(() => {
    if (!reader) return null;
    const perPlayer = Object.fromEntries(PLAYERS.map(p => [p, input.picks[p] ? null : recommendPicks(reader, settings, brawlers, input, p, 6)])) as Record<Player, ReturnType<typeof recommendPicks> | null>;
    const combos = !input.picks.a && !input.picks.b ? recommendCombos(reader, settings, brawlers, input) : [];
    const ours: Partial<Record<Player, string>> = {
      a: input.picks.a ?? combos[0]?.a ?? perPlayer.a?.[0]?.brawler,
      b: input.picks.b ?? combos[0]?.b ?? perPlayer.b?.[0]?.brawler,
    };
    return { perPlayer, combos, ours, bans: recommendBans(reader, settings, brawlers, input, ours), counters: counterPicks(reader, settings, brawlers, input) };
  }, [reader, settings, brawlers, input]);

  const name = (p: Player) => settings.players[p];

  return (
    <section className="view">
      <div className="panel">
        <div className="phead"><h2>Draft assistant</h2><ModelStatus fitting={fitting} error={error} /></div>
        <p className="muted small">Fill this in as the draft happens. Recommendations update as you add enemy picks and bans. Rankings use the same opponent-adjusted model as Profiles, and untested picks lean on your meta tiers.</p>
        <span className="lbl">Mode</span>
        <Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode} onChange={m => { setMode(m); setMapChoice(''); }} />
        <span className="lbl">Map</span>
        <Seg label="Map" options={maps.map(n => ({ value: n, label: n }))} value={map} onChange={setMapChoice} />
        <div className="teams" style={{ marginTop: 16 }}>
          <div>
            <span className="lbl" style={{ marginTop: 0 }}>Our picks so far</span>
            {PLAYERS.map(p => (
              <div className="slot" key={p}><span><i className="dot" style={{ '--c': playerVar(p) } as CSSProperties} />{name(p)}</span>
                <BrawlerInput value={picks[p]} onChange={v => setPicks(x => ({ ...x, [p]: v }))} placeholder="Not picked yet" label={`${name(p)}'s pick`} />
              </div>
            ))}
          </div>
          <div>
            <span className="lbl" style={{ marginTop: 0 }}>Enemy picks</span>
            <BrawlerChips values={enemies} onChange={setEnemies} normalize={norm} label="Add an enemy pick" />
            <span className="lbl">Banned (either team)</span>
            <BrawlerChips values={bans} onChange={setBans} max={6} normalize={norm} label="Add a ban" />
          </div>
        </div>
        {hasRoster && <label className="chk"><input type="checkbox" checked={rosterOnly} onChange={e => setRosterOnly(e.target.checked)} /> Only suggest brawlers on each player's Power 11 roster</label>}
        {!hasRoster && <p className="muted small">Tip: set your Power 11 rosters in Setup, so suggestions stick to brawlers you can actually pick.</p>}
      </div>

      {!out ? <div className="panel"><p className="muted">Fitting the model…</p></div> : (
        <>
          {out.combos.length > 0 && (
            <div className="panel">
              <h3>Best duo picks</h3>
              <p className="muted small">Predicted chance to win the set on {map}, including duo synergy{enemies.length ? ' and the enemy picks so far' : ''}.</p>
              {out.combos.map((c, i) => (
                <div className="pickrow" key={`${c.a}|${c.b}`}>
                  <span className="rk">{i + 1}</span>
                  <span className="combo">{c.a}<i>+</i>{c.b}</span>
                  <ChanceBar {...c.chance} />
                  <span className="why2">{name('a')} on {c.a}, {name('b')} on {c.b}{c.synergy.sets ? ` · ${c.synergy.sets} sets together` : ' · not played together yet'}</span>
                </div>
              ))}
            </div>
          )}

          <div className="cols2">
            {PLAYERS.map(p => out.perPlayer[p] && (
              <div className="panel" key={p}>
                <h3><i className="dot" style={{ '--c': playerVar(p) } as CSSProperties} />Picks for {name(p)}</h3>
                <p className="muted small">
                  {input.picks[otherPlayer(p)]
                    ? `Set win chance with ${name(otherPlayer(p))} on ${input.picks[otherPlayer(p)]}.`
                    : `Set win chance on your own, with ${name(otherPlayer(p))}'s pick left out, so it runs lower than the duo list.`}
                </p>
                {out.perPlayer[p]!.map((r, i) => (
                  <div className="pickrow" key={r.brawler}>
                    <span className="rk">{i + 1}</span>
                    <span className="combo">{r.brawler}</span>
                    <ChanceBar {...r.chance} color={playerVar(p)} />
                    <span className="why2">{r.notes.join(' · ')}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="cols2">
            <div className="panel">
              <h3>Ban suggestions</h3>
              <p className="muted small">Enemy picks that would hurt {out.ours.a || out.ours.b ? `${[out.ours.a, out.ours.b].filter(Boolean).join(' + ')}` : 'you'} most: meta tier, how they've done against you, and counters.</p>
              {out.bans.map((b, i) => (
                <div className="pickrow" key={b.brawler}><span className="rk">{i + 1}</span><span className="combo">{b.brawler}</span><span className="muted small">{b.basis}</span></div>
              ))}
            </div>
            <div className="panel">
              <h3>Counterpicks</h3>
              {!enemies.length ? <p className="muted small">Add enemy picks above to see counters.</p> : out.counters.map(c => (
                <div className="flag" key={c.enemy}>
                  <h3 style={{ fontSize: 15 }}>vs {c.enemy}</h3>
                  {c.picks.length ? <p>{c.picks.map(x => `${x.brawler} (${x.why})`).join(' · ')}</p>
                    : <p>No counter you can trust yet: not enough sets against {c.enemy}, and nothing in your counter table (Setup).</p>}
                </div>
              ))}
            </div>
          </div>

          {PLAYERS.some(p => input.picks[p]) && (
            <div className="cols2">
              {PLAYERS.filter(p => input.picks[p]).map(p => (
                <div className="panel" key={p}>
                  <h3>Loadout for {name(p)}'s {input.picks[p]}</h3>
                  {loadoutAdvice(sets, p, input.picks[p]!).map(a => (
                    <div className="flag" key={a.kind}>
                      <h3 style={{ fontSize: 15 }}>{a.kind}: {a.pick ?? '—'}</h3>
                      <p>{a.why}</p>
                      {a.options.some(o => o.sets) && <p className="small">{a.options.filter(o => o.sets).map(o => `${o.name} ${o.wins}–${o.sets - o.wins}`).join(' · ')}</p>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
