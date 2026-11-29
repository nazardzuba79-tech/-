import { Link } from 'react-router-dom';
import { Nav } from '../../components/Nav';
import { Footer } from '../../components/Footer';
import { localeOf, useLanguage } from '../../lib/i18n';
import { managedListingTime } from '../../lib/testMarkets';
import { TrainingListingChart } from '../admin/TrainingListingChart';
import { useTrainingQueue } from './useTrainingQueue';
import '../admin/listingQueue.css';

export function TrainingListingView({ id }: { id: string }) {
  const state = useTrainingQueue();
  const { t, lang } = useLanguage();
  const slot = state?.queue?.slots.find(s => s.id === id);
  return <div className="markets-bolt-root">
    <Nav active="/markets" />
    <main className="markets-page">
      <Link to="/markets">{t('nav.markets')}</Link>
      {slot ? <section className="listing-queue">
        <div className="page-intro"><h1>{slot.pair}</h1><time dateTime={new Date(slot.at).toISOString()}>
          {managedListingTime(new Date(slot.at).toISOString(), 'UTC', localeOf(lang))}
        </time></div>
        <div className="listing-queue-content">
          <TrainingListingChart key={slot.id} slot={slot} view="session" />
        </div>
      </section> : state ? <p role="alert">{t('listing.loadFailed')}</p> : <p role="status">{t('markets.loading')}</p>}
    </main>
    <Footer />
  </div>;
}
