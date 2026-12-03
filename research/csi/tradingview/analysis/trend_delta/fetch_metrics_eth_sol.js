// Downloads Binance USDT-M futures daily "metrics" files (5-minute open interest) for ETHUSDT and SOLUSDT
// from the public archive data.binance.vision (no keys, no account), same approach as analysis/fetch_binance_vision.js.
// Every day from 2020-01-01 to END is requested (404 = no file that day), so the true first date and any holes are found.
// Writes exports/big/{eth,sol}usdt_perp_metrics_5m_vision.csv (ms,open_interest,open_interest_value).
// Raw zips go to exports/big/trend_delta_raw/ and are deleted after the CSVs are written.
// Usage (from research/csi/tradingview): node analysis/trend_delta/fetch_metrics_eth_sol.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const OUT = path.join(__dirname, '..', '..', 'exports', 'big');
const RAW = path.join(OUT, 'trend_delta_raw'); fs.mkdirSync(RAW, { recursive: true });
const BASE = 'https://data.binance.vision/data/futures/um';
const START = Date.UTC(2020, 0, 1), END = Date.UTC(2026, 10, 30); // inclusive, 2026-11-30
const CONC = 6;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getZip(url, file) {
  const p = path.join(RAW, file); if (fs.existsSync(p)) { const b = fs.readFileSync(p); return b.length ? b : null; }
  for (let a = 0; a < 6; a++) {
    try { const r = await fetch(url); if (r.status === 404) { fs.writeFileSync(p, Buffer.alloc(0)); return null; }
      if (r.status === 200) { const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(p, b); return b; } } catch (e) { /* retry */ }
    await sleep(1500 * (a + 1));
  }
  throw new Error('failed ' + url);
}
function unzipOne(buf) { if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip'); const method = buf.readUInt16LE(8), csize = buf.readUInt32LE(18), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28); const start = 30 + nlen + xlen; let data; if (csize > 0) data = buf.subarray(start, start + csize); else { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); const cs = buf.readUInt32LE(cd + 20); data = buf.subarray(start, start + cs); } return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8'); }
(async () => {
  for (const sym of ['ETHUSDT', 'SOLUSDT']) {
    const days = []; for (let t = START; t <= END; t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
    const mt = new Map(); const have = []; let bad = 0, idx = 0, done = 0;
    const worker = async () => { while (idx < days.length) { const s = days[idx++]; const f = `${sym}-metrics-${s}.zip`;
      const b = await getZip(`${BASE}/daily/metrics/${sym}/${f}`, f); done++;
      if (b) { have.push(s); for (const line of unzipOne(b).split('\n')) { const r = line.split(','); if (r.length < 4 || !/^\d{4}-/.test(r[0])) continue;
        const ms = Date.parse(r[0].replace(' ', 'T') + 'Z'); if (!Number.isFinite(ms) || r[2] === '' || r[3] === '') { bad++; continue; } mt.set(ms, `${ms},${r[2]},${r[3]}`); } }
      if (done % 200 === 0) process.stdout.write(`${sym} ${done}/${days.length}\n`); await sleep(40); } };
    await Promise.all(Array.from({ length: CONC }, worker));
    have.sort(); const mk = [...mt.keys()].sort((a, b) => a - b);
    const out = path.join(OUT, `${sym.toLowerCase()}_perp_metrics_5m_vision.csv`);
    fs.writeFileSync(out, 'ms,open_interest,open_interest_value\n' + mk.map((k) => mt.get(k)).join('\n') + '\n');
    const missingAfterFirst = days.filter((d) => d >= have[0] && !have.includes(d));
    console.log(`${sym}: ${mk.length} rows, day files ${have.length} (${have[0]} .. ${have[have.length - 1]}), missing days after first: ${missingAfterFirst.length} ${missingAfterFirst.slice(0, 20).join(' ')}, rows with empty OI skipped: ${bad}`);
  }
  for (const f of fs.readdirSync(RAW)) fs.unlinkSync(path.join(RAW, f));
  fs.rmdirSync(RAW);
  console.log('raw zips deleted');
})().catch((e) => { console.error(e); process.exit(1); });
