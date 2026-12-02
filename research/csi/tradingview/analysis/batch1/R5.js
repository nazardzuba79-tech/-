// R5 of PREREGISTRATION_RESEARCH_BATCH1.md: CTREND-lite, weekly choice of coins by trend indicators.
// Usage: node R5.js [binance_spot_usdt_all_1d.json.gz] [results_R5.json]
// Built-in modules only. Decision at the close of Saturday (bars up to and including Saturday, i.e. known at Sunday 00:00 UTC),
// trade at the open of the Sunday daily bar. Cost 0.15% of the traded value (both sides), final liquidation also charged.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const HERE = __dirname;
const inPath = process.argv[2] || path.join(HERE, '..', '..', 'exports', 'big', 'binance_spot_usdt_all_1d_20261130.json.gz');
const outPath = process.argv[3] || path.join(HERE, 'results_R5.json');
const DAY = 864e5, COST = 0.0015, TOPN = 100, SHARE = 0.2, MINHIST = 200;
const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(inPath)).toString());
const T0 = Date.parse('2017-08-17T00:00:00Z');
const dayIso = (d) => new Date(T0 + d * DAY).toISOString().slice(0, 10);
const dIdx = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - T0) / DAY);
const weekday = (d) => new Date(T0 + d * DAY).getUTCDay(); // 0 = Sunday

// ---------- exclusions (same list as analysis/portfolio_backtest.js, plus a few stablecoins it lacks; BTC is a coin here) ----------
const NOT_COINS = new Set(['USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'FDUSD', 'USDS', 'USDSB', 'UST', 'USTC', 'SUSD', 'EUR', 'EURI', 'AEUR', 'EURC', 'GBP', 'AUD', 'TRY', 'BRL', 'RUB', 'UAH', 'NGN', 'ZAR', 'IDRT', 'BIDR', 'BKRW', 'BVND', 'VAI', 'XUSD', 'USD1', 'BFUSD', 'PYUSD', 'USDE', 'RLUSD', 'JPY', 'MXN', 'ARS', 'PLN', 'RON', 'CZK', 'COP', 'WBTC', 'PAXG', 'WBETH', 'BETH', 'BNSOL', 'XAUT', 'USDT', 'U',
  // added here: stablecoins / fiat-pegged tokens present in the file but missing from the older list
  'FRAX', 'USDSOLD', 'RWUSD', 'KGST', 'USDEB']);
const bases = new Set(Object.values(data.symbols).map((s) => s.base));
function isCoin(b) { if (NOT_COINS.has(b)) return false; if (/(BULL|BEAR)$/.test(b)) return false; const m = b.match(/^(.+)(UP|DOWN)$/); if (m && bases.has(m[1])) return false; return true; }

// ---------- instruments: split a symbol where the exchange had 4+ filled (zero volume, h = l) days in a row (as portfolio_backtest.js) ----------
const INS = []; let BTC = null;
for (const [sym, s] of Object.entries(data.symbols)) {
  if (!isCoin(s.base)) continue;
  const off = Math.round((s.t0 - T0) / DAY); const n = s.c.length; let segStart = 0, zero = 0;
  const push = (a, b) => { if (b - a + 1 < 5) return; const ins = { sym, name: sym + (a > 0 ? '@' + dayIso(off + a) : ''), base: s.base, d0: off + a, d1: off + b, o: s.o.slice(a, b + 1), h: s.h.slice(a, b + 1), l: s.l.slice(a, b + 1), c: s.c.slice(a, b + 1), q: s.q.slice(a, b + 1) }; INS.push(ins); if (sym === 'BTCUSDT' && a === 0) BTC = ins; };
  for (let i = 0; i < n; i++) { const filled = s.q[i] === 0 && s.h[i] === s.l[i]; if (filled) zero++; else { if (zero >= 4) { push(segStart, i - zero - 1); segStart = i; } zero = 0; } }
  push(segStart, zero >= 4 ? n - zero - 1 : n - 1);
}
// redenominations inside one instrument (open / previous close within 2% of 10^k, k != 0, e.g. COCOS x1000 on 2021-01-23):
// earlier prices are multiplied by the factor (split adjustment). All 28 indicators and all returns are scale-free, so no future information enters.
const REDENOM = [];
if (process.env.NO_REDENOM !== '1') for (const ins of INS) for (let i = 1; i < ins.c.length; i++) { const r = ins.o[i] / ins.c[i - 1], k = Math.round(Math.log10(r)); if (k !== 0 && Math.abs(r / 10 ** k - 1) < 0.02) { const f = 10 ** k; for (let j = 0; j < i; j++) { ins.o[j] *= f; ins.h[j] *= f; ins.l[j] *= f; ins.c[j] *= f; } REDENOM.push([ins.name, dayIso(ins.d0 + i), f]); } }
const at = (ins, arr, d) => (d < ins.d0 || d > ins.d1 ? null : arr[d - ins.d0]);

