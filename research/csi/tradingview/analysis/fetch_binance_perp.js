// Public Binance USDT-M futures data (no key). Usage:
//   node fetch_binance_perp.js klines <SYMBOL> <interval: 15m|1h> <out.csv.gz> [endISO]
//   node fetch_binance_perp.js funding <SYMBOL> <out.csv> [endISO]
// klines columns: ms,open,high,low,close,volume,taker_buy_volume ; only bars closed before endISO (default: now).
const fs = require('fs');
const zlib = require('zlib');
const [kind, symbol, a3, a4, a5] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); if (r.status === 429 || r.status === 418) await sleep(20000); else await sleep(2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('no answer: ' + url); }
(async () => {
  if (kind === 'klines') {
    const interval = a3, out = a4, end = a5 ? Date.parse(a5) : Date.now(); const step = interval === '15m' ? 900000 : 3600000;
    const rows = []; let start = 0;
    for (;;) {
      const j = await get(`https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=1500&startTime=${start}`);
      if (!j.length) break;
      for (const k of j) if (k[0] + step <= end) rows.push([k[0], k[1], k[2], k[3], k[4], k[5], k[9]].join(','));
      const last = j[j.length - 1][0]; if (j.length < 1500 || last + step > end) break; start = last + step; await sleep(120);
    }
    let gaps = 0; for (let i = 1; i < rows.length; i++) if (+rows[i].split(',')[0] - +rows[i - 1].split(',')[0] !== step) gaps++;
    fs.writeFileSync(out, zlib.gzipSync('ms,open,high,low,close,volume,taker_buy_volume\n' + rows.join('\n') + '\n'));
    console.log(out, 'bars', rows.length, 'first', new Date(+rows[0].split(',')[0]).toISOString(), 'last', new Date(+rows[rows.length - 1].split(',')[0]).toISOString(), 'gaps', gaps);
  } else if (kind === 'funding') {
    const out = a3, end = a4 ? Date.parse(a4) : Date.now(); const rows = []; let start = Date.parse('2019-09-01T00:00:00Z'); // a zero start is read by the API as "no start" and gives only the latest rows
    for (;;) {
      const j = await get(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${symbol}&limit=1000&startTime=${start}`);
      if (!j.length) break; for (const f of j) if (f.fundingTime <= end) rows.push(f.fundingTime + ',' + f.fundingRate);
      const last = j[j.length - 1].fundingTime; if (last > end) break; start = last + 1; await sleep(700); // the API may answer with fewer rows than the limit, so only an empty answer ends the loop
    }
    fs.writeFileSync(out, 'ms,rate\n' + rows.join('\n') + '\n'); console.log(out, 'funding rows', rows.length);
  } else throw new Error('kind?');
})().catch((e) => { console.error(e.message); process.exit(1); });
