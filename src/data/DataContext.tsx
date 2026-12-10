import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Backend } from '../lib/backend';
import { DEFAULT_SETTINGS } from '../lib/constants';
import type { Game, SettingKey, Settings, SyncStatus } from '../lib/types';

interface DataValue {
  kind: Backend['kind'];
  games: Game[];
  settings: Settings;
  status: SyncStatus;
  statusDetail?: string;
  saveGame(game: Game): Promise<void>;
  deleteGame(id: string): Promise<void>;
  saveSetting<K extends SettingKey>(key: K, value: Settings[K]): Promise<void>;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ backend, children }: { backend: Backend; children: ReactNode }) {
  const [games, setGames] = useState<Game[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [status, setStatus] = useState<SyncStatus>('connecting');
  const [statusDetail, setStatusDetail] = useState<string>();

  useEffect(
    () =>
      backend.start({
        games: list => setGames([...list].sort((a, b) => a.playedAt - b.playedAt)),
        settings: partial => setSettings(s => ({ ...s, ...partial, maps: { ...s.maps, ...partial.maps } })),
        status: (s, detail) => { setStatus(s); setStatusDetail(detail); },
      }),
    [backend],
  );

  const value = useMemo<DataValue>(
    () => ({
      kind: backend.kind,
      games,
      settings,
      status,
      statusDetail,
      saveGame: g => backend.saveGame(g),
      deleteGame: id => backend.deleteGame(id),
      saveSetting: (k, v) => backend.saveSetting(k, v),
    }),
    [backend, games, settings, status, statusDetail],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const v = useContext(DataContext);
  if (!v) throw new Error('useData must be used inside <DataProvider>');
  return v;
}
