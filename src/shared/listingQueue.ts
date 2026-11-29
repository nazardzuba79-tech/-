import { z } from 'zod';

export const QUEUE_INTERVAL = 480 * 60 * 60 * 1000;
export const QUEUE_ANCHOR = Date.UTC(2026, 10, 30, 13);
export const slotId = z.string().regex(/^LQ-(0[1-9]|1[0-9]|20)$/);
const ref = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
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
  z.object({ action: z.literal('assign'), revision, slot: slotId, market: ref }).strict(),
  z.object({ action: z.literal('clear'), revision, slot: slotId }).strict(),
  ...(['approve', 'enable', 'pause', 'reconcile'] as const).map((action) =>
    z.object({ action: z.literal(action), revision }).strict(),
  ),
]);
export type QueueCommand = z.infer<typeof queueCommand>;
export const reviewChecks = [
  'identity',
  'network',
  'issuer',
  'rights',
  'quotes',
  'liquidity',
  'security',
  'custody',
  'tradingParameters',
  'disclosure',
] as const;
// Each reference resolves to an immutable review item held by the trusted market authority.
const evidence = z
  .object(
    Object.fromEntries(reviewChecks.map((k) => [k, ref])) as Record<
      (typeof reviewChecks)[number],
      typeof ref
    >,
  )
  .strict();
export const reviewedMarket = z.object({
  market: ref,
  pair: z.string().regex(/^[A-Z0-9]{2,16}\/[A-Z0-9]{2,16}$/),
  review: ref,
  authorityTime: date,
  checkedAt: date,
  expiresAt: date,
  approvedBy: ref,
  kind: z.literal('REAL'),
  approved: z.literal(true),
  ready: z.literal(true),
  existsOnVoltex: z.literal(false),
  evidence,
});
export type ReviewedMarket = z.infer<typeof reviewedMarket>;
export const activationReceipt = z.object({
  key: slotId,
  market: ref,
  pair: reviewedMarket.shape.pair,
  review: ref,
  status: z.literal('ACTIVE'),
  startedAt: date,
});
// Only the admitting authority can certify that an expired intent can never commit.
export const noStartReceipt = activationReceipt.omit({ status: true, startedAt: true }).extend({
  status: z.literal('NOT_STARTED'),
  finalThrough: date,
  authorityTime: date,
});
export type SlotStatus = 'UNASSIGNED' | 'READY' | 'STARTING' | 'UNCERTAIN' | 'ACTIVE';
export interface QueueSlot {
  id: string;
  at: number;
  market: string | null;
  candidate?: string | null;
  pair: string | null;
  review: string | null;
  validUntil: number | null;
  status: SlotStatus;
  startedAt: number | null;
  reason: string | null;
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
    slots: Array.from({ length: 20 }, (_, i) => ({
      id: 'LQ-' + String(i + 1).padStart(2, '0'),
      at: anchor + (i + 1) * QUEUE_INTERVAL,
      market: null,
      pair: null,
      review: null,
      validUntil: null,
      status: 'UNASSIGNED',
      startedAt: null,
      reason: null,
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
    queue.slots.slice(i).some((s) => ['STARTING', 'UNCERTAIN', 'ACTIVE'].includes(s.status))
  )
    throw new QueueError('INVALID_FUTURE_SLOT');
  const previous = queue.slots[i - 1];
  if (previous && at < (previous.startedAt ?? previous.at) + QUEUE_INTERVAL)
    throw new QueueError('INTERVAL_TOO_SHORT');
  return queue.slots.map((s, j) => (j < i ? s.at : at + (j - i) * QUEUE_INTERVAL));
}
