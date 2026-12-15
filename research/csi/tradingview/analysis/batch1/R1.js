// R1 of PREREGISTRATION_RESEARCH_BATCH1.md: capped (half-Kelly) leverage for "CSI Сигнал" (E3).
// Usage (from anywhere): node analysis/batch1/R1.js
// Development part (BTCUSDT perpetual, Binance, 2019-12-01 .. 2022-12-31): mean mu and variance s2 of the DAILY results
// of E3 without leverage (cross margin, same engine as analysis/leverage_backtest.js). L* = min(0.5 * mu / s2, 2).
// Holdout (2023-01-01 .. 2026-11-30): leverage 1, L*, 2, 5, 10 compared: final account, return per year, max drawdown, liquidation.
// Pass: on the holdout final account with L* > with 5 and > with 10, and L* was not liquidated.
// The engine below is a copy of the cross-margin branch of analysis/leverage_backtest.js (that file runs on require, so it
// cannot be imported); the only addition is a record of the account at the end of every UTC day.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const E = require(path.join(ROOT, 'analysis', 'swing_backtest.js'));
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1, MM = 0.005, COST = 0.0015;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const r4 = (x) => +x.toFixed(4);

// ---------- 0) reproduce E3 on Bitstamp 4h (analysis/ensemble_backtest.js) before using E3 ----------
function reproduceE3Bitstamp() {
  const H = E.loadCsv(path.join(ROOT, 'exports', 'btcusd_bitstamp_4h_20261201.csv'), 1 / 6, false); const N = H.close.length;
  const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const toH4 = (p) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? p[k] : 0; });
  const c1 = toH4(E.donchian(D, 20, 10)), c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  const e3 = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
  const [from, to] = E.span(H, 2016, 2026);
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0;
  for (let t = from; t <= to && t + 2 < N; t++) { const e = e3[t]; if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); changes++; prev = e; } eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
  eq *= 1 - COST * prev;
  const last = Math.min(to, N - 3); const yrs = (H.ms[last] - H.ms[from]) / (365.25 * 864e5) + 1 / 6 / 365.25;
  const res = { cagr_pct: +((Math.pow(eq, 1 / yrs) - 1) * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), changes_per_year: +(changes / yrs).toFixed(1) };
  res.matches_known = res.cagr_pct === 57.9 && res.maxdd_pct === -40.6 && res.changes_per_year === 77.3;
  return res;
}

// ---------- engine: copied from analysis/leverage_backtest.js (cross margin) ----------
function agg4(rows) { const o = []; let cur = -1; for (const r of rows) { const b = Math.floor(r[0] / H4) * H4; if (b !== cur) { cur = b; o.push([b, r[1], r[2], r[3], r[4]]); } else { const k = o[o.length - 1]; if (r[2] > k[2]) k[2] = r[2]; if (r[3] < k[3]) k[3] = r[3]; k[4] = r[4]; } } return o; }
function rulesOf(B) {
  const H = { time: B.map((r) => iso(r[0])), open: B.map((r) => r[1]), high: B.map((r) => r[2]), low: B.map((r) => r[3]), close: B.map((r) => r[4]) }; const N = B.length;
  const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const toH4 = (p) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? p[k] : 0; });
  return [toH4(E.donchian(D, 20, 10)), E.supertrend(H, 10, 3), E.donchian(H, 55, 20)];
}
function runCross(rows, R, B, fundingAt, L, cost, from, to) {
  const idx4 = new Map(B.map((r, i) => [r[0], i]));
  let eq = 1, peak = 1, mdd = 0, px = null, q = 0, prevE = 0;
  let liquidations = 0, wipedAt = null, trades = 0, first = null, last = null; const byYear = {}; let yearStartEq = 1, curYear = null;
  const daily = []; let curDay = null; // [day, account at the close of the last 1h bar of that UTC day]
  for (const r of rows) {
    const [ms, o, , l, c] = r; if (ms < from) continue; if (ms > to) break;
    if (first === null) { first = ms; px = o; curYear = new Date(ms).getUTCFullYear(); }
    const y = new Date(ms).getUTCFullYear(); if (y !== curYear) { byYear[curYear] = +((eq / yearStartEq - 1) * 100).toFixed(1); yearStartEq = eq; curYear = y; }
    const d = iso(ms).slice(0, 10); if (curDay !== null && d !== curDay) daily.push([curDay, eq]); curDay = d;
    last = ms;
    eq += q * (o - px); px = o;
    const fr = fundingAt(ms); if (fr) eq -= q * o * fr;
    const k = idx4.get(ms);
    if (k !== undefined && k > 0) {
      const want = R.map((p) => p[k - 1]); // the 4h bar that has just closed; nothing later is read
      const e = (want[0] + want[1] + want[2]) / 3;
      if (Math.abs(e - prevE) > 1e-12) { const qNew = eq > 0 ? L * e * eq / o : 0; eq -= cost * Math.abs(qNew - q) * o; q = qNew; trades++; prevE = e; }
    }
    const eqLow = eq + q * (l - o); if (q > 0 && eqLow <= MM * q * l) { eq = 0; wipedAt = iso(ms); liquidations++; mdd = -1; break; }
    if (eqLow / peak - 1 < mdd) mdd = eqLow / peak - 1;
    eq += q * (c - o); px = c;
    if (eq > peak) peak = eq;
  }
  if (curDay !== null) daily.push([curDay, eq]);
  if (curYear !== null) byYear[curYear] = +((eq / yearStartEq - 1) * 100).toFixed(1);
  const yrs = (last - first) / (365.25 * DAY); const cagr = eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : -1;
  return { final_account: r4(eq), total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(mdd < 0 ? cagr / -mdd : 0).toFixed(2), trades_per_year: +(trades / yrs).toFixed(0), liquidated: liquidations > 0, wiped_at: wipedAt, by_year: byYear, first: iso(first), last: iso(last), _daily: daily };
}

