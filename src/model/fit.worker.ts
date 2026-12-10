/// <reference lib="webworker" />
import type { MatchSet, Settings } from '../lib/types';
import { fitModel } from './model';

/** Fits off the main thread so typing in the log form never stutters. */
self.onmessage = (e: MessageEvent<{ id: number; sets: MatchSet[]; settings: Settings; now: number }>) => {
  const { id, sets, settings, now } = e.data;
  try {
    const fit = fitModel(sets, settings, now);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, fit }, [fit.mean.buffer, fit.linv.buffer]);
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
