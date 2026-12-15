'use strict';
// Builder A for PREREGISTRATION_TREND_DELTA_SEARCH.md ("trend + entry by delta", 6,536 variants per coin + 100 null grids).
// Written from the plan text only. Usage: node analysis/trend_delta/grid_A.js exports/big analysis/trend_delta
// Plain Node, no packages. Deterministic: fixed seeds, canonical order, sums in ascending row order.
const fs = require('fs'), zlib = require('zlib'), path = require('path'), crypto = require('crypto');

const T_START = Date.now();
const BIG = process.argv[2] || 'exports/big';
const OUTDIR = process.argv[3] || 'analysis/trend_delta';
const R = process.env.TD_R ? +process.env.TD_R : 100; // must be 100 for the real run (env only for a smoke test)
const PLAN = 'PREREGISTRATION_TREND_DELTA_SEARCH.md';

const MS = { simBE: 1598918400000, simSOL: 1619827200000, oiES: 1638316800000, y2024: 1704067200000, y2025: 1735689600000, y2026: 1767225600000, end: 1796083200000 };
const OI_BAD = { btc: [[1621660500000, 1621661700000]], eth: [[1792061700000, 1792068300000]], sol: [] };
const TFMS = { '15m': 900000, '1h': 3600000 };
const DM = { '15m': 2880, '1h': 720 };
const YEAR_MS = 365.25 * 86400000;
const log = (...a) => console.log(`[${((Date.now() - T_START) / 1000).toFixed(1)}s]`, ...a);

// ---------------------------------------------------------------- input files
const inputs = [];
function readInput(name) {
  const fp = path.join(BIG, name);
  const buf = fs.readFileSync(fp);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  const txt = name.endsWith('.gz') ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  const lines = txt.split('\n');
  const header = lines[0].trim();
  const rows = [];
  for (let k = 1; k < lines.length; k++) { const s = lines[k].trim(); if (s) rows.push(s.split(',')); }
  inputs.push({ path: path.posix.join(BIG.replace(/\\/g, '/'), name), bytes: buf.length, sha256: sha, rows: rows.length, first_ms: +rows[0][0], last_ms: +rows[rows.length - 1][0], header });
  return { header, rows };
}
function loadBars(name) {
  const { header, rows } = readInput(name);
  if (header !== 'ms,open,high,low,close,volume,taker_buy_volume') throw new Error('bad header ' + name);
  const n = rows.length; const B = { n, ms: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), tb: new Float64Array(n) };
  for (let i = 0; i < n; i++) { const r = rows[i]; B.ms[i] = Number(r[0]); B.o[i] = Number(r[1]); B.h[i] = Number(r[2]); B.l[i] = Number(r[3]); B.c[i] = Number(r[4]); B.v[i] = Number(r[5]); B.tb[i] = Number(r[6]); }
  return B;
}
function loadFunding(name) {
  const { header, rows } = readInput(name);
  if (header !== 'ms,rate') throw new Error('bad funding header');
  const n = rows.length; const fms = new Float64Array(n), rate = new Float64Array(n);
  for (let i = 0; i < n; i++) { fms[i] = Math.round(Number(rows[i][0]) / 60000) * 60000; rate[i] = Number(rows[i][1]); }
  for (let i = 1; i < n; i++) if (fms[i] < fms[i - 1]) throw new Error('funding not ascending ' + name);
  return { n, fms, rate };
}
function loadOI(name, coin) {
  const { header, rows } = readInput(name);
  if (header !== 'ms,open_interest,open_interest_value') throw new Error('bad OI header');
  const ms = [], oi = []; let dropZero = 0, dropWin = 0, dropLate = 0;
  for (const r of rows) {
    const t = Number(r[0]), x = Number(r[1]);
    if (t > MS.end) { dropLate++; continue; }
    if (!(x > 0)) { dropZero++; continue; }
    let bad = false; for (const [a, b] of OI_BAD[coin]) if (t >= a && t <= b) bad = true;
    if (bad) { dropWin++; continue; }
    ms.push(t); oi.push(x);
  }
  for (let i = 1; i < ms.length; i++) if (ms[i] <= ms[i - 1]) throw new Error('OI not ascending');
  return { n: ms.length, ms: Float64Array.from(ms), oi: Float64Array.from(oi), dropped: { zero_or_negative: dropZero, bad_window_nonzero: dropWin, after_end: dropLate } };
}

