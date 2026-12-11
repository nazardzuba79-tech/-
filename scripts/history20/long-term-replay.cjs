// Private, pull-driven simulation. Nothing in the exchange imports this module.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { loadRuntime } = require('../replay-training-listings.cjs');
const { lastClosedMinute } = require('./nryia-continuation.cjs');
const catalog = require('../../src/shared/history20Regimes.json');
const {
  isChartTimeframe,
  timeframeBucketStart,
  timeframeBucketEnd,
} = require('../../frontend/src/lib/chartTimeframes.ts');

const DAY = 1440;
const APP = 0x48323031;
const HIST = 'HISTORICAL_OHLCV_REPLAY';
const STRESS = 'MODEL_STRESS_V1';
const digest = (data) => createHash('sha256').update(data).digest('hex');
const seriesPin = digest(JSON.stringify(catalog));
const fields = ['time', 'open', 'high', 'low', 'close', 'volume'];
function offline() {
  if (process.env.NODE_ENV === 'production') throw Error('Private training only');
}
function loadPack(dir) {
  offline();
  return loadRuntime().loadRegimePack(dir);
}
function minuteTime(time) {
  return (
    Number.isSafeInteger(time) &&
    time >= 0 &&
    time % 60 === 0 &&
    Number.isFinite(new Date(time * 1000).getTime())
  );
}
function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function open(file, { readOnly = false } = {}) {
  offline();
  const uri = require('node:url').pathToFileURL(path.resolve(file));
  uri.searchParams.set('mode', readOnly ? 'ro' : 'rw');
  const db = new DatabaseSync(uri.href);
  try {
    if (
      db.prepare('PRAGMA application_id').get().application_id !== APP ||
      db.prepare('SELECT pin FROM asset').get()?.pin !== seriesPin
    )
      throw Error('Incompatible replay database or catalog');
    db.exec('PRAGMA busy_timeout=5000');
    if (!readOnly) db.exec('PRAGMA journal_mode=WAL');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
function init(file, config, imported) {
  offline();
  const { symbol, seed, start, price, days, growth } = config;
  if (
    !/^[A-Z][A-Z0-9]{1,15}$/.test(symbol) ||
    typeof seed !== 'string' ||
    !seed.trim() ||
    !minuteTime(start) ||
    !Number.isFinite(price) ||
    price <= 0
  )
    throw Error('Invalid asset, seed, minute or price');
  if (symbol === 'NRYIA' && !imported) throw Error('NRYIA requires its existing private continuation');
  if (
    !imported &&
    (!Number.isInteger(days) ||
      days < 5 ||
      days > 7 ||
      !Number.isFinite(growth) ||
      growth < 7285 ||
      growth > 12756)
  )
    throw Error('Stress ranges: 5–7 days and +7285–12756%');
  const tmp = path.join(path.dirname(file), '.' + randomUUID() + '.sqlite');
  fs.closeSync(fs.openSync(tmp, 'wx', 0o600));
  try {
    const db = new DatabaseSync(tmp);
    try {
      db.exec(`PRAGMA application_id=${APP};
        CREATE TABLE asset(symbol TEXT PRIMARY KEY, quote TEXT CHECK(quote='SIMUSDT'), scope TEXT, tradable INTEGER CHECK(tradable=0),
          seed TEXT, start INTEGER, price REAL, days INTEGER, growth REAL, pin TEXT, anchor TEXT, status TEXT);
        CREATE TABLE episodes(id INTEGER PRIMARY KEY, start INTEGER UNIQUE, source TEXT, regime TEXT, pair TEXT,
          sourceStart TEXT, sourceEnd TEXT, sha256 TEXT, provider TEXT, rights TEXT, base REAL, length INTEGER);
        CREATE TABLE minutes(time INTEGER PRIMARY KEY, open REAL, high REAL, low REAL, close REAL, volume REAL, episode INTEGER);
        CREATE TRIGGER closed_update BEFORE UPDATE ON minutes BEGIN SELECT RAISE(ABORT,'immutable closed minute'); END;
        CREATE TRIGGER closed_delete BEFORE DELETE ON minutes BEGIN SELECT RAISE(ABORT,'immutable closed minute'); END;`);
      db.prepare(
        "INSERT INTO asset VALUES(?,'SIMUSDT','PRIVATE_BOT_TRAINING',0,?,?,?,?,?,?,?,'running')",
      ).run(
        symbol,
        seed,
        start,
        price,
        imported ? null : days,
        imported ? null : growth,
        seriesPin,
        imported?.anchor ?? null,
      );
      if (imported) {
        transaction(db, () => {
          addEpisode(db, 1, start, price, imported.record);
          writeMinutes(db, imported.candles, 1);
        });
      }
    } finally {
      db.close();
    }
    fs.linkSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function addEpisode(db, id, start, base, record, stressLength) {
  db.prepare('INSERT INTO episodes VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(
    id,
    start,
    record ? HIST : STRESS,
    record?.id ?? null,
    record?.pair ?? null,
    record?.start ?? null,
    record?.endExclusive ?? null,
    record?.sha256 ?? null,
    record ? catalog.provider : null,
    record ? catalog.rights : null,
    base,
    record?.rows ?? stressLength,
  );
  return db.prepare('SELECT * FROM episodes WHERE id=?').get(id);
}
function writeMinutes(db, bars, id) {
  const stmt = db.prepare('INSERT INTO minutes VALUES(?,?,?,?,?,?,?)');
  for (const b of bars) {
    if (
      ![b.open, b.high, b.low, b.close].every(Number.isFinite) ||
      b.low <= 0 ||
      b.high < Math.max(b.open, b.close) ||
      b.low > Math.min(b.open, b.close) ||
      (b.volume !== null && !(Number.isFinite(b.volume) && b.volume >= 0))
    )
      throw Error('Invalid replay candle');
    stmt.run(b.time, b.open, b.high, b.low, b.close, b.volume, id);
  }
}
function historyBatch(pack, e, offset, count) {
  const engine = pack.get(e.regime);
  if (engine?.minutes !== e.length) throw Error('Missing or incompatible episode: ' + e.regime);
  const from = e.start + offset * 60,
    end = from + count * 60;
  const bars = engine
    .candles(e.start * 1000, e.base, e.regime, '1m', end * 1000, count + 1)
    .filter((b) => b.time >= from && b.time < end);
  if (bars.length !== count || bars.some((b, i) => b.time !== from + i * 60))
    throw Error('Incomplete source batch');
  return bars;
}
function importNryia(file, seed, snapshotFile, forkFile, pack) {
  const raw = fs.readFileSync(snapshotFile);
  const snapshot = JSON.parse(raw);
  const anchor = lastClosedMinute(snapshot);
  const forkRaw = fs.readFileSync(forkFile);
  const fork = JSON.parse(forkRaw);
  const record = catalog.records.find((r) => r.id === 'R01');
  const start = anchor.time + 60;
  if (
    fork.scope !== 'PRIVATE_BOT_TRAINING' ||
    fork.tradable !== false ||
    fork.source !== HIST ||
    fork.pair !== 'NRYIA/USDT' ||
    fork.interval !== '1m' ||
    fork.anchor?.snapshotSha256 !== digest(raw) ||
    fork.anchor.source !== snapshot.source ||
    fork.anchor.pair !== snapshot.pair ||
    fork.anchor.interval !== '1m' ||
    fork.anchor.serverTime !== snapshot.serverTime ||
    fork.anchor.close !== anchor.close ||
    fork.anchor.time !== anchor.time ||
    fork.start !== start * 1000 ||
    fork.endExclusive !== (start + record.rows * 60) * 1000 ||
    fork.candles?.length !== record.rows ||
    fork.history?.normalizedSha256 !== record.sha256 ||
    fork.history.regime !== record.id ||
    fork.history.pair !== record.pair ||
    fork.history.provider !== catalog.provider ||
    fork.history.rights !== catalog.rights ||
    fork.history.start !== record.start ||
    fork.history.endExclusive !== record.endExclusive ||
    fork.history.volumeUnit !== 'relative_to_source_mean'
  )
    throw Error('Unexpected NRYIA fork or anchor');
  const e = { start, length: record.rows, base: anchor.close, regime: record.id };
  for (let i = 0; i < record.rows; i += 500) {
    const bars = historyBatch(pack, e, i, Math.min(500, record.rows - i));
    if (bars.some((bar, j) => fields.some((k) => bar[k] !== fork.candles[i + j]?.[k])))
      throw Error('NRYIA minute mismatch');
  }
  init(
    file,
    { symbol: 'NRYIA', seed, start, price: anchor.close },
    {
      record,
      candles: fork.candles,
      anchor: JSON.stringify({ ...fork.anchor, forkSha256: digest(forkRaw) }),
    },
  );
}
// NRYIA already owns a verified private ledger. Its import/advance path retains those closed minutes.
function importLaunched(file, symbol, seed, snapshotFile, pack) {
  if (!['AITH', 'ECLV', 'AELRI'].includes(symbol)) throw Error('Expected an existing listing without a private fork');
  const raw = fs.readFileSync(snapshotFile);
  const snapshot = JSON.parse(raw);
  const bar = lastClosedMinute(snapshot, symbol + '/USDT');
  const record = catalog.records[parseInt(digest(seed).slice(0, 8), 16) % catalog.records.length];
  if (pack.get(record.id)?.minutes !== record.rows) throw Error('Missing pinned source');
  init(file, { symbol, seed, start: bar.time + 60, price: bar.close }, {
    record, candles: [], anchor: JSON.stringify({ pair: snapshot.pair, source: snapshot.source, interval: '1m',
      serverTime: snapshot.serverTime, time: bar.time, close: bar.close, candle: bar, snapshotSha256: digest(raw) }),
  });
}
function nextRecord(db, seed, id, previous) {
  // Prefer least-used episodes; hash ties by seed and ordinal. Never repeat across a rotation boundary.
  const usage = new Map(
    db
      .prepare('SELECT regime,count(*) AS n FROM episodes GROUP BY regime')
      .all()
      .map((r) => [r.regime, r.n]),
  );
  const ranked = catalog.records
    .filter((r) => r.id !== previous?.regime)
    .map((record) => ({
      record,
      used: usage.get(record.id) ?? 0,
      samePair: Number(record.pair === previous?.pair),
      rank: digest(JSON.stringify([seed, id, record.id])),
    }));
  ranked.sort(
    (a, b) => a.used - b.used || a.samePair - b.samePair || (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0),
  );
  return ranked[0].record;
}
function stressBatch(asset, e, offset, count) {
  const phase = (parseInt(digest(asset.seed).slice(0, 8), 16) / 2 ** 32) * 2 * Math.PI;
  const target = 1 + asset.growth / 100;
  function price(i) {
    if (i === 0) return e.base;
    if (i === e.length) return e.base * target;
    const t = i / e.length;
    const correction =
      Math.sin(Math.PI * t) * (0.19 * Math.sin(32 * t + phase) + 0.035 * Math.sin(173 * t + phase));
    return e.base * Math.exp(Math.log(target) * t + correction);
  }
  return Array.from({ length: count }, (_, j) => {
    const i = offset + j,
      open = price(i),
      close = price(i + 1);
    const wick = 0.0005 * (1 + Math.sin(i + phase));
    return {
      time: e.start + i * 60,
      open,
      high: Math.max(open, close) * (1 + wick),
      low: Math.min(open, close) / (1 + wick),
      close,
      volume: null,
    };
  });
}
function advance(db, pack, end) {
  if (!minuteTime(end)) throw Error('End must be an exclusive UTC minute in epoch seconds');
  for (;;) {
    const changed = transaction(db, () => {
      const asset = db.prepare('SELECT * FROM asset').get();
      if (asset.status !== 'running') return false;
      const last = db.prepare('SELECT time,close FROM minutes ORDER BY time DESC LIMIT 1').get();
      const next = last ? last.time + 60 : asset.start;
      if (next >= end) return false;
      let e = db.prepare('SELECT * FROM episodes ORDER BY id DESC LIMIT 1').get();
      if (!e || next === e.start + e.length * 60) {
        const id = (e?.id ?? 0) + 1;
        const source = e ? nextRecord(db, asset.seed, id, e) : null;
        e = addEpisode(db, id, next, last?.close ?? asset.price, source, asset.days * DAY);
      }
      const offset = (next - e.start) / 60;
      if (!Number.isInteger(offset) || offset < 0 || offset >= e.length) throw Error('Invalid replay cursor');
      const count = Math.min(500, (end - next) / 60, e.length - offset);
      const bars =
        e.source === HIST ? historyBatch(pack, e, offset, count) : stressBatch(asset, e, offset, count);
      writeMinutes(db, bars, e.id);
      return true;
    });
    if (!changed) return;
  }
}
function* candles(db, frame, from, end) {
  if (!isChartTimeframe(frame) || !minuteTime(from) || !minuteTime(end) || end <= from)
    throw Error('Invalid chart range');
  // Caller-selected edge buckets describe exactly their covered minutes. Mixed stress volume is unknown.
  let bar;
  for (const m of db
    .prepare('SELECT * FROM minutes WHERE time>=? AND time<? ORDER BY time')
    .iterate(from, end)) {
    const bucket = timeframeBucketStart(m.time, frame);
    if (bucket !== bar?.time) {
      if (bar) yield bar;
      bar = {
        time: bucket,
        open: m.open,
        high: m.high,
        low: m.low,
        close: m.close,
        volume: 0,
        first: m.time,
        end: m.time,
        partial: true,
        episodes: [],
      };
    }
    bar.high = Math.max(bar.high, m.high);
    bar.low = Math.min(bar.low, m.low);
    bar.close = m.close;
    bar.volume = bar.volume === null || m.volume === null ? null : bar.volume + m.volume;
    bar.end = m.time + 60;
    bar.partial = bar.first !== bucket || bar.end !== timeframeBucketEnd(bucket, frame);
    if (bar.episodes.at(-1) !== m.episode) bar.episodes.push(m.episode);
  }
  if (bar) yield bar;
}
module.exports = {
  initNew: (file, config) => init(file, config),
  importNryia,
  importLaunched,
  open,
  advance,
  candles,
  loadPack,
  HIST,
  STRESS,
};
