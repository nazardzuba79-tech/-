import { trainingAsset, trainingListings, type TrainingInterval } from '../../shared/trainingListings';
import type { trainingStressParameters } from '../../shared/trainingStress';
import { trainingStressMinutes } from './trainingStressCandles';
import type { ChartCandle } from '../testMarkets/testMarketService';
import {
  MINUTE_MS,
  SIM_INTERVALS,
  TestMarketSimulation,
} from '../testMarkets/testMarketSimulation';

// Separate from the live market cache. A preview cannot evict a trading pair.
const episodes = new Map<string, TestMarketSimulation>();
const DAY_MS = 24 * 60 * MINUTE_MS;

const snapshotBars = new Map<string, { minute: number; bars: ReturnType<typeof trainingCandles> }>();

type TrainingStress = ReturnType<typeof trainingStressParameters>;

function* modeledMinutes(asset: ReturnType<typeof trainingAsset>, from: number, cutoff: number, exactOpening = false) {
  if (from >= cutoff) return;
  const key = [asset.originalRegime.version, asset.seed, asset.listingAt, asset.initialPrice].join(':');
  let simulation = episodes.get(key);
  if (!simulation) {
    simulation = new TestMarketSimulation(asset);
    episodes.set(key, simulation);
    if (episodes.size > 4) episodes.delete(episodes.keys().next().value!);
  }
  // Keep long chart windows bounded in memory and avoid returning the forming minute.
  for (let start = from; start < cutoff; start += DAY_MS) {
    const end = Math.min(cutoff, start + DAY_MS);
    for (const candle of simulation.candles1m(end, start)) {
      if (candle.openTime >= end) break;
      if (exactOpening && candle.openTime === asset.listingAt && candle.open !== asset.initialPrice) {
        const open = asset.initialPrice;
        yield { ...candle, open, high: Math.max(open, candle.high), low: Math.min(open, candle.low) };
      } else {
        yield candle;
      }
    }
  }
}

/** Share the completed minute window across readers. */
export function trainingSnapshotCandles(slot: string, start: number, asOf: number, stress?: TrainingStress) {
  const key = slot + ':' + start + (stress ? ':' + stress.days + ':' + stress.growth : '');
  const minute = Math.floor((asOf - start % MINUTE_MS) / MINUTE_MS);
  const cached = snapshotBars.get(key);
  if (cached?.minute === minute) return cached.bars;
  const bars = trainingCandles(slot, start, asOf, '1m', 1440, stress);
  snapshotBars.set(key, { minute, bars });
  if (snapshotBars.size > 40) snapshotBars.delete(snapshotBars.keys().next().value!);
  return bars;
}

/** One minute series across phases. Keep the stress boundary visible until its UTC bucket closes. */
export function trainingCandles(
  slot: string,
  start: number,
  asOf: number,
  interval: TrainingInterval,
  limit = 160,
  stress?: TrainingStress,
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
  const hours = stress ? stress.days * 24 : listing.hours;
  const end = start + hours * 3600000;
  const cutoff = asOf < end ? bucket(asOf) : stress ? Math.max(end, bucket(asOf)) : end;
  if (cutoff <= start) return [];
  const from = Math.max(start, bucket(cutoff - 1) - (limit - 1) * size);
  const { seed, initialPrice } = listing;
  function* minutes() {
    if (!stress) {
      yield* modeledMinutes(trainingAsset(slot, start), from, cutoff);
      return;
    }
    const base = Number(initialPrice);
    if (from < end) {
      yield* trainingStressMinutes(seed, base, hours, stress.growth,
        start, from, Math.min(end, cutoff), slot === 'LQ-01');
    }
    if (cutoff > end) {
      yield* modeledMinutes({
        ...trainingAsset(slot, end),
        seed: seed + ':public-continuation-v1',
        initialPrice: base * (1 + stress.growth / 100),
      }, Math.max(from, end), cutoff, true);
    }
  }
  const bars: ChartCandle[] = [];
  for (const { openTime, open, high, low, close, volume } of minutes()) {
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
