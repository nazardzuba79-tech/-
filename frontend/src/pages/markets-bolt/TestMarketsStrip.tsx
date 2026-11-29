import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ListingQueueView } from '../admin/adminListingsApi';
import { Star } from 'lucide-react';
import { CryptoIcon } from '../../components/CryptoIcon';
import { localeOf, useLanguage } from '../../lib/i18n';
import { useTestMarkets } from '../../lib/testMarketStore';
import { nrxListingTime } from '../../lib/nrxMarket';
import { countdownParts, formatListingMoment, formatTestCompact, formatTestPercent, formatTestPrice, managedListingTime, matchesTestAssetSearch, testMarketPresentation, type TestAsset } from '../../lib/testMarkets';
import { orderListings, type ListingOrder } from '../../lib/listingsOrder';
import { ListingReminder } from '../../components/ListingReminder';
import './TestMarketsStrip.css';

/**
 * New listings on the Markets page, above the catalogue. They are not in
 * the catalogue on purpose: that table is market-wide reference data from
 * the venues. Search and favourites apply to these rows exactly as to the
 * table's. With `heading` the strip carries its own title and the
 * «Скоро / Торгуются» order switch (the phone shows it at the top of the page).
 */
export function TestMarketsStrip({ search, favoritesOnly, favorites, onToggleFavorite, onOpen, training, heading = false, top = false }: {
  search: string;
  favoritesOnly: boolean;
  favorites: Set<string>;
  onToggleFavorite: (pair: string) => void;
  onOpen: (pair: string) => void;
  heading?: boolean;
  training?: ListingQueueView;
  /** Placed at the top of the page (phone). */
  top?: boolean;
}) {
  const { t, lang } = useLanguage();
  const { assets, error, clockOffsetMs } = useTestMarkets();
  const [order, setOrder] = useState<ListingOrder>('soon');
  const now = Date.now() + clockOffsetMs;
  const publicRows = assets.filter(asset => matchesTestAssetSearch(asset, search) && (!favoritesOnly || favorites.has(asset.pair)))
    .map(asset => ({ asset, state: asset.state, listingAt: asset.listingAt }));
  const privateRows = (favoritesOnly ? [] : training?.slots ?? [])
    .filter(slot => matchesTestAssetSearch({ pair: slot.pair, symbol: slot.market, name: slot.training.name }, search))
    .map(slot => ({ slot, state: { phase: slot.startedAt === null ? 'pre-listing' : 'live' }, listingAt: new Date(slot.at).toISOString() }));
  const rows = orderListings([...publicRows, ...privateRows], order);
  if (rows.length === 0 && !error) return null;

  const eta = (asset: Pick<TestAsset, 'listingAt'>): string | null => {
    const at = Date.parse(asset.listingAt);
    if (!Number.isFinite(at) || at <= now) return null;
    const parts = countdownParts(at - now);
    const time = parts.days > 0 ? `${parts.days} ${t('listings.unitDay')} ${parts.hours} ${t('listings.unitHour')}`
      : parts.hours > 0 ? `${parts.hours} ${t('listings.unitHour')} ${parts.minutes} ${t('listings.unitMinute')}`
        : `${Math.max(1, parts.minutes)} ${t('listings.unitMinute')}`;
    return t('listings.in', { time });
  };

  return (
    <section className={`test-markets${top ? ' is-top' : ''}`} aria-label={t('listings.title')} data-listing-order={order}>
      {heading && (
        <div className="test-markets-head">
          <h2>{t('listings.title')}</h2>
          <div className="test-markets-order" role="group" aria-label={t('listings.sortLabel')}>
            {(['soon', 'live'] as const).map(value => (
              <button key={value} type="button" aria-pressed={order === value} data-listing-sort={value} onClick={() => setOrder(value)}>
                {t(value === 'soon' ? 'listings.sortSoon' : 'listings.sortLive')}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p role="alert">{t(assets.length ? 'listing.dataStale' : 'listing.loadFailed')}</p>}
      {rows.map(row => {
        if ('slot' in row) {
          const { slot } = row;
          const remaining = training?.enabled && slot.startedAt === null ? eta(row) : null;
          return <div className="test-market-row" key={slot.id} data-pair={slot.pair} data-phase={row.state.phase}>
            <Link className="test-market-open training-market-open" to={'/markets?listing=' + slot.id}>
              <span className="test-market-identity">
                <img src={slot.training.logo} alt="" width="30" height="30" />
                <span><strong>{slot.pair}</strong><small>{slot.training.name}</small></span>
              </span>
              <span className="test-market-listing">
                <time dateTime={row.listingAt}>{managedListingTime(row.listingAt, 'UTC', localeOf(lang))}</time>
                {remaining && <span className="test-market-eta">{remaining}</span>}
              </span>
            </Link>
          </div>;
        }
        const { asset } = row;
        const { state } = asset;
        const live = state.phase === 'live';
        const change = state.change24hPercent;
        const starred = favorites.has(asset.pair);
        const presentation = testMarketPresentation(asset, now);
        const remaining = !live && presentation.showCountdown ? eta(asset) : null;
        return (
          <div className="test-market-row" key={asset.pair} data-pair={asset.pair} data-phase={state.phase}>
            <button type="button" className={`test-market-star${starred ? ' on' : ''}`} aria-pressed={starred}
              aria-label={`${t('trade.favorites')}: ${asset.pair}`} onClick={() => onToggleFavorite(asset.pair)}>
              <Star size={15} fill={starred ? 'currentColor' : 'none'} />
            </button>
            <button type="button" className="test-market-open" onClick={() => onOpen(asset.pair)} aria-label={`${asset.name} ${asset.pair}`}>
              <span className="test-market-identity">
                <CryptoIcon symbol={asset.symbol} size={30} />
                <span>
                  <strong>{asset.pair}</strong>
                  <small>{asset.name}</small>
                  {asset.provenanceLabel && <small data-demo-provenance>{asset.provenanceLabel}</small>}
                </span>
              </span>
              <span className="test-market-figure">
                <small>{t('trade.price')}</small>
                <strong>{live ? formatTestPrice(state.lastPrice) : '—'}</strong>
              </span>
              <span className="test-market-figure">
                <small>24ч</small>
                <strong className={!live || change === null ? '' : change >= 0 ? 'positive' : 'negative'}>{live ? formatTestPercent(change) : '—'}</strong>
              </span>
              <span className="test-market-figure test-market-volume">
                <small>{t('listing.volume24h')}</small>
                <strong>{live ? `${formatTestCompact(state.quoteVolume24h)} ${asset.quote}` : '—'}</strong>
              </span>
              <span className="test-market-listing">
                {!live && <span>{presentation.scheduleKey ? t(presentation.scheduleKey)
                  : `${t('listing.scheduledAt')}: ${asset.symbol === 'NRX' ? nrxListingTime(asset.listingAt)
                    : asset.managed ? managedListingTime(asset.listingAt, asset.displayTimeZone ?? 'UTC', localeOf(lang)) : formatListingMoment(asset.listingAt, localeOf(lang))}`}</span>}
                {remaining && <span className="test-market-eta" data-listing-eta>{remaining}</span>}
              </span>
            </button>
            {remaining && <ListingReminder pair={asset.pair} name={asset.name} openAt={Date.parse(asset.listingAt)} compact />}
          </div>
        );
      })}
    </section>
  );
}
