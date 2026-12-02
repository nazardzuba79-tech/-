// Which 5m bar does the OI change between snapshots T-5m and T line up with? Usage: node check_oi_lag.js <dir>
'use strict';
const fs = require('fs'); const path = require('path');
const dir = process.argv[2]; const M5 = 300000;
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const mt = fs.readFileSync(path.join(dir, 'btcusdt_perp_metrics_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).filter((r) => r[1] > 0);
const oi = new Map(mt.map((r) => [r[0], r[1]]));
const bar = new Map(kl.map((r) => [r[0], r]));
// For lag L (in bars): pair |dOI(T)| with volume of the bar that starts at T - 5m + L*5m. L=0 means the bar [T-5m, T) (closes at T).
function corr(a, b) { const n = a.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return sab / Math.sqrt(saa * sbb); }
const rank = (a) => { const idx = a.map((x, i) => i).sort((i, j) => a[i] - a[j]); const r = new Array(a.length); idx.forEach((k, p) => { r[k] = p; }); return r; };
for (const L of [-2, -1, 0, 1, 2]) {
  const A = [], V = [], R = [], Dsign = [], Ret = [];
  for (const r of mt) { const T = r[0]; const p = oi.get(T - M5); if (p === undefined) continue; const b = bar.get(T - M5 + L * M5); if (!b) continue; const d = r[1] - p; A.push(Math.abs(d)); V.push(b[5]); R.push(Math.abs(Math.log(b[4] / b[1]))); Dsign.push(d); Ret.push(Math.log(b[4] / b[1])); }
  console.log('lag', L, 'n', A.length, 'spearman |dOI| vs vol', corr(rank(A), rank(V)).toFixed(4), ' vs |ret|', corr(rank(A), rank(R)).toFixed(4), ' dOI vs ret', corr(rank(Dsign), rank(Ret)).toFixed(4));
}
