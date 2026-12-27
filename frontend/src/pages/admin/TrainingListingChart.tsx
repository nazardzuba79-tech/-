import { trainingPairLabel, TRAINING_QUOTE_LABEL } from '../../lib/trainingListingLabel';
import { useEffect, useRef, useState } from 'react';
import { adminListingsApi, type ListingQueueSlot, type ListingPreview } from './adminListingsApi';
import { ListingCandlePreview } from './ListingCandlePreview';

export function TrainingListingChart({ slot, view = 'preview' }: { slot: ListingQueueSlot; view?: 'preview' | 'session' }) {
  const [interval, setInterval] = useState('4h');
  const [result, setResult] = useState<{ interval: string; candles: ListingPreview['candles'] }>();
  const [error, setError] = useState('');
  // A refreshed queue snapshot advances a running session. Preview remains fixed.
  const liveSlot = view === 'session' && slot.startedAt !== null ? slot : null;
  useEffect(() => {
    const ctrl = new AbortController();
    setError('');
    adminListingsApi
      .trainingChart(slot.id, interval, ctrl.signal, view)
      .then((value) => {
        if (!ctrl.signal.aborted) setResult(value);
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setError(e.message);
      });
    return () => ctrl.abort();
  }, [slot.id, slot.at, slot.startedAt, interval, view, liveSlot]);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resize = () => setWidth(Math.max(200, Math.min(1080, Math.floor(el.clientWidth) - 2)));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const cfg = slot.training;
  const bars = result?.interval === interval ? result.candles : [];
  const step = (width - (width < 480 ? 72 : 100) - 20) / Math.max(1, bars.length),
    maxVolume = Math.max(1, ...bars.map((b) => b.volume));
  return (
    <section className="training-chart" aria-label="График тренировочного листинга">
      <header>
        <img src={cfg.logo} width="50" height="50" alt="" />
        <div>
          <h3>{cfg.name}</h3>
          <span>
            {trainingPairLabel(slot.pair)} · {cfg.regime} · {cfg.title}
          </span>
        </div>
      </header>
      <p>
        Начальная цена {cfg.initialPrice} {TRAINING_QUOTE_LABEL} · {cfg.hours} ч{view === 'preview' && ' · Синтетические OHLCV'}
      </p>
      <div className="listing-queue-actions" aria-label="Интервал свечей">
        {['1m', '5m', '15m', '1h', '4h', '1d'].map((tf) => (
          <button key={tf} type="button" aria-pressed={interval === tf} onClick={() => setInterval(tf)}>
            {tf}
          </button>
        ))}
      </div>
      <div ref={box} className="training-chart-plot">
        {error ? (
          <p role="alert">{error}</p>
        ) : result?.interval === interval ? (
          <div data-training-series={slot.id + '-' + interval}>
            {view === 'session' && slot.startedAt !== null && !bars.length
              ? <p className="listing-muted">Ожидание первой закрытой свечи.</p>
              : <ListingCandlePreview candles={result.candles} viewportWidth={width} />}
            <small>Объём</small>
            <svg width={width} height="44" role="img" aria-label="Объём по свечам">
              {bars.map((bar, i) => (
                <rect
                  key={bar.time}
                  x={20 + i * step}
                  y={42 - (38 * bar.volume) / maxVolume}
                  width={Math.max(0.5, step * 0.75)}
                  height={(38 * bar.volume) / maxVolume}
                  fill={bar.close >= bar.open ? '#237960' : '#b74d63'}
                >
                  <title>{bar.volume}</title>
                </rect>
              ))}
            </svg>
          </div>
        ) : (
          <p role="status">Загрузка свечей…</p>
        )}
      </div>
      {view === 'preview' && <small>Seed: {cfg.seed}</small>}
    </section>
  );
}
