// R2 of PREREGISTRATION_RESEARCH_BATCH1.md: 9-period Donchian ensemble on BTC (Zarattini-Pagani-Barbon,
// variant without volatility scaling), compared with E3 ("CSI Signal") on 2016-2020 and 2021-11.2026.
// Usage: node R2.js [btc_4h.csv] [out.json]
// Data: Bitstamp BTCUSD 4h bars; UTC daily bars are built from them exactly as in analysis/ensemble_backtest.js.
// Timing: a daily decision uses closes up to and including day d (complete at the close of its 20:00 4h bar)
// and is held from the open of day d+1 (the 00:00 4h bar). All strategies, E3 included, are measured with
// the same 4h open-to-open engine copied from ensemble_backtest.js (cost 0.15% x |exposure change|).
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '..', 'swing_backtest.js'));
const ROOT = path.join(__dirname, '..', '..');
const h4Path = process.argv[2] || path.join(ROOT, 'exports', 'btcusd_bitstamp_4h_20261201.csv');
const outPath = process.argv[3] || path.join(__dirname, 'results_R2.json');
const COST = 0.0015;
const H = E.loadCsv(h4Path, 1 / 6, false);
const N = H.close.length;

// ---------- daily bars from 4h bars (identical to ensemble_backtest.js) ----------
const days = []; const dayOf = new Array(N);
for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
const ND = D.close.length;
// daily position of day k applies to 4h bar i if i is the 20:00 bar of day k, or any earlier bar of day k+1
const toH4 = (dailyPos) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dailyPos[k] : 0; });

// ---------- E3 exactly as in ensemble_backtest.js ----------
const c1 = toH4(E.donchian(D, 20, 10));
const c2 = E.supertrend(H, 10, 3);
const c3 = E.donchian(H, 55, 20);
const e3 = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
const hold = c1.map(() => 1);

// ---------- R2 Donchian model for one n (daily closes only) ----------
// Entry signal: close[t] equals the highest close of the last n days including t.
// Stop: midpoint (max + min of closes of the last n days including t); set at entry, afterwards only raised.
// Exit signal: first close below the stop (stop already raised with day t's midpoint).
// Decisions at the daily close; execution at the next day's open via toH4 + the engine.
const NS = [5, 10, 20, 30, 60, 90, 150, 250, 360];
function donchModel(close, n) {
  const pos = new Array(close.length).fill(0); let on = 0, stop = null;
  for (let t = n - 1; t < close.length; t++) {
    let mx = -Infinity, mn = Infinity; for (let k = t - n + 1; k <= t; k++) { if (close[k] > mx) mx = close[k]; if (close[k] < mn) mn = close[k]; }
    const mid = (mx + mn) / 2;
    if (!on) { if (close[t] >= mx) { on = 1; stop = mid; } }
    else { if (mid > stop) stop = mid; if (close[t] < stop) { on = 0; stop = null; } }
    pos[t] = on;
  }
  return pos;
}
const models = {}; for (const n of NS) models[n] = donchModel(D.close, n);
const r2Daily = D.close.map((_, t) => NS.reduce((s, n) => s + models[n][t], 0) / NS.length);
const r2 = toH4(r2Daily);

// ---------- reference only (not for the decision) ----------
// (a) share of n in {5,10,20,50,100} with daily close > SMA(n)
const SMA_NS = [5, 10, 20, 50, 100];
const smas = SMA_NS.map((n) => E.sma(D.close, n));
const smaDaily = D.close.map((c, t) => smas.reduce((s, a) => s + (a[t] !== null && c > a[t] ? 1 : 0), 0) / SMA_NS.length);
const smaShare = toH4(smaDaily);
// (b) weekly: share of L in {1,2,3,4} weeks with a positive return; decided at the Sunday UTC daily close,
// compared with the Sunday close L weeks earlier, held from Monday open until the next Sunday decision.
const idxOfDate = new Map(D.time.map((d, i) => [d, i]));
const weeklyDaily = new Array(ND).fill(0); { let cur = 0; for (let t = 0; t < ND; t++) { const ms = Date.parse(D.time[t] + 'T00:00:00Z'); if (new Date(ms).getUTCDay() === 0) { let cnt = 0, ok = true; for (let L = 1; L <= 4; L++) { const j = idxOfDate.get(new Date(ms - 7 * L * 864e5).toISOString().slice(0, 10)); if (j === undefined) { ok = false; break; } if (D.close[t] > D.close[j]) cnt++; } cur = ok ? cnt / 4 : 0; } weeklyDaily[t] = cur; } }
const weeklyShare = toH4(weeklyDaily);

// ---------- engine: copied from ensemble_backtest.js stats() ----------
function stats(exp, from, to) {
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0, turnover = 0, sumE = 0, bars = 0;
  for (let t = from; t <= to && t + 2 < N; t++) {
    const e = exp[t];
    if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); turnover += Math.abs(e - prev); changes++; prev = e; }
    eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); sumE += e; bars++;
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  eq *= 1 - COST * prev;
  const last = Math.min(to, N - 3); const yrs = (H.ms[last] - H.ms[from]) / (365.25 * 864e5) + 1 / 6 / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(cagr / -mdd).toFixed(2), ratio_raw: cagr / -mdd, changes, changes_per_year: +(changes / yrs).toFixed(1), turnover_per_year: +(turnover / yrs).toFixed(1), avg_exposure_pct: +(100 * sumE / Math.max(1, bars)).toFixed(0), first_decision_bar: H.time[from], last_decision_bar: H.time[last], years: +yrs.toFixed(3) };
}
// periods: development 2016-2020, holdout 2021 - 30.11.2026. The last day in the file (2026-12-01) is
// incomplete; with t + 2 < N the last decision bar is 2026-11-30T20:00 (its return runs to 2026-12-01T04:00 open).
const idxTo = (iso) => E.idxTo(H, iso);
const periods = { main_2016_2026: [E.idxFrom(H, '2016-01-01'), idxTo('2026-11-30T23:59Z')], dev_2016_2020: [E.idxFrom(H, '2016-01-01'), idxTo('2020-12-31T23:59Z')], holdout_2021_2026_11: [E.idxFrom(H, '2021-01-01'), idxTo('2026-11-30T23:59Z')] };
const rows = { 'R2 Donchian ensemble (9 periods)': r2, 'E3 (CSI Signal)': e3, 'Buy and hold': hold, 'Ref: share above SMA 5/10/20/50/100': smaShare, 'Ref: weekly share of positive 1-4 week returns': weeklyShare };
for (const n of NS) rows['Single model n=' + n] = toH4(models[n]);

