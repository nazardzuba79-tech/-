// R8 of PREREGISTRATION_RESEARCH_BATCH1.md: ETH/BTC rotation inside "CSI Signal" (E3).
// Usage: node R8.js   (paths are fixed relative to this file)
// Rule (plan text): E3 position is taken at the daily close (the 20:00 UTC 4h bar) from analysis/ensemble_backtest.js.
// When E3 > 0 that fraction is held in ETH if ETHUSDT/BTCUSDT (Binance daily closes) is in a Donchian 20/10 trend,
// otherwise in BTC. E3 = 0 -> cash. 0.15% of every change; a BTC<->ETH switch costs two actions.
// Development 2018-2022, holdout 2023-01-01 .. 2026-11-30. Benchmark: the same calculation with BTC only.
// Passes if on the holdout CAGR / |max drawdown| is higher than the benchmark's.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const E = require(path.join(ROOT, 'analysis', 'swing_backtest.js'));
const H4_PATH = path.join(ROOT, 'exports', 'btcusd_bitstamp_4h_20261201.csv');
const SPOT_PATH = path.join(ROOT, 'exports', 'big', 'binance_spot_usdt_all_1d_20261130.json.gz');
const OUT = path.join(__dirname, 'results_R8.json');
const COST = 0.0015;

// ---------------- E3 exactly as in analysis/ensemble_backtest.js ----------------
const H = E.loadCsv(H4_PATH, 1 / 6, false);
const N = H.close.length;
function buildE3(Hs) {
  const n = Hs.close.length; const days = []; const dayOf = new Array(n);
  for (let i = 0; i < n; i++) { const d = Hs.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: Hs.open[i], high: Hs.high[i], low: Hs.low[i], close: Hs.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, Hs.high[i]); x.low = Math.min(x.low, Hs.low[i]); x.close = Hs.close[i]; dayOf[i] = days.length - 1; }
  const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const toH4 = (dailyPos) => Hs.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dailyPos[k] : 0; });
  const c1 = toH4(E.donchian(D, 20, 10)); const c2 = E.supertrend(Hs, 10, 3); const c3 = E.donchian(Hs, 55, 20);
  return c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
}
const e3 = buildE3(H);
// reproduction of the known 4h result (stats() copied from ensemble_backtest.js)
function stats4h(exp, from, to) {
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0;
  for (let t = from; t <= to && t + 2 < N; t++) { const e = exp[t]; if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); changes++; prev = e; } eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
  eq *= 1 - COST * prev; const last = Math.min(to, N - 3); const yrs = (H.ms[last] - H.ms[from]) / (365.25 * 864e5) + 1 / 6 / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), changes_per_year: +(changes / yrs).toFixed(1) };
}
const [m0, m1] = E.span(H, 2016, 2026);
const repro = stats4h(e3, m0, m1);
const reproOk = repro.cagr_pct === 57.9 && repro.maxdd_pct === -40.6 && repro.changes_per_year === 77.3;
console.log('E3 4h reproduction 2016-2026:', JSON.stringify(repro), reproOk ? 'OK' : 'MISMATCH');
if (!reproOk) { console.error('E3 reproduction failed, stopping'); process.exit(1); }

// E3 at the daily close: value at the 20:00 UTC 4h bar of each UTC date; if that bar is missing,
// the last 4h bar of that date (known before 24:00, so no look-ahead).
const e3Day = new Map(); const lastBarOfDay = new Map(); let missing20 = [];
for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); lastBarOfDay.set(d, i); if (H.time[i].slice(11, 16) === '20:00') e3Day.set(d, e3[i]); }
for (const [d, i] of lastBarOfDay) if (!e3Day.has(d)) { e3Day.set(d, e3[i]); missing20.push(d); }

// ---------------- Binance spot daily BTCUSDT and ETHUSDT ----------------
const J = JSON.parse(zlib.gunzipSync(fs.readFileSync(SPOT_PATH)).toString('utf8'));
const B = J.symbols.BTCUSDT, X = J.symbols.ETHUSDT;
if (B.t0 !== X.t0 || B.c.length !== X.c.length) throw new Error('BTCUSDT and ETHUSDT daily series are not aligned');
const ND = B.c.length; const dates = Array.from({ length: ND }, (_, k) => new Date(B.t0 + k * 864e5).toISOString().slice(0, 10));
// ETH/BTC ratio from daily closes; Donchian 20/10 on closes only (no ratio highs/lows exist from closes)
const ratio = B.c.map((c, k) => X.c[k] / c);
const ratioTrend = E.donchian({ high: ratio, low: ratio, close: ratio }, 20, 10);

