'use strict';
// Builder B: trend + delta-entry grid search, implemented from PREREGISTRATION_TREND_DELTA_SEARCH.md only.
// Usage: node analysis/trend_delta/grid_B.js exports/big analysis/trend_delta
// Plain Node, no npm packages. Deterministic (fixed seeds, canonical order, sums in ascending row order).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const BIG = process.argv[2] || 'exports/big';
const OUT = process.argv[3] || 'analysis/trend_delta';
const T_START = Date.now();
const PLAN = 'PREREGISTRATION_TREND_DELTA_SEARCH.md';
const log = (...a) => console.log(`[${((Date.now() - T_START) / 1000).toFixed(1)}s]`, ...a);

// ---------------- constants (section 2) ----------------
const MS = {
  simBtcEth: 1598918400000,
  simSol: 1619827200000,
  oiEthSol: 1638316800000,
  y2024: 1704067200000,
  y2025: 1735689600000,
  y2026: 1767225600000,
  end: 1796083200000,
};
const TF_MS = { '15m': 900000, '1h': 3600000 };
const H4 = 14400000, D1 = 86400000;
const COSTS = [0.0015, 0.0005, 0];

// ---------------- I/O ----------------
const inputs = [];
function readCsv(rel, cols) {
  const p = path.join(BIG, rel);
  const buf = fs.readFileSync(p);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const txt = p.endsWith('.gz') ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  const lines = txt.split('\n');
  const header = lines[0].trim().split(',');
  const idx = cols.map((c) => { const k = header.indexOf(c); if (k < 0) throw new Error(`${rel}: missing column ${c}`); return k; });
  const rows = [];
  for (let r = 1; r < lines.length; r++) { const s = lines[r].trim(); if (s) rows.push(s); }
  const out = {}; for (const c of cols) out[c] = new Float64Array(rows.length);
  for (let r = 0; r < rows.length; r++) { const f = rows[r].split(','); for (let k = 0; k < cols.length; k++) out[cols[k]][r] = Number(f[idx[k]]); }
  out.n = rows.length;
  inputs.push({ path: path.posix.join('exports/big', rel), bytes: buf.length, sha256: sha, rows: rows.length, first_ms: out.ms[0], last_ms: out.ms[rows.length - 1] });
  return out;
}

