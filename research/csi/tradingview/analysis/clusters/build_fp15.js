// Builds 15-minute footprint (cluster) bars from Bybit public trade archives (no keys, no account):
//   https://public.bybit.com/trading/<SYM>/<SYM><YYYY-MM-DD>.csv.gz   (one file per UTC day, every trade, side = taker side)
// For each coin/day: download (streamed, sha256, size checked against Content-Length) -> stream gunzip + parse ->
// 96 bars of 15 minutes (UTC) with OHLC, volume, taker buy/sell volume, delta, trade count and volume per price level at a fine step
// (BTC 1 USD, ETH 0.1 USD; level = CEIL(price/step)*step, i.e. a level covers (level-step, level] - the ATAS convention found in
// validation; each level also carries the volume traded exactly AT the level price, so floor-convention levels
// [L-step, L) can be rebuilt exactly as well) -> exports/big/clusters/fp15/<COIN>/<date>.json.gz (+ <date>.meta.json)
// v1 of this script used floor levels; ATAS validation showed ATAS uses ceil (see analysis/clusters/validation_atas_vs_bybit.json).
// -> raw .csv.gz deleted after the day passed all checks (its size + sha256 stay in the meta file / manifest).
// Resume-safe: a day whose .json.gz and .meta.json exist is skipped. Format: exports/big/clusters/FORMAT.md
// Usage (from research/csi/tradingview): node analysis/clusters/build_fp15.js <start YYYY-MM-DD> <end YYYY-MM-DD> <shard> <nShards>
//   Several shards run as separate processes (download + CPU in parallel); jobs go newest day first.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const ROOT = path.join(__dirname, '..', '..', 'exports', 'big', 'clusters');
const RAW = path.join(ROOT, 'raw');
const FP = path.join(ROOT, 'fp15');
// PSCALE: price ticks per 1 USD used for exact integer prices (BTC tick 0.1, ETH tick 0.01); STEP: level step in those ticks
const COINS = {
  BTC: { sym: 'BTCUSDT', PSCALE: 10, STEP: 10, stepUsd: 1, dec: 0 },
  ETH: { sym: 'ETHUSDT', PSCALE: 100, STEP: 10, stepUsd: 0.1, dec: 1 },
};
const Q = 1e6; // sizes are summed as integers in 1e-6 coin units (exact), written back as coin units
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r6 = (u) => Math.round(u) / Q;

async function download(url, file) {
  for (let a = 0; a < 6; a++) {
    try {
      const r = await fetch(url);
      if (r.status === 404) return { missing: true };
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const expect = +r.headers.get('content-length');
      const hash = crypto.createHash('sha256'); let bytes = 0;
      const src = Readable.fromWeb(r.body);
      src.on('data', (b) => { hash.update(b); bytes += b.length; });
      await pipeline(src, fs.createWriteStream(file + '.part'));
      if (expect && bytes !== expect) throw new Error(`size ${bytes} != ${expect}`);
      fs.renameSync(file + '.part', file);
      return { bytes, expect, sha256: hash.digest('hex') };
    } catch (e) {
      console.log(`  retry ${a + 1} ${path.basename(file)}: ${e.message}`);
      try { fs.unlinkSync(file + '.part'); } catch (_) { /* none */ }
      await sleep(3000 * (a + 1));
    }
  }
  throw new Error('download failed ' + url);
}

