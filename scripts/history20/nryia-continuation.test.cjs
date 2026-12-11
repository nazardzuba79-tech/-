const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lastClosedMinute, exportContinuation } = require('./nryia-continuation.cjs');

const bar = { time: 120, open: 140, high: 145, low: 138, close: 142, volume: 2 };
const snapshot = { source: 'simulation', pair: 'NRYIA/USDT', interval: '1m', serverTime: 185000,
  candles: [bar, { ...bar, time: 180, close: 139 }] };

test('fork boundary is the last fully formed NRYIA minute, including at an exact minute boundary', () => {
  assert.deepEqual(lastClosedMinute(snapshot), bar);
  assert.deepEqual(lastClosedMinute({ ...snapshot, serverTime: 180000, candles: [bar] }), bar);
  for (const bad of [{ pair: 'BTC/USDT' }, { source: 'venue' }, { interval: '5m' },
    { candles: [snapshot.candles[1]] }, { candles: [bar, bar] }, { serverTime: 245000, candles: [bar] },
    { candles: [{ ...bar, close: 150 }] }, { candles: [bar, { ...bar, time: 240 }] }]) {
    assert.throws(() => lastClosedMinute({ ...snapshot, ...bad }));
  }
});

test('private replay matches each original minute, retains the anchor and cannot overwrite another file',
  { skip: !process.env.HISTORY20_PRIVATE_REGIME_DIR }, t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nryia-test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const input = path.join(dir, 'input.json');
    const output = path.join(dir, 'continuation.json');
    const bytes = JSON.stringify(snapshot);
    fs.writeFileSync(input, bytes);
    const pack = process.env.HISTORY20_PRIVATE_REGIME_DIR;
    exportContinuation(input, pack, output);
    const result = JSON.parse(fs.readFileSync(output));
    assert.equal(result.tradable, false);
    assert.equal(result.source, 'HISTORICAL_OHLCV_REPLAY');
    assert.equal(result.scope, 'PRIVATE_BOT_TRAINING');
    const raw = fs.readFileSync(path.join(pack, result.history.normalizedSha256 + '.bin'));
    assert.equal(result.candles.length, raw.length / 40);
    assert.equal(result.candles[0].open, bar.close);
    for (const [i, actual] of result.candles.entries()) {
      assert.equal(actual.time, bar.time + 60 * (i + 1));
      for (const [j, key] of ['open', 'high', 'low', 'close', 'volume'].entries()) {
        assert.equal(actual[key], raw.readDoubleLE(40 * i + j * 8) * (j === 4 ? 1 : bar.close));
      }
    }
    assert.equal(result.endExclusive, (result.candles.at(-1).time + 60) * 1000);
    assert.throws(() => exportContinuation(input, pack, output), { code: 'EEXIST' });
    assert.throws(() => exportContinuation(input, pack, input), { code: 'EEXIST' });
    assert.equal(fs.readFileSync(input, 'utf8'), bytes);
  });