// ---------- indicator helpers (value at index i uses bars 0..i only) ----------
function sma(a, n) { const o = new Array(a.length).fill(null); let s = 0, bad = 0; for (let i = 0; i < a.length; i++) { if (a[i] === null) bad++; else s += a[i]; if (i >= n) { if (a[i - n] === null) bad--; else s -= a[i - n]; } if (i >= n - 1 && bad === 0) o[i] = s / n; } return o; }
function ema(a, n) { const k = 2 / (n + 1); const o = new Array(a.length).fill(null); let e = null; for (let i = 0; i < a.length; i++) { if (a[i] === null) { o[i] = e; continue; } e = e === null ? a[i] : e + k * (a[i] - e); o[i] = e; } return o; }
function rollMax(a, n, i) { let m = -Infinity; for (let k = i - n + 1; k <= i; k++) if (a[k] > m) m = a[k]; return m; }
function rollMin(a, n, i) { let m = Infinity; for (let k = i - n + 1; k <= i; k++) if (a[k] < m) m = a[k]; return m; }
function rsiWilder(c, n) { const o = new Array(c.length).fill(null); let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const ch = c[i] - c[i - 1], up = Math.max(ch, 0), dn = Math.max(-ch, 0); if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }
const SMA_N = [3, 5, 10, 20, 50, 100, 200];
const IND_NAMES = ['rsi14', 'stoch_k14', 'stoch_d3', 'stoch_rsi14', 'cci20', ...SMA_N.map((n) => 'close_over_sma' + n), 'macd_12_26_over_close', 'macd_minus_signal9_over_close', ...SMA_N.map((n) => 'vol_over_volsma' + n), 'vol_macd_12_26_over_volema26', 'vol_macd_minus_signal9', 'cmf20', 'bb20_lower_over_close', 'bb20_middle_over_close', 'bb20_upper_over_close', 'bb20_width'];
if (IND_NAMES.length !== 28) throw new Error('expected 28 indicators, got ' + IND_NAMES.length);