// ---------------------------------------------------------------- indicators (as analysis/swing_backtest.js)
function atrWilder(h, l, c, n) {
  const N = c.length; const o = new Float64Array(N).fill(NaN); let s = 0;
  for (let i = 0; i < N; i++) {
    const tr = i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    if (i < n) { s += tr; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr) / n;
  }
  return o;
}
function donchian(H, nIn, nOut) {
  const { high, low, close } = H; const N = close.length; const pos = new Uint8Array(N); let on = 0;
  for (let i = 0; i < N; i++) {
    if (i >= nIn) {
      if (!on) { let m = -Infinity; for (let k = i - nIn; k < i; k++) if (high[k] > m) m = high[k]; if (close[i] > m) on = 1; }
      else { let m = Infinity; for (let k = i - nOut; k < i; k++) if (low[k] < m) m = low[k]; if (close[i] < m) on = 0; }
    }
    pos[i] = on;
  }
  return pos;
}
function supertrend(H, n, mult) {
  const { high, low, close } = H; const N = close.length; const atr = atrWilder(high, low, close, n); const pos = new Uint8Array(N);
  let fu = null, fl = null, up = null;
  for (let i = 0; i < N; i++) {
    if (Number.isNaN(atr[i])) continue;
    const mid = (high[i] + low[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i];
    if (fu === null) { fu = bu; fl = bl; up = false; }
    else { const nfu = bu < fu || close[i - 1] > fu ? bu : fu; const nfl = bl > fl || close[i - 1] < fl ? bl : fl; if (up) up = !(close[i] < nfl); else up = close[i] > nfu; fu = nfu; fl = nfl; }
    pos[i] = up ? 1 : 0;
  }
  return pos;
}
function buildHTF(B, P) {
  const key = [], open = [], high = [], low = [], close = [];
  for (let i = 0; i < B.n; i++) {
    const k = Math.floor(B.ms[i] / P) * P; const j = key.length - 1;
    if (j < 0 || key[j] !== k) { key.push(k); open.push(B.o[i]); high.push(B.h[i]); low.push(B.l[i]); close.push(B.c[i]); }
    else { if (B.h[i] > high[j]) high[j] = B.h[i]; if (B.l[i] < low[j]) low[j] = B.l[i]; close[j] = B.c[i]; }
  }
  return { n: key.length, key, closeT: key.map((k) => k + P), open, high, low, close };
}
function htfForCoin(B1h) {
  const day = buildHTF(B1h, 86400000), h4 = buildHTF(B1h, 14400000);
  day.D = donchian(day, 20, 10);
  day.sma = new Float64Array(day.n).fill(NaN);
  for (let d = 199; d < day.n; d++) { let s = 0; for (let k = d - 199; k <= d; k++) s += day.close[k]; day.sma[d] = s / 200; }
  h4.C = donchian(h4, 55, 20); h4.S = supertrend(h4, 10, 3);
  return { day, h4 };
}

// ---------------------------------------------------------------- triggers
const TRIG_DEFS = [];
(function () {
  TRIG_DEFS.push({ name: 'F0a', fam: 'F0a', params: {} }, { name: 'F0b', fam: 'F0b', params: {} });
  const L = 'abcd';
  [0.10, 0.20, 0.30].forEach((th, j) => TRIG_DEFS.push({ name: 'F1' + L[j], fam: 'F1', params: { theta: th } }));
  [[50, 1.5], [50, 2.5], [200, 1.5], [200, 2.5]].forEach(([W, z], j) => TRIG_DEFS.push({ name: 'F2' + L[j], fam: 'F2', params: { W, z } }));
  [[3, 0.05], [3, 0.15], [6, 0.05], [6, 0.15]].forEach(([P, th], j) => TRIG_DEFS.push({ name: 'F3' + L[j], fam: 'F3', params: { P, theta: th } }));
  [10, 20, 50].forEach((Lk, j) => TRIG_DEFS.push({ name: 'F4' + L[j], fam: 'F4', params: { L: Lk } }));
  [3, 5].forEach((k, j) => TRIG_DEFS.push({ name: 'F5' + L[j], fam: 'F5', params: { k } }));
  [[12, 0.05], [12, 0.10], [48, 0.05], [48, 0.10]].forEach(([Lk, th], j) => TRIG_DEFS.push({ name: 'F6' + L[j], fam: 'F6', params: { L: Lk, theta: th } }));
  [20, 50, 100].forEach((Lk, j) => TRIG_DEFS.push({ name: 'F7' + L[j], fam: 'F7', params: { L: Lk } }));
  [[4, 1], [4, 2], [16, 1], [16, 2]].forEach(([Lk, z], j) => TRIG_DEFS.push({ name: 'F8' + L[j], fam: 'F8', params: { L: Lk, z } }));
  [[4, 1], [4, 2], [16, 1], [16, 2]].forEach(([Lk, z], j) => TRIG_DEFS.push({ name: 'F9' + L[j], fam: 'F9', params: { L: Lk, z } }));
  [[2, 0.05], [2, 0.20], [3, 0.05], [3, 0.20]].forEach(([m, th], j) => TRIG_DEFS.push({ name: 'F10' + L[j], fam: 'F10', params: { m, theta: th } }));
  [3, 5, 7].forEach((Nn, j) => TRIG_DEFS.push({ name: 'F11' + L[j], fam: 'F11', params: { N: Nn } }));
})();
if (TRIG_DEFS.length !== 40) throw new Error('trigger count');

function buildFeatures(B, OI, tfMs) {
  const N = B.n, { o, h, l, c, v, tb } = B;
  const delta = new Float64Array(N), dp = new Float64Array(N), cvd = new Float64Array(N);
  let run = 0;
  for (let i = 0; i < N; i++) { delta[i] = 2 * tb[i] - v[i]; dp[i] = v[i] > 0 ? delta[i] / v[i] : 0; run += delta[i]; cvd[i] = run; }
  const atr = atrWilder(h, l, c, 14);
  const meanV20 = new Float64Array(N).fill(NaN);
  for (let i = 20; i < N; i++) { let s = 0; for (let k = i - 20; k < i; k++) s += v[k]; meanV20[i] = s / 20; }
  const zDelta = {};
  for (const W of [50, 200]) {
    const z = new Float64Array(N).fill(NaN);
    for (let i = W; i < N; i++) {
      let s = 0, q = 0; for (let k = i - W; k < i; k++) { s += delta[k]; q += delta[k] * delta[k]; }
      const m = s / W; const sd = Math.sqrt(Math.max(0, q / W - m * m));
      if (sd !== 0) z[i] = (delta[i] - m) / sd;
    }
    zDelta[W] = z;
  }
  const slope = {};
  for (const Lk of [12, 48]) {
    const z = new Float64Array(N).fill(NaN);
    for (let i = Lk - 1; i < N; i++) { let sd = 0, sv = 0; for (let k = i - Lk + 1; k <= i; k++) { sd += delta[k]; sv += v[k]; } if (sv !== 0) z[i] = sd / sv; }
    slope[Lk] = z;
  }
  // OI aligned to bar close C_i = ms + tf
  const oi = new Float64Array(N).fill(NaN);
  let p = -1;
  for (let i = 0; i < N; i++) {
    const Ci = B.ms[i] + tfMs;
    while (p + 1 < OI.n && OI.ms[p + 1] <= Ci) p++;
    if (p >= 0 && Ci - OI.ms[p] <= 1800000) oi[i] = OI.oi[p];
  }
  const zOI = {};
  for (const Lk of [4, 16]) {
    const chg = new Float64Array(N).fill(NaN);
    for (let i = Lk; i < N; i++) chg[i] = oi[i] / oi[i - Lk] - 1; // NaN propagates
    const z = new Float64Array(N).fill(NaN);
    for (let i = 200; i < N; i++) {
      if (Number.isNaN(chg[i])) continue;
      let s = 0, q = 0, bad = false;
      for (let k = i - 200; k < i; k++) { const x = chg[k]; if (Number.isNaN(x)) { bad = true; break; } s += x; q += x * x; }
      if (bad) continue;
      const m = s / 200; const sd = Math.sqrt(Math.max(0, q / 200 - m * m));
      if (sd !== 0) z[i] = (chg[i] - m) / sd;
    }
    zOI[Lk] = z;
  }
  return { delta, dp, cvd, atr, meanV20, zDelta, slope, oi, zOI };
}

function buildTriggers(B, F) {
  const N = B.n, { o, h, l, c, v } = B, { delta, dp, cvd, meanV20, zDelta, slope, zOI } = F;
  const T = {};
  const mk = () => [new Uint8Array(N), new Uint8Array(N)];
  // pivots for F5
  const pivL = {}, pivH = {};
  for (const k of [3, 5]) {
    const pl = new Uint8Array(N), ph = new Uint8Array(N);
    for (let p = k; p + k < N; p++) {
      let isL = true, isH = true;
      for (let q = p - k; q <= p + k; q++) { if (q === p) continue; if (!(l[p] < l[q])) isL = false; if (!(h[p] > h[q])) isH = false; if (!isL && !isH) break; }
      if (isL) pl[p] = 1; if (isH) ph[p] = 1;
    }
    pivL[k] = pl; pivH[k] = ph;
  }
  for (const d of TRIG_DEFS) {
    if (d.fam === 'F0a' || d.fam === 'F0b') continue;
    const [L, S] = mk(); const P = d.params;
    switch (d.fam) {
      case 'F1': for (let i = 0; i < N; i++) { if (dp[i] >= P.theta) L[i] = 1; if (dp[i] <= -P.theta) S[i] = 1; } break;
      case 'F2': { const z = zDelta[P.W]; for (let i = 0; i < N; i++) { if (z[i] >= P.z) L[i] = 1; if (z[i] <= -P.z) S[i] = 1; } break; }
      case 'F3': for (let i = P.P; i < N; i++) { if (c[i] < o[i] && c[i] < c[i - P.P] && dp[i] >= P.theta) L[i] = 1; if (c[i] > o[i] && c[i] > c[i - P.P] && dp[i] <= -P.theta) S[i] = 1; } break;
      case 'F4': for (let i = P.L; i < N; i++) {
        let mnL = Infinity, mxH = -Infinity, mnC = Infinity, mxC = -Infinity;
        for (let k = i - P.L; k < i; k++) { if (l[k] < mnL) mnL = l[k]; if (h[k] > mxH) mxH = h[k]; if (cvd[k] < mnC) mnC = cvd[k]; if (cvd[k] > mxC) mxC = cvd[k]; }
        if (l[i] < mnL && cvd[i] > mnC) L[i] = 1; if (h[i] > mxH && cvd[i] < mxC) S[i] = 1;
      } break;
      case 'F5': { const k = P.k, pl = pivL[k], ph = pivH[k];
        for (let i = k; i < N; i++) { const p = i - k;
          if (pl[p]) { let qs = -1; for (let q = p - 1; q >= Math.max(0, p - 100); q--) if (pl[q]) { qs = q; break; } if (qs >= 0 && l[p] < l[qs] && cvd[p] > cvd[qs]) L[i] = 1; }
          if (ph[p]) { let qs = -1; for (let q = p - 1; q >= Math.max(0, p - 100); q--) if (ph[q]) { qs = q; break; } if (qs >= 0 && h[p] > h[qs] && cvd[p] < cvd[qs]) S[i] = 1; }
        } break; }
      case 'F6': { const z = slope[P.L]; for (let i = 0; i < N; i++) { if (z[i] >= P.theta) L[i] = 1; if (z[i] <= -P.theta) S[i] = 1; } break; }
      case 'F7': for (let i = P.L; i < N; i++) { let mx = -Infinity, mn = Infinity; for (let k = i - P.L; k < i; k++) { if (cvd[k] > mx) mx = cvd[k]; if (cvd[k] < mn) mn = cvd[k]; } if (cvd[i] > mx) L[i] = 1; if (cvd[i] < mn) S[i] = 1; } break;
      case 'F8': { const z = zOI[P.L]; for (let i = P.L; i < N; i++) { if (c[i] < c[i - P.L] && z[i] >= P.z) L[i] = 1; if (c[i] > c[i - P.L] && z[i] >= P.z) S[i] = 1; } break; }
      case 'F9': { const z = zOI[P.L]; for (let i = P.L; i < N; i++) { if (c[i] < c[i - P.L] && z[i] <= -P.z) L[i] = 1; if (c[i] > c[i - P.L] && z[i] <= -P.z) S[i] = 1; } break; }
      case 'F10': for (let i = 0; i < N; i++) { if (v[i] >= P.m * meanV20[i]) { if (dp[i] >= P.theta) L[i] = 1; if (dp[i] <= -P.theta) S[i] = 1; } } break;
      case 'F11': for (let i = P.N; i < N; i++) {
        let allNeg = true, allPos = true; for (let k = i - P.N; k < i; k++) { if (!(delta[k] < 0)) allNeg = false; if (!(delta[k] > 0)) allPos = false; }
        if (allNeg && delta[i] > 0) L[i] = 1; if (allPos && delta[i] < 0) S[i] = 1;
      } break;
      default: throw new Error(d.fam);
    }
    T[d.name] = [L, S];
  }
  return T;
}

// ---------------------------------------------------------------- context per (coin, tf)
const EXITS = { 1: { ks: 1.0, kt: 1.5, H: 24 }, 2: { ks: 1.0, kt: 2.0, H: 24 }, 3: { ks: 1.5, kt: 3.0, H: 24 }, 4: { ks: 2.0, kt: 4.0, H: 24 }, 5: { H: 8 }, 6: { H: 24 }, 7: { ks: 2.0, H: 96 } };
const REASON = ['', 'sl', 'tp', 'time', 'gate'];

function prepare(coin, tf, htf, OI, FUND) {
  const tfMs = TFMS[tf];
  const B = loadBars(`${coin}usdt_binance_perp_${tf}_20261130.csv.gz`);
  const N = B.n;
  for (let i = 1; i < N; i++) if (B.ms[i] - B.ms[i - 1] !== tfMs) throw new Error('gap in ' + coin + tf);
  const simStart = coin === 'sol' ? MS.simSOL : MS.simBE;
  const firstIdx = (t) => { for (let i = 0; i < N; i++) if (B.ms[i] >= t) return i; return N; };
  const startIdx = firstIdx(simStart), a = startIdx - 1;
  const idx2024 = firstIdx(MS.y2024), idx2025 = firstIdx(MS.y2025), idx2026 = firstIdx(MS.y2026);
  // gates aligned at close of each entry bar
  const { day, h4 } = htf;
  const kArr = new Uint8Array(N), sArr = new Uint8Array(N), g4L = new Uint8Array(N), g4S = new Uint8Array(N);
  let pd = -1, p4 = -1;
  for (let i = 0; i < N; i++) {
    const Ci = B.ms[i] + tfMs;
    while (pd + 1 < day.n && day.closeT[pd + 1] <= Ci) pd++;
    while (p4 + 1 < h4.n && h4.closeT[p4 + 1] <= Ci) p4++;
    const D = pd >= 0 ? day.D[pd] : 0, S = p4 >= 0 ? h4.S[p4] : 0, C = p4 >= 0 ? h4.C[p4] : 0;
    kArr[i] = D + S + C; sArr[i] = S;
    if (pd >= 0 && !Number.isNaN(day.sma[pd])) { if (day.close[pd] > day.sma[pd]) g4L[i] = 1; if (day.close[pd] < day.sma[pd]) g4S[i] = 1; }
  }
  const gateOpen = [[], []];
  for (let d = 0; d < 2; d++) for (let g = 0; g < 6; g++) {
    const G = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const k = kArr[i]; let x;
      if (g === 0) x = 1;
      else if (g === 1) x = d === 0 ? k >= 1 : k <= 2;
      else if (g === 2) x = d === 0 ? k >= 2 : k <= 1;
      else if (g === 3) x = d === 0 ? k === 3 : k === 0;
      else if (g === 4) x = d === 0 ? g4L[i] : g4S[i];
      else x = d === 0 ? sArr[i] === 1 : sArr[i] === 0;
      G[i] = x ? 1 : 0;
    }
    gateOpen[d][g] = G;
  }
  const nextG = [[], []];
  for (let d = 0; d < 2; d++) for (let g = 0; g < 6; g++) { const G = gateOpen[d][g], nx = new Int32Array(N + 1); nx[N] = N; for (let i = N - 1; i >= 0; i--) nx[i] = G[i] ? i : nx[i + 1]; nextG[d][g] = nx; }
  // F0b triggers (per gate and dir)
  const f0b = [[], []];
  for (let d = 0; d < 2; d++) for (let g = 1; g < 6; g++) { const G = gateOpen[d][g], T = new Uint8Array(N); for (let i = 1; i < N; i++) if (G[i] && !G[i - 1]) T[i] = 1; f0b[d][g] = T; }
  // features and triggers
  const F = buildFeatures(B, OI, tfMs);
  const trig = buildTriggers(B, F);
  // exit tables
  const fund = FUND;
  const sumFund = (entryT, exitT) => { // sum of rates with entryT < fms < exitT, ascending
    let lo = 0, hi = fund.n; while (lo < hi) { const m = (lo + hi) >> 1; if (fund.fms[m] <= entryT) lo = m + 1; else hi = m; }
    let s = 0; for (let k = lo; k < fund.n && fund.fms[k] < exitT; k++) s += fund.rate[k]; return s;
  };
  const mkTab = () => ({ eb: new Int32Array(N).fill(-3), px: new Float64Array(N), gross: new Float64Array(N), fund: new Float64Array(N), reason: new Uint8Array(N) });
  const tables = [[], []], x7 = [[], []];
  const { o, h, l, c } = B, atr = F.atr;
  for (let d = 0; d < 2; d++) {
    const dir = d === 0 ? 1 : -1;
    for (let x = 1; x <= 7; x++) {
      const gList = x === 7 ? [1, 2, 3, 4, 5] : [0];
      for (const g of gList) {
        const tab = mkTab(); const ex = EXITS[x]; const G = gateOpen[d][g];
        for (let i = a; i <= N - 2; i++) {
          const E = o[i + 1], A = atr[i];
          if (Number.isNaN(A)) { tab.eb[i] = -2; continue; }
          let j = -1, px = 0, rs = 0;
          if (x <= 4) {
            const stop = E - dir * ex.ks * A, take = E + dir * ex.kt * A;
            for (let jj = i + 1; jj <= i + ex.H; jj++) {
              if (jj > N - 1) break;
              if (dir === 1) {
                if (o[jj] <= stop) { j = jj; px = o[jj]; rs = 1; break; }
                if (o[jj] >= take) { j = jj; px = o[jj]; rs = 2; break; }
                if (l[jj] <= stop) { j = jj; px = stop; rs = 1; break; }
                if (h[jj] >= take) { j = jj; px = take; rs = 2; break; }
              } else {
                if (o[jj] >= stop) { j = jj; px = o[jj]; rs = 1; break; }
                if (o[jj] <= take) { j = jj; px = o[jj]; rs = 2; break; }
                if (h[jj] >= stop) { j = jj; px = stop; rs = 1; break; }
                if (l[jj] <= take) { j = jj; px = take; rs = 2; break; }
              }
              if (jj === i + ex.H) { j = jj; px = c[jj]; rs = 3; break; }
            }
          } else if (x <= 6) {
            const jj = i + ex.H; if (jj <= N - 1) { j = jj; px = c[jj]; rs = 3; }
          } else {
            const stop = E - dir * ex.ks * A;
            for (let jj = i + 1; jj <= i + ex.H; jj++) {
              if (jj > N - 1) break;
              if (dir === 1) {
                if (o[jj] <= stop) { j = jj; px = o[jj]; rs = 1; break; }
                if (l[jj] <= stop) { j = jj; px = stop; rs = 1; break; }
              } else {
                if (o[jj] >= stop) { j = jj; px = o[jj]; rs = 1; break; }
                if (h[jj] >= stop) { j = jj; px = stop; rs = 1; break; }
              }
              if (!G[jj]) { j = jj; px = c[jj]; rs = 4; break; }
              if (jj === i + ex.H) { j = jj; px = c[jj]; rs = 3; break; }
            }
          }
          if (j < 0) { tab.eb[i] = -1; continue; }
          tab.eb[i] = j; tab.px[i] = px; tab.reason[i] = rs;
          tab.gross[i] = dir * (px / E - 1);
          tab.fund[i] = dir * sumFund(B.ms[i + 1], B.ms[j] + tfMs);
        }
        if (x === 7) x7[d][g] = tab; else tables[d][x] = tab;
      }
    }
  }
  const ident = new Int32Array(N + 1); for (let i = 0; i <= N; i++) ident[i] = i;
  return { coin, tf, tfMs, B, N, a, startIdx, simStart, idx2024, idx2025, idx2026, gateOpen, nextG, f0b, trig, tables, x7, ident, F };
}

