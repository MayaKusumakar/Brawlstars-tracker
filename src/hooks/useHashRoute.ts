import { useEffect, useState } from 'react';

export const VIEWS = ['log', 'draft', 'profiles', 'duo', 'coach', 'stats', 'history', 'setup'] as const;
export type View = (typeof VIEWS)[number];

const read = (): View => {
  const v = window.location.hash.slice(1);
  return (VIEWS as readonly string[]).includes(v) ? (v as View) : 'log';
};

/** The current tab, kept in the URL hash (#log, #draft, ...). */
export function useHashRoute(): [View, (v: View) => void] {
  const [view, setView] = useState<View>(read);
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [view, v => { window.location.hash = v; }];
}
