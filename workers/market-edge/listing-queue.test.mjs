import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import replayTools from '../../scripts/replay-training-listings.cjs';
const { loadRuntime, localStorage, replay } = replayTools;
const runtime = loadRuntime();
const {
  initialQueue,
  QUEUE_INTERVAL: I,
  QUEUE_ANCHOR: A,
  ListingQueueController,
  trainingListings,
} = runtime;
function rig(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lq-training-')),
    file = join(dir, 'state.sqlite');
  let db = new DatabaseSync(file),
    store = localStorage(db);
  const env = { LISTING_QUEUE_TRAINING: 'isolated' },
    local = { now: A, conflict: false };
  const make = () =>
    new ListingQueueController(
      store,
      env,
      () => local.conflict,
      () => local.now,
    );
  let q = make();
  const read = () => q.view();
  async function cmd(action, params = {}) {
    return q.command({ action, revision: (await read()).revision, ...params }, 'qa');
  }
  async function arm() {
    await cmd('approve');
    await cmd('enable');
  }
  t.after(() => {
    db.close();
    rmSync(dir, { force: true, recursive: true });
  });
  return {
    local,
    env,
    read,
    cmd,
    arm,
    make,
    alarm: () => q.alarm(),
    get: (k) => store.get(k),
    restart() {
      db.close();
      db = new DatabaseSync(file);
      store = localStorage(db);
      q = make();
    },
  };
}
test('20 distinct configured training markets, private quote, logos, seeds, regime durations and exact calendar', async (t) => {
  const h = rig(t),
    q = await h.read();
  assert.equal(q.enabled, false);
  assert.equal(q.approved, false);
  assert.equal(q.slots.length, 20);
  for (const key of ['slot', 'name', 'ticker', 'seed', 'logo', 'regime'])
    assert.equal(new Set(trainingListings.map((d) => d[key])).size, 20);
  const logos = new Set();
  for (const [i, s] of q.slots.entries()) {
    assert.equal(s.training.regime, 'G' + String(i + 1).padStart(2, '0'));
    assert.equal(s.at, A + (i + 1) * I);
    assert.equal(s.status, 'READY');
    assert.equal(s.startedAt, null);
    assert.equal(s.pair, s.market + '/SIMUSDT');
    assert.ok(Number(s.training.initialPrice) > 0);
    const img = readFileSync(new URL('../../frontend/public' + s.training.logo, import.meta.url));
    for (const size of [32, 128, 256, 512]) {
      const filename = size === 128 ? s.training.logo : s.training.logo.replace('/listing-training/', '/listing-training/' + size + '/');
      const bytes = size === 128 ? img : readFileSync(new URL('../../frontend/public' + filename, import.meta.url));
      assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
      assert.equal(bytes.readUInt32BE(16), size);
      assert.equal(bytes.readUInt32BE(20), size);
    }
    logos.add(createHash('sha256').update(img).digest('hex'));
  }
  assert.equal(logos.size, 20);
  assert.equal(new Date(q.slots[0].at).toISOString(), '2026-12-20T13:00:00.000Z');
  assert.equal(new Date(q.slots[19].at).toISOString(), '2028-01-04T13:00:00.000Z');
  assert.equal(await h.get('alarm'), undefined);
});
test('requires isolated switch and separate approval; no early starts, network, or financial permissions', async (t) => {
  const h = rig(t);
  await assert.rejects(h.cmd('enable'), /ACTIVATION_OFF/);
  await h.cmd('approve');
  delete h.env.LISTING_QUEUE_TRAINING;
  await assert.rejects(h.cmd('enable'), /ACTIVATION_OFF/);
  h.env.LISTING_QUEUE_TRAINING = 'isolated';
  await h.cmd('enable');
  await h.alarm();
  assert.equal((await h.read()).slots[0].startedAt, null);
  assert.equal(await h.get('alarm'), A + I);
  delete h.env.LISTING_QUEUE_TRAINING;
  h.local.now = A + I;
  await h.alarm();
  assert.equal((await h.read()).enabled, false);
  assert.equal(await h.get('alarm'), undefined);
});
test('all 20 starts survive duplicate delivery, runtime jitter, restarts and parallel workers exactly 480h apart', async (t) => {
  const h = rig(t);
  await h.arm();
  for (let i = 1; i <= 20; i++) {
    const due = A + i * I;
    assert.equal(await h.get('alarm'), due);
    h.local.now = due + 210;
    if (i % 2 === 0) h.restart();
    await Promise.all([h.alarm(), h.make().alarm()]);
    await h.alarm();
    const q = await h.read();
    assert.equal(q.slots.filter((s) => s.startedAt !== null).length, i);
    assert.equal(q.slots[i - 1].startedAt, due);
    assert.equal(q.revision, 2 + i);
    const audit = await h.get('listing-queue:bot-training:v1:audit:' + q.revision);
    assert.equal(audit.at, h.local.now);
    assert.equal(audit.startedAt, due);
  }
  assert.equal((await h.read()).reason, 'COMPLETE');
  assert.equal(await h.get('alarm'), undefined);
});
test('rollback on partial transaction, then one durable training start', async (t) => {
  const h = rig(t);
  await h.arm();
  const store = localStorage(new DatabaseSync(':memory:'));
  await assert.rejects(
    store.transaction(async (tx) => {
      await tx.put('attempt', 1);
      await tx.setAlarm(A);
      throw Error('fault');
    }),
    /fault/,
  );
  assert.equal(await store.get('attempt'), undefined);
  assert.equal(await store.get('alarm'), undefined);
  h.local.now = A + I;
  await h.alarm();
  h.restart();
  await h.alarm();
  assert.equal((await h.read()).revision, 3);
});
test('late alarm pauses without catch-up; proposed schedule is read-only; past starts and stale revisions fenced', async (t) => {
  const h = rig(t);
  await h.arm();
  h.local.now = A + I;
  await h.alarm();
  const first = (await h.read()).slots[0];
  h.local.now = A + 4 * I;
  await h.alarm();
  const missed = await h.read();
  assert.equal(missed.reason, 'RESCHEDULE_REQUIRED');
  assert.equal(missed.enabled, false);
  const preview = await h.cmd('suggest', { slot: 'LQ-02' });
  assert.deepEqual(await h.read(), missed);
  const moved = await h.cmd('reschedule', { slot: 'LQ-02', at: preview.slots[1].at });
  assert.equal(moved.approved, false);
  assert.deepEqual(moved.slots[0], first);
  await assert.rejects(
    h
      .make()
      .command(
        { action: 'reschedule', revision: missed.revision, slot: 'LQ-02', at: preview.slots[1].at },
        'stale',
      ),
    /REVISION_CONFLICT/,
  );
  await assert.rejects(h.cmd('reschedule', { slot: 'LQ-01', at: h.local.now + I }), /INVALID_FUTURE_SLOT/);
  await assert.rejects(
    h.cmd('reschedule', { slot: 'LQ-03', at: moved.slots[1].at + 1 }),
    /INTERVAL_TOO_SHORT/,
  );
  h.local.conflict = true;
  await assert.rejects(h.cmd('approve'), /PAIR_CONFLICT/);
});
test('pause preserves opened training data, rechecks at dispatch and rejects real asset commands', async (t) => {
  const h = rig(t);
  await h.arm();
  h.local.now = A + I;
  await h.alarm();
  const active = (await h.read()).slots[0];
  await h.cmd('pause');
  await h.alarm();
  assert.deepEqual((await h.read()).slots[0], active);
  await h.cmd('enable');
  h.local.conflict = true;
  h.local.now = A + 2 * I;
  await h.alarm();
  assert.equal((await h.read()).slots[1].startedAt, null);
  assert.equal((await h.read()).enabled, false);
  assert.ok(
    !runtime.queueCommand.safeParse({ action: 'assign', slot: 'LQ-01', market: 'BTC', revision: 0 }).success,
  );
});
test('offline replay: 20 complete episodes, 120 deterministic streams, six timeframes agree with minute OHLCV', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lq-bars-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = await replay(join(dir, 'a'), null),
    b = await replay(join(dir, 'b'), null);
  assert.deepEqual(a, b);
  const expected = JSON.parse(
    readFileSync(new URL('../../docs/qa/listing-queue/replay-manifest.json', import.meta.url), 'utf8'),
  );
  assert.deepEqual(a, expected.episodes);
  const distinct = new Set();
  for (const episode of a) {
    const load = (interval) =>
      readFileSync(join(dir, 'a', episode.series[interval].filename), 'utf8')
        .trim()
        .split('\n')
        .map(JSON.parse);
    const minutes = load('1m'),
      start = Date.parse(episode.start);
    assert.equal(minutes.length, episode.hours * 60);
    assert.equal(minutes[0].time * 1000, start);
    assert.equal(minutes[0].open, Number(trainingListings.find((d) => d.slot === episode.slot).initialPrice));
    assert.equal(minutes.at(-1).time * 1000, start + episode.hours * 3600000 - 60000);
    const first = minutes[0].open;
    distinct.add(
      minutes
        .slice(0, 20)
        .map((c) => (c.close / first).toFixed(5))
        .join(','),
    );
    const asset = runtime.trainingAsset(episode.slot, start);
    assert.equal(asset.isTradable, false);
    assert.equal(asset.isTestAsset, true);
    assert.deepEqual(runtime.trainingCandles(episode.slot, start, start - 1, '1m'), []);
    for (const [tf, sec] of Object.entries({
      '1m': 60,
      '5m': 300,
      '15m': 900,
      '1h': 3600,
      '4h': 14400,
      '1d': 86400,
    })) {
      const aggregate = new Map();
      for (const bar of minutes) {
        assert.ok(
          bar.low > 0 &&
            bar.low <= Math.min(bar.open, bar.close) &&
            bar.high >= Math.max(bar.open, bar.close) &&
            bar.volume >= 0,
        );
        const bucket = Math.floor(bar.time / sec) * sec,
          old = aggregate.get(bucket);
        if (!old) aggregate.set(bucket, { ...bar, time: bucket });
        else {
          old.high = Math.max(old.high, bar.high);
          old.low = Math.min(old.low, bar.low);
          old.close = bar.close;
          old.volume += bar.volume;
        }
      }
      const series = load(tf);
      assert.equal(series.length, aggregate.size);
      for (const bar of series) {
        const exp = aggregate.get(bar.time);
        assert.ok(exp);
        for (const k of ['open', 'high', 'low', 'close'])
          assert.equal(bar[k], exp[k], episode.slot + ' ' + tf + ' ' + k);
        assert.ok(
          Math.abs(exp.volume - bar.volume) < (0.00011 * sec) / 60,
          episode.slot + ' ' + tf + ' volume',
        );
      }
      assert.deepEqual(
        runtime.trainingCandles(episode.slot, start, start + (episode.hours + 100) * 3600000, tf, 1),
        series.slice(-1),
      );
    }
  }
  assert.equal(distinct.size, 20);
});

