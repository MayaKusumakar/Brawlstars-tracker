import type { CSSProperties } from 'react';
import { useData } from '../data/DataContext';
import { useNow } from '../hooks/useNow';
import { DAY_MS, PLAYERS } from '../lib/constants';
import { playedIn, setWinRate, streak } from '../lib/stats';
import { playerVar } from '../lib/theme';
import type { Player, SyncStatus } from '../lib/types';

const STATUS_TEXT: Record<SyncStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live · saved to Supabase',
  reconnecting: 'Saved · reconnecting live updates…',
  slow: "Can't reach the database yet",
  error: 'Connection problem',
  sample: 'Sample data · not saved',
};

const RING = 2 * Math.PI * 30;

/** Title, sync status and the two player scoreboard cards. Tapping a card sets who's logging on this device. */
export function Hud({ me, onPickMe }: { me: Player; onPickMe: (p: Player) => void }) {
  const { sets, settings, status, statusDetail } = useData();
  const now = useNow();

  return (
    <header className="hud">
      <div className="wrap">
        <div className="top">
          <div>
            <h1>Ranked Duo Tracker</h1>
            <div className="sub">Brawl Stars Ranked: log every set together, see what's really working, draft the picks most likely to win.</div>
          </div>
          <span className="sync" data-s={status === 'connecting' || status === 'reconnecting' ? 'wait' : status === 'sample' ? 'off' : status === 'error' ? 'err' : status} title={statusDetail}>
            {STATUS_TEXT[status]}
          </span>
        </div>
        <div className="duo">
          {PLAYERS.map(p => {
            const all = sets.filter(s => playedIn(s, p));
            const week = all.filter(s => now - s.playedAt < 7 * DAY_MS);
            const w = week.filter(s => s.result === 'win').length;
            const l = week.filter(s => s.result === 'loss').length;
            const rate = setWinRate(week);
            const elo = [...all].reverse().find(s => s.perf[p]?.eloAfter != null)?.perf[p]?.eloAfter;
            const last = all.slice(-10);
            return (
              <button key={p} type="button" className="pc" aria-pressed={p === me} style={{ '--c': playerVar(p) } as CSSProperties} onClick={() => onPickMe(p)}>
                <span className="ring">
                  <svg viewBox="0 0 72 72" aria-hidden="true">
                    <circle className="bgc" cx="36" cy="36" r="30" fill="none" strokeWidth="5" />
                    <circle className="fgc" cx="36" cy="36" r="30" fill="none" strokeWidth="5" strokeLinecap="round"
                      strokeDasharray={`${rate ? (rate * RING).toFixed(1) : 0} ${RING.toFixed(1)}`} strokeOpacity={rate ? 1 : 0} />
                  </svg>
                  <b title="Set win rate, last 7 days">{rate == null ? '–' : `${Math.round(rate * 100)}%`}</b>
                </span>
                <span className="pb">
                  <span className="tag">{p === me ? '✓ Logging as' : 'Tap to log as'}</span>
                  <span className="nm"><i className="dot" />{settings.players[p]}</span>
                  <span className="meta">
                    <span><b>{w}–{l}</b>last 7 days</span>
                    <span><b>{streak(all)}</b>streak</span>
                    <span><b>{elo ?? '–'}</b>Elo</span>
                  </span>
                  <span className="pips" title="Last 10 sets, oldest first">
                    {Array.from({ length: 10 }, (_, i) => {
                      const s = last[i - (10 - last.length)];
                      return <i key={i} className={s ? (s.result === 'win' ? 'w' : s.result === 'loss' ? 'l' : 'd') : ''} />;
                    })}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
