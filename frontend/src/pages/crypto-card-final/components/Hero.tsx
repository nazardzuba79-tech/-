import { ArrowRightIcon, RefreshCw, ShoppingCart } from 'lucide-react';
import { heroFeatures } from '../data/heroFeatures';
import { useCardCopy } from '../useCardCopy';

function SubscriptionIcon() {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round">
    <rect x="2" y="7" width="44" height="34" rx="4" /><path d="m19 16 12 8-12 8z" />
  </svg>;
}

function CashIcon() {
  return <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
    <path d="M7 23H3V7h42v16h-4M11 16h26M12 16l-2 26h28l-2-26" />
    <path strokeWidth="2.6" d="M28 24c-1-3-8-3-8 1 0 4 8 2 8 6 0 4-7 4-9 1m5-12v2m0 12v2" />
  </svg>;
}

const icons = [ShoppingCart, SubscriptionIcon, CashIcon, RefreshCw];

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
