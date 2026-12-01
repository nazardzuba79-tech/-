// Compares the "CSI Вершина" indicator as drawn by TradingView with the independent Node calculation.
// Same method as bottom_chart_check.js: the chart files hold the indicator's count of fulfilled conditions
// as a run-length list "YYYYMMDD:count", read from the chart on BITSTAMP:BTCUSD (1D and, optionally, 3D).
// The indicator shows on bar D what was known at the close of day D-1, so the chart is one bar later.
// On 3D a bar shows the largest daily count among its days.
// Usage: node top_chart_check.js <prices.csv> <chart_count.txt> [<prices_3d.csv> <chart_count_3d.txt>]
const fs = require('fs');
const crypto = require('crypto');
const { conditionsTop } = require('./top_candidates.js');
const [pricePath, chartPath, price3Path, chart3Path] = process.argv.slice(2);
const readRl = (p) => fs.readFileSync(p, 'utf8').trim().split(/\s+/).map((x) => { const [d, c] = x.split(':'); return [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, +c]; });
const expand = (dates, rl) => { let k = -1; return dates.map((d) => { while (k + 1 < rl.length && rl[k + 1][0] <= d) k++; return [d, k < 0 ? null : rl[k][1]]; }); };
const L = fs.readFileSync(pricePath, 'utf8').trim().split('\n');
const all = L.slice(1).map((l) => l.split(','));           // includes the last, unfinished bar: the chart has it too
const closed = all.slice(0, -1);
const { cnt } = conditionsTop(closed.map((r) => r[0]), closed.map((r) => +r[4]), closed.map((r) => +r[5]));
const expected = all.map((r, i) => [r[0], i === 0 ? 0 : cnt[i - 1]]);
const chart = expand(all.map((r) => r[0]), readRl(chartPath));
const diff = []; for (let i = 0; i < expected.length; i++) if (expected[i][1] !== chart[i][1]) diff.push({ date: expected[i][0], node: expected[i][1], chart: chart[i][1] });
const sha = (rows) => crypto.createHash('sha256').update(rows.map((r) => r[0] + ',' + r[1]).join('\n')).digest('hex');
console.log('bars compared:', expected.length, '| first', expected[0][0], '| last', expected[expected.length - 1][0]);
console.log('days with a different count:', diff.length);
for (const d of diff.slice(0, 40)) console.log(' ', d.date, 'node', d.node, 'chart', d.chart);
console.log('sha256 of the Node series :', sha(expected));
console.log('sha256 of the chart series:', sha(chart));
if (price3Path && chart3Path) {
  const d3 = fs.readFileSync(price3Path, 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  const c3 = expand(d3, readRl(chart3Path)); let bad = 0; const lines = [];
  for (let i = 0; i < d3.length; i++) {
    const next = i + 1 < d3.length ? d3[i + 1] : '9999-99-99';
    const days = chart.filter((r) => r[0] >= d3[i] && r[0] < next).map((r) => r[1]);
    const want = days.length ? Math.max(...days) : null;
    if (want !== c3[i][1]) { bad++; if (lines.length < 20) lines.push(`  ${d3[i]} chart3D ${c3[i][1]} max of days ${want}`); }
  }
  console.log('3D bars compared:', d3.length, '| bars with a different count:', bad);
  for (const l of lines) console.log(l);
}
