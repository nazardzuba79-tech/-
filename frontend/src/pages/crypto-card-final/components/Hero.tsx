import { ArrowRightIcon, RefreshCw } from 'lucide-react';
import { heroFeatures } from '../data/heroFeatures';
import { useCardCopy } from '../useCardCopy';

function CartIcon() {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 7h5l5 22a4 4 0 0 0 4 3h17a4 4 0 0 0 4-3l4-15H11" />
    <path d="M19 23h15" strokeWidth="2.5" />
    <circle cx="18" cy="40" r="2.7" fill="currentColor" stroke="none" />
    <circle cx="35" cy="40" r="2.7" fill="currentColor" stroke="none" />
  </svg>;
}

function SubscriptionIcon() {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <rect x="4" y="7" width="40" height="29" rx="6" />
    <path d="M20 15.5v12l10-6z" fill="currentColor" strokeWidth="2" />
    <path d="M15 42h18" />
  </svg>;
}

function CashIcon() {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <path d="M6 23a2 2 0 0 1-2-2V9a3 3 0 0 1 3-3h34a3 3 0 0 1 3 3v12a2 2 0 0 1-2 2M10 14h28" />
    <path d="M13 14v25a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3V14" />
    <path strokeWidth="2.5" d="M28 23.5c-2-2.6-8-2.1-8 1.3 0 4.4 8 1.8 8 6.2 0 3.7-6 4.1-8.5 1.4M24 20v2m0 12v2" />
  </svg>;
}

function ExchangeIcon() {
  return <RefreshCw strokeWidth={1.55} />;
}

const icons = [CartIcon, SubscriptionIcon, CashIcon, ExchangeIcon];

export function Hero() {
  const { c, lang } = useCardCopy('hero');
  const { highlight, items } = heroFeatures[lang];
  const [start, end] = c.heroTitle.split(highlight);

  return <section id="top" className="vc-card-hero">
    <div className="vc-card-hero-layout">
      <div className="vc-card-intro">
        <p className="vc-card-kicker">VOLTEX CRYPTO CARD</p>
        <h1>{end === undefined ? c.heroTitle : <>{start}<span>{highlight}</span>{end}</>}</h1>
        <p className="vc-card-lead">{c.heroLead}</p>
      </div>
      <img className="vc-card-hero-artwork" alt="" width="890" height="776"
        src="/cards/crypto-card-final/voltex-watch-globe.png" />
      <ul className="vc-card-features">
        {items.map(([title, detail], index) => {
          const Icon = icons[index];
          return <li key={title}>
            <span aria-hidden="true"><Icon /></span>
            <h2>{title}</h2>
            <p>{detail}</p>
          </li>;
        })}
      </ul>
      <div className="vc-card-actions">
        <a href="#apply">{c.getCard}<ArrowRightIcon aria-hidden="true" /></a>
        <a href="#possibilities">{c.learnMore}<ArrowRightIcon aria-hidden="true" /></a>
      </div>
    </div>
  </section>;
}