// nextT for a trigger shifted by s inside segment [a, N-1] (s = 0: the real trigger)
function buildNext(T, a, N, s, out) {
  const M = N - a; out[N] = N;
  let src = a + ((((N - 1 - a - s) % M) + M) % M);
  for (let i = N - 1; i >= a; i--) { out[i] = T[src] ? i : out[i + 1]; src--; if (src < a) src += M; }
  return out;
}
// one walk over a variant's signals; returns number of trades written to tr
function walk(nextT, G, nextG, tab, a, N, tr) {
  const eb = tab.eb; let n = 0, i = a;
  for (;;) {
    i = nextT[i]; if (i >= N - 1) break;
    if (G !== null && !G[i]) { i = nextG[i]; if (i >= N - 1) break; continue; }
    const e = eb[i];
    if (e === -1) break;
    if (e < 0) { i++; continue; }
    tr[n++] = i; i = e;
  }
  return n;
}

// ---------------------------------------------------------------- statistics
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgamma(x) { if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x); x -= 1; let s = LG[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) s += LG[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s); }
function betacf(a, b, x) {
  const FPMIN = 1e-300, EPS = 1e-15; const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= 20000; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function betai(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
function pOneSided(t, df) { const x = df / (df + t * t); const ib = betai(df / 2, 0.5, x); return t > 0 ? 0.5 * ib : 1 - 0.5 * ib; }

// full stats over trades tr[k0..k1)
function fullStats(tab, tr, k0, k1, years) {
  const n = k1 - k0;
  const res = { n, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, sd: null, t: null, p: 1, win_rate: null, pf: null, avg_hold_bars: null, trades_per_year: years > 0 ? n / years : null };
  if (n === 0) return res;
  let sg = 0, s15 = 0, s05 = 0, s0 = 0, hold = 0, wins = 0, pos = 0, neg = 0, nNeg = 0;
  for (let k = k0; k < k1; k++) {
    const i = tr[k], g = tab.gross[i], f = tab.fund[i];
    const a15 = g - 2 * 0.0015 - f, a05 = g - 2 * 0.0005 - f, a0 = g - 0 - f;
    sg += g; s15 += a15; s05 += a05; s0 += a0; hold += tab.eb[i] - i;
    if (a15 > 0) { wins++; pos += a15; } else if (a15 < 0) { nNeg++; neg += a15; }
  }
  const m = s15 / n;
  res.mean_gross = sg / n; res.mean_net_015 = m; res.mean_net_005 = s05 / n; res.mean_net_0 = s0 / n;
  res.win_rate = wins / n; res.pf = nNeg > 0 ? pos / Math.abs(neg) : null; res.avg_hold_bars = hold / n;
  if (n >= 2) {
    let ss = 0; for (let k = k0; k < k1; k++) { const i = tr[k]; const d = tab.gross[i] - 2 * 0.0015 - tab.fund[i] - m; ss += d * d; }
    const sd = Math.sqrt(ss / (n - 1)); res.sd = sd;
    if (sd > 0) { res.t = m / (sd / Math.sqrt(n)); res.p = pOneSided(res.t, n - 1); }
  }
  return res;
}
// fast stats for the null: returns [n, mean, t (NaN if null), winRate]
function fastStats(tab, tr, k0, k1, out, off) {
  const n = k1 - k0; out[off] = n; out[off + 1] = NaN; out[off + 2] = NaN; out[off + 3] = NaN;
  if (n === 0) return;
  let s = 0, w = 0; for (let k = k0; k < k1; k++) { const i = tr[k]; const x = tab.gross[i] - 2 * 0.0015 - tab.fund[i]; s += x; if (x > 0) w++; }
  const m = s / n; out[off + 1] = m; out[off + 3] = w / n;
  if (n >= 2) { let ss = 0; for (let k = k0; k < k1; k++) { const i = tr[k]; const d = tab.gross[i] - 2 * 0.0015 - tab.fund[i] - m; ss += d * d; } const sd = Math.sqrt(ss / (n - 1)); if (sd > 0) out[off + 2] = m / (sd / Math.sqrt(n)); }
}
function splitIdx(tr, k0, k1, ctx, idx) { // first k with entry index (tr[k]+1) >= idx
  let lo = k0, hi = k1; while (lo < hi) { const m = (lo + hi) >> 1; if (tr[m] + 1 < idx) lo = m + 1; else hi = m; } return lo;
}
function bh(pvals, m) { // returns k* and sorted order
  const ord = Array.from({ length: m }, (_, i) => i).sort((x, y) => pvals[x] - pvals[y] || x - y);
  let k = 0; for (let r = 1; r <= m; r++) if (pvals[ord[r - 1]] <= 0.05 * r / m) k = r;
  return { k, ord };
}

// ---------------------------------------------------------------- variants (canonical order)
const V = [];
for (const tf of ['15m', '1h']) for (const dir of ['L', 'S']) for (let ti = 0; ti < TRIG_DEFS.length; ti++) {
  const td = TRIG_DEFS[ti];
  for (let g = 0; g < 6; g++) for (let x = 1; x <= 7; x++) {
    if (td.fam === 'F0b') { if (g === 0) continue; } else if (x === 7 && g === 0) continue;
    V.push({ idx: V.length + 1, id: `${tf}_${dir}_G${g}_${td.name}_X${x}`, tf, dir, gate: `G${g}`, g, family: td.fam, trigger: td.name, ti, params: td.params, exit: `X${x}`, x, isTrig: td.fam !== 'F0a' && td.fam !== 'F0b' });
  }
}
const m = V.length;
const nTrigVar = V.filter((v) => v.isTrig).length;
if (m !== 6536 || nTrigVar !== 6232) throw new Error(`variant count ${m} ${nTrigVar}`);
const cellKey = (v) => `${v.tf}_${v.dir}_${v.gate}_${v.exit}`;
const baseOf = {}; for (const v of V) if (v.family === 'F0a') baseOf[cellKey(v)] = v.idx - 1;
for (const v of V) if (v.isTrig) { v.base = baseOf[cellKey(v)]; if (v.base === undefined) throw new Error('no base ' + v.id); }

function variantNext(ctx, v, s, buf) {
  const d = v.dir === 'L' ? 0 : 1;
  if (v.family === 'F0a') return ctx.ident;
  if (v.family === 'F0b') return buildNext(ctx.f0b[d][v.g], ctx.a, ctx.N, 0, buf);
  return buildNext(ctx.trig[v.trigger][d], ctx.a, ctx.N, s, buf);
}
function variantTab(ctx, v) { const d = v.dir === 'L' ? 0 : 1; return v.x === 7 ? ctx.x7[d][v.g] : ctx.tables[d][v.x]; }
function variantGate(ctx, v) { const d = v.dir === 'L' ? 0 : 1; return v.g === 0 ? [null, null] : [ctx.gateOpen[d][v.g], ctx.nextG[d][v.g]]; }

// ---------------------------------------------------------------- sanity checks
const sanity = { trades_checked: 0, overlap_violations: 0, entry_not_next_open: 0, exit_outside_bar: 0, exit_before_entry: 0, entry_before_sim_start: 0, cost_formula_violations: 0, gate_x7_violations: 0, signal_not_valid: 0 };
function checkTrades(ctx, v, tab, tr, n) {
  const { B, N } = ctx; const d = v.dir === 'L' ? 0 : 1; let prevExit = -1;
  const T = v.family === 'F0a' ? null : v.family === 'F0b' ? ctx.f0b[d][v.g] : ctx.trig[v.trigger][d];
  const G = v.g === 0 ? null : ctx.gateOpen[d][v.g];
  for (let k = 0; k < n; k++) {
    const i = tr[k], j = tab.eb[i], px = tab.px[i]; sanity.trades_checked++;
    if (i + 1 <= prevExit) sanity.overlap_violations++;
    if (j <= i || j > N - 1) sanity.exit_before_entry++;
    if (B.ms[i + 1] < ctx.simStart) sanity.entry_before_sim_start++;
    if (px < B.l[j] - 1e-9 * px || px > B.h[j] + 1e-9 * px) sanity.exit_outside_bar++;
    const E = B.o[i + 1]; const g = (d === 0 ? 1 : -1) * (px / E - 1); if (Math.abs(g - tab.gross[i]) > 1e-15) sanity.entry_not_next_open++;
    const net = tab.gross[i] - 0.003 - tab.fund[i]; if (!(net < tab.gross[i] - tab.fund[i])) sanity.cost_formula_violations++;
    if (v.x === 7 && tab.reason[i] === 4 && G[j]) sanity.gate_x7_violations++;
    if ((T && !T[i]) || (G && !G[i])) sanity.signal_not_valid++;
    prevExit = j;
  }
}

// ---------------------------------------------------------------- main
const coinData = {};
function loadCoin(coin) {
  const FUND = loadFunding(`${coin}usdt_binance_perp_funding_20261130.csv`);
  const OI = loadOI(`${coin}usdt_perp_metrics_5m_vision.csv`, coin);
  const B1h = loadBars(`${coin}usdt_binance_perp_1h_20261130.csv.gz`); inputs.pop(); // recorded again by prepare('1h')
  const htf = htfForCoin(B1h);
  return { FUND, OI, htf };
}

const results = V.map(() => ({ btc: null, eth: null, sol: null }));
const tr = new Int32Array(260000);
const nextBuf = new Int32Array(260001);
const expectedIdx = { btc: { '15m': [34393, 151225], '1h': [8599, 37807] }, eth: { '15m': [26753, 143585], '1h': [6689, 35897] }, sol: { '15m': [21956, 115556], '1h': [5489, 28889] } };
const splitChecks = [];
const firstOITrade = { btc: null, eth: null, sol: null };

function realPass(ctx) {
  const coin = ctx.coin; const endYears = (MS.end - MS.y2024) / YEAR_MS;
  const ex = expectedIdx[coin][ctx.tf];
  splitChecks.push({ coin, tf: ctx.tf, start_idx: ctx.startIdx, idx_2024: ctx.idx2024, expected: ex, ok: ctx.startIdx === ex[0] && ctx.idx2024 === ex[1] });
  for (const v of V) {
    if (v.tf !== ctx.tf) continue;
    const nextT = variantNext(ctx, v, 0, nextBuf); const tab = variantTab(ctx, v); const [G, NG] = variantGate(ctx, v);
    const n = walk(nextT, G, NG, tab, ctx.a, ctx.N, tr);
    checkTrades(ctx, v, tab, tr, n);
    const k24 = splitIdx(tr, 0, n, ctx, ctx.idx2024), k25 = splitIdx(tr, 0, n, ctx, ctx.idx2025), k26 = splitIdx(tr, 0, n, ctx, ctx.idx2026);
    const yr = (k0, k1, from, to) => { const s = fullStats(tab, tr, k0, k1, (to - from) / YEAR_MS); return { n: s.n, mean_net_015: s.mean_net_015, t: s.t, win_rate: s.win_rate }; };
    const years = { 2024: yr(k24, k25, MS.y2024, MS.y2025), 2025: yr(k25, k26, MS.y2025, MS.y2026), 2026: yr(k26, n, MS.y2026, MS.end) };
    const out = coin === 'btc'
      ? { research: fullStats(tab, tr, 0, k24, (MS.y2024 - ctx.simStart) / YEAR_MS), holdout: fullStats(tab, tr, k24, n, endYears), years }
      : { full: fullStats(tab, tr, 0, n, (MS.end - ctx.simStart) / YEAR_MS), holdout: fullStats(tab, tr, k24, n, endYears), years };
    results[v.idx - 1][coin] = out;
    if ((v.family === 'F8' || v.family === 'F9') && n > 0) { const t0 = ctx.B.ms[tr[0] + 1]; if (firstOITrade[coin] === null || t0 < firstOITrade[coin]) firstOITrade[coin] = t0; }
  }
}

// null arrays: per replicate, per variant: resN resMean resT resP resWin hoN hoMean hoT hoWin
const NF = 9;
const nullStore = Array.from({ length: R }, () => new Float64Array(m * NF).fill(NaN));
const nullMeta = Array.from({ length: R }, (_, k) => { const r = k + 1; const g = mulberry32(20261203 + r); const u1 = g(), u2 = g(); return { r, seed: 20261203 + r, u1, u2 }; });
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const expectedSeg = { '15m': [34392, 253465, 219073], '1h': [8598, 63367, 54769] };
const segChecks = [];

function nullPass(ctx) {
  const tf = ctx.tf, a = ctx.a, N = ctx.N, M = N - a, Dm = DM[tf];
  const es = expectedSeg[tf]; segChecks.push({ tf, a, N, M, expected: es, ok: a === es[0] && N === es[1] && M === es[2] });
  // shift correctness check on one trigger
  { const T = ctx.trig.F1a[0]; const s = Dm + 12345; const nx = buildNext(T, a, N, s, new Int32Array(N + 1)); let bad = 0;
    for (let i = a; i < N; i++) { const want = T[a + (((i - a - s) % M) + M) % M]; const got = nx[i] === i ? 1 : 0; if (want !== got) bad++; }
    segChecks.push({ tf, shift_check_mismatches: bad }); }
  const vs = V.filter((v) => v.tf === tf && v.isTrig);
  // group by (trigger, dir)
  const groups = new Map(); for (const v of vs) { const k = v.trigger + '|' + v.dir; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(v); }
  const tmp = new Float64Array(8);
  for (let r = 0; r < R; r++) {
    const u = tf === '15m' ? nullMeta[r].u1 : nullMeta[r].u2;
    const s = Dm + Math.floor(u * (M - 2 * Dm + 1));
    nullMeta[r]['s_' + tf] = s;
    const st = nullStore[r];
    for (const [, list] of groups) {
      const v0 = list[0]; const d = v0.dir === 'L' ? 0 : 1;
      const nextT = buildNext(ctx.trig[v0.trigger][d], a, N, s, nextBuf);
      for (const v of list) {
        const tab = variantTab(ctx, v); const [G, NG] = variantGate(ctx, v);
        const n = walk(nextT, G, NG, tab, a, N, tr);
        const k24 = splitIdx(tr, 0, n, ctx, ctx.idx2024);
        fastStats(tab, tr, 0, k24, tmp, 0); fastStats(tab, tr, k24, n, tmp, 4);
        const o = (v.idx - 1) * NF;
        st[o] = tmp[0]; st[o + 1] = tmp[1]; st[o + 2] = tmp[2]; st[o + 4] = tmp[3];
        st[o + 3] = tmp[0] >= 100 && !Number.isNaN(tmp[2]) ? pOneSided(tmp[2], tmp[0] - 1) : 1; // eligible p, else 1
        st[o + 5] = tmp[4]; st[o + 6] = tmp[5]; st[o + 7] = tmp[6]; st[o + 8] = tmp[7];
      }
    }
    if ((r + 1) % 10 === 0) log(`null ${tf} replicate ${r + 1}/${R}`);
  }
}

// grid statistics S1..S6 from arrays
function gridStats(get) { // get(idx0) -> {rn, rm, rt, rp, rw, hn, hm, ht, hw}
  let S1 = -Infinity, best = -1, S2 = 0, S3 = 0, S4 = 0, S6 = 0, S6w = 0, p05 = 0;
  const pv = new Float64Array(m);
  for (let k = 0; k < m; k++) { const s = get(k); pv[k] = s.rn >= 100 && s.rt !== null ? s.rp : 1; if (s.rn >= 100 && s.rp < 0.05) p05++; }
  const { k: bhk, ord } = bh(pv, m);
  const bhSet = new Uint8Array(m); for (let r = 0; r < bhk; r++) bhSet[ord[r]] = 1;
  let S5 = 0;
  for (const v of V) {
    if (!v.isTrig) continue; const k = v.idx - 1; const s = get(k);
    const elig = s.rn >= 100;
    if (elig && s.rt !== null && s.rt > S1) { S1 = s.rt; best = k; }
    if (elig && s.rt !== null && s.rt >= 2) S2++;
    const hOK = s.hn >= 50 && s.ht !== null && s.ht >= 2;
    if (hOK) S3++;
    if (elig && s.rt !== null && s.rt >= 2 && hOK) S4++;
    if (bhSet[k]) S5++;
    const b = get(v.base);
    if (s.rn >= 100 && s.hn >= 50 && b.rn >= 100 && b.hn >= 50) {
      if (s.rm - b.rm > 0 && s.hm - b.hm > 0) S6++;
      if (s.rw - b.rw > 0 && s.hw - b.hw > 0) S6w++;
    }
  }
  return { S1, best, S2, S3, S4, S5, S6, S6_win: S6w, bh_k: bhk, n_p05_eligible: p05, bhSet };
}

const nn = (x) => (Number.isNaN(x) ? null : x);
function realGet(k) { const b = results[k].btc; return { rn: b.research.n, rm: b.research.mean_net_015, rt: b.research.t, rp: b.research.p, rw: b.research.win_rate, hn: b.holdout.n, hm: b.holdout.mean_net_015, ht: b.holdout.t, hw: b.holdout.win_rate }; }

(function main() {
  log('variants', m, 'trigger variants', nTrigVar, 'R', R);
  // ---- BTC
  const btc = loadCoin('btc'); coinData.btc = btc;
  const btcCtx = {};
  for (const tf of ['15m', '1h']) {
    const ctx = prepare('btc', tf, btc.htf, btc.OI, btc.FUND); log('prepared btc', tf, 'N', ctx.N);
    realPass(ctx); log('real btc', tf);
    nullPass(ctx); log('null btc', tf);
    btcCtx[tf] = ctx;
  }
  // ---- real-grid selection on BTC research
  const real = gridStats(realGet);
  for (const v of V) { const k = v.idx - 1; const b = results[k].btc; v.eligible = b.research.n >= 100; v.bh = !!real.bhSet[k]; }
  const byT = V.filter((v) => v.eligible && results[v.idx - 1].btc.research.t !== null).sort((x, y) => results[y.idx - 1].btc.research.t - results[x.idx - 1].btc.research.t || x.idx - y.idx);
  const top20 = byT.filter((v) => results[v.idx - 1].btc.research.t > 0).slice(0, 20);
  const top50 = byT.slice(0, 50);
  const top50Set = new Set(top50.map((v) => v.idx));
  // ---- trades of top-50 (BTC now, ETH/SOL during their pass)
  const csv = ['id,coin,period,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0'];
  const dumpTrades = (ctx) => {
    for (const v of top50) {
      if (v.tf !== ctx.tf) continue;
      const nextT = variantNext(ctx, v, 0, nextBuf); const tab = variantTab(ctx, v); const [G, NG] = variantGate(ctx, v);
      const n = walk(nextT, G, NG, tab, ctx.a, ctx.N, tr);
      for (let k = 0; k < n; k++) {
        const i = tr[k], j = tab.eb[i]; const em = ctx.B.ms[i + 1];
        const period = em >= MS.y2024 ? 'holdout' : ctx.coin === 'btc' ? 'research' : 'full_pre2024';
        const g = tab.gross[i], f = tab.fund[i];
        csv.push([v.id, ctx.coin, period, ctx.B.ms[i], em, ctx.B.o[i + 1], ctx.B.ms[j] + ctx.tfMs, tab.px[i], REASON[tab.reason[i]], g, f, g - 2 * 0.0015 - f, g - 2 * 0.0005 - f, g - f].join(','));
      }
    }
  };
  dumpTrades(btcCtx['15m']); dumpTrades(btcCtx['1h']);
  delete btcCtx['15m']; delete btcCtx['1h'];
  // ---- ETH, SOL
  for (const coin of ['eth', 'sol']) {
    const cd = loadCoin(coin);
    for (const tf of ['15m', '1h']) { const ctx = prepare(coin, tf, cd.htf, cd.OI, cd.FUND); log('prepared', coin, tf); realPass(ctx); dumpTrades(ctx); log('real', coin, tf); }
    coinData[coin] = { OI: cd.OI };
  }
  // ---- verdicts
  const holdSet = new Set([...top20.map((v) => v.idx), ...V.filter((v) => v.bh).map((v) => v.idx)]);
  const passList = [], lenList = [];
  for (const v of V) {
    const R0 = results[v.idx - 1]; const b = R0.btc, e = R0.eth, s = R0.sol;
    v.in_holdout_set = holdSet.has(v.idx);
    const cA = v.bh && b.research.mean_net_015 > 0;
    const cB = b.holdout.n >= 50 && b.holdout.mean_net_015 > 0 && b.holdout.t !== null && b.holdout.t >= 2;
    const cC = e.holdout.n >= 30 && e.holdout.mean_net_015 > 0;
    const cD = s.holdout.n >= 30 && s.holdout.mean_net_015 > 0;
    v.checks = { a_bh_and_research_mean_pos: cA, b_btc_holdout: cB, c_eth_holdout: cC, d_sol_holdout: cD };
    v.pass = v.in_holdout_set && cA && cB && cC && cD;
    v.lenient = b.research.n >= 100 && b.research.t !== null && b.research.t >= 2 && b.holdout.n >= 50 && b.holdout.mean_net_015 > 0 && b.holdout.t !== null && b.holdout.t >= 1.5 && ((e.holdout.n >= 30 && e.holdout.mean_net_015 > 0) || (s.holdout.n >= 30 && s.holdout.mean_net_015 > 0));
    if (v.pass) passList.push(v); if (v.lenient) lenList.push(v);
  }
  // ---- null statistics
  const nullRows = [];
  for (let r = 0; r < R; r++) {
    const st = nullStore[r];
    const get = (k) => {
      const v = V[k]; if (!v.isTrig) return realGet(k);
      const o = k * NF; return { rn: st[o], rm: nn(st[o + 1]), rt: nn(st[o + 2]), rp: st[o + 3], rw: nn(st[o + 4]), hn: st[o + 5], hm: nn(st[o + 6]), ht: nn(st[o + 7]), hw: nn(st[o + 8]) };
    };
    const g = gridStats(get);
    nullRows.push({ r: nullMeta[r].r, seed: nullMeta[r].seed, s_15m: nullMeta[r].s_15m, s_1h: nullMeta[r].s_1h, S1: g.S1 === -Infinity ? null : g.S1, S1_raw: g.S1 === -Infinity ? null : String(g.S1), S2: g.S2, S3: g.S3, S4: g.S4, S5: g.S5, S6: g.S6, bh_k: g.bh_k, best_id: g.best >= 0 ? V[g.best].id : null, S6_win: g.S6_win, n_p05_eligible: g.n_p05_eligible, u1: nullMeta[r].u1, u2: nullMeta[r].u2 });
  }
  const distr = (key, realVal) => {
    const vals = nullRows.map((x) => (x[key] === null ? -Infinity : x[key])).sort((p, q) => p - q);
    const rv = realVal === null ? -Infinity : realVal;
    const ge = vals.filter((x) => x >= rv).length;
    const fin = (x) => (x === -Infinity ? null : x);
    return { real: fin(rv), null_min: fin(vals[0]), null_median: vals.length >= 51 ? (vals[49] + vals[50]) / 2 : null, null_p95: vals.length >= 95 ? fin(vals[94]) : null, null_max: fin(vals[vals.length - 1]), null_ge_real: ge, empirical_p: (1 + ge) / (R + 1) };
  };
  const realS = { S1: real.S1 === -Infinity ? null : real.S1, S2: real.S2, S3: real.S3, S4: real.S4, S5: real.S5, S6: real.S6, S6_win: real.S6_win, n_p05_eligible: real.n_p05_eligible };
  const nullSummary = {};
  for (const k of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S6_win', 'n_p05_eligible']) nullSummary[k] = distr(k, realS[k]);
  const p95S1 = nullSummary.S1.null_p95;
  const verdictChance = real.S4 > 0 && nullSummary.S4.empirical_p <= 0.05;
  nullSummary.S1_real_raw = real.S1 === -Infinity ? null : String(real.S1);
  nullSummary.best_real_id = real.best >= 0 ? V[real.best].id : null;
  nullSummary.verdict_beyond_chance = verdictChance ? 'yes' : 'no';
  nullSummary.verdict_rule = 'yes only if real S4 > 0 and p(S4) <= 0.05';
  // ---- working patterns (section 13)
  const working = [], trendOnlyPass = [];
  for (const v of passList) {
    const b = results[v.idx - 1].btc;
    if (!v.isTrig) { trendOnlyPass.push(v.id); continue; }
    const base = results[v.base].btc;
    const beatsNull = p95S1 !== null && b.research.t > p95S1;
    const beatsBase = b.research.mean_net_015 > base.research.mean_net_015 && b.holdout.mean_net_015 > base.holdout.mean_net_015;
    v.working_checks = { beats_null_p95_S1: beatsNull, beats_F0a_both_parts: beatsBase };
    if (beatsNull && beatsBase) working.push(v.id);
  }
  // ---- paired summary (section 11)
  const paired = { pairs_total: 0, valid: 0, dmean_pos_both: 0, dwin_pos_both: 0, per_family: {}, e3_gates_G1_G3: { valid: 0, dmean_pos_both: 0, dwin_pos_both: 0 }, by_tf_dir: {} };
  for (const v of V) {
    if (!v.isTrig) continue; paired.pairs_total++;
    const s = results[v.idx - 1].btc, b = results[v.base].btc;
    const fam = paired.per_family[v.family] || (paired.per_family[v.family] = { pairs: 0, valid: 0, dmean_pos_both: 0, dwin_pos_both: 0, mean_dmean_research: 0, mean_dmean_holdout: 0 });
    fam.pairs++;
    const valid = s.research.n >= 100 && s.holdout.n >= 50 && b.research.n >= 100 && b.holdout.n >= 50;
    if (!valid) continue;
    const dmR = s.research.mean_net_015 - b.research.mean_net_015, dmH = s.holdout.mean_net_015 - b.holdout.mean_net_015;
    const dwR = s.research.win_rate - b.research.win_rate, dwH = s.holdout.win_rate - b.holdout.win_rate;
    const pm = dmR > 0 && dmH > 0, pw = dwR > 0 && dwH > 0;
    paired.valid++; if (pm) paired.dmean_pos_both++; if (pw) paired.dwin_pos_both++;
    fam.valid++; if (pm) fam.dmean_pos_both++; if (pw) fam.dwin_pos_both++; fam.mean_dmean_research += dmR; fam.mean_dmean_holdout += dmH;
    if (v.g >= 1 && v.g <= 3) { const e = paired.e3_gates_G1_G3; e.valid++; if (pm) e.dmean_pos_both++; if (pw) e.dwin_pos_both++; }
    const td = `${v.tf}_${v.dir}`; const q = paired.by_tf_dir[td] || (paired.by_tf_dir[td] = { valid: 0, dmean_pos_both: 0, dwin_pos_both: 0 }); q.valid++; if (pm) q.dmean_pos_both++; if (pw) q.dwin_pos_both++;
  }
  for (const f of Object.values(paired.per_family)) { f.share_dmean_pos_both = f.valid ? f.dmean_pos_both / f.valid : null; f.share_dwin_pos_both = f.valid ? f.dwin_pos_both / f.valid : null; if (f.valid) { f.mean_dmean_research /= f.valid; f.mean_dmean_holdout /= f.valid; } else { f.mean_dmean_research = null; f.mean_dmean_holdout = null; } }
  paired.null_S6 = nullSummary.S6; paired.null_S6_win = nullSummary.S6_win;
  // ---- summary tables
  const brief = (v) => {
    const r0 = results[v.idx - 1]; const b = r0.btc, e = r0.eth, s = r0.sol;
    return { idx: v.idx, id: v.id, research: { n: b.research.n, mean_net_015: b.research.mean_net_015, mean_net_005: b.research.mean_net_005, mean_net_0: b.research.mean_net_0, t: b.research.t, p: b.research.p, win_rate: b.research.win_rate }, holdout: { n: b.holdout.n, mean_net_015: b.holdout.mean_net_015, t: b.holdout.t, win_rate: b.holdout.win_rate }, eth_holdout: { n: e.holdout.n, mean_net_015: e.holdout.mean_net_015, t: e.holdout.t }, sol_holdout: { n: s.holdout.n, mean_net_015: s.holdout.mean_net_015, t: s.holdout.t }, bh: v.bh, pass: v.pass, lenient: v.lenient };
  };
  const top10win = V.filter((v) => v.eligible && results[v.idx - 1].btc.research.win_rate !== null).sort((x, y) => results[y.idx - 1].btc.research.win_rate - results[x.idx - 1].btc.research.win_rate || x.idx - y.idx).slice(0, 10).map(brief);
  const baselines = V.filter((v) => !v.isTrig).map(brief);
  const costSens = {};
  for (const key of ['mean_net_015', 'mean_net_005', 'mean_net_0', 'mean_gross']) {
    costSens[key] = { eligible_research_pos: V.filter((v) => v.eligible && results[v.idx - 1].btc.research[key] > 0).length, eligible_research_and_holdout_pos: V.filter((v) => v.eligible && results[v.idx - 1].btc.research[key] > 0 && results[v.idx - 1].btc.holdout.n >= 50 && results[v.idx - 1].btc.holdout[key] > 0).length };
  }
  const p05all = V.filter((v) => results[v.idx - 1].btc.research.p < 0.05).length;
  const summary = {
    m, trigger_variants: nTrigVar, baseline_variants: m - nTrigVar, bh_k: real.bh_k,
    p_lt_005_uncorrected: { eligible: real.n_p05_eligible, all_variants_any_n: p05all, null_eligible_median: nullSummary.n_p05_eligible.null_median, null_eligible_p95: nullSummary.n_p05_eligible.null_p95 },
    holdout_set: [...holdSet].sort((x, y) => x - y).map((i) => { const v = V[i - 1]; return { ...brief(v), checks: v.checks }; }),
    pass: passList.map((v) => v.id), lenient: lenList.map(brief), working_patterns: working, trend_only_pass: trendOnlyPass,
    top50_by_research_t: top50.map(brief), top10_by_research_win_rate: top10win, baselines_F0a_F0b: baselines,
    paired_delta: paired, null: nullSummary, cost_sensitivity: costSens,
    first_F8_F9_trade_entry_ms: firstOITrade,
    first_F8_F9_trade_entry_utc: Object.fromEntries(Object.entries(firstOITrade).map(([k, x]) => [k, x === null ? null : new Date(x).toISOString()])),
  };
  // ---- ambiguities resolved (recorded)
  summary.ambiguities = [
    'avg_hold_bars = exitBar j - signal bar i (entry bar i+1 open to exit bar j close, inclusive = j - i bars).',
    'trades_per_year = n / period length in years (365.25 d): BTC research from simulation start to 2024-01-01, holdout/full to end of data 1796083200000.',
    'zOI_L population sd uses the same formula as zDelta: sqrt(max(0, sumsq/200 - m*m)) with ascending sums (plan gives the formula only for zDelta).',
    'top-50 by research t (summary and trades CSV) = eligible variants (BTC research n >= 100) with non-null t, sorted by t desc, ties by canonical index; no t > 0 requirement (top-20 for the holdout set keeps t > 0).',
    'trades CSV period labels: BTC entries before 2024 = research, ETH/SOL entries before 2024 = full_pre2024, all coins from 2024 = holdout (ETH/SOL full = full_pre2024 + holdout).',
    'S1/S2/S4 and BH use eligible variants with a non-null t (sd > 0); eligible variant with t = null enters BH with p = 1.',
    'p < 0.05 uncorrected count is reported for eligible variants (as used for BH) and for all variants regardless of n; null comparison uses the eligible count over all 6,536 (baselines identical to real).',
    'S6 counts pairs with dmean > 0 on both BTC research and holdout; null additionally reports S6_win (dwin > 0 on both).',
    'win_rate counts net_015 > 0; pf = sum of positive net_015 / |sum of negative net_015|, null if there is no negative trade.',
    'X1-X4 on bar j = i+1: step (1)/(2) on o[i+1] = E can trigger only if ATR = 0 (stop = take = E); kept literally.',
    'X7 time exit at j = i+96 is checked after the gate-close check on the same bar, as listed in the plan.',
    'OI rows with ms > 1796083200000 are dropped for all coins (only BTC has such rows).',
    'Period years for BTC holdout years 2024/2025/2026 use entry time; 2026 = [2026-01-01, end).',
    'Null replicates reuse the real F0a/F0b statistics (not shifted), so the null BH runs over 6,536 p-values with 304 fixed baselines.',
    'JSON rounds t to 4 decimals (plan section 12) but reconciliation wants S1 within 1e-9: null rows also carry S1_raw and summary.null carries S1_real_raw as full-precision strings.',
    'Real grid trigger arrays use the same shifted-next builder with s = 0, so the real and null code paths are identical.',
  ];
  summary.sanity = { ...sanity, split_checks: splitChecks, null_segment_checks: segChecks, variant_count_ok: m === 6536 && nTrigVar === 6232, oi_cleaning: { btc: coinData.btc.OI.dropped, eth: coinData.eth.OI.dropped, sol: coinData.sol.OI.dropped } };
  // ---- write
  const runSec = (Date.now() - T_START) / 1000;
  const variantsOut = V.map((v) => { const r0 = results[v.idx - 1]; return { idx: v.idx, id: v.id, tf: v.tf, dir: v.dir, gate: v.gate, family: v.family, trigger: v.trigger, params: v.params, exit: v.exit, btc: r0.btc, eth: r0.eth, sol: r0.sol, eligible: v.eligible, bh: v.bh, in_holdout_set: v.in_holdout_set, pass: v.pass, lenient: v.lenient }; });
  const T4 = new Set(['t', 'pf', 'S1', 'real_t']);
  const replacer = function (key, val) {
    if (typeof val !== 'number') return val;
    if (!Number.isFinite(val)) return null;
    if (Number.isInteger(val)) return val;
    const k = this && Array.isArray(this) ? '' : key;
    const parentIsS1 = this && this.__s1;
    if (T4.has(k) || (parentIsS1 && k !== 'empirical_p')) return Math.round(val * 1e4) / 1e4;
    return Math.round(val * 1e8) / 1e8;
  };
  // mark t-valued distribution objects (S1) for 4-decimal rounding
  Object.defineProperty(nullSummary.S1, '__s1', { value: true, enumerable: false });
  const meta = { plan: PLAN, builder: 'A', inputs, m, R, run_time: new Date().toISOString(), runtime_seconds: runSec, node: process.version };
  fs.writeFileSync(path.join(OUTDIR, 'results_A.json'), JSON.stringify({ meta, summary, variants: variantsOut }, replacer));
  fs.writeFileSync(path.join(OUTDIR, 'null_A.json'), JSON.stringify(nullRows, replacer, 1));
  fs.writeFileSync(path.join(OUTDIR, 'trades_A_top.csv.gz'), zlib.gzipSync(csv.join('\n') + '\n'));
  log('done. bh_k', real.bh_k, 'pass', passList.length, 'lenient', lenList.length, 'S4 real', real.S4, 'p(S4)', nullSummary.S4.empirical_p, 'trades rows', csv.length - 1);
})();
