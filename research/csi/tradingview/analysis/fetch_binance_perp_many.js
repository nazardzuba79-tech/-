// Stage 2 data: daily bars and funding history of Binance USDT-M perpetuals for BTC and every coin that was in a monthly basket.
// Public API, no key. Resumable: one JSON file per symbol in <outDir>; a symbol already saved is skipped.
// Usage: node fetch_binance_perp_many.js <portfolio_universe.json> <outDir> <endISO exclusive>
// A spot symbol XUSDT is matched to the perpetual XUSDT, or 1000XUSDT when the first does not exist.
// File: { spot, perp, t0, o:[daily opens], c:[daily closes], f:[[ms,rate],...] } or { spot, perp:null } when there is no perpetual.
const fs = require('fs');
const path = require('path');
const [uniPath, outDir, endIso] = process.argv.slice(2);
const END = Date.parse(endIso), DAY = 864e5, START = Date.parse('2019-09-01T00:00:00Z');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) { for (let a = 0; a < 8; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); if (r.status === 400) return null; await sleep(r.status === 429 || r.status === 418 ? 65000 : 2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('no answer: ' + url); }
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const uni = JSON.parse(fs.readFileSync(uniPath, 'utf8')); const set = new Set(['BTCUSDT']);
  for (const [month, list] of Object.entries(uni)) if (month >= '2020-02-01') for (const n of list) set.add(n.split('@')[0]);
  let n = 0, skipped = 0;
  for (const s of [...set].sort()) {
    const file = path.join(outDir, s + '.json'); if (fs.existsSync(file)) { skipped++; continue; }
    let perp = null, rows = null;
    for (const cand of [s, '1000' + s]) { const j = await get(`https://fapi.binance.com/fapi/v1/klines?symbol=${cand}&interval=1d&limit=1500&startTime=${START}`); await sleep(100); if (j && j.length) { perp = cand; rows = j; break; } }
    if (!perp) { fs.writeFileSync(file, JSON.stringify({ spot: s, perp: null })); continue; }
    const m = new Map(); for (;;) { for (const k of rows) if (k[0] + DAY <= END) m.set(k[0], [+k[1], +k[4]]); const last = rows[rows.length - 1][0]; if (rows.length < 1500 || last + DAY > END) break; rows = await get(`https://fapi.binance.com/fapi/v1/klines?symbol=${perp}&interval=1d&limit=1500&startTime=${last + DAY}`); await sleep(100); if (!rows || !rows.length) break; }
    const ks = [...m.keys()].sort((a, b) => a - b); if (!ks.length) { fs.writeFileSync(file, JSON.stringify({ spot: s, perp: null })); continue; }
    const o = [], c = []; let prev = null; for (let t = ks[0]; t <= ks[ks.length - 1]; t += DAY) { const r = m.get(t); if (r) { o.push(r[0]); c.push(r[1]); prev = r[1]; } else { o.push(prev); c.push(prev); } }
    const f = []; let st = ks[0] - DAY; for (;;) { const j = await get(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${perp}&limit=1000&startTime=${st}`); await sleep(380); if (!j || !j.length) break; for (const x of j) if (x.fundingTime < END) f.push([x.fundingTime, +x.fundingRate]); const last = j[j.length - 1].fundingTime; if (last >= END || j.length < 2) break; st = last + 1; }
    fs.writeFileSync(file, JSON.stringify({ spot: s, perp, t0: ks[0], o, c, f }));
    if (++n % 10 === 0) console.error('done', n + skipped, 'of', set.size);
  }
  console.log('finished: new', n, 'already there', skipped, 'total symbols', set.size);
})().catch((e) => { console.error(e.message); process.exit(1); });
