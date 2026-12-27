process.env.JWT_SECRET = 'test-secret-at-least-this-long';

import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createHash } from 'node:crypto';
import { listingTrainingFeed } from '../listingTrainingFeed';
import { initialQueue } from '../../../shared/listingQueue';
import { TRAINING_INTERVALS } from '../../../shared/trainingListings';
import expected from '../../../../docs/qa/listing-queue/replay-manifest.json';
import { adminListingsRouter } from '../adminListings';
import { ListingStoreError, CloudflareListingStore, type ListingStore } from '../../../services/listings/store';
import type { ListingConfig } from '../../../services/listings/listingConfig';
import { listingSimulationConfig } from '../../../services/listings/listingConfig';
import { testMarketCandles } from '../../../services/testMarkets/testMarketService';
import { defaultScenarioControls } from '../../../shared/listingScenarioControls';
import * as previewService from '../../../services/listings/listingPreview';

const auth = (userId: string) => `Bearer ${jwt.sign({ sub: userId }, process.env.JWT_SECRET!)}`;
const ownerEmail = 'voltex.crypto@gmail.com';
const prismaFor = (role: 'ADMIN' | 'USER') => ({
  auditLog: { findFirst: jest.fn().mockResolvedValue(null) },
  user: { findUnique: jest.fn().mockResolvedValue({
    role, email: role === 'ADMIN' ? ownerEmail : 'user@example.invalid', blockedAt: null,
  }) },
});
const form = (extra: Record<string, unknown> = {}) => ({
  symbol: 'qax', name: 'QA Example', logo: null, initialPrice: '0.25', listingAt: '2026-10-01T12:00:00Z',
  displayTimeZone: 'Europe/Kyiv', ownerAllocation: '1000', seedMode: 'auto', tradable: true, ...extra,
});

function fakeStore(): ListingStore & { drafts: Map<string, { draft: ListingConfig; draftRevision: number }>; calls: string[] } {
  const drafts = new Map<string, { draft: ListingConfig; draftRevision: number }>();
  const calls: string[] = [];
  return {
    drafts, calls,
    async list() {
      calls.push('list');
      return { revision: '0', serverTime: Date.now(), listings: [...drafts].map(([id, d]) => ({
        id, symbol: d.draft.symbol, draft: d.draft, draftRevision: d.draftRevision, draftUpdatedAt: '', draftUpdatedBy: 'a',
        activeVersion: null, active: null, versions: [] })) };
    },
    async published() { calls.push('published'); return { revision: '0', listings: [] }; },
    async saveDraft(id, config, ifMatch, actor) {
      calls.push(`save:${id}:${ifMatch}:${actor}`);
      const current = drafts.get(id);
      if ((current?.draftRevision ?? 0) !== ifMatch) throw new ListingStoreError(409, 'revision_conflict', 'conflict', { draftRevision: current?.draftRevision ?? 0 });
      const draft = config.seedMode === 'auto' && current ? { ...config, seed: current.draft.seed } : config;
      drafts.set(id, { draft, draftRevision: ifMatch + 1 });
      return { id, draftRevision: ifMatch + 1, draft };
    },
    async publish(id, draftRevision, publishKey, actor, countdown) {
      calls.push(`publish:${id}:${draftRevision}:${publishKey}:${actor}${countdown ? `:${countdown}` : ''}`);
      return { id, version: 1, replayed: false, publishedAt: new Date().toISOString(), countdown: countdown === 'staged' ? { state: 'staged', updatedAt: 1, updatedBy: actor } : null };
    },
    async deleteListing(id, symbol, draftRevision, activeVersion, actor) {
      calls.push(`delete:${id}:${symbol}:${draftRevision}:${activeVersion}:${actor}`);
      drafts.delete(id);
      return { id, symbol, deleted: true as const, catalogueRevision: '2' };
    },
    async countdown(id, action, actor) {
      calls.push(`countdown:${id}:${action}:${actor}`);
      const state = action === 'start' ? 'running' : action === 'pause' ? 'paused' : 'staged';
      return { id, countdown: { state, updatedAt: 1, updatedBy: actor }, changed: true };
    },
  };
}

function app(role: 'ADMIN' | 'USER' = 'ADMIN', store = fakeStore(), venue = { hasSpotPair: (pair: string) => pair === 'SOLX/USDT' }) {
  const registry = { invalidate: jest.fn(), ensureFresh: jest.fn() };
  const server = express();
  server.use(express.json({ limit: '200kb' }));
  server.use('/api/v1', adminListingsRouter(prismaFor(role) as any, store, venue, registry as any, () => Date.parse('2026-10-01T10:00:00Z')));
  return { server, store, registry };
}

