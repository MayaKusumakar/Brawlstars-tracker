import { useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { MODE, MODES, PLAYERS } from '../lib/constants';
import { pct } from '../lib/format';
import { allBrawlers, pickScore, record, resultValue, tallyForPlayer } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { ModeId, Player } from '../lib/types';
import { Seg } from '../ui/Seg';

/** Position on a track that runs from 25% to 75% win chance. */
const track = (v: number) => ((Math.min(0.75, Math.max(0.25, v)) - 0.25) / 0.5) * 100;

export function PicksView({ me }: { me: Player }) {
  const { games, settings } = useData();
  const [player, setPlayer] = useState<Player>(me);
  const [mode, setMode] = useState<ModeId>('gem');
  const [mapChoice, setMapChoice] = useState('');
  const [rosterOnly, setRosterOnly] = useState(false);

  const maps = settings.maps[mode] ?? [];
  const map = maps.includes(mapChoice) ? mapChoice : (maps[0] ?? '');
  const roster = settings.roster[player];

  const scores = useMemo(() => {
    const tally = tallyForPlayer(games, player);
    let list = allBrawlers(games);
    if (rosterOnly && roster.length) list = list.filter(b => roster.includes(b));
    return list
      .map(b => pickScore(tally, settings, b, mode, map))
      .sort((x, y) => y.p - x.p || y.here[4] - x.here[4] || x.brawler.localeCompare(y.brawler))
      .slice(0, 12);
  }, [games, player, settings, mode, map, rosterOnly, roster]);

  const pairs = useMemo(() => {
    const out: Record<string, { k: string; w: number; l: number; n: number; v: number }> = {};
    for (const g of games) {
      if (g.player !== player || !g.duo || !g.partnerBrawler || g.mode !== mode) continue;
      const k = `${g.brawler} + ${g.partnerBrawler}`;
      const r = (out[k] ??= { k, w: 0, l: 0, n: 0, v: 0 });
      r.n++; r.v += resultValue(g.result);
      if (g.result === 'win') r.w++;
      if (g.result === 'loss') r.l++;
    }
    return Object.values(out).sort((a, b) => (b.v + 5) / (b.n + 10) - (a.v + 5) / (a.n + 10)).slice(0, 6);
  }, [games, player, mode]);

  const noGames = !games.some(g => g.player === player);

  return (
    <section className="view">
      <div className="panel">
        <div className="phead"><h2>Map picks</h2><span className="muted small">Win chance for each brawler, best first</span></div>
        <span className="lbl">Who's playing</span>
        <Seg label="Player" options={PLAYERS.map(p => ({ value: p, label: settings.players[p], dot: playerVar(p) }))} value={player} onChange={setPlayer} />
        <span className="lbl">Mode</span>
        <Seg label="Mode" options={MODES.map(m => ({ value: m.id, label: m.name }))} value={mode} onChange={m => { setMode(m); setMapChoice(''); }} />
        <span className="lbl">Map</span>
        <Seg label="Map" options={maps.map(n => ({ value: n, label: n }))} value={map} onChange={setMapChoice} />
        {roster.length > 0 && (
          <label className="chk"><input type="checkbox" checked={rosterOnly} onChange={e => setRosterOnly(e.target.checked)} /> Only brawlers on the Power 11 roster</label>
        )}
        {noGames && (
          <p className="note">No games logged for {settings.players[player]} yet, so this list comes from the meta tiers alone (brawlers at the same tier tie). It sharpens as you log games.</p>
        )}
        <div className="axis" aria-hidden="true"><span /><div><span>25%</span><span>50%</span><span>75%</span></div></div>
        <ol className="picks">
          {scores.map((s, i) => {
            const lo = s.p - s.sd, hi = s.p + s.sd;
            const why = [
              `Tier ${s.tier}`,
              s.here[4] ? `${record(s.here)} on this map` : 'no games on this map yet',
              s.inMode[4] > s.here[4] ? `${record(s.inMode)} in ${MODE[mode].name}` : '',
              s.all[4] > s.inMode[4] ? `${record(s.all)} overall` : '',
            ].filter(Boolean).join(' · ');
            return (
              <li className="pk" key={s.brawler} style={{ '--c': playerVar(player) } as CSSProperties}>
                <span className="rk">{i + 1}</span>
                <div>
                  <div className="pkt">
                    <b>{s.brawler}</b>
                    <span className={`tier t${s.tier}`}>{s.tier}</span>
                    <span className="pct">{pct(s.p)}</span>
                    <span className="pm">±{Math.round(s.sd * 100)}</span>
                  </div>
                  <div className="track" data-tip={`${s.brawler}: ${pct(s.p)} win chance, likely ${pct(lo)} to ${pct(hi)}`}>
                    <span className="mid" />
                    <span className="rng" style={{ left: `${track(lo)}%`, width: `${track(hi) - track(lo)}%` }} />
                    <span className="pt" style={{ left: `${track(s.p)}%` }} />
                  </div>
                  <div className="small muted">{why}</div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="panel">
        <h3>Best pairs in {MODE[mode].name} when you play together</h3>
        <div style={{ marginTop: 8 }}>
          {pairs.length ? pairs.map(r => (
            <div className="prow" key={r.k}><span>{r.k}</span><span className="muted">{r.w}–{r.l}</span><b>{pct(r.v / r.n)}</b></div>
          )) : (
            <p className="muted small">When you log a game, tap “We played together” and add your partner's brawler. Your best pairs show up here.</p>
          )}
        </div>
      </div>

      <details className="panel">
        <summary>How the pick score works</summary>
        <ol className="small">
          <li><b>Meta guess.</b> Each brawler starts at its tier for this mode (S 56%, A 53%, B 50%, C 47%, D 44%). Set tiers in Setup.</li>
          <li><b>Your games, broad to narrow.</b> Games on other modes adjust the guess, then games on other maps of this mode, then games on this exact map. Each step is (wins + 10 × the step above) ÷ (games + 10), so 10 games' worth of trust sits on the step above and each game counts once.</li>
          <li><b>Newer games count more.</b> A game's weight halves every 3 weeks, so old patches fade out.</li>
          <li><b>The ± range</b> is one standard error. It shrinks as games pile up, so 3 lucky wins don't jump a brawler to the top.</li>
        </ol>
        <p className="small muted">Example: meta guess 52% and you're 5–1 on this map with no other games: (5 + 5.2) ÷ 16 = 64%.</p>
      </details>
    </section>
  );
}
