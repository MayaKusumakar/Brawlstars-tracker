import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useData } from '../data/DataContext';
import { fitModel, FitReader, type Fit } from './model';

interface ModelValue { reader: FitReader | null; fitting: boolean; error?: string }

const ModelContext = createContext<ModelValue>({ reader: null, fitting: true });

/** Refits the model in a Web Worker whenever sets or settings change. */
export function ModelProvider({ children }: { children: ReactNode }) {
  const { sets, settings } = useData();
  const [state, setState] = useState<ModelValue>({ reader: null, fitting: true });
  const worker = useRef<Worker | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    try {
      worker.current = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module' });
      worker.current.onmessage = (e: MessageEvent<{ id: number; fit?: Fit; error?: string }>) => {
        if (e.data.id !== latest.current) return;
        setState(e.data.fit ? { reader: new FitReader(e.data.fit), fitting: false } : s => ({ ...s, fitting: false, error: e.data.error }));
      };
    } catch {
      worker.current = null; // no worker support: fit on the main thread below
    }
    return () => worker.current?.terminate();
  }, []);

  useEffect(() => {
    const id = ++latest.current;
    const t = window.setTimeout(() => {
      setState(s => ({ ...s, fitting: true }));
      const msg = { id, sets, settings, now: Date.now() };
      if (worker.current) worker.current.postMessage(msg);
      else {
        try { setState({ reader: new FitReader(fitModel(sets, settings)), fitting: false }); }
        catch (err) { setState(s => ({ ...s, fitting: false, error: String(err) })); }
      }
    }, 250);
    return () => window.clearTimeout(t);
  }, [sets, settings]);

  return <ModelContext.Provider value={state}>{children}</ModelContext.Provider>;
}

export const useModel = () => useContext(ModelContext);
