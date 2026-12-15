// Data check for the trend+delta study: first/last timestamps, row counts, sort order, duplicates and gaps
// of the 15m/1h perp kline files and the 5m open-interest (metrics) files. Read-only.
// Usage (from research/csi/tradingview): node analysis/trend_delta/check_data.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const BIG = path.join(__dirname, '..', '..', 'exports', 'big');
const iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
function check(file, stepMs) {
  const p = path.join(BIG, file); if (!fs.existsSync(p)) return console.log(`${file}: MISSING`);
  let txt = fs.readFileSync(p); if (file.endsWith('.gz')) txt = zlib.gunzipSync(txt); const lines = txt.toString('utf8').split('\n');
  const head = lines[0]; const ts = []; let nonNum = 0, emptyVal = 0, zeroVol = 0; const zeroDays = new Set();
  for (let i = 1; i < lines.length; i++) { const l = lines[i]; if (!l) continue; const r = l.split(','); const ms = +r[0]; if (!Number.isFinite(ms)) { nonNum++; continue; } if (r.slice(1).some((v) => v === '' || !Number.isFinite(+v))) emptyVal++; if (+r[r.length === 3 ? 1 : 5] === 0) { zeroVol++; zeroDays.add(new Date(ms).toISOString().slice(0, 10)); } ts.push(ms); }
  let unsorted = 0, dups = 0, offGrid = 0; const gaps = [];
  for (let i = 0; i < ts.length; i++) { if (ts[i] % stepMs !== 0) offGrid++; if (i === 0) continue; const d = ts[i] - ts[i - 1];
    if (d < 0) unsorted++; else if (d === 0) dups++; else if (d > stepMs) gaps.push({ from: ts[i - 1], to: ts[i], missing: Math.round(d / stepMs) - 1 }); }
  const missTot = gaps.reduce((a, g) => a + g.missing, 0); const big = [...gaps].sort((a, b) => b.missing - a.missing).slice(0, 5);
  const expected = Math.round((ts[ts.length - 1] - ts[0]) / stepMs) + 1;
  console.log(`${file} [${head}]\n  rows ${ts.length} | ${iso(ts[0])} .. ${iso(ts[ts.length - 1])} UTC | expected ${expected} | unsorted ${unsorted} | dups ${dups} | off-grid ${offGrid} | bad rows ${nonNum + emptyVal}\n  gaps ${gaps.length}, missing bars ${missTot} (${(100 * missTot / expected).toFixed(3)}%)` +
    `
  rows with zero ${head.includes("open_interest") ? "open interest" : "volume"}: ${zeroVol}` + (zeroVol ? ` on ${zeroDays.size} days, e.g. ${[...zeroDays].slice(0, 6).join(" ")}` : "") + (big.length ? '\n  largest: ' + big.map((g) => `${iso(g.from)} -> ${iso(g.to)} (${g.missing} bars, ${(g.missing * stepMs / 3600e3).toFixed(1)}h)`).join('; ') : ''));
  const gte1d = gaps.filter((g) => g.missing * stepMs >= 864e5); if (gte1d.length) console.log(`  gaps >= 1 day: ${gte1d.length}`);
}
for (const s of ['btc', 'eth', 'sol']) { check(`${s}usdt_binance_perp_15m_20261130.csv.gz`, 15 * 60e3); check(`${s}usdt_binance_perp_1h_20261130.csv.gz`, 3600e3); }
for (const s of ['btc', 'eth', 'sol']) check(`${s}usdt_perp_metrics_5m_vision.csv`, 5 * 60e3);