describe('Admin → Listings routes', () => {
  test('no session → 401; a customer → 403; nothing reaches the store', async () => {
    const { server, store } = app('USER');
    expect((await request(server).get('/api/v1/admin/listings')).status).toBe(401);
    expect((await request(server).get('/api/v1/admin/listings').set('Authorization', auth('u1'))).status).toBe(403);
    expect((await request(server).post('/api/v1/admin/listings').set('Authorization', auth('u1')).send({ config: form() })).status).toBe(403);
    expect(store.calls).toEqual([]);
  });

  test('only the active owner admin can see or manage the whole calendar', async () => {
    const state = initialQueue();
    const queue = jest.fn().mockResolvedValue(state);
    const prisma = prismaFor('ADMIN');
    const now = state.slots[0].at - 86400_000;
    const http = request(express().use('/api/v1', adminListingsRouter(
      prisma as any, fakeStore(), null, undefined, () => now, { queue },
    )));
    const catalogue = '/api/v1/training/listings';
    const manage = '/api/v1/admin/listings/queue';
    const get = (path: string) => http.get(path).set('Authorization', auth('u1'));
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN', email: ownerEmail });
    expect((await get(catalogue).expect(200)).body.slots.map((s: any) => s.id)).toEqual(state.slots.map(s => s.id));
    await get(manage).expect(200, state);
    for (const account of [
      { role: 'ADMIN', email: ownerEmail.toUpperCase() },
      { role: 'ADMIN', email: 'other@example.invalid' },
      { role: 'USER', email: ownerEmail },
    ]) {
      prisma.user.findUnique.mockResolvedValue(account);
      const { body } = await get(catalogue).set('X-User-Email', ownerEmail).expect(200);
      expect(body.slots.map((s: any) => s.id)).toEqual(['LQ-01']);
      expect(JSON.stringify(body)).not.toContain('VELK');
      await get(catalogue + '/LQ-02/candles').expect(404);
      await get(manage).expect(403);
      await get(manage + '/LQ-02/candles?view=preview&interval=1m').expect(403);
      await http.post(manage).set('Authorization', auth('u1')).expect(403);
    }
    prisma.user.findUnique.mockResolvedValue({ role: 'ADMIN', email: ownerEmail, blockedAt: new Date() });
    await get(catalogue).expect(403);
    await get(manage).expect(403);
  });

  test('server time selects at most the nearest future slot, strictly inside ten days, alongside confirmed sessions', async () => {
    const state = initialQueue();
    const [first, second, third] = state.slots;
    const queue = jest.fn().mockResolvedValue(state);
    let now = first.at - 10 * 86400_000;
    const http = request(express().use('/api/v1', adminListingsRouter(
      prismaFor('USER') as any, fakeStore(), null, undefined, () => now, { queue },
    )));
    const ids = async () => {
      const { body } = await http.get('/api/v1/training/listings').set('Authorization', auth('u1')).expect(200);
      expect(body.serverTime).toBe(now);
      return body.slots.map((s: any) => s.id);
    };
    expect(await ids()).toEqual([]);
    now++;
    expect(await ids()).toEqual([first.id]);
    now = first.at;
    expect(await ids()).toEqual([]);
    first.status = 'ACTIVE';
    first.startedAt = first.at;
    expect(await ids()).toEqual([first.id]);
    now = second.at - 10 * 86400_000;
    expect(await ids()).toEqual([first.id]);
    now++;
    expect(await ids()).toEqual([first.id, second.id]);
    third.at = second.at - 5000;
    expect(await ids()).toEqual([first.id, third.id]);
    expect(state.slots).toHaveLength(20);
  });

  test('terminal reads: all signed-in accounts can view sessions, never preview, administer or place orders', async () => {
    const tester = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const previous = process.env.PRIVATE_TRADING_TEST_USER_IDS;
    process.env.PRIVATE_TRADING_TEST_USER_IDS = tester;
    try {
      const state = initialQueue();
      const slot = state.slots[0];
      const reads = jest.fn().mockResolvedValue(state);
      const prisma = prismaFor('USER');
      let now = slot.at - 1;
      const app = express().use('/api/v1', adminListingsRouter(prisma as any, fakeStore(), null, undefined, () => now, { queue: reads }));
      const http = request(app);
      const root = '/api/v1/training/listings';
      const chart = root + '/LQ-01/candles?interval=1m';
      await http.get(root).set('Authorization', 'Bearer invalid').expect(401);
      expect(reads).not.toHaveBeenCalled();
      await http.get(root).expect(401);
      await http.get(chart).expect(401);
      await http.post(root).expect(401);
      await http.get('/api/v1/admin/listings/queue').expect(401);
      const ordinary = await http.get(root).set('Authorization', auth('u1')).expect(200);
      await http.get(chart).set('Authorization', auth('u1')).expect(409);
      const get = (path: string) => http.get(path).set('Authorization', auth(tester));
      const { body } = await get(root).expect('Cache-Control', /no-store/).expect(200);
      expect(ordinary.body).toEqual(body);
      expect(Object.keys(body.slots[0]).sort()).toEqual(['at','id','market','pair','startedAt','status','training']);
      expect(body.slots.map((s: any) => s.pair)).toEqual([slot.pair]);
      expect(body.slots[0].training).toEqual({ name: slot.training.name, initialPrice: slot.training.initialPrice, logo: slot.training.logo });
      expect(body.tradable).toBe(false);
      await get('/api/v1/admin/listings/queue').expect(403);
      await http.post('/api/v1/admin/listings/queue').set('Authorization', auth(tester)).expect(403);
      await http.post(root).set('Authorization', auth(tester)).expect(404);
      await get(chart + '&view=preview').expect(400);
      await get(chart).expect(409);
      slot.status = 'ACTIVE';
      slot.startedAt = slot.at;
      await get(chart).expect(404);
      now = slot.at + 3600000;
      slot.startedAt++;
      await get(chart).expect(404);
      slot.startedAt = slot.at;
      const session = await get(chart).expect(200);
      expect(session.body).toMatchObject({ pair: slot.pair, source: 'SYNTHETIC_BOT_TRAINING', tradable: false });
      expect(session.body.candles).toHaveLength(60);
      expect(reads.mock.calls.every(args => args.length === 1)).toBe(true);
      prisma.user.findUnique.mockResolvedValue({ role: 'USER', blockedAt: new Date() });
      await get(chart).expect(403);
      delete process.env.PRIVATE_TRADING_TEST_USER_IDS;
      prisma.user.findUnique.mockResolvedValue({ role: 'USER' });
      await get(root).expect(200);
      expect((await get(chart).expect(200)).body).toEqual(session.body);
      expect((await http.get(chart).set('Authorization', auth('u1')).expect(200)).body).toEqual(session.body);

      now = slot.at + (4 * 24 + 18) * 3600_000;
      const dayFive = (await http.get(chart).set('Authorization', auth('u1')).expect(200)).body;
      expect(dayFive.phase).toBe('running');
      expect(dayFive.quote.price).toBeGreaterThan(0.48);
      expect(dayFive.quote.price).toBeLessThan(51.2208);
      expect(dayFive.snapshot.stats.volume24h).toBeGreaterThan(0);
      const stressEnd = slot.at + 5 * 86400_000;
      now = stressEnd;
      const final = (await http.get(chart.replace('1m', '4h') + '&limit=100').set('Authorization', auth('u1')).expect(200)).body;
      expect(final.phase).toBe('running');
      expect(final.quote.atMs).toBe(slot.at + 5 * 86400_000);
      expect(final.quote.price).toBeCloseTo(51.2208, 10);
      expect(final.candles[0].open).toBe(0.48);
      expect(final.candles.at(-1).close).toBe(final.quote.price);
      expect(final.candles.filter((bar: { open: number; close: number }) => bar.close < bar.open).length).toBeGreaterThanOrEqual(6);
      expect(final.candles.filter((bar: { open: number; high: number; low: number; close: number }) =>
        (bar.high - bar.low) - Math.abs(bar.close - bar.open) > (bar.high - bar.low) * .15).length)
        .toBeGreaterThanOrEqual(20);
      for (const interval of ['1h', '1d']) {
        const rolled = (await get(chart.replace('1m', interval) + '&limit=150').expect(200)).body.candles;
        expect(rolled.at(-1).close).toBe(final.quote.price);
        expect(rolled.some((bar: { open: number; close: number }) => bar.close < bar.open)).toBe(true);
        expect(rolled.every((bar: { open: number; high: number; low: number; close: number }) =>
          bar.high > Math.max(bar.open, bar.close) && bar.low < Math.min(bar.open, bar.close))).toBe(true);
      }
      const minuteBars = (await get(chart + '&limit=60').expect(200)).body.candles;
      expect(minuteBars.at(-1).close).toBe(final.quote.price);
      expect(minuteBars.every((bar: {volume: number}) => bar.volume > 0)).toBe(true);
      expect(minuteBars.slice(1).every((bar: {open: number}, i: number) => bar.open === minuteBars[i].close)).toBe(true);
      const snapshot = (await get(root + '/LQ-01/candles?snapshot=1').expect(200)).body.snapshot;
      expect(snapshot.stats.lastPrice).toBe(final.quote.price);
      expect(snapshot.stats.volume24h).toBeGreaterThan(0);

      now = stressEnd + 60_000;
      const seam = (await get(chart + '&limit=2').expect(200)).body;
      expect(seam.candles[0].time).toBe(stressEnd / 1000 - 60);
      expect(seam.candles[1].time).toBe(stressEnd / 1000);
      expect(seam.candles[1].open).toBe(seam.candles[0].close);
      expect(seam.quote.atMs).toBe(now);
      expect(seam.quote.price).toBe(seam.candles[1].close);
      const stillVisible = (await get(chart.replace('1m', '4h') + '&limit=100').expect(200)).body.candles;
      expect(stillVisible).toEqual(final.candles);

      now = stressEnd + 2 * 86400_000;
      const continued = (await get(chart.replace('1m', '4h') + '&limit=100').expect(200)).body;
      expect(continued.phase).toBe('running');
      expect(continued.candles.length).toBeGreaterThan(final.candles.length);
      expect(continued.candles.slice(0, final.candles.length - 1)).toEqual(final.candles.slice(0, -1));
      expect(continued.quote.atMs).toBe(now);
      expect(continued.quote.price).not.toBe(final.quote.price);
      const live = (await get(root + '/LQ-01/candles?snapshot=1').expect(200)).body.snapshot;
      expect(live.stats.lastPrice).toBe(continued.quote.price);
      expect(live.stats.volume24h).toBeGreaterThan(0);

      now = stressEnd + 90 * 86400_000;
      const longRun = (await get(chart + '&limit=3').expect(200)).body;
      expect(longRun.phase).toBe('running');
      expect(longRun.quote.atMs).toBe(now);
      expect(longRun.candles).toHaveLength(3);
      expect(longRun.candles.at(-1).time * 1000 + 60_000).toBe(now);
    } finally {
      if (previous === undefined) delete process.env.PRIVATE_TRADING_TEST_USER_IDS;
      else process.env.PRIVATE_TRADING_TEST_USER_IDS = previous;
    }
  });

  test('same-site admin uses the existing private calendar while ordinary listings use their original store', async () => {
    const publicStore = Object.assign(fakeStore(), { queue: jest.fn() });
    const state = { revision: 2, approved: true, enabled: true, slots: [{ id: 'LQ-01', at: 1797771600000, startedAt: null }] };
    const privateQueue = { queue: jest.fn().mockResolvedValue(state) };
    const server = express();
    server.use(express.json());
    server.use('/api/v1', adminListingsRouter(prismaFor('ADMIN') as any, publicStore, null, undefined, Date.now, privateQueue));
    const http = request(server);
    await http.get('/api/v1/admin/listings').set('Authorization', auth('u1')).expect(200);
    expect(privateQueue.queue).not.toHaveBeenCalled();
    await http.get('/api/v1/admin/listings/queue').set('Authorization', auth('u1')).expect(200, state);
    const chart = await http.get('/api/v1/admin/listings/queue/LQ-01/candles?interval=1m&view=session').set('Authorization', auth('u1')).expect(200);
    expect(chart.body).toMatchObject({ tradable: false, source: 'SYNTHETIC_BOT_TRAINING', candles: [] });
    await http.post('/api/v1/admin/listings/queue').set('Authorization', auth('u1')).send({ action: 'pause', revision: 2 }).expect(200);
    expect(privateQueue.queue).toHaveBeenLastCalledWith('u1', { action: 'pause', revision: 2 });
    expect(publicStore.queue).not.toHaveBeenCalled();
    expect(publicStore.calls).toEqual(['list']);
  });

  test('Q16 queue read and mutation require ADMIN; actor and commands cannot be forged', async () => {
    const queue = jest.fn().mockResolvedValue({ revision:0, slots:[] });
    const store = Object.assign(fakeStore(), {queue});
    const {server} = app('USER',store);
    for (const method of ['get','post'] as const) {
      const endpoint = '/api/v1/admin/listings/queue';
      expect((await request(server)[method](endpoint)).status).toBe(401);
      expect((await request(server)[method](endpoint).set('Authorization',auth('u1')).set('X-Voltex-Admin-Id','forged')).status).toBe(403);
    }
    const owner=app('ADMIN',store).server;
    expect((await request(owner).post('/api/v1/admin/listings/queue').set('Authorization',auth('admin-1'))
      .send({action:'enable',revision:0,approved:true})).status).toBe(422);
    expect(queue).not.toHaveBeenCalled();
    expect((await request(owner).post('/api/v1/admin/listings/queue').set('Authorization',auth('admin-1'))
      .set('X-Voltex-Admin-Id','forged').send({action:'pause',revision:0})).status).toBe(200);
    expect(queue).toHaveBeenCalledWith('admin-1',{action:'pause',revision:0});
  });

  test('training charts are admin-only; session cannot look ahead; explicit preview uses simulated data',async()=>{
    const slot={id:'LQ-01',at:Date.parse('2026-10-01T09:00:00Z'),startedAt:null as number|null};
    const queue=jest.fn().mockResolvedValue({slots:[slot]});
    const store=Object.assign(fakeStore(),{queue}), endpoint='/api/v1/admin/listings/queue/LQ-01/candles?interval=5m';
    const customer=app('USER',store).server, server=app('ADMIN',store).server;
    expect((await request(customer).get(endpoint)).status).toBe(401);
    expect((await request(customer).get(endpoint+'&view=preview').set('Authorization',auth('u1'))).status).toBe(403);
    expect(queue).not.toHaveBeenCalled();
    const get=(path:string)=>request(server).get(path).set('Authorization',auth('admin-1'));
    expect((await get(endpoint+'&asOf=9999999999999')).body.candles).toEqual([]);
    const preview=await get(endpoint+'&view=preview');
    expect(preview.status).toBe(200);expect(preview.body.source).toBe('SYNTHETIC_BOT_TRAINING');
    expect(preview.body.tradable).toBe(false);expect(preview.body.candles.length).toBeGreaterThan(0);
    slot.startedAt=slot.at;
    const session=await get(endpoint);
    expect(session.body.candles).toHaveLength(12);
    expect(session.body.candles.at(-1).time).toBe(Date.parse('2026-10-01T09:55:00Z')/1000);
    expect((await get(endpoint.replace('5m','3h'))).status).toBe(400);
    expect((await get(endpoint.replace('LQ-01','LQ-21'))).status).toBe(404);
    expect(store.calls).toEqual([]);
  });

  test('upcoming listings preview and publish the same shaped stress scenario with their original targets', async () => {
    const state = initialQueue();
    let now = state.slots[1].at - 1;
    const create = (role: 'ADMIN' | 'USER') => request(express().use('/api/v1', adminListingsRouter(
      prismaFor(role) as any, fakeStore(), null, undefined, () => now, { queue: async () => state },
    )));
    const owner = create('ADMIN');
    const customer = create('USER');
    for (const slot of state.slots.slice(1)) {
      const publicPath = '/api/v1/training/listings/' + slot.id + '/candles';
      const previewPath = '/api/v1/admin/listings/queue/' + slot.id + '/candles?view=preview';
      const hash = createHash('sha256').update('queue-stress-v1:' + slot.training.seed).digest();
      const days = 5 + hash.readUInt32BE(0) % 3;
      const growth = 7285 + hash.readUInt32BE(4) % 5472;
      const opening = Number(slot.training.initialPrice);
      const finalPrice = opening * (1 + growth / 100);
      const endpoint = slot.at + days * 86400_000;

      now = slot.at - 1;
      await customer.get(publicPath).set('Authorization', auth('u1')).expect(409);
      const preview = await owner.get(previewPath + '&interval=1d').set('Authorization', auth('admin-1')).expect(200);
      slot.status = 'ACTIVE';
      slot.startedAt = slot.at;
      now = endpoint;
      for (const interval of ['1h', '4h', '1d']) {
        const { body } = await customer.get(publicPath + '?interval=' + interval + '&limit=200')
          .set('Authorization', auth('u1')).expect(200);
        const candles = body.candles as { open: number; high: number; low: number; close: number; volume: number }[];
        expect(body).toMatchObject({ pair: slot.pair, phase: 'running', tradable: false,
          quote: { atMs: endpoint, price: finalPrice } });
        expect(candles[0].open).toBe(opening);
        expect(candles.at(-1)?.close).toBe(finalPrice);
        expect(candles.some(bar => bar.open > bar.close)).toBe(true);
        expect(candles.some(bar => bar.open < bar.close)).toBe(true);
        expect(candles.every(bar => bar.high > Math.max(bar.open, bar.close) && bar.low < Math.min(bar.open, bar.close)
          && bar.volume > 0)).toBe(true);
        if (interval === '1d') expect(candles).toEqual(preview.body.candles);
      }
      now = endpoint + 2 * 60_000;
      const { body: continued } = await customer.get(publicPath + '?interval=1m&limit=3').set('Authorization', auth('u1')).expect(200);
      expect(continued.candles.map((bar: { time: number }) => bar.time)).toEqual([
        endpoint / 1000 - 60, endpoint / 1000, endpoint / 1000 + 60,
      ]);
      expect(continued.candles[0].close).toBe(finalPrice);
      expect(continued.candles[1].open).toBe(finalPrice);
      expect(continued.quote.atMs).toBe(now);
    }
  }, 120_000);

  test('create: server fills an automatic seed, the admin id is the actor, If-Match 0', async () => {
    const { server, store } = app();
    const res = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() });
    expect(res.status).toBe(201);
    expect(res.body.draft.symbol).toBe('QAX');
    expect(res.body.draft.seed).toMatch(/^qax-20261001-[a-f0-9]{10}$/);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(store.calls[0]).toMatch(/^save:qax-[a-f0-9]{8}:0:admin-1$/);
  });

  test.each([
    { simulationProfile: 'COMPRESSION_BREAKOUT', wickModel: 'NATURAL_V1' },
    { simulationProfile: 'NOT_A_PROFILE', wickModel: 'NATURAL_V2' },
  ])('Render drops requested model fields on create and edit: %j', async (modelFields) => {
    const { server, store } = app();
    const created = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1'))
      .send({ config: form(modelFields) });
    expect(created.status).toBe(201);
    // This pass-through store exposes exactly what Render forwards; the real store assigns both fields.
    const saved = [...store.drafts.values()][0].draft;
    expect('simulationProfile' in saved).toBe(false);
    expect('wickModel' in saved).toBe(false);
    const edited = await request(server).put(`/api/v1/admin/listings/${created.body.id}/draft`).set('Authorization', auth('admin-1')).set('If-Match', '1')
      .send({ config: form({ ...modelFields, name: 'Renamed' }) });
    expect(edited.status).toBe(200);
    expect(edited.body.draft.name).toBe('Renamed');
    expect('simulationProfile' in edited.body.draft).toBe(false);
    expect('wickModel' in edited.body.draft).toBe(false);
    expect(store.calls).toEqual([
      `save:${created.body.id}:0:admin-1`,
      `save:${created.body.id}:1:admin-1`,
    ]);
  });

  test.each([
    [{ symbol: 'VTA' }, 'RESERVED_TICKER'], [{ symbol: 'SOLX' }, 'TICKER_ON_MARKET'], [{ initialPrice: 'abc' }, 'INVALID_CONFIG'],
    [{ seedMode: 'manual', seed: 'x' }, 'INVALID_CONFIG'],
  ])('create refuses %j with %s (422), store untouched', async (change, code) => {
    const { server, store } = app();
    const res = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form(change) });
    expect(res.status).toBe(422);
    expect(res.body.error).toBe(code);
    expect(store.calls).toEqual([]);
  });

  test('edit needs If-Match; a stale revision is a 409 with the current revision; the auto seed stays', async () => {
    const { server, store } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    expect((await request(server).put(`/api/v1/admin/listings/${created.id}/draft`).set('Authorization', auth('admin-1')).send({ config: form() })).status).toBe(428);
    const ok = await request(server).put(`/api/v1/admin/listings/${created.id}/draft`).set('Authorization', auth('admin-1')).set('If-Match', '1')
      .send({ config: form({ name: 'Renamed', listingAt: '2026-10-05T12:00:00Z' }) });
    expect(ok.status).toBe(200);
    expect(ok.body.draft.seed).toBe(created.draft.seed);
    const stale = await request(server).put(`/api/v1/admin/listings/${created.id}/draft`).set('Authorization', auth('admin-1')).set('If-Match', '1').send({ config: form() });
    expect(stale.status).toBe(409);
    expect(stale.body.draftRevision).toBe(2);
    expect(store.calls.filter((c) => c === 'list')).toEqual([]);
  });

  test('private Preview: the draft market at a chosen time equals what the public edge will compute', async () => {
    const { server } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    const at = '2026-10-01T15:00:00Z';
    const preview = (await request(server).get(`/api/v1/admin/listings/${created.id}/preview?at=${at}&interval=1h`).set('Authorization', auth('admin-1'))).body;
    expect(preview.asset.state.phase).toBe('live');
    expect(preview.candles).toEqual(testMarketCandles(listingSimulationConfig(created.draft), '1h', Date.parse(at), 200));
    expect(preview.book.bids).toHaveLength(25);
    expect(preview.trades.length).toBeGreaterThan(0);
    const before = (await request(server).get(`/api/v1/admin/listings/${created.id}/preview?at=2026-10-01T11:00:00Z`).set('Authorization', auth('admin-1'))).body;
    expect(before.asset.state.phase).toBe('pre-listing');
    expect(before.candles).toEqual([]);
  });

  test('v2 form fields survive create, reload and edits; preview cache keys include saved revision and settings', async () => {
    const { server, store, registry } = app();
    const program = defaultScenarioControls('0.80', 'WAVES');
    const body = form({ initialPrice: '0.80', tradable: false, ownerAllocation: '0', simulationProgram: program });
    const created = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: body });
    expect(created.status).toBe(201);
    expect(created.body.draft.simulationProgram).toEqual(program);
    const read = await request(server).get('/api/v1/admin/listings').set('Authorization', auth('admin-1'));
    expect(read.body.listings[0].draft.simulationProgram).toEqual(program);
    expect(read.body.listings[0].activeVersion).toBeNull();
    const generate = jest.spyOn(previewService, 'listingScenarioPreview');
    const url = `/api/v1/admin/listings/${created.body.id}/preview?horizon=first24h&interval=1h`;
    const first = await request(server).get(url).set('Authorization', auth('admin-1'));
    expect(first.status).toBe(200);
    expect(first.body.scenarioSummary).toMatchObject({ first24hPrice: '14.6', maxPrice: '74.776' });
    const repeat = await request(server).get(url).set('Authorization', auth('admin-1'));
    expect(repeat.body.candles).toEqual(first.body.candles);
    expect(generate).toHaveBeenCalledTimes(1);
    const editedProgram = { ...program, scenario: 'LONG_WICKS' };
    const edited = await request(server).put(`/api/v1/admin/listings/${created.body.id}/draft`).set('Authorization', auth('admin-1')).set('If-Match', '1')
      .send({ config: { ...body, simulationProgram: editedProgram } });
    expect(edited.status).toBe(200);
    expect(edited.body.draft.simulationProgram).toEqual(editedProgram);
    const refreshed = await request(server).get(url).set('Authorization', auth('admin-1'));
    expect(refreshed.body.draftRevision).toBe(2);
    expect(generate).toHaveBeenCalledTimes(2);
    expect(refreshed.body.candles).not.toEqual(first.body.candles);
    expect(store.calls.some(call => call.startsWith('publish:'))).toBe(false);
    expect(registry.invalidate).not.toHaveBeenCalled();
    generate.mockRestore();
  });

  test('invalid scenario targets are rejected before a store write; an excessive preview is a Russian 422', async () => {
    const { server, store } = app();
    const program = defaultScenarioControls('0.80');
    const bad = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1'))
      .send({ config: form({ initialPrice: '0.80', tradable: false, simulationProgram: { ...program, maxPrice: '10' } }) });
    expect(bad.status).toBe(422);
    expect(store.calls).toEqual([]);
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1'))
      .send({ config: form({ initialPrice: '0.80', tradable: false, simulationProgram: program }) })).body;
    const preview = await request(server).get(`/api/v1/admin/listings/${created.id}/preview?horizon=growth&interval=1m`).set('Authorization', auth('admin-1'));
    expect(preview.status).toBe(422);
    expect(preview.body.error).toBe('PREVIEW_INTERVAL_TOO_FINE');
    expect(preview.body.message).toContain('интервал свечей');
  });

  test('publish needs a key and a draft revision; success invalidates the trading registry', async () => {
    const { server, store, registry } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    expect((await request(server).post(`/api/v1/admin/listings/${created.id}/publish`).set('Authorization', auth('admin-1')).send({ draftRevision: 1 })).status).toBe(400);
    const res = await request(server).post(`/api/v1/admin/listings/${created.id}/publish`).set('Authorization', auth('admin-1'))
      .send({ draftRevision: 1, publishKey: 'publish-key-00000001' });
    expect(res.status).toBe(200);
    expect(store.calls).toContain(`publish:${created.id}:1:publish-key-00000001:admin-1`);
    expect(registry.invalidate).toHaveBeenCalledTimes(1);
  });

  test('publish forwards the «without the timer» choice; any other timer value is a 400 before the store', async () => {
    const { server, store, registry } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    const bad = await request(server).post(`/api/v1/admin/listings/${created.id}/publish`).set('Authorization', auth('admin-1'))
      .send({ draftRevision: 1, publishKey: 'publish-key-00000002', countdown: 'later' });
    expect(bad.status).toBe(400);
    const staged = await request(server).post(`/api/v1/admin/listings/${created.id}/publish`).set('Authorization', auth('admin-1'))
      .send({ draftRevision: 1, publishKey: 'publish-key-00000002', countdown: 'staged' });
    expect(staged.status).toBe(200);
    expect(staged.body.countdown).toMatchObject({ state: 'staged' });
    expect(store.calls).toContain(`publish:${created.id}:1:publish-key-00000002:admin-1:staged`);
    expect(store.calls.some(call => call.includes(':later'))).toBe(false);
    expect(registry.invalidate).toHaveBeenCalledTimes(1);
  });

  test('the timer: start, pause and stop reach the store with the admin as actor and refresh the trading registry; bad actions and customers never do', async () => {
    const { server, store, registry } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    for (const action of ['start', 'pause', 'stop']) {
      const res = await request(server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('admin-1')).send({ action });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: created.id, changed: true, countdown: { state: action === 'start' ? 'running' : action === 'pause' ? 'paused' : 'staged' } });
      expect(res.headers['cache-control']).toBe('no-store');
    }
    expect(store.calls.filter(call => call.startsWith('countdown:'))).toEqual([
      `countdown:${created.id}:start:admin-1`, `countdown:${created.id}:pause:admin-1`, `countdown:${created.id}:stop:admin-1`,
    ]);
    expect(registry.invalidate).toHaveBeenCalledTimes(3);
    expect((await request(server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('admin-1')).send({ action: 'restart' })).status).toBe(400);
    expect((await request(server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('admin-1')).send({})).status).toBe(400);
    expect((await request(server).post('/api/v1/admin/listings/BAD ID/countdown').set('Authorization', auth('admin-1')).send({ action: 'start' })).status).toBe(404);
    expect(store.calls.filter(call => call.startsWith('countdown:'))).toHaveLength(3);
    const customer = app('USER');
    expect((await request(customer.server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('u1')).send({ action: 'start' })).status).toBe(403);
    expect(customer.store.calls).toEqual([]);
  });

  test('the timer: the store\'s refusals keep their codes (a passed date, an opened market); a store without the timer is a 503', async () => {
    const store = fakeStore();
    store.countdown = async (_id, action) => {
      throw new ListingStoreError(422, action === 'start' ? 'LISTING_TIME_PAST' : 'MARKET_OPEN', 'refused');
    };
    const { server } = app('ADMIN', store);
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    const past = await request(server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('admin-1')).send({ action: 'start' });
    expect([past.status, past.body.error]).toEqual([422, 'LISTING_TIME_PAST']);
    const open = await request(server).post(`/api/v1/admin/listings/${created.id}/countdown`).set('Authorization', auth('admin-1')).send({ action: 'pause' });
    expect([open.status, open.body.error]).toEqual([422, 'MARKET_OPEN']);
    const legacy = fakeStore();
    delete (legacy as Partial<ListingStore>).countdown;
    const old = app('ADMIN', legacy);
    const created2 = (await request(old.server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: form() })).body;
    const res = await request(old.server).post(`/api/v1/admin/listings/${created2.id}/countdown`).set('Authorization', auth('admin-1')).send({ action: 'start' });
    expect([res.status, res.body.error]).toEqual([503, 'COUNTDOWN_UNAVAILABLE']);
  });

  test('store failures map to clear statuses; an outage is 503, never a success', async () => {
    const store = fakeStore();
    store.list = async () => { throw new ListingStoreError(503, 'STORE_UNAVAILABLE', 'x'); };
    const { server } = app('ADMIN', store);
    expect((await request(server).get('/api/v1/admin/listings').set('Authorization', auth('admin-1'))).status).toBe(503);
  });
});

