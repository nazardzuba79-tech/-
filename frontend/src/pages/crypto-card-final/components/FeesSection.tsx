import { useCardCopy } from '../useCardCopy';

export function FeesSection() {
  const { c } = useCardCopy();
  const fees = [
    // Keep these simple line icons local to the Card page.
    [<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>, c.issuanceServicing, c.freeBoth],
    [<path d="M3 7h18v12q0 2-2 2H5q-2 0-2-2V7l3-4h12l3 4M8 10a4 4 0 0 0 8 0" />, c.purchases, c.voltexFeeZero],
    [<><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M5 12h.1M19 12h-.1" /></>, c.cashWithdrawals, c.withdrawalFee],
    [<path d="M3 7h18l-4-4M21 17H3l4 4" />, c.currencyConversion, c.voltexMarkupZero],
    [<><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M10 8v8l6-4z" /></>, c.subscriptionCompensation, c.subscriptionCompensationValue],
  ] as const;

  return (
    <section id="fees" className="vc-comparison">
      <div className="vc-comparison-inner vc-comparison-fees">
        <div>
          <p>{c.bothCards}</p>
          <h2>{c.feesTitle} <span>{c.feesAccent}</span></h2>
        </div>
        <div>
          <dl>
            {fees.map(([icon, label, value]) => (
              <div key={label}>
                <dt>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{icon}</svg>
                  {label}
                </dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <small>{c.feesNote}</small>
        </div>
      </div>
    </section>
  );
}
