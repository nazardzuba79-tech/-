// Parts A and B of PREREGISTRATION_SPEC_PORTFOLIO.md: shorts on the three trend rules (4h) and intraday long/short rules (1h, 15m).
// Usage: node spec_backtest.js <dir with *_binance_perp_{1h,15m}_*.csv.gz and *_funding_*.csv> <out.json>
// Position p in [-1, 1] decided at the close of bar t, held from open t+1 to open t+2. Cost per unit of |change|.
// Funding of the perpetual contract is charged on the position at every funding time inside the holding interval.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const [dir, outPath] = process.argv.slice(2);
const ASSETS = ['btcusdt', 'ethusdt', 'solusdt'];
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1;

function loadGz(f) { const L = zlib.gunzipSync(fs.readFileSync(f)).toString().trim().split('\n').slice(1); const n = L.length; const S = { ms: new Float64Array(n), open: new Float64Array(n), high: new Float64Array(n), low: new Float64Array(n), close: new Float64Array(n) }; for (let i = 0; i < n; i++) { const r = L[i].split(','); S.ms[i] = +r[0]; S.open[i] = +r[1]; S.high[i] = +r[2]; S.low[i] = +r[3]; S.close[i] = +r[4]; } return S; }
function loadFunding(f) { return fs.readFileSync(f, 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1]]; }); }
function aggregate(S, step) { const o = { ms: [], open: [], high: [], low: [], close: [] }; let cur = -1; for (let i = 0; i < S.ms.length; i++) { const b = Math.floor(S.ms[i] / step) * step; if (b !== cur) { cur = b; o.ms.push(b); o.open.push(S.open[i]); o.high.push(S.high[i]); o.low.push(S.low[i]); o.close.push(S.close[i]); } else { const k = o.ms.length - 1; if (S.high[i] > o.high[k]) o.high[k] = S.high[i]; if (S.low[i] < o.low[k]) o.low[k] = S.low[i]; o.close[k] = S.close[i]; } } return o; }
const find = (re) => { const f = fs.readdirSync(dir).find((x) => re.test(x)); if (!f) throw new Error('no file ' + re); return path.join(dir, f); };

