import { trainingMarketSnapshot } from '../trainingMarketSnapshot';

const bars = [
  { time: 100, open: 10, high: 12, low: 9, close: 11, volume: 100 },
  { time: 160, open: 11, high: 14, low: 10, close: 13, volume: 200 },
];

describe('isolated training market snapshot', () => {
  it('derives the daily summary from the same candles', () => {
    const { stats } = trainingMarketSnapshot('MRVE/SIMUSDT', bars, 10, 170000);
    expect(stats).toEqual({ lastPrice: 13, changePercent: expect.closeTo(30), high24h: 14,
      low24h: 9, volume24h: 300, quoteVolume24h: 3450 });
  });
  it('builds deterministic, uncrossed levels around the last price', () => {
    const s = trainingMarketSnapshot('MRVE/SIMUSDT', bars, 10, 170000);
    expect(s).toEqual(trainingMarketSnapshot('MRVE/SIMUSDT', bars, 10, 170000));
    expect(s.bids).toHaveLength(20);
    expect(s.asks).toHaveLength(20);
    expect(Number(s.bids[0].price)).toBeLessThan(13);
    expect(Number(s.asks[0].price)).toBeGreaterThan(13);
    expect(s.bids.every((l,i) => Number(l.quantity) > 0 && (!i || Number(l.price) < Number(s.bids[i-1].price)))).toBe(true);
    expect(s.asks.every((l,i) => Number(l.quantity) > 0 && (!i || Number(l.price) > Number(s.asks[i-1].price)))).toBe(true);
    expect(trainingMarketSnapshot('MRVE/SIMUSDT', bars, 10, 180000).bids).not.toEqual(s.bids);
  });
  it('keeps the last known price after the daily window and handles opening', () => {
    expect(trainingMarketSnapshot('MRVE/SIMUSDT', bars, 10, 100000000).stats).toMatchObject({ lastPrice: 13, volume24h: 0, changePercent: 0 });
    expect(trainingMarketSnapshot('MRVE/SIMUSDT', [], 10, 100000).stats).toMatchObject({ lastPrice: 10, volume24h: 0, changePercent: 0 });
  });
});
