import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type RequestHandler } from 'express';
import { resolve } from 'node:path';
import { z } from 'zod';
import { trainingMarketSnapshot } from '../../services/listings/trainingMarketSnapshot';
import { trainingCandles, trainingSnapshotCandles } from '../../services/listings/trainingCandles';
import { slotId, type QueueSlot } from '../../shared/listingQueue';
import { TRAINING_INTERVALS, trainingListings } from '../../shared/trainingListings';
import { trainingStressParameters } from '../../shared/trainingStress';

const UPCOMING_WINDOW_MS = 10 * 24 * 60 * 60 * 1000;

/** Customer projection only. Never mutate the schedule shared with the owner and bots. */
export function visibleTrainingSlots(slots: readonly QueueSlot[], now: number) {
  let next: QueueSlot | undefined;
  for (const slot of slots) {
    if (slot.status !== 'READY' || slot.startedAt !== null || !Number.isSafeInteger(slot.at)) continue;
    const remaining = slot.at - now;
    if (remaining > 0 && remaining < UPCOMING_WINDOW_MS && (!next || slot.at < next.at)) next = slot;
  }
  return slots.filter(slot => slot === next ||
    (slot.status === 'ACTIVE' && slot.startedAt === slot.at && Number.isSafeInteger(slot.at) && slot.at <= now));
}

const query = z.object({
  interval: z.enum(TRAINING_INTERVALS).default('1m'),
  limit: z.string().regex(/^[1-9]\d{0,3}$/).default('160').transform(Number).refine(n => n <= 1000),
  snapshot: z.literal('1').optional(),
  beforeMs: z.string().regex(/^[1-9]\d{0,12}$/).transform(Number).optional(),
}).strict();
const queueState = z.object({
  slots: z.array(z.object({
    id: slotId, status: z.enum(['READY', 'ACTIVE']), startedAt: z.number().int().positive().safe().nullable(),
  })),
});
const digest = (key: string) => createHash('sha256').update(key).digest();

type ReplayReader = { read(queue: unknown, slot: string, interval: string, limit: number, asOf: number): unknown };
type StartReplay = (queue: () => Promise<unknown>, clock: () => number) => ReplayReader;

/** Only the private reader can opt in to a local replay. No queue command transport. */
export function listingTrainingFeed(readQueue: () => Promise<unknown>, clock: () => number,
  startReplay?: StartReplay,
): Router {
  return trainingBotRoutes(trainingSessionReader(readQueue, clock, startReplay));
}

export function trainingBotRoutes(read: RequestHandler): Router {
  const router = Router();
  router.get('/:slot/market-data', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const key = process.env.LISTING_TRAINING_READER_TOKEN;
    if (process.env.LISTING_QUEUE_TRAINING !== 'isolated' || !key || key.length < 32)
      return res.sendStatus(404);
    const bearer = (req.get('Authorization') ?? '').match(/^Bearer ([^\s]+)$/);
    if (!bearer || !timingSafeEqual(digest(bearer[1]), digest(key)))
      return res.sendStatus(401);

    next();
  }, read);
  return router;
}