describe('Admin listing deletion', () => {
  test('unauthorized, stale, wrong confirmation and unavailable financial verification refuse writes', async () => {
    const { server, store } = app();
    const created = (await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1'))
      .send({config:form({tradable:false})})).body;
    const url = `/api/v1/admin/listings/${created.id}/delete`;
    const good = {symbol:'QAX',draftRevision:1,activeVersion:null,confirmation:'УДАЛИТЬ QAX'};
    expect((await request(server).post(url).send(good)).status).toBe(401);
    expect((await request(app('USER').server).post(url).set('Authorization',auth('user')).send(good)).status).toBe(403);
    expect((await request(server).post(url).set('Authorization',auth('admin-1')).send({...good,confirmation:'yes'})).status).toBe(400);
    expect((await request(server).post(url).set('Authorization',auth('admin-1')).send({...good,draftRevision:2})).status).toBe(409);
    expect((await request(server).post(url).set('Authorization',auth('admin-1')).send(good)).status).toBe(503);
    expect(store.calls.filter(c=>c.startsWith('delete:'))).toHaveLength(0);
  });
  test('all 6 financial tables verified and only exact listing deleted', async () => {
    const store = fakeStore(), record = { ...form({symbol:'QAX',tradable:false}), schemaVersion:1, seed:'qa-fixed' } as ListingConfig;
    store.drafts.set('qax-1',{draft:record,draftRevision:1});
    const zero={count:jest.fn().mockResolvedValue(0)};
    const prisma={user:{findUnique:jest.fn().mockResolvedValue({role:'ADMIN'})},
      order:zero, trade:zero, futuresOrder:zero, futuresPosition:zero, balance:zero, demoBalance:zero, demoOrder:zero, demoTrade:zero};
    const registry={invalidate:jest.fn(),ensureFresh:jest.fn()};
    const srv=express();srv.use(express.json());srv.use('/api/v1',adminListingsRouter(prisma as any,store,null,registry as any));
    const url='/api/v1/admin/listings/qax-1/delete';
    const payload={symbol:'QAX',draftRevision:1,activeVersion:null,confirmation:'УДАЛИТЬ QAX'};
    const r=await request(srv).post(url).set('Authorization',auth('admin-1')).send(payload);
    expect([r.status,r.body.deleted,r.body.symbol]).toEqual([200,true,'QAX']);
    expect(zero.count).toHaveBeenCalledTimes(8);
    expect(store.calls.filter(c=>c.startsWith('delete:'))).toEqual(['delete:qax-1:QAX:1:null:admin-1']);
    expect(registry.invalidate).toHaveBeenCalledTimes(1);
    expect(store.drafts.has('qax-1')).toBe(false);
  });
  test('nonzero trades block deletion with explicit reason', async () => {
    const store=fakeStore(),record={...form({symbol:'QAX',tradable:false}),schemaVersion:1,seed:'qa-fixed'} as ListingConfig;
    store.drafts.set('qax-1',{draft:record,draftRevision:1});
    const zero={count:jest.fn().mockResolvedValue(0)},nonzero={count:jest.fn().mockResolvedValue(1)};
    const prisma={user:{findUnique:jest.fn().mockResolvedValue({role:'ADMIN'})},order:zero,trade:nonzero,
      futuresOrder:zero,futuresPosition:zero,balance:zero,demoBalance:zero,demoOrder:zero,demoTrade:zero};
    const srv=express();srv.use(express.json());srv.use('/api/v1',adminListingsRouter(prisma as any,store,null));
    const r=await request(srv).post('/api/v1/admin/listings/qax-1/delete').set('Authorization',auth('admin-1'))
      .send({symbol:'QAX',draftRevision:1,activeVersion:null,confirmation:'УДАЛИТЬ QAX'});
    expect([r.status,r.body.error]).toEqual([422,'LISTING_HAS_ACTIVITY']);
    expect(store.calls.some(c=>c.startsWith('delete:'))).toBe(false);
  });
});

