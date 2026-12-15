// Compares the "CSI Дно" indicator as drawn by TradingView with the independent Node calculation.
// The chart file holds the indicator's count of fulfilled conditions as a run-length list "YYYYMMDD:count"
// (a new entry each time the count changes), read from the chart on BITSTAMP:BTCUSD 1D.
// The indicator shows on bar D what was known at the close of day D-1, so the chart is one bar later.
// Usage: node bottom_chart_check.js <prices.csv> <chart_count.txt>
const fs = require('fs');
const crypto = require('crypto');
const { conditions } = require('./bottom_candidates.js');
const [pricePath, chartPath] = process.argv.slice(2);
const L = fs.readFileSync(pricePath, 'utf8').trim().split('\n');
const all = L.slice(1).map((l) => l.split(','));           // includes the last, unfinished bar: the chart has it too
const closed = all.slice(0, -1);
const date = closed.map((r) => r[0]), close = closed.map((r) => +r[4]), volume = closed.map((r) => +r[5]);
const { cnt } = conditions(date, close, volume);
// expected chart series: bar i shows the count of day i-1; the first bar has no previous day
const expected = all.map((r, i) => [r[0], i === 0 ? 0 : cnt[i - 1]]);
// chart series rebuilt from the run-length list
const rl = fs.readFileSync(chartPath, 'utf8').trim().split(/\s+/).map((x) => { const [d, c] = x.split(':'); return [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, +c]; });
let k = -1; const chart = all.map((r) => { while (k + 1 < rl.length && rl[k + 1][0] <= r[0]) k++; return [r[0], k < 0 ? null : rl[k][1]]; });
const diff = []; for (let i = 0; i < expected.length; i++) if (expected[i][1] !== chart[i][1]) diff.push({ date: expected[i][0], node: expected[i][1], chart: chart[i][1] });
const sha = (rows) => crypto.createHash('sha256').update(rows.map((r) => r[0] + ',' + r[1]).join('\n')).digest('hex');
console.log('bars compared:', expected.length, '| first', expected[0][0], '| last', expected[expected.length - 1][0]);
console.log('days with a different count:', diff.length);
for (const d of diff.slice(0, 40)) console.log(' ', d.date, 'node', d.node, 'chart', d.chart);
console.log('sha256 of the Node series :', sha(expected));
console.log('sha256 of the chart series:', sha(chart));

// Optional: the same indicator on a 3D chart. There a bar shows the largest daily count among its days,
// so the expected value is the maximum of the 1D chart series over the days of each 3D bar.
// Extra arguments: <prices_3d.csv> <chart_count_3d.txt>
const [price3Path, chart3Path] = process.argv.slice(4);
if (price3Path && chart3Path) {
  const d3 = fs.readFileSync(price3Path, 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  const rl3 = fs.readFileSync(chart3Path, 'utf8').trim().split(/\s+/).map((x) => { const [d, c] = x.split(':'); return [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, +c]; });
  let k3 = -1, bad = 0; const lines = [];
  for (let i = 0; i < d3.length; i++) {
    while (k3 + 1 < rl3.length && rl3[k3 + 1][0] <= d3[i]) k3++;
    const shown = k3 < 0 ? null : rl3[k3][1];
    const next = i + 1 < d3.length ? d3[i + 1] : '9999-99-99';
    const days = chart.filter((r) => r[0] >= d3[i] && r[0] < next).map((r) => r[1]);
    const want = days.length ? Math.max(...days) : null;
    if (want !== shown) { bad++; if (lines.length < 20) lines.push(`  ${d3[i]} chart3D ${shown} max of days ${want}`); }
  }
  console.log('3D bars compared:', d3.length, '| bars with a different count:', bad);
  for (const l of lines) console.log(l);
}