const out = { meta: { test: 'R2', plan: 'research/csi/tradingview/PREREGISTRATION_RESEARCH_BATCH1.md', data: path.relative(ROOT, h4Path).replace(/\\/g, '/'), bars_4h: N, first: H.time[0], last: H.time[N - 1], days: ND, cost_per_unit_change: COST, engine: '4h open-to-open, exposure decided at close of 4h bar t held from open t+1 to open t+2 (ensemble_backtest.js stats); daily positions mapped so a day-d decision is held from the 00:00 open of day d+1', ratio: 'CAGR / |max drawdown|' }, e3_reproduction: null, results: {}, verdict: null, per_year: {}, now: null };

// E3 reproduction check against the known result (ensemble_backtest.js span 2016-2026: 57.9%/yr, -40.6%, 77.3 changes/yr)
const ePer = [E.idxFrom(H, '2016-01-01'), E.idxTo(H, '2026-12-31T23:59Z')];
const eRep = stats(e3, ePer[0], ePer[1]);
out.e3_reproduction = { expected: { cagr_pct: 57.9, maxdd_pct: -40.6, changes_per_year: 77.3 }, got: { cagr_pct: eRep.cagr_pct, maxdd_pct: eRep.maxdd_pct, changes_per_year: eRep.changes_per_year }, ok: eRep.cagr_pct === 57.9 && eRep.maxdd_pct === -40.6 && eRep.changes_per_year === 77.3 };
if (!out.e3_reproduction.ok) { console.error('E3 reproduction FAILED', JSON.stringify(out.e3_reproduction)); process.exit(1); }

for (const [k, exp] of Object.entries(rows)) { out.results[k] = {}; for (const [pn, [a, b]] of Object.entries(periods)) out.results[k][pn] = stats(exp, a, b); }
const R = out.results['R2 Donchian ensemble (9 periods)'], T = out.results['E3 (CSI Signal)'];
const d = R.dev_2016_2020.ratio_raw > T.dev_2016_2020.ratio_raw, h = R.holdout_2021_2026_11.ratio_raw > T.holdout_2021_2026_11.ratio_raw;
out.verdict = { criterion: 'R2 passes if in both halves (2016-2020 and 2021-11.2026) CAGR/|maxDD| of the 9-period Donchian ensemble is higher than that of E3', dev_2016_2020: { r2_ratio: +R.dev_2016_2020.ratio_raw.toFixed(3), e3_ratio: +T.dev_2016_2020.ratio_raw.toFixed(3), r2_better: d }, holdout_2021_2026_11: { r2_ratio: +R.holdout_2021_2026_11.ratio_raw.toFixed(3), e3_ratio: +T.holdout_2021_2026_11.ratio_raw.toFixed(3), r2_better: h }, passed: d && h };
for (const k of Object.keys(out.results)) for (const pn of Object.keys(out.results[k])) out.results[k][pn].ratio_raw = +out.results[k][pn].ratio_raw.toFixed(4);
for (let y = 2016; y <= 2026; y++) { const a = E.idxFrom(H, `${y}-01-01`), b = idxTo(y === 2026 ? '2026-11-30T23:59Z' : `${y}-12-31T23:59Z`); const s = (x) => { const r = stats(x, a, b); return { total_pct: r.total_pct, maxdd_pct: r.maxdd_pct }; }; out.per_year[y] = { r2: s(r2), e3: s(e3), hold: s(hold) }; }
// current state (last complete day 2026-11-30)
const lastDay = D.time.indexOf('2026-11-30');
out.now = { last_complete_day: D.time[lastDay], r2_exposure: +r2Daily[lastDay].toFixed(3), models_in: NS.filter((n) => models[n][lastDay]), e3_at_last_20h_bar: +e3[idxTo('2026-11-30T23:59Z')].toFixed(3) };
// distribution of R2 daily exposure levels on the main period
{ const a = E.idxFrom(H, '2016-01-01'), b = idxTo('2026-11-30T23:59Z'); const cnt = {}; for (let i = a; i <= b; i++) { const v = Math.round(r2[i] * 9); cnt[v] = (cnt[v] || 0) + 1; } out.r2_exposure_distribution_ninths_4h_bars = cnt; }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');

const row = (n, s) => console.log('  ' + n.padEnd(50), String(s.cagr_pct).padStart(7) + '%', String(s.maxdd_pct).padStart(7) + '%', String(s.ratio).padStart(6), ('chg ' + s.changes_per_year + '/yr').padStart(14), ('exp ' + s.avg_exposure_pct + '%').padStart(9));
console.log('E3 reproduction:', JSON.stringify(out.e3_reproduction));
for (const pn of Object.keys(periods)) { console.log('-- ' + pn); for (const k of Object.keys(rows)) row(k, out.results[k][pn]); }
console.log('verdict', JSON.stringify(out.verdict));
console.log('per year', JSON.stringify(out.per_year));
console.log('now', JSON.stringify(out.now));
