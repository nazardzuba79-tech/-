import { API_BASE, getToken } from '../../lib/api';
import type { ChartCandleLoader } from '../../lib/chartTrading';
import { aggregateCandles } from '../../lib/chartTimeframes';
import type { Candle } from '../../lib/indicators';

export type TrainingSlot = {
  id: string; at: number; startedAt: number | null; status: 'READY' | 'ACTIVE';
  market: string; pair: string; training: { logo: string; name: string; initialPrice: string };
};
export type TrainingSnapshot = {
  asOf: number;
  stats: { lastPrice: number; changePercent: number; high24h: number; low24h: number; volume24h: number; quoteVolume24h: number };
  bids: { price: string; quantity: string }[];
  asks: { price: string; quantity: string }[];
};
export type TrainingQueue = { slots: TrainingSlot[]; enabled: boolean; serverTime: number; tradable: false };

export class TrainingReadError extends Error {
  constructor(readonly status: number) { super('Training session unavailable'); }
}

async function read(path: string, signal?: AbortSignal) {
  const token = getToken();
  if (!token) throw new TrainingReadError(401);
  const timeout = AbortSignal.timeout(20_000);
  const response = await fetch(API_BASE + '/training/listings' + path, {
    cache: 'no-store', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Authorization: 'Bearer ' + token },
  });
  if (response.status === 204) throw new TrainingReadError(204);
  if (!response.ok) throw new TrainingReadError(response.status);
  const data = await response.json();
  if (token !== getToken() || data?.tradable !== false) throw new TrainingReadError(403);
  return data;
}

export async function readTrainingSnapshot(id: string, pair: string, signal: AbortSignal): Promise<TrainingSnapshot> {
  const data = await read('/' + id + '/candles?snapshot=1', signal);
  const s = data.snapshot as TrainingSnapshot | undefined;
  if (data.slot !== id || data.pair !== pair ||
    !['SYNTHETIC_BOT_TRAINING', 'HISTORY20_LONG_TERM_REPLAY'].includes(data.source) ||
    !s || !Number.isSafeInteger(s.asOf) || !s.stats ||
    !Object.values(s.stats).every(Number.isFinite) || s.stats.lastPrice <= 0 ||
    !Array.isArray(s.bids) || !Array.isArray(s.asks) ||
    ![...s.bids, ...s.asks].every(l => Number(l.price) > 0 && Number(l.quantity) > 0))
    throw new TrainingReadError(502);
  return s;
}

export async function readTrainingQueue(signal: AbortSignal): Promise<TrainingQueue> {
  const queue: TrainingQueue = await read('', signal);
  if (!Number.isSafeInteger(queue.serverTime) || typeof queue.enabled !== 'boolean' ||
    !Array.isArray(queue.slots) || queue.slots.length > 20 ||
    !queue.slots.every((s, i) => typeof s?.id === 'string' && /^LQ-(0[1-9]|1[0-9]|20)$/.test(s.id) &&
      (i === 0 || queue.slots[i - 1].id < s.id) &&
      typeof s.market === 'string' && s.pair === s.market + '/SIMUSDT' && Number.isSafeInteger(s.at) &&
      (s.status === 'ACTIVE' || s.status === 'READY') && (s.startedAt === null || Number.isSafeInteger(s.startedAt)) &&
      typeof s.training?.name === 'string' && typeof s.training.logo === 'string' && typeof s.training.initialPrice === 'string'))
    throw new TrainingReadError(502);
  return queue;
}

export function hasStarted(slot: TrainingSlot, serverTime: number) {
  return slot.status === 'ACTIVE' && slot.startedAt === slot.at && slot.at <= serverTime;
}

export function trainingLoader(id: string, pair: string, at: number, onPrice: (price: number | null) => void): ChartCandleLoader {
  return async (symbol, interval, limit, signal) => {
    if (symbol !== pair) throw new TrainingReadError(404);
    const base = interval === '1w' ? '1d' : interval;
    const count = Math.min(1000, interval === '1w' ? limit * 7 : limit);
    const data = await read('/' + id + '/candles?interval=' + encodeURIComponent(base) + '&limit=' + count, signal);
    if (data.slot !== id || data.pair !== pair || data.interval !== base || !Number.isSafeInteger(data.asOf) ||
      !['SYNTHETIC_BOT_TRAINING', 'HISTORY20_LONG_TERM_REPLAY'].includes(data.source) ||
      !Array.isArray(data.candles) || !data.candles.every((c: Candle) =>
        [c.time, c.open, c.high, c.low, c.close, c.volume].every(Number.isFinite) &&
        c.time * 1000 <= data.asOf && c.low > 0 && c.low <= Math.min(c.open, c.close) &&
        c.high >= Math.max(c.open, c.close) && c.volume >= 0))
      throw new TrainingReadError(502);
    if (!signal?.aborted) onPrice(Number.isFinite(data.quote?.price) && data.quote.price > 0 ? data.quote.price : null);
    const candles = interval === '1w'
      ? aggregateCandles(data.candles, '1d', '1w', data.asOf / 1000, { historyStart: at / 1000 }).candles
      : data.candles;
    return { candles };
  };
}