// ---------- indicators ----------
function atrWilder(S, n) { const N = S.close.length, o = new Array(N).fill(null); let s = 0; for (let i = 0; i < N; i++) { const tr = i === 0 ? S.high[i] - S.low[i] : Math.max(S.high[i] - S.low[i], Math.abs(S.high[i] - S.close[i - 1]), Math.abs(S.low[i] - S.close[i - 1])); if (i < n) { s += tr; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr) / n; } return o; }
// returns +1 (up), -1 (down), 0 (not ready); starts in the down state like TradingView
function supertrendDir(S, n, mult) { const N = S.close.length, atr = atrWilder(S, n), d = new Array(N).fill(0); let fu = null, fl = null, up = false; for (let i = 0; i < N; i++) { if (atr[i] === null) continue; const mid = (S.high[i] + S.low[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i]; if (fu === null) { fu = bu; fl = bl; up = false; } else { const nfu = bu < fu || S.close[i - 1] > fu ? bu : fu, nfl = bl > fl || S.close[i - 1] < fl ? bl : fl; up = up ? !(S.close[i] < nfl) : S.close[i] > nfu; fu = nfu; fl = nfl; } d[i] = up ? 1 : -1; } return d; }
// rolling max of high / min of low over the previous n bars (excluding the current one), O(N) with deques
function prevExt(a, n, isMax) { const N = a.length, o = new Array(N).fill(null), dq = []; for (let i = 0; i < N; i++) { if (i >= n) o[i] = a[dq[0]]; while (dq.length && (isMax ? a[dq[dq.length - 1]] <= a[i] : a[dq[dq.length - 1]] >= a[i])) dq.pop(); dq.push(i); if (dq[0] <= i - n) dq.shift(); } return o; }
function donchLong(S, nIn, nOut) { const hh = prevExt(S.high, nIn, true), ll = prevExt(S.low, nOut, false), N = S.close.length, p = new Array(N).fill(0); let on = 0; for (let i = 0; i < N; i++) { if (hh[i] !== null && ll[i] !== null) { if (!on && S.close[i] > hh[i]) on = 1; else if (on && S.close[i] < ll[i]) on = 0; } p[i] = on; } return p; }
function donchShort(S, nIn, nOut) { const ll = prevExt(S.low, nIn, false), hh = prevExt(S.high, nOut, true), N = S.close.length, p = new Array(N).fill(0); let on = 0; for (let i = 0; i < N; i++) { if (hh[i] !== null && ll[i] !== null) { if (!on && S.close[i] < ll[i]) on = 1; else if (on && S.close[i] > hh[i]) on = 0; } p[i] = on; } return p; }
function sma(a, n) { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function rsiWilder(c, n) { const o = new Array(c.length).fill(null); let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = d > 0 ? d : 0, dn = d < 0 ? -d : 0; if (i <= n) { g += u; l += dn; if (i === n) { g /= n; l /= n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } else { g = (g * (n - 1) + u) / n; l = (l * (n - 1) + dn) / n; o[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } } return o; }

// ---------- simulation ----------
function sim(S, pos, fromMs, toMs, cost, funding) {
  const N = S.ms.length; let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0, turnover = 0, fi = 0, first = -1, last = -1, sumAbs = 0, bars = 0, fundPaid = 0;
  while (fi < funding.length && funding[fi][0] <= fromMs) fi++;
  for (let t = 0; t + 2 < N; t++) {
    if (S.ms[t] < fromMs) continue; if (S.ms[t] > toMs) break; if (first < 0) first = t; last = t;
    const e = pos[t];
    if (Math.abs(e - prev) > 1e-12) { eq *= 1 - cost * Math.abs(e - prev); turnover += Math.abs(e - prev); changes++; prev = e; }
    eq *= 1 + e * (S.open[t + 2] / S.open[t + 1] - 1);
    while (fi < funding.length && funding[fi][0] <= S.ms[t + 2]) { if (funding[fi][0] > S.ms[t + 1]) { eq *= 1 - e * funding[fi][1]; fundPaid += e * funding[fi][1]; } fi++; }
    sumAbs += Math.abs(e); bars++; if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  eq *= 1 - cost * Math.abs(prev);
  const yrs = (S.ms[last] - S.ms[first]) / (365.25 * DAY); const cagr = eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : -1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(mdd < 0 ? cagr / -mdd : 0).toFixed(2), changes_per_year: +(changes / yrs).toFixed(0), turnover_per_year: +(turnover / yrs).toFixed(1), avg_abs_exposure_pct: +(100 * sumAbs / Math.max(1, bars)).toFixed(0), funding_paid_pct: +(fundPaid * 100).toFixed(1) };
}
function evalRule(S, pos, from, to, funding) { const mid = from + Math.floor((to - from) / 2); const r = {}; for (const [cn, c] of [['c15', 0.0015], ['c05', 0.0005]]) r[cn] = { main: sim(S, pos, from, to, c, funding), half1: sim(S, pos, from, mid, c, funding), half2: sim(S, pos, mid + 1, to, c, funding) }; return r; }

const out = { plan: 'PREREGISTRATION_SPEC_PORTFOLIO.md', cost_main: 0.0015, cost_reference: 0.0005, assets: {}, verdict: {} };
for (const a of ASSETS) {
  const S1 = loadGz(find(new RegExp('^' + a + '_binance_perp_1h_.*\\.csv\\.gz$'))), S15 = loadGz(find(new RegExp('^' + a + '_binance_perp_15m_.*\\.csv\\.gz$'))), F = loadFunding(find(new RegExp('^' + a + '_binance_perp_funding_.*\\.csv$')));
  const S4 = aggregate(S1, H4), SD = aggregate(S1, DAY);
  const from = S1.ms[0] + 210 * DAY, to = S1.ms[S1.ms.length - 1];
  // --- daily things mapped to 4h bars: a day is known at the close of its 20:00 bar
  const dIdx = new Map(SD.ms.map((m, i) => [m, i]));
  const dL = donchLong(SD, 20, 10), dS = donchShort(SD, 20, 10), s200 = sma(SD.close, 200);
  const dayAt4 = (i) => { const d = Math.floor(S4.ms[i] / DAY) * DAY; const k = dIdx.get(d); return (S4.ms[i] - d) === 20 * H1 ? k : k - 1; };
  const N4 = S4.ms.length, st4 = supertrendDir(S4, 10, 3), l4 = donchLong(S4, 55, 20), s4 = donchShort(S4, 55, 20);
  const L = new Array(N4), A1 = new Array(N4), A2 = new Array(N4), A3 = new Array(N4), hold4 = new Array(N4).fill(1);
  for (let i = 0; i < N4; i++) { const k = dayAt4(i); const c1 = k >= 0 ? dL[k] : 0, s1 = k >= 0 ? dS[k] : 0; const above = k >= 0 && s200[k] !== null && SD.close[k] > s200[k] ? 1 : 0, below = k >= 0 && s200[k] !== null && SD.close[k] < s200[k] ? 1 : 0; const lv = c1 + (st4[i] === 1 ? 1 : 0) + l4[i], sv = s1 + (st4[i] === -1 ? 1 : 0) + s4[i]; L[i] = lv / 3; A1[i] = (lv - sv) / 3; A2[i] = (lv - below * sv) / 3; A3[i] = (above * lv - below * sv) / 3; }
  // --- 1h rules
  const N1 = S1.ms.length, b1L = donchLong(S1, 55, 20), b1S = donchShort(S1, 55, 20), B1 = b1L.map((v, i) => v - b1S[i]), B2 = supertrendDir(S1, 10, 3);
  const b3L = donchLong(S15, 96, 32), b3S = donchShort(S15, 96, 32), B3 = b3L.map((v, i) => v - b3S[i]);
  // B4: yesterday's range breakout in the direction of the 4h Supertrend
  const i4 = new Map(S4.ms.map((m, i) => [m, i])); const B4 = new Array(N1).fill(0); { let pos = 0, lu = false, su = false, curDay = -1, dOpen = 0; for (let t = 0; t < N1; t++) { const d = Math.floor(S1.ms[t] / DAY) * DAY; if (d !== curDay) { curDay = d; dOpen = S1.open[t]; lu = false; su = false; } const y = dIdx.get(d) - 1; const ct = S1.ms[t] + H1; const k4 = i4.get(Math.floor((ct - H4) / H4) * H4); const st = k4 !== undefined ? st4[k4] : 0; const c = S1.close[t]; if (pos === 1 && c < dOpen) pos = 0; else if (pos === -1 && c > dOpen) pos = 0; if (pos === 0 && y >= 0) { if (!lu && c > SD.high[y] && st === 1) { pos = 1; lu = true; } else if (!su && c < SD.low[y] && st === -1) { pos = -1; su = true; } } if (S1.ms[t] - d === 23 * H1) pos = 0; B4[t] = pos; } }
  // B5: RSI(2) pullback in the direction of the 200-hour mean
  const rsi = rsiWilder(S1.close, 2), m200 = sma(S1.close, 200); const B5 = new Array(N1).fill(0); { let pos = 0; for (let t = 0; t < N1; t++) { if (rsi[t] === null || m200[t] === null) continue; if (pos === 1 && rsi[t] > 70) pos = 0; else if (pos === -1 && rsi[t] < 30) pos = 0; if (pos === 0) { if (rsi[t] < 10 && S1.close[t] > m200[t]) pos = 1; else if (rsi[t] > 90 && S1.close[t] < m200[t]) pos = -1; } B5[t] = pos; } }
  const R = { hold: evalRule(S4, hold4, from, to, F), L: evalRule(S4, L, from, to, F), A1: evalRule(S4, A1, from, to, F), A2: evalRule(S4, A2, from, to, F), A3: evalRule(S4, A3, from, to, F), B1: evalRule(S1, B1, from, to, F), B2: evalRule(S1, B2, from, to, F), B3: evalRule(S15, B3, from, to, F), B4: evalRule(S1, B4, from, to, F), B5: evalRule(S1, B5, from, to, F) };
  out.assets[a] = { first_bar: new Date(S1.ms[0]).toISOString(), eval_from: new Date(from).toISOString(), eval_to: new Date(to).toISOString(), bars_1h: N1, bars_15m: S15.ms.length, funding_rows: F.length, results: R, now: { L: L[N4 - 1], A1: A1[N4 - 1], A2: A2[N4 - 1], A3: A3[N4 - 1] } };
}
const btc = out.assets.btcusdt.results, others = ['ethusdt', 'solusdt'];
for (const k of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'B5']) {
  const r = btc[k].c15, l = btc.L.c15, h = btc.hold.c15; const isA = k[0] === 'A';
  const v = { ratio_better_than_L_main: r.main.ratio > l.main.ratio, ratio_better_than_L_both_halves: r.half1.ratio > l.half1.ratio && r.half2.ratio > l.half2.ratio, repeats_on_other_asset: others.some((o) => out.assets[o].results[k].c15.main.ratio > out.assets[o].results.L.c15.main.ratio) };
  if (isA) v.drawdown_smaller_than_hold = r.main.maxdd_pct > h.main.maxdd_pct; else v.positive_in_both_halves = r.half1.total_pct > 0 && r.half2.total_pct > 0;
  v.passed = Object.values(v).every(Boolean); out.verdict[k] = v;
}
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const row = (n, s) => '  ' + n.padEnd(6) + (s.main.cagr_pct + '%').padStart(8) + (s.main.maxdd_pct + '%').padStart(8) + String(s.main.ratio).padStart(7) + ('' + s.main.changes_per_year).padStart(7) + '  h1 ' + (s.half1.total_pct + '%').padStart(9) + ' r' + String(s.half1.ratio).padStart(6) + '  h2 ' + (s.half2.total_pct + '%').padStart(8) + ' r' + String(s.half2.ratio).padStart(6) + '  fund ' + s.main.funding_paid_pct + '%';
for (const a of ASSETS) { console.log('== ' + a, out.assets[a].eval_from.slice(0, 10), '..', out.assets[a].eval_to.slice(0, 10), '| rule  CAGR  maxDD  ratio chg/yr | cost 0.15%'); for (const k of Object.keys(out.assets[a].results)) console.log(row(k, out.assets[a].results[k].c15)); console.log('   -- cost 0.05% (reference)'); for (const k of ['B1', 'B2', 'B3', 'B4', 'B5', 'A1']) console.log(row(k, out.assets[a].results[k].c05)); }
console.log('verdict', JSON.stringify(out.verdict));
