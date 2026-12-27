import { trainingPairLabel, TRAINING_QUOTE_LABEL } from '../../lib/trainingListingLabel';
import { lazy, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ListingCard, ListingChart } from '../../components/TestMarketTerminal';
import { ListingCountdown, useServerNow } from '../../components/ListingCountdown';
import { localeOf, useLanguage } from '../../lib/i18n';
import { managedListingTime } from '../../lib/testMarkets';
import { useTrainingQueue } from './useTrainingQueue';
import { hasStarted, readTrainingSnapshot, trainingLoader, type TrainingSnapshot, type TrainingSlot, type TrainingQueue } from './trainingSession';

const TradePage = lazy(() => import('../TradePage').then(m => ({ default: m.TradePage })));
const COUNTDOWN_WINDOW = 10 * 24 * 60 * 60 * 1000;

function ListingContent({ slot, enabled, offset, live, stale, onPrice }: {
  slot: TrainingSlot; enabled: boolean; offset: number; onPrice: (price: number | null) => void; live: boolean; stale: boolean;
}) {
  const { t, lang } = useLanguage();
  const now = useServerNow(offset, enabled && !live);
  const left = slot.at - now;
  const iso = new Date(slot.at).toISOString();
  const loader = useMemo(() => trainingLoader(slot.id, slot.pair, slot.at, onPrice), [slot.id, slot.pair, slot.at, onPrice]);
  if (live) return <ListingChart isolated pair={slot.pair} version={slot.at} loader={loader} error={stale} />;
  return <ListingCard name={slot.training.name} pair={trainingPairLabel(slot.pair)} logo={slot.training.logo} state="pre-listing">
    {stale && <p role="alert">{t('listing.dataStale')}</p>}
    {!enabled ? <p className="vta-prelisting-when">{t('listing.countdownPaused')}</p>
      : left <= 0 ? <p className="vta-prelisting-when" role="status">{t('listing.awaitingStart')}</p>
      : left <= COUNTDOWN_WINDOW && <ListingCountdown left={left} />}
    <dl className="vta-prelisting-facts">
      <div><dt>{t('listing.scheduledAt')}</dt><dd><time dateTime={iso}>{managedListingTime(iso, 'UTC', localeOf(lang))}</time></dd></div>
      <div><dt>{t('listing.initialPrice')}</dt><dd>{slot.training.initialPrice} {TRAINING_QUOTE_LABEL}</dd></div>
    </dl>
  </ListingCard>;
}

export function TrainingListingView({ id }: { id: string }) {
  const state = useTrainingQueue();
  const { t } = useLanguage();
  const { pathname } = useLocation();
  const queue = state?.queue;
  const slot = queue?.slots.find(s => s.id === id);
  if (queue && !slot) return <Navigate to={pathname} replace />;
  if (!queue || !slot) return <main>{state ? <p role="alert">{t('listing.loadFailed')}</p>
    : <p role="status">{t('markets.loading')}</p>}</main>;
  return <SessionTerminal key={id} slot={slot} queue={queue} offset={state.offset ?? 0} stale={!!state.unavailable} />;
}

function SessionTerminal({ slot, queue, offset, stale }: {
  slot: TrainingSlot; queue: TrainingQueue; offset: number; stale: boolean;
}) {
  const [price, setPrice] = useState<number | null>(null);
  const live = hasStarted(slot, queue.serverTime);
  const [snapshot, setSnapshot] = useState<TrainingSnapshot | null>(null);
  useEffect(() => {
    if (!live) return;
    let stopped = false;
    let pending: AbortController | null = null;
    const refresh = async () => {
      if (pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const next = await readTrainingSnapshot(slot.id, slot.pair, controller.signal);
        if (!stopped) setSnapshot(next);
      } catch {
        if (!stopped) setSnapshot(null);
      } finally {
        if (pending === controller) pending = null;
      }
    };
    void refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 10_000);
    return () => { stopped = true; pending?.abort(); window.clearInterval(timer); };
  }, [live, slot.id, slot.pair]);
  return <TradePage training={{ slot, queue, live, snapshot, price: live ? snapshot?.stats.lastPrice ?? price : null, content:
    <ListingContent slot={slot} enabled={queue.enabled} offset={offset}
      live={live} stale={stale} onPrice={setPrice} /> }} />;
}