// ---------------- look-ahead checks: truncated recomputation must give the same value ----------------
function lookaheadChecks() {
  let bad = 0, n = 0; const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  for (let j = 0; j < 40; j++) { // E3 on 4h bars truncated at bar i
    const i = 2000 + Math.floor(rng() * (N - 2001)); const T = { time: H.time.slice(0, i + 1), ms: H.ms.slice(0, i + 1), open: H.open.slice(0, i + 1), high: H.high.slice(0, i + 1), low: H.low.slice(0, i + 1), close: H.close.slice(0, i + 1) };
    const v = buildE3(T); n++; if (Math.abs(v[i] - e3[i]) > 1e-12) bad++;
  }
  for (let j = 0; j < 200; j++) { // ratio trend truncated at day k
    const k = 30 + Math.floor(rng() * (ND - 31)); const r = ratio.slice(0, k + 1); const v = E.donchian({ high: r, low: r, close: r }, 20, 10); n++; if (v[k] !== ratioTrend[k]) bad++;
  }
  return { checked: n, mismatches: bad };
}
const look = lookaheadChecks();
console.log('look-ahead truncation checks:', JSON.stringify(look));

// ---------------- daily engine ----------------
// Weights decided at the close of day k-1 (00:00 UTC of day k) are held during day k.
// Day-k return of an asset: open[k+1]/open[k]-1 (Binance daily opens), close[k]/open[k]-1 on the last available day.
const ret = (S, k) => (k + 1 < ND ? S.o[k + 1] / S.o[k] - 1 : S.c[k] / S.o[k] - 1);
const decision = (k) => { const d = dates[k]; const e = e3Day.has(d) ? e3Day.get(d) : null; return e; };
// strategies: function(kDecision) -> {wB, wE}
const strategies = {
  R8_rotation: (k) => { const e = decision(k); return ratioTrend[k] ? { wB: 0, wE: e } : { wB: e, wE: 0 }; },
  benchmark_E3_btc_only: (k) => ({ wB: decision(k), wE: 0 }),
  info_E3_eth_only: (k) => ({ wB: 0, wE: decision(k) }),
  info_hold_btc: () => ({ wB: 1, wE: 0 }),
  info_hold_eth: () => ({ wB: 0, wE: 1 }),
};
function runDaily(strat, d0, d1) {
  const k0 = dates.indexOf(d0); let k1 = dates.indexOf(d1); if (k1 < 0) k1 = ND - 1;
  let eq = 1, peak = 1, mdd = 0, wB = 0, wE = 0, changes = 0, switches = 0, costPaid = 0, turnover = 0, sumExp = 0, ethDays = 0, mktDays = 0, days = 0;
  const yearEq = {}; let yStart = 1, curY = dates[k0].slice(0, 4);
  for (let k = k0; k <= k1; k++) {
    const w = strat(k - 1); if (w.wB === null || w.wE === null || Number.isNaN(w.wB) || Number.isNaN(w.wE)) throw new Error('missing signal for ' + dates[k - 1]);
    const dB = Math.abs(w.wB - wB), dE = Math.abs(w.wE - wE);
    if (dB + dE > 1e-12) { const c = COST * (dB + dE); costPaid += eq * c; eq *= 1 - c; changes++; turnover += dB + dE; if ((wB > 1e-12 && w.wE > 1e-12) || (wE > 1e-12 && w.wB > 1e-12)) switches++; wB = w.wB; wE = w.wE; }
    eq *= 1 + wB * ret(B, k) + wE * ret(X, k);
    days++; sumExp += wB + wE; if (wB + wE > 1e-12) { mktDays++; if (wE > 1e-12) ethDays++; }
    if (k === k1) { const c = COST * (wB + wE); costPaid += eq * c; eq *= 1 - c; }
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
    const y = dates[k].slice(0, 4); if (k === k1 || dates[k + 1].slice(0, 4) !== y) { yearEq[y] = +((eq / yStart - 1) * 100).toFixed(1); yStart = eq; }
  }
  const yrs = days / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { from: dates[k0], to: dates[k1], days, total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(2), maxdd_pct: +(mdd * 100).toFixed(2), ratio: +(cagr / -mdd).toFixed(3), changes, changes_per_year: +(changes / yrs).toFixed(1), btc_eth_switches: switches, turnover_per_year: +(turnover / yrs).toFixed(1), cost_paid_pct_of_start: +(costPaid * 100).toFixed(1), avg_exposure_pct: +(100 * sumExp / days).toFixed(1), eth_share_of_days_in_market_pct: mktDays ? +(100 * ethDays / mktDays).toFixed(1) : 0, per_year_pct: yearEq };
}
const periods = { development: ['2018-01-01', '2022-12-31'], holdout: ['2023-01-01', '2026-11-30'], info_full_2018_2026: ['2018-01-01', '2026-11-30'] };
const results = {};
for (const [pn, [a, b]] of Object.entries(periods)) { results[pn] = {}; for (const [sn, f] of Object.entries(strategies)) results[pn][sn] = runDaily(f, a, b); }