describe('Cloudflare store client', () => {
  test('https only (loopback http only outside production); token length enforced', () => {
    expect(() => new CloudflareListingStore('http://example.com', 'x'.repeat(40), fetch, false)).toThrow();
    expect(() => new CloudflareListingStore('http://127.0.0.1:8787', 'x'.repeat(40), fetch, true)).toThrow();
    expect(() => new CloudflareListingStore('http://127.0.0.1:8787', 'x'.repeat(40), fetch, false)).not.toThrow();
    expect(() => new CloudflareListingStore('https://market.voltextech.net', 'short', fetch, true)).toThrow();
  });
  test('sends the Bearer secret, If-Match and actor; never follows redirects; maps 409/422 and hides 5xx', async () => {
    const seen: RequestInit[] = [];
    const transport = jest.fn(async (_url: any, init: any) => { seen.push(init); return new Response(JSON.stringify({ error: 'DUPLICATE_TICKER', message: 'dup' }), { status: 409 }); });
    const store = new CloudflareListingStore('https://market.voltextech.net', 's'.repeat(40), transport as any, true);
    await expect(store.saveDraft('qax-1', { schemaVersion: 1 } as any, 3, 'admin-1')).rejects.toMatchObject({ status: 409, code: 'DUPLICATE_TICKER' });
    expect(transport.mock.calls[0][0]).toBe('https://market.voltextech.net/internal/listings/qax-1/draft');
    expect((seen[0].headers as any).Authorization).toBe(`Bearer ${'s'.repeat(40)}`);
    expect((seen[0].headers as any)['If-Match']).toBe('3');
    expect((seen[0].headers as any)['X-Voltex-Admin-Id']).toBe('admin-1');
    expect(seen[0].redirect).toBe('error');
    transport.mockImplementation(async () => new Response('boom', { status: 500 }));
    await expect(store.list()).rejects.toMatchObject({ status: 503, code: 'STORE_UNAVAILABLE' });
  });
});

