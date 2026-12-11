// Offline bot input: run the release scheduler against a private virtual clock and SQLite.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { buildSync } = require('../workers/market-edge/node_modules/esbuild');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');

function loadRuntime() {
  const bundle = buildSync({
    stdin: {
      contents:
        "export * from './workers/market-edge/src/listingQueue';export * from './src/shared/listingQueue';export * from './src/shared/trainingListings';export * from './src/services/listings/trainingCandles';export {loadRegimePack,regimeOptions} from './src/services/listings/history20RegimePack'",
      resolveDir: root,
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', bundle.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
}

function localStorage(db) {
  db.exec('CREATE TABLE IF NOT EXISTS kv (id TEXT PRIMARY KEY, value TEXT NOT NULL)');
  const select = db.prepare('SELECT value FROM kv WHERE id=?'),
    save = db.prepare('INSERT OR REPLACE INTO kv VALUES(?,?)');
  const get = async (key) => {
    const row = select.get(key);
    return row ? JSON.parse(row.value) : undefined;
  };
  const put = async (key, v) => {
    save.run(key, JSON.stringify(v));
  };
  let pending = Promise.resolve();
  return {
    get,
    transaction(fn) {
      const task = pending.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn({
            get,
            put,
            setAlarm: (at) => put('alarm', at),
            deleteAlarm: async () => db.prepare('DELETE FROM kv WHERE id=?').run('alarm'),
          });
          db.exec('COMMIT');
          return result;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      });
      pending = task.catch(() => {});
      return task;
    },
  };
}

async function replay(out, historyDirectory = process.env.HISTORY20_PRIVATE_REGIME_DIR || path.join(root, 'output/history20-v2')) {
  if (historyDirectory && process.env.NODE_ENV === 'production') throw Error('History20 replay is offline only');
  if (fs.existsSync(out)) throw Error('Choose a new output directory');
  const r = loadRuntime(),
    db = new DatabaseSync(':memory:'),
    store = localStorage(db);
  const pack = historyDirectory ? r.loadRegimePack(historyDirectory) : null;
  let clock = r.QUEUE_ANCHOR;
  const queue = new r.ListingQueueController(
    store,
    { LISTING_QUEUE_TRAINING: 'isolated' },
    () => false,
    () => clock,
  );
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const stage = fs.mkdtempSync(out + '.partial-');
  const episodes = [];
  try {
    for (const action of ['approve', 'enable'])
      await queue.command({ action, revision: (await queue.view()).revision }, 'offline-trainer');
    for (const definition of r.trainingListings) {
      clock = await store.get('alarm');
      await queue.alarm();
      const slot = (await queue.view()).slots.find((v) => v.id === definition.slot);
      if (slot.status !== 'ACTIVE' || slot.startedAt !== clock)
        throw Error('Scheduler did not open ' + slot.id);
      const record = pack && r.regimeOptions.find(item => item.id === definition.regime.replace(/^G/, 'R'));
      const history = record && pack.get(record.id);
      if (pack && !history) throw Error('Missing verified episode for ' + definition.slot);
      const duration = history ? history.minutes * 60000 : definition.hours * 3600000;
      const end = clock + duration;
      const entry = {
        slot: slot.id,
        name: definition.name,
        pair: slot.pair,
        seed: definition.seed,
        regime: record ? record.id : definition.regime,
        ...(record ? { historicalPair: record.pair, sourceStart: record.start, sourceEndExclusive: record.endExclusive,
          normalizedSha256: record.sha256, volumeUnit: 'relative_to_source_mean' } : {}),
        start: new Date(clock).toISOString(),
        hours: duration / 3600000,
        series: {},
      };
      for (const [interval, size] of Object.entries({
        '1m': 60000,
        '5m': 300000,
        '15m': 900000,
        '1h': 3600000,
        '4h': 14400000,
        '1d': 86400000,
      })) {
        const filename = slot.id + '-' + interval + '.jsonl',
          fd = fs.openSync(path.join(stage, filename), 'wx');
        const hash = createHash('sha256');
        let count = 0;
        try {
          const first = Math.floor(clock / size) * size;
          for (let at = first; at < end; at += 500 * size) {
            const until = Math.min(at + 500 * size, end);
            // The right edge may include the opening of the next bucket. Emit
            // only closed source buckets, including the final partial UTC bucket.
            const rows = history
              ? history.candles(clock, Number(definition.initialPrice), definition.seed, interval, until, 501)
              : r.trainingCandles(slot.id, clock, until, interval, 500);
            for (const bar of rows) {
              if (bar.time * 1000 < at || bar.time * 1000 >= until) continue;
              const text = JSON.stringify(bar) + '\n';
              fs.writeSync(fd, text);
              hash.update(text);
              count++;
            }
          }
          if (count !== Math.ceil((end - first) / size)) throw Error('Incomplete ' + filename + ': ' + count);
        } finally {
          fs.closeSync(fd);
        }
        entry.series[interval] = { filename, count, sha256: hash.digest('hex') };
      }
      episodes.push(entry);
    }
    if ((await queue.view()).reason !== 'COMPLETE') throw Error('Queue did not complete');
    fs.writeFileSync(
      path.join(stage, 'manifest.json'),
      JSON.stringify(
        {
          source: pack ? 'HISTORICAL_OHLCV_REPLAY' : 'SYNTHETIC_BOT_TRAINING',
          tradable: false,
          version: pack ? 'history20-minute-v2' : r.trainingListings[0].version,
          episodes,
        },
        null,
        2,
      ) + '\n',
    );
    fs.renameSync(stage, out);
    return episodes;
  } catch (e) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw e;
  } finally {
    db.close();
  }
}
module.exports = { loadRuntime, localStorage, replay };
if (require.main === module) {
  const historical = process.argv.length === 6 && process.argv[4] === '--history20';
  const original = process.argv.length === 5 && process.argv[4] === '--original';
  if ((!historical && !original && process.argv.length !== 4) || process.argv[2] !== '--out') {
    console.error('Usage: node scripts/replay-training-listings.cjs --out NEW_DIRECTORY [--history20 VERIFIED_PACK_DIRECTORY | --original]');
    process.exitCode = 2;
  } else
    replay(path.resolve(process.argv[3]), historical ? path.resolve(process.argv[5]) : original ? null : undefined)
      .then((e) => console.log(e.length + ' episodes, ' + e.length * 6 + ' OHLCV series'))
      .catch((e) => {
        console.error(e);
        process.exitCode = 1;
      });
}
