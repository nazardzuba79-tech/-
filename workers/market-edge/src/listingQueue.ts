import {
  activationReceipt,
  noStartReceipt,
  initialQueue,
  previewDates,
  QUEUE_INTERVAL,
  QueueError,
  reviewedMarket,
  type ListingQueue,
  type QueueCommand,
  type QueueSlot,
  type ReviewedMarket,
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
export interface MarketAuthority {
  fetch(request: Request): Promise<Response>;
}
export interface QueueEnv {
  LISTING_QUEUE_RELEASE?: string;
  VERIFIED_MARKETS?: MarketAuthority;
}
const KEY = 'listing-queue:v1';
const DISPATCH_WINDOW = 60_000;
const pending = (q: ListingQueue) => q.slots.find((s) => s.status !== 'ACTIVE');
const inFlight = (s?: QueueSlot) => s?.status === 'STARTING' || s?.status === 'UNCERTAIN';
const safeReason = (e: unknown) => (e instanceof QueueError ? e.code : 'AUTHORITY_UNAVAILABLE');

export class ListingQueueController {
  constructor(
    private storage: QueueStorage,
    private env: QueueEnv,
    private conflict: (pair: string) => boolean,
    private clock = Date.now,
  ) {}
  async view() {
    return (await this.storage.get<ListingQueue>(KEY)) ?? initialQueue();
  }

  private async update(
    revision: number,
    actor: string,
    event: string,
    slotId: string | null,
    edit: (q: ListingQueue) => void,
  ) {
    return this.storage.transaction(async (tx) => {
      const q = (await tx.get<ListingQueue>(KEY)) ?? initialQueue();
      if (q.revision !== revision) throw new QueueError('REVISION_CONFLICT');
      const previousSlots = q.slots.map((slot) => ({ ...slot }));
      edit(q);
      q.revision++;
      const next = pending(q);
      if (next?.status === 'STARTING') await tx.setAlarm(next.at + DISPATCH_WINDOW + 1);
      else if (q.enabled && next) await tx.setAlarm(next.at);
      else await tx.deleteAlarm();
      await tx.put(KEY, q);
      const target = q.slots.find((s) => s.id === slotId);
      await tx.put(KEY + ':audit:' + q.revision, {
        revision: q.revision,
        at: this.clock(),
        actor,
        event,
        slot: slotId,
        market: target?.market ?? target?.candidate ?? null,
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

  private async authority(route: string, body?: object) {
    if (!this.env.VERIFIED_MARKETS) throw new QueueError('AUTHORITY_UNAVAILABLE');
    const r = await this.env.VERIFIED_MARKETS.fetch(
      new Request('https://verified-markets.internal/' + route, {
        method: body ? 'POST' : 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
        ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      }),
    );
    if (!r.ok) throw new QueueError('AUTHORITY_REFUSED');
    return r.json();
  }
  private async check(market: string, slot?: QueueSlot): Promise<ReviewedMarket> {
    const parsed = reviewedMarket.safeParse(await this.authority('reviews/' + encodeURIComponent(market)));
    if (!parsed.success || parsed.data.market !== market) throw new QueueError('ASSET_REVIEW_REQUIRED');
    const d = parsed.data,
      now = this.clock();
    if (Math.abs(d.authorityTime - now) > DISPATCH_WINDOW || d.checkedAt > now || d.expiresAt <= now)
      throw new QueueError('READINESS_EXPIRED');
    if (slot?.review && (slot.review !== d.review || slot.pair !== d.pair))
      throw new QueueError('REVIEW_CHANGED');
    if (this.conflict(d.pair)) throw new QueueError('PAIR_CONFLICT');
    return d;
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
      if (inFlight(pending(q))) throw new QueueError('RECONCILIATION_REQUIRED');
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
    if (c.action === 'reconcile') {
      const next = pending(q);
      if (next?.status !== 'UNCERTAIN') throw new QueueError('NO_UNCERTAIN_START');
      const result = await this.authority('activations/' + next.id);
      const absent = noStartReceipt.safeParse(result);
      if (absent.success) {
        const r = absent.data,
          now = this.clock(),
          end = next.at + DISPATCH_WINDOW;
        if (
          r.key !== next.id ||
          r.market !== next.market ||
          r.review !== next.review ||
          r.pair !== next.pair ||
          r.finalThrough < end ||
          r.finalThrough > r.authorityTime ||
          now <= end ||
          Math.abs(now - r.authorityTime) > DISPATCH_WINDOW
        )
          throw new QueueError('RECEIPT_UNVERIFIED');
        return this.update(q.revision, actor, 'NO_START_CONFIRMED', next.id, (v) => {
          const slot = v.slots.find((t) => t.id === next.id)!;
          slot.status = 'READY';
          slot.reason = 'RESCHEDULE_REQUIRED';
          v.enabled = false;
          v.approved = false;
          v.reason = 'RESCHEDULE_REQUIRED';
        });
      }
      return this.confirm(next, result, actor);
    }
    if (inFlight(pending(q))) throw new QueueError('RECONCILIATION_REQUIRED');
    if (c.action === 'assign' || c.action === 'clear') {
      if (!s || s.startedAt !== null || s.at <= this.clock()) throw new QueueError('INVALID_FUTURE_SLOT');
      let review: ReviewedMarket | null = null,
        reason: string | null = null;
      if (c.action === 'assign') {
        try {
          review = await this.check(c.market);
        } catch (e) {
          reason = safeReason(e);
        }
        if (
          reason === 'PAIR_CONFLICT' ||
          q.slots.some((v) => v.id !== s.id && (v.market === c.market || (review && v.pair === review.pair)))
        )
          throw new QueueError('PAIR_CONFLICT');
      }
      return this.update(q.revision, actor, c.action, s.id, (v) => {
        const target = v.slots.find((slot) => slot.id === s.id)!;
        Object.assign(target, {
          market: review?.market ?? null,
          candidate: c.action === 'assign' && !review ? c.market : null,
          review: review?.review ?? null,
          pair: review?.pair ?? null,
          validUntil: review?.expiresAt ?? null,
          status: review ? 'READY' : 'UNASSIGNED',
          reason,
        });
        v.approved = false;
        v.enabled = false;
        v.reason = null;
      });
    }
    const next = pending(q);
    if (!next || next.status !== 'READY' || !next.market) throw new QueueError('NEXT_NOT_READY');
    if (next.at <= this.clock()) throw new QueueError('RESCHEDULE_REQUIRED');
    await this.check(next.market, next);
    if (c.action === 'enable' && (!q.approved || this.env.LISTING_QUEUE_RELEASE !== 'enabled'))
      throw new QueueError('ACTIVATION_OFF');
    return this.update(q.revision, actor, c.action, next.id, (v) => {
      if (next.at <= this.clock()) throw new QueueError('RESCHEDULE_REQUIRED');
      v.approved = true;
      v.enabled = c.action === 'enable';
      v.reason = null;
    });
  }

  private async confirm(s: QueueSlot, raw: unknown, actor: string) {
    const parsed = activationReceipt.safeParse(raw);
    const q = await this.view(),
      slot = q.slots.find((v) => v.id === s.id)!;
    const receipt = parsed.success ? parsed.data : null;
    if (
      !receipt ||
      receipt.key !== s.id ||
      receipt.market !== s.market ||
      receipt.pair !== s.pair ||
      receipt.review !== s.review ||
      receipt.startedAt < s.at ||
      receipt.startedAt > s.at + DISPATCH_WINDOW ||
      receipt.startedAt > this.clock()
    )
      throw new QueueError('RECEIPT_UNVERIFIED');
    if (slot.status === 'ACTIVE' && slot.startedAt === receipt.startedAt) return q;
    if (!inFlight(slot)) throw new QueueError('RECEIPT_UNVERIFIED');
    return this.update(q.revision, actor, 'CONFIRMED', s.id, (v) => {
      Object.assign(v.slots.find((t) => t.id === s.id)!, {
        status: 'ACTIVE',
        startedAt: receipt.startedAt,
        reason: null,
      });
      const next = pending(v);
      if (!next || next.at < receipt.startedAt + QUEUE_INTERVAL || next.status !== 'READY') {
        v.enabled = false;
        v.reason = !next
          ? 'COMPLETE'
          : next.at < receipt.startedAt + QUEUE_INTERVAL
            ? 'RESCHEDULE_REQUIRED'
            : 'NEXT_NOT_READY';
      }
    });
  }
  private stop(q: ListingQueue, s: QueueSlot, reason: string, uncertain = false) {
    return this.update(q.revision, 'scheduler', 'SUSPENDED', s.id, (v) => {
      v.enabled = false;
      v.reason = reason;
      const slot = v.slots.find((t) => t.id === s.id)!;
      slot.reason = reason;
      if (uncertain) slot.status = 'UNCERTAIN';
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
    if (s.status === 'STARTING') {
      if (this.clock() > s.at + DISPATCH_WINDOW) await this.stop(q, s, 'RECONCILIATION_REQUIRED', true);
      else await this.rearm(q.revision, s.at + DISPATCH_WINDOW + 1);
      return;
    }
    if (!q.enabled || !q.approved || inFlight(s)) return;
    if (this.env.LISTING_QUEUE_RELEASE !== 'enabled') {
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
    try {
      await this.check(s.market, s);
    } catch (e) {
      await this.stop(q, s, safeReason(e));
      return;
    }
    // Persist the intent and its watchdog in one transaction BEFORE external I/O.
    // A second delivery or restart may reconcile the key but may never resend it.
    const intent = await this.update(q.revision, 'scheduler', 'DISPATCH_CHECK', s.id, (v) => {
      const slot = v.slots.find((t) => t.id === s.id)!;
      const now = this.clock();
      if (now < s.at || now > s.at + DISPATCH_WINDOW || this.conflict(s.pair!)) {
        v.enabled = false;
        v.reason = slot.reason = 'READINESS_CHANGED';
      } else slot.status = 'STARTING';
    });
    if (pending(intent)?.status !== 'STARTING') return;
    try {
      const raw = await this.authority('activations', {
        key: s.id,
        market: s.market,
        pair: s.pair,
        review: s.review,
        notBefore: s.at,
        notAfter: s.at + DISPATCH_WINDOW,
      });
      await this.confirm(s, raw, 'scheduler');
    } catch {
      const latest = await this.view();
      if (pending(latest)?.status === 'STARTING') await this.stop(latest, s, 'RECONCILIATION_REQUIRED', true);
    }
  }
}
