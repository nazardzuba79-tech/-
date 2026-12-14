import { useCardCopy } from '../useCardCopy';

export function PaymentSection() {
  const { c, lang } = useCardCopy();
  return (
    <section id="possibilities" className="vc-bg-voltex-cream vc-text-voltex-creamText">
      <div className="vc-px-5 vc-pt-24 vc-pb-14 sm:vc-px-8 lg:vc-px-12 lg:vc-pt-36">
        <div className="vc-mx-auto vc-grid vc-max-w-[1344px] vc-gap-8 vc-border-b vc-border-black/20 vc-pb-10 lg:vc-grid-cols-[1fr_0.45fr] lg:vc-items-end">
          <h2 className="vc-max-w-4xl vc-text-[clamp(3rem,6vw,6.8rem)] vc-font-medium vc-leading-[0.94] vc-tracking-[-0.065em]">{c.paymentTitle}</h2>
        </div>
      </div>
      <div className="vc-payment-scene" lang={lang}>
        <img
          data-payment-scene="pos"
          src="/cards/crypto-card-final/voltex-payment-terminal.webp"
          alt={c.paymentAlt}
          width="1670"
          height="941"
          loading="lazy"
          decoding="async"
        />
        <div className="vc-payment-label vc-font-medium vc-uppercase vc-tracking-wide3">
          <span>{c.paymentLabel}</span><span>01 / 07</span>
        </div>
        <div className="vc-payment-caption">
          <div className="vc-font-semibold vc-uppercase vc-tracking-wide3 vc-text-voltex-goldLight">{c.cashback}</div>
          <div className="vc-payment-amount vc-font-display">{c.cashbackUpTo}</div>
        </div>
      </div>
    </section>
  );
}
