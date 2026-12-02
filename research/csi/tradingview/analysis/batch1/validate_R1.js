// Independent validation of R1 (PREREGISTRATION_RESEARCH_BATCH1.md, section "R1."), written without reading R1.js.
// Usage (from research/csi/tradingview): node analysis/batch1/validate_R1.js
// Output: analysis/batch1/validate_R1_results.json
//
// Readings chosen (written down before running):
//  - Signal E3 = (Donchian 20/10 on UTC-daily bars built from 4h + Supertrend 10/3 on 4h + Donchian 55/20 on 4h) / 3,
//    computed on 4h bars aggregated from Binance BTCUSDT perp 1h bars. Decision at the close of 4h bar k, action at the
//    open of the first 1h bar of 4h bar k+1.
//  - Engine: cross margin, own code. Each 1h bar: mark to open, pay funding (long pays positive rate, on notional at
//    the open of the funding hour, before any rebalance), rebalance only when E3 changes (target notional = L*E3*equity),
//    cost 0.15% of the traded notional, liquidation if equity at the bar low <= 0.5% of position notional at the low,
//    drawdown measured at bar lows, then mark to close. No reset of leverage between signal changes (same as
//    analysis/leverage_backtest.js, which the plan names). No closing cost at the end (reported separately).
//  - Development: 2019-12-01 00:00 .. 2022-12-31 23:00 (last 1h bar). Holdout: 2023-01-01 00:00 .. 2026-11-30 23:00
//    (last 1h bar in the file). Each part starts with equity 1 and no position; rules use all earlier history for warm-up.
//  - Daily results: equity at each UTC day end (close of the 23:00 bar) over the development run of E3 x1, return vs the
//    previous day end (first day vs 1). All days, including flat days. mu = arithmetic mean, s2 = sample variance (n-1;
//    gives the slightly smaller, more conservative L*). L* = min(0.5*mu/s2, 2).
//  - Pass: on the holdout, final equity with L* > final with x5 AND > final with x10, AND no liquidation of the L* run.
//    Conservative extension also reported: L* not liquidated on development, holdout, or the full continuous run.
//    (Reading "no liquidation of any compared leverage" is reported too, but the sentence's subject is the L* account.)
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const E = require(path.join(ROOT, 'analysis', 'swing_backtest.js'));
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1, MM = 0.005, COST = 0.0015;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const out = { readings: 'see header of validate_R1.js', checks: {} };

// ---------- check 1: E3 on Bitstamp 2016-2026 (known 57.9%/yr, -40.6%, 77.3 changes/yr) ----------
function e3Of(H) {
  const N = H.close.length; const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) {
    const d = H.time[i].slice(0, 10);
    if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: -Infinity, low: Infinity, close: 0 });
    const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1;
  }
  const D = { high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const dPos = E.donchian(D, 20, 10);
  // daily value usable only after the day is complete: at the 20:00 4h bar of that day, otherwise previous day
  const c1 = H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; });
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  return { e3: c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3), c1, c2, c3 };
}
{
  const H = E.loadCsv(path.join(ROOT, 'exports', 'btcusd_bitstamp_4h_20261201.csv'), 1 / 6, false);
  const { e3 } = e3Of(H); const N = H.close.length;
  const a = H.time.findIndex((t) => t >= '2016-01-01'); let b = -1; for (let i = 0; i < N; i++) if (H.time[i] <= '2026-12-31T23:59Z') b = i;
  let eq = 1, peak = 1, mdd = 0, prev = 0, ch = 0;
  for (let t = a; t <= b && t + 2 < N; t++) { const e = e3[t]; if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); ch++; prev = e; } eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); }
  eq *= 1 - COST * prev; const last = Math.min(b, N - 3); const yrs = (H.ms[last] - H.ms[a]) / (365.25 * DAY) + 1 / 6 / 365.25;
  out.checks.bitstamp_e3_2016_2026 = { cagr_pct: +((Math.pow(eq, 1 / yrs) - 1) * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), changes_per_year: +(ch / yrs).toFixed(1), expected: '57.9 / -40.6 / 77.3' };
}

