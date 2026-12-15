// Combined signal of the three trend candidates per PREREGISTRATION_ENSEMBLE.md.
// Usage: node ensemble_backtest.js <btc_4h.csv> <out.json> [positions_out.json]
// Exposure e[t] in [0,1] is decided at the close of 4h bar t and held from open t+1 to open t+2.
// Cost: 0.15% of the traded part of the account.
const fs = require('fs');
const E = require('./swing_backtest.js');
const [h4Path, outPath, posPath] = process.argv.slice(2);
const COST = 0.0015;
const H = E.loadCsv(h4Path, 1 / 6, false);
const N = H.close.length;

// daily bars from the 4h bars (UTC days); a day is complete at the close of its 20:00 bar
const days = []; const dayOf = new Array(N);
for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
const toH4 = (dailyPos) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dailyPos[k] : 0; });
const c1 = toH4(E.donchian(D, 20, 10));
const c2 = E.supertrend(H, 10, 3);
const c3 = E.donchian(H, 55, 20);
const c4 = toH4(E.above200(D));
const e3 = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
const e4 = c1.map((_, i) => (c1[i] + c2[i] + c3[i] + c4[i]) / 4);
const hold = c1.map(() => 1);

function stats(exp, from, to) {
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0, turnover = 0, sumE = 0, bars = 0; const steps = { buy: 0, add: 0, reduce: 0, exit: 0 };
  for (let t = from; t <= to && t + 2 < N; t++) {
    const e = exp[t];
    if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); turnover += Math.abs(e - prev); changes++; if (e > prev) { if (prev < 1e-12) steps.buy++; else steps.add++; } else if (e < 1e-12) steps.exit++; else steps.reduce++; prev = e; }
    eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); sumE += e; bars++;
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  eq *= 1 - COST * prev;
  const last = Math.min(to, N - 3); const yrs = (H.ms[last] - H.ms[from]) / (365.25 * 864e5) + 1 / 6 / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(cagr / -mdd).toFixed(2), changes, changes_per_year: +(changes / yrs).toFixed(1), turnover_per_year: +(turnover / yrs).toFixed(1), avg_exposure_pct: +(100 * sumE / Math.max(1, bars)).toFixed(0), steps };
}
const span = (y0, y1) => E.span(H, y0, y1);
const periods = { main: span(2016, 2026), half1: span(2016, 2020), half2: span(2021, 2026) };
const rows = { 'Просте утримання': hold, 'Правило 200 днів': c4, '1 день: Donchian 20/10': c1, '4 години: Supertrend 10/3': c2, '4 години: Donchian 55/20': c3, 'E3 (три правила)': e3, 'E4 (три правила + 200 днів)': e4 };
const out = { meta: { h4: h4Path, bars: N, first: H.time[0], last: H.time[N - 1], cost: COST }, results: {}, verdict: {}, per_year: {} };
for (const [k, exp] of Object.entries(rows)) { out.results[k] = {}; for (const [pn, [a, b]] of Object.entries(periods)) out.results[k][pn] = stats(exp, a, b); }
const B = out.results;
for (const k of ['E3 (три правила)', 'E4 (три правила + 200 днів)']) { const r = B[k], t = B['Правило 200 днів'], h = B['Просте утримання']; const a = r.main.maxdd_pct > t.main.maxdd_pct, b = r.main.ratio > t.main.ratio && r.main.ratio > h.main.ratio, c = r.half1.ratio > t.half1.ratio && r.half2.ratio > t.half2.ratio; out.verdict[k] = { smaller_drawdown_main: a, better_ratio_than_both_main: b, better_ratio_than_trend200_in_both_halves: c, passed: a && b && c }; }
out.chosen = out.verdict['E3 (три правила)'].passed ? 'E3' : out.verdict['E4 (три правила + 200 днів)'].passed ? 'E4' : null;
const best = ['1 день: Donchian 20/10', '4 години: Supertrend 10/3', '4 години: Donchian 55/20'].sort((x, y) => B[y].main.ratio - B[x].main.ratio)[0];
out.best_single_component = { name: best, ...B[best].main };
for (let y = 2016; y <= 2026; y++) { const [a, b] = span(y, y); out.per_year[y] = { e3: stats(e3, a, b).total_pct, e3_dd: stats(e3, a, b).maxdd_pct, e4: stats(e4, a, b).total_pct, trend200: stats(c4, a, b).total_pct, hold: stats(hold, a, b).total_pct }; }
// exposure changes of the chosen (or E3) signal for chart checks, and the current state
const chosenExp = out.chosen === 'E4' ? e4 : e3; const chg = []; let p = null; for (let i = 0; i < N; i++) { const v = Math.round(chosenExp[i] * 12); if (v !== p) { chg.push(H.time[i] + '=' + v); p = v; } }
out.now = { last_closed_bar: H.time[N - 1], components: { d1_donchian: c1[N - 1], h4_supertrend: c2[N - 1], h4_donchian: c3[N - 1], trend200: c4[N - 1] }, e3: +e3[N - 1].toFixed(3), e4: +e4[N - 1].toFixed(3), last_changes: chg.slice(-6) };
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
if (posPath) fs.writeFileSync(posPath, JSON.stringify({ note: 'exposure in twelfths (E3: 0,4,8,12; E4: 0,3,6,9,12) decided at the close of the 4h bar named; a new entry each time it changes', signal: out.chosen || 'E3', changes: chg, c1: (() => { const o = []; let q = null; for (let i = 0; i < N; i++) if (c1[i] !== q) { o.push(H.time[i] + '=' + c1[i]); q = c1[i]; } return o; })() }) + '\n');
const row = (n, s) => console.log('  ' + n.padEnd(30), String(s.cagr_pct).padStart(6) + '%', String(s.maxdd_pct).padStart(7) + '%', String(s.ratio).padStart(5), ('змін ' + s.changes_per_year + '/рік').padStart(15), ('у ринку ' + s.avg_exposure_pct + '%').padStart(14));
for (const pn of Object.keys(periods)) { console.log('-- ' + pn); for (const k of Object.keys(rows)) row(k, B[k][pn]); }
console.log('verdict', JSON.stringify(out.verdict)); console.log('chosen:', out.chosen, '| best single:', best, B[best].main.ratio);
console.log('steps E3 main:', JSON.stringify(B['E3 (три правила)'].main.steps), '| E4:', JSON.stringify(B['E4 (три правила + 200 днів)'].main.steps));
console.log('per year:', Object.entries(out.per_year).map(([y, v]) => `${y}: E3 ${v.e3}% (dd ${v.e3_dd}%) E4 ${v.e4}% 200д ${v.trend200}% утрим ${v.hold}%`).join(' | '));
console.log('now', JSON.stringify(out.now));
