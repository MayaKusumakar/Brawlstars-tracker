import type { Performance, Player } from './types';

/** One player's stat line as typed into the form (strings, so empty means "not entered"). */
export interface StatDraft {
  gadget: string; starPower: string; kills: string; deaths: string; damage: string; healing: string;
  damageTaken: string; objective: string; starPlayerRounds: string; eloAfter: string; notes: string;
}

export const EMPTY_STATS: StatDraft = { gadget: '', starPower: '', kills: '', deaths: '', damage: '', healing: '', damageTaken: '', objective: '', starPlayerRounds: '', eloAfter: '', notes: '' };

const str = (v: number | null | undefined) => (v == null ? '' : String(v));
const num = (v: string) => {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

export const draftFromPerf = (p?: Performance): StatDraft => (p ? {
  gadget: p.gadget ?? '', starPower: p.starPower ?? '', kills: str(p.kills), deaths: str(p.deaths), damage: str(p.damage),
  healing: str(p.healing), damageTaken: str(p.damageTaken), objective: str(p.objective),
  starPlayerRounds: str(p.starPlayerRounds), eloAfter: str(p.eloAfter), notes: p.notes,
} : EMPTY_STATS);

export const perfFromDraft = (player: Player, d: StatDraft, rounds: number): Performance => ({
  player, gadget: d.gadget.trim() || null, starPower: d.starPower.trim() || null,
  kills: num(d.kills), deaths: num(d.deaths), damage: num(d.damage), healing: num(d.healing),
  damageTaken: num(d.damageTaken), objective: num(d.objective),
  starPlayerRounds: (() => { const v = num(d.starPlayerRounds); return v == null ? null : Math.min(v, rounds); })(),
  eloAfter: num(d.eloAfter), notes: d.notes.trim().slice(0, 500),
});
