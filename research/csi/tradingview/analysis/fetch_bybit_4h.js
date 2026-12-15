// Public Bybit klines (no key needed). Usage: node fetch_bybit_4h.js <out.csv> [category=linear] [symbol=BTCUSDT] [interval=240] [startISO]
// Writes time(UTC, yyyy-mm-ddThh:mmZ),open,high,low,close,volume ; only closed bars.
const fs = require('fs');
const [out, category = 'linear', symbol = 'BTCUSDT', interval = '240', startIso = '2020-01-01T00:00:00Z'] = process.argv.slice(2);
const stepMs = (interval === 'D' ? 1440 : +interval) * 60000;
(async () => {
  const rows = new Map(); let end = Date.now(); const start = Date.parse(startIso);
  for (let guard = 0; guard < 400 && end > start; guard++) {
    const url = `https://api.bybit.com/v5/market/kline?category=${category}&symbol=${symbol}&interval=${interval}&end=${end}&limit=1000`;
    let j = null; for (let a = 0; a < 5 && !j; a++) { try { const r = await fetch(url); j = await r.json(); if (j.retCode !== 0) { console.error('retCode', j.retCode, j.retMsg); j = null; } } catch (e) { console.error('retry', e.message); } if (!j) await new Promise((r) => setTimeout(r, 1500)); }
    if (!j) throw new Error('no answer from Bybit');
    const L = j.result.list; if (!L.length) break;
    for (const r of L) rows.set(+r[0], r);
    const oldest = Math.min(...L.map((r) => +r[0])); if (oldest >= end) break; end = oldest - 1;
    await new Promise((r) => setTimeout(r, 120));
  }
  const now = Date.now(); const ks = [...rows.keys()].filter((t) => t >= start && t + stepMs <= now).sort((a, b) => a - b);
  let gaps = 0; for (let i = 1; i < ks.length; i++) if (ks[i] - ks[i - 1] !== stepMs) gaps++;
  const lines = ['time,open,high,low,close,volume', ...ks.map((t) => { const r = rows.get(t); return [new Date(t).toISOString().slice(0, 16) + 'Z', r[1], r[2], r[3], r[4], r[5]].join(','); })];
  fs.writeFileSync(out, lines.join('\n') + '\n');
  console.log(out, 'bars', ks.length, 'first', lines[1].slice(0, 17), 'last', lines[lines.length - 1].slice(0, 17), 'gaps', gaps);
})().catch((e) => { console.error(e); process.exit(1); });