// ---------------- helpers ----------------
function atrWilder(h, l, c, n) {
  const N = c.length; const o = new Array(N).fill(null); let s = 0;
  for (let i = 0; i < N; i++) {
    const tr = i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    if (i < n) { s += tr; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr) / n;
  }
  return o;
}
function donchian(h, l, c, nIn, nOut) {
  const N = c.length; const pos = new Uint8Array(N); let on = 0;
  for (let i = 0; i < N; i++) {
    if (i >= nIn) {
      if (!on) { let m = -Infinity; for (let k = i - nIn; k < i; k++) if (h[k] > m) m = h[k]; if (c[i] > m) on = 1; }
      else { let m = Infinity; for (let k = i - nOut; k < i; k++) if (l[k] < m) m = l[k]; if (c[i] < m) on = 0; }
    }
    pos[i] = on;
  }
  return pos;
}
function supertrend(h, l, c, n, mult) {
  const N = c.length; const atr = atrWilder(h, l, c, n); const pos = new Uint8Array(N);
  let fu = null, fl = null, up = null;
  for (let i = 0; i < N; i++) {
    if (atr[i] === null) continue;
    const mid = (h[i] + l[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i];
    if (fu === null) { fu = bu; fl = bl; up = false; }
    else {
      const nfu = bu < fu || c[i - 1] > fu ? bu : fu;
      const nfl = bl > fl || c[i - 1] < fl ? bl : fl;
      if (up) up = !(c[i] < nfl); else up = c[i] > nfu;
      fu = nfu; fl = nfl;
    }
    pos[i] = up ? 1 : 0;
  }
  return pos;
}
function buildHTF(H, period) {
  const key = [], o = [], h = [], l = [], c = [];
  let last = null;
  for (let r = 0; r < H.n; r++) {
    const k = Math.floor(H.ms[r] / period) * period;
    if (k !== last) { key.push(k); o.push(H.open[r]); h.push(H.high[r]); l.push(H.low[r]); c.push(H.close[r]); last = k; }
    else { const j = key.length - 1; if (H.high[r] > h[j]) h[j] = H.high[r]; if (H.low[r] < l[j]) l[j] = H.low[r]; c[j] = H.close[r]; }
  }
  return { key, close_ms: key.map((k) => k + period), o, h, l, c, n: key.length };
}
function lowerBound(arr, v, lo = 0, hi = arr.length) { while (lo < hi) { const m = (lo + hi) >>> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
function upperBound(arr, v, lo = 0, hi = arr.length) { while (lo < hi) { const m = (lo + hi) >>> 1; if (arr[m] <= v) lo = m + 1; else hi = m; } return lo; }

// ---------------- Student t p-value (one-sided, H1: mean > 0) ----------------
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgamma(x) { if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x); x -= 1; let a = LG[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) a += LG[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a); }
function betacf(a, b, x) {
  const MAXIT = 1000, EPS = 1e-15, FPMIN = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
function pOneSided(t, df) { if (t === null) return 1; const x = df / (df + t * t); const tail = 0.5 * ibeta(df / 2, 0.5, x); return t > 0 ? tail : 1 - tail; }

// ---------------- variants (section 7) ----------------
const TRIGGERS = [];
TRIGGERS.push({ name: 'F0a', family: 'F0a', params: {} });
TRIGGERS.push({ name: 'F0b', family: 'F0b', params: {} });
['a', 'b', 'c'].forEach((s, k) => TRIGGERS.push({ name: 'F1' + s, family: 'F1', params: { theta: [0.10, 0.20, 0.30][k] } }));
[[50, 1.5], [50, 2.5], [200, 1.5], [200, 2.5]].forEach(([W, z], k) => TRIGGERS.push({ name: 'F2' + 'abcd'[k], family: 'F2', params: { W, z } }));
[[3, 0.05], [3, 0.15], [6, 0.05], [6, 0.15]].forEach(([P, th], k) => TRIGGERS.push({ name: 'F3' + 'abcd'[k], family: 'F3', params: { P, theta: th } }));
[10, 20, 50].forEach((L, k) => TRIGGERS.push({ name: 'F4' + 'abc'[k], family: 'F4', params: { L } }));
[3, 5].forEach((kk, k) => TRIGGERS.push({ name: 'F5' + 'ab'[k], family: 'F5', params: { k: kk } }));
[[12, 0.05], [12, 0.10], [48, 0.05], [48, 0.10]].forEach(([L, th], k) => TRIGGERS.push({ name: 'F6' + 'abcd'[k], family: 'F6', params: { L, theta: th } }));
[20, 50, 100].forEach((L, k) => TRIGGERS.push({ name: 'F7' + 'abc'[k], family: 'F7', params: { L } }));
[[4, 1], [4, 2], [16, 1], [16, 2]].forEach(([L, z], k) => TRIGGERS.push({ name: 'F8' + 'abcd'[k], family: 'F8', params: { L, z } }));
[[4, 1], [4, 2], [16, 1], [16, 2]].forEach(([L, z], k) => TRIGGERS.push({ name: 'F9' + 'abcd'[k], family: 'F9', params: { L, z } }));
[[2, 0.05], [2, 0.20], [3, 0.05], [3, 0.20]].forEach(([m, th], k) => TRIGGERS.push({ name: 'F10' + 'abcd'[k], family: 'F10', params: { m, theta: th } }));
[3, 5, 7].forEach((N, k) => TRIGGERS.push({ name: 'F11' + 'abc'[k], family: 'F11', params: { N } }));
const DELTA_TRIGGERS = TRIGGERS.filter((t) => t.family !== 'F0a' && t.family !== 'F0b');
if (TRIGGERS.length !== 40 || DELTA_TRIGGERS.length !== 38) throw new Error('trigger count');

const VARIANTS = [];
for (const tf of ['15m', '1h']) for (const dir of ['L', 'S']) for (const trg of TRIGGERS) {
  const gates = trg.name === 'F0b' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
  for (const g of gates) for (let x = 1; x <= 7; x++) {
    if (x === 7 && g === 0) continue;
    VARIANTS.push({ idx: VARIANTS.length + 1, id: `${tf}_${dir}_G${g}_${trg.name}_X${x}`, tf, dir, gate: g, family: trg.family, trigger: trg.name, params: trg.params, exit: x, isDelta: trg.family !== 'F0a' && trg.family !== 'F0b' });
  }
}
const m = VARIANTS.length;
if (m !== 6536) throw new Error('variant count ' + m);
if (VARIANTS.filter((v) => v.isDelta).length !== 6232) throw new Error('delta variant count');
const vIndexById = new Map(VARIANTS.map((v, k) => [v.id, k]));

// ---------------- per-coin context ----------------
function loadCoin(coin) {
  const bars = {};
  for (const tf of ['15m', '1h']) bars[tf] = readCsv(`${coin}usdt_binance_perp_${tf}_20261130.csv.gz`, ['ms', 'open', 'high', 'low', 'close', 'volume', 'taker_buy_volume']);
  const fund = readCsv(`${coin}usdt_binance_perp_funding_20261130.csv`, ['ms', 'rate']);
  const fms = new Float64Array(fund.n); for (let k = 0; k < fund.n; k++) fms[k] = Math.round(fund.ms[k] / 60000) * 60000;
  for (let k = 1; k < fund.n; k++) if (fms[k] < fms[k - 1]) throw new Error('funding not sorted ' + coin);
  const oiRaw = readCsv(`${coin}usdt_perp_metrics_5m_vision.csv`, ['ms', 'open_interest']);
  // OI cleaning (section 1)
  const oms = [], ov = []; let dropped0 = 0, droppedWin = 0, droppedLate = 0;
  for (let k = 0; k < oiRaw.n; k++) {
    const t = oiRaw.ms[k], v = oiRaw.open_interest[k];
    if (!(v > 0)) { dropped0++; continue; }
    if (coin === 'btc' && t >= 1621660500000 && t <= 1621661700000) { droppedWin++; continue; }
    if (coin === 'eth' && t >= 1792061700000 && t <= 1792068300000) { droppedWin++; continue; }
    if (coin === 'btc' && t > 1796083200000) { droppedLate++; continue; }
    oms.push(t); ov.push(v);
  }
  for (let k = 1; k < oms.length; k++) if (oms[k] <= oms[k - 1]) throw new Error('OI not sorted ' + coin);
  const H = bars['1h'];
  const h4 = buildHTF(H, H4), d1 = buildHTF(H, D1);
  const Dst = donchian(d1.h, d1.l, d1.c, 20, 10);
  const Cst = donchian(h4.h, h4.l, h4.c, 55, 20);
  const Sst = supertrend(h4.h, h4.l, h4.c, 10, 3);
  const sma200 = new Array(d1.n).fill(null);
  for (let i = 199; i < d1.n; i++) { let s = 0; for (let k = i - 199; k <= i; k++) s += d1.c[k]; sma200[i] = s / 200; }
  return { coin, bars, fms, frate: fund.rate, oms: Float64Array.from(oms), ov: Float64Array.from(ov), h4, d1, Dst, Cst, Sst, sma200, oiClean: { dropped_nonpositive: dropped0, dropped_windows: droppedWin, dropped_after_end: droppedLate, kept: oms.length } };
}

function buildTf(C, tf) {
  const B = C.bars[tf]; const N = B.n; const TF = TF_MS[tf];
  const o = B.open, h = B.high, l = B.low, c = B.close, v = B.volume, tb = B.taker_buy_volume, ms = B.ms;
  for (let i = 1; i < N; i++) if (ms[i] - ms[i - 1] !== TF) throw new Error(`gap ${C.coin} ${tf} row ${i}`);
  // ---- gates (section 3) ----
  const kArr = new Int8Array(N), g4L = new Uint8Array(N), g4S = new Uint8Array(N);
  let p4 = -1, pd = -1;
  for (let i = 0; i < N; i++) {
    const Ci = ms[i] + TF;
    while (p4 + 1 < C.h4.n && C.h4.close_ms[p4 + 1] <= Ci) p4++;
    while (pd + 1 < C.d1.n && C.d1.close_ms[pd + 1] <= Ci) pd++;
    const D = pd >= 0 ? C.Dst[pd] : 0, S = p4 >= 0 ? C.Sst[p4] : 0, Cc = p4 >= 0 ? C.Cst[p4] : 0;
    kArr[i] = D + S + Cc;
    if (pd >= 0 && C.sma200[pd] !== null) { g4L[i] = C.d1.c[pd] > C.sma200[pd] ? 1 : 0; g4S[i] = C.d1.c[pd] < C.sma200[pd] ? 1 : 0; }
  }
  const sArr = new Uint8Array(N); { let q = -1; for (let i = 0; i < N; i++) { const Ci = ms[i] + TF; while (q + 1 < C.h4.n && C.h4.close_ms[q + 1] <= Ci) q++; sArr[i] = q >= 0 ? C.Sst[q] : 0; } }
  const gate = { L: [], S: [] };
  for (let g = 0; g <= 5; g++) {
    const gl = new Uint8Array(N), gs = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const k = kArr[i];
      switch (g) {
        case 0: gl[i] = 1; gs[i] = 1; break;
        case 1: gl[i] = k >= 1 ? 1 : 0; gs[i] = k <= 2 ? 1 : 0; break;
        case 2: gl[i] = k >= 2 ? 1 : 0; gs[i] = k <= 1 ? 1 : 0; break;
        case 3: gl[i] = k === 3 ? 1 : 0; gs[i] = k === 0 ? 1 : 0; break;
        case 4: gl[i] = g4L[i]; gs[i] = g4S[i]; break;
        case 5: gl[i] = sArr[i] === 1 ? 1 : 0; gs[i] = sArr[i] === 0 ? 1 : 0; break;
      }
    }
    gate.L.push(gl); gate.S.push(gs);
  }
  // ---- features (section 4) ----
  const delta = new Float64Array(N), dp = new Float64Array(N), cvd = new Float64Array(N);
  for (let i = 0; i < N; i++) { delta[i] = 2 * tb[i] - v[i]; dp[i] = v[i] > 0 ? delta[i] / v[i] : 0; cvd[i] = i === 0 ? delta[0] : cvd[i - 1] + delta[i]; }
  const atr = atrWilder(h, l, c, 14);
  const meanV20 = new Array(N).fill(null);
  for (let i = 20; i < N; i++) { let s = 0; for (let k = i - 20; k <= i - 1; k++) s += v[k]; meanV20[i] = s / 20; }
  const zDelta = {};
  for (const W of [50, 200]) {
    const z = new Array(N).fill(null);
    for (let i = W; i < N; i++) {
      let s = 0, ss = 0; for (let k = i - W; k <= i - 1; k++) { s += delta[k]; ss += delta[k] * delta[k]; }
      const mm = s / W; const sd = Math.sqrt(Math.max(0, ss / W - mm * mm));
      if (sd === 0) continue; z[i] = (delta[i] - mm) / sd;
    }
    zDelta[W] = z;
  }
  const slope = {};
  for (const L of [12, 48]) {
    const s_ = new Array(N).fill(null);
    for (let i = L - 1; i < N; i++) { let sd = 0, sv = 0; for (let k = i - L + 1; k <= i; k++) { sd += delta[k]; sv += v[k]; } if (sv === 0) continue; s_[i] = sd / sv; }
    slope[L] = s_;
  }
  // OI alignment
  const oi = new Array(N).fill(null);
  { let q = -1; for (let i = 0; i < N; i++) { const Ci = ms[i] + TF; while (q + 1 < C.oms.length && C.oms[q + 1] <= Ci) q++; if (q >= 0 && Ci - C.oms[q] <= 1800000) oi[i] = C.ov[q]; } }
  const zOI = {};
  for (const L of [4, 16]) {
    const ch = new Array(N).fill(null);
    for (let i = L; i < N; i++) if (oi[i] !== null && oi[i - L] !== null) ch[i] = oi[i] / oi[i - L] - 1;
    const z = new Array(N).fill(null);
    for (let i = 200; i < N; i++) {
      if (ch[i] === null) continue;
      let s = 0, ss = 0, ok = true;
      for (let k = i - 200; k <= i - 1; k++) { const x = ch[k]; if (x === null) { ok = false; break; } s += x; ss += x * x; }
      if (!ok) continue;
      const mm = s / 200; const sd = Math.sqrt(Math.max(0, ss / 200 - mm * mm));
      if (sd === 0) continue; z[i] = (ch[i] - mm) / sd;
    }
    zOI[L] = z;
  }
  // pivots for F5
  const piv = {};
  for (const k of [3, 5]) {
    const pl = new Uint8Array(N), ph = new Uint8Array(N);
    for (let p = k; p + k <= N - 1; p++) {
      let isL = true, isH = true;
      for (let q = p - k; q <= p + k; q++) { if (q === p) continue; if (!(l[p] < l[q])) isL = false; if (!(h[p] > h[q])) isH = false; if (!isL && !isH) break; }
      pl[p] = isL ? 1 : 0; ph[p] = isH ? 1 : 0;
    }
    // last pivot strictly before p
    const lastL = new Int32Array(N), lastH = new Int32Array(N); let a = -1, b = -1;
    for (let p = 0; p < N; p++) { lastL[p] = a; lastH[p] = b; if (pl[p]) a = p; if (ph[p]) b = p; }
    piv[k] = { pl, ph, lastL, lastH };
  }
  // ---- triggers (section 5) ----
  const trig = { L: {}, S: {} };
  for (const T of DELTA_TRIGGERS) {
    const tl = new Uint8Array(N), ts = new Uint8Array(N); const P = T.params;
    for (let i = 0; i < N; i++) {
      let L_ = 0, S_ = 0;
      switch (T.family) {
        case 'F1': L_ = dp[i] >= P.theta; S_ = dp[i] <= -P.theta; break;
        case 'F2': { const z = zDelta[P.W][i]; if (z !== null) { L_ = z >= P.z; S_ = z <= -P.z; } break; }
        case 'F3': if (i - P.P >= 0) { L_ = c[i] < o[i] && c[i] < c[i - P.P] && dp[i] >= P.theta; S_ = c[i] > o[i] && c[i] > c[i - P.P] && dp[i] <= -P.theta; } break;
        case 'F4': if (i - P.L >= 0) {
          let mnL = Infinity, mnC = Infinity, mxH = -Infinity, mxC = -Infinity;
          for (let k = i - P.L; k <= i - 1; k++) { if (l[k] < mnL) mnL = l[k]; if (cvd[k] < mnC) mnC = cvd[k]; if (h[k] > mxH) mxH = h[k]; if (cvd[k] > mxC) mxC = cvd[k]; }
          L_ = l[i] < mnL && cvd[i] > mnC; S_ = h[i] > mxH && cvd[i] < mxC;
        } break;
        case 'F5': { const k = P.k; const p = i - k; if (p - k >= 0) {
          const pv = piv[k];
          if (pv.pl[p]) { const q = pv.lastL[p]; if (q >= 0 && q >= p - 100) L_ = l[p] < l[q] && cvd[p] > cvd[q]; }
          if (pv.ph[p]) { const q = pv.lastH[p]; if (q >= 0 && q >= p - 100) S_ = h[p] > h[q] && cvd[p] < cvd[q]; }
        } break; }
        case 'F6': { const s_ = slope[P.L][i]; if (s_ !== null) { L_ = s_ >= P.theta; S_ = s_ <= -P.theta; } break; }
        case 'F7': if (i - P.L >= 0) {
          let mx = -Infinity, mn = Infinity; for (let k = i - P.L; k <= i - 1; k++) { if (cvd[k] > mx) mx = cvd[k]; if (cvd[k] < mn) mn = cvd[k]; }
          L_ = cvd[i] > mx; S_ = cvd[i] < mn;
        } break;
        case 'F8': if (i - P.L >= 0) { const z = zOI[P.L][i]; if (z !== null) { L_ = c[i] < c[i - P.L] && z >= P.z; S_ = c[i] > c[i - P.L] && z >= P.z; } } break;
        case 'F9': if (i - P.L >= 0) { const z = zOI[P.L][i]; if (z !== null) { L_ = c[i] < c[i - P.L] && z <= -P.z; S_ = c[i] > c[i - P.L] && z <= -P.z; } } break;
        case 'F10': if (meanV20[i] !== null) { const vs = v[i] >= P.m * meanV20[i]; L_ = vs && dp[i] >= P.theta; S_ = vs && dp[i] <= -P.theta; } break;
        case 'F11': if (i - P.N >= 0) {
          let allNeg = true, allPos = true; for (let k = i - P.N; k <= i - 1; k++) { if (!(delta[k] < 0)) allNeg = false; if (!(delta[k] > 0)) allPos = false; }
          L_ = allNeg && delta[i] > 0; S_ = allPos && delta[i] < 0;
        } break;
      }
      tl[i] = L_ ? 1 : 0; ts[i] = S_ ? 1 : 0;
    }
    trig.L[T.name] = tl; trig.S[T.name] = ts;
  }
  // F0b per gate (gate open at i AND closed at i-1)
  const f0b = { L: [null], S: [null] };
  for (const d of ['L', 'S']) for (let g = 1; g <= 5; g++) { const G = gate[d][g]; const t = new Uint8Array(N); for (let i = 1; i < N; i++) t[i] = G[i] && !G[i - 1] ? 1 : 0; f0b[d].push(t); }
  // index lists
  const toList = (arr) => { let n = 0; for (let i = 0; i < N; i++) if (arr[i]) n++; const out = new Int32Array(n); n = 0; for (let i = 0; i < N; i++) if (arr[i]) out[n++] = i; return out; };
  const lists = { L: {}, S: {} };
  for (const d of ['L', 'S']) {
    for (const T of DELTA_TRIGGERS) lists[d][T.name] = toList(trig[d][T.name]);
    lists[d].gateOpen = gate[d].map(toList);
    lists[d].f0b = f0b[d].map((t) => (t ? toList(t) : null));
  }
  // ---- exit tables (section 6) ----
  const fundStart = new Int32Array(N);
  for (let i = 0; i < N - 1; i++) fundStart[i] = upperBound(C.fms, ms[i + 1]);
  const fundSum = (i, exitMs) => { let s = 0; for (let k = fundStart[i]; k < C.fms.length && C.fms[k] < exitMs; k++) s += C.frate[k]; return s; };
  const exits = { L: {}, S: {} };
  const mkTbl = () => ({ eb: new Int32Array(N), px: new Float64Array(N), gross: new Float64Array(N), fund: new Float64Array(N), reason: new Uint8Array(N) }); // reason 1 sl 2 tp 3 time 4 gate
  const SLTP = { 1: [1.0, 1.5], 2: [1.0, 2.0], 3: [1.5, 3.0], 4: [2.0, 4.0] };
  for (const d of ['L', 'S']) {
    const sg = d === 'L' ? 1 : -1;
    const fin = (T, i, j, px, r) => { const E = o[i + 1]; T.eb[i] = j; T.px[i] = px; T.reason[i] = r; T.gross[i] = sg * (px / E - 1); T.fund[i] = sg * fundSum(i, ms[j] + TF); };
    for (let x = 1; x <= 6; x++) {
      const T = mkTbl();
      for (let i = 0; i < N; i++) {
        if (i === N - 1 || atr[i] === null) { T.eb[i] = -2; continue; }
        const E = o[i + 1];
        if (x === 5 || x === 6) { const H = x === 5 ? 8 : 24; if (i + H <= N - 1) fin(T, i, i + H, c[i + H], 3); else T.eb[i] = -1; continue; }
        const [sm, tm] = SLTP[x];
        let stop, take;
        if (sg > 0) { stop = E - sm * atr[i]; take = E + tm * atr[i]; } else { stop = E + sm * atr[i]; take = E - tm * atr[i]; }
        let done = false; const jEnd = Math.min(i + 24, N - 1);
        for (let j = i + 1; j <= jEnd; j++) {
          if (sg > 0) {
            if (o[j] <= stop) { fin(T, i, j, o[j], 1); done = true; break; }
            if (o[j] >= take) { fin(T, i, j, o[j], 2); done = true; break; }
            if (l[j] <= stop) { fin(T, i, j, stop, 1); done = true; break; }
            if (h[j] >= take) { fin(T, i, j, take, 2); done = true; break; }
          } else {
            if (o[j] >= stop) { fin(T, i, j, o[j], 1); done = true; break; }
            if (o[j] <= take) { fin(T, i, j, o[j], 2); done = true; break; }
            if (h[j] >= stop) { fin(T, i, j, stop, 1); done = true; break; }
            if (l[j] <= take) { fin(T, i, j, take, 2); done = true; break; }
          }
        }
        if (!done) { if (i + 24 <= N - 1) fin(T, i, i + 24, c[i + 24], 3); else T.eb[i] = -1; }
      }
      exits[d]['X' + x] = T;
    }
    exits[d].X7 = [null];
    for (let g = 1; g <= 5; g++) {
      const T = mkTbl(); const G = gate[d][g];
      for (let i = 0; i < N; i++) {
        if (i === N - 1 || atr[i] === null) { T.eb[i] = -2; continue; }
        const E = o[i + 1]; const stop = sg > 0 ? E - 2.0 * atr[i] : E + 2.0 * atr[i];
        let done = false; const jEnd = Math.min(i + 96, N - 1);
        for (let j = i + 1; j <= jEnd; j++) {
          if (sg > 0) { if (o[j] <= stop) { fin(T, i, j, o[j], 1); done = true; break; } if (l[j] <= stop) { fin(T, i, j, stop, 1); done = true; break; } }
          else { if (o[j] >= stop) { fin(T, i, j, o[j], 1); done = true; break; } if (h[j] >= stop) { fin(T, i, j, stop, 1); done = true; break; } }
          if (!G[j]) { fin(T, i, j, c[j], 4); done = true; break; }
          if (j === i + 96) { fin(T, i, j, c[j], 3); done = true; break; }
        }
        if (!done) T.eb[i] = -1;
      }
      exits[d].X7.push(T);
    }
  }
  const simStart = C.coin === 'sol' ? MS.simSol : MS.simBtcEth;
  const firstEntryRow = lowerBound(ms, simStart);
  const startI = firstEntryRow - 1; // signal i with t_{i+1} >= simStart
  const counts = {}; for (const d of ['L', 'S']) { counts[d] = {}; for (const T of DELTA_TRIGGERS) counts[d][T.name] = lists[d][T.name].length; }
  return { tf, N, TF, ms, o, h, l, c, gate, lists, exits, startI, firstEntryRow, counts, oiFirstIdx: oi.findIndex((x) => x !== null) };
}

// ---------------- walk (one open trade per variant) ----------------
function walk(list, gateArr, eb, startI, out) {
  let n = 0; let k = lowerBound(list, startI); const L = list.length;
  while (k < L) {
    const i = list[k];
    if (gateArr !== null && gateArr[i] === 0) { k++; continue; }
    const e = eb[i];
    if (e === -2) { k++; continue; }
    if (e === -1) break;
    out[n++] = i; k = lowerBound(list, e, k + 1);
  }
  return n;
}
function variantWalk(ctx, V, out, listOverride) {
  const d = V.dir; let list, gateArr = null;
  if (V.trigger === 'F0a') list = ctx.lists[d].gateOpen[V.gate];
  else if (V.trigger === 'F0b') list = ctx.lists[d].f0b[V.gate];
  else { list = listOverride ? listOverride[d][V.trigger] : ctx.lists[d][V.trigger]; gateArr = V.gate === 0 ? null : ctx.gate[d][V.gate]; }
  const tbl = V.exit === 7 ? ctx.exits[d].X7[V.gate] : ctx.exits[d]['X' + V.exit];
  const n = walk(list, gateArr, tbl.eb, ctx.startI, out);
  return { n, tbl };
}

// ---------------- statistics (section 8) ----------------
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const netOf = (g, f, cst) => g - 2 * cst - f;
function statRange(out, a, b, tbl, years, full) {
  const n = b - a;
  if (n === 0) return full ? { n: 0, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, t: null, p: 1, win_rate: null, pf: null, avg_hold_bars: null, trades_per_year: 0 } : { n: 0, mean_net_015: null, t: null, p: 1, win_rate: null };
  let sg = 0, s15 = 0, s05 = 0, s0 = 0, wins = 0, pos = 0, neg = 0, hold = 0;
  for (let k = a; k < b; k++) {
    const i = out[k]; const g = tbl.gross[i], f = tbl.fund[i];
    const n15 = netOf(g, f, 0.0015);
    sg += g; s15 += n15; s05 += netOf(g, f, 0.0005); s0 += netOf(g, f, 0);
    if (n15 > 0) { wins++; pos += n15; } else if (n15 < 0) neg += n15;
    hold += tbl.eb[i] - i;
  }
  const mean = s15 / n; let t = null;
  if (n >= 2) { let ss = 0; for (let k = a; k < b; k++) { const i = out[k]; const x = netOf(tbl.gross[i], tbl.fund[i], 0.0015) - mean; ss += x * x; } const sd = Math.sqrt(ss / (n - 1)); if (sd > 0) t = mean / (sd / Math.sqrt(n)); }
  const p = t === null ? 1 : pOneSided(t, n - 1);
  if (!full) return { n, mean_net_015: mean, t, p, win_rate: wins / n };
  return { n, mean_gross: sg / n, mean_net_015: mean, mean_net_005: s05 / n, mean_net_0: s0 / n, t, p, win_rate: wins / n, pf: neg < 0 ? pos / -neg : null, avg_hold_bars: hold / n, trades_per_year: n / years };
}
function roundStat(s) {
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'n') o[k] = v; else if (k === 't' || k === 'pf' || k === 'avg_hold_bars' || k === 'trades_per_year') o[k] = r4(v); else o[k] = r8(v);
  }
  return o;
}
const YRS = (a, b) => (b - a) / (365.25 * 86400000);
function periodsFor(coin) {
  const P = [];
  if (coin === 'btc') { P.push(['research', MS.simBtcEth, MS.y2024, true]); }
  else P.push(['full', coin === 'sol' ? MS.simSol : MS.simBtcEth, MS.end, true]);
  P.push(['holdout', MS.y2024, MS.end, true]);
  P.push(['2024', MS.y2024, MS.y2025, false], ['2025', MS.y2025, MS.y2026, false], ['2026', MS.y2026, MS.end, false]);
  return P;
}
function coinStats(ctx, coin, out, n, tbl) {
  // entry ms of trade k = ctx.ms[out[k]+1]; trades are in time order
  const ems = (k) => ctx.ms[out[k] + 1];
  const idxAt = (t) => { let lo = 0, hi = n; while (lo < hi) { const mm = (lo + hi) >>> 1; if (ems(mm) < t) lo = mm + 1; else hi = mm; } return lo; };
  const res = { years: {} };
  for (const [name, from, to, full] of periodsFor(coin)) {
    const s = statRange(out, idxAt(from), idxAt(to), tbl, YRS(from, to), full);
    if (full) res[name] = s; else res.years[name] = s;
  }
  return res;
}
function quickBtc(ctx, out, n, tbl) {
  const split = (() => { let lo = 0, hi = n; while (lo < hi) { const mm = (lo + hi) >>> 1; if (ctx.ms[out[mm] + 1] < MS.y2024) lo = mm + 1; else hi = mm; } return lo; })();
  let endK = n; // all entries < MS.end by construction
  return { research: statRange(out, 0, split, tbl, 0, false), holdout: statRange(out, split, endK, tbl, 0, false) };
}