async function processDay(file, coin, date) {
  const C = COINS[coin];
  const day0 = Date.parse(date + 'T00:00:00Z') / 1000, day1 = day0 + 86400;
  const bars = new Map();
  let header = null, rest = '', lines = 0, firstTs = null, lastTs = null, outside = 0, bad = 0, desc = 0, prevTs = -1;
  const onLine = (line) => {
    if (!line) return;
    if (header === null) { header = line; return; }
    // timestamp,symbol,side,size,price,tickDirection,trdMatchID,grossValue,homeNotional,foreignNotional,RPI
    const c1 = line.indexOf(','), c2 = line.indexOf(',', c1 + 1), c3 = line.indexOf(',', c2 + 1), c4 = line.indexOf(',', c3 + 1), c5 = line.indexOf(',', c4 + 1);
    const ts = +line.slice(0, c1), side = line.charCodeAt(c2 + 1), size = +line.slice(c3 + 1, c4), price = +line.slice(c4 + 1, c5);
    const rpi = line.charCodeAt(line.length - 1) === 49 && line.charCodeAt(line.length - 2) === 44; // ",1" at the end
    if (!(ts > 0) || !(size > 0) || !(price > 0) || (side !== 66 && side !== 83)) { bad++; return; }
    lines++;
    if (firstTs === null) firstTs = ts; lastTs = ts; if (ts < prevTs) desc++; prevTs = ts;
    if (ts < day0 || ts >= day1) outside++;
    const bi = Math.floor(ts / 900);
    let b = bars.get(bi);
    const pInt = Math.round(price * C.PSCALE), u = Math.round(size * Q), buy = side === 66;
    if (!b) { b = { t0: ts, o: pInt, c: pInt, tN: ts, h: pInt, l: pInt, v: 0, bv: 0, n: 0, nb: 0, rv: 0, rbv: 0, L: new Map() }; bars.set(bi, b); }
    if (ts < b.t0) { b.t0 = ts; b.o = pInt; } // file is ascending; keep first trade at the earliest time as open
    if (ts >= b.tN) { b.tN = ts; b.c = pInt; } // last trade at the latest time as close
    if (pInt > b.h) b.h = pInt; if (pInt < b.l) b.l = pInt;
    b.v += u; b.n++; if (buy) { b.bv += u; b.nb++; }
    if (rpi) { b.rv += u; if (buy) b.rbv += u; }
    const li = Math.ceil(pInt / C.STEP), at = pInt === li * C.STEP;
    let lv = b.L.get(li); if (!lv) { lv = [0, 0, 0, 0]; b.L.set(li, lv); }
    if (buy) { lv[1] += u; if (at) lv[3] += u; } else { lv[0] += u; if (at) lv[2] += u; }
  };
  const gun = zlib.createGunzip();
  gun.setEncoding('utf8');
  gun.on('data', (chunk) => { const parts = (rest + chunk).split('\n'); rest = parts.pop(); for (const p of parts) onLine(p.endsWith('\r') ? p.slice(0, -1) : p); });
  await pipeline(fs.createReadStream(file), gun);
  onLine(rest);
  const out = []; let sumLv = 0, sumV = 0, sumN = 0;
  for (const bi of [...bars.keys()].sort((a, b) => a - b)) {
    const b = bars.get(bi);
    const lv = [...b.L.entries()].sort((x, y) => x[0] - y[0]).map(([li, [s, by, sa, ba]]) => { sumLv += s + by; const p = +((li * C.STEP) / C.PSCALE).toFixed(C.dec); return sa || ba ? [p, r6(s), r6(by), r6(sa), r6(ba)] : [p, r6(s), r6(by)]; });
    sumV += b.v; sumN += b.n;
    out.push({ t: bi * 900000, o: b.o / C.PSCALE, h: b.h / C.PSCALE, l: b.l / C.PSCALE, c: b.c / C.PSCALE, v: r6(b.v), bv: r6(b.bv), sv: r6(b.v - b.bv), d: r6(2 * b.bv - b.v), n: b.n, nb: b.nb, rv: r6(b.rv), rd: r6(2 * b.rbv - b.rv), L: lv });
  }
  const checks = {
    header, trades: lines, badLines: bad, outsideDay: outside, descendingSteps: desc, bars: out.length,
    firstTs, lastTs, levelsSumEqualsVolume: sumLv === sumV, tradesSumEqualsBars: sumN === lines,
  };
  checks.ok = header && header.startsWith('timestamp,symbol,side,size,price') && lines > 0 && bad === 0 && outside === 0 && desc === 0 && checks.levelsSumEqualsVolume && checks.tradesSumEqualsBars && out.length >= 90;
  return { bars: out, checks };
}

(async () => {
  const [start, end, shardS, nS] = process.argv.slice(2);
  const shard = +shardS || 0, nShards = +nS || 1;
  const days = []; for (let t = Date.parse(end + 'T00:00:00Z'); t >= Date.parse(start + 'T00:00:00Z'); t -= 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const jobs = []; for (const d of days) for (const coin of Object.keys(COINS)) jobs.push({ d, coin });
  const mine = jobs.filter((_, i) => i % nShards === shard);
  fs.mkdirSync(RAW, { recursive: true });
  let done = 0, skipped = 0, failed = 0;
  for (const { d, coin } of mine) {
    const C = COINS[coin]; const dir = path.join(FP, coin); fs.mkdirSync(dir, { recursive: true });
    const outF = path.join(dir, d + '.json.gz'), metaF = path.join(dir, d + '.meta.json');
    if (fs.existsSync(outF) && fs.existsSync(metaF)) { skipped++; continue; }
    const t0 = Date.now();
    try {
      const url = `https://public.bybit.com/trading/${C.sym}/${C.sym}${d}.csv.gz`;
      const rawF = path.join(RAW, `${C.sym}${d}.csv.gz`);
      let res = null, dl = null;
      for (let attempt = 0; attempt < 3 && !res; attempt++) {
        dl = await download(url, rawF);
        if (dl.missing) break;
        try { res = await processDay(rawF, coin, d); } catch (e) { console.log(`  gunzip/parse error ${coin} ${d}: ${e.message}; re-downloading`); fs.unlinkSync(rawF); }
      }
      if (!dl || dl.missing) { console.log(`MISSING ${coin} ${d}`); failed++; continue; }
      if (!res) throw new Error('could not process after 3 downloads');
      if (!res.checks.ok) { console.log(`CHECK FAILED ${coin} ${d} ${JSON.stringify(res.checks)} (raw kept)`); failed++; continue; }
      fs.writeFileSync(outF + '.tmp', zlib.gzipSync(JSON.stringify(res.bars), { level: 9 }));
      fs.renameSync(outF + '.tmp', outF);
      const meta = { coin, symbol: C.sym, date: d, source: url, rawBytes: dl.bytes, rawSha256: dl.sha256, levelStepUsd: C.stepUsd, levelRule: 'ceil: level covers (level-step, level]; optional 4th/5th = sell/buy exactly at level price', builderVersion: 2, ...res.checks, outBytes: fs.statSync(outF).size, builtAt: new Date().toISOString() };
      fs.writeFileSync(metaF, JSON.stringify(meta));
      fs.unlinkSync(rawF);
      done++;
      console.log(`${coin} ${d} ok trades=${res.checks.trades} bars=${res.checks.bars} raw=${(dl.bytes / 1e6).toFixed(1)}MB out=${(meta.outBytes / 1e6).toFixed(2)}MB ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (e) { failed++; console.log(`FAIL ${coin} ${d}: ${e.stack || e.message}`); }
  }
  console.log(`SHARD ${shard}/${nShards} END done=${done} skipped=${skipped} failed=${failed}`);
})();
