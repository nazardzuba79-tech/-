// Downloads public Binance USDT-M futures archives from data.binance.vision (no keys, no account):
//   klines 5m for BTCUSDT (monthly files, daily files for the current month) and the daily "metrics" files (5-minute open interest).
// Writes exports/big/btcusdt_perp_5m_vision.csv and exports/big/btcusdt_perp_metrics_5m_vision.csv. Resumable: raw zips are cached in exports/big/vision/.
// Usage (from research/csi/tradingview): node analysis/fetch_binance_vision.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const OUT = path.join(__dirname, '..', 'exports', 'big'); const CACHE = path.join(OUT, 'vision'); fs.mkdirSync(CACHE, { recursive: true });
const BASE = 'https://data.binance.vision/data/futures/um';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getZip(url, file) {
  const p = path.join(CACHE, file); if (fs.existsSync(p)) { const b = fs.readFileSync(p); return b.length ? b : null; }
  for (let a = 0; a < 5; a++) { try { const r = await fetch(url); if (r.status === 404) { fs.writeFileSync(p, Buffer.alloc(0)); return null; } if (r.status === 200) { const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(p, b); return b; } } catch (e) { /* retry */ } await sleep(1500 * (a + 1)); }
  throw new Error('failed ' + url);
}
// minimal reader of a zip with one file (local header + deflate)
function unzipOne(buf) { if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip'); const method = buf.readUInt16LE(8), csize = buf.readUInt32LE(18), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28); const start = 30 + nlen + xlen; let data; if (csize > 0) data = buf.subarray(start, start + csize); else { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); const cs = buf.readUInt32LE(cd + 20); data = buf.subarray(start, start + cs); } return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8'); }
const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`;
(async () => {
  const now = new Date(); const curY = now.getUTCFullYear(), curM = now.getUTCMonth() + 1;
  // ---- klines 5m
  const kl = new Map();
  const addK = (txt) => { for (const line of txt.split('\n')) { const r = line.split(','); if (r.length < 11 || !/^\d/.test(r[0])) continue; kl.set(+r[0], `${r[0]},${r[1]},${r[2]},${r[3]},${r[4]},${r[5]},${r[9]}`); } };
  for (let y = 2020; y <= curY; y++) for (let m = 1; m <= 12; m++) { if (y === curY && m >= curM) break; const f = `BTCUSDT-5m-${ym(y, m)}.zip`; const b = await getZip(`${BASE}/monthly/klines/BTCUSDT/5m/${f}`, f); if (b) addK(unzipOne(b));
    else { // the monthly file of a just-finished month is published later: use the daily files of that month
      for (let d = new Date(Date.UTC(y, m - 1, 1)); d.getUTCMonth() === m - 1; d = new Date(d.getTime() + 864e5)) { const s = d.toISOString().slice(0, 10); const fd = `BTCUSDT-5m-${s}.zip`; const bd = await getZip(`${BASE}/daily/klines/BTCUSDT/5m/${fd}`, fd); if (bd) addK(unzipOne(bd)); await sleep(100); } }
    process.stdout.write('.'); await sleep(100); }
  for (let d = new Date(Date.UTC(curY, curM - 1, 1)); d < new Date(Date.UTC(curY, curM - 1, now.getUTCDate())); d = new Date(d.getTime() + 864e5)) { const s = d.toISOString().slice(0, 10); const f = `BTCUSDT-5m-${s}.zip`; const b = await getZip(`${BASE}/daily/klines/BTCUSDT/5m/${f}`, f); if (b) addK(unzipOne(b)); await sleep(100); }
  // the previous month may still be only in daily files right after it ends
  const keys = [...kl.keys()].sort((a, b) => a - b);
  fs.writeFileSync(path.join(OUT, 'btcusdt_perp_5m_vision.csv'), 'ms,open,high,low,close,volume,taker_buy_volume\n' + keys.map((k) => kl.get(k)).join('\n') + '\n');
  console.log(`\nklines 5m: ${keys.length} bars, ${new Date(keys[0]).toISOString()} .. ${new Date(keys[keys.length - 1]).toISOString()}`);
  // ---- metrics (open interest every 5 minutes), daily files
  const mt = new Map(); let first = null, missing = 0;
  for (let d = new Date(Date.UTC(2020, 0, 1)); d < new Date(Date.UTC(curY, curM - 1, now.getUTCDate())); d = new Date(d.getTime() + 864e5)) {
    const s = d.toISOString().slice(0, 10); const f = `BTCUSDT-metrics-${s}.zip`;
    if (first === null && d < new Date(Date.UTC(2021, 8, 1))) { // probe monthly before the known start to avoid 600 requests
      if (d.getUTCDate() !== 1) continue; }
    const b = await getZip(`${BASE}/daily/metrics/BTCUSDT/${f}`, f); if (!b) { missing++; continue; }
    if (first === null) first = s;
    for (const line of unzipOne(b).split('\n')) { const r = line.split(','); if (r.length < 4 || !/^\d{4}-/.test(r[0])) continue; const ms = Date.parse(r[0].replace(' ', 'T') + 'Z'); mt.set(ms, `${ms},${r[2]},${r[3]}`); }
    if (mt.size % 2880 === 0) process.stdout.write('+'); await sleep(60);
  }
  const mk = [...mt.keys()].sort((a, b) => a - b);
  fs.writeFileSync(path.join(OUT, 'btcusdt_perp_metrics_5m_vision.csv'), 'ms,open_interest,open_interest_value\n' + mk.map((k) => mt.get(k)).join('\n') + '\n');
  console.log(`\nmetrics: ${mk.length} rows from ${first}, missing days ${missing}`);
})().catch((e) => { console.error(e); process.exit(1); });
