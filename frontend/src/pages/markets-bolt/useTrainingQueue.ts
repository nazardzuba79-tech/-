import { useEffect, useState, useSyncExternalStore } from 'react';
import { getToken, onSessionChange } from '../../lib/api';
import { getAdminGateMe } from '../../lib/adminReadApi';
import { browserClearInterval, browserSetInterval } from '../../lib/browserActivity';
import { adminListingsApi, type ListingQueueView } from '../admin/adminListingsApi';

type Snapshot = { token: string; queue?: ListingQueueView; unavailable?: boolean };

export function useTrainingQueue() {
  const token = useSyncExternalStore(onSessionChange, getToken, () => null);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let timer: number | undefined;
    let loading = false;
    const update = (value: Omit<Snapshot, 'token'>) => {
      if (!signal.aborted && getToken() === token) setSnapshot({ token, ...value });
    };
    async function load() {
      if (loading || signal.aborted) return;
      loading = true;
      try {
        const queue = await adminListingsApi.queue(signal);
        update({ queue });
      } catch { update({ unavailable: true }); }
      finally { loading = false; }
    }
    getAdminGateMe(signal).then(me => {
      if (signal.aborted) return;
      if (!me.isAdmin) { update({ unavailable: true }); return; }
      void load();
      timer = browserSetInterval(() => { if (!document.hidden) void load(); }, 60_000);
    }).catch(() => update({ unavailable: true }));
    return () => { controller.abort(); if (timer !== undefined) browserClearInterval(timer); };
  }, [token]);
  return snapshot?.token === token ? snapshot : undefined;
}
