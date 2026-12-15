// Part C of PREREGISTRATION_SPEC_PORTFOLIO.md: altcoin portfolio rules on daily bars, point-in-time universe, delisted coins included.
// Usage: node portfolio_backtest.js <binance_spot_usdt_all_1d.json.gz> <out.json> [universe_out.json]
// Decision at the close of day t, trade at the open of day t+1, cost 0.15% of the traded value.
const fs = require('fs');
const zlib = require('zlib');
const [inPath, outPath, uniPath] = process.argv.slice(2);
const DAY = 864e5, COST = 0.0015, TOP = 30;
const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(inPath)).toString());
const T0 = Date.parse('2017-08-17T00:00:00Z'), TEND = Date.parse(data.end) - DAY, ND = Math.round((TEND - T0) / DAY) + 1;
const dayIso = (d) => new Date(T0 + d * DAY).toISOString().slice(0, 10);
const dIdx = (iso) => Math.round((Date.parse(iso + 'T00:00:00Z') - T0) / DAY);

// ---------- which symbols are coins ----------
const NOT_COINS = new Set(['USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'FDUSD', 'USDS', 'USDSB', 'UST', 'USTC', 'SUSD', 'EUR', 'EURI', 'AEUR', 'EURC', 'GBP', 'AUD', 'TRY', 'BRL', 'RUB', 'UAH', 'NGN', 'ZAR', 'IDRT', 'BIDR', 'BKRW', 'BVND', 'VAI', 'XUSD', 'USD1', 'BFUSD', 'PYUSD', 'USDE', 'RLUSD', 'JPY', 'MXN', 'ARS', 'PLN', 'RON', 'CZK', 'COP', 'WBTC', 'BTC', 'PAXG', 'WBETH', 'BETH', 'BNSOL', 'XAUT', 'USDT', 'U']);
const bases = new Set(Object.values(data.symbols).map((s) => s.base));
function isCoin(b) { if (NOT_COINS.has(b)) return false; if (/(BULL|BEAR)$/.test(b)) return false; const m = b.match(/^(.+)(UP|DOWN)$/); if (m && bases.has(m[1])) return false; return true; }

// ---------- instruments: a symbol is split when the exchange had no bars for 4 or more days in a row (ticker reuse, relisting) ----------
const INS = []; let btc = null;
for (const [sym, s] of Object.entries(data.symbols)) {
  const off = Math.round((s.t0 - T0) / DAY); const n = s.c.length; let segStart = 0, zero = 0;
  const push = (a, b) => { if (b - a + 1 < 5) return; INS.push({ sym, name: sym + (a > 0 ? '@' + dayIso(off + a) : ''), base: s.base, d0: off + a, d1: off + b, o: s.o.slice(a, b + 1), h: s.h.slice(a, b + 1), l: s.l.slice(a, b + 1), c: s.c.slice(a, b + 1), q: s.q.slice(a, b + 1) }); };
  if (sym === 'BTCUSDT') { btc = { d0: off, d1: off + n - 1, o: s.o, c: s.c }; continue; }
  if (!isCoin(s.base)) continue;
  // sensitivity run only (not the registered one): tokenised stocks listed from 2026-06-11 have tickers ending in B
  if (process.env.EXCLUDE_STOCK_TOKENS === '1' && /B$/.test(s.base) && s.t0 >= Date.parse('2026-06-11T00:00:00Z')) continue;
  for (let i = 0; i < n; i++) { const filled = s.q[i] === 0 && s.h[i] === s.l[i]; if (filled) { zero++; } else { if (zero >= 4) { push(segStart, i - zero - 1); segStart = i; } zero = 0; } }
  push(segStart, zero >= 4 ? n - zero - 1 : n - 1);
}
const at = (ins, arr, d) => (d < ins.d0 || d > ins.d1 ? null : arr[d - ins.d0]);
const btcC = (d) => btc.c[d - btc.d0];

// ---------- per-instrument daily signals (value at index k = decided at the close of that day) ----------
function sma(a, n) { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function donch(ins, nIn, nOut) { const p = new Array(ins.c.length).fill(0); let on = 0; for (let i = 0; i < ins.c.length; i++) { if (i >= nIn) { let hh = -Infinity, ll = Infinity; for (let k = i - nIn; k < i; k++) if (ins.h[k] > hh) hh = ins.h[k]; for (let k = i - nOut; k < i; k++) if (ins.l[k] < ll) ll = ins.l[k]; if (!on && ins.c[i] > hh) on = 1; else if (on && ins.c[i] < ll) on = 0; } p[i] = on; } return p; }
const btcS200 = sma(btc.c, 200); const btcUp = (d) => { const i = d - btc.d0; return i >= 0 && btcS200[i] !== null && btc.c[i] > btcS200[i]; };
let btcAth = 0; const btcDD = btc.c.map((c) => { if (c > btcAth) btcAth = c; return c / btcAth - 1; });
for (const ins of INS) { ins.don = donch(ins, 20, 10); const s2 = sma(ins.c, 200); ins.a200 = ins.c.map((c, i) => (s2[i] !== null && c > s2[i] ? 1 : 0)); const ratio = ins.c.map((c, i) => c / btcC(ins.d0 + i)); const r100 = sma(ratio, 100); ins.rs = ratio.map((r, i) => (r100[i] !== null && r > r100[i] ? 1 : 0)); }

// ---------- point-in-time universe for the month that starts on day d ----------
function universe(d) { const cand = []; for (const ins of INS) { if (ins.d0 > d - 60 || ins.d1 < d - 1) continue; const v = []; for (let k = d - 30; k < d; k++) v.push(at(ins, ins.q, k)); v.sort((a, b) => a - b); cand.push([ins, (v[14] + v[15]) / 2]); } cand.sort((a, b) => b[1] - a[1]); return cand.slice(0, TOP).map((x) => x[0]); }
const isMonthStart = (d) => new Date(T0 + d * DAY).getUTCDate() === 1;

// ---------- portfolio engine ----------
// want(ins, d, U) -> target weight of the instrument decided at the close of day d (0 = out). monthlyOnly: weights change only at month start.
function run(want, from, to, opts = {}) {
  let cash = 1, U = [], held = new Map(); // ins -> units
  let peak = 1, mdd = 0, turnover = 0, trades = 0, sumInv = 0, days = 0; const tgt = new Map(); const curve = [];
  const px = (ins, d, arr) => { const v = at(ins, arr, d); return v === null ? ins.c[ins.c.length - 1] : v; };
  for (let d = from; d <= to; d++) {
    // trades at the open of day d, decided at the close of d-1
    const rebalance = isMonthStart(d) || d === from; if (rebalance) U = universe(d);
    const eqOpen = () => { let e = cash; for (const [ins, u] of held) e += u * px(ins, d, ins.o); return e; };
    const orders = []; // [ins, targetWeight]
    if (rebalance) { const inU = new Set(U); for (const ins of held.keys()) if (!inU.has(ins)) orders.push([ins, 0]); for (const ins of U) { const w = want(ins, d - 1, U); tgt.set(ins, w); orders.push([ins, w]); } }
    else if (!opts.monthlyOnly) { for (const ins of U) { const w = want(ins, d - 1, U), old = tgt.get(ins) || 0; if ((w > 0) !== (old > 0)) { tgt.set(ins, w); orders.push([ins, w]); } } }
    for (const ins of held.keys()) if (d > ins.d1 && !orders.some((o) => o[0] === ins)) orders.push([ins, 0]); // delisted: sold at the last price
    if (orders.length) { const eq = eqOpen(); orders.sort((a, b) => a[1] - b[1]); for (const [ins, w] of orders) { const p = px(ins, d, ins.o), have = (held.get(ins) || 0) * p, wantVal = d > ins.d1 ? 0 : w * eq; let delta = wantVal - have; if (Math.abs(delta) < 1e-9) continue; if (delta > 0) delta = Math.min(delta, cash / (1 + COST)); if (delta <= 0 && have === 0) continue; cash -= delta + COST * Math.abs(delta); const u = (have + delta) / p; if (u < 1e-12) held.delete(ins); else held.set(ins, u); turnover += Math.abs(delta) / eq; trades++; } }
    let eqC = cash, inv = 0; for (const [ins, u] of held) { const v = u * px(ins, d, ins.c); eqC += v; inv += v; }
    curve.push(eqC); sumInv += inv / eqC; days++; if (eqC > peak) peak = eqC; const dd = eqC / peak - 1; if (dd < mdd) mdd = dd;
  }
  const eq = curve[curve.length - 1], yrs = (to - from + 1) / 365.25, cagr = Math.pow(eq, 1 / yrs) - 1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(cagr / -mdd).toFixed(2), curve: opts.keepCurve ? curve : undefined, turnover_per_year: +(turnover / yrs).toFixed(1), trades_per_year: +(trades / yrs).toFixed(0), avg_invested_pct: +(100 * sumInv / days).toFixed(0) };
}
const slot = (U) => 1 / Math.max(U.length, 1);
const RULES = {
  EW: [(ins, d, U) => slot(U), {}],
  P1: [(ins, d, U) => (btcUp(d) ? slot(U) : 0), {}],
  P2: [(ins, d, U) => (at(ins, ins.don, d) ? slot(U) : 0), {}],
  P3: [(ins, d, U) => (at(ins, ins.a200, d) ? slot(U) : 0), {}],
  P4: [(ins, d, U) => { const r = (x) => { const a = at(x, x.c, d), b = at(x, x.c, d - 90); return a !== null && b !== null ? a / b - 1 : null; }; const ranked = U.map((x) => [x, r(x)]).filter((x) => x[1] !== null && x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]); return ranked.includes(ins) ? 0.1 : 0; }, { monthlyOnly: true }],
  P5: [(ins, d, U) => (btcUp(d) && at(ins, ins.rs, d) ? slot(U) : 0), {}],
};
function btcHold(from, to) { let peak = 0, mdd = 0; const p0 = btc.o[from - btc.d0] * (1 + COST); for (let d = from; d <= to; d++) { const e = btcC(d) / p0; if (e > peak) peak = e; const dd = e / peak - 1; if (dd < mdd) mdd = dd; } const eq = btcC(to) / p0 * (1 - COST), yrs = (to - from + 1) / 365.25, cagr = Math.pow(eq, 1 / yrs) - 1; return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(cagr / -mdd).toFixed(2) }; }
// ---------- accumulation in parts ----------
function dca(mode, from, to) { let cash = 0, paid = 0, peakM = 0, mddM = 0; const held = new Map(); let buys = 0; for (let d = from; d <= to; d++) { if (isMonthStart(d) || d === from) { paid += 100; cash += 100; const ok = mode === 'D1' || (mode === 'D2' && btcDD[d - 1 - btc.d0] <= -0.5) || (mode === 'D3' && btcUp(d - 1)); if (ok && cash > 0) { const U = universe(d); if (U.length) { const each = cash / U.length; for (const ins of U) { const p = at(ins, ins.o, d); if (p === null) continue; held.set(ins, (held.get(ins) || 0) + each * (1 - COST) / p); cash -= each; } buys++; } } } let v = cash; for (const [ins, u] of held) { const p = at(ins, ins.c, d); v += u * (p === null ? ins.c[ins.c.length - 1] : p); } const m = v / paid; if (m > peakM) peakM = m; const dd = m / peakM - 1; if (dd < mddM) mddM = dd; if (d === to) return { paid, value: +v.toFixed(0), multiple: +m.toFixed(2), max_drop_of_multiple_pct: +(mddM * 100).toFixed(1), months_with_purchase: buys, cash_left: +cash.toFixed(0) }; } }

