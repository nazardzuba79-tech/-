const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { DatabaseSync } = require('node:sqlite');
const { setTimeout: delay } = require('node:timers/promises');
const express = require('express');
const request = require('supertest');
const { buildSync } = require('esbuild');
const { loadRuntime, localStorage } = require('../../scripts/replay-training-listings.cjs');
const { createQueueReplay } = require('../../scripts/history20/queue-replay.cjs');
const { loadPack, open, HIST, STRESS } = require('../../scripts/history20/long-term-replay.cjs');
const { records } = require('../../src/shared/history20Regimes.json');
const runtime = loadRuntime();
const day = 86400000,
  minute = 60000;
const root = path.resolve(__dirname, '../..');
const token = 'integration-test-private-reader-only';
function loadRouter() {
  const built = buildSync({
    entryPoints: [path.join(root, 'src/api/routes/listingTrainingFeed.ts')],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    packages: 'external',
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', '__dirname', built.outputFiles[0].text)(
    mod,
    mod.exports,
    require,
    path.join(root, 'src/api/routes'),
  );
  return mod.exports.listingTrainingFeed;
}
// Public CI has no distribution rights for the archive. Replace only the verified pack input.
function qaPack() {
  if (process.env.HISTORY20_PRIVATE_REGIME_DIR) return loadPack(process.env.HISTORY20_PRIVATE_REGIME_DIR);
  return new Map(
    records.map((r) => [
      r.id,
      {
        minutes: r.rows,
        candles(start, base, _seed, _frame, end, limit) {
          const stop = Math.min((end - start) / minute, r.rows - 1),
            first = Math.max(0, stop - limit + 1);
          return Array.from({ length: stop - first + 1 }, (_, i) => ({
            time: start / 1000 + (first + i) * 60,
            open: base,
            high: base * 1.01,
            low: base * 0.99,
            close: base,
            volume: (first + i) % 5,
          }));
        },
      },
    ]),
  );
}
test('existing queue dispatches exactly twenty private long-term sessions; bots read persisted history', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'history20-queue-'));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const previous = {};
  for (const [key, value] of Object.entries({
    HISTORY20_QUEUE_REPLAY_DIR: dir,
    LISTING_QUEUE_TRAINING: 'isolated',
    LISTING_TRAINING_READER_TOKEN: token,
  })) {
    previous[key] = process.env[key];
    process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const storeDb = new DatabaseSync(':memory:');
  t.after(() => storeDb.close());
  const store = localStorage(storeDb);
  let now = runtime.QUEUE_ANCHOR,
    loads = 0;
  const queue = new runtime.ListingQueueController(
    store,
    { LISTING_QUEUE_TRAINING: 'isolated' },
    () => false,
    () => now,
  );
  const initial = await queue.view(),
    identity = initial.slots.map((s) => [
      s.at,
      s.market,
      s.pair,
      s.training.name,
      s.training.logo,
      s.training.initialPrice,
      s.training.seed,
    ]);
  assert.equal(initial.slots[0].market, 'MRVE');
  assert.equal(initial.slots[0].at, Date.parse('2026-12-20T13:00:00Z'));
  assert.equal(new Set(initial.slots.map((s) => s.training.seed)).size, 20);
  const pack = qaPack();
  const make = () =>
    createQueueReplay(dir, () => {
      loads++;
      return pack;
    });
  let bridge = make();
  const factory = loadRouter();
  const app = express().use(
    '/private/training/listings',
    factory(
      () => queue.view(),
      () => now,
      () => ({ read: (...args) => bridge.read(...args) }),
    ),
  );
  const route = (s, query = '') => '/private/training/listings/' + s.id + '/market-data' + query;
  const get = (s, query = '') =>
    request(app)
      .get(route(s, query))
      .set('Authorization', 'Bearer ' + token);
  assert.equal((await request(app).get(route(initial.slots[0]))).status, 401);
  assert.equal(
    (
      await request(app)
        .post(route(initial.slots[0]))
        .set('Authorization', 'Bearer ' + token)
    ).status,
    404,
  );
  // No launch by dates alone, even after the scheduled date.
  await bridge.sync(initial, initial.slots.at(-1).at + day);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(loads, 0);
  for (const slot of initial.slots) assert.equal((await get(slot)).body.phase, 'pending');
  for (const action of ['approve', 'enable'])
    await queue.command({ action, revision: (await queue.view()).revision }, 'integration-test');
  for (const [i, slot] of initial.slots.entries()) {
    now = slot.at;
    assert.equal(now, initial.slots[0].at + i * 480 * 3600000);
    await queue.alarm();
    const q = await queue.view();
    assert.equal(q.slots[i].startedAt, now);
    await bridge.sync(q, now);
    const response = await get(slot);
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.quote, {
      price: Number(slot.training.initialPrice),
      atMs: now,
      basis: 'opening_price',
    });
    assert.deepEqual(response.body.candles, []);
    assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith('.sqlite')).length, i + 1);
    if (i === 9) bridge = make(); // discard all consumer process state mid-calendar
  }
  const final = await queue.view();
  assert.equal(final.reason, 'COMPLETE');
  assert.equal(final.enabled, false);
  assert.deepEqual(
    final.slots.map((s) => [
      s.at,
      s.market,
      s.pair,
      s.training.name,
      s.training.logo,
      s.training.initialPrice,
      s.training.seed,
    ]),
    identity,
  );
  now += 90 * day + minute;
  await bridge.sync(final, now);
  await bridge.sync(final, now);
  assert.equal(loads, 2);
  const file = (s) => path.join(dir, s.id + '.sqlite');
  for (const slot of final.slots) {
    const db = open(file(slot), { readOnly: true });
    try {
      const asset = db.prepare('SELECT * FROM asset').get();
      assert.equal(asset.seed, slot.training.seed);
      assert.equal(asset.symbol, slot.market);
      assert.equal(asset.price, Number(slot.training.initialPrice));
      assert.equal(asset.start, slot.at / 1000);
      assert.ok(asset.days >= 5 && asset.days <= 7 && asset.growth >= 7285 && asset.growth <= 12756);
      const episodes = db.prepare('SELECT * FROM episodes ORDER BY id').all();
      assert.equal(episodes[0].source, STRESS);
      assert.ok(episodes.length >= 3);
      assert.equal(episodes[1].start, (slot.at + asset.days * day) / 1000);
      assert.equal(episodes[1].base, asset.price * (1 + asset.growth / 100));
      assert.ok(episodes.slice(1).every((e) => e.source === HIST && e.sha256 && e.provider));
      const { n, min, max } = db.prepare('SELECT count(*) n,min(time) min,max(time) max FROM minutes').get();
      assert.equal(n, (now - slot.at) / minute);
      assert.equal(min, slot.at / 1000);
      assert.equal(max, now / 1000 - 60);
      const { body, status } = await get(slot, '?limit=3');
      assert.equal(status, 200);
      assert.equal(body.phase, 'running');
      assert.equal(body.tradable, false);
      assert.equal(body.pair, slot.pair);
      assert.equal(body.candles.length, 3);
      assert.equal(body.quote.price, body.candles.at(-1).close);
      assert.equal(body.quote.atMs, now);
      assert.equal(body.episodes.at(-1).sha256, episodes.at(-1).sha256);
      const older = await get(slot, '?limit=2&beforeMs=' + body.nextBeforeMs);
      assert.equal(older.body.candles.at(-1).time + 60, body.candles[0].time);
    } finally {
      db.close();
    }
  }
  // Manual stop and retirement survive a consumer restart and another poll.
  for (const [i, status] of ['stopped', 'removed'].entries()) {
    const db = open(file(final.slots[i]));
    try {
      db.prepare('UPDATE asset SET status=?').run(status);
    } finally {
      db.close();
    }
  }
  bridge = make();
  now += minute;
  await bridge.sync(final, now);
  for (const [i, phase] of ['stopped', 'removed', 'running'].entries()) {
    const result = (await get(final.slots[i])).body;
    assert.equal(result.phase, phase);
    assert.equal(result.quote.atMs, i === 2 ? now : now - minute);
  }
  const broken = structuredClone(final);
  broken.slots[1] = broken.slots[0];
  await assert.rejects(bridge.sync(broken, now + minute), /Invalid training queue receipt/);
  assert.equal((await queue.view()).revision, final.revision);
});