// ---------------- BH ----------------
function bh(pArr, q = 0.05) {
  const M = pArr.length; const ord = Array.from({ length: M }, (_, k) => k).sort((a, b) => (pArr[a] - pArr[b]) || (a - b));
  let kStar = 0; for (let k = 1; k <= M; k++) if (pArr[ord[k - 1]] <= q * k / M) kStar = k;
  const sig = new Uint8Array(M); for (let k = 0; k < kStar; k++) sig[ord[k]] = 1;
  return { kStar, sig };
}

// ---------------- grid statistics S1..S6 (section 10) ----------------
const CELL_KEY = (V) => `${V.tf}_${V.dir}_G${V.gate}_X${V.exit}`;
const baseIdxByCell = new Map(); for (let k = 0; k < m; k++) if (VARIANTS[k].trigger === 'F0a') baseIdxByCell.set(CELL_KEY(VARIANTS[k]), k);
function gridStats(R) { // R[k] = {research:{n,mean_net_015,t,p,win_rate}, holdout:{...}}
  let S1 = -Infinity, S1id = null, S2 = 0, S3 = 0, S4 = 0, S5 = 0, S6 = 0, p05 = 0;
  const pArr = R.map((x) => (x.research.n >= 100 ? x.research.p : 1));
  const B = bh(pArr);
  for (let k = 0; k < m; k++) {
    const V = VARIANTS[k]; if (!V.isDelta) continue; const r = R[k].research, ho = R[k].holdout; const elig = r.n >= 100;
    if (elig && r.p < 0.05) p05++;
    if (elig && r.t !== null && r.t > S1) { S1 = r.t; S1id = V.id; }
    if (elig && r.t !== null && r.t >= 2) S2++;
    const hok = ho.n >= 50 && ho.t !== null && ho.t >= 2; if (hok) S3++;
    if (elig && r.t !== null && r.t >= 2 && hok) S4++;
    if (B.sig[k]) S5++;
    const b = R[baseIdxByCell.get(CELL_KEY(V))];
    if (r.n >= 100 && ho.n >= 50 && b.research.n >= 100 && b.holdout.n >= 50 && r.mean_net_015 - b.research.mean_net_015 > 0 && ho.mean_net_015 - b.holdout.mean_net_015 > 0) S6++;
  }
  return { S1, S1id, S2, S3, S4, S5, S6, bh_k: B.kStar, bh_sig: B.sig, p05_delta: p05 };
}