describe('Admin → Listings: historical growth window drafts', () => {
  const { buildHistoricalGrowthProgram, historicalGrowthMaxPrice } = require('../../../shared/listingHistoricalGrowth');
  // Synthetic daily reference (not market data): 60 days, +40% … −20% swings around a rising line.
  const rows = Array.from({ length: 60 }, (_, d) => ({ date: new Date(Date.UTC(2020, 0, 1) + d * 86_400_000).toISOString().slice(0, 10), close: 100 * Math.exp(d * 0.07 + 0.15 * Math.sin(d / 3)) }));
  const growth = buildHistoricalGrowthProgram({ scenarioId: 'VHX-01-BTC', targetPeakGrowthPercent: '11872.45', rows,
    source: { provider: 'Coin Metrics', asset: 'BTC', quote: 'USD', metric: 'PriceUSD', dataKind: 'daily_reference', timeframe: '1d', sliceSha256: 'c'.repeat(64), license: 'CC-BY-NC-4.0' } });
  const windowForm = () => form({ symbol: 'vhx01', tradable: false, ownerAllocation: '0', initialPrice: '2', listingAt: '2026-10-02T00:00:00Z',
    simulationProgram: { ...defaultScenarioControls('2'), stages: [], first24hGainPercent: '0', afterGrowth: 'range', growth: 'historical-window', historicalGrowth: growth, maxPrice: historicalGrowthMaxPrice('2', '11872.45') } });

  test('the server accepts the window draft and keeps the preview bounded with or without a horizon', async () => {
    const { server } = app();
    const created = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: windowForm() });
    expect(created.status).toBe(201);
    expect(created.body.draft.simulationProgram).toMatchObject({ growth: 'historical-window', maxPrice: '239.449', stages: [] });
    // No horizon and a weekly interval: at most 30 days of candles, never the whole window.
    const loose = await request(server).get(`/api/v1/admin/listings/${created.body.id}/preview?at=2026-11-20T00:00:00Z&interval=1w`).set('Authorization', auth('admin-1'));
    expect(loose.status).toBe(200);
    expect(loose.body.candles.length).toBeLessThanOrEqual(4);
    const fragment = await request(server).get(`/api/v1/admin/listings/${created.body.id}/preview?horizon=window&fromDay=10&interval=4h`).set('Authorization', auth('admin-1'));
    expect(fragment.status).toBe(200);
    expect(fragment.body.scenarioSummary.historicalGrowth).toMatchObject({ scenarioId: 'VHX-01-BTC', fromDay: 10, toDay: 40, unit: 'SIMUSDT', clock: 'REAL_TIME' });
    const outside = await request(server).get(`/api/v1/admin/listings/${created.body.id}/preview?horizon=window&fromDay=59&interval=4h`).set('Authorization', auth('admin-1'));
    expect(outside.status).toBe(422);
  });

  test('a tradable window is refused before any store write; an owner allocation is the ordinary scenario parameter', async () => {
    const { server, store } = app();
    const tradable = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: { ...windowForm(), tradable: true } });
    expect(tradable.body.error).toBe('DEMO_ONLY');
    expect(store.calls).toEqual([]);
    const allocated = await request(server).post('/api/v1/admin/listings').set('Authorization', auth('admin-1')).send({ config: { ...windowForm(), ownerAllocation: '5' } });
    expect(allocated.status).toBe(201);
    expect(allocated.body.draft.ownerAllocation).toBe('5');
  });
});