// ratio-trend share of days (diagnostic)
const shareOn = (a, b) => { let on = 0, n = 0; for (let k = dates.indexOf(a); k <= dates.indexOf(b); k++) { n++; on += ratioTrend[k]; } return +(100 * on / n).toFixed(1); };
const R = results.holdout.R8_rotation, Bm = results.holdout.benchmark_E3_btc_only;
const passed = R.ratio > Bm.ratio;
const out = {
  test: 'R8 ETH/BTC rotation inside CSI Signal (E3)', plan: 'research/csi/tradingview/PREREGISTRATION_RESEARCH_BATCH1.md section R8',
  criterion: 'holdout (2023-01-01..2026-11-30): CAGR/|maxDD| of R8 > that of the BTC-only benchmark',
  passed, deciding: { R8_holdout_ratio: R.ratio, R8_holdout_cagr_pct: R.cagr_pct, R8_holdout_maxdd_pct: R.maxdd_pct, benchmark_holdout_ratio: Bm.ratio, benchmark_holdout_cagr_pct: Bm.cagr_pct, benchmark_holdout_maxdd_pct: Bm.maxdd_pct },
  e3_reproduction_4h_2016_2026: { ...repro, expected: { cagr_pct: 57.9, maxdd_pct: -40.6, changes_per_year: 77.3 }, ok: reproOk },
  lookahead_truncation_checks: look,
  data: { e3_source: 'exports/btcusd_bitstamp_4h_20261201.csv', e3_4h_bars: N, e3_first: H.time[0], e3_last: H.time[N - 1], dates_without_20utc_bar_used_last_bar: missing20.length, dates_without_20utc_bar_in_2017_2026: missing20.filter((d) => d >= '2017-12-01').slice(0, 50), binance_spot: 'exports/big/binance_spot_usdt_all_1d_20261130.json.gz (BTCUSDT, ETHUSDT)', binance_first: dates[0], binance_last: dates[ND - 1] },
  ratio_trend_on_share_pct: { development: shareOn('2017-12-31', '2022-12-30'), holdout: shareOn('2022-12-31', '2026-11-29') },
  choices: [
    'Daily resolution: E3 value at the close of the 20:00 UTC Bitstamp 4h bar of date d (the same 4h E3 series as ensemble_backtest.js; daily close = 00:00 UTC of d+1). If a date has no 20:00 bar, its last 4h bar is used.',
    'ETH/BTC Donchian 20/10 on the ratio of Binance daily closes ETHUSDT/BTCUSDT, closes only: in trend from the first close above the highest of the previous 20 ratio closes until the first close below the lowest of the previous 10 ratio closes (same logic as swing_backtest.donchian with high=low=close).',
    'Execution: decision at the close of day d, action at the open of day d+1 (00:00 UTC); both legs (BTC and ETH) are marked with Binance spot daily opens (open[k+1]/open[k]); the final day of the data uses close/open. Benchmark uses the same Binance BTCUSDT prices so the only difference is the ETH rotation.',
    'Cost: 0.15% x (|change of BTC weight| + |change of ETH weight|), so a full BTC<->ETH switch costs 0.30% of the switched part. Position is opened from cash at the start of each period and closed (with cost) at its end, as in ensemble_backtest.js.',
    'Constant-fraction convention of ensemble_backtest.js: the target fraction is applied to current equity each day without rebalancing cost (applies equally to R8 and benchmark).',
    'Periods are holding days: development 2018-01-01..2022-12-31, holdout 2023-01-01..2026-11-30 (decisions made at the close of the previous day). CAGR over days/365.25, max drawdown on daily equity.',
    'Rows prefixed info_ are informational only and do not enter the decision.',
  ],
  results,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
const row = (n, s) => console.log('  ' + n.padEnd(24), (s.cagr_pct + '%').padStart(9), (s.maxdd_pct + '%').padStart(9), String(s.ratio).padStart(7), ('chg ' + s.changes_per_year + '/y').padStart(13), ('sw ' + s.btc_eth_switches).padStart(7), ('ETH ' + s.eth_share_of_days_in_market_pct + '%').padStart(10), ' ' + JSON.stringify(s.per_year_pct));
for (const pn of Object.keys(periods)) { console.log('-- ' + pn, periods[pn].join('..')); for (const sn of Object.keys(strategies)) row(sn, results[pn][sn]); }
console.log('missing 20:00 bars (dates):', missing20.length, '| ratio trend on %:', JSON.stringify(out.ratio_trend_on_share_pct));
console.log('PASSED:', passed, JSON.stringify(out.deciding));