// ======================================================================
function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const results = VARIANTS.map((V) => ({ idx: V.idx, id: V.id, tf: V.tf, dir: V.dir, gate: 'G' + V.gate, family: V.family, trigger: V.trigger, params: V.params, exit: 'X' + V.exit }));
  const raw = { btc: new Array(m), eth: new Array(m), sol: new Array(m) }; // unrounded stats
  const ctxInfo = {}; const sanity = { checks: [] };
  let topIdx = null; const tradeRows = []; let nullRes = null;
  const outBuf = new Int32Array(300000); const firstOiTrade = { btc: null, eth: null, sol: null };

  for (const coin of ['btc', 'eth', 'sol']) {
    log('load', coin);
    const C = loadCoin(coin);
    const ctx = { '15m': buildTf(C, '15m'), '1h': buildTf(C, '1h') };
    ctxInfo[coin] = { oi_cleaning: C.oiClean };
    const EXP = { btc: { "15m": [34393, 151225], "1h": [8599, 37807] }, eth: { "15m": [26753, 143585], "1h": [6689, 35897] }, sol: { "15m": [21956, 115556], "1h": [5489, 28889] } };
    for (const tf of ["15m", "1h"]) { const X = ctx[tf]; const got = [X.firstEntryRow, lowerBound(X.ms, MS.y2024)]; if (got[0] !== EXP[coin][tf][0] || got[1] !== EXP[coin][tf][1]) throw new Error(`row index mismatch ${coin} ${tf} ${got}`); }
    if (coin === "btc" && (C.oiClean.dropped_nonpositive !== 481)) log("WARN btc dropped0", C.oiClean.dropped_nonpositive);
    for (const tf of ['15m', '1h']) {
      const X = ctx[tf];
      ctxInfo[coin][tf] = { rows: X.N, first_entry_row: X.firstEntryRow, first_entry_ms: X.ms[X.firstEntryRow], row_2024: lowerBound(X.ms, MS.y2024), first_oi_row: X.oiFirstIdx, first_oi_ms: X.oiFirstIdx >= 0 ? X.ms[X.oiFirstIdx] : null, trigger_bar_counts: X.counts };
    }
    log('features+exit tables built', coin);
    // real grid
    for (let k = 0; k < m; k++) {
      const V = VARIANTS[k]; const ctxT = ctx[V.tf];
      const { n, tbl } = variantWalk(ctxT, V, outBuf);
      // sanity: no overlap
      for (let q = 1; q < n; q++) if (outBuf[q] < tbl.eb[outBuf[q - 1]]) throw new Error('overlap ' + V.id);
      raw[coin][k] = coinStats(ctxT, coin, outBuf, n, tbl);
      if ((V.family === "F8" || V.family === "F9") && n > 0) { const em = ctxT.ms[outBuf[0] + 1]; if (firstOiTrade[coin] === null || em < firstOiTrade[coin].entry_ms) firstOiTrade[coin] = { entry_ms: em, utc: new Date(em).toISOString(), id: V.id }; }
    }
    log('real grid done', coin);
    if (coin === 'btc') {
      // top-50 by BTC research t among eligible (ambiguity: eligible only)
      topIdx = Array.from({ length: m }, (_, k) => k).filter((k) => raw.btc[k].research.n >= 100 && raw.btc[k].research.t !== null)
        .sort((a, b) => (raw.btc[b].research.t - raw.btc[a].research.t) || (a - b)).slice(0, 50);
      nullRes = runNull(ctx, raw.btc);
      log('null done');
    }
    // trades of top-50 on this coin
    for (const k of topIdx) {
      const V = VARIANTS[k]; const X = ctx[V.tf];
      const { n, tbl } = variantWalk(X, V, outBuf);
      let prevExit = -1;
      for (let q = 0; q < n; q++) {
        const i = outBuf[q], j = tbl.eb[i]; const E = X.o[i + 1]; const px = tbl.px[i]; const g = tbl.gross[i], f = tbl.fund[i];
        const em = X.ms[i + 1];
        const period = coin === 'btc' ? (em < MS.y2024 ? 'research' : 'holdout') : (em < MS.y2024 ? 'full' : 'holdout');
        // sanity checks
        if (!(i + 1 > prevExit)) sanity.checks.push(`overlap ${V.id} ${coin} ${i}`);
        if (!(j >= i + 1)) sanity.checks.push(`exit before entry ${V.id} ${coin} ${i}`);
        if (!(px >= X.l[j] - 1e-9 && px <= X.h[j] + 1e-9)) sanity.checks.push(`exit price outside bar ${V.id} ${coin} ${i} px=${px} l=${X.l[j]} h=${X.h[j]}`);
        if (em < (coin === 'sol' ? MS.simSol : MS.simBtcEth) || em >= MS.end) sanity.checks.push(`entry outside sim ${V.id} ${coin} ${em}`);
        prevExit = j;
        const reason = ['', 'sl', 'tp', 'time', 'gate'][tbl.reason[i]];
        tradeRows.push([V.id, coin, period, X.ms[i], em, E, X.ms[j] + X.TF, px, reason, g, f, netOf(g, f, 0.0015), netOf(g, f, 0.0005), netOf(g, f, 0)].join(','));
      }
    }
    log('top trades written', coin);
  }

  // ---------------- selection (section 9) ----------------
  const pArr = VARIANTS.map((_, k) => (raw.btc[k].research.n >= 100 ? raw.btc[k].research.p : 1));
  const B = bh(pArr);
  const eligible = (k) => raw.btc[k].research.n >= 100;
  const top20 = Array.from({ length: m }, (_, k) => k).filter((k) => eligible(k) && raw.btc[k].research.t !== null && raw.btc[k].research.t > 0)
    .sort((a, b) => (raw.btc[b].research.t - raw.btc[a].research.t) || (a - b)).slice(0, 20);
  const holdSet = new Set(top20); for (let k = 0; k < m; k++) if (B.sig[k]) holdSet.add(k);
  const realG = gridStats(VARIANTS.map((_, k) => raw.btc[k]));
  if (realG.bh_k !== B.kStar) throw new Error('bh mismatch');
  const nullS1 = nullRes.map((x) => (x.S1 === null ? -Infinity : x.S1)).sort((a, b) => a - b);
  const s1p95 = nullS1[94];
  const passK = [], lenientK = [], workK = [], trendOnlyPassK = [];
  for (let k = 0; k < m; k++) {
    const V = VARIANTS[k]; const b = raw.btc[k], e = raw.eth[k], s = raw.sol[k];
    const pass = !!B.sig[k] && b.research.mean_net_015 > 0 && b.holdout.n >= 50 && b.holdout.mean_net_015 > 0 && b.holdout.t !== null && b.holdout.t >= 2
      && e.holdout.n >= 30 && e.holdout.mean_net_015 > 0 && s.holdout.n >= 30 && s.holdout.mean_net_015 > 0;
    const len = b.research.n >= 100 && b.research.t !== null && b.research.t >= 2 && b.holdout.n >= 50 && b.holdout.mean_net_015 > 0 && b.holdout.t !== null && b.holdout.t >= 1.5
      && ((e.holdout.n >= 30 && e.holdout.mean_net_015 > 0) || (s.holdout.n >= 30 && s.holdout.mean_net_015 > 0));
    let work = false;
    if (pass && V.isDelta) {
      const bk = baseIdxByCell.get(CELL_KEY(V)); const bb = raw.btc[bk];
      work = b.research.t > s1p95 && bb.research.mean_net_015 !== null && bb.holdout.mean_net_015 !== null && b.research.mean_net_015 > bb.research.mean_net_015 && b.holdout.mean_net_015 > bb.holdout.mean_net_015;
    }
    if (pass) passK.push(k); if (pass && !V.isDelta) trendOnlyPassK.push(k); if (len) lenientK.push(k); if (work) workK.push(k);
    const Rv = results[k];
    Rv.btc = { research: roundStat(b.research), holdout: roundStat(b.holdout), years: Object.fromEntries(Object.entries(b.years).map(([y, x]) => [y, roundStat(x)])) };
    for (const c of ['eth', 'sol']) { const x = raw[c][k]; Rv[c] = { full: roundStat(x.full), holdout: roundStat(x.holdout), years: Object.fromEntries(Object.entries(x.years).map(([y, z]) => [y, roundStat(z)])) }; }
    Rv.eligible = eligible(k); Rv.bh = !!B.sig[k]; Rv.in_holdout_set = holdSet.has(k); Rv.pass = pass; Rv.lenient = len; Rv.working_pattern = work;
  }
  const brief = (k) => { const R = results[k]; return { idx: R.idx, id: R.id, research: pick(R.btc.research), holdout: pick(R.btc.holdout), btc_years: R.btc.years, eth_holdout: pick(R.eth.holdout), sol_holdout: pick(R.sol.holdout), eth_full: pick(R.eth.full), sol_full: pick(R.sol.full), bh: R.bh, pass: R.pass, lenient: R.lenient }; };
  function pick(s) { return { n: s.n, mean_net_015: s.mean_net_015, mean_net_005: s.mean_net_005, mean_net_0: s.mean_net_0, t: s.t, p: s.p, win_rate: s.win_rate, pf: s.pf }; }
  const holdList = [...holdSet].sort((a, b) => a - b).map((k) => {
    const x = brief(k); const R = results[k]; const b = raw.btc[k], e = raw.eth[k], s = raw.sol[k];
    x.verdict = R.pass ? 'PASS' : 'FAIL'; x.fail_reasons = [];
    if (!R.bh) x.fail_reasons.push('not BH-significant'); if (!(b.research.mean_net_015 > 0)) x.fail_reasons.push('research mean <= 0');
    if (!(b.holdout.n >= 50)) x.fail_reasons.push('BTC holdout n < 50'); else { if (!(b.holdout.mean_net_015 > 0)) x.fail_reasons.push('BTC holdout mean <= 0'); if (!(b.holdout.t !== null && b.holdout.t >= 2)) x.fail_reasons.push('BTC holdout t < 2'); }
    if (!(e.holdout.n >= 30 && e.holdout.mean_net_015 > 0)) x.fail_reasons.push('ETH holdout fails'); if (!(s.holdout.n >= 30 && s.holdout.mean_net_015 > 0)) x.fail_reasons.push('SOL holdout fails');
    return x;
  });
  const top50 = topIdx.map(brief);
  const top10win = Array.from({ length: m }, (_, k) => k).filter((k) => eligible(k)).sort((a, b) => (raw.btc[b].research.win_rate - raw.btc[a].research.win_rate) || (a - b)).slice(0, 10).map(brief);
  const baselines = Array.from({ length: m }, (_, k) => k).filter((k) => !VARIANTS[k].isDelta).map(brief);

  // ---------------- paired (section 11) ----------------
  const paired = pairedSummary(raw.btc);
  // ---------------- null summary ----------------
  const nullSummary = {};
  for (const S of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']) {
    const real = S === 'S1' ? realG.S1 : realG[S];
    const vals = nullRes.map((x) => (S === 'S1' ? (x.S1 === null ? -Infinity : x.S1) : x[S])).sort((a, b) => a - b);
    const ge = vals.filter((v) => v >= real).length;
    const fmt = (x) => (x === -Infinity ? null : S === 'S1' ? r4(x) : x);
    nullSummary[S] = { real: fmt(real), real_unrounded: real === -Infinity ? null : real, null_min: fmt(vals[0]), null_median: S === 'S1' ? r4((vals[49] + vals[50]) / 2) : (vals[49] + vals[50]) / 2, null_p95: fmt(vals[94]), null_max: fmt(vals[99]), n_null_ge_real: ge, emp_p: (1 + ge) / 101 };
  }
  nullSummary.S1.real_best_id = realG.S1id;
  nullSummary.S6.note = 'paired count, section 11';
  const p05null = nullRes.map((x) => x.p05_delta).sort((a, b) => a - b);
  const verdictBeyondChance = realG.S4 > 0 && nullSummary.S4.emp_p <= 0.05;
  nullSummary.verdict_anything_beyond_chance = verdictBeyondChance ? 'yes' : 'no';
  nullSummary.s1_null_p95_for_section13 = s1p95;

  const summary = {
    m, bh_k: B.kStar,
    count_p_lt_005_uncorrected_all_eligible: pArr.filter((p) => p < 0.05).length,
    count_p_lt_005_uncorrected_delta_eligible: realG.p05_delta,
    expected_p_lt_005_delta_by_chance_null: { median: (p05null[49] + p05null[50]) / 2, mean: p05null.reduce((a, b) => a + b, 0) / 100, p95: p05null[94], min: p05null[0], max: p05null[99] },
    eligible_count: Array.from({ length: m }, (_, k) => k).filter(eligible).length,
    holdout_set: holdList,
    pass_list: passK.map(brief),
    trend_only_pass_list: trendOnlyPassK.map(brief),
    working_patterns: workK.map(brief),
    lenient_list_not_a_pass: lenientK.map(brief),
    top50_by_research_t: top50,
    top10_by_research_win_rate_eligible: top10win,
    baselines_F0a_F0b: baselines,
    paired_delta: paired,
    null_summary: nullSummary,
    ambiguities: AMBIGUITIES,
  };
  // sanity summary
  sanity.variant_count = m; sanity.delta_variant_count = VARIANTS.filter((v) => v.isDelta).length; sanity.baseline_variant_count = m - sanity.delta_variant_count;
  sanity.cells = baseIdxByCell.size; sanity.pairs = paired.n_pairs;
  sanity.top_trades_rows = tradeRows.length; sanity.problems = sanity.checks.length; sanity.checks = sanity.checks.slice(0, 50);
  sanity.coins = ctxInfo; sanity.first_F8_F9_trade = firstOiTrade;
  const meta = { plan: PLAN, builder: 'B', inputs, m, null_replicates: 100, run_time_s: (Date.now() - T_START) / 1000, run_finished_utc: new Date().toISOString(), node: process.version, sanity };
  fs.writeFileSync(path.join(OUT, 'results_B.json'), JSON.stringify({ meta, summary, variants: results }));
  fs.writeFileSync(path.join(OUT, 'null_B.json'), JSON.stringify(nullRes.map((x) => ({ r: x.r, seed: x.seed, s_15m: x.s_15m, s_1h: x.s_1h, S1: x.S1 === null ? null : r4(x.S1), S1_unrounded: x.S1, S2: x.S2, S3: x.S3, S4: x.S4, S5: x.S5, S6: x.S6, bh_k: x.bh_k, best_id: x.best_id, p05_delta: x.p05_delta })), null, 1));
  const header = 'id,coin,period,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0';
  fs.writeFileSync(path.join(OUT, 'trades_B_top.csv.gz'), zlib.gzipSync(header + '\n' + tradeRows.join('\n') + '\n'));
  log('written. bh_k', B.kStar, 'pass', passK.length, 'lenient', lenientK.length, 'S4 real', realG.S4, 'p', nullSummary.S4.emp_p);
}