// ---------- perp data ----------
const rows = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'exports', 'big', 'btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const FUND = new Map(fs.readFileSync(path.join(ROOT, 'exports', 'big', 'btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(',').map(Number); return [Math.round(r[0] / H1) * H1, r[1]]; }));
// 4h bars from 1h rows
function build4h(R) {
  const B = []; for (const r of R) { const s = Math.floor(r[0] / H4) * H4; const k = B[B.length - 1]; if (!k || k.ms !== s) B.push({ ms: s, open: r[1], high: r[2], low: r[3], close: r[4], n: 1 }); else { k.high = Math.max(k.high, r[2]); k.low = Math.min(k.low, r[3]); k.close = r[4]; k.n++; } }
  return { time: B.map((x) => iso(x.ms)), ms: B.map((x) => x.ms), open: B.map((x) => x.open), high: B.map((x) => x.high), low: B.map((x) => x.low), close: B.map((x) => x.close), n: B.map((x) => x.n) };
}
const H4b = build4h(rows); const SIG = e3Of(H4b); const sigAt = new Map(H4b.ms.map((m, i) => [m, i]));
out.checks.incomplete_4h_bars = H4b.n.filter((x) => x !== 4).length;

// target E3 for the 1h row at ms: decided at the close of the previous 4h bar; only at 4h boundaries
function target(ms, sig) { if (ms % H4 !== 0) return undefined; const k = sigAt.get(ms); return k !== undefined && k > 0 ? sig[k - 1] : undefined; }

function runCross(L, from, to, opt = {}) {
  const sig = opt.sig || SIG.e3; const cost = opt.cost === undefined ? COST : opt.cost; const fundOn = opt.funding !== false;
  let eq = 1, q = 0, e = 0, peak = 1, mdd = 0, liq = null, changes = 0, fundPaid = 0, costPaid = 0, first = null, lastMs = null, lastClose = null;
  const dayEnd = []; const yearEnd = {}; const monthEnd = {};
  for (const r of rows) {
    const [ms, o, h, l, c] = r; if (ms < from) continue; if (ms > to) break;
    if (first === null) first = ms;
    eq += q * (o - (lastClose === null ? o : lastClose));
    const fr = fundOn ? FUND.get(ms) : 0; if (fr) { eq -= q * o * fr; fundPaid += q * o * fr; }
    const tgt = target(ms, sig);
    if (tgt !== undefined && Math.abs(tgt - e) > 1e-12) { const qn = eq > 0 ? L * tgt * eq / o : 0; const fee = cost * Math.abs(qn - q) * o; eq -= fee; costPaid += fee; q = qn; e = tgt; changes++; }
    const eqLow = eq + q * (l - o);
    if (q > 0 && eqLow <= MM * q * l) { liq = iso(ms); eq = 0; q = 0; mdd = -1; lastMs = ms; dayEnd.push([ms, 0]); break; }
    if (eqLow / peak - 1 < mdd) mdd = eqLow / peak - 1;
    eq += q * (c - o); lastClose = c; if (eq > peak) peak = eq; lastMs = ms;
    if ((ms + H1) % DAY === 0) dayEnd.push([ms + H1, eq]);
    const d = new Date(ms + H1); if (d.getUTCDate() === 1 && d.getUTCHours() === 0) monthEnd[iso(ms + H1 - DAY).slice(0, 7)] = eq;
    yearEnd[new Date(ms).getUTCFullYear()] = eq;
  }
  const yrs = (lastMs + H1 - first) / (365.25 * DAY);
  const by_year = {}; let p = 1; for (const y of Object.keys(yearEnd).sort()) { by_year[y] = +((yearEnd[y] / p - 1) * 100).toFixed(1); p = yearEnd[y]; }
  if (liq) by_year[new Date(Date.parse(liq.replace('Z', ':00Z'))).getUTCFullYear()] = -100;
  const finalNet = eq - cost * q * (lastClose || 0);
  return { L, from: iso(first), last_bar: iso(lastMs), final: +eq.toFixed(4), final_after_closing_cost: +finalNet.toFixed(4), cagr_pct: +(eq > 0 ? (Math.pow(eq, 1 / yrs) - 1) * 100 : -100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), liquidated_at: liq, changes, changes_per_year: +(changes / yrs).toFixed(1), funding_paid_frac_of_start: +fundPaid.toFixed(4), cost_paid_frac_of_start: +costPaid.toFixed(4), by_year, _dayEnd: dayEnd, _monthEnd: monthEnd };
}
const strip = (x) => { const { _dayEnd, _monthEnd, ...r } = x; return r; };

