// Stages 3 (market breadth) and 4 (time of day, day of week) of PREREGISTRATION_STAGES_2_7.md.
// Usage: node stage34_backtest.js <bitstamp_4h.csv> <portfolio_series.json> <dir with *_binance_perp_1h_* and funding> <out.json>
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const E = require('./swing_backtest.js');
const [bitstampPath, seriesPath, dir, outPath] = process.argv.slice(2);
const DAY = 864e5, H1 = 3600e3, COST = 0.0015;
const out = { plan: 'PREREGISTRATION_STAGES_2_7.md', stage3: {}, stage4: {}, verdict: {} };

function sim(ms, open, pos, from, to, cost, funding) {
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0, first = -1, last = -1, fi = 0, sumP = 0, n = 0;
  if (funding) while (fi < funding.length && funding[fi][0] <= from) fi++;
  for (let t = 0; t + 2 < ms.length; t++) { if (ms[t] < from) continue; if (ms[t] > to) break; if (first < 0) first = t; last = t; const e = pos[t]; if (Math.abs(e - prev) > 1e-12) { eq *= 1 - cost * Math.abs(e - prev); changes++; prev = e; } eq *= 1 + e * (open[t + 2] / open[t + 1] - 1); if (funding) while (fi < funding.length && funding[fi][0] <= ms[t + 2]) { if (funding[fi][0] > ms[t + 1]) eq *= 1 - e * funding[fi][1]; fi++; } sumP += e; n++; if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
  eq *= 1 - cost * Math.abs(prev); const yrs = (ms[last] - ms[first]) / (365.25 * DAY), cagr = eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : -1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(mdd < 0 ? cagr / -mdd : 0).toFixed(2), changes_per_year: +(changes / yrs).toFixed(0), in_market_pct: +(100 * sumP / Math.max(1, n)).toFixed(0) };
}

// ---------------- stage 3 ----------------
{ const H = E.loadCsv(bitstampPath, 1 / 6, false), N = H.close.length; const S = JSON.parse(fs.readFileSync(seriesPath, 'utf8')); const bOf = new Map(S.days.map((d, i) => [d, S.breadth[i]]));
  const days = [], dayOf = new Array(N); for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) }; const dPos = E.donchian(D, 20, 10), a200 = E.above200(D);
  const kAt = (i) => (H.time[i].slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1);
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  const e3 = [], t200 = [], w1 = [], w2 = [], hold = []; let known = 0;
  for (let i = 0; i < N; i++) { const k = kAt(i); const c1 = k >= 0 ? dPos[k] : 0; const b = k >= 0 && bOf.has(days[k].d) ? bOf.get(days[k].d) : null; if (b !== null) known++; e3.push((c1 + c2[i] + c3[i]) / 3); t200.push(k >= 0 ? a200[k] : 0); w1.push(b !== null && b >= 0.25 ? e3[i] : 0); w2.push(b !== null && b >= 0.5 ? 1 : 0); hold.push(1); }
  const P = { main: [Date.parse('2019-01-01T00:00:00Z'), Date.parse('2026-11-30T23:59:59Z')], half1: [Date.parse('2019-01-01T00:00:00Z'), Date.parse('2022-12-31T23:59:59Z')], half2: [Date.parse('2023-01-01T00:00:00Z'), Date.parse('2026-11-30T23:59:59Z')] };
  const R = {}; for (const [k, p] of Object.entries({ hold, t200, E3: e3, W1: w1, W2: w2 })) { R[k] = {}; for (const [pn, [a, b]] of Object.entries(P)) R[k][pn] = sim(H.ms, H.open, p, a, b, COST, null); }
  out.stage3 = { data: 'Bitstamp 4h + breadth of the monthly altcoin basket', results: R };
  const v1 = { drawdown_smaller_than_E3: R.W1.main.maxdd_pct > R.E3.main.maxdd_pct, ratio_better_main: R.W1.main.ratio > R.E3.main.ratio, ratio_better_both_halves: R.W1.half1.ratio > R.E3.half1.ratio && R.W1.half2.ratio > R.E3.half2.ratio }; v1.passed = Object.values(v1).every(Boolean);
  const v2 = { drawdown_smaller_than_200d: R.W2.main.maxdd_pct > R.t200.main.maxdd_pct, ratio_better_than_200d_and_hold_main: R.W2.main.ratio > R.t200.main.ratio && R.W2.main.ratio > R.hold.main.ratio, ratio_better_both_halves: ['half1', 'half2'].every((h) => R.W2[h].ratio > R.t200[h].ratio && R.W2[h].ratio > R.hold[h].ratio) }; v2.passed = Object.values(v2).every(Boolean);
  out.verdict.W1 = v1; out.verdict.W2 = v2;
  console.log('== stage 3: breadth (2019-2026)  rule   main: CAGR maxDD ratio | 2019-22 | 2023-26'); for (const k of Object.keys(R)) console.log('  ' + k.padEnd(5) + ['main', 'half1', 'half2'].map((p) => (R[k][p].cagr_pct + '%').padStart(8) + (R[k][p].maxdd_pct + '%').padStart(8) + String(R[k][p].ratio).padStart(6)).join(' |') + '  chg/yr ' + R[k].main.changes_per_year + ' in market ' + R[k].main.in_market_pct + '%'); }

