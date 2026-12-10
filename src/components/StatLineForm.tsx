import { gadgetsOf, starPowersOf } from '../lib/brawlerData';
import { MODE } from '../lib/constants';
import type { StatDraft } from '../lib/statDraft';
import type { ModeId } from '../lib/types';

const NUMBERS: [keyof StatDraft, string][] = [
  ['kills', 'Kills'], ['deaths', 'Deaths'], ['damage', 'Damage dealt'], ['healing', 'Healing'], ['damageTaken', 'Damage taken'],
];

/** One player's stat totals for a whole set, plus loadout. */
export function StatLineForm({ brawler, mode, rounds, value, onChange }: {
  brawler: string; mode: ModeId; rounds: number; value: StatDraft; onChange: (d: StatDraft) => void;
}) {
  const set = (k: keyof StatDraft) => (v: string) => onChange({ ...value, [k]: v });
  const gadgets = gadgetsOf(brawler), sps = starPowersOf(brawler);
  return (
    <>
      <div className="grid2">
        <label className="num"><span>Gadget</span>
          {gadgets.length ? (
            <select className="in" style={{ width: '100%' }} value={value.gadget} onChange={e => set('gadget')(e.target.value)}>
              <option value="">Not noted</option>{gadgets.map(g => <option key={g}>{g}</option>)}
            </select>
          ) : <input className="in" maxLength={60} placeholder="Gadget name" value={value.gadget} onChange={e => set('gadget')(e.target.value)} />}
        </label>
        <label className="num"><span>Star Power</span>
          {sps.length ? (
            <select className="in" style={{ width: '100%' }} value={value.starPower} onChange={e => set('starPower')(e.target.value)}>
              <option value="">Not noted</option>{sps.map(g => <option key={g}>{g}</option>)}
            </select>
          ) : <input className="in" maxLength={60} placeholder="Star Power name" value={value.starPower} onChange={e => set('starPower')(e.target.value)} />}
        </label>
      </div>
      <p className="muted small" style={{ margin: '12px 0 8px' }}>Totals across all {rounds} round{rounds === 1 ? '' : 's'} of the set. Leave blank anything you didn't catch.</p>
      <div className="grid2">
        {NUMBERS.map(([k, label]) => (
          <label className="num" key={k}><span>{label}</span>
            <input className="in" type="number" inputMode="numeric" min={0} value={value[k]} onChange={e => set(k)(e.target.value)} />
          </label>
        ))}
        <label className="num"><span>{MODE[mode].objective}</span>
          <input className="in" type="number" inputMode="numeric" min={0} value={value.objective} onChange={e => set('objective')(e.target.value)} />
        </label>
        <label className="num"><span>Star player (rounds)</span>
          <input className="in" type="number" inputMode="numeric" min={0} max={rounds} value={value.starPlayerRounds} onChange={e => set('starPlayerRounds')(e.target.value)} />
        </label>
        <label className="num"><span>Elo after the set</span>
          <input className="in" type="number" inputMode="numeric" min={0} value={value.eloAfter} onChange={e => set('eloAfter')(e.target.value)} />
        </label>
      </div>
      <label className="num" style={{ display: 'block', marginTop: 12 }}><span>Your notes</span>
        <input className="in" maxLength={500} placeholder="e.g. kept getting dove by Mortis" value={value.notes} onChange={e => set('notes')(e.target.value)} />
      </label>
    </>
  );
}
