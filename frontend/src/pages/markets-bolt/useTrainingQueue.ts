import { useEffect, useState, useSyncExternalStore } from 'react';
import { getToken, onSessionChange } from '../../lib/api';
import { browserClearInterval, browserSetInterval } from '../../lib/browserActivity';
import { readTrainingQueue, TrainingReadError, type TrainingQueue } from './trainingSession';

type Snapshot = { token: string; queue?: TrainingQueue; offset?: number; unavailable?: boolean };

export function useTrainingQueue(enabled = true) {
  const session = useSyncExternalStore(onSessionChange, getToken, () => null);
  const token = enabled ? session : null;
  const [snapshot, setSnapshot] = useState<Snapshot>();
  useEffect(() => {
    setSnapshot(undefined);
    if (!token) return;
    const sessionToken = token;
    const controller = new AbortController();
    const signal = controller.signal;
    let timer: number | undefined;
    let loading = false;
    let denied = false;
    let retry = false;
    const current = () => !signal.aborted && getToken() === token;
    async function load() {
      if (loading || denied || !current()) return;
      loading = true;
      try {
        const queue = await readTrainingQueue(signal);
        if (current()) setSnapshot({ token: sessionToken, queue, offset: queue.serverTime - Date.now() });
        retry = false;
      } catch (error) {
        if (!current()) return;
        const status = error instanceof TrainingReadError ? error.status : 0;
        denied = status === 204 || status === 401 || status === 403 || status === 404;
        retry = !denied;
        setSnapshot(previous => ({
          token: sessionToken, unavailable: true,
          offset: previous?.offset, queue: !denied && previous?.token === token ? previous?.queue : undefined,
        }));
      } finally {
        loading = false;
        if (denied && timer !== undefined) browserClearInterval(timer);
        if (current() && !denied && timer === undefined) {
          timer = browserSetInterval(() => { if (!document.hidden) void load(); }, 60_000);
        }
      }
    }
    const resume = () => { if (retry && !document.hidden) void load(); };
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', resume);
    void load();
    return () => {
      controller.abort();
      if (timer !== undefined) browserClearInterval(timer);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [token]);
  return !token ? { unavailable: true, queue: undefined, offset: undefined } : snapshot?.token === token ? snapshot : undefined;
}
