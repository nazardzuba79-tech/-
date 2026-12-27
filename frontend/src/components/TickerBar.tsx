import { trainingPairLabel } from '../lib/trainingListingLabel';
import { useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { useMarketTicker } from '../lib/useMarketData';
import { parseChangePercent } from '../lib/priceChange';
import { formatPrice, formatAmount, formatCompact } from '../lib/formatNumber';
import { formatSpotBookNumber } from '../lib/spotOrderBook';
import { List as ListIcon } from 'lucide-react';
import { CryptoIcon } from './CryptoIcon';
import { useAssetMetadata } from '../lib/assetMetadataStore';

interface Stats {
  lastPrice: number;
  changePercent: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  quoteVolume24h: number;
}

/**
 * The terminal's ticker bar, built to the supplied reference's `.ticker-bar`
 * markup: a pair selector followed by six `.ticker-item`s — last price, 24h
 * change, high, low, base volume, quote volume — in that order, with the
 * reference's own sizes and colours (see TradeTerminal.css).
 *
 * Data is unchanged: live Kraken ticker figures, still refreshed on a 3s
 * cadence. What changed is where they come from — the shared market-data
 * store (lib/marketDataStore) instead of this component's own
 * `setInterval` + per-pair request. Every ticker consumer in the tab now
 * shares ONE poll and ONE request; adding this bar to a page no longer
 * adds a polling loop.
 *
 * Labels stay translated rather than hard-coded English, since the app ships
 * seven languages.
 */
export function TickerBar({ training, trainingPrice, trainingStats, pair, onSelectPair, spotPrecision = false }: { training?: { logo: string }; trainingPrice?: number | null; trainingStats?: Stats; pair: string; onSelectPair?: () => void; spotPrecision?: boolean }) {
  const { t } = useLanguage();
  const label = training ? trainingPairLabel(pair) : pair;
  const [baseAsset, quoteAsset] = label.split('/');
  const displayPrice = spotPrecision ? formatSpotBookNumber : formatPrice;
  const metadata = useAssetMetadata(training ? [] : [baseAsset]);
  const assetName = training ? null : metadata[baseAsset.toUpperCase()]?.name ?? null;

  // 3s, the cadence this bar has always used. The store polls at the
  // fastest cadence any live subscriber asks for, so this stays as fresh
  // as before while costing the tab nothing extra.
  const { ticker } = useMarketTicker(pair, 3000);
  // Phones show pair, change and price; the four 24h figures fold behind
  // «24h +» (the same disclosure the Futures header uses) instead of
  // wrapping into a wall of numbers above the order form.
  const [mobileDetails, setMobileDetails] = useState(false);

  // A pair the snapshot does not carry stays null and renders as a dash.
  // It is never coerced to a zero price, and a failed poll keeps the last
  // known good figures on screen rather than blanking them — the store
  // holds the previous snapshot for exactly that reason.
  const stats: Stats | null = training ? trainingStats ?? null : ticker
    ? {
        lastPrice: parseFloat(ticker.lastPrice),
        changePercent: parseChangePercent(ticker.changePercent24h, pair),
        high24h: parseFloat(ticker.high24h),
        low24h: parseFloat(ticker.low24h),
        volume24h: parseFloat(ticker.volume24h),
        quoteVolume24h: parseFloat(ticker.quoteVolume24h),
      }
    : null;

  const positive = (stats?.changePercent ?? 0) >= 0;
  const dir = positive ? 'up' : 'down';

  // The reference prints the change as an absolute move and a percentage.
  // The absolute move is derived from the same two live figures rather than
  // fetched separately, so it can never disagree with the percentage.
  const absoluteChange =
    stats !== null ? stats.lastPrice - stats.lastPrice / (1 + stats.changePercent / 100) : null;

  return (
    <div className="ticker-bar" data-mobile-details={mobileDetails}>
      <div className="pair-cluster">
        {onSelectPair && (
          <button type="button" className="pair-markets-btn" aria-label={t('nav.markets')} title={t('nav.markets')} onClick={onSelectPair}>
            <ListIcon size={16} />
          </button>
        )}
        <div
          className="pair-selector"
          role={onSelectPair ? 'button' : undefined}
          tabIndex={onSelectPair ? 0 : undefined}
          onClick={onSelectPair}
          onKeyDown={(e) => {
            if (onSelectPair && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onSelectPair();
            }
          }}
        >
          <CryptoIcon symbol={baseAsset} size={24} imageUrl={training?.logo} metadataOnly={!!training} />
          <span className="pair-identity">
            <span className="pair-name">{label}</span>
            <span className="pair-asset">{assetName}</span>
          </span>
          <span className="pair-arrow" aria-hidden="true" />
        </div>
      </div>

      <div className="ticker-item">
        <span className="label">{t('trade.lastPrice')}</span>
        <span className={`value price ${dir}`}>{trainingPrice != null ? displayPrice(trainingPrice) : stats ? displayPrice(stats.lastPrice) : '—'}</span>
      </div>
      <div className="ticker-item">
        {/* "Изменение 24ч", not "24ч %" — this cell leads with the absolute
            move and only puts the percentage in brackets after it, so a
            percent-only label made "-817,48" read as if it were itself a
            percentage. The markets table's own column stays "24ч %"; it
            really does show only a percentage. */}
        <span className="label">{t('trade.change24h')}</span>
        <span className={`value change ${dir}`}>
          {stats && absoluteChange !== null
            ? `${positive ? '+' : ''}${displayPrice(absoluteChange)} (${positive ? '+' : ''}${stats.changePercent.toFixed(2)}%)`
            : '—'}
        </span>
      </div>
      <div className="ticker-item">
        <span className="label">{t('trade.high24h')}</span>
        <span className="value">{stats ? displayPrice(stats.high24h) : '—'}</span>
      </div>
      <div className="ticker-item">
        <span className="label">{t('trade.low24h')}</span>
        <span className="value">{stats ? displayPrice(stats.low24h) : '—'}</span>
      </div>
      <div className="ticker-item">
        <span className="label">{`${t('trade.volume24h')} (${baseAsset})`}</span>
        <span className="value">{stats ? formatAmount(stats.volume24h) : '—'}</span>
      </div>
      <div className="ticker-item">
        <span className="label">{`${t('trade.volume24h')} (${quoteAsset})`}</span>
        <span className="value">{stats ? formatCompact(stats.quoteVolume24h) : '—'}</span>
      </div>
      <button type="button" className="spot-mobile-stats-toggle" aria-expanded={mobileDetails} aria-label={t('trade.marketInfo')}
        onClick={() => setMobileDetails(value => !value)}>24h <span aria-hidden="true">{mobileDetails ? '−' : '+'}</span></button>

    </div>
  );
}
