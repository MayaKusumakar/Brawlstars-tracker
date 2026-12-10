import type { Player } from './types';

/** Mirrors the CSS custom properties in styles.css, for canvas charts that can't read CSS. */
export const THEME = {
  ink: '#eef2f6',
  mut: '#8b95a4',
  acc: '#6ee7f9',
  solid: '#11151b',
  grid: 'rgba(255,255,255,.07)',
  line2: 'rgba(255,255,255,.16)',
  player: { a: '#9b85ff', b: '#ec7430' } as Record<Player, string>,
  /** Diverging scale for win rate: losing (coral) to even (gray) to winning (blue). */
  diverging: { neg: [235, 98, 99], mid: [42, 47, 56], pos: [51, 140, 237] } as const,
};

export const playerVar = (p: Player) => (p === 'b' ? 'var(--pb)' : 'var(--pa)');

/** Background and readable text color for a win-rate cell. */
export function winRateCellStyle(p: number): { background: string; color: string } {
  const t = Math.max(-1, Math.min(1, (p - 0.5) / 0.3));
  const { mid, pos, neg } = THEME.diverging;
  const end = t >= 0 ? pos : neg;
  const c = mid.map((v, i) => Math.round(v + (end[i] - v) * Math.abs(t)));
  const lum = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  return { background: `rgb(${c.join(',')})`, color: lum > 0.58 ? '#111318' : '#ffffff' };
}
