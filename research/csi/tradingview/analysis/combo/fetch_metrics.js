// PREREGISTRATION_COMBINATIONS.md, part B: 5-minute open interest for ETHUSDT and SOLUSDT (Binance USDT-M perpetual)
// from the public daily "metrics" archives of data.binance.vision (no keys). Raw zips cached in exports/big/combo/metrics_raw/.
// Writes exports/big/combo/{eth,sol}usdt_perp_metrics_5m_vision.csv (ms,open_interest,open_interest_value).
// Usage: node analysis/combo/fetch_metrics.js [SYMBOL ...]
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const OUT = path.join(__dirname, '..', '..', 'exports', 'big', 'combo'); const CACHE = path.join(OUT, 'metrics_raw'); fs.mkdirSync(CACHE, { recursive: true });
const BASE = 'https://data.binance.vision/data/futures/um/daily/metrics';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getZip(url, file) {
  const p = path.join(CACHE, file); if (fs.existsSync(p)) { const b = fs.readFileSync(p); return b.length ? b : null; }
  for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 404) { fs.writeFileSync(p, Buffer.alloc(0)); return null; } if (r.status === 200) { const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(p, b); return b; } } catch (e) { /* retry */ } await sleep(2000 * (a + 1)); }
  throw new Error('failed ' + url);
}
function unzipOne(buf) { if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip'); const method = buf.readUInt16LE(8), csize = buf.readUInt32LE(18), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28); const start = 30 + nlen + xlen; let data; if (csize > 0) data = buf.subarray(start, start + csize); else { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); const cs = buf.readUInt32LE(cd + 20); data = buf.subarray(start, start + cs); } return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8'); }
(async () => {
  const syms = process.argv.slice(2).length ? process.argv.slice(2) : ['ETHUSDT', 'SOLUSDT'];
  const end = Date.UTC(2026, 11, 1); // through 2026-11-30
  for (const S of syms) {
    const days = []; for (let t = Date.UTC(2020, 8, 1); t < end; t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
    const mt = new Map(); let missing = 0, done = 0; const CONC = 4;
    const work = async (s) => { const f = `${S}-metrics-${s}.zip`; const b = await getZip(`${BASE}/${S}/${f}`, f); if (!b) { missing++; return; }
      for (const line of unzipOne(b).split('\n')) { const r = line.split(','); if (r.length < 4 || !/^\d{4}-/.test(r[0])) continue; const ms = Date.parse(r[0].replace(' ', 'T') + 'Z'); mt.set(ms, `${ms},${r[2]},${r[3]}`); } };
    for (let i = 0; i < days.length; i += CONC) { await Promise.all(days.slice(i, i + CONC).map(work)); done += CONC; if (done % 200 < CONC) process.stdout.write(`${S} ${days[i]}\n`); await sleep(120); }
    const mk = [...mt.keys()].sort((a, b) => a - b);
    fs.writeFileSync(path.join(OUT, `${S.toLowerCase()}_perp_metrics_5m_vision.csv`), 'ms,open_interest,open_interest_value\n' + mk.map((k) => mt.get(k)).join('\n') + '\n');
    console.log(`${S}: ${mk.length} rows ${mk.length ? new Date(mk[0]).toISOString() + ' .. ' + new Date(mk[mk.length - 1]).toISOString() : ''}, missing days ${missing}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