test('default private HTTP wiring consumes a committed receipt on startup; production rejects the opt-in', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'history20-reader-'));
  const overrides = {
    HISTORY20_QUEUE_REPLAY_DIR: directory,
    LISTING_QUEUE_TRAINING: 'isolated',
    LISTING_TRAINING_READER_TOKEN: token,
    NODE_ENV: 'production',
  };
  const saved = Object.fromEntries(Object.keys(overrides).map((k) => [k, process.env[k]]));
  Object.assign(process.env, overrides);
  t.after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(directory, { force: true, recursive: true });
  });
  const queue = runtime.initialQueue(),
    slot = queue.slots[0],
    now = slot.at + 3 * minute;
  slot.status = 'ACTIVE';
  slot.startedAt = slot.at;
  let reads = 0;
  const makeApp = () =>
    express().use(
      loadRouter()(
        async () => {
          reads++;
          return queue;
        },
        () => now,
      ),
    );
  const fetch = (app) =>
    request(app)
      .get('/LQ-01/market-data')
      .set('Authorization', 'Bearer ' + token);
  assert.equal((await fetch(makeApp())).status, 503);
  assert.equal(reads, 0);
  if (!process.env.HISTORY20_PRIVATE_REGIME_DIR) return; // Only the private suite mounts real archives.
  process.env.NODE_ENV = 'test';
  const app = makeApp();
  let response;
  for (let i = 0; i < 50; i++) {
    response = await fetch(app);
    if (response.status === 200) break;
    await delay(20);
  }
  assert.equal(response.status, 200);
  assert.equal(response.body.candles.length, 3);
  assert.equal(response.body.episodes[0].source, STRESS);
  assert.deepEqual(
    fs.readdirSync(directory).filter((f) => f.endsWith('.sqlite')),
    ['LQ-01.sqlite'],
  );
});
