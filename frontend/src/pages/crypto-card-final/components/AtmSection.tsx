import { useCardCopy } from '../useCardCopy';

export function AtmSection() {
  const { c, lang } = useCardCopy();
  const [title, accent] = c.cashTitle.split(/\s*[—,，、]\s*/, 2);

  return (
    <section id="atm" className="vc-atm-scene" lang={lang}>
      <div className="vc-payment-label vc-font-medium vc-uppercase vc-tracking-wide3">
        <span>{c.cashLabel}</span><span>02 / 07</span>
      </div>
      <img
        data-payment-scene="atm"
        src="/cards/crypto-card-final/voltex-atm-withdrawal.webp"
        alt={c.atmAlt}
        width="1671"
        height="941"
        loading="lazy"
        decoding="async"
      />
      <div className="vc-atm-copy">
        <h2 aria-label={c.cashTitle}>{title}{accent && <em>{accent}</em>}</h2>
        <p>{c.cashLead}</p>
        <ol className="vc-atm-steps" aria-label={c.contactless}>
          <li>
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <rect x="4" y="12" width="56" height="40" rx="5" />
              <path d="M4 24h56M12 42h6m5 0h3" />
            </svg>
            VOLTEX Card
          </li>
          <li>
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <path d="M12 22a16 16 0 0 1 0 20M21 16a26 26 0 0 1 0 32M30 10a36 36 0 0 1 0 44M39 4a46 46 0 0 1 0 56" />
            </svg>
            {c.nfcReader}
          </li>
          <li>
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <rect x="8" y="5" width="48" height="40" rx="3" />
              <path d="M15 12h34v21H15zM17 40h30M22 40v19h20V40" />
              <circle cx="32" cy="49" r="3.5" />
            </svg>
            {c.atm}
          </li>
        </ol>
        <span className="vc-sr-only">{c.atmAction}</span>
      </div>
    </section>
  );
}
