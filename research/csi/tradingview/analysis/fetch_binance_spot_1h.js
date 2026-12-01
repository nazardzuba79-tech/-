// Public Binance spot klines, 1 hour (no key). Usage: node fetch_binance_spot_1h.js <SYMBOL> <out.csv.gz> <startISO> [endISO]
// Columns: ms,open,high,low,close,volume,taker_buy_volume ; only bars closed before endISO.
const fs = require('fs');
const zlib = require('zlib');
const [symbol, out, startIso, endIso] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); await sleep(r.status === 429 || r.status === 418 ? 30000 : 2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('no answer: ' + url); }
(async () => {
  const end = endIso ? Date.parse(endIso) : Date.now(), step = 3600000; const rows = []; let start = Date.parse(startIso);
  for (;;) {
    const j = await get(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1h&limit=1000&startTime=${start}`);
    if (!j.length) break; for (const k of j) if (k[0] + step <= end) rows.push([k[0], k[1], k[2], k[3], k[4], k[5], k[9]].join(','));
    const last = j[j.length - 1][0]; if (j.length < 1000 || last + step > end) break; start = last + step; await sleep(80);
  }
  let gaps = 0; for (let i = 1; i < rows.length; i++) if (+rows[i].split(',')[0] - +rows[i - 1].split(',')[0] !== step) gaps++;
  fs.writeFileSync(out, zlib.gzipSync('ms,open,high,low,close,volume,taker_buy_volume\n' + rows.join('\n') + '\n'));
  console.log(out, 'bars', rows.length, 'first', new Date(+rows[0].split(',')[0]).toISOString(), 'last', new Date(+rows[rows.length - 1].split(',')[0]).toISOString(), 'gaps', gaps);
})().catch((e) => { console.error(e.message); process.exit(1); });
