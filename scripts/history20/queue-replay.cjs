// Local consumer of the existing scheduler's committed receipts; never sends scheduler commands.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setImmediate: yieldToReaders } = require('node:timers/promises');
const definitions = require('../../src/shared/trainingListingDefinitions.json');
const { timeframeBucketStart, timeframeSpec } = require('../../frontend/src/lib/chartTimeframes.ts');
const { initNew, open, advance, candles, loadPack } = require('./long-term-replay.cjs');

function receipts(queue) {
  if (!Array.isArray(queue?.slots) || queue.slots.length !== definitions.length)
    throw Error('Incomplete queue');
  return definitions.map((d, i) => {
    const s = queue.slots[i],
      t = s?.training;
    if (
      s?.id !== d.slot ||
      s.market !== d.ticker ||
      s.pair !== d.ticker + '/SIMUSDT' ||
      ['slot', 'ticker', 'name', 'logo', 'seed', 'initialPrice'].some((k) => t?.[k] !== d[k]) ||
      !Number.isSafeInteger(s.at) ||
      s.at <= 0 ||
      !(
        (s.status === 'READY' && s.startedAt === null) ||
        (s.status === 'ACTIVE' && s.startedAt === s.at && s.at % 60000 === 0)
      )
    )
      throw Error('Invalid training queue receipt: ' + d.slot);
    return s;
  });
}
function config(slot) {
  const { ticker: symbol, seed, initialPrice } = slot.training;
  // Versioned deterministic assignment. The catalogue already owns the seed and opening price.
  const hash = createHash('sha256')
    .update('queue-stress-v1:' + seed)
    .digest();
  return {
    symbol,
    seed,
    price: Number(initialPrice),
    start: slot.startedAt / 1000,
    days: 5 + (hash.readUInt32BE(0) % 3),
    growth: 7285 + (hash.readUInt32BE(4) % (12756 - 7285 + 1)),
  };
}
function checkAsset(db, slot) {
  const asset = db.prepare('SELECT * FROM asset').get();
  if (
    !asset ||
    asset.quote !== 'SIMUSDT' ||
    asset.scope !== 'PRIVATE_BOT_TRAINING' ||
    asset.tradable !== 0 ||
    Object.entries(config(slot)).some(([key, value]) => asset[key] !== value)
  )
    throw Error('Replay identity mismatch: ' + slot.id);
  return asset;
}
function createQueueReplay(directory, verifiedPack) {
  if (process.env.NODE_ENV === 'production' || !path.isAbsolute(directory))
    throw Error('Expected a private absolute replay directory');
  let pack;
  const file = (slot) => path.join(directory, slot.id + '.sqlite');
  async function sync(queue, nowMs) {
    const end = Math.floor(nowMs / 60000) * 60;
    const active = receipts(queue).filter((s) => s.status === 'ACTIVE' && s.startedAt <= nowMs);
    if (!active.length) return;
    pack ??= verifiedPack();
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const failures = [];
    for (const slot of active) {
      let db;
      try {
        if (!fs.existsSync(file(slot))) {
          try {
            initNew(file(slot), config(slot));
          } catch (e) {
            if (e.code !== 'EEXIST') throw e;
          }
        }
        db = open(file(slot));
        const asset = checkAsset(db, slot);
        let next = db.prepare('SELECT max(time)+60 AS next FROM minutes').get().next ?? asset.start;
        while (next < end && db.prepare('SELECT status FROM asset').get().status === 'running') {
          next = Math.min(next + 1440 * 60, end);
          advance(db, pack, next);
          await yieldToReaders();
        }
      } catch (e) {
        failures.push(new Error(slot.id + ': ' + e.message));
      } finally {
        db?.close();
      }
    }
    if (failures.length) throw new AggregateError(failures, failures.map((e) => e.message).join('; '));
  }
  function read(queue, id, interval, limit, asOf) {
    const slot = receipts(queue).find((s) => s.id === id);
    const meta = {
      slot: id,
      pair: slot.pair,
      interval,
      asOf,
      source: 'HISTORY20_LONG_TERM_REPLAY',
      tradable: false,
    };
    if (slot.status !== 'ACTIVE' || asOf < slot.startedAt)
      return { ...meta, phase: 'pending', quote: null, candles: [], nextBeforeMs: null };
    const db = open(file(slot), { readOnly: true });
    try {
      db.exec('BEGIN');
      const asset = checkAsset(db, slot);
      const last = db
        .prepare('SELECT time,close FROM minutes WHERE time<? ORDER BY time DESC LIMIT 1')
        .get(Math.floor(asOf / 60000) * 60);
      const end = last ? last.time + 60 : asset.start;
      if (asset.status === 'running' && end < Math.floor(asOf / 60000) * 60)
        throw Error('Awaiting closed minutes');
      const terminal = asset.status !== 'running';
      const size = timeframeSpec(interval).seconds;
      const bucketEnd = timeframeBucketStart(end, interval);
      // Include a sealed final partial bucket only after a manual stop/retirement.
      const latest = db.prepare('SELECT max(time) AS time FROM minutes').get().time;
      const cutoff = terminal && last?.time === latest ? end : bucketEnd;
      const from = Math.max(asset.start, timeframeBucketStart(cutoff - 1, interval) - (limit - 1) * size);
      const bars = from < cutoff ? [...candles(db, interval, from, cutoff)] : [];
      const sources = db
        .prepare('SELECT * FROM episodes WHERE start<? AND start+length*60>? ORDER BY id')
        .all(end, Math.min(from, end - 60));
      return {
        ...meta,
        phase: terminal ? asset.status : 'running',
        availableThroughMs: end * 1000,
        quote: last
          ? { price: last.close, atMs: end * 1000, basis: 'minute_close' }
          : { price: asset.price, atMs: slot.startedAt, basis: 'opening_price' },
        candles: bars,
        episodes: sources,
        nextBeforeMs: bars.length && from > asset.start ? from * 1000 : null,
      };
    } finally {
      db.close();
    }
  }
  return { sync, read };
}

// One clock per private reader process; overlapping instances converge in the same slot ledger.
function startQueueReplay(readQueue, clock) {
  const bridge = createQueueReplay(process.env.HISTORY20_QUEUE_REPLAY_DIR, () =>
    loadPack(process.env.HISTORY20_PRIVATE_REGIME_DIR),
  );
  async function tick() {
    try {
      await bridge.sync(await readQueue(), clock());
    } catch (e) {
      console.error('Private History20 queue:', e.message);
    } finally {
      setTimeout(tick, 60000 - (clock() % 60000)).unref();
    }
  }
  void tick();
  return bridge;
}
module.exports = { createQueueReplay, startQueueReplay };