/** Shared session data only. Callers authenticate before invoking this handler. */
export function trainingSessionReader(readQueue: () => Promise<unknown>, clock: () => number,
  startReplay: StartReplay = (queue, now) => require(resolve(__dirname, '../../../scripts/history20/queue-replay.cjs')).startQueueReplay(queue, now),
): RequestHandler {
  const requested = Boolean(process.env.HISTORY20_QUEUE_REPLAY_DIR);
  const replay = requested && process.env.NODE_ENV !== 'production' && process.env.LISTING_QUEUE_TRAINING === 'isolated'
    ? startReplay(readQueue, clock) : null;
  return async (req, res) => {
    const listing = trainingListings.find(item => item.slot === req.params.slot);
    if (!listing) return res.sendStatus(404);
    const params = query.safeParse(req.query);
    const now = clock();
    if (!params.success || (params.data.beforeMs ?? now) > now)
      return res.status(400).json({ error: 'INVALID_TRAINING_QUERY' });

    try {
      if (requested && !replay) return res.status(503).json({ error: 'TRAINING_STATE_UNAVAILABLE' });
      const receipt = await readQueue();
      const publicStress = res.locals.trainingTerminal === true && !replay ? trainingStressParameters(listing.seed) : undefined;
      if (res.locals.trainingTerminal) {
        const { slots } = receipt as { slots: QueueSlot[] };
        const row = slots.find(s => s.id === listing.slot);
        if (!res.locals.queueOwner && !visibleTrainingSlots(slots, now).some(s => s.id === listing.slot))
          return res.sendStatus(404);
        if (!row || row.status !== 'ACTIVE' || row.startedAt !== row.at || !Number.isSafeInteger(row.at) || row.at > now)
          return res.status(409).json({ error: 'TRAINING_NOT_STARTED' });
      }
      if (params.data.snapshot) {
        const asOf = params.data.beforeMs ?? now;
        const row = queueState.parse(receipt).slots.find(item => item.id === listing.slot);
        if (!row || row.startedAt === null || asOf < row.startedAt) return res.status(409).json({ error: 'TRAINING_NOT_STARTED' });
        const bars = replay
          ? (replay.read(receipt, listing.slot, '1m', 1440, asOf) as { candles: import('../../services/testMarkets/testMarketService').ChartCandle[] }).candles
          : trainingSnapshotCandles(listing.slot, row.startedAt, asOf, publicStress);
        return res.json({ slot: listing.slot, pair: listing.pair, tradable: false,
          source: replay ? 'HISTORY20_LONG_TERM_REPLAY' : 'SYNTHETIC_BOT_TRAINING',
          snapshot: trainingMarketSnapshot(listing.pair, bars, Number(listing.initialPrice), asOf) });
      }
      if (replay) {
        const asOf = params.data.beforeMs ?? now;
        const result = replay.read(receipt, listing.slot, params.data.interval, params.data.limit, asOf) as Record<string, unknown>;
        const row = queueState.parse(receipt).slots.find(item => item.id === listing.slot);
        if (params.data.interval === '1m' && params.data.beforeMs === undefined && row?.startedAt != null && asOf >= row.startedAt) {
          const window = replay.read(receipt, listing.slot, '1m', 1440, asOf) as { candles: import('../../services/testMarkets/testMarketService').ChartCandle[] };
          result.snapshot = trainingMarketSnapshot(listing.pair, window.candles, Number(listing.initialPrice), asOf);
        }
        return res.json(result);
      }
      const slot = queueState.parse(receipt).slots.find(item => item.id === listing.slot);
      if (!slot || (slot.status === 'ACTIVE') !== (slot.startedAt !== null))
        return res.status(503).json({ error: 'TRAINING_STATE_UNAVAILABLE' });
      const { interval, limit, beforeMs } = params.data;
      const asOf = beforeMs ?? now;
      const start = slot.startedAt;
      const meta = { slot: listing.slot, pair: listing.pair, interval, asOf, source: 'SYNTHETIC_BOT_TRAINING', tradable: false };
      if (start === null || asOf < start)
        return res.json({ ...meta, phase: 'pending', quote: null, candles: [], nextBeforeMs: null });

      const end = start + listing.hours * 3600000;
      const complete = !publicStress && asOf >= end;
      const cutoff = complete ? end : asOf;
      const candles = trainingCandles(listing.slot, start, cutoff, interval, limit, publicStress);
      const minute = interval === '1m' ? candles.at(-1) : trainingCandles(listing.slot, start, cutoff, '1m', 1, publicStress).at(-1);
      // Chart timestamps are whole seconds; the queue can also schedule millisecond-aligned starts.
      const offset = start % 1000;
      const quote = minute
        ? { price: minute.close, atMs: minute.time * 1000 + offset + 60000, basis: 'minute_close' }
        : { price: Number(listing.initialPrice), atMs: start, basis: 'opening_price' };
      const earliest = candles.length ? candles[0].time * 1000 + offset : start;
      return res.json({ ...meta, phase: complete ? 'complete' : 'running', quote, candles,
        ...(interval === '1m' && beforeMs === undefined ? {
          snapshot: trainingMarketSnapshot(listing.pair, trainingSnapshotCandles(listing.slot, start, asOf, publicStress), Number(listing.initialPrice), asOf)
        } : {}),
        nextBeforeMs: earliest > start ? earliest : null });
    } catch {
      return res.status(503).json({ error: 'TRAINING_STATE_UNAVAILABLE' });
    }
  };
}
