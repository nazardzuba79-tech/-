import { cardProducts } from '../data/products';
import { useCardCopy } from '../useCardCopy';
import { CARD_MASTER } from './VoltexCard';

export function CardChoiceSection() {
  const { c } = useCardCopy();
  const [intro, ending] = c.cardsTitle.replace(/[.。]$/, '').split('VOLTEX Card');
  return (
    <section id="cards" className="vc-comparison">
      <div className="vc-comparison-inner">
        <div className="vc-comparison-title">
          <h2>{intro}<span>VOLTEX Card</span>{ending}</h2>
          <a href="#fees">
            {c.feesLabel}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
              <path d="M12 4v16m-7-7 7 7 7-7" />
            </svg>
          </a>
        </div>
        <div className="vc-comparison-pair">
          {cardProducts.map(card => (
            <article key={card.id} data-card-product={card.id}>
              <div className="vc-comparison-photo">
                <figure>
                  <img src={CARD_MASTER[card.tone]} alt={card.name} loading="lazy" decoding="async" />
                </figure>
              </div>
              <div className="vc-comparison-specs">
                <h3>{card.name.replace(/^VOLTEX /, '')} <span>{card.network}</span></h3>
                <dl>
                  <div><dt>{c.tierCashback}</dt><dd>{c.upTo} {card.cashback}</dd></div>
                  <div><dt>{c.monthlyLimitLabel}</dt><dd>{card.monthlyLimit}</dd></div>
                </dl>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
