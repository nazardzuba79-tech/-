import type { ChartCandle } from '../testMarkets/testMarketService';

/** Deterministic, non-executable levels for the isolated training feed. */
export function trainingMarketSnapshot(pair: string, candles: readonly ChartCandle[], opening: number, asOf: number) {
  const cutoff = asOf - 86_400_000;
  const bars = candles.filter(c => c.time * 1000 >= cutoff && c.time * 1000 <= asOf);
  const last = candles.at(-1)?.close ?? opening;
  const first = bars[0]?.open ?? last;
  const high = bars.reduce((n, c) => Math.max(n, c.high), last);
  const low = bars.reduce((n, c) => Math.min(n, c.low), last);
  const volume = bars.reduce((n, c) => n + c.volume, 0);
  const quoteVolume = bars.reduce((n, c) => n + c.volume * (c.open + c.close) / 2, 0);
  let seed = 2166136261;
  for (const ch of pair) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const tick = Math.floor(asOf / 10_000);
  const random = (i: number) => {
    let x = (seed ^ Math.imul(tick + 1, 2654435761) ^ Math.imul(i + 1, 1597334677)) >>> 0;
    x ^= x >>> 16; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13;
    return (x >>> 0) / 4294967296;
  };
  const spread = last * (0.0008 + random(0) * 0.0024);
  const scale = Math.max(1, quoteVolume / 86400);
  const level = (i: number, side: number) => {
    const price = last + side * (spread / 2 + last * 0.0006 * i);
    const notional = scale * (12 + 55 * random(2 + i * 2 + (side > 0 ? 1 : 0))) * (1 + i / 12);
    return { price: Number(price.toPrecision(12)).toString(), quantity: Number((notional / price).toPrecision(10)).toString() };
  };
  return {
    asOf, stats: { lastPrice: last, changePercent: (last / first - 1) * 100, high24h: high, low24h: low, volume24h: volume, quoteVolume24h: quoteVolume },
    bids: Array.from({ length: 20 }, (_, i) => level(i, -1)),
    asks: Array.from({ length: 20 }, (_, i) => level(i, 1)),
  };
}
