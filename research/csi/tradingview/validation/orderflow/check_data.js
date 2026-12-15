// Scratch data sanity checks for the order-flow review. Usage: node check_data.js <dir>
'use strict';
const fs = require('fs'); const path = require('path');
const dir = process.argv[2];
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const M5 = 300000;
let misal = 0, gaps = 0, gapBars = 0, bigGaps = [], nan = 0, tbGtV = 0, zeroV = 0, hl = 0, dup = 0;
for (let i = 0; i < kl.length; i++) { const r = kl[i];
  if (r.some((x) => !Number.isFinite(x))) nan++;
  if (r[0] % M5) misal++;
  if (r[6] > r[5] + 1e-9) tbGtV++;
  if (r[5] === 0) zeroV++;
  if (r[2] < Math.max(r[1], r[4]) || r[3] > Math.min(r[1], r[4])) hl++;
  if (i) { const dt = r[0] - kl[i - 1][0]; if (dt === 0) dup++; if (dt > M5) { gaps++; gapBars += dt / M5 - 1; if (dt > 3 * M5) bigGaps.push([new Date(kl[i - 1][0]).toISOString(), dt / M5 - 1]); } if (dt < 0) console.log('unsorted at', i); }
}
console.log({ n: kl.length, misal, nan, tbGtV, zeroV, hlInconsistent: hl, dup, gaps, gapBars });
console.log('gaps > 3 bars:', bigGaps.length, bigGaps.slice(0, 30));
// open vs previous close
let gapOpen = 0; for (let i = 1; i < kl.length; i++) if (Math.abs(kl[i][1] / kl[i - 1][4] - 1) > 0.002) gapOpen++;
console.log('opens >0.2% away from prev close:', gapOpen);
// metrics timing
const mt = fs.readFileSync(path.join(dir, 'btcusdt_perp_metrics_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const offs = new Map(); let mtBad = 0, mtGap = 0, mtDup = 0;
for (let i = 0; i < mt.length; i++) { const r = mt[i]; const o = ((r[0] % M5) + M5) % M5; const key = Math.round(o / 1000); offs.set(key, (offs.get(key) || 0) + 1); if (!(r[1] > 0)) mtBad++; if (i && mt[i][0] - mt[i - 1][0] > M5 * 1.5) mtGap++; if (i && mt[i][0] === mt[i - 1][0]) mtDup++; }
const top = [...offs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
console.log('metrics rows', mt.length, 'bad', mtBad, 'gaps', mtGap, 'dup', mtDup, 'offset-in-5m (s) -> count (top 15):', top);
// how many offsets would round to a minute AFTER the nominal 5m mark, and seconds after nominal
let after = 0, before = 0, exact = 0, roundedNot5 = 0;
for (const r of mt) { const rm = Math.round(r[0] / 60e3) * 60e3; if (rm % M5) roundedNot5++; const near = Math.round(r[0] / M5) * M5; if (r[0] > near) after++; else if (r[0] < near) before++; else exact++; }
console.log({ exact, after_nominal: after, before_nominal: before, rounded_minute_not_on_5m_grid: roundedNot5 });
// OI coverage for 5m bar closes from first metrics
const oiAt = new Map(mt.filter((r) => r[1] > 0).map((r) => [Math.round(r[0] / 60e3) * 60e3, r[1]]));
let miss = 0, tot = 0; for (const r of kl) { if (r[0] < mt[0][0]) continue; tot++; if (!oiAt.has(r[0] + M5)) miss++; }
console.log('5m bars after OI start', tot, 'missing OI at close', miss);
// per-year distribution of second offsets
const byYear = {}; for (const r of mt) { const y = new Date(r[0]).getUTCFullYear(); const o = Math.round((((r[0] % M5) + M5) % M5) / 1000); byYear[y] = byYear[y] || {}; byYear[y][o] = (byYear[y][o] || 0) + 1; }
for (const y in byYear) console.log(y, Object.entries(byYear[y]).sort((a, b) => b[1] - a[1]).slice(0, 6));