// ---------- data ----------
const big = path.join(ROOT, 'exports', 'big');
const rows = zlib.gunzipSync(fs.readFileSync(path.join(big, 'btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
const F = new Map(fs.readFileSync(path.join(big, 'btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; }));
const fundingAt = (ms) => F.get(ms) || 0;
const B = agg4(rows); const R = rulesOf(B);

const out = { test: 'R1', plan: 'PREREGISTRATION_RESEARCH_BATCH1.md', data: 'Binance BTCUSDT perpetual 1h bars + real funding history; E3 rules on 4h bars built from them; cross margin, maintenance margin 0.5%, liquidation checked on 1h lows', cost_per_change: COST };

// 0) E3 reproduction on Bitstamp
out.e3_bitstamp_reproduction = reproduceE3Bitstamp();
if (!out.e3_bitstamp_reproduction.matches_known) throw new Error('E3 not reproduced: ' + JSON.stringify(out.e3_bitstamp_reproduction));
// 0b) engine port reproduces analysis/results_leverage.json (perp, cost 0.15%, cross, 2019-12-01 .. 2026-11-30T00:00)
{
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'analysis', 'results_leverage.json'), 'utf8')).perp.cost_0_15.cross;
  const a = Date.parse('2019-12-01T00:00:00Z'), b = Date.parse('2026-11-30T00:00:00Z'); const chk = {};
  for (const L of [1, 2, 5, 10]) { const m = runCross(rows, R, B, fundingAt, L, COST, a, b); const x = ref['x' + L].main; chk['x' + L] = { mine: [m.total_pct, m.cagr_pct, m.maxdd_pct, m.liquidated], ref: [x.total_pct, x.cagr_pct, x.maxdd_pct, x.liquidations > 0], same: m.total_pct === x.total_pct && m.cagr_pct === x.cagr_pct && m.maxdd_pct === x.maxdd_pct && m.liquidated === x.liquidations > 0 }; }
  out.engine_reproduction = chk;
  if (!Object.values(chk).every((v) => v.same)) throw new Error('engine port differs from results_leverage.json: ' + JSON.stringify(chk));
}
// 0c) look-ahead check: the rules computed from data truncated at a cut must equal the full-data rules on every bar before the cut
{
  const cuts = ['2021-03-17T05:00:00Z', '2022-12-31T23:00:00Z', '2024-08-05T13:00:00Z']; const res = {};
  for (const cIso of cuts) { const cut = Date.parse(cIso); const Rt = rulesOf(agg4(rows.filter((r) => r[0] <= cut))); const n = Rt[0].length - 1; /* last 4h bar may be incomplete; compare complete ones */ let diff = 0; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) if (Rt[j][i] !== R[j][i]) diff++; res[cIso] = { bars_compared: n, differences: diff }; }
  out.lookahead_check = res;
  if (Object.values(res).some((v) => v.differences)) throw new Error('rules depend on later data: ' + JSON.stringify(res));
}

// 1) development part: daily results of E3 without leverage
const devFrom = Date.parse('2019-12-01T00:00:00Z'), devTo = Date.parse('2022-12-31T23:00:00Z');
const dev1 = runCross(rows, R, B, fundingAt, 1, COST, devFrom, devTo);
const dEq = dev1._daily; const ret = dEq.map((x, i) => x[1] / (i ? dEq[i - 1][1] : 1) - 1);
const n = ret.length; const mu = ret.reduce((s, x) => s + x, 0) / n; const s2 = ret.reduce((s, x) => s + (x - mu) ** 2, 0) / (n - 1);
const kelly = mu / s2; const Lstar = Math.min(0.5 * kelly, 2);
out.development = { from: iso(devFrom), to: iso(devTo), days: n, first_day: dEq[0][0], last_day: dEq[n - 1][0], daily_mean_mu: +mu.toExponential(6), daily_variance_s2: +s2.toExponential(6), daily_sd: +Math.sqrt(s2).toExponential(6), days_flat_zero_result: ret.filter((x) => x === 0).length, kelly_mu_over_s2: r4(kelly), half_kelly: r4(0.5 * kelly), L_star: r4(Lstar), L_star_capped_at_2: 0.5 * kelly > 2, variance_population_for_info: +(ret.reduce((s, x) => s + (x - mu) ** 2, 0) / n).toExponential(6) };

// 2) both parts for every leverage (development only for reference; the decision is on the holdout)
const hoFrom = Date.parse('2023-01-01T00:00:00Z'), hoTo = Date.parse('2026-11-30T23:00:00Z');
const levels = [['x1', 1], ['xLstar', Lstar], ['x2', 2], ['x5', 5], ['x10', 10]];
out.development.results = {}; out.holdout = { from: iso(hoFrom), to: iso(hoTo), results: {} };
for (const [k, L] of levels) {
  const d = runCross(rows, R, B, fundingAt, L, COST, devFrom, devTo); delete d._daily; d.leverage = r4(L); out.development.results[k] = d;
  const h = runCross(rows, R, B, fundingAt, L, COST, hoFrom, hoTo); delete h._daily; h.leverage = r4(L); out.holdout.results[k] = h;
}
// benchmark for scale: holding the contract without leverage (price change open of first bar -> close of last bar, no funding, no cost)
const px = (a, b) => { const x = rows.find((r) => r[0] >= a), y = rows.filter((r) => r[0] <= b).pop(); return +((y[4] / x[1] - 1) * 100).toFixed(1); };
out.development.contract_price_change_pct = px(devFrom, devTo); out.holdout.contract_price_change_pct = px(hoFrom, hoTo);

// 3) verdict
const H = out.holdout.results;
out.verdict = { final_Lstar: H.xLstar.final_account, final_x5: H.x5.final_account, final_x10: H.x10.final_account, Lstar_beats_x5: H.xLstar.final_account > H.x5.final_account, Lstar_beats_x10: H.xLstar.final_account > H.x10.final_account, Lstar_not_liquidated: !H.xLstar.liquidated };
out.verdict.passed = out.verdict.Lstar_beats_x5 && out.verdict.Lstar_beats_x10 && out.verdict.Lstar_not_liquidated;
out.choices = [
  'Daily result = change of the account from the close of the last 1h bar of one UTC day to the close of the last 1h bar of the next (first day measured from the starting account 1); every calendar day counts, including days out of the market (result 0).',
  'Variance with n-1 (sample); the population value is shown for information only. Simple (not log) daily returns.',
  'Holdout runs from an account of 1 on 2023-01-01 00:00 UTC, entering whatever E3 holds at that moment (with cost); development runs the same way from 2019-12-01 00:00 UTC. The holdout end 30.11.2026 is taken inclusive (last 1h bar 2026-11-30 23:00).',
  'Engine is the cross-margin branch of analysis/leverage_backtest.js unchanged: position is resized only when E3 changes (leverage drifts between changes), fee 0.15% of traded notional, real funding at each 8h settlement on the held notional, liquidation when the account at the 1h low falls to 0.5% of the notional.',
];
fs.writeFileSync(path.join(__dirname, 'results_R1.json'), JSON.stringify(out, null, 1) + '\n');
console.log('E3 Bitstamp:', JSON.stringify(out.e3_bitstamp_reproduction), '| engine:', Object.entries(out.engine_reproduction).map(([k, v]) => k + ' ' + v.same).join(' '), '| lookahead:', JSON.stringify(out.lookahead_check));
console.log('dev: days', n, 'mu', mu.toExponential(4), 's2', s2.toExponential(4), 'mu/s2', kelly.toFixed(3), 'L*', Lstar.toFixed(3));
for (const part of ['development', 'holdout']) { console.log('--', part); for (const [k] of levels) { const x = out[part].results[k]; console.log(k.padEnd(7), 'L', String(x.leverage).padEnd(7), 'final', String(x.final_account).padStart(9), 'cagr', String(x.cagr_pct).padStart(7) + '%', 'dd', String(x.maxdd_pct).padStart(6) + '%', 'liq', x.liquidated, x.wiped_at || '', JSON.stringify(x.by_year)); } }
console.log('verdict', JSON.stringify(out.verdict));