function pairedSummary(RB) {
  const fam = {}; const e3 = { valid: 0, dmean_both: 0, dwin_both: 0 };
  let nPairs = 0, valid = 0, dm = 0, dw = 0;
  const byCell = [];
  for (let k = 0; k < m; k++) {
    const V = VARIANTS[k]; if (!V.isDelta) continue; nPairs++;
    const bk = baseIdxByCell.get(CELL_KEY(V)); const r = RB[k], b = RB[bk];
    fam[V.family] = fam[V.family] || { pairs: 0, valid: 0, dmean_both: 0, dwin_both: 0 }; fam[V.family].pairs++;
    if (!(r.research.n >= 100 && r.holdout.n >= 50 && b.research.n >= 100 && b.holdout.n >= 50)) continue;
    valid++; fam[V.family].valid++;
    const m1 = r.research.mean_net_015 - b.research.mean_net_015 > 0 && r.holdout.mean_net_015 - b.holdout.mean_net_015 > 0;
    const w1 = r.research.win_rate - b.research.win_rate > 0 && r.holdout.win_rate - b.holdout.win_rate > 0;
    if (m1) { dm++; fam[V.family].dmean_both++; } if (w1) { dw++; fam[V.family].dwin_both++; }
    if (V.gate >= 1 && V.gate <= 3) { e3.valid++; if (m1) e3.dmean_both++; if (w1) e3.dwin_both++; }
  }
  for (const f of Object.values(fam)) { f.share_dmean_both = f.valid ? r4(f.dmean_both / f.valid) : null; f.share_dwin_both = f.valid ? r4(f.dwin_both / f.valid) : null; }
  e3.share_dmean_both = e3.valid ? r4(e3.dmean_both / e3.valid) : null; e3.share_dwin_both = e3.valid ? r4(e3.dwin_both / e3.valid) : null;
  return { n_cells: baseIdxByCell.size, n_pairs: nPairs, valid_pairs: valid, dmean_gt0_both: dm, dwin_gt0_both: dw, share_dmean_both: valid ? r4(dm / valid) : null, share_dwin_both: valid ? r4(dw / valid) : null, by_family: fam, e3_gates_G1_G3: e3 };
}

