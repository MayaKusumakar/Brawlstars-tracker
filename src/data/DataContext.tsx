import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Backend } from '../lib/backend';
import { DEFAULT_SETTINGS } from '../lib/constants';
import { allBrawlers } from '../lib/stats';
import type { MatchSet, Performance, SettingKey, Settings, SyncStatus } from '../lib/types';

interface DataValue {
  kind: Backend['kind'];
  sets: MatchSet[];
  /** Every brawler name the app knows: built-in list, Brawlify snapshot and anything logged. */
  brawlers: string[];
  settings: Settings;
  status: SyncStatus;
  statusDetail?: string;
  saveSet(set: MatchSet): Promise<void>;
  deleteSet(id: string): Promise<void>;
  savePerformance(setId: string, perf: Performance): Promise<void>;
  saveSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void>;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [sets, setSets] = useState<MatchSet[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<SyncStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string>();

  useEffect(
    () =>
      backend.start({
        sets: list => setSets(list),
        settings: partial => setSettings(s => ({ ...s, ...partial, maps: { ...s.maps, ...partial.maps } })),
        status: (s, detail) => { setStatus(s); setStatusDetail(detail); },
      }),
    [backend],
  );

  const brawlers = useMemo(() => allBrawlers(sets), [sets]);

  const value = useMemo<DataValue>(
    () => ({
      kind: backend.kind, sets, brawlers, settings, status, statusDetail,
      saveSet: s => backend.saveSet(s),
      deleteSet: id => backend.deleteSet(id),
      savePerformance: (id, p) => backend.savePerformance(id, p),
      saveSetting: (k, v) => backend.saveSetting(k, v),
    }),
    [backend, sets, brawlers, settings, status, statusDetail],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const v = useContext(DataContext);
  if (!v) throw new Error('useData must be used inside <DataProvider>');
  return v;
}
