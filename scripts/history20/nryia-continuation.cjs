// Offline export of a private fork. Inputs are a saved market response and the pinned History20 pack.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { loadRuntime } = require('../replay-training-listings.cjs');
const { provider, rights } = require('../../src/shared/history20Regimes.json');

const minute = 60_000;
const pair = 'NRYIA/USDT';
const regime = 'R01'; // BTC March 2020 capitulation and rebound.

function lastClosedMinute(snapshot, expectedPair = pair) {
  if (snapshot?.source !== 'simulation' || snapshot.pair !== expectedPair || snapshot.interval !== '1m' ||
      !Number.isSafeInteger(snapshot.serverTime) || !Array.isArray(snapshot.candles)) {
    throw Error('Expected a timestamped ' + expectedPair + ' 1m simulation response');
  }
  const boundary = Math.floor(snapshot.serverTime / minute) * 60;
  let last;
  let previous = -Infinity;
  for (const bar of snapshot.candles) {
    if (!Number.isSafeInteger(bar?.time) || bar.time % 60 !== 0 || bar.time <= previous || bar.time > boundary ||
        ![bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite) ||
        bar.low <= 0 || bar.low > Math.min(bar.open, bar.close) || bar.high < Math.max(bar.open, bar.close) || bar.volume < 0) {
      throw Error('Invalid or unordered source candle');
    }
    previous = bar.time;
    if (bar.time < boundary) last = bar;
  }
  if (last?.time !== boundary - 60) throw Error('The last completed minute is missing');
  return last;
}

function exportContinuation(snapshotFile, packDir, outputFile) {
  if (process.env.NODE_ENV === 'production') throw Error('Private training export is offline only');
  const input = fs.readFileSync(snapshotFile);
  const snapshot = JSON.parse(input);
  const anchor = lastClosedMinute(snapshot);
  const start = (anchor.time + 60) * 1000;
  const { loadRegimePack, regimeOptions } = loadRuntime();
  const engine = loadRegimePack(packDir).get(regime);
  const source = regimeOptions.find(row => row.id === regime);
  const end = start + engine.minutes * minute;
  const candles = [];
  for (let at = start; at < end; at += 500 * minute) {
    const until = Math.min(at + 500 * minute, end);
    const batch = engine.candles(start, anchor.close, regime, '1m', until, 501);
    for (const bar of batch) {
      if (bar.time * 1000 >= at && bar.time * 1000 < until) candles.push(bar);
    }
  }
  if (candles.length !== engine.minutes || candles[0].open !== anchor.close ||
      candles.some((bar, i) => bar.time * 1000 !== start + i * minute)) throw Error('Incomplete continuation');

  const result = {
    source: 'HISTORICAL_OHLCV_REPLAY', scope: 'PRIVATE_BOT_TRAINING', tradable: false,
    pair, interval: '1m', start, endExclusive: end,
    anchor: { source: snapshot.source, pair, interval: snapshot.interval, serverTime: snapshot.serverTime,
      time: anchor.time, close: anchor.close, snapshotSha256: createHash('sha256').update(input).digest('hex') },
    history: { regime, provider, rights, pair: source.pair, start: source.start, endExclusive: source.endExclusive,
      normalizedSha256: source.sha256, volumeUnit: 'relative_to_source_mean' },
    candles,
  };
  const temporary = path.join(path.dirname(outputFile), '.' + randomUUID() + '.tmp');
  try {
    fs.writeFileSync(temporary, JSON.stringify(result) + '\n', { flag: 'wx', mode: 0o600 });
    // Atomic, exclusive publication within the caller's private output directory.
    fs.linkSync(temporary, outputFile);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return { minutes: candles.length, anchor: result.anchor, history: result.history };
}

module.exports = { lastClosedMinute, exportContinuation };
if (require.main === module) {
  try {
    const [snapshot, pack, output] = process.argv.slice(2);
    if (process.argv.length !== 5) throw Error('Usage: node scripts/history20/nryia-continuation.cjs NRYIA_1M_SNAPSHOT VERIFIED_PACK NEW_PRIVATE_FILE');
    console.log(JSON.stringify(exportContinuation(snapshot, pack, output)));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