describe('Private bot training reader', () => {
  const token = 'isolated-fixture-only-training-reader-key';
  const path = '/private/training/listings/';
  const oldToken = process.env.LISTING_TRAINING_READER_TOKEN;
  const oldGate = process.env.LISTING_QUEUE_TRAINING;

  beforeEach(() => {
    process.env.LISTING_TRAINING_READER_TOKEN = token;
    process.env.LISTING_QUEUE_TRAINING = 'isolated';
  });
  afterEach(() => {
    for (const [name, value] of Object.entries({
      LISTING_TRAINING_READER_TOKEN: oldToken, LISTING_QUEUE_TRAINING: oldGate,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  function fixture() {
    const state = initialQueue();
    const clock = { now: state.slots[0].at };
    const read = jest.fn(async () => state);
    const app = express().use(path, listingTrainingFeed(read, () => clock.now));
    const get = (slot: string, query = '') => request(app).get(path + slot + '/market-data' + query).set('Authorization', 'Bearer ' + token);
    return { state, clock, read, app, get };
  }

  test('reader is disabled by default, authenticated, cannot select future/preview, mutate or reach other markets', async () => {
    const { app, get, read } = fixture();
    const url = path + 'LQ-01/market-data';
    delete process.env.LISTING_QUEUE_TRAINING;
    expect((await get('LQ-01')).status).toBe(404);
    process.env.LISTING_QUEUE_TRAINING = 'isolated';
    delete process.env.LISTING_TRAINING_READER_TOKEN;
    expect((await get('LQ-01')).status).toBe(404);
    process.env.LISTING_TRAINING_READER_TOKEN = token;
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url).set('Authorization','Bearer fixture-other')).status).toBe(401);
    expect((await request(app).post(url).set('Authorization','Bearer '+token)).status).toBe(404);
    expect((await get('BTC')).status).toBe(404);
    for (const query of ['?view=preview','?beforeMs=9999999999999','?beforeMs=-1','?interval=1s','?limit=1001','?limit=0']) {
      expect((await get('LQ-01',query)).status).toBe(400);
    }
    expect(read).not.toHaveBeenCalled();
    read.mockRejectedValueOnce(new Error('simulated worker outage'));
    expect((await get('LQ-01')).status).toBe(503);
  });

  test('pending, opening price and first closed quote respect the actual start including subsecond offsets', async () => {
    const { clock, state, get } = fixture();
    const slot = state.slots[0];
    const start = slot.at + 317;
    clock.now = start + 100000;
    expect((await get(slot.id)).body).toMatchObject({phase:'pending', quote:null, candles:[]});
    slot.startedAt = start;
    slot.status = 'ACTIVE';
    clock.now = start + 59999;
    expect((await get(slot.id)).body).toMatchObject({phase:'running', quote:{atMs:start,basis:'opening_price',price:Number(slot.training.initialPrice)}, candles:[]});
    clock.now = start + 120000;
    const { body, headers } = await get(slot.id,'?limit=1');
    expect(headers['cache-control']).toContain('no-store');
    expect(body.nextBeforeMs).toBe(start+60000);
    expect(body.quote).toEqual({basis:'minute_close', price:body.candles[0].close, atMs:clock.now});
    const older = (await get(slot.id,'?limit=1&beforeMs='+body.nextBeforeMs)).body;
    expect(older.candles[0].open).toBe(Number(slot.training.initialPrice));
    expect(older.quote.atMs).toBe(start+60000);
    expect(older.nextBeforeMs).toBeNull();
    expect((await get(slot.id,'?interval=1d')).body).toMatchObject({candles:[],quote:body.quote});
  });

  test('bot reads all 120 histories over HTTP, paginates without gaps and receives the verified final minute quote', async () => {
    const { clock, state, get } = fixture();
    for (const [i, slot] of state.slots.entries()) {
      slot.startedAt = slot.at;
      slot.status = 'ACTIVE';
      const end = slot.at + slot.training.hours * 3600000;
      clock.now = end + 100000;
      let lastPrice = 0;
      for (const interval of TRAINING_INTERVALS) {
        let cursor: number | null = null;
        const pages: string[] = [];
        let count = 0;
        do {
          const res = await get(slot.id, '?interval='+interval+'&limit=1000'+(cursor===null?'':'&beforeMs='+cursor));
          expect(res.status).toBe(200);
          const page = res.body;
          expect(page).toMatchObject({ slot:slot.id, pair:slot.pair, source:'SYNTHETIC_BOT_TRAINING', tradable:false });
          if (cursor === null) {
            if (interval==='1m') lastPrice = page.candles[page.candles.length-1].close;
            expect(page.quote).toEqual({basis:'minute_close',price:lastPrice,atMs:end});
            expect(page.phase).toBe('complete');
          }
          expect(page.candles.length).toBeGreaterThan(0);
          expect(page.candles.length).toBeLessThanOrEqual(1000);
          count += page.candles.length;
          pages.push(page.candles.map((bar:unknown) => JSON.stringify(bar)+'\n').join(''));
          if (page.nextBeforeMs !== null) expect(page.nextBeforeMs).toBeLessThan(cursor ?? clock.now);
          cursor = page.nextBeforeMs;
        } while (cursor !== null);
        const digest = createHash('sha256').update(pages.reverse().join('')).digest('hex');
        expect({count,sha256:digest}).toEqual(expect.objectContaining({
          count:expected.episodes[i].series[interval].count,
          sha256:expected.episodes[i].series[interval].sha256,
        }));
      }
    }
  }, 300000);
});
