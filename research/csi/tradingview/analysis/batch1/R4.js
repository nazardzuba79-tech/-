// R4 of PREREGISTRATION_RESEARCH_BATCH1.md: altcoin basket v2, monthly rotation by liquidity.
// Usage: node R4.js   (paths are fixed below; writes results_R4.json next to this file)
// Every month (1st UTC day): the 20 Binance spot USDT pairs with the largest median daily USDT volume over the previous
// 30 days, trading for at least 365 days, without stablecoins / fiat, wrapped and leveraged tokens; delisted pairs stay in
// the calculation until their last bar. 20 slots of 1/20 of capital each; in a slot the daily Donchian 20/10 (in: close above
// the highest high of the previous 20 days; out: close below the lowest low of the previous 10 days); cash when out.
// A coin that left the top 20 is sold on the first rebalance. Decision at the close of day t, trade at the open of day t+1,
// cost 0.15% of the traded value. Development 2018-01-01..2022-12-31, holdout 2023-01-01..2026-11-30 (each started afresh).
// Benchmarks: P2 (portfolio/frozen_rule.json, 30 coins) and Donchian 20/10 on BTC alone (Binance BTCUSDT spot daily).
// Pass: on the holdout, CAGR / |max drawdown| of R4 is higher than that of P2 and of BTC Donchian 20/10.
// The engine is the one of analysis/portfolio_backtest.js (copied, parameterised); it is first checked against
// analysis/results_portfolio.json with the original P2 settings.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const DATA = path.join(ROOT, 'exports/big/binance_spot_usdt_all_1d_20261130.json.gz');
const FROZEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'portfolio/frozen_rule.json'), 'utf8'));
const OLD = JSON.parse(fs.readFileSync(path.join(ROOT, 'analysis/results_portfolio.json'), 'utf8'));
const OUT = path.join(__dirname, 'results_R4.json');

const DAY = 864e5, COST = 0.0015;
const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(DATA)).toString());
const T0 = Date.parse('2017-08-17T00:00:00Z'), TEND = Date.parse(data.end) - DAY;
const dayIso = (d) => new Date(T0 + d * DAY).toISOString().slice(0, 10);
const dIdx = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - T0) / DAY);
const isMonthStart = (d) => new Date(T0 + d * DAY).getUTCDate() === 1;
const bases = new Set(Object.values(data.symbols).map((s) => s.base));
const STOCK_FROM = Date.parse('2026-06-11T00:00:00Z');

