import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { DataProvider, useData } from './data/DataContext';
import { useHashRoute, type View } from './hooks/useHashRoute';
import { useStoredState } from './hooks/useStoredState';
import { sampleBackend, supabaseBackend, type Backend } from './lib/backend';
import { awaitingStats } from './lib/stats';
import { supabaseConfigured } from './lib/supabase';
import type { MatchSet, Player } from './lib/types';
import { ModelProvider } from './model/ModelContext';
import { ToastProvider } from './ui/Toast';
import { Tooltip } from './ui/Tooltip';
import { CoachView } from './views/CoachView';
import { DraftView } from './views/DraftView';
import { DuoView } from './views/DuoView';
import { HistoryView, type HistoryFilter } from './views/HistoryView';
import { LogView } from './views/LogView';
import { ProfilesView } from './views/ProfilesView';
import { SetupView } from './views/SetupView';

// Chart.js only loads when someone opens Graphs.
const StatsView = lazy(() => import('./views/StatsView').then(m => ({ default: m.StatsView })));

const TABS: { view: View; label: string }[] = [
  { view: 'log', label: 'Log a set' },
  { view: 'draft', label: 'Draft' },
  { view: 'profiles', label: 'Profiles' },
  { view: 'duo', label: 'Duo' },
  { view: 'coach', label: 'Coach' },
  { view: 'stats', label: 'Graphs' },
  { view: 'history', label: 'Match log' },
  { view: 'setup', label: 'Setup' },
];

const isPlayer = (v: string): v is Player => v === 'a' || v === 'b';

export default function App() {
  const [sample, setSample] = useState(false);
  const backend = useMemo<Backend | null>(
    () => (supabaseConfigured ? supabaseBackend() : sample ? sampleBackend() : null),
    [sample],
  );

  if (!backend) return <MissingKeys onTrySample={() => setSample(true)} />;
  return (
    <ToastProvider>
      <DataProvider backend={backend}>
        <ModelProvider>
          <Shell />
        </ModelProvider>
      </DataProvider>
      <Tooltip />
    </ToastProvider>
  );
}

function Shell() {
  const { sets, brawlers, status, statusDetail } = useData();
  const [view, go] = useHashRoute();
  const [me, setMe] = useStoredState<Player>('rdt-me', 'a', isPlayer);
  const [editing, setEditing] = useState<MatchSet | null>(null);
  const [historySeed, setHistorySeed] = useState<HistoryFilter | null>(null);
  const tabbar = useRef<HTMLDivElement>(null);
  const waiting = useMemo(() => sets.filter(s => awaitingStats(s, me)).length, [sets, me]);

  // Keep the active tab in view when the tab bar scrolls sideways on a phone.
  useEffect(() => {
    const bar = tabbar.current, a = bar?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!bar || !a) return;
    if (a.offsetLeft + a.offsetWidth > bar.scrollLeft + bar.clientWidth || a.offsetLeft < bar.scrollLeft) bar.scrollLeft = a.offsetLeft - 16;
  }, [view]);

  return (
    <>
      <Hud me={me} onPickMe={setMe} />
      <nav className="tabs">
        <div className="wrap">
          <div className="tabbar" ref={tabbar}>
            {TABS.map(t => (
              <a key={t.view} href={`#${t.view}`} aria-current={view === t.view ? 'page' : undefined}>
                {t.label}{t.view === 'log' && waiting > 0 && <span className="badge" title={`${waiting} set${waiting === 1 ? '' : 's'} waiting for your stats`}>{waiting}</span>}
              </a>
            ))}
          </div>
        </div>
      </nav>
      <main className="wrap">
        {status === 'error' && (
          <div className="banner" role="alert">
            Can't reach your Supabase project{statusDetail ? `: ${statusDetail}` : ''}. Check the keys in <code>.env.local</code> and that you ran the SQL in <code>supabase/migrations</code>.
          </div>
        )}
        {view === 'log' && <LogView key={`${me}:${editing?.id ?? 'new'}`} me={me} editing={editing} onEditDone={() => { setEditing(null); go('history'); }} />}
        {/* Kept mounted, so a draft in progress survives a quick look at another tab. */}
        <div hidden={view !== 'draft'}><DraftView /></div>
        {view === 'profiles' && <ProfilesView key={me} me={me} />}
        {view === 'duo' && <DuoView />}
        {view === 'coach' && <CoachView key={me} me={me} />}
        {view === 'stats' && (
          <Suspense fallback={<div className="panel"><p className="muted">Loading graphs…</p></div>}>
            <StatsView onOpenSets={pick => {
              setHistorySeed({ player: pick.player === 'both' ? 'all' : pick.player, mode: pick.mode ?? 'all', brawler: pick.brawler, map: pick.map ?? '', nonce: Date.now() });
              go('history');
            }} />
          </Suspense>
        )}
        {view === 'history' && <HistoryView key={historySeed?.nonce ?? 0} seed={historySeed} onEdit={s => { setEditing(s); go('log'); }} />}
        {view === 'setup' && <SetupView />}
      </main>
      <footer className="wrap">
        <p>Fan-made tracker, not affiliated with Supercell. Ranked map pool as of December 2026; season tiers from Brawl Time Ninja. Brawler data from Brawlify when synced.</p>
      </footer>
      <datalist id="brawlerList">{brawlers.map(b => <option key={b} value={b} />)}</datalist>
    </>
  );
}

function MissingKeys({ onTrySample }: { onTrySample: () => void }) {
  return (
    <div className="gate">
      <h1>Ranked Duo Tracker</h1>
      <p className="muted">Connect your Supabase project to start saving sets.</p>
      <div className="panel">
        <h2>Set up Supabase</h2>
        <ol>
          <li>In your Supabase project, open <b>SQL Editor</b> and run <code>supabase/migrations/0001_init.sql</code>, then <code>0002_sets.sql</code>, in that order.</li>
          <li>Open <b>Project Settings › API</b> and copy the <b>Project URL</b> and the <b>anon / publishable</b> key. Don't use the <code>service_role</code> key.</li>
          <li>Create a file named <code>.env.local</code> next to <code>package.json</code>:
            <pre>{'VITE_SUPABASE_URL=https://your-project.supabase.co\nVITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key'}</pre>
          </li>
          <li>Restart <code>npm run dev</code>.</li>
        </ol>
        <div className="actions">
          <button className="btn ghost" type="button" onClick={onTrySample}>Look around with sample data</button>
        </div>
      </div>
    </div>
  );
}