// ---------------- null search (section 10) ----------------
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
function runNull(ctx, rawBtc) {
  const segs = {};
  for (const tf of ['15m', '1h']) {
    const X = ctx[tf]; const a = lowerBound(X.ms, MS.simBtcEth) - 1; const M = X.N - a; const Dm = tf === '15m' ? 2880 : 720;
    segs[tf] = { a, M, Dm, N: X.N };
  }
  // plan-stated constants
  if (segs['15m'].a !== 34392 || segs['15m'].M !== 219073 || segs['1h'].a !== 8598 || segs['1h'].M !== 54769) throw new Error('segment mismatch ' + JSON.stringify(segs));
  const out = new Int32Array(300000); const res = [];
  const RN = +(process.env.R_NULL || 100);
  for (let r = 1; r <= RN; r++) {
    const rng = mulberry32(20261203 + r); const u1 = rng(), u2 = rng();
    const sh = { '15m': segs['15m'].Dm + Math.floor(u1 * (segs['15m'].M - 2 * segs['15m'].Dm + 1)), '1h': segs['1h'].Dm + Math.floor(u2 * (segs['1h'].M - 2 * segs['1h'].Dm + 1)) };
    const shifted = {};
    for (const tf of ['15m', '1h']) {
      const X = ctx[tf]; const { a, M } = segs[tf]; const s = sh[tf]; shifted[tf] = { L: {}, S: {} };
      for (const d of ['L', 'S']) for (const T of DELTA_TRIGGERS) {
        const src = X.lists[d][T.name]; const st = lowerBound(src, a);
        const tmp = new Int32Array(src.length - st); let n = 0;
        for (let q = st; q < src.length; q++) tmp[n++] = a + ((src[q] - a + s) % M);
        // rotation: two sorted runs; find wrap point and concatenate
        let w = n; for (let q = 1; q < n; q++) if (tmp[q] < tmp[q - 1]) { w = q; break; }
        const lst = new Int32Array(n); if (w === n) lst.set(tmp, 0); else { lst.set(tmp.subarray(w), 0); lst.set(tmp.subarray(0, w), n - w); }
        for (let q = 1; q < n; q++) if (lst[q] <= lst[q - 1]) throw new Error('shift order');
        shifted[tf][d][T.name] = lst;
      }
    }
    const R = new Array(m);
    for (let k = 0; k < m; k++) {
      const V = VARIANTS[k];
      if (!V.isDelta) { R[k] = { research: rawBtc[k].research, holdout: rawBtc[k].holdout }; continue; }
      const X = ctx[V.tf]; const { n, tbl } = variantWalk(X, V, out, shifted[V.tf]);
      R[k] = quickBtc(X, out, n, tbl);
    }
    const G = gridStats(R);
    res.push({ r, seed: 20261203 + r, s_15m: sh['15m'], s_1h: sh['1h'], S1: G.S1 === -Infinity ? null : G.S1, S2: G.S2, S3: G.S3, S4: G.S4, S5: G.S5, S6: G.S6, bh_k: G.bh_k, best_id: G.S1id, p05_delta: G.p05_delta });
    if (r % 10 === 0) log('null replicate', r, JSON.stringify(res[res.length - 1]));
  }
  return res;
}