function indicators(ins) {
  const { c, h, l, q } = ins, n = c.length; const out = IND_NAMES.map(() => new Array(n).fill(null));
  const rsi = rsiWilder(c, 14);
  const K = new Array(n).fill(null); for (let i = 13; i < n; i++) { const hh = rollMax(h, 14, i), ll = rollMin(l, 14, i); K[i] = hh > ll ? (100 * (c[i] - ll)) / (hh - ll) : 50; }
  const D = sma(K, 3);
  const SR = new Array(n).fill(null); for (let i = 27; i < n; i++) { let mx = -Infinity, mn = Infinity; for (let k = i - 13; k <= i; k++) { if (rsi[k] > mx) mx = rsi[k]; if (rsi[k] < mn) mn = rsi[k]; } SR[i] = mx > mn ? (rsi[i] - mn) / (mx - mn) : 0.5; }
  const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), tpS = sma(tp, 20);
  const CCI = new Array(n).fill(null); for (let i = 19; i < n; i++) { let md = 0; for (let k = i - 19; k <= i; k++) md += Math.abs(tp[k] - tpS[i]); md /= 20; CCI[i] = md > 0 ? (tp[i] - tpS[i]) / (0.015 * md) : 0; }
  const smaC = SMA_N.map((m) => sma(c, m)), smaQ = SMA_N.map((m) => sma(q, m));
  const e12 = ema(c, 12), e26 = ema(c, 26); const macd = c.map((_, i) => e12[i] - e26[i]); const sig = ema(macd, 9);
  const v12 = ema(q, 12), v26 = ema(q, 26); const pvo = q.map((_, i) => (v26[i] > 0 ? (v12[i] - v26[i]) / v26[i] : null)); const pvoS = ema(pvo, 9);
  const mfv = c.map((x, i) => (h[i] > l[i] ? (((x - l[i]) - (h[i] - x)) / (h[i] - l[i])) * q[i] : 0)); const sMfv = sma(mfv, 20), sQ20 = sma(q, 20);
  const bbM = sma(c, 20);
  for (let i = 0; i < n; i++) {
    if (i < MINHIST - 1) continue; // all 28 need up to 200 bars; nothing is reported before that
    let j = 0; const put = (v) => { out[j++][i] = v === null || v === undefined || !Number.isFinite(v) ? null : v; };
    put(rsi[i]); put(K[i]); put(D[i]); put(SR[i]); put(CCI[i]);
    for (const s of smaC) put(s[i] > 0 ? c[i] / s[i] : null);
    put(macd[i] / c[i]); put((macd[i] - sig[i]) / c[i]);
    for (const s of smaQ) put(s[i] > 0 ? q[i] / s[i] : null);
    put(pvo[i]); put(pvo[i] === null || pvoS[i] === null ? null : pvo[i] - pvoS[i]);
    put(sQ20[i] > 0 ? sMfv[i] / sQ20[i] : null);
    let v = 0; for (let k = i - 19; k <= i; k++) v += (c[k] - bbM[i]) ** 2; const sd = Math.sqrt(v / 20);
    const lo = bbM[i] - 2 * sd, up = bbM[i] + 2 * sd; put(lo / c[i]); put(bbM[i] / c[i]); put(up / c[i]); put(bbM[i] > 0 ? (up - lo) / bbM[i] : null);
  }
  ins.ind = out;
}
for (const ins of INS) if (ins.c.length >= MINHIST) indicators(ins);

// ---------- weekly universe and selections; d = Sunday, only bars d-1 and earlier are used ----------
function universe(d) {
  const cand = [];
  for (const ins of INS) {
    if (ins.d0 > d - MINHIST || ins.d1 < d - 1) continue; // at least 200 daily bars up to Saturday, still trading on Saturday
    const v = []; for (let k = d - 28; k < d; k++) v.push(at(ins, ins.q, k)); v.sort((a, b) => a - b);
    cand.push([ins, (v[13] + v[14]) / 2]);
  }
  cand.sort((a, b) => b[1] - a[1] || (a[0].name < b[0].name ? -1 : 1));
  return cand.slice(0, TOPN).map((x) => x[0]);
}
// cross-sectional rank in [-0.5, 0.5], ascending, ties get the average rank; missing value -> 0 (the middle)
function rankVec(vals) {
  const idx = vals.map((v, i) => [v, i]).filter((x) => x[0] !== null); const r = new Array(vals.length).fill(0); const m = idx.length;
  if (m < 2) return r; idx.sort((a, b) => a[0] - b[0]);
  for (let s = 0; s < m;) { let e = s; while (e + 1 < m && idx[e + 1][0] === idx[s][0]) e++; const avg = (s + e) / 2; for (let k = s; k <= e; k++) r[idx[k][1]] = avg / (m - 1) - 0.5; s = e + 1; }
  return r;
}
let missingCells = 0, totalCells = 0;
function ctrendScores(U, d) {
  const i = d - 1; const sc = new Array(U.length).fill(0);
  for (let k = 0; k < 28; k++) { const vals = U.map((x) => at(x, x.ind[k], i)); totalCells += vals.length; missingCells += vals.filter((v) => v === null).length; const r = rankVec(vals); for (let u = 0; u < U.length; u++) sc[u] += r[u] / 28; }
  return sc;
}
const nPick = (N) => Math.max(1, Math.round(SHARE * N));
function topBy(U, score) { const z = U.map((x, i) => [x, score[i]]).sort((a, b) => b[1] - a[1] || (a[0].name < b[0].name ? -1 : 1)); return z.slice(0, nPick(U.length)).map((x) => x[0]); }
const WEEK = new Map(); // d -> {U, ctrend, mom}
function weekInfo(d) {
  if (WEEK.has(d)) return WEEK.get(d);
  const U = universe(d); const sc = ctrendScores(U, d);
  const mom = U.map((x) => { const a = at(x, x.c, d - 1), b = at(x, x.c, d - 22); return a !== null && b !== null ? a / b - 1 : -Infinity; }); // 3 weeks = 21 days, close to close
  const w = { U, CTREND: topBy(U, sc), MOM3W: topBy(U, mom), EW100: U, scores: U.map((x, i) => [x.name, +sc[i].toFixed(4)]) };
  WEEK.set(d, w); return w;
}

