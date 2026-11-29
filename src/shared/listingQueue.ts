import { trainingListings } from './trainingListings';
import { z } from 'zod';

export const QUEUE_INTERVAL = 480 * 60 * 60 * 1000;
export const QUEUE_ANCHOR = Date.UTC(2026, 10, 30, 13);
export const slotId = z.string().regex(/^LQ-(0[1-9]|1[0-9]|20)$/);
const revision = z.number().int().nonnegative().safe();
const date = z
  .number()
  .int()
  .min(1)
  .max(Date.UTC(2100, 0, 1));
const schedule = { revision, slot: slotId, at: date };
export const queueCommand = z.discriminatedUnion('action', [
  z.object({ action: z.literal('suggest'), revision, slot: slotId }).strict(),
  z.object({ action: z.literal('preview'), ...schedule }).strict(),
  z.object({ action: z.literal('reschedule'), ...schedule }).strict(),
  ...(['approve', 'enable', 'pause'] as const).map((action) =>
    z.object({ action: z.literal(action), revision }).strict(),
  ),
]);
export type QueueCommand = z.infer<typeof queueCommand>;
export type SlotStatus = 'READY' | 'ACTIVE';
export interface QueueSlot {
  id: string;
  at: number;
  market: string;
  pair: string;
  status: SlotStatus;
  startedAt: number | null;
  reason: string | null;
  training: (typeof trainingListings)[number];
}
export interface ListingQueue {
  revision: number;
  approved: boolean;
  enabled: boolean;
  reason: string | null;
  slots: QueueSlot[];
}
export function initialQueue(anchor = QUEUE_ANCHOR): ListingQueue {
  return {
    revision: 0,
    approved: false,
    enabled: false,
    reason: null,
    slots: trainingListings.map((training, i) => ({
      id: training.slot,
      at: anchor + (i + 1) * QUEUE_INTERVAL,
      market: training.ticker,
      pair: training.pair,
      status: 'READY',
      startedAt: null,
      reason: null,
      training,
    })),
  };
}
export class QueueError extends Error {
  constructor(
    readonly code: string,
    readonly status = 409,
  ) {
    super(code);
  }
}
export function previewDates(queue: ListingQueue, id: string, at: number, now: number) {
  const i = queue.slots.findIndex((s) => s.id === id);
  if (
    i < 0 ||
    !Number.isSafeInteger(at) ||
    at + (queue.slots.length - i - 1) * QUEUE_INTERVAL > Date.UTC(2100, 0, 1) ||
    at <= now ||
    queue.slots.slice(i).some((s) => s.status === 'ACTIVE')
  )
    throw new QueueError('INVALID_FUTURE_SLOT');
  const previous = queue.slots[i - 1];
  if (previous && at < (previous.startedAt ?? previous.at) + QUEUE_INTERVAL)
    throw new QueueError('INTERVAL_TOO_SHORT');
  return queue.slots.map((s, j) => (j < i ? s.at : at + (j - i) * QUEUE_INTERVAL));
}
