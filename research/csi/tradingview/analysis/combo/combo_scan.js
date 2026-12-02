// PREREGISTRATION_COMBINATIONS.md, part B: scan of all single conditions, pairs and triples (1350 combinations),
// long and short, hold 6 and 30 four-hour bars = 5400 rules per coin. Selection on BTC research part only
// (Benjamini-Hochberg, q = 0.05, one-sided p for mean > 0), decision on BTC holdout, ETH and SOL for reference.
// Usage (from research/csi/tradingview): node analysis/combo/combo_scan.js
// Readings of ambiguous points are listed in READINGS below and written to the results file.
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const E = require('../swing_backtest.js');
const BIG = path.join(__dirname, '..', '..', 'exports', 'big');
const OUTDIR = __dirname;
const H4 = 4 * 3600e3, DAY = 864e5;
const COST = 0.003, Q = 0.05, MIN_N = 30;
const RESEARCH_FROM = Date.UTC(2020, 9, 1), HOLDOUT_FROM = Date.UTC(2024, 0, 1), END = Date.UTC(2026, 11, 1);
const HOLDS = [6, 30];
const READINGS = [
  '4h bars: UTC 00/04/08/12/16/20 buckets of the 1h bars; a bucket with fewer than 4 hourly bars is still used (count reported).',
  'C1 "CSI Signal in market" = E3 exposure > 0, i.e. at least one of {1D Donchian 20/10, 4H Supertrend 10/3, 4H Donchian 55/20} in market; days built from the coin\'s 4h bars by UTC day, decided at the 20:00 bar close (as ensemble_backtest.js).',
  'C2 / C4 use the same day mapping (the day counts from the close of its 20:00 bar).',
  'z-scores: (x - mean) / population sd over the 200 bars ending at the current bar (inclusive), TradingView style; undefined (=false) until 200 values exist.',
  'Bar return = close / previous close - 1. Delta = taker buy - taker sell = 2*taker_buy - volume. C9/C10: delta / volume > +0.10 / < -0.10.',
  'CVD change over 6 bars = sum of delta of the last 6 bars (current included). OI change over 6 bars = OI(close t) / OI(close t-6) - 1, OI at close = 5-min snapshot stamped exactly at the close time; a missing snapshot makes the value undefined; z-score requires all 200 values defined.',
  'RSI14 = Wilder RSI (TradingView ta.rsi).',
  'Funding at bar close = last settled rate with time <= close. C13: share of the 180-day window (settlements in (close-180d, close]) that are <= current is <= 10%; C14: share >= current is <= 10% (ties count against, conservative). Needs 180 days of funding history.',
  'ATR% = Wilder ATR14 / close. C18: share of the last 2190 bars (365 days, current included) with ATR% <= current is <= 20%; C19: share >= current is <= 20%. Needs a full year.',
  'C20: bar open time is Saturday or Sunday UTC.',
  'An undefined condition is false. Entry edge requires every condition of the combination to be defined on the previous bar (no artificial edges at warm-up ends or data gaps).',
  'Entry at the open of bar t+1 after a true-now / false-on-previous-bar edge at the close of bar t; exit at the open of bar t+1+hold (bar index). A new signal is taken only if its decision bar t >= the exit bar index of the open trade (the trade must already be closed when the decision is made).',
  'Net return per trade: long = exit/entry - 1 - 0.003 - F; short = 1 - exit/entry - 0.003 + F; F = sum over settlements with time in (entry time, exit time] of rate * price(settlement hour open) / entry price.',
  'Research = entry >= 2020-10-01 and exit <= 2024-01-01 00:00 (no holdout bar used); holdout = entry >= 2024-01-01, exit <= last bar open (2026-11-30). Each part simulated separately (fresh no-overlap state). ETH/SOL full period = entry >= 2020-10-01, one continuous simulation.',
  'Mean net, sample sd (n-1), t = mean / (sd / sqrt n), one-sided p from Student t with n-1 df. BH over all 5400 BTC rules (m = 5400); rules with < 30 research trades get p = 1.',
  'Selected = BH-rejected and research mean > 0. Pass = BTC holdout mean > 0, t > 2, n >= 30.',
];