// ---------- engine: daily marking, weekly rebalance at the Sunday open ----------
function run(kind, from, to, cost) {
  let cash = 1; const held = new Map(); const curve = []; let turnover = 0, weeks = 0, sumN = 0, sumU = 0; const weekRets = []; let lastWeekEq = null;
  const px = (ins, d, arr) => { const v = at(ins, arr, d); return v === null ? ins.c[ins.c.length - 1] : v; };
  for (let d = from; d <= to; d++) {
    if (weekday(d) === 0) {
      const W = weekInfo(d); const pick = W[kind]; const E = cash + [...held].reduce((s, [ins, u]) => s + u * px(ins, d, ins.o), 0);
      const tw = new Map(pick.map((x) => [x, 1 / pick.length])); const all = new Set([...held.keys(), ...pick]);
      let En = E; for (let it = 0; it < 30; it++) { let tr = 0; for (const ins of all) tr += Math.abs((tw.get(ins) || 0) * En - (held.get(ins) || 0) * px(ins, d, ins.o)); En = E - cost * tr; }
      let tr = 0; for (const ins of all) { const p = px(ins, d, ins.o), have = (held.get(ins) || 0) * p, want = (tw.get(ins) || 0) * En; tr += Math.abs(want - have); if (want > 0) held.set(ins, want / p); else held.delete(ins); }
      cash = En - [...held].reduce((s, [ins, u]) => s + u * px(ins, d, ins.o), 0); turnover += tr / E; weeks++; sumN += pick.length; sumU += W.U.length; if (lastWeekEq !== null) weekRets.push(En / lastWeekEq - 1); lastWeekEq = En; // week return incl. the cost of the rebalance that ends it
    }
    { const eqPre = cash + [...held].reduce((s, [ins, u]) => s + u * px(ins, d, ins.c), 0); for (const [ins, u] of [...held]) if (d > ins.d1) { const v = u * ins.c[ins.c.length - 1]; cash += v * (1 - cost); turnover += v / eqPre; held.delete(ins); } } // delisted / gap: sold at the last price
    let eq = cash; for (const [ins, u] of held) eq += u * px(ins, d, ins.c);
    if (d === to) { let v = 0; for (const [ins, u] of held) v += u * px(ins, d, ins.c); eq = cash + v * (1 - cost); } // final liquidation charged
    curve.push(eq);
  }
  if (lastWeekEq !== null) weekRets.push(curve[curve.length - 1] / lastWeekEq - 1);
  return stats(curve, from, to, { turnover_per_year: +(turnover / ((to - from + 1) / 365.25)).toFixed(1), rebalances: weeks, avg_coins_held: +(sumN / weeks).toFixed(1), avg_universe: +(sumU / weeks).toFixed(1) }, weekRets);
}
function btcHold(from, to, cost) { const p0 = at(BTC, BTC.o, from) * (1 + cost); const curve = []; for (let d = from; d <= to; d++) curve.push((at(BTC, BTC.c, d) / p0) * (d === to ? 1 - cost : 1)); return stats(curve, from, to, {}, null); }
function stats(curve, from, to, extra, weekRets) {
  let peak = -Infinity, mdd = 0; for (const e of curve) { if (e > peak) peak = e; mdd = Math.min(mdd, e / peak - 1); }
  const eq = curve[curve.length - 1], yrs = (to - from + 1) / 365.25, cagr = Math.pow(eq, 1 / yrs) - 1;
  const per_year = {}; let prev = 1; for (let d = from; d <= to; d++) { const y = dayIso(d).slice(0, 4); if (d === to || dayIso(d + 1).slice(0, 4) !== y) { per_year[y] = +((curve[d - from] / prev - 1) * 100).toFixed(1); prev = curve[d - from]; } }
  const r = { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), cagr_over_maxdd: +(cagr / -mdd).toFixed(2), ...extra, per_year_pct: per_year };
  if (weekRets) { const m = weekRets.reduce((a, b) => a + b, 0) / weekRets.length, sd = Math.sqrt(weekRets.reduce((a, b) => a + (b - m) ** 2, 0) / (weekRets.length - 1)); r.weekly_mean_pct = +(m * 100).toFixed(3); r.weekly_sd_pct = +(sd * 100).toFixed(2); r.weeks = weekRets.length; r._w = weekRets; }
  return r;
}
function firstSunday(iso) { let d = dIdx(iso); while (weekday(d) !== 0) d++; return d; }
const PARTS = { development: [firstSunday('2019-01-01'), dIdx('2022-05-31')], holdout: [firstSunday('2022-06-01'), dIdx('2026-11-30')] };
const out = {
  test: 'R5 CTREND-lite', plan: 'research/csi/tradingview/PREREGISTRATION_RESEARCH_BATCH1.md section R5', data: path.basename(inPath), data_end: data.end, cost_per_side: COST,
  parts: Object.fromEntries(Object.entries(PARTS).map(([k, [a, b]]) => [k, { from: dayIso(a), to: dayIso(b) }])),
  choices_where_plan_is_ambiguous: [
    'Exclusions "the same as R4": stablecoins/fiat, wrapped/staked (WBTC, WBETH, BETH, BNSOL), gold tokens (PAXG, XAUT), leveraged tokens (UP/DOWN/BULL/BEAR); list from portfolio_backtest.js plus FRAX, USDSOLD, RWUSD, KGST, USDEB; BTC is kept as a coin. The R4 365-day age rule is not an exclusion and is not applied.',
    'A coin needs at least 200 daily bars up to Saturday (otherwise the 200-day indicators of the plan cannot be computed); the 100 coins are chosen among such coins, so the strategy and the equal-weight benchmark use the same 100. Before 2021 fewer than 100 coins qualify; then all qualifying coins are used and 20% = round(0.2 N).',
    'Median volume = median of the 28 daily quote volumes (USDT) Monday..Saturday of the 4 weeks before the Sunday.',
    '28 indicators: RSI14 (Wilder), stochastic %K14, %D3, stochRSI14, CCI20, close/SMA(3,5,10,20,50,100,200), MACD(12,26)/close, (MACD - signal9)/close, volume/SMA volume (3,5,10,20,50,100,200), volume MACD (EMA12-EMA26)/EMA26 of quote volume, its minus signal9, Chaikin money flow 20, Bollinger(20,2) lower/close, middle/close, upper/close, width (upper-lower)/middle. Price- and volume-level indicators are divided by price / volume so that cross-coin ranks are scale-free.',
    'Every indicator is ranked ascending (higher value = higher rank, no sign learned), ties get the average rank, mapped to [-0.5, 0.5]; missing value would get 0 (none occurred).',
    'Trade at the open of the Sunday daily bar (= decision at the Saturday close); weekly hold to the next Sunday open; coins that stop trading are sold at their last close with cost.',
    'Benchmark "3-week result" = close(Sat)/close(Sat-21 days) - 1; EW100 = equal weights in all coins of the universe, rebalanced weekly with the same costs; BTC = BTCUSDT spot buy and hold with one entry and one exit cost.',
    '"Better than" = higher total return over the holdout part; benchmarks must be beaten both net of their costs and gross (stricter of the two). Each part starts from cash; entry and final exit costs are charged.',
    'Development 2019-01-06 (first Sunday) .. 2022-05-31; holdout 2022-06-05 (first Sunday of June) .. 2026-11-30 (last bar; final week is 2 days).',
  ],
  indicators: IND_NAMES, instruments: INS.length, redenominations_adjusted: REDENOM, results: {}, verdict: {},
};
for (const [pn, [a, b]] of Object.entries(PARTS)) {
  const R = {};
  for (const kind of ['CTREND', 'MOM3W', 'EW100']) { R[kind] = run(kind, a, b, COST); R[kind + '_gross'] = run(kind, a, b, 0); }
  R.BTC = btcHold(a, b, COST); R.BTC_gross = btcHold(a, b, 0);
  // weekly CTREND minus EW100 (after costs), descriptive t statistic
  const x = R.CTREND._w.map((v, i) => v - R.EW100._w[i]); const m = x.reduce((s, v) => s + v, 0) / x.length, sd = Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1));
  R.CTREND_minus_EW100_weekly = { mean_pct: +(m * 100).toFixed(3), t_stat: +(m / (sd / Math.sqrt(x.length))).toFixed(2), weeks: x.length };
  for (const k of Object.keys(R)) delete R[k]._w;
  out.results[pn] = R;
}
// universe sizes and coverage
out.universe_size_first_sunday_of_year = {}; for (let y = 2019; y <= 2026; y++) { const d = firstSunday(y + '-01-01'); out.universe_size_first_sunday_of_year[y] = weekInfo(d).U.length; }
out.missing_indicator_cells_pct = +((100 * missingCells) / totalCells).toFixed(3);
{ const gone = new Set(); for (const [d, w] of WEEK) for (const ins of w.U) if (ins.d1 < dIdx('2026-11-25')) gone.add(ins.name); out.coins_in_universe_later_gone = gone.size; }
{ const d = firstSunday('2026-11-29'); const w = weekInfo(d); out.last_week = { sunday: dayIso(d), ctrend_pick: w.CTREND.map((x) => x.sym), mom3w_pick: w.MOM3W.map((x) => x.sym) }; }
const H = out.results.holdout;
const v = {
  rule: 'holdout: CTREND basket total return after costs > 0, and > equal-weight basket of all 100 coins, and > BTC; benchmarks must be beaten both after their costs and gross (conservative)',
  ctrend_holdout_total_pct: H.CTREND.total_pct,
  ew100_holdout_total_pct_net: H.EW100.total_pct, ew100_holdout_total_pct_gross: H.EW100_gross.total_pct,
  btc_holdout_total_pct_net: H.BTC.total_pct, btc_holdout_total_pct_gross: H.BTC_gross.total_pct,
};
v.positive = H.CTREND.total_pct > 0;
v.beats_ew100 = H.CTREND.total_pct > H.EW100.total_pct && H.CTREND.total_pct > H.EW100_gross.total_pct;
v.beats_btc = H.CTREND.total_pct > H.BTC.total_pct && H.CTREND.total_pct > H.BTC_gross.total_pct;
v.passed = v.positive && v.beats_ew100 && v.beats_btc;
out.verdict = v;
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const row = (k, r) => '  ' + k.padEnd(14) + (r.total_pct + '%').padStart(10) + (r.cagr_pct + '%').padStart(9) + (r.maxdd_pct + '%').padStart(9) + String(r.cagr_over_maxdd).padStart(7) + (r.turnover_per_year !== undefined ? '  turnover/yr ' + r.turnover_per_year : '');
for (const [pn, R] of Object.entries(out.results)) { console.log(pn, JSON.stringify(out.parts[pn])); for (const [k, r] of Object.entries(R)) if (r.total_pct !== undefined) console.log(row(k, r)); console.log('  CTREND-EW weekly', JSON.stringify(R.CTREND_minus_EW100_weekly)); }
console.log('universe sizes', JSON.stringify(out.universe_size_first_sunday_of_year), 'missing cells %', out.missing_indicator_cells_pct, 'later gone', out.coins_in_universe_later_gone);
console.log('verdict', JSON.stringify(v));
