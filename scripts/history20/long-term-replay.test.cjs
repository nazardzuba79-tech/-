const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const {
  initNew,
  open,
  loadPack,
  importNryia,
  importLaunched,
  advance,
  candles,
  HIST,
  STRESS,
} = require('./long-term-replay.cjs');
const { status, follow } = require('./replay-cli.cjs');
const { CHART_TIMEFRAMES, timeframeBucketStart } = require('../../frontend/src/lib/chartTimeframes.ts');
const { records } = require('../../src/shared/history20Regimes.json');

const day = 86400,
  start = Date.UTC(2026, 11, 11, 11, 43) / 1000;
const config = { symbol: 'TRAIN', seed: 'rotation-2026', start, price: 1, days: 5, growth: 7285 };
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'long-replay-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'asset.sqlite');
}
// CI fixture has no market data. Only the opt-in pack test establishes market-source parity.
const fixture = new Map(
  records.map((r) => [
    r.id,
    {
      minutes: r.rows,
      candles(origin, base, _seed, _frame, end, limit) {
        const stop = Math.min((end - origin) / 60000, r.rows - 1);
        return Array.from({ length: Math.min(stop + 1, limit) }, (_, j) => {
          const i = Math.max(0, stop - limit + 1) + j,
            open = base * (1 + i / 10000);
          return {
            time: origin / 1000 + i * 60,
            open,
            high: open * 1.01,
            low: open * 0.98,
            close: open * 0.999,
            volume: i % 7,
          };
        });
      },
    },
  ]),
);
function runCli(...args) {
  const child = spawnSync(process.execPath, [path.join(__dirname, 'replay-cli.cjs'), ...args], {
    encoding: 'utf8',
  });
  assert.equal(child.status, 0, child.stderr);
  return child.stdout;
}
test('launched forks begin after the closed minute and restart without stress or replacement', t => {
  for (const symbol of ['AITH','ECLV','AELRI']) {
    const file = temp(t), snapshot = file + '.json';
    const last = { time: start, open: 9, high: 11, low: 8, close: 10, volume: 6 };
    fs.writeFileSync(snapshot, JSON.stringify({ source: 'simulation', pair: symbol+'/USDT', interval: '1m',
      serverTime: (start+63)*1000, candles: [last, {...last,time:start+60,close:9}] }));
    assert.throws(() => importLaunched(file, 'NRYIA', 'seed', snapshot, fixture));
    importLaunched(file, symbol, 'seed', snapshot, fixture);
    let db = open(file);
    advance(db, fixture, start+120);
    const first = db.prepare('SELECT * FROM minutes').get();
    assert.equal(first.time, start+60);
    assert.equal(first.open, last.close);
    assert.equal(db.prepare('SELECT source FROM episodes').get().source, HIST);
    db.close();
    assert.throws(() => importLaunched(file, symbol, 'seed', snapshot, fixture), /EEXIST/);
    db = open(file);
    advance(db, fixture, start+180);
    assert.deepEqual(db.prepare('SELECT * FROM minutes ORDER BY time LIMIT 1').get(), first);
    db.close();
  }
});

test('stress endpoints, isolation, immutable closes, rollback and terminal states', (t) => {
  for (const [days, growth] of [
    [5, 7285],
    [7, 12756],
  ]) {
    const file = temp(t);
    for (const part of [{ days: 4 }, { days: 8 }, { growth: 7284 }, { growth: 12757 }, { symbol: 'NRYIA' }]) {
      assert.throws(() => initNew(file, { ...config, ...part }));
    }
    initNew(file, { ...config, days, growth });
    assert.throws(() => initNew(file, config), { code: 'EEXIST' });
    const db = open(file);
    try {
      const end = start + days * day;
      advance(db, fixture, end);
      const before = status(db);
      assert.equal(before.asset.tradable, 0);
      assert.equal(before.asset.quote, 'SIMUSDT');
      assert.equal(before.asset.scope, 'PRIVATE_BOT_TRAINING');
      assert.equal(before.episode.source, STRESS);
      assert.equal(before.last.close, config.price * (1 + growth / 100));
      assert.throws(() => db.exec('UPDATE minutes SET close=1'));
      assert.throws(() => db.exec('DELETE FROM minutes'));
      assert.throws(() => advance(db, new Map(), end + 60), /incompatible episode/);
      assert.deepEqual(status(db), before);
      advance(db, fixture, end + 60);
      assert.equal(status(db).episode.source, HIST);
      assert.equal(db.prepare('SELECT open FROM minutes WHERE time=?').get(end).open, before.last.close);
      runCli('stop', file);
      advance(db, fixture, end + day);
      assert.equal(status(db).next, end + 60);
      runCli('remove', file);
      runCli('stop', file);
      assert.equal(status(db).asset.status, 'removed');
    } finally {
      db.close();
    }
  }
});
test('continuous clock crosses day 90, waits for closes and honors retirement', async (t) => {
  const file = temp(t);
  initNew(file, config);
  const db = open(file);
  let now = (start + 90 * day) * 1000 + 28000,
    ticks = 0;
  try {
    await follow(
      file,
      db,
      fixture,
      () => now,
      async (wait) => {
        assert.equal(status(db).next, Math.floor(now / 60000) * 60);
        assert.equal(wait, ticks === 0 ? 32000 : 60000);
        now += wait;
        if (++ticks === 2) runCli('remove', file);
      },
    );
    assert.equal(ticks, 2);
    assert.equal(status(db).next, start + 90 * day + 60);
  } finally {
    db.close();
  }
});