// ---------------- statistics ----------------
function lgamma(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += c[j] / ++y; return -tmp + Math.log(2.5066282746310005 * ser / x); }
function betacf(a, b, x) { const MAXIT = 300, EPS = 3e-14, FPMIN = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d; for (let m = 1; m <= MAXIT; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break; } return h; }
function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
// P(T > t) for Student t with df degrees of freedom
function tUpper(t, df) { if (!isFinite(t)) return t > 0 ? 0 : 1; const x = df / (df + t * t); const tail = 0.5 * ibeta(df / 2, 0.5, x); return t > 0 ? tail : 1 - tail; }
function summarize(rets) { const n = rets.length; if (n < 2) return { n, mean: n ? rets[0] : null, sd: null, t: null, p: 1 }; let s = 0; for (const r of rets) s += r; const mean = s / n; let v = 0; for (const r of rets) v += (r - mean) ** 2; const sd = Math.sqrt(v / (n - 1)); const t = sd > 0 ? mean / (sd / Math.sqrt(n)) : (mean > 0 ? Infinity : mean < 0 ? -Infinity : 0); return { n, mean, sd, t, p: tUpper(t, n - 1) }; }
function bh(ps, q) { const m = ps.length; const idx = ps.map((p, i) => i).sort((a, b) => ps[a] - ps[b]); let k = 0; for (let r = 1; r <= m; r++) if (ps[idx[r - 1]] <= (r / m) * q) k = r; const rej = new Uint8Array(m); for (let r = 0; r < k; r++) rej[idx[r]] = 1; return { rej, k, threshold: k ? (k / m) * q : 0 }; }
const quant = (arr, qs) => { const a = arr.filter((x) => x !== null && isFinite(x)).sort((x, y) => x - y); if (!a.length) return null; const o = {}; for (const q of qs) o['p' + Math.round(q * 100)] = +a[Math.min(a.length - 1, Math.floor(q * (a.length - 1) + 0.5))].toFixed(5); o.mean = +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(5); o.count = a.length; return o; };
function spearman(x, y) { const rank = (v) => { const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b]); const r = new Array(v.length); let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++; for (let k = i; k <= j; k++) r[idx[k]] = (i + j) / 2; i = j + 1; } return r; }; const rx = rank(x), ry = rank(y); const n = x.length; const mx = rx.reduce((s, a) => s + a, 0) / n, my = ry.reduce((s, a) => s + a, 0) / n; let num = 0, dx = 0, dy = 0; for (let i = 0; i < n; i++) { num += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; } return num / Math.sqrt(dx * dy); }

// ---------------- data ----------------
function load1h(sym) { const txt = zlib.gunzipSync(fs.readFileSync(path.join(BIG, `${sym}usdt_binance_perp_1h_20261130.csv.gz`))).toString('utf8'); const rows = []; for (const l of txt.split('\n').slice(1)) { if (!l) continue; const r = l.split(','); rows.push([+r[0], +r[1], +r[2], +r[3], +r[4], +r[5], +r[6]]); } rows.sort((a, b) => a[0] - b[0]); return rows; }
function loadFunding(sym) { const out = []; for (const l of fs.readFileSync(path.join(BIG, `${sym}usdt_binance_perp_funding_20261130.csv`), 'utf8').split('\n').slice(1)) { if (!l) continue; const r = l.split(','); out.push({ ms: Math.round(+r[0] / 60000) * 60000, rate: +r[1] }); } out.sort((a, b) => a.ms - b.ms); return out; }
function loadOI(sym) { const f = sym === 'btc' ? path.join(BIG, 'btcusdt_perp_metrics_5m_vision.csv') : path.join(BIG, 'combo', `${sym}usdt_perp_metrics_5m_vision.csv`); const m = new Map(); if (!fs.existsSync(f)) return { map: m, file: null }; for (const l of fs.readFileSync(f, 'utf8').split('\n').slice(1)) { if (!l) continue; const r = l.split(','); const v = +r[1]; if (isFinite(v) && v > 0) m.set(+r[0], v); } return { map: m, file: f }; }
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';

