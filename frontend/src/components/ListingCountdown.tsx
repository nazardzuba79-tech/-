import { browserSetInterval, browserClearInterval } from '../lib/browserActivity';
import { useEffect, useState } from 'react';
import { useLanguage } from '../lib/i18n';
import { countdownParts } from '../lib/testMarkets';
import './TestMarketTerminal.css';

/** Server "now", ticking once a second while there is a countdown to draw. */
export function useServerNow(clockOffsetMs: number, active: boolean): number {
  const [now, setNow] = useState(() => Date.now() + clockOffsetMs);
  useEffect(() => {
    if (!active) return;
    setNow(Date.now() + clockOffsetMs);
    const timer = browserSetInterval(() => setNow(Date.now() + clockOffsetMs), 1000);
    return () => browserClearInterval(timer);
  }, [clockOffsetMs, active]);
  return now;
}

export function ListingCountdown({ left }: { left: number }) {
  const { t } = useLanguage();
  const parts = countdownParts(Number.isFinite(left) ? left : 0);
  const pad = (value: number) => String(value).padStart(2, '0');
  const cells: [number, string][] = [
    [parts.days, t('listing.days')], [parts.hours, t('listing.hours')], [parts.minutes, t('listing.minutes')], [parts.seconds, t('listing.seconds')],
  ];
  return <>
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
  </>;
}