// ---------------- stage 4 ----------------
const find = (re) => path.join(dir, fs.readdirSync(dir).find((x) => re.test(x)));
function spearman(a, b) { const rk = (v) => { const idx = v.map((x, i) => [x, i]).sort((p, q) => p[0] - q[0]); const r = new Array(v.length); idx.forEach((p, i) => { r[p[1]] = i; }); return r; }; const ra = rk(a), rb = rk(b), n = a.length; let d2 = 0; for (let i = 0; i < n; i++) d2 += (ra[i] - rb[i]) ** 2; return 1 - 6 * d2 / (n * (n * n - 1)); }
for (const a of ['btcusdt', 'ethusdt', 'solusdt']) {
  const L = zlib.gunzipSync(fs.readFileSync(find(new RegExp('^' + a + '_binance_perp_1h_.*\\.csv\\.gz$')))).toString().trim().split('\n').slice(1); const ms = [], open = [], close = []; for (const l of L) { const r = l.split(','); ms.push(+r[0]); open.push(+r[1]); close.push(+r[4]); }
  const F = fs.readFileSync(find(new RegExp('^' + a + '_binance_perp_funding_.*\\.csv$')), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
  const from = ms[0] + 210 * DAY, to = ms[ms.length - 1], mid = from + Math.floor((to - from) / 2);
  const acc = () => ({ h: Array.from({ length: 24 }, () => [0, 0]), w: Array.from({ length: 7 }, () => [0, 0]) }); const A = [acc(), acc()];
  for (let t = 0; t < ms.length; t++) { if (ms[t] < from) continue; const d = new Date(ms[t]); const r = Math.log(close[t] / open[t]); const s = A[ms[t] <= mid ? 0 : 1]; s.h[d.getUTCHours()][0] += r; s.h[d.getUTCHours()][1]++; s.w[d.getUTCDay()][0] += r; s.w[d.getUTCDay()][1]++; }
  const mean = (x) => x.map((p) => p[0] / p[1] * 100); const h1 = mean(A[0].h), h2 = mean(A[1].h), w1 = mean(A[0].w), w2 = mean(A[1].w);
  const R = { eval_from: new Date(from).toISOString().slice(0, 10), hour_rank_correlation_between_halves: +spearman(h1, h2).toFixed(2), weekday_rank_correlation_between_halves: +spearman(w1, w2).toFixed(2), hour_mean_pct_half1: h1.map((x) => +x.toFixed(4)), hour_mean_pct_half2: h2.map((x) => +x.toFixed(4)), weekday_mean_pct_half1: w1.map((x) => +x.toFixed(3)), weekday_mean_pct_half2: w2.map((x) => +x.toFixed(3)) };
  if (a === 'btcusdt') { let best = -Infinity, start = 0; for (let s = 0; s < 24; s++) { let sum = 0; for (let k = 0; k < 8; k++) sum += h1[(s + k) % 24]; if (sum > best) { best = sum; start = s; } } const win = new Set(Array.from({ length: 8 }, (_, k) => (start + k) % 24)); const pos = ms.map((_, t) => (t + 1 < ms.length && win.has(new Date(ms[t + 1]).getUTCHours()) ? 1 : 0)); const hold = ms.map(() => 1);
    R.T1 = { window_utc_hours_chosen_on_half1: [...win], sum_of_hour_means_half1_pct: +best.toFixed(3), sum_of_same_hours_half2_pct: +[...win].reduce((s, h) => s + h2[h], 0).toFixed(3), half2: { cost_0_15: sim(ms, open, pos, mid + 1, to, 0.0015, F), cost_0_05: sim(ms, open, pos, mid + 1, to, 0.0005, F), no_cost: sim(ms, open, pos, mid + 1, to, 0, F), hold: sim(ms, open, hold, mid + 1, to, 0.0015, F) } };
    const t = R.T1.half2; out.verdict.T1 = { positive_half2: t.cost_0_15.total_pct > 0, ratio_better_than_hold_half2: t.cost_0_15.ratio > t.hold.ratio }; out.verdict.T1.passed = Object.values(out.verdict.T1).every(Boolean); }
  out.stage4[a] = R; console.log('== stage 4', a, 'hours corr', R.hour_rank_correlation_between_halves, 'weekdays corr', R.weekday_rank_correlation_between_halves);
}
{ const b = out.stage4.btcusdt, e = out.stage4.ethusdt, s = out.stage4.solusdt; out.verdict.Q1 = { hours_stable: b.hour_rank_correlation_between_halves >= 0.5 && (e.hour_rank_correlation_between_halves >= 0.5 || s.hour_rank_correlation_between_halves >= 0.5), weekdays_stable: b.weekday_rank_correlation_between_halves >= 0.5 && (e.weekday_rank_correlation_between_halves >= 0.5 || s.weekday_rank_correlation_between_halves >= 0.5) }; console.log('   T1', JSON.stringify(b.T1)); console.log('   BTC weekday means % (Sun..Sat) half1', JSON.stringify(b.weekday_mean_pct_half1), 'half2', JSON.stringify(b.weekday_mean_pct_half2)); }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n'); console.log('verdict', JSON.stringify(out.verdict));