test('restart, retries and UTC rollups use exactly the persisted minutes', (t) => {
  const file = temp(t),
    other = temp(t),
    end = start + 18 * day;
  for (const f of [file, other]) initNew(f, config);
  let db = open(file);
  advance(db, fixture, start + 5 * day + 17 * 60);
  db.close();
  db = open(file);
  const reference = open(other);
  try {
    advance(db, fixture, end);
    advance(db, fixture, end);
    advance(reference, fixture, end);
    assert.deepEqual(status(db), status(reference));
    assert.deepEqual(
      db.prepare('SELECT * FROM episodes').all(),
      reference.prepare('SELECT * FROM episodes').all(),
    );
    const rows = db.prepare('SELECT * FROM minutes ORDER BY time').all();
    assert.deepEqual(rows, reference.prepare('SELECT * FROM minutes ORDER BY time').all());
    assert.equal(rows.length, 18 * 1440);
    for (const frame of CHART_TIMEFRAMES) {
      const grouped = Map.groupBy(rows, (r) => timeframeBucketStart(r.time, frame));
      for (const b of candles(db, frame, start, end)) {
        const g = grouped.get(b.time);
        assert.equal(b.open, g[0].open);
        assert.equal(b.close, g.at(-1).close);
        assert.equal(b.low, Math.min(...g.map((r) => r.low)));
        assert.equal(b.high, Math.max(...g.map((r) => r.high)));
        assert.equal(
          b.volume,
          g.some((r) => r.volume === null) ? null : g.reduce((sum, r) => sum + r.volume, 0),
        );
        grouped.delete(b.time);
      }
      assert.equal(grouped.size, 0);
    }
  } finally {
    db.close();
    reference.close();
  }
  assert.throws(() => open(path.join(path.dirname(file), 'missing.db')));
  assert.equal(fs.existsSync(path.join(path.dirname(file), 'missing.db')), false);
  const prod = spawnSync(process.execPath, [path.join(__dirname, 'replay-cli.cjs'), 'status', file], {
    env: { ...process.env, NODE_ENV: 'production' },
  });
  assert.notEqual(prod.status, 0);
});
test(
  'pinned archive oracle across 90, 180 and 365 days and continuation past one year',
  { skip: !process.env.HISTORY20_PRIVATE_REGIME_DIR },
  (t) => {
    const dir = process.env.HISTORY20_PRIVATE_REGIME_DIR;
    const pack = loadPack(dir),
      file = temp(t);
    initNew(file, config);
    const seen = new Set();
    let cursor = start,
      previous = null,
      bytes;
    for (const days of [90, 180, 365]) {
      const db = open(file);
      try {
        const end = start + days * day;
        advance(db, pack, end);
        const episodes = new Map(
          db
            .prepare('SELECT * FROM episodes')
            .all()
            .map((e) => [e.id, e]),
        );
        for (const b of db.prepare('SELECT * FROM minutes WHERE time>=? ORDER BY time').iterate(cursor)) {
          assert.equal(b.time, cursor);
          cursor += 60;
          const e = episodes.get(b.episode);
          if (e.source === STRESS) {
            previous = b;
            continue;
          }
          if (b.time === e.start) {
            assert.equal(b.open, previous.close);
            assert.notEqual(e.regime, episodes.get(e.id - 1).regime);
            seen.add(e.pair);
            bytes = fs.readFileSync(path.join(dir, e.sha256 + '.bin'));
          }
          const offset = ((b.time - e.start) / 60) * 40;
          for (const [i, key] of ['open', 'high', 'low', 'close', 'volume'].entries()) {
            assert.equal(b[key], bytes.readDoubleLE(offset + i * 8) * (i === 4 ? 1 : e.base));
          }
          previous = b;
        }
        assert.equal(cursor, end);
        assert.equal(status(db).next, end);
        assert.ok(seen.size >= 2);
        assert.equal(db.prepare('SELECT count(*) n FROM minutes').get().n, days * 1440);
        if (days === 365) {
          advance(db, pack, end + 60);
          assert.equal(status(db).next, end + 60);
        }
      } finally {
        db.close();
      }
    }
  },
);
test(
  'resume the verified #748 fork without applying model growth',
  {
    skip: !(process.env.HISTORY20_PRIVATE_REGIME_DIR && process.env.NRYIA_SNAPSHOT && process.env.NRYIA_FORK),
  },
  (t) => {
    const file = temp(t),
      pack = loadPack(process.env.HISTORY20_PRIVATE_REGIME_DIR);
    const fork = JSON.parse(fs.readFileSync(process.env.NRYIA_FORK));
    const corrupt = file + '.json';
    fs.writeFileSync(
      corrupt,
      JSON.stringify({ ...fork, candles: [{ ...fork.candles[0], volume: 0.01 }, ...fork.candles.slice(1)] }),
    );
    assert.throws(
      () => importNryia(file, config.seed, process.env.NRYIA_SNAPSHOT, corrupt, pack),
      /minute mismatch/,
    );
    importNryia(file, config.seed, process.env.NRYIA_SNAPSHOT, process.env.NRYIA_FORK, pack);
    const db = open(file);
    try {
      advance(db, pack, fork.endExclusive / 1000 + 86400);
      const rows = db
        .prepare('SELECT time,open,high,low,close,volume FROM minutes WHERE episode=1 ORDER BY time')
        .all();
      assert.deepEqual(
        rows.map((r) => ({ ...r })),
        fork.candles,
      );
      assert.equal(
        db.prepare('SELECT open FROM minutes WHERE time=?').get(fork.endExclusive / 1000).open,
        rows.at(-1).close,
      );
      assert.notEqual(status(db).episode.regime, 'R01');
      assert.equal(db.prepare('SELECT count(*) n FROM episodes WHERE source=?').get(STRESS).n, 0);
    } finally {
      db.close();
    }
  },
);