const AMBIGUITIES = [
  'Top-50 by BTC research t (summary top-50 list and trades_B_top.csv.gz) is taken among ELIGIBLE variants (research n >= 100, t not null), ties by canonical index; the plan says only "top-50 by BTC research t". t > 0 is not required for top-50 (it is required for the top-20 holdout set as written).',
  'zOI_L population sd uses the same one-pass formula written for zDelta: sqrt(max(0, sumsq/200 - m*m)), sums in ascending order; sd === 0 -> null. zOI_L[i] also requires oiChg_L[i] itself non-null.',
  'avg_hold_bars = exit bar index - signal bar index (= number of bars from the entry bar to the exit bar inclusive). trades_per_year = n / period length in years of 365.25 days ([from, to) of the period).',
  'Exit tables: code -2 = signal ignored (ATR null or last row), -1 = exit not reached by the last row (trade not recorded, simulation of the variant on that coin ends).',
  'trades CSV "period" column: BTC research/holdout; ETH/SOL "full" for entries before 2024-01-01 and "holdout" for entries from 2024-01-01 (holdout trades are also part of ETH/SOL full). exit_ms = close time of exit bar.',
  'S1..S6 and the uncorrected p<0.05 counts in the null are computed over the 6,232 F1-F11 variants; F0a/F0b p-values in each null BH are the real ones (they are not shifted). S1 ignores eligible variants whose t is null (sd = 0).',
  'net_c computed as (gross - 2*c) - fund.',
  'Section 13 condition 3 compares raw means with the same-cell F0a; if the baseline has no trades in a part, the condition is false.',
  'Win-rate pair comparison (section 11) uses win_rate on net_015 (> 0) as defined in section 8.',
  'Uncorrected p<0.05 counts (real and null) count only eligible variants (research n >= 100), i.e. the p-values that enter BH; non-eligible variants have p = 1 there.',
  'S3 does not require research eligibility (as written: "number of variants with BTC holdout n >= 50 and t >= 2").',
];

main();
