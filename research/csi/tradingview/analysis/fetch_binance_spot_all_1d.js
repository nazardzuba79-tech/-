// Daily bars of every Binance spot pair quoted in USDT that ever traded, including delisted ones (status BREAK).
// Public API, no key. Usage: node fetch_binance_spot_all_1d.js <out.json.gz> <endISO (exclusive, e.g. 2026-12-01T00:00:00Z)>
// Output: { end, symbols: { SYMBOL: { base, status, t0 (ms of the first day), o:[], h:[], l:[], c:[], q:[quote volume] } } }
// Days are consecutive from t0; a missing day (exchange outage) repeats the previous close with zero volume.
const fs = require('fs');
const zlib = require('zlib');
const [out, endIso] = process.argv.slice(2);
const END = Date.parse(endIso), DAY = 864e5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); if (r.status === 429 || r.status === 418) await sleep(30000); else await sleep(2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('no answer: ' + url); }
(async () => {
  const info = await get('https://api.binance.com/api/v3/exchangeInfo');
  const list = info.symbols.filter((s) => s.quoteAsset === 'USDT');
  const res = {}; let n = 0, filled = 0;
  for (const s of list) {
    const m = new Map(); let start = 0;
    for (;;) {
      const j = await get(`https://api.binance.com/api/v3/klines?symbol=${s.symbol}&interval=1d&limit=1000&startTime=${start}`);
      if (!j.length) break; for (const k of j) if (k[0] + DAY <= END) m.set(k[0], [+k[1], +k[2], +k[3], +k[4], Math.round(+k[7])]);
      const last = j[j.length - 1][0]; if (j.length < 1000 || last + DAY > END) break; start = last + DAY; await sleep(40);
    }
    await sleep(40);
    if (!m.size) continue;
    const ks = [...m.keys()].sort((a, b) => a - b), t0 = ks[0], tN = ks[ks.length - 1];
    const o = [], h = [], l = [], c = [], q = []; let prev = null;
    for (let t = t0; t <= tN; t += DAY) { const r = m.get(t); if (r) { o.push(r[0]); h.push(r[1]); l.push(r[2]); c.push(r[3]); q.push(r[4]); prev = r[3]; } else { o.push(prev); h.push(prev); l.push(prev); c.push(prev); q.push(0); filled++; } }
    res[s.symbol] = { base: s.baseAsset, status: s.status, t0, o, h, l, c, q };
    if (++n % 100 === 0) console.error('done', n, 'of', list.length);
  }
  fs.writeFileSync(out, zlib.gzipSync(JSON.stringify({ end: endIso, symbols: res })));
  console.log(out, 'symbols', n, 'listed', list.length, 'filled days', filled, 'bytes', fs.statSync(out).size);
})().catch((e) => { console.error(e.message); process.exit(1); });