// the list of portfolio_backtest.js (registered P2 history check)
const NOT_COINS_ORIG = ['USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'FDUSD', 'USDS', 'USDSB', 'UST', 'USTC', 'SUSD', 'EUR', 'EURI', 'AEUR', 'EURC', 'GBP', 'AUD', 'TRY', 'BRL', 'RUB', 'UAH', 'NGN', 'ZAR', 'IDRT', 'BIDR', 'BKRW', 'BVND', 'VAI', 'XUSD', 'USD1', 'BFUSD', 'PYUSD', 'USDE', 'RLUSD', 'JPY', 'MXN', 'ARS', 'PLN', 'RON', 'CZK', 'COP', 'WBTC', 'BTC', 'PAXG', 'WBETH', 'BETH', 'BNSOL', 'XAUT', 'USDT', 'U'];
// R4: frozen P2 list (stablecoins, fiat, wrapped / staked duplicates, gold tokens, BTC itself) + WNXM (wrapped NXM)
const NOT_COINS_R4 = [...FROZEN.not_coins, 'WNXM'];

function makeIsCoin(notCoins, excludeStock) {
  const NC = new Set(notCoins), ST = new Set(FROZEN.stock_tokens_seen);
  return (s) => {
    const b = s.base;
    if (NC.has(b)) return false;
    if (/(BULL|BEAR)$/.test(b)) return false; // leveraged tokens
    const m = b.match(/^(.+)(UP|DOWN)$/); if (m && bases.has(m[1])) return false; // leveraged tokens
    if (excludeStock && s.t0 >= STOCK_FROM && (ST.has(b) || /B$/.test(b))) return false; // tokenised stocks (frozen P2)
    return true;
  };
}

// instruments: a symbol is split when the exchange had no bars for 4 or more days in a row (as in portfolio_backtest.js)
function buildInstruments(isCoin) {
  const INS = [];
  for (const [sym, s] of Object.entries(data.symbols)) {
    if (sym === 'BTCUSDT' || !isCoin(s)) continue;
    const off = Math.round((s.t0 - T0) / DAY); const n = s.c.length; let segStart = 0, zero = 0;
    const push = (a, b) => { if (b - a + 1 < 5) return; INS.push({ sym, name: sym + (a > 0 ? '@' + dayIso(off + a) : ''), base: s.base, status: s.status, d0: off + a, d1: off + b, o: s.o.slice(a, b + 1), h: s.h.slice(a, b + 1), l: s.l.slice(a, b + 1), c: s.c.slice(a, b + 1), q: s.q.slice(a, b + 1) }); };
    for (let i = 0; i < n; i++) { const filled = s.q[i] === 0 && s.h[i] === s.l[i]; if (filled) { zero++; } else { if (zero >= 4) { push(segStart, i - zero - 1); segStart = i; } zero = 0; } }
    push(segStart, zero >= 4 ? n - zero - 1 : n - 1);
  }
  for (const ins of INS) ins.don = donch(ins, 20, 10);
  return INS;
}
const at = (ins, arr, d) => (d < ins.d0 || d > ins.d1 ? null : arr[d - ins.d0]);
// Donchian state at index i uses the close of day i and highs / lows of days i-20..i-1 only
function donch(ins, nIn, nOut) { const p = new Array(ins.c.length).fill(0); let on = 0; for (let i = 0; i < ins.c.length; i++) { if (i >= nIn) { let hh = -Infinity, ll = Infinity; for (let k = i - nIn; k < i; k++) if (ins.h[k] > hh) hh = ins.h[k]; for (let k = i - nOut; k < i; k++) if (ins.l[k] < ll) ll = ins.l[k]; if (!on && ins.c[i] > hh) on = 1; else if (on && ins.c[i] < ll) on = 0; } p[i] = on; } return p; }

// point-in-time universe for the month starting on day d: volumes of days d-30..d-1 only; history: bars d0..d-1 >= minDays
function makeUniverse(INS, top, minDays) {
  const cache = new Map();
  return (d) => {
    if (cache.has(d)) return cache.get(d);
    const cand = [];
    for (const ins of INS) {
      if (ins.d0 > d - minDays || ins.d1 < d - 1) continue;
      const v = []; for (let k = d - 30; k < d; k++) v.push(at(ins, ins.q, k)); v.sort((a, b) => a - b);
      cand.push([ins, (v[14] + v[15]) / 2]);
    }
    cand.sort((a, b) => b[1] - a[1]); const U = cand.slice(0, top).map((x) => x[0]); cache.set(d, U); return U;
  };
}

// portfolio engine of portfolio_backtest.js (sells first on a rebalance day); weight(U) = target share of an in-market slot
function run(universe, weight, from, to, keepCurve) {
  let cash = 1, U = [], held = new Map();
  let peak = 1, mdd = 0, turnover = 0, trades = 0, sumInv = 0, days = 0; const tgt = new Map(); const curve = [];
  const px = (ins, d, arr) => { const v = at(ins, arr, d); return v === null ? ins.c[ins.c.length - 1] : v; };
  const want = (ins, d, U) => (at(ins, ins.don, d) ? weight(U) : 0);
  for (let d = from; d <= to; d++) {
    const rebalance = isMonthStart(d) || d === from; if (rebalance) U = universe(d);
    const orders = [];
    if (rebalance) { const inU = new Set(U); for (const ins of held.keys()) if (!inU.has(ins)) orders.push([ins, 0]); for (const ins of U) { const w = want(ins, d - 1, U); tgt.set(ins, w); orders.push([ins, w]); } }
    else { for (const ins of U) { const w = want(ins, d - 1, U), old = tgt.get(ins) || 0; if ((w > 0) !== (old > 0)) { tgt.set(ins, w); orders.push([ins, w]); } } }
    for (const ins of held.keys()) if (d > ins.d1 && !orders.some((o) => o[0] === ins)) orders.push([ins, 0]); // delisted: sold at the last price
    if (orders.length) {
      let eq = cash; for (const [ins, u] of held) eq += u * px(ins, d, ins.o);
      orders.sort((a, b) => a[1] - b[1]);
      for (const [ins, w] of orders) {
        const p = px(ins, d, ins.o), have = (held.get(ins) || 0) * p, wantVal = d > ins.d1 ? 0 : w * eq; let delta = wantVal - have;
        if (Math.abs(delta) < 1e-9) continue; if (delta > 0) delta = Math.min(delta, cash / (1 + COST)); if (delta <= 0 && have === 0) continue;
        cash -= delta + COST * Math.abs(delta); const u = (have + delta) / p; if (u < 1e-12) held.delete(ins); else held.set(ins, u); turnover += Math.abs(delta) / eq; trades++;
      }
    }
    let eqC = cash, inv = 0; for (const [ins, u] of held) { const v = u * px(ins, d, ins.c); eqC += v; inv += v; }
    curve.push(eqC); sumInv += inv / eqC; days++; if (eqC > peak) peak = eqC; const dd = eqC / peak - 1; if (dd < mdd) mdd = dd;
  }
  return stats(curve, from, to, { turnover, trades, sumInv, days }, keepCurve);
}
function stats(curve, from, to, x, keepCurve) {
  let peak = 1, mdd = 0; for (const e of curve) { if (e > peak) peak = e; const dd = e / peak - 1; if (dd < mdd) mdd = dd; }
  const eq = curve[curve.length - 1], yrs = (to - from + 1) / 365.25, cagr = Math.pow(eq, 1 / yrs) - 1;
  const r = { from: dayIso(from), to: dayIso(to), final_equity: +eq.toFixed(4), total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(2), maxdd_pct: +(mdd * 100).toFixed(2), ratio: +(cagr / -mdd).toFixed(3), ratio_exact: cagr / -mdd };
  if (x) Object.assign(r, { turnover_per_year: +(x.turnover / yrs).toFixed(1), trades_per_year: +(x.trades / yrs).toFixed(0), avg_invested_pct: +(100 * x.sumInv / x.days).toFixed(0) });
  if (keepCurve) r.curve = curve;
  return r;
}

// BTC: Binance BTCUSDT spot daily as a one-instrument "basket" with weight 1 (Donchian 20/10), and buy and hold
const bs = data.symbols.BTCUSDT; const boff = Math.round((bs.t0 - T0) / DAY);
const BTC = { sym: 'BTCUSDT', name: 'BTCUSDT', d0: boff, d1: boff + bs.c.length - 1, o: bs.o, h: bs.h, l: bs.l, c: bs.c, q: bs.q };
BTC.don = donch(BTC, 20, 10);
const btcFilled = bs.c.filter((c, i) => bs.q[i] === 0 && bs.h[i] === bs.l[i]).length;
function btcHold(from, to) { const p0 = BTC.o[from - BTC.d0] * (1 + COST); const curve = []; for (let d = from; d <= to; d++) curve.push(BTC.c[d - BTC.d0] / p0 * (d === to ? 1 - COST : 1)); return stats(curve, from, to); }

const P = { development: [dIdx('2018-01-01'), dIdx('2022-12-31')], holdout: [dIdx('2023-01-01'), dIdx('2026-11-30')] };
if (P.holdout[1] > Math.round((TEND - T0) / DAY)) throw new Error('data end before holdout end');

// ---------- 0. engine check: original P2 settings must reproduce analysis/results_portfolio.json ----------
const INS_ORIG = buildInstruments(makeIsCoin(NOT_COINS_ORIG, false));
const uniOrig = makeUniverse(INS_ORIG, 30, 60);
const slot30 = (U) => 1 / Math.max(U.length, 1);
const check = {};
for (const [k, a, b] of [['main', '2018-01-01', '2026-11-30'], ['half1', '2018-01-01', '2021-12-31'], ['half2', '2022-01-01', '2026-11-30']]) {
  const r = run(uniOrig, slot30, dIdx(a), dIdx(b)); const o = OLD.results.P2[k];
  check[k] = { ours: { cagr_pct: r.cagr_pct, maxdd_pct: r.maxdd_pct, ratio: r.ratio, trades_per_year: r.trades_per_year }, results_portfolio_json: { cagr_pct: o.cagr_pct, maxdd_pct: o.maxdd_pct, ratio: o.ratio, trades_per_year: o.trades_per_year } };
}
check.instruments = { ours: INS_ORIG.length, results_portfolio_json: OLD.instruments };

// ---------- 1. R4 and the benchmarks ----------
const INS_R4 = buildInstruments(makeIsCoin(NOT_COINS_R4, true));
const uniR4 = makeUniverse(INS_R4, 20, 365);
const slot20 = () => 1 / 20; // 20 slots of equal share; an empty slot (fewer than 20 eligible pairs) stays in cash
const INS_P2 = buildInstruments(makeIsCoin(FROZEN.not_coins, true));
const uniP2 = makeUniverse(INS_P2, FROZEN.basket_size, 60);
const uniBTC = () => [BTC];

const res = { R4: {}, P2_frozen: {}, P2_registered_script: {}, BTC_donchian_20_10: {}, BTC_buy_hold: {}, R4_universe_equal_weight_no_rule: {} };
for (const [pn, [a, b]] of Object.entries(P)) {
  res.R4[pn] = run(uniR4, slot20, a, b);
  res.P2_frozen[pn] = run(uniP2, slot30, a, b);
  res.P2_registered_script[pn] = run(uniOrig, slot30, a, b);
  res.BTC_donchian_20_10[pn] = run(uniBTC, () => 1, a, b);
  res.BTC_buy_hold[pn] = btcHold(a, b);
}
// descriptive only: the same R4 basket held all the time (every member always "in")
{ for (const ins of INS_R4) { ins.donSave = ins.don; ins.don = ins.c.map(() => 1); } for (const [pn, [a, b]] of Object.entries(P)) res.R4_universe_equal_weight_no_rule[pn] = run(uniR4, slot20, a, b); for (const ins of INS_R4) ins.don = ins.donSave; }

// per calendar year (each year started afresh), descriptive
const perYear = {};
for (let y = 2018; y <= 2026; y++) { const a = dIdx(y + '-01-01'), b = Math.min(dIdx(y + '-12-31'), P.holdout[1]); const f = (r) => ({ total_pct: r.total_pct, maxdd_pct: r.maxdd_pct }); perYear[y] = { R4: f(run(uniR4, slot20, a, b)), P2_frozen: f(run(uniP2, slot30, a, b)), BTC_donchian: f(run(uniBTC, () => 1, a, b)), BTC_hold: f(btcHold(a, b)) }; }

// universe facts
const months = []; for (let d = P.development[0]; d <= P.holdout[1]; d++) if (isMonthStart(d)) months.push(d);
const uniSizes = {}; const gone = new Set(); const everIn = new Set(); const universeByMonth = {};
for (const d of months) { const U = uniR4(d); uniSizes[dayIso(d)] = U.length; universeByMonth[dayIso(d)] = U.map((x) => x.name); for (const ins of U) { everIn.add(ins.name); if (ins.d1 < P.holdout[1] - 5) gone.add(ins.name); } }
const firstFull = months.find((d) => uniR4(d).length === 20);

const H = res.R4.holdout, hp2 = res.P2_frozen.holdout, hbd = res.BTC_donchian_20_10.holdout, hp2o = res.P2_registered_script.holdout;
const verdict = {
  criterion: 'holdout 2023-01-01..2026-11-30: R4 (CAGR / |maxDD|) > P2 and > Donchian 20/10 on BTC',
  R4_ratio: H.ratio_exact, P2_frozen_ratio: hp2.ratio_exact, BTC_donchian_ratio: hbd.ratio_exact, P2_registered_script_ratio: hp2o.ratio_exact,
  beats_P2_frozen: H.ratio_exact > hp2.ratio_exact, beats_BTC_donchian: H.ratio_exact > hbd.ratio_exact, beats_P2_registered_script_also: H.ratio_exact > hp2o.ratio_exact,
};
verdict.passed = verdict.beats_P2_frozen && verdict.beats_BTC_donchian && verdict.beats_P2_registered_script_also;

const out = {
  test: 'R4 of PREREGISTRATION_RESEARCH_BATCH1.md (altcoin basket v2, monthly rotation by liquidity)',
  data: path.relative(ROOT, DATA).replace(/\\/g, '/'), data_end: data.end, cost_per_traded_value: COST,
  periods: { development: [dayIso(P.development[0]), dayIso(P.development[1])], holdout: [dayIso(P.holdout[0]), dayIso(P.holdout[1])] },
  verdict, engine_check_against_results_portfolio_json: check, results: res, per_year_descriptive: perYear,
  universe: { instruments_R4: INS_R4.length, sizes_first_of_month: uniSizes, first_month_with_20_pairs: firstFull === undefined ? null : dayIso(firstFull), distinct_pairs_ever_in_basket: everIn.size, ever_in_basket_and_later_delisted_or_gap_split: [...gone].sort(), by_month: universeByMonth },
  btc_benchmark_filled_bars_in_btcusdt: btcFilled,
  choices: [
    'Exclusions: the not_coins list of portfolio/frozen_rule.json (stablecoins, fiat, wrapped / staked duplicates, gold tokens and BTC itself, since this is an altcoin basket) plus WNXM (wrapped NXM); leveraged tokens = bases ending BULL/BEAR or <existing base>UP/DOWN; tokenised stocks (listed from 2026-06-11) excluded but cannot reach 365 days anyway.',
    '"Trading at least 365 days" = the USDT pair (instrument segment, split after 4+ days without bars as in portfolio_backtest.js) has at least 365 daily bars before the rebalance day.',
    'Median daily volume = median of the USDT quote volume of the 30 days before the rebalance day (days d-30..d-1).',
    'Each slot is 1/20 of current equity, also when fewer than 20 pairs are eligible (empty slots stay in cash; affects 2018 only). Held coins that stay in the basket are re-sized to 1/20 at each monthly rebalance (as in the P2 engine).',
    'Donchian 20/10 is a state computed on the full own history of the pair: a coin entering the basket while its state is "in" is bought at the next open (as in P2).',
    'Each part starts afresh with cash 1 on its first day and takes the positions the rules hold at the previous close.',
    'Ratio = CAGR / |max drawdown| of daily closing equity, exact (unrounded) values compared. Pass requires beating P2 as in frozen_rule.json AND (extra, conservative) P2 as in the registered portfolio_backtest.js list, AND BTC Donchian 20/10.',
    'BTC benchmark: Binance BTCUSDT spot daily bars (same source and day boundary as the basket), long or cash, cost 0.15% per change.',
  ],
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
const row = (n, r) => `${n.padEnd(34)} ${String(r.cagr_pct).padStart(8)}% ${String(r.maxdd_pct).padStart(8)}% ${String(r.ratio).padStart(7)} ${r.trades_per_year !== undefined ? ' trades/yr ' + r.trades_per_year + ' inv ' + r.avg_invested_pct + '%' : ''}`;
console.log('engine check', JSON.stringify(check));
for (const pn of Object.keys(P)) { console.log('---', pn, out.periods[pn].join('..'), '   CAGR    maxDD   ratio'); for (const k of Object.keys(res)) console.log(row(k, res[k][pn])); }
console.log('per year', JSON.stringify(perYear));
console.log('universe sizes', JSON.stringify(uniSizes));
console.log('verdict', JSON.stringify(verdict));
