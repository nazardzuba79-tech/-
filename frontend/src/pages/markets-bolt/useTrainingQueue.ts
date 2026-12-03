import { useEffect, useState, useSyncExternalStore } from 'react';
import { getToken, onSessionChange } from '../../lib/api';
import { AdminReadError, getAdminGateMe } from '../../lib/adminReadApi';
import { browserClearInterval, browserSetInterval } from '../../lib/browserActivity';
import { adminListingsApi, ListingApiError, type ListingQueueView } from '../admin/adminListingsApi';

type Snapshot = { token: string; queue?: ListingQueueView; unavailable?: boolean };

export function useTrainingQueue(enabled = true) {
  const session = useSyncExternalStore(onSessionChange, getToken, () => null);
  const token = enabled ? session : null;
  const [snapshot, setSnapshot] = useState<Snapshot>();
  useEffect(() => {
    setSnapshot(undefined);
    if (!token) return;
    const ownerToken = token;
    const controller = new AbortController();
    const signal = controller.signal;
    let timer: number | undefined;
    let loading = false;
    let admitted = false;
    let denied = false;
    let retry = false;
    const current = () => !signal.aborted && getToken() === token;
    async function load() {
      if (loading || denied || !current()) return;
      loading = true;
      try {
        if (!admitted) {
          const me = await getAdminGateMe(signal);
          if (!current()) return;
          if (!me.isAdmin) {
            denied = true;
            setSnapshot({ token: ownerToken, unavailable: true });
            return;
          }
          admitted = true;
        }
        const queue = await adminListingsApi.queue(signal);
        if (current()) setSnapshot({ token: ownerToken, queue });
        retry = false;
      } catch (error) {
        if (!current()) return;
        const status = error instanceof AdminReadError || error instanceof ListingApiError ? error.status : 0;
        denied = status === 401 || status === 403;
        retry = !denied;
        setSnapshot(previous => ({
          token: ownerToken, unavailable: true,
          queue: !denied && previous?.token === token ? previous?.queue : undefined,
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
  return snapshot?.token === token ? snapshot : undefined;
}