// ---------- check 2: engine vs analysis/results_leverage.json (cross, 2019-12-01 .. 2026-11-30 00:00) ----------
{
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'analysis', 'results_leverage.json'), 'utf8')).perp.cost_0_15.cross;
  const a = Date.parse('2019-12-01T00:00:00Z'), b = Date.parse('2026-11-30T00:00:00Z'); out.checks.vs_results_leverage = {};
  for (const L of [1, 2, 5, 10]) { const m = runCross(L, a, b); const yrsRef = (b - a) / (365.25 * DAY); out.checks.vs_results_leverage['x' + L] = { mine_total_pct: +((m.final - 1) * 100).toFixed(1), ref_total_pct: ref['x' + L].main.total_pct, mine_maxdd: m.maxdd_pct, ref_maxdd: ref['x' + L].main.maxdd_pct, mine_liq: m.liquidated_at, ref_liq: ref['x' + L].main.wiped_at, ref_by_year: ref['x' + L].main.by_year, mine_by_year: m.by_year }; }
}

// ---------- check 3: no look-ahead in the signal: recompute on data cut at several points ----------
{
  let diffs = 0, compared = 0;
  for (const cut of ['2021-03-15T13:00:00Z', '2022-06-18T02:00:00Z', '2023-01-01T00:00:00Z', '2025-04-07T09:00:00Z']) {
    const cm = Date.parse(cut); const Hc = build4h(rows.filter((r) => r[0] < cm)); const s = e3Of(Hc).e3;
    // compare all 4h bars that were complete at the cut
    for (let i = 0; i < Hc.ms.length; i++) { if (Hc.ms[i] + H4 > cm) break; compared++; if (Math.abs(s[i] - SIG.e3[i]) > 1e-12) diffs++; }
  }
  out.checks.truncation_lookahead = { compared, diffs };
}

// ---------- R1 ----------
const devFrom = Date.parse('2019-12-01T00:00:00Z'), devTo = Date.parse('2022-12-31T23:00:00Z');
const hoFrom = Date.parse('2023-01-01T00:00:00Z'), hoTo = Date.parse('2026-11-30T23:00:00Z');
const dev1 = runCross(1, devFrom, devTo);
const de = dev1._dayEnd; const ret = de.map((x, i) => x[1] / (i ? de[i - 1][1] : 1) - 1);
const n = ret.length; const mu = ret.reduce((s, x) => s + x, 0) / n; const s2 = ret.reduce((s, x) => s + (x - mu) ** 2, 0) / (n - 1); const s2pop = s2 * (n - 1) / n;
const Lstar = Math.min(0.5 * mu / s2, 2);
out.kelly = { days: n, first_day_end: iso(de[0][0]), last_day_end: iso(de[n - 1][0]), mu, s2_sample: s2, sd: Math.sqrt(s2), mu_over_s2: mu / s2, half_kelly: 0.5 * mu / s2, L_star: Lstar, L_star_if_population_variance: Math.min(0.5 * mu / s2pop, 2) };
const levels = [['x1', 1], ['xL*', Lstar], ['x2', 2], ['x5', 5], ['x10', 10]];
out.development = {}; out.holdout = {};
for (const [k, L] of levels) { out.development[k] = strip(runCross(L, devFrom, devTo)); }
const hoRuns = {}; for (const [k, L] of levels) { hoRuns[k] = runCross(L, hoFrom, hoTo); out.holdout[k] = strip(hoRuns[k]); }
const fullLs = runCross(Lstar, devFrom, hoTo);
const pc = (a, b) => { const r0 = rows.find((r) => r[0] >= a), r1 = rows.filter((r) => r[0] <= b).pop(); return +((r1[4] / r0[1] - 1) * 100).toFixed(1); };
out.buy_hold_price_change_pct = { development: pc(devFrom, devTo), holdout: pc(hoFrom, hoTo) };

