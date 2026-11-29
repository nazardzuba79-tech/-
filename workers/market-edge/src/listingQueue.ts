import { trainingListings } from '../../../src/shared/trainingListings';
import {
  initialQueue,
  previewDates,
  QUEUE_INTERVAL,
  QueueError,
  type ListingQueue,
  type QueueCommand,
  type QueueSlot,
} from '../../../src/shared/listingQueue';

interface QueueTransaction {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  setAlarm(time: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
export interface QueueStorage {
  get<T>(key: string): Promise<T | undefined>;
  transaction<T>(fn: (tx: QueueTransaction) => Promise<T>): Promise<T>;
}
export interface QueueEnv {
  LISTING_QUEUE_TRAINING?: string;
}
const KEY = 'listing-queue:bot-training:v1';
const DISPATCH_WINDOW = 60_000;
const pending = (q: ListingQueue) => q.slots.find((s) => s.status !== 'ACTIVE');

// The durable queue owns timing and execution state. Display identity follows the
// catalogue by permanent slot ID, including for already-approved calendars.
async function readQueue(storage: Pick<QueueTransaction, 'get'>): Promise<ListingQueue> {
  const stored = await storage.get<ListingQueue>(KEY);
  if (!stored) return initialQueue();
  return {
    ...stored,
    slots: stored.slots.map(slot => {
      const brand = trainingListings.find(entry => entry.slot === slot.id);
      if (!brand) return slot;
      const { name, ticker, logo, pair } = brand;
      return { ...slot, market: ticker, pair, training: { ...slot.training, name, ticker, logo, pair } };
    }),
  };
}

export class ListingQueueController {
  constructor(
    private storage: QueueStorage,
    private env: QueueEnv,
    private conflict: (pair: string) => boolean,
    private clock = Date.now,
  ) {}
  async view() {
    return readQueue(this.storage);
  }

  private async update(
    revision: number,
    actor: string,
    event: string,
    slotId: string | null,
    edit: (q: ListingQueue) => void,
  ) {
    return this.storage.transaction(async (tx) => {
      const q = await readQueue(tx);
      if (q.revision !== revision) throw new QueueError('REVISION_CONFLICT');
      const previousSlots = q.slots.map((slot) => ({ ...slot }));
      edit(q);
      q.revision++;
      const next = pending(q);
      if (q.enabled && next) await tx.setAlarm(next.at);
      else await tx.deleteAlarm();
      await tx.put(KEY, q);
      const target = q.slots.find((s) => s.id === slotId);
      await tx.put(KEY + ':audit:' + q.revision, {
        revision: q.revision,
        at: this.clock(),
        actor,
        event,
        slot: slotId,
        market: target?.market ?? null,
        enabled: q.enabled,
        approved: q.approved,
        changes: q.slots.flatMap((slot, i) => {
          const previous = previousSlots[i];
          return slot.at !== previous.at || slot.status !== previous.status || slot.market !== previous.market
            ? [
                {
                  slot: slot.id,
                  previousAt: previous.at,
                  at: slot.at,
                  previousStatus: previous.status,
                  status: slot.status,
                  market: slot.market,
                },
              ]
            : [];
        }),
        plannedAt: target?.at ?? null,
        startedAt: target?.startedAt ?? null,
        reason: target?.reason ?? q.reason,
      });
      return q;
    });
  }

  async command(c: QueueCommand, actor: string): Promise<ListingQueue> {
    const q = await this.view();
    if (c.revision !== q.revision) throw new QueueError('REVISION_CONFLICT');
    const s = 'slot' in c ? q.slots.find((v) => v.id === c.slot) : undefined;
    if (c.action === 'preview' || c.action === 'reschedule' || c.action === 'suggest') {
      if (!s) throw new QueueError('INVALID_FUTURE_SLOT');
      const now = this.clock(),
        previous = q.slots[q.slots.indexOf(s) - 1];
      const at =
        c.action === 'suggest'
          ? Math.max(
              s.at,
              now + DISPATCH_WINDOW,
              previous ? (previous.startedAt ?? previous.at) + QUEUE_INTERVAL : 0,
            )
          : c.at;
      const dates = previewDates(q, c.slot, at, now);
      if (c.action !== 'reschedule') return { ...q, slots: q.slots.map((v, i) => ({ ...v, at: dates[i] })) };
      return this.update(q.revision, actor, 'RESCHEDULE', c.slot, (v) => {
        v.slots.forEach((slot, i) => {
          slot.at = dates[i];
        });
        v.enabled = false;
        v.approved = false;
        v.reason = null;
      });
    }
    if (c.action === 'pause')
      return this.update(q.revision, actor, 'PAUSE', null, (v) => {
        v.enabled = false;
        v.reason = 'ADMIN_PAUSE';
      });
    const next = pending(q);
    if (!next || next.status !== 'READY' || !next.market) throw new QueueError('NEXT_NOT_READY');
    if (next.at <= this.clock()) throw new QueueError('RESCHEDULE_REQUIRED');
    if (this.conflict(next.pair)) throw new QueueError('PAIR_CONFLICT');
    if (c.action === 'enable' && (!q.approved || this.env.LISTING_QUEUE_TRAINING !== 'isolated'))
      throw new QueueError('ACTIVATION_OFF');
    return this.update(q.revision, actor, c.action, next.id, (v) => {
      if (next.at <= this.clock()) throw new QueueError('RESCHEDULE_REQUIRED');
      v.approved = true;
      v.enabled = c.action === 'enable';
      v.reason = null;
    });
  }

  private stop(q: ListingQueue, s: QueueSlot, reason: string) {
    return this.update(q.revision, 'scheduler', 'SUSPENDED', s.id, (v) => {
      v.enabled = false;
      v.reason = reason;
      const slot = v.slots.find((t) => t.id === s.id)!;
      slot.reason = reason;
    });
  }
  private rearm(revision: number, time: number) {
    return this.storage.transaction(async (tx) => {
      if ((await tx.get<ListingQueue>(KEY))?.revision === revision) await tx.setAlarm(time);
    });
  }
  async alarm() {
    try {
      await this.dispatch();
    } catch (e) {
      // Another delivery or an admin action already committed its own alarm.
      if (!(e instanceof QueueError && e.code === 'REVISION_CONFLICT')) throw e;
    }
  }
  private async dispatch() {
    const q = await this.view(),
      s = pending(q);
    if (!s) return;
    if (!q.enabled || !q.approved) return;
    if (this.env.LISTING_QUEUE_TRAINING !== 'isolated') {
      await this.stop(q, s, 'ACTIVATION_OFF');
      return;
    }
    if (this.clock() < s.at) return this.rearm(q.revision, s.at);
    const prior = q.slots[q.slots.indexOf(s) - 1];
    if (
      this.clock() > s.at + DISPATCH_WINDOW ||
      (prior && (!prior.startedAt || s.at < prior.startedAt + QUEUE_INTERVAL))
    ) {
      await this.stop(q, s, 'RESCHEDULE_REQUIRED');
      return;
    }
    if (s.status !== 'READY' || !s.market) {
      await this.stop(q, s, 'NEXT_NOT_READY');
      return;
    }
    // No external effects: receipt, audit and the next alarm commit together. Model time
    // starts on its exact UTC boundary; audit.at records when workerd observed it.
    await this.update(q.revision, 'scheduler', 'TRAINING_START', s.id, (v) => {
      const now = this.clock(),
        slot = v.slots.find((t) => t.id === s.id)!;
      if (now < s.at || now > s.at + DISPATCH_WINDOW || this.conflict(s.pair)) {
        v.enabled = false;
        v.reason = slot.reason = 'READINESS_CHANGED';
        return;
      }
      slot.status = 'ACTIVE';
      slot.startedAt = slot.at;
      slot.reason = null;
      if (!pending(v)) {
        v.enabled = false;
        v.reason = 'COMPLETE';
      }
    });
  }
}
