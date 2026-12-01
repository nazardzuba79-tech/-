'use strict';
// Extra checks for the P2 validation (run after portfolio_validator.js):
//  1. day-by-day comparison of my equity curves with the author's analysis/portfolio_series.json
//  2. tracing the EW difference: my engine with the author's exclusion list and/or the author's order handling
//  3. start-date sensitivity, Donchian neighbours, year tables under the one-day delay, capacity numbers
// Usage: node validation/portfolio_extra.js      -> validation/results_portfolio_extra.json
const fs = require('fs');
const path = require('path');
const V = require('./portfolio_validator.js');
const { sim, short, runSet, getBasket, exclusionReason, ALL_BASES, dayOf, isoOf, isMonthFirst } = V;
const out = {};

// ---- 1. daily curves vs the author's
const A = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'analysis', 'portfolio_series.json'), 'utf8'));
const W = { start: '2018-01-01', end: '2026-11-30' };
function cmp(mine, theirs, label) {
  let maxRel = 0, at = null, first = null;
  for (let i = 0; i < mine.length; i++) {
    const rel = mine[i] / theirs[i] - 1;
    if (Math.abs(rel) > Math.abs(maxRel)) { maxRel = rel; at = A.days[i]; }
    if (first === null && Math.abs(rel) > 0.005) first = [A.days[i], +(rel * 100).toFixed(2)];
  }
  const n = mine.length;
  // correlation of daily returns
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let i = 1; i < n; i++) { const x = mine[i] / mine[i - 1] - 1, y = theirs[i] / theirs[i - 1] - 1; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
  const m = n - 1, corr = (sxy - sx * sy / m) / Math.sqrt((sxx - sx * sx / m) * (syy - sy * sy / m));
  return { label, days: n, final_mine: +mine[n - 1].toFixed(4), final_author: +theirs[n - 1].toFixed(4), max_rel_diff_pct: +(maxRel * 100).toFixed(2), max_at: at, first_day_over_0_5pct: first, daily_return_corr: +corr.toFixed(5) };
}
const authorExcl = (() => {
  const NOT = new Set(['USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'FDUSD', 'USDS', 'USDSB', 'UST', 'USTC', 'SUSD', 'EUR', 'EURI', 'AEUR', 'EURC', 'GBP', 'AUD', 'TRY', 'BRL', 'RUB', 'UAH', 'NGN', 'ZAR', 'IDRT', 'BIDR', 'BKRW', 'BVND', 'VAI', 'XUSD', 'USD1', 'BFUSD', 'PYUSD', 'USDE', 'RLUSD', 'JPY', 'MXN', 'ARS', 'PLN', 'RON', 'CZK', 'COP', 'WBTC', 'BTC', 'PAXG', 'WBETH', 'BETH', 'BNSOL', 'XAUT', 'USDT', 'U']);
  return b => {
    if (NOT.has(b)) return true;
    if (/(BULL|BEAR)$/.test(b)) return true;
    for (const suf of ['UP', 'DOWN']) if (b.endsWith(suf) && b.length > suf.length && ALL_BASES.has(b.slice(0, -suf.length))) return true;
    return false;
  };
})();
out.exclusion_list_differences = {
  only_author_excludes: [...ALL_BASES].filter(b => authorExcl(b) && !exclusionReason(b)).sort(),
  only_validator_excludes: [...ALL_BASES].filter(b => !authorExcl(b) && exclusionReason(b)).sort(),
};
const variants = {
  mine: {},
  mine_author_list: { excl: authorExcl, tag: 'author' },
  mine_author_orders: { seq: true },
  mine_author_list_and_orders: { excl: authorExcl, tag: 'author', seq: true },
};
out.curve_comparison = {}; out.trace = {};
for (const [name, over] of Object.entries(variants)) {
  const p2 = sim(Object.assign({ strat: 'P2' }, W, over)), ew = sim(Object.assign({ strat: 'EW' }, W, over));
  out.curve_comparison[name] = { P2: cmp(p2.eq, A.p2, 'P2'), EW: cmp(ew.eq, A.ew, 'EW') };
  const set = runSet(over);
  out.trace[name] = { whole: { EW: set.whole.EW, P2: set.whole.P2 }, half1: { EW: set.half1.EW, P2: set.half1.P2 }, half2: { EW: set.half2.EW, P2: set.half2.P2 }, all_hold: set.all_hold };
}
// months in which the author's exclusion list lets a stablecoin (or anything I exclude) into the basket, and vice versa
{
  const a = [], b = [];
  for (let d = dayOf(W.start); d <= dayOf(W.end); d++) {
    if (!isMonthFirst(d)) continue;
    const mineB = new Set(getBasket(d, 30).map(x => x.inst.id)), authB = new Set(getBasket(d, 30, authorExcl, 'author').map(x => x.inst.id));
    for (const id of authB) if (!mineB.has(id)) a.push(isoOf(d).slice(0, 7) + ' ' + id);
    for (const id of mineB) if (!authB.has(id)) b.push(isoOf(d).slice(0, 7) + ' ' + id);
  }
  out.basket_members_only_author = a; out.basket_members_only_validator = b;
}
// EW invested share under the author's order handling (cash left idle after a rebalance)
{
  const r = sim(Object.assign({ strat: 'EW', seq: true, record: true }, W));
  const inv = r.rec.invested, byYear = {};
  inv.forEach((x, i) => { const y = isoOf(r.start + i).slice(0, 4); (byYear[y] = byYear[y] || []).push(x); });
  out.ew_invested_share_author_orders = Object.fromEntries(Object.entries(byYear).map(([y, v]) => [y, { avg: +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(3), min: +Math.min(...v).toFixed(3) }]));
}

// ---- 2. start-date sensitivity: every month start 2018-01 .. 2023-12 as a fresh start, run to 2026-11-30
{
  const rows = []; let c1 = 0, c2ew = 0, c2btc = 0, pos = 0, n = 0;
  for (let y = 2018; y <= 2023; y++) for (let m = 1; m <= 12; m++) {
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const p = short(sim({ strat: 'P2', start, end: W.end }).stats), e = short(sim({ strat: 'EW', start, end: W.end }).stats), b = short(sim({ strat: 'BTC', start, end: W.end }).stats);
    n++; if (p.maxdd_pct > e.maxdd_pct) c1++; if (p.ratio > e.ratio) c2ew++; if (p.ratio > b.ratio) c2btc++; if (p.annual_pct > 0) pos++;
    if (m === 1 || m === 7) rows.push({ start, P2: [p.annual_pct, p.maxdd_pct, p.ratio], EW: [e.annual_pct, e.maxdd_pct, e.ratio], BTC: [b.annual_pct, b.maxdd_pct, b.ratio] });
  }
  out.start_sensitivity = { starts: n, dd_smaller_than_EW: c1, ratio_beats_EW: c2ew, ratio_beats_BTC: c2btc, p2_annual_positive: pos, rows };
}
// ---- 3. Donchian neighbours (not a re-optimisation: only to see whether 20/10 is an isolated peak)
out.donchian_neighbours = {};
for (const [a, b] of [[10, 5], [15, 7], [20, 10], [30, 15], [40, 20], [55, 20]]) {
  const p = {};
  for (const [name, [s, e]] of Object.entries(V.PERIODS)) p[name] = short(sim({ strat: 'P2', start: s, end: e, nIn: a, nOut: b }).stats);
  out.donchian_neighbours[a + '/' + b] = p;
}
// ---- 4. yearly table, base vs one day later (explains why the delay does not hurt)
out.yearly_lag = {};
for (let y = 2018; y <= 2026; y++) {
  const a = `${y}-01-01`, b = y === 2026 ? '2026-11-30' : `${y}-12-31`;
  out.yearly_lag[y] = { base: +(sim({ strat: 'P2', start: a, end: b }).stats.total * 100).toFixed(1), one_day_later: +(sim({ strat: 'P2', start: a, end: b, lag: 1 }).stats.total * 100).toFixed(1), two_days_later: +(sim({ strat: 'P2', start: a, end: b, lag: 2 }).stats.total * 100).toFixed(1) };
}
// ---- 5. stress (e) variants and combined stress from 2020
const P2020 = { whole: ['2020-01-01', '2026-11-30'], half1: ['2020-01-01', '2021-12-31'], half2: ['2022-01-01', '2026-11-30'] };
out.start2020_one_day_later_cost030_delist0 = runSet({ lag: 1, cost: 0.003, delistZero: true }, P2020);
// ---- 6. P2 after 2021: equity path and BTC comparison
{
  const p = sim({ strat: 'P2', start: '2022-01-01', end: W.end }), b = sim({ strat: 'BTC', start: '2022-01-01', end: W.end });
  out.since_2022 = { P2: short(p.stats), BTC: short(b.stats) };
}
// ---- 7. capacity: account size at which one 1/N position equals 1% / 5% of the smallest member's median daily volume
{
  const byYear = {};
  for (let d = dayOf(W.start); d <= dayOf(W.end); d++) {
    if (!isMonthFirst(d)) continue;
    const bk = getBasket(d, 30); const y = isoOf(d).slice(0, 4);
    (byYear[y] = byYear[y] || []).push(bk[bk.length - 1].med * bk.length);
  }
  out.capacity_usd_at_1pct_of_smallest_member_volume = Object.fromEntries(Object.entries(byYear).map(([y, v]) => { v.sort((a, b) => a - b); return [y, { worst_month: Math.round(v[0] * 0.01), median_month: Math.round(v[Math.floor(v.length / 2)] * 0.01) }]; }));
}
// ---- 8. which fresh starts lose to BTC on the ratio (all 72 month starts)
{
  const lose = [], win = [];
  for (let y = 2018; y <= 2023; y++) for (let m = 1; m <= 12; m++) {
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const p = short(sim({ strat: 'P2', start, end: W.end }).stats), b = short(sim({ strat: 'BTC', start, end: W.end }).stats);
    (p.ratio > b.ratio ? win : lose).push(start.slice(0, 7));
  }
  out.starts_where_P2_ratio_beats_BTC = win; out.starts_where_P2_ratio_loses_to_BTC = lose;
}
// ---- 9. the same Donchian 20/10 applied to BTC alone (long or cash, same costs and timing): does the altcoin basket add anything?
{
  const b = V.INSTR.find(x => x.sym === 'BTCUSDT');
  const st = new Uint8Array(b.c.length); let cur = 0;
  for (let i = 0; i < b.c.length; i++) {
    if (!cur && i >= 20) { let hh = -Infinity; for (let k = i - 20; k < i; k++) hh = Math.max(hh, b.h[k]); if (b.c[i] > hh) cur = 1; }
    else if (cur && i >= 10) { let ll = Infinity; for (let k = i - 10; k < i; k++) ll = Math.min(ll, b.l[k]); if (b.c[i] < ll) cur = 0; }
    st[i] = cur;
  }
  const run = (a, e, lag) => {
    const s = dayOf(a), t = dayOf(e); let cash = 1, u = 0; const eq = new Float64Array(t - s + 1);
    for (let d = s; d <= t; d++) {
      const sd = d - 1 - lag; const want = sd >= b.s && d - lag >= s ? st[sd - b.s] : 0; const p = b.o[d - b.s];
      if (want && !u) { u = cash * (1 - 0.0015) / p; cash = 0; } else if (!want && u) { cash = u * p * (1 - 0.0015); u = 0; }
      eq[d - s] = cash + u * b.c[d - b.s];
    }
    return short(V.stats(eq));
  };
  out.btc_donchian_20_10 = {};
  for (const [name, [a, e]] of Object.entries(V.PERIODS)) out.btc_donchian_20_10[name] = { base: run(a, e, 0), one_day_later: run(a, e, 1) };
  out.btc_donchian_20_10.from_2020 = { base: run('2020-01-01', W.end, 0) };
}
// ---- 10. possible redenomination artefacts inside the 50-coin basket (stress d)
{
  const art = [];
  for (let d = dayOf(W.start) + 1; d <= dayOf(W.end); d++) {
    let m = d; while (!isMonthFirst(m)) m--;
    for (const { inst } of getBasket(m, 50)) {
      if (d - 1 < inst.s || d > inst.e) continue;
      const x = inst.c[d - inst.s] / inst.c[d - 1 - inst.s];
      if (x > 3 || x < 0.25) art.push([inst.id, isoOf(d), inst.c[d - 1 - inst.s], inst.c[d - inst.s]]);
    }
  }
  out.extreme_moves_inside_basket_50 = art;
}
fs.writeFileSync(path.join(__dirname, 'results_portfolio_extra.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
