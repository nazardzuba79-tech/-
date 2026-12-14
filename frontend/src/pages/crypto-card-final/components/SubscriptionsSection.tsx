import { useEffect, useRef, useState } from 'react';
import { SiAppstore } from '@icons-pack/react-simple-icons';
import { BrandMark } from './BrandMarks';
import { useCardCopy } from '../useCardCopy';

const labels = {
  ru: ['Подписки', 'Приостановить анимацию', 'Воспроизвести анимацию'],
  en: ['Subscriptions', 'Pause animation', 'Play animation'],
  es: ['Suscripciones', 'Pausar animación', 'Reproducir animación'],
  zh: ['订阅', '暂停动画', '播放动画'],
  ja: ['サブスクリプション', 'アニメーションを一時停止', 'アニメーションを再生'],
  ko: ['구독', '애니메이션 일시 정지', '애니메이션 재생'],
  hi: ['सदस्यताएँ', 'एनीमेशन रोकें', 'एनीमेशन चलाएँ'],
};

function Titanium() {
  return (
    <span className="vc-sub-card" aria-hidden="true">
      <span className="vc-sub-face">
        <img src="/cards/crypto-card-final/voltex-titanium-final.webp" alt="" loading="lazy" decoding="async" />
      </span>
      <span className="vc-sub-face vc-sub-back">
        <span className="vc-sub-stripe" />
        <span className="vc-sub-signature" />
        <span className="vc-sub-brand">VO<b>L</b>TEX</span>
        <i />
      </span>
    </span>
  );
}

export function SubscriptionsSection() {
  const { c, lang } = useCardCopy();
  const section = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(true);
  const [label, pause, play] = labels[lang];
  const [lead, tail] = c.subscriptionsTitle.split('100%');
  const split = tail.search(/ (?:на |on |en )/);
  const running = visible && !paused;

  useEffect(() => {
    const node = section.current!;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPaused(preference.matches);
    update();
    preference.addEventListener('change', update);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(node);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', update);
    };
  }, []);

  return (
    <section ref={section} id="subscriptions" className="vc-sub" lang={lang}
      data-running={running} aria-labelledby="vc-sub-title">
      <div className="vc-sub-top">
        <svg className="vc-sub-silk" viewBox="0 0 1600 235" preserveAspectRatio="none" aria-hidden="true">
          {Array.from({ length: 38 }, (_, i) => (
            <path key={i} d={`M490 ${310 + i * 2} C850 ${224 - i * 6} 965 ${-100 + i * 10} 1275 ${136 + i * 3} S1640 ${-40 - i * 2} 1740 -50`} />
          ))}
        </svg>
        <div className="vc-sub-index"><span>{label}</span><span>03 / 07</span></div>
        <h2 id="vc-sub-title" aria-label={c.subscriptionsTitle}>
          {lead}<strong>100%</strong>{split < 0 ? tail : tail.slice(0, split)}
          {split >= 0 && <em>{tail.slice(split)}</em>}
        </h2>
        <button type="button" className="vc-sub-display" aria-label={paused ? play : pause}
          onClick={() => setPaused(value => !value)}>
          <Titanium />
        </button>
      </div>
      <div className="vc-sub-scenes">
        <article className="vc-sub-work">
          <div className="vc-sub-desk">
            <img src="/cards/crypto-card-final/voltex-sub-desk.webp" alt={c.workAlt} loading="lazy" decoding="async" />
            <img className="vc-sub-editor" alt="" decoding="async" loading="lazy"
              src={running ? "/cards/crypto-card-final/voltex-sub-editor.gif" : "/cards/crypto-card-final/voltex-sub-editor.webp"} />
          </div>
          <div className="vc-sub-caption">
            <h3>{c.workLabel}</h3>
            <div>
              <span><BrandMark mark="chatgpt" iconClassName="vc-text-white" />ChatGPT</span>
              <span><BrandMark mark="claude" iconClassName="vc-sub-claude" />Claude</span>
            </div>
          </div>
        </article>
        <article className="vc-sub-cinema">
          <div className="vc-sub-frame">
            <img src="/cards/crypto-card-final/voltex-sub-cinema.webp" alt={c.entertainmentAlt} loading="lazy" decoding="async" />
            {running && <img className="vc-sub-screen" src="/cards/crypto-card-final/voltex-sub-cinema.gif" alt="" decoding="async" />}
          </div>
          <div className="vc-sub-caption">
            <h3>{c.entertainmentLabel}</h3>
            <div>
              <span><BrandMark mark="netflix" iconClassName="vc-sub-netflix" />Netflix</span>
              <span><SiAppstore aria-hidden="true" className="vc-sub-app" />App Store</span>
            </div>
          </div>
        </article>
        <article className="vc-sub-markets">
          <div className="vc-sub-frame">
            <img src="/cards/crypto-card-final/voltex-sub-markets.webp" alt={c.marketsAlt} loading="lazy" decoding="async" />
            {running && <img className="vc-sub-screen" src="/cards/crypto-card-final/voltex-sub-markets.gif" alt="" decoding="async" />}
          </div>
          <div className="vc-sub-caption">
            <h3>{c.marketsLabel}</h3>
            <div>
              <span><BrandMark mark="tradingview" iconClassName="vc-text-white" />TradingView</span>
              <span><b aria-hidden="true">B</b>Bloomberg</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
