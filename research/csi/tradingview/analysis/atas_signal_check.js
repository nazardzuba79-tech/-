// Cross-check of the ATAS indicator "CSI Сигнал" against an independent Node calculation.
// Usage: node atas_signal_check.js <bybit_4h.csv> <startISO> [grid=20]
// ATAS shows BTCUSDT@Bybit with prices compressed to a 20-dollar grid (every price rounded up).
// The script applies the same rounding to public Bybit bars, runs the three rules from <startISO>
// exactly as the indicator does (it starts from the first loaded bar) and prints the number of
// position changes and the latest states, to be compared with what ATAS reports.
// It also prints how much the rounding changes the signal compared with exact prices.
const E = require('./swing_backtest.js');
const [csv, startIso, gridArg] = process.argv.slice(2);
const grid = +(gridArg || 20);
const H0 = E.loadCsv(csv, 1 / 6, false);
const s = H0.ms.findIndex((t) => t >= Date.parse(startIso));
const cut = (H, f) => ({ time: H.time.slice(s), ms: H.ms.slice(s), open: H.open.slice(s).map(f), high: H.high.slice(s).map(f), low: H.low.slice(s).map(f), close: H.close.slice(s).map(f) });
const ceilG = (x) => Math.ceil(x / grid - 1e-9) * grid;
function e3(H) {
  const N = H.close.length; const days = []; const dayOf = new Array(N); let started = false;
  for (let i = 0; i < N; i++) { const hh = H.time[i].slice(11, 13); if (hh === '00') { started = true; days.push({ high: H.high[i], low: H.low[i], close: H.close[i] }); } else if (started) { const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; } dayOf[i] = started ? days.length - 1 : -1; }
  const D = { high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const dPos = E.donchian(D, 20, 10);
  const c1 = H.time.map((t, i) => { const k = t.slice(11, 13) === '20' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; });
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  return { c1, c2, c3, e: c1.map((_, i) => c1[i] + c2[i] + c3[i]) };
}
const R = e3(cut(H0, ceilG)), X = e3(cut(H0, (x) => x));
const T = H0.time.slice(s); const N = T.length;
const changes = (a) => { const o = []; let p = 0; for (let i = 0; i < N; i++) if (a[i] !== p) { o.push(T[i] + '=' + a[i]); p = a[i]; } return o; };
const chR = changes(R.e), chX = changes(X.e);
let diffBars = 0, from1000 = 0; for (let i = 0; i < N; i++) if (R.e[i] !== X.e[i]) diffBars++;
for (let i = 1000; i < N; i++) for (const k of ['c1', 'c2', 'c3']) if (R[k][i] !== X[k][i]) { from1000++; break; }
console.log('bars', N, 'first', T[0], 'last closed', T[N - 1]);
console.log('rounded to grid', grid, ': position changes', chR.length, '| state now', JSON.stringify({ d1: R.c1[N - 1], st: R.c2[N - 1], d4: R.c3[N - 1] }));
console.log('  last changes (decided at the close of the bar named):', chR.slice(-8).join('  '));
console.log('exact prices      : position changes', chX.length, '| state now', JSON.stringify({ d1: X.c1[N - 1], st: X.c2[N - 1], d4: X.c3[N - 1] }));
console.log('  last changes:', chX.slice(-8).join('  '));
console.log('bars where the rounded and the exact position differ:', diffBars, 'of', N, '(' + (100 * diffBars / N).toFixed(2) + '%)');