function build(sym) {
  const h1 = load1h(sym); const hourOpen = new Map(); for (const r of h1) hourOpen.set(r[0], r[1]);
  const b = []; let incomplete = 0;
  for (const r of h1) { const k = Math.floor(r[0] / H4) * H4; let x = b[b.length - 1]; if (!x || x.ms !== k) { x = { ms: k, open: r[1], high: r[2], low: r[3], close: r[4], vol: 0, tbv: 0, cnt: 0 }; b.push(x); } x.high = Math.max(x.high, r[2]); x.low = Math.min(x.low, r[3]); x.close = r[4]; x.vol += r[5]; x.tbv += r[6]; x.cnt++; }
  for (const x of b) if (x.cnt < 4) incomplete++;
  let gaps = 0; for (let i = 1; i < b.length; i++) if (b[i].ms - b[i - 1].ms !== H4) gaps++;
  const H = { ms: b.map((x) => x.ms), time: b.map((x) => iso(x.ms)), open: b.map((x) => x.open), high: b.map((x) => x.high), low: b.map((x) => x.low), close: b.map((x) => x.close), vol: b.map((x) => x.vol), tbv: b.map((x) => x.tbv), barDays: 1 / 6 };
  return { H, hourOpen, incomplete, gaps, funding: loadFunding(sym), oi: loadOI(sym) };
}

