import { trainingAsset, trainingListings, type TrainingInterval } from '../../shared/trainingListings';
import { stressBatch } from '../../shared/trainingStress';
import type { ChartCandle } from '../testMarkets/testMarketService';
import {
  MINUTE_MS,
  SIM_INTERVALS,
  TestMarketSimulation,
} from '../testMarkets/testMarketSimulation';

// Separate from the live market cache. A preview cannot evict a trading pair.
const episodes = new Map<string, TestMarketSimulation>();

const snapshotBars = new Map<string, { minute: number; bars: ReturnType<typeof trainingCandles> }>();

export const mrvePublicStress = { hours: 5 * 24, growth: 10571 };

/** Share the completed minute window across readers. */
export function trainingSnapshotCandles(slot: string, start: number, asOf: number, publicStress = false) {
  const key = slot + ':' + start + ':' + publicStress;
  const minute = Math.floor((asOf - start % MINUTE_MS) / MINUTE_MS);
  const cached = snapshotBars.get(key);
  if (cached?.minute === minute) return cached.bars;
  const bars = trainingCandles(slot, start, asOf, '1m', 1440, publicStress);
  snapshotBars.set(key, { minute, bars });
  if (snapshotBars.size > 40) snapshotBars.delete(snapshotBars.keys().next().value!);
  return bars;
}

/** Completed bars only. The episode end closes its final partial UTC bucket. */
export function trainingCandles(
  slot: string,
  start: number,
  asOf: number,
  interval: TrainingInterval,
  limit = 160,
  publicStress = false,
) {
  const listing = trainingListings.find((item) => item.slot === slot);
  if (
    !listing ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(asOf) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 1440
  )
    throw new Error('Invalid training coordinates');
  const size = SIM_INTERVALS[interval],
    offset = start % MINUTE_MS;
  const bucket = (t: number) => Math.floor((t - offset) / size) * size + offset;
  const hours = publicStress ? mrvePublicStress.hours : listing.hours;
  const end = start + hours * 3600000;
  const cutoff = asOf >= end ? end : bucket(asOf);
  if (cutoff <= start) return [];
  const from = Math.max(start, bucket(cutoff - 1) - (limit - 1) * size);
  let minutes;
  if (publicStress) {
    minutes = stressBatch({ seed: listing.seed, growth: mrvePublicStress.growth },
      { start: start / 1000, base: Number(listing.initialPrice), length: hours * 60 },
      (from - start) / MINUTE_MS, (cutoff - from) / MINUTE_MS)
      // The stress scenario has modeled prices and no executed trades.
      .map((bar, i) => ({ ...bar, openTime: from + i * MINUTE_MS, volume: 0 }));
  } else {
    const key = listing.version + ':' + slot + ':' + start;
    let simulation = episodes.get(key);
    if (!simulation) {
      simulation = new TestMarketSimulation(trainingAsset(slot, start));
      episodes.set(key, simulation);
      if (episodes.size > 4) episodes.delete(episodes.keys().next().value!);
    }
    minutes = simulation.candles1m(cutoff, from).filter(bar => bar.openTime < cutoff);
  }
  const bars: ChartCandle[] = [];
  for (const { openTime, open, high, low, close, volume } of minutes) {
    const time = Math.floor(bucket(openTime) / 1000);
    const previous = bars[bars.length - 1];
    if (!previous || previous.time !== time) {
      bars.push({ time, open, high, low, close, volume });
      continue;
    }
    previous.high = Math.max(previous.high, high);
    previous.low = Math.min(previous.low, low);
    previous.close = close;
    previous.volume = Number((previous.volume + volume).toFixed(4));
  }
  return bars;
}