const P = { main: [dIdx('2018-01-01'), dIdx('2026-11-30')], half1: [dIdx('2018-01-01'), dIdx('2021-12-31')], half2: [dIdx('2022-01-01'), dIdx('2026-11-30')] };
const out = { plan: 'PREREGISTRATION_SPEC_PORTFOLIO.md', data_end: data.end, instruments: INS.length, symbols_total: Object.keys(data.symbols).length, cost: COST, results: {}, verdict: {}, dca: {}, universe_sizes: {} };
for (const [k, [fn, opts]] of Object.entries(RULES)) { out.results[k] = {}; for (const [pn, [a, b]] of Object.entries(P)) out.results[k][pn] = run(fn, a, b, opts); }
out.results.BTC = {}; for (const [pn, [a, b]] of Object.entries(P)) out.results.BTC[pn] = btcHold(a, b);
const ew = out.results.EW, bt = out.results.BTC;
for (const k of ['P1', 'P2', 'P3', 'P4', 'P5']) { const r = out.results[k]; const v = { drawdown_smaller_than_EW: r.main.maxdd_pct > ew.main.maxdd_pct, ratio_better_than_EW_and_BTC_main: r.main.ratio > ew.main.ratio && r.main.ratio > bt.main.ratio, ratio_better_than_EW_both_halves: r.half1.ratio > ew.half1.ratio && r.half2.ratio > ew.half2.ratio }; v.passed = Object.values(v).every(Boolean); out.verdict[k] = v; }
for (const m of ['D1', 'D2', 'D3']) out.dca[m] = { '2018-2026': dca(m, P.main[0], P.main[1]), '2022-2026': dca(m, P.half2[0], P.half2[1]) };
for (const y of [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) out.universe_sizes[y] = universe(dIdx(y + '-01-01')).length;
const lastU = universe(dIdx('2026-11-01')); out.universe_2026_11 = lastU.map((x) => x.name);
const dead = new Set(); for (let y = 2018; y <= 2026; y++) for (let m = 1; m <= 12; m++) { const d = dIdx(`${y}-${String(m).padStart(2, '0')}-01`); if (d > P.main[1]) break; for (const ins of universe(d)) if (ins.d1 < P.main[1] - 5) dead.add(ins.name); }
out.ever_in_universe_and_later_gone = [...dead].sort();
// descriptive: year by year (each year started afresh), and the coins P2 holds now
out.per_year = {}; for (let y = 2018; y <= 2026; y++) { const a = dIdx(y + '-01-01'), b = Math.min(dIdx(y + '-12-31'), P.main[1]); out.per_year[y] = { BTC: btcHold(a, b).total_pct, EW: run(RULES.EW[0], a, b).total_pct, P2: run(RULES.P2[0], a, b).total_pct, P2_dd: run(RULES.P2[0], a, b).maxdd_pct }; }
{ const d = P.main[1], U = universe(dIdx('2026-11-01')); out.p2_now = { day: dayIso(d), in_market: U.filter((x) => at(x, x.don, d)).map((x) => x.sym), out_of_market: U.filter((x) => !at(x, x.don, d)).map((x) => x.sym) }; }
// optional dump for later stages (breadth of the basket and daily equity of P2 and EW); does not change any result above
if (process.env.DUMP_SERIES) { const a = dIdx('2018-01-01'), b = P.main[1]; const days = [], breadth = []; let U = []; for (let d = a; d <= b; d++) { if (isMonthStart(d) || d === a) U = universe(d); days.push(dayIso(d)); breadth.push(U.length ? +(U.filter((x) => at(x, x.don, d)).length / U.length).toFixed(4) : 0); } const p2 = run(RULES.P2[0], a, b, { keepCurve: true }).curve, ew = run(RULES.EW[0], a, b, { keepCurve: true }).curve; fs.writeFileSync(process.env.DUMP_SERIES, JSON.stringify({ note: 'breadth[i] = share of the month basket with daily Donchian 20/10 in the market at the close of days[i]; p2, ew = equity at the close of days[i], start 1 on 2018-01-01', days, breadth, p2: p2.map((v) => +v.toFixed(6)), ew: ew.map((v) => +v.toFixed(6)) }) + '\n'); }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
console.log('per year', Object.entries(out.per_year).map(([y, v]) => `${y}: BTC ${v.BTC}% EW ${v.EW}% P2 ${v.P2}% (dd ${v.P2_dd}%)`).join(' | '));
console.log('P2 now in market:', out.p2_now.in_market.join(' ') || 'nothing', '| out:', out.p2_now.out_of_market.length);
if (uniPath) { const u = {}; for (let y = 2018; y <= 2026; y++) for (let m = 1; m <= 12; m++) { const iso = `${y}-${String(m).padStart(2, '0')}-01`, d = dIdx(iso); if (d > P.main[1]) break; u[iso] = universe(d).map((x) => x.name); } fs.writeFileSync(uniPath, JSON.stringify(u) + '\n'); }
const row = (n, r) => '  ' + n.padEnd(5) + ['main', 'half1', 'half2'].map((p) => (r[p].cagr_pct + '%').padStart(8) + (r[p].maxdd_pct + '%').padStart(8) + String(r[p].ratio).padStart(6)).join(' |') + (r.main.trades_per_year !== undefined ? '  trades/yr ' + r.main.trades_per_year + ' invested ' + r.main.avg_invested_pct + '%' : '');
console.log('instruments', INS.length, '| universe sizes', JSON.stringify(out.universe_sizes), '| later gone:', out.ever_in_universe_and_later_gone.length);
console.log('  rule      main: CAGR  maxDD ratio | half1 2018-21         | half2 2022-26');
for (const k of ['BTC', 'EW', 'P1', 'P2', 'P3', 'P4', 'P5']) console.log(row(k, out.results[k]));
console.log('verdict', JSON.stringify(out.verdict)); console.log('dca', JSON.stringify(out.dca));
