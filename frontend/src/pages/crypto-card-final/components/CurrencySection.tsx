import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cryptoCurrencies, fiatCurrencies, type CurrencyItem } from '../data/currencies';
import { cardBalanceYieldCopy } from '../data/cardBalanceYield';
import { CurrencyMark } from './CurrencyMarks';
import { VoltexCard } from './VoltexCard';
import { useCardCopy } from '../useCardCopy';

const CARD_INTERVAL = 3000;
const labels = {
  ru: ['Валюты', 'годовых', 'Предыдущая карта', 'Следующая карта', 'Приостановить анимацию', 'Возобновить анимацию'],
  en: ['Currencies', 'per year', 'Previous card', 'Next card', 'Pause animation', 'Resume animation'],
  es: ['Monedas', 'anual', 'Tarjeta anterior', 'Siguiente tarjeta', 'Pausar animación', 'Reanudar animación'],
  zh: ['币种', '年利率', '上一张卡', '下一张卡', '暂停动画', '继续动画'],
  ja: ['通貨', '年率', '前のカード', '次のカード', 'アニメーションを停止', 'アニメーションを再開'],
  ko: ['통화', '연간', '이전 카드', '다음 카드', '애니메이션 일시 정지', '애니메이션 재생'],
  hi: ['मुद्राएँ', 'वार्षिक', 'पिछला कार्ड', 'अगला कार्ड', 'एनीमेशन रोकें', 'एनीमेशन चलाएँ'],
};

// Start fiat on the left and crypto on the right. Advance both arcs on the same clock.
function buildArc(items: CurrencyItem[], side: 'left' | 'right') {
  return items.map((item, index) => {
    const sweep = (index / (items.length - 1) - .5) * (side === 'left' ? 141 : 132);
    const degrees = side === 'left' ? 180 - sweep : sweep;
    return { item, phase: -((degrees + 360) % 360) / 360, type: side === 'left' ? 'fiat' : 'crypto' } as const;
  });
}

const orbit = [...buildArc(fiatCurrencies, 'left'), ...buildArc(cryptoCurrencies, 'right')];

function Arrow() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </svg>;
}

export function CurrencySection() {
  const { c, lang } = useCardCopy();
  const yieldCopy = cardBalanceYieldCopy[lang];
  const [label, annual, previous, next, pause, resume] = labels[lang];
  const split = c.currencyTitle.search(/[—,，、]/) + 1;
  const lead = split ? c.currencyTitle.slice(0, split) : c.currencyTitle;
  const accent = split ? c.currencyTitle.slice(split).trim() : '';
  const note = yieldCopy.text.split(/[.。।]\s*/).filter(Boolean);
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(true);
  const [black, setBlack] = useState(true);
  const [highlight, setHighlight] = useState('');
  const running = visible && !paused;
  const changeCard = () => setBlack(value => !value);
  const current = orbit.find(({ item }) => item.code === highlight)?.item;

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(media.matches);
    update();
    media.addEventListener('change', update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(section.current!);
    return () => {
      observer.disconnect();
      media.removeEventListener('change', update);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => setBlack(!black), CARD_INTERVAL);
    return () => window.clearTimeout(timer);
  }, [running, black]);

  return (
    <section id="currencies" className="vc-fx" lang={lang} ref={section} data-moving={running}
      data-card={black ? 'black' : 'titanium'} aria-labelledby="vc-fx-title">
      <div className="vc-fx-header"><span>{label}</span><i /><span>04 <b>/</b> 07</span></div>
      <div className="vc-fx-copy">
        <h2 id="vc-fx-title" aria-label={c.currencyTitle}>{lead}{accent && <em>{accent}</em>}</h2>
      </div>
      <div className="vc-fx-art">
        <div className="vc-fx-globe" aria-hidden="true" />
        <svg className="vc-fx-routes" viewBox="0 0 960 800" fill="none" aria-hidden="true">
          <ellipse cx="480" cy="392" rx="332" ry="304" stroke="#e7b767" strokeWidth="1.25" />
          <g stroke="#f2bf76" strokeWidth=".7" opacity=".45">
            <ellipse cx="480" cy="392" rx="316" ry="285" />
            <ellipse cx="480" cy="392" rx="350" ry="322" strokeDasharray="1 8" strokeWidth="1.5" />
            <ellipse cx="480" cy="392" rx="397" ry="192" transform="rotate(-22 480 392)" />
          </g>
          <ellipse className="vc-fx-beam" cx="480" cy="392" rx="332" ry="304" stroke="#fff0c2"
            strokeWidth="2.35" strokeLinecap="round" strokeDasharray="58 940" />
        </svg>
        <div className="vc-fx-orbit" role="group" aria-label={label}>
          {orbit.map(({ item, phase, type }) => (
            <div className="vc-fx-arm" key={item.code} style={{ '--phase': phase } as CSSProperties}>
              <button className="vc-fx-node" type="button" data-code={item.code} data-active={highlight === item.code}
                aria-label={item.code + ' · ' + (item.nameKey ? c[item.nameKey] : item.name)}
                onPointerEnter={() => setHighlight(item.code)} onPointerLeave={() => setHighlight('')}
                onFocus={() => setHighlight(item.code)} onBlur={() => setHighlight('')}
                onClick={() => setHighlight(item.code)}>
                <span className="vc-fx-coin"><CurrencyMark code={item.code} type={type} className="vc-fx-icon" /></span>
                <span className="vc-fx-code">{item.code}</span>
              </button>
            </div>
          ))}
        </div>
        <div className="vc-fx-floating">
          <button type="button" className="vc-fx-stack" onClick={changeCard} aria-label={next}>
            <span className="vc-fx-slab vc-fx-black" aria-hidden={!black}><VoltexCard /></span>
            <span className="vc-fx-slab vc-fx-silver" aria-hidden={black}><VoltexCard tone="titanium" compact /></span>
          </button>
        </div>
        {current && <span className="vc-fx-hint">{current.nameKey ? c[current.nameKey] : current.name}</span>}
        <div className="vc-fx-switch">
          <button type="button" className="vc-fx-prev" aria-label={previous} onClick={changeCard}><Arrow /></button>
          <button type="button" className="vc-fx-toggle" aria-label={paused ? resume : pause}
            title={paused ? resume : pause} onClick={() => setPaused(value => !value)}>
            {black ? 'Black Signature' : 'Titanium'}
          </button>
          <button type="button" className="vc-fx-next" aria-label={next} onClick={changeCard}><Arrow /></button>
        </div>
      </div>
      <div className="vc-fx-yield" title={yieldCopy.text}>
        <h3>{yieldCopy.title}</h3>
        <div className="vc-fx-rates">
          <div data-active={highlight === 'USDT'} onPointerEnter={() => setHighlight('USDT')} onPointerLeave={() => setHighlight('')}>
            <CurrencyMark code="USDT" type="crypto" className="vc-fx-icon" />
            <strong>12% <span>USDT</span></strong><span>{annual}</span>
          </div>
          <div data-active={highlight === 'EUR'} onPointerEnter={() => setHighlight('EUR')} onPointerLeave={() => setHighlight('')}>
            <CurrencyMark code="EUR" type="fiat" className="vc-fx-icon" />
            <strong>9% <span>EUR</span></strong><span>{annual}</span>
          </div>
        </div>
        <p>{note.length > 1 ? note[1] + yieldCopy.text.slice(-1) : yieldCopy.text}</p>
      </div>
    </section>
  );
}
