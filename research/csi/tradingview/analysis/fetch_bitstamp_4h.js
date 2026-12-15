// Downloads BTC/USD 4-hour bars from the public Bitstamp API (no key needed) for PREREGISTRATION_SWING.md.
// Usage: node fetch_bitstamp_4h.js <out.csv> [startISO=2013-01-01]
// Only bars that are already closed at download time are written.
const fs = require('fs');
const [outPath, startIso = '2013-01-01'] = process.argv.slice(2);
const STEP = 14400;
(async () => {
  let start = Math.floor(Date.parse(startIso + 'T00:00:00Z') / 1000);
  const now = Math.floor(Date.now() / 1000);
  const rows = new Map(); let calls = 0;
  while (start < now) {
    const url = `https://www.bitstamp.net/api/v2/ohlc/btcusd/?step=${STEP}&limit=1000&start=${start}`;
    let j = null;
    for (let a = 0; a < 4 && !j; a++) { try { const r = await fetch(url); if (r.status === 200) j = await r.json(); else await new Promise((k) => setTimeout(k, 1500 * (a + 1))); } catch (e) { await new Promise((k) => setTimeout(k, 1500 * (a + 1))); } }
    if (!j || !j.data || !j.data.ohlc) throw new Error('no data for start ' + start);
    calls++;
    const o = j.data.ohlc; if (!o.length) break;
    let last = start;
    for (const b of o) { const t = +b.timestamp; if (t + STEP <= now) rows.set(t, [t, +b.open, +b.high, +b.low, +b.close, +b.volume]); if (t > last) last = t; }
    if (last + STEP <= start) break;
    start = last + STEP;
    await new Promise((k) => setTimeout(k, 250));
  }
  const all = [...rows.values()].sort((a, b) => a[0] - b[0]);
  const lines = ['time,open,high,low,close,volume', ...all.map((r) => [new Date(r[0] * 1000).toISOString().slice(0, 16) + 'Z', r[1], r[2], r[3], r[4], r[5]].join(','))];
  fs.writeFileSync(outPath, lines.join('\n') + '\n');
  let gaps = 0, maxGap = 0; for (let i = 1; i < all.length; i++) { const d = all[i][0] - all[i - 1][0]; if (d !== STEP) { gaps++; if (d > maxGap) maxGap = d; } }
  console.log('calls', calls, '| bars', all.length, '| first', lines[1].slice(0, 17), '| last', lines[lines.length - 1].slice(0, 17), '| gaps', gaps, '| longest gap, hours', maxGap / 3600);
})().catch((e) => { console.error(String(e)); process.exit(1); });
