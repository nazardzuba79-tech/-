import { browserSetInterval, browserClearInterval } from '../lib/browserActivity';
import { useEffect, useRef, useState } from 'react';
import { localeOf, useLanguage } from '../lib/i18n';
import { CryptoIcon } from './CryptoIcon';
import { TerminalChart } from './TerminalChart';
import { refreshTestMarket } from '../lib/testMarketStore';
import { nrxListingTime } from '../lib/nrxMarket';
import { testMarketCandleLoader } from '../lib/testMarketCandles';
import { countdownParts, formatListingMoment, formatTestAxisPrice, formatTestPrice, isLaunchedModelPair, managedListingTime, testMarketPresentation, type TestAsset } from '../lib/testMarkets';
import './TestMarketTerminal.css';

/**
 * The chart area of the Spot terminal for an upcoming listing (VOLTORA,
 * VTA/USDT). Everything else on the page — ticker bar, order book, order
 * form — is the ordinary Spot terminal; only the chart has nothing to draw
 * before the first trade, so it shows the listing card and its countdown
 * instead, then the chart once the server says the market is live.
 */

/** Server "now", ticking once a second while there is a countdown to draw. */
function useServerNow(clockOffsetMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now() + clockOffsetMs);
    const timer = browserSetInterval(() => setNow(Date.now() + clockOffsetMs), 1000);
    return () => browserClearInterval(timer);
  }, [clockOffsetMs, active]);
  return now;
}

export function TestMarketChart({ pair, asset, loaded, clockOffsetMs, error = false }: {
  pair: string; asset: TestAsset | null; loaded: boolean; clockOffsetMs: number; error?: boolean;
}) {
  const { t, lang } = useLanguage();
  const listingAt = asset ? Date.parse(asset.listingAt) : NaN;
  const preListing = !asset || asset.state.phase === 'pre-listing';
  const counting = preListing && asset?.listingArmed === true && Number.isFinite(listingAt);
  const now = useServerNow(clockOffsetMs, counting);
  const presentation = asset ? testMarketPresentation(asset, now) : null;
  // Private History20 provenance only; public managed listing presentation stays unchanged.
  const privateModelLabel = asset?.managed && isLaunchedModelPair(pair) && !asset.isTradable
    ? (asset.provenanceLabel || 'SIMULATION') : asset?.provenance?.origin === 'ORIGINAL_GENERATIVE' ? undefined : asset?.provenanceLabel;
  const reachedRef = useRef(false);
  const left = counting ? listingAt - now : NaN;

  // The listing moment: ask the server once; the chart appears when it
  // says the market is live, never on the browser's say-so alone.
  useEffect(() => {
    if (!counting || !Number.isFinite(left)) { reachedRef.current = false; return; }
    if (left <= 0 && !reachedRef.current) {
      reachedRef.current = true;
      void refreshTestMarket(pair);
    }
  }, [counting, left, pair]);

  if (asset && !preListing) {
    // The same chart as any Spot pair (2026-10-14): the viewer's chart settings and their gear,
    // the volume in its own strip and the Spot scale margins — the listing's chart used to keep
    // the plain chart's bottom margin and showed a price axis below zero under its first bars.
    const chart = <TerminalChart key={`${pair}:${asset.version ?? 0}`} pair={pair} chrome="terminal" drawingTools market="spot" compactTools candleLoader={testMarketCandleLoader}
      tradingView={false} priceScaleMode="normal" priceFormatter={formatTestAxisPrice} chartSettings />;
    return <div className="managed-demo-chart">
      {error && <div className="managed-demo-status" role="alert">{t('listing.dataStale')}</div>}
      {privateModelLabel && <div className="managed-demo-status" role="status" data-private-provenance>{privateModelLabel}</div>}
      {chart}
    </div>;
  }

  const parts = countdownParts(Number.isFinite(left) ? left : 0);
  const pad = (value: number) => String(value).padStart(2, '0');
  const cells: [number, string][] = [
    [parts.days, t('listing.days')], [parts.hours, t('listing.hours')], [parts.minutes, t('listing.minutes')], [parts.seconds, t('listing.seconds')],
  ];
  const startsAt = asset ? (asset.symbol === 'NRX' ? nrxListingTime(asset.listingAt)
    : asset.managed ? managedListingTime(asset.listingAt, asset.displayTimeZone ?? 'UTC', localeOf(lang))
    : formatListingMoment(asset.listingAt, localeOf(lang))) : '';
  const name = asset?.name ?? (pair === 'NRX/USDT' ? 'NEURIX' : pair === 'VTA/USDT' ? 'VOLTORA' : pair.split('/')[0]);

  return (
    <section className="vta-prelisting" aria-label={`${name} ${pair}`} data-state={asset ? 'pre-listing' : 'loading'}
      data-countdown={asset?.managed ? asset.countdown ?? 'running' : undefined}>
      <div className="vta-prelisting-card">
        {privateModelLabel && <p role="status" data-demo-provenance>{privateModelLabel}</p>}
        <div className={`vta-prelisting-mark${pair === 'TYVN/USDT' ? ' vta-prelisting-mark--tyvn' : ''}`}>
          {pair === 'TYVN/USDT' ? (
            <svg className="vta-prelisting-tyvn-logo" viewBox="275 75 705 760" aria-hidden="true" focusable="false">
              {/* Frame the approved original monogram; keep the name below as accessible text. */}
              <image href="/brand/tyvn/teryvane-approved-variant-3.webp" width="1254" height="1254" />
            </svg>
          ) : <CryptoIcon symbol={pair.split('/')[0]} size={64} />}
        </div>
        <h2 className="vta-prelisting-name">{name}</h2>
        <div className="vta-prelisting-pair">{pair}</div>
        {privateModelLabel && <p className="vta-prelisting-when" data-private-provenance>{privateModelLabel}</p>}
        {error && asset && <p role="alert">{t('listing.dataStale')}</p>}
        {asset ? (
          <>
            {presentation?.showCountdown && (
              <>
                <p className="vta-prelisting-when">{t('listing.untilListing')}</p>
                <div className="vta-countdown" role="timer"
                  aria-label={`${t('listing.untilListing')}: ${cells.map(([value, label]) => `${value} ${label}`).join(', ')}`}>
                  {cells.map(([value, label]) => (
                    <div className="vta-countdown-cell" key={label}>
                      <strong>{pad(value)}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            {presentation?.scheduleKey && <p className="vta-prelisting-when">{t(presentation.scheduleKey)}</p>}
            <dl className="vta-prelisting-facts">
              {presentation?.showDate && <div><dt>{t('listing.scheduledAt')}</dt><dd>{startsAt}</dd></div>}
              <div><dt>{t('listing.initialPrice')}</dt><dd>{asset.symbol === 'AITH' ? asset.initialPrice.toFixed(6) : formatTestPrice(asset.initialPrice)} {asset.quote}</dd></div>
            </dl>
          </>
        ) : <p className="vta-prelisting-when" role={loaded || error ? 'alert' : 'status'}>
          {t(loaded || error ? 'listing.loadFailed' : 'trade.loading')}
        </p>}
      </div>
    </section>
  );
}