const H = out.holdout;
const crit = { final_Lstar_gt_x5: H['xL*'].final > H.x5.final, final_Lstar_gt_x10: H['xL*'].final > H.x10.final, no_liquidation_Lstar_holdout: !H['xL*'].liquidated_at };
crit.passed = crit.final_Lstar_gt_x5 && crit.final_Lstar_gt_x10 && crit.no_liquidation_Lstar_holdout;
crit.extra_Lstar_not_liquidated_dev_or_full = !out.development['xL*'].liquidated_at && !fullLs.liquidated_at;
crit.alt_reading_no_liquidation_any_leverage = levels.every(([k]) => !H[k].liquidated_at);
out.verdict = crit;

// ---------- robustness (information only, not the criterion) ----------
const rob = {};
// which of L*/x5 was ahead at each month end of the holdout
const me = Object.keys(hoRuns['xL*']._monthEnd).sort(); let x5ahead = 0; const firstLead = {};
const lstarAhead = [];
for (const m of me) { const a = hoRuns['xL*']._monthEnd[m], b = hoRuns.x5._monthEnd[m] ?? 0; if (b > a) x5ahead++; else lstarAhead.push(m); }
rob.month_ends = me.length; rob.month_ends_x5_ahead_of_Lstar = x5ahead; rob.month_ends_Lstar_ahead_of_x5 = lstarAhead;
rob.month_end_equity = Object.fromEntries(me.filter((m) => /-(06|12)$/.test(m) || m === me[me.length - 1]).map((m) => [m, { Lstar: +hoRuns['xL*']._monthEnd[m].toFixed(3), x5: +(hoRuns.x5._monthEnd[m] ?? 0).toFixed(3), x10: +(hoRuns.x10._monthEnd[m] ?? 0).toFixed(3) }]));
rob.holdout_cost_0_05 = Object.fromEntries(levels.map(([k, L]) => [k, runCross(L, hoFrom, hoTo, { cost: 0.0005 }).final]));
rob.holdout_cost_0_30 = Object.fromEntries(levels.map(([k, L]) => [k, runCross(L, hoFrom, hoTo, { cost: 0.003 }).final]));
rob.holdout_no_funding = Object.fromEntries(levels.map(([k, L]) => [k, runCross(L, hoFrom, hoTo, { funding: false }).final]));
rob.holdout_end_2026_11_30_00 = Object.fromEntries(levels.map(([k, L]) => [k, runCross(L, hoFrom, Date.parse('2026-11-30T00:00:00Z')).final]));
rob.full_continuous_Lstar_2019_12_to_2026_11 = strip(fullLs);
out.robustness_info_only = rob;

fs.writeFileSync(path.join(__dirname, 'validate_R1_results.json'), JSON.stringify(out, null, 1) + '\n');
console.log('checks', JSON.stringify(out.checks.bitstamp_e3_2016_2026), JSON.stringify(out.checks.truncation_lookahead), 'incomplete4h', out.checks.incomplete_4h_bars);
for (const [k, v] of Object.entries(out.checks.vs_results_leverage)) console.log('vs ref', k, v.mine_total_pct, v.ref_total_pct, v.mine_maxdd, v.ref_maxdd, v.mine_liq, v.ref_liq);
console.log('kelly', JSON.stringify(out.kelly));
for (const p of ['development', 'holdout']) for (const [k] of levels) { const x = out[p][k]; console.log(p.padEnd(12), k.padEnd(4), 'final', x.final, 'cagr', x.cagr_pct, 'dd', x.maxdd_pct, 'liq', x.liquidated_at, JSON.stringify(x.by_year), 'fund', x.funding_paid_frac_of_start); }
console.log('bh', JSON.stringify(out.buy_hold_price_change_pct));
console.log('verdict', JSON.stringify(out.verdict));
console.log('robust', JSON.stringify({ ...rob, full_continuous_Lstar_2019_12_to_2026_11: { final: fullLs.final, dd: fullLs.maxdd_pct, liq: fullLs.liquidated_at } }));