test('persisted slots keep their execution state across a branding update', async () => {
  const saved = structuredClone(initialQueue());
  Object.assign(saved, { revision: 9, enabled: true, approved: true });
  const expected = structuredClone(saved);
  for (const slot of saved.slots) {
    slot.market = slot.training.ticker = 'OLD';
    slot.pair = slot.training.pair = 'OLD/SIMUSDT';
    slot.training.name = 'Former name';
    slot.training.logo = '/old.png';
    assert.match(expected.slots.find(s => s.id === slot.id).market, /^[A-Z]{4,5}$/);
  }
  const contents = new Map([['listing-queue:bot-training:v1', saved]]);
  const tx = { get: key => contents.get(key), put: (key, value) => contents.set(key, value),
    deleteAlarm() {}, setAlarm() {} };
  const controller = new ListingQueueController({ ...tx, transaction: run => run(tx) },
    { LISTING_QUEUE_TRAINING: 'isolated' }, () => false);
  assert.deepEqual(await controller.view(), expected);
  assert.equal(contents.get('listing-queue:bot-training:v1').slots[0].market, 'OLD');
  const paused = await controller.command({ action: 'pause', revision: 9 }, 'test');
  assert.deepEqual(paused.slots, expected.slots);
  assert.deepEqual(contents.get('listing-queue:bot-training:v1:audit:10').changes, []);
});
