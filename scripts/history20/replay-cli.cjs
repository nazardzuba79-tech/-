// Node 24+. All command times are UTC and outputs stay on the training machine.
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const { once } = require('node:events');
const { initNew, importNryia, importLaunched, open, advance, candles, loadPack } = require('./long-term-replay.cjs');

function timestamp(value) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:00)?Z$/.test(value ?? '')) throw Error('Expected UTC ISO minute');
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 16) !== value.slice(0, 16))
    throw Error('Invalid date');
  return time / 1000;
}
function status(db) {
  const asset = db.prepare('SELECT * FROM asset').get();
  const last = db.prepare('SELECT time,close,episode FROM minutes ORDER BY time DESC LIMIT 1').get();
  const episode = db.prepare('SELECT * FROM episodes ORDER BY id DESC LIMIT 1').get();
  const next = last ? last.time + 60 : asset.start;
  return { asset, last, episode, next, nextSourceOffset: episode ? (next - episode.start) / 60 : 0 };
}
async function follow(file, db, pack, now = Date.now, wait = delay) {
  const identity = fs.statSync(file);
  while (db.prepare('SELECT status FROM asset').get().status === 'running') {
    const stat = fs.statSync(file, { throwIfNoEntry: false });
    if (!stat || stat.ino !== identity.ino || stat.dev !== identity.dev) return;
    advance(db, pack, Math.floor(now() / 60000) * 60);
    await wait(60000 - (now() % 60000));
  }
}
async function main([command, file, ...args]) {
  const arity = {
    init: 6,
    'import-nryia': 4,
    'import-launched': 4,
    advance: 2,
    follow: 1,
    stop: 0,
    remove: 0,
    status: 0,
    chart: 3,
  };
  if (!file || args.length !== arity[command])
    throw Error('See docs/HISTORY20_LONG_TERM.md for commands and arguments');
  if (command === 'init') {
    const [symbol, seed, start, price, days, growth] = args;
    initNew(file, {
      symbol,
      seed,
      start: timestamp(start),
      price: Number(price),
      days: Number(days),
      growth: Number(growth),
    });
    return;
  }
  if (command === 'import-launched') {
    const [symbol, seed, snapshot, dir] = args;
    importLaunched(file, symbol, seed, snapshot, loadPack(dir));
    return;
  }
  if (command === 'import-nryia') {
    const [seed, snapshot, fork, dir] = args;
    importNryia(file, seed, snapshot, fork, loadPack(dir));
    return;
  }
  const db = open(file);
  try {
    switch (command) {
      case 'status':
        db.exec('BEGIN');
        console.log(JSON.stringify(status(db)));
        db.exec('COMMIT');
        break;
      case 'stop':
      case 'remove':
        db.prepare("UPDATE asset SET status=? WHERE status!='removed'").run(
          command === 'stop' ? 'stopped' : 'removed',
        );
        break;
      case 'advance':
        advance(db, loadPack(args[0]), timestamp(args[1]));
        break;
      case 'follow': {
        await follow(file, db, loadPack(args[0]));
        break;
      }
      case 'chart': {
        const [frame, from, end] = args;
        db.exec('BEGIN');
        const asset = status(db).asset;
        const episodes = db
          .prepare('SELECT * FROM episodes WHERE start<? AND start+length*60>? ORDER BY id')
          .all(timestamp(end), timestamp(from));
        console.log(
          JSON.stringify({
            asset,
            episodes,
            frame,
            units: 'SIMUSDT; volume relative to source mean, null during model stress',
          }),
        );
        for (const bar of candles(db, frame, timestamp(from), timestamp(end))) {
          if (!process.stdout.write(JSON.stringify(bar) + '\n')) await once(process.stdout, 'drain');
        }
        db.exec('COMMIT');
        break;
      }
    }
  } finally {
    db.close();
  }
}
if (require.main === module)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { status, follow };