// ---------------- conditions ----------------
function rollZ(x, n) { const N = x.length; const z = new Float64Array(N).fill(NaN); for (let i = n - 1; i < N; i++) { let s = 0, ok = true; for (let k = i - n + 1; k <= i; k++) { if (!isFinite(x[k])) { ok = false; break; } s += x[k]; } if (!ok) continue; const m = s / n; let v = 0; for (let k = i - n + 1; k <= i; k++) v += (x[k] - m) ** 2; const sd = Math.sqrt(v / n); if (sd > 0) z[i] = (x[i] - m) / sd; } return z; }
function rsiWilder(c, n) { const N = c.length; const o = new Float64Array(N).fill(NaN); let ag = 0, al = 0; for (let i = 1; i < N; i++) { const d = c[i] - c[i - 1], g = Math.max(d, 0), l = Math.max(-d, 0); if (i <= n) { ag += g; al += l; if (i === n) { ag /= n; al /= n; o[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } } else { ag = (ag * (n - 1) + g) / n; al = (al * (n - 1) + l) / n; o[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); } } return o; }

function conditions(D0) {
  const { H, funding, oi } = D0; const N = H.close.length;
  const val = []; const def = []; const mk = () => [new Uint8Array(N), new Uint8Array(N)];
  // days by UTC from the 4h bars; a day is complete at the close of its 20:00 bar
  const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const usedDay = (i) => (H.time[i].slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1);
  const dDon = E.donchian(D, 20, 10), dSma = E.sma(D.close, 200);
  const st = E.supertrend(H, 10, 3), stAtr = E.atrWilder(H.high, H.low, H.close, 10), h55 = E.donchian(H, 55, 20);
  // C1..C4
  { const [v, d] = mk(); for (let i = 0; i < N; i++) { const k = usedDay(i); if (k >= 20 && i >= 55 && stAtr[i] !== null) { d[i] = 1; v[i] = dDon[k] || st[i] || h55[i] ? 1 : 0; } } val.push(v); def.push(d); }
  { const [v, d] = mk(); for (let i = 0; i < N; i++) { const k = usedDay(i); if (k >= 0 && dSma[k] !== null) { d[i] = 1; v[i] = D.close[k] > dSma[k] ? 1 : 0; } } val.push(v); def.push(d); }
  { const [v, d] = mk(); for (let i = 0; i < N; i++) if (stAtr[i] !== null) { d[i] = 1; v[i] = st[i]; } val.push(v); def.push(d); }
  { const [v, d] = mk(); for (let i = 0; i < N; i++) { const k = usedDay(i); if (k >= 20) { d[i] = 1; v[i] = dDon[k]; } } val.push(v); def.push(d); }
  const thr = (z, f) => { const [v, d] = mk(); for (let i = 0; i < N; i++) if (isFinite(z[i])) { d[i] = 1; v[i] = f(z[i]) ? 1 : 0; } val.push(v); def.push(d); };
  // C5, C6 bar return z
  const ret = new Float64Array(N).fill(NaN); for (let i = 1; i < N; i++) ret[i] = H.close[i] / H.close[i - 1] - 1; const zr = rollZ(ret, 200); thr(zr, (z) => z > 1); thr(zr, (z) => z < -1);
  // C7, C8 RSI
  const rsi = rsiWilder(H.close, 14); thr(rsi, (r) => r > 70); thr(rsi, (r) => r < 30);
  // C9, C10 delta share
  const delta = new Float64Array(N), dshare = new Float64Array(N).fill(NaN); for (let i = 0; i < N; i++) { delta[i] = 2 * H.tbv[i] - H.vol[i]; if (H.vol[i] > 0) dshare[i] = delta[i] / H.vol[i]; } thr(dshare, (s) => s > 0.10); thr(dshare, (s) => s < -0.10);
  // C11, C12 CVD change over 6 bars
  const cvd6 = new Float64Array(N).fill(NaN); for (let i = 5; i < N; i++) { let s = 0; for (let k = i - 5; k <= i; k++) s += delta[k]; cvd6[i] = s; } const zc = rollZ(cvd6, 200); thr(zc, (z) => z > 1); thr(zc, (z) => z < -1);
  // C13, C14 funding percentile over 180 days
  { const [v1, d1] = mk(), [v2, d2] = mk(); let j = -1, lo = 0; const f0 = funding.length ? funding[0].ms : Infinity;
    for (let i = 0; i < N; i++) { const c = H.ms[i] + H4; while (j + 1 < funding.length && funding[j + 1].ms <= c) j++; if (j < 0 || f0 > c - 180 * DAY) continue; while (funding[lo].ms <= c - 180 * DAY) lo++; const cur = funding[j].rate; let le = 0, ge = 0; const n = j - lo + 1; for (let k = lo; k <= j; k++) { if (funding[k].rate <= cur) le++; if (funding[k].rate >= cur) ge++; } d1[i] = d2[i] = 1; v1[i] = le / n <= 0.10 ? 1 : 0; v2[i] = ge / n <= 0.10 ? 1 : 0; }
    val.push(v1); def.push(d1); val.push(v2); def.push(d2); }
  // C15, C16 OI change over 6 bars
  const oiC = new Float64Array(N).fill(NaN); for (let i = 0; i < N; i++) { const v = oi.map.get(H.ms[i] + H4); oiC[i] = v === undefined ? NaN : v; } const oi6 = new Float64Array(N).fill(NaN); for (let i = 6; i < N; i++) if (H.ms[i] - H.ms[i - 6] === 6 * H4) oi6[i] = oiC[i] / oiC[i - 6] - 1; const zo = rollZ(oi6, 200); thr(zo, (z) => z > 1); thr(zo, (z) => z < -1);
  // C17 volume z
  const zv = rollZ(Float64Array.from(H.vol), 200); thr(zv, (z) => z > 2);
  // C18, C19 ATR% percentile over a year
  { const atr = E.atrWilder(H.high, H.low, H.close, 14); const ap = new Float64Array(N).fill(NaN); for (let i = 0; i < N; i++) if (atr[i] !== null) ap[i] = atr[i] / H.close[i]; const W = 2190; const [v1, d1] = mk(), [v2, d2] = mk();
    for (let i = 0; i < N; i++) { if (i - W + 1 < 0 || !isFinite(ap[i - W + 1])) continue; const cur = ap[i]; let le = 0, ge = 0; for (let k = i - W + 1; k <= i; k++) { if (ap[k] <= cur) le++; if (ap[k] >= cur) ge++; } d1[i] = d2[i] = 1; v1[i] = le / W <= 0.20 ? 1 : 0; v2[i] = ge / W <= 0.20 ? 1 : 0; }
    val.push(v1); def.push(d1); val.push(v2); def.push(d2); }
  // C20 weekend
  { const [v, d] = mk(); for (let i = 0; i < N; i++) { d[i] = 1; const w = new Date(H.ms[i]).getUTCDay(); v[i] = w === 0 || w === 6 ? 1 : 0; } val.push(v); def.push(d); }
  if (val.length !== 20) throw new Error('conditions ' + val.length);
  return { val, def, e3: (i) => { const k = usedDay(i); return ((k >= 0 ? dDon[k] : 0) + st[i] + h55[i]) / 3; } };
}

// ---------------- trades ----------------
function tradeKit(D0) {
  const { H, funding, hourOpen } = D0; const N = H.close.length;
  // cumulative funding weight: sum of rate * price at settlement, for settlements up to each 4h open
  const fw = funding.map((f) => { let p = hourOpen.get(Math.floor(f.ms / 3600e3) * 3600e3); if (p === undefined) { let k = H.ms.findIndex((m) => m > f.ms) - 1; if (k < 0) k = 0; p = H.close[k]; } return f.rate * p; });
  const cumAt = new Float64Array(N); let j = 0, s = 0; for (let i = 0; i < N; i++) { while (j < funding.length && funding[j].ms <= H.ms[i]) { s += fw[j]; j++; } cumAt[i] = s; }
  return { longNet: (e, x) => H.open[x] / H.open[e] - 1 - COST - (cumAt[x] - cumAt[e]) / H.open[e], fundAt: (e, x) => (cumAt[x] - cumAt[e]) / H.open[e] };
}
// returns list of [entryIdx, exitIdx]
function simulate(sig, def, hold, H, entryFrom, exitTo, entryBefore) {
  const N = sig.length; const out = []; let nextT = 0;
  for (let t = 1; t + 1 < N; t++) {
    if (t < nextT) continue; if (!sig[t] || sig[t - 1] || !def[t - 1]) continue;
    const e = t + 1, x = e + hold; if (H.ms[e] < entryFrom) continue; if (entryBefore !== undefined && H.ms[e] >= entryBefore) break; if (x >= N || H.ms[x] > exitTo) break;
    out.push([e, x]); nextT = x;
  }
  return out;
}

// ---------------- main ----------------
const t0 = Date.now();
const coins = {}; const meta = { readings: READINGS, coins: {} };
for (const sym of ['btc', 'eth', 'sol']) {
  const D0 = build(sym); const C = conditions(D0); const K = tradeKit(D0); coins[sym] = { D0, C, K };
  const H = D0.H; const share = C.val.map((v, c) => { let a = 0, dd = 0; for (let i = 0; i < v.length; i++) if (H.ms[i] >= RESEARCH_FROM) { a += v[i]; dd += C.def[c][i]; } return { true_share_pct: +(100 * a / H.ms.filter((m) => m >= RESEARCH_FROM).length).toFixed(1), defined_share_pct: +(100 * dd / H.ms.filter((m) => m >= RESEARCH_FROM).length).toFixed(1) }; });
  const firstDef = C.def.map((d) => { const i = d.indexOf(1); return i < 0 ? null : H.time[i]; });
  meta.coins[sym] = { bars_4h: H.ms.length, first: H.time[0], last: H.time[H.ms.length - 1], incomplete_4h_bars: D0.incomplete, gaps_between_4h_bars: D0.gaps, funding_settlements: D0.funding.length, oi_snapshots: D0.oi.map.size, oi_file: D0.oi.file, conditions_from_2020_10: Object.fromEntries(share.map((s, c) => ['C' + (c + 1), { ...s, first_defined: firstDef[c] }])) };
}
// combinations
const combos = []; for (let a = 0; a < 20; a++) { combos.push([a]); } for (let a = 0; a < 20; a++) for (let b = a + 1; b < 20; b++) combos.push([a, b]); for (let a = 0; a < 20; a++) for (let b = a + 1; b < 20; b++) for (let c = b + 1; c < 20; c++) combos.push([a, b, c]);
if (combos.length !== 1350) throw new Error('combos');
const name = (cb) => cb.map((c) => 'C' + (c + 1)).join('+');
function comboArrays(C, cb) { const N = C.val[0].length; const v = new Uint8Array(N), d = new Uint8Array(N); for (let i = 0; i < N; i++) { let vv = 1, dd = 1; for (const c of cb) { vv &= C.val[c][i]; dd &= C.def[c][i]; } v[i] = vv & dd; d[i] = dd; } return { v, d }; }
function evalRule(coin, sig, def, hold, dir, from, exitTo, entryBefore) { const { D0, K } = coins[coin]; const tr = simulate(sig, def, hold, D0.H, from, exitTo, entryBefore); const rets = tr.map(([e, x]) => { const l = K.longNet(e, x); return dir === 'long' ? l : (1 - D0.H.open[x] / D0.H.open[e]) - COST + K.fundAt(e, x); }); return summarize(rets); }

const rules = [];
const lastOpen = (c) => coins[c].D0.H.ms[coins[c].D0.H.ms.length - 1];
for (const cb of combos) {
  const A = { btc: comboArrays(coins.btc.C, cb), eth: comboArrays(coins.eth.C, cb), sol: comboArrays(coins.sol.C, cb) };
  for (const hold of HOLDS) for (const dir of ['long', 'short']) {
    const r = { id: `${name(cb)}|${dir}|${hold}`, combo: name(cb), k: cb.length, dir, hold };
    r.res = evalRule('btc', A.btc.v, A.btc.d, hold, dir, RESEARCH_FROM, HOLDOUT_FROM);
    r.hold_btc = evalRule('btc', A.btc.v, A.btc.d, hold, dir, HOLDOUT_FROM, lastOpen('btc'));
    r.eth = evalRule('eth', A.eth.v, A.eth.d, hold, dir, RESEARCH_FROM, lastOpen('eth'));
    r.sol = evalRule('sol', A.sol.v, A.sol.d, hold, dir, RESEARCH_FROM, lastOpen('sol'));
    // reference only: same research/holdout split on ETH and SOL (not used for selection)
    r.eth_res = evalRule('eth', A.eth.v, A.eth.d, hold, dir, RESEARCH_FROM, HOLDOUT_FROM); r.eth_hold = evalRule('eth', A.eth.v, A.eth.d, hold, dir, HOLDOUT_FROM, lastOpen('eth'));
    r.sol_res = evalRule('sol', A.sol.v, A.sol.d, hold, dir, RESEARCH_FROM, HOLDOUT_FROM); r.sol_hold = evalRule('sol', A.sol.v, A.sol.d, hold, dir, HOLDOUT_FROM, lastOpen('sol'));
    rules.push(r);
  }
}
if (rules.length !== 5400) throw new Error('rules ' + rules.length);
// selection on BTC research
const pBTC = rules.map((r) => (r.res.n >= MIN_N ? r.res.p : 1));
const B = bh(pBTC, Q);
const eligible = rules.filter((r) => r.res.n >= MIN_N);
const uncorrected = rules.filter((r, i) => r.res.n >= MIN_N && pBTC[i] < Q && r.res.mean > 0);
const selected = rules.filter((r, i) => B.rej[i] && r.res.mean > 0);
const passH = (s) => s.n >= MIN_N && s.mean > 0 && s.t > 2;
for (const r of rules) { r.selected = selected.includes(r); r.pass = r.selected && passH(r.hold_btc); }
const passed = selected.filter((r) => passH(r.hold_btc));
// how many would "pass" with the same rule on other coins' research parts (reference: scale of chance)
const countSet = (key) => { const ps = rules.map((r) => (r[key].n >= MIN_N ? r[key].p : 1)); const b = bh(ps, Q); return { eligible_n30: rules.filter((r) => r[key].n >= MIN_N).length, uncorrected_p05_mean_pos: rules.filter((r, i) => r[key].n >= MIN_N && ps[i] < Q && r[key].mean > 0).length, bh_q05_mean_pos: rules.filter((r, i) => b.rej[i] && r[key].mean > 0).length }; };
// holdout distribution: selected vs all eligible vs uncorrected set
const hd = (set) => { const h = set.filter((r) => r.hold_btc.n >= MIN_N); return { rules: set.length, with_holdout_n30: h.length, share_holdout_mean_pos_pct: h.length ? +(100 * h.filter((r) => r.hold_btc.mean > 0).length / h.length).toFixed(1) : null, share_pass_pct: h.length ? +(100 * h.filter((r) => passH(r.hold_btc)).length / h.length).toFixed(1) : null, pass_count: h.filter((r) => passH(r.hold_btc)).length, holdout_mean_net: quant(h.map((r) => r.hold_btc.mean), [0.1, 0.25, 0.5, 0.75, 0.9]), holdout_t: quant(h.map((r) => r.hold_btc.t), [0.1, 0.25, 0.5, 0.75, 0.9]) }; };
const groups = {}; for (const dir of ['long', 'short']) for (const hold of HOLDS) { const g = `${dir}_${hold}`; groups[g] = { all_eligible: hd(eligible.filter((r) => r.dir === dir && r.hold === hold)), selected: hd(selected.filter((r) => r.dir === dir && r.hold === hold)), uncorrected: hd(uncorrected.filter((r) => r.dir === dir && r.hold === hold)) }; }
const both = eligible.filter((r) => r.hold_btc.n >= MIN_N && isFinite(r.res.t) && isFinite(r.hold_btc.t));
const r6 = (x) => (x === null || !isFinite(x) ? x : +x.toFixed(6));
const fmt = (s) => ({ n: s.n, mean_net_pct: s.mean === null ? null : +(100 * s.mean).toFixed(3), t: s.t === null ? null : +(+s.t).toFixed(2), p_one_sided: r6(s.p) });
const ruleOut = (r) => ({ id: r.id, combo: r.combo, dir: r.dir, hold_bars: r.hold, btc_research: fmt(r.res), btc_holdout: fmt(r.hold_btc), pass: r.pass, eth_full: fmt(r.eth), sol_full: fmt(r.sol), eth_full_pass_like: passH(r.eth), sol_full_pass_like: passH(r.sol), eth_research: fmt(r.eth_res), eth_holdout: fmt(r.eth_hold), sol_research: fmt(r.sol_res), sol_holdout: fmt(r.sol_hold) });
// E3 check on BTC perp (reference): last value
const out = {
  meta: { ...meta, plan: 'research/csi/tradingview/PREREGISTRATION_COMBINATIONS.md part B', cost_round_trip: COST, q: Q, min_trades: MIN_N, research: '2020-10-01 .. 2023-12-31', holdout: '2024-01-01 .. 2026-11-30', rules_per_coin: rules.length, runtime_s: null },
  counts: {
    btc_rules_total: rules.length, btc_eligible_n30: eligible.length,
    btc_uncorrected_pass_p05_mean_pos: uncorrected.length,
    btc_uncorrected_expected_by_chance_approx: +(eligible.length * Q / 2).toFixed(0) + ' (roughly: 5% one-sided of eligible rules if nothing works, rules are strongly correlated)',
    btc_bh_rejections: B.k, btc_bh_p_threshold: B.threshold, btc_selected: selected.length,
    btc_selected_passed_holdout: passed.length,
    btc_uncorrected_set_passed_holdout: uncorrected.filter((r) => passH(r.hold_btc)).length,
    btc_all_eligible_passed_holdout_criteria: eligible.filter((r) => passH(r.hold_btc)).length,
    reference_other_coins_research_part: { eth: countSet('eth_res'), sol: countSet('sol_res') },
  },
  holdout_distribution: groups,
  research_vs_holdout_t_spearman_all_eligible: { n: both.length, rho: +spearman(both.map((r) => r.res.t), both.map((r) => r.hold_btc.t)).toFixed(3), by_group: Object.fromEntries(['long', 'short'].flatMap((d) => HOLDS.map((h) => { const s = both.filter((r) => r.dir === d && r.hold === h); return [`${d}_${h}`, { n: s.length, rho: s.length > 2 ? +spearman(s.map((r) => r.res.t), s.map((r) => r.hold_btc.t)).toFixed(3) : null }]; }))) },
  selected: selected.sort((a, b) => a.res.p - b.res.p).map(ruleOut),
  passed: passed.map(ruleOut),
  top20_btc_research_by_t: eligible.slice().sort((a, b) => b.res.t - a.res.t).slice(0, 20).map(ruleOut),
  top20_btc_holdout_by_t_any_rule: rules.filter((r) => r.hold_btc.n >= MIN_N).sort((a, b) => b.hold_btc.t - a.hold_btc.t).slice(0, 20).map(ruleOut),
};
out.meta.runtime_s = +((Date.now() - t0) / 1000).toFixed(1);
fs.writeFileSync(path.join(OUTDIR, 'results_combo_scan.json'), JSON.stringify(out, null, 1) + '\n');
// full table
const hdr = 'id,combo,dir,hold,btc_res_n,btc_res_mean,btc_res_t,btc_res_p,bh_selected,btc_hold_n,btc_hold_mean,btc_hold_t,pass,eth_full_n,eth_full_mean,eth_full_t,sol_full_n,sol_full_mean,sol_full_t';
const f = (x) => (x === null || x === undefined || !isFinite(x) ? '' : (+x).toPrecision(6));
fs.writeFileSync(path.join(OUTDIR, 'combo_rules_all.csv'), hdr + '\n' + rules.map((r) => [r.id, r.combo, r.dir, r.hold, r.res.n, f(r.res.mean), f(r.res.t), f(r.res.p), r.selected ? 1 : 0, r.hold_btc.n, f(r.hold_btc.mean), f(r.hold_btc.t), r.pass ? 1 : 0, r.eth.n, f(r.eth.mean), f(r.eth.t), r.sol.n, f(r.sol.mean), f(r.sol.t)].join(',')).join('\n') + '\n');
console.log(JSON.stringify(out.counts, null, 1));
console.log('holdout distribution', JSON.stringify(out.holdout_distribution, null, 1));
console.log('spearman', JSON.stringify(out.research_vs_holdout_t_spearman_all_eligible));
console.log('selected', out.selected.length, 'passed', out.passed.length, 'runtime', out.meta.runtime_s, 's');
for (const r of out.selected.slice(0, 40)) console.log(r.id, JSON.stringify(r.btc_research), JSON.stringify(r.btc_holdout), 'ETH', JSON.stringify(r.eth_full), 'SOL', JSON.stringify(r.sol_full));
