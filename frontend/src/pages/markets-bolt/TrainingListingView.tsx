import { Link, useNavigate } from 'react-router-dom';
import { Nav } from '../../components/Nav';
import { Footer } from '../../components/Footer';
import { localeOf, useLanguage } from '../../lib/i18n';
import { managedListingTime } from '../../lib/testMarkets';
import { useManagedListingDiscovery } from '../../lib/testMarketStore';
import { PairListSidebar } from '../../components/PairListSidebar';
import { ListingCountdown, useServerNow } from '../../components/ListingCountdown';
import type { ListingQueueSlot } from '../admin/adminListingsApi';
import { TrainingListingChart } from '../admin/TrainingListingChart';
import { useTrainingQueue } from './useTrainingQueue';
import '../admin/listingQueue.css';
import './TrainingListingView.css';

const COUNTDOWN_WINDOW = 10 * 24 * 60 * 60 * 1000;

function ScheduledCard({ slot, enabled, offset }: { slot: ListingQueueSlot; enabled: boolean; offset: number }) {
  const { t, lang } = useLanguage();
  const now = useServerNow(offset, enabled);
  const left = slot.at - now;
  const iso = new Date(slot.at).toISOString();
  return <section className="vta-prelisting" data-state="pre-listing" aria-label={slot.pair}>
    <div className="vta-prelisting-card">
      <img className="vta-prelisting-mark" src={slot.training.logo} alt="" />
      <h2 className="vta-prelisting-name">{slot.training.name}</h2>
      <div className="vta-prelisting-pair">{slot.pair}</div>
      {!enabled ? <p>{t('listing.countdownPaused')}</p>
        : left <= 0 ? <p role="status">{t('listing.awaitingStart')}</p>
        : left <= COUNTDOWN_WINDOW && <ListingCountdown left={left} />}
      <dl className="vta-prelisting-facts">
        <div><dt>{t('listing.scheduledAt')}</dt><dd><time dateTime={iso}>{managedListingTime(iso, 'UTC', localeOf(lang))}</time></dd></div>
        <div><dt>{t('listing.initialPrice')}</dt><dd>{slot.training.initialPrice} SIMUSDT</dd></div>
      </dl>
    </div>
  </section>;
}

function ListingContent({ slot, enabled, markets = false }: {
  slot: ListingQueueSlot; enabled: boolean; markets?: boolean;
}) {
  const { lang } = useLanguage();
  const clock = useManagedListingDiscovery(true);
  // TRAINING_START commits these two fields together. Completing the last slot
  // disables scheduling, so enabled alone cannot establish an active session.
  const confirmed = slot.status === 'ACTIVE' && slot.startedAt === slot.at
    && clock.loaded && slot.at <= Date.now() + clock.clockOffsetMs;
  if (!confirmed) {
    return <ScheduledCard key={slot.id} slot={slot} enabled={enabled} offset={clock.clockOffsetMs} />;
  }

  const chart = <TrainingListingChart key={slot.id} slot={slot} view="session" />;
  if (!markets) return chart;
  const iso = new Date(slot.at).toISOString();
  return <section className="listing-queue">
    <div className="page-intro"><h1>{slot.pair}</h1><time dateTime={iso}>
      {managedListingTime(iso, 'UTC', localeOf(lang))}
    </time></div>
    <div className="listing-queue-content">{chart}</div>
  </section>;
}

export function TrainingSpot({ id }: { id: string }) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const state = useTrainingQueue();
  const queue = state?.queue;
  const slot = queue?.slots.find(item => item.id === id);
  const selectPair = (pair: string) => navigate('/trade?pair=' + encodeURIComponent(pair));
  return <div className="trade-terminal spot-terminal market-reference terminal-studio vx-terminal training-spot">
    <Nav active="/trade" onTickerSelect={selectPair} staticTicker />
    <div className="terminal" data-mobile-tab="chart" data-mobile-pane="chart" data-mobile-market="spot">
      <div className="main-grid">
        <div className="left-panel">
          <PairListSidebar pair={slot?.pair ?? ''} training={queue} onChange={selectPair} />
        </div>
        <main className="chart-area" data-test-market>
          {queue && slot ? <ListingContent slot={slot} enabled={queue.enabled} />
            : state ? <p role="alert">{t('listing.loadFailed')}</p> : <p role="status">{t('markets.loading')}</p>}
        </main>
      </div>
    </div>
  </div>;
}

export function TrainingListingView({ id }: { id: string }) {
  const state = useTrainingQueue();
  const { t } = useLanguage();
  const slot = state?.queue?.slots.find(s => s.id === id);
  return <div className="markets-bolt-root">
    <Nav active="/markets" />
    <main className="markets-page training-listing-page">
      <Link to="/markets">{t('nav.markets')}</Link>
      {slot ? <ListingContent slot={slot} enabled={!!state?.queue?.enabled} markets />
        : state ? <p role="alert">{t('listing.loadFailed')}</p> : <p role="status">{t('markets.loading')}</p>}
    </main>
    <Footer />
  </div>;
}
