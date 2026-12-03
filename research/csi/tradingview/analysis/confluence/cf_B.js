#!/usr/bin/env node
'use strict';
// cf_B.js - builder B for PREREGISTRATION_CONFLUENCE.md.
// Usage (from research/csi/tradingview): node analysis/confluence/cf_B.js exports/big/wyckoff analysis/confluence
// Plain Node v24, no npm packages. Worker threads process symbols in parallel; every accumulation that crosses symbols
// is merged on the main thread in ascending symbol order (deterministic). Base series, B anchor (T7R3), exits, funding,
// parsing and the two-way t machinery are adapted from this builder's own analysis/wyckoff/wy_B.js (allowed by the
// workflow task; recorded in meta.deviations).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const os = require('os');
const { Worker, isMainThread, parentPort } = require('worker_threads');

const PLAN = 'PREREGISTRATION_CONFLUENCE.md';
const HOUR = 3600000;
const END_MS = 1796079600000;
const R_START = 1577836800000, H_START = 1704067200000, H_END = 1796083200000;
const weekOf = (ms) => Math.floor((ms - 345600000) / 604800000);
const WK0 = weekOf(R_START);
const NWK = weekOf(H_END - 1) - WK0 + 1;
const WK_H = weekOf(H_START) - WK0;
const NMON = 83; // 2020-01 .. 2026-11
const monthOf = (ms) => { const d = new Date(ms); return (d.getUTCFullYear() - 2020) * 12 + d.getUTCMonth(); };
const yearOf = (ms) => new Date(ms).getUTCFullYear() - 2020;
const M_H0 = 48, M_L12 = 71, M_O0 = 26; // 2024-01, 2025-12, 2022-03

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const EXPECT_HASH = { manifest: '7bedd52908d7d3d4b4054ae2d982d619324f23212ba1c95c946d0df1f0f8c687', manifest_bytes: 1019969, k1h: 'bec094b8fcffdcd92afeae51a65f5355ac15f5bafe2fb05fc65186d6d3cf4f6c', oi1h: 'dceebb7cd9ad5f1a0e570375a2e878cdf4037cc823caa04494870c56cc9d82e6', funding: '810b3645046c72fcee3290a48ef91a1699bc16d18e7d2ae1510e4446cdd2ec59' };

// exits Z1..Z6: kind 0 = time only, 1 = ATR stop/take, 2 = swing stop + % take
const ZCAP = [8, 24, 24, 72, 72, 168];
const ZKIND = [0, 1, 0, 2, 0, 2];
const ZTAKE = [0, 0, 0, 1.10, 0, 1.20];
const ZTAKE_S = [0, 0, 0, 0.90, 0, 0.80];
const BLK_NAMES = ['W1', 'W2', 'W3', 'C1', 'G1'];
const BLK_COL = [0, 1, 2, 4, 5]; // mask bit -> column in the 6-block event array (W1,W2,W3,W4,C1,G1)
const NSD = 256, NV = 1536, NVF = 768;
const sdOf = (f, d, an, m) => ((f * 2 + d) * 2 + an) * 32 + m;
const maskNames = (m) => BLK_NAMES.filter((_, b) => (m >> b) & 1);
const bitCount = (m) => { let c = 0; for (let b = 0; b < 5; b++) c += (m >> b) & 1; return c; };
const VARS = [];
for (let f = 0; f < 2; f++) for (let d = 0; d < 2; d++) for (let an = 0; an < 2; an++) for (let m = 0; m < 32; m++) for (let x = 0; x < 6; x++) {
  const id = `${'MO'[f]}_${'LS'[d]}_${'PB'[an]}_${String(m).padStart(2, '0')}_Z${x + 1}`;
  const spelled = `${'MO'[f]}:${'LS'[d]}_${'PB'[an]}${m ? '+' + maskNames(m).join('+') : ''}${f ? '+W4' : ''}_Z${x + 1}`;
  VARS.push({ idx: VARS.length + 1, id, spelled, f, d, an, m, x, sd: sdOf(f, d, an, m) });
}
if (VARS.length !== NV) throw new Error('variant count');
const FAM_NAME = ['P-L', 'B-L', 'P-S', 'B-S']; // fi = d*2 + an
const CELLS = ['RA', 'HA', 'RB', 'HB'];
const CELLMASK = { RA: 1, HA: 2, RB: 4, HB: 8, R: 5, H: 10 };

// ---------------------------------------------------------------- generic helpers
function prefix(arr, L) { const P = new Float64Array(L + 1); for (let i = 0; i < L; i++) P[i + 1] = P[i] + arr[i]; return P; }
function slidingMax(a, w, L) {
  const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0;
  for (let i = 0; i < L; i++) { while (tl > hd && a[dq[tl - 1]] <= a[i]) tl--; dq[tl++] = i; if (dq[hd] <= i - w) hd++; if (i >= w - 1) out[i] = a[dq[hd]]; }
  return out;
}
function slidingMin(a, w, L) {
  const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0;
  for (let i = 0; i < L; i++) { while (tl > hd && a[dq[tl - 1]] >= a[i]) tl--; dq[tl++] = i; if (dq[hd] <= i - w) hd++; if (i >= w - 1) out[i] = a[dq[hd]]; }
  return out;
}
const fin = (x) => (Number.isFinite(x) ? x : NaN);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function median(sorted) { const n = sorted.length; if (!n) return null; return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2; }
function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }

// t distribution (regularized incomplete beta, as in WY / grid_A.js description)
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

// ---------------------------------------------------------------- file parsing
const KHDR = 'ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume';
function parseK(raw, name) {
  const s = raw.toString('latin1'); const lines = s.split('\n');
  if (lines[0].trim() !== KHDR) throw new Error('bad k1h header ' + name);
  let cnt = 0; for (let i = 1; i < lines.length; i++) if (lines[i].trim().length) cnt++;
  const K = { n: cnt, ms: new Float64Array(cnt), o: new Float64Array(cnt), h: new Float64Array(cnt), l: new Float64Array(cnt), c: new Float64Array(cnt), v: new Float64Array(cnt), qv: new Float64Array(cnt), tb: new Float64Array(cnt) };
  let k = 0;
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i].trim(); if (!ln.length) continue; const f = ln.split(',');
    K.ms[k] = Number(f[0]); K.o[k] = Number(f[1]); K.h[k] = Number(f[2]); K.l[k] = Number(f[3]); K.c[k] = Number(f[4]); K.v[k] = Number(f[5]); K.qv[k] = Number(f[6]); K.tb[k] = Number(f[8]);
    if (k > 0 && !(K.ms[k] > K.ms[k - 1])) throw new Error('k1h not strictly ascending ' + name + ' row ' + k);
    k++;
  }
  return K;
}
function parseFunding(raw) {
  const lines = raw.toString('latin1').split('\n'); const fms = [], rate = [];
  for (let i = 1; i < lines.length; i++) { const ln = lines[i].trim(); if (!ln) continue; const f = ln.split(','); fms.push(Math.round(Number(f[0]) / 60000) * 60000); rate.push(Number(f[1])); }
  return { fms: Float64Array.from(fms), rate: Float64Array.from(rate) };
}
function parseOI(raw) {
  const lines = raw.toString('latin1').split('\n'); const ms = [], val = [];
  for (let i = 1; i < lines.length; i++) { const ln = lines[i].trim(); if (!ln) continue; const f = ln.split(','); ms.push(Number(f[0])); val.push(Number(f[1])); }
  return { ms: Float64Array.from(ms), val: Float64Array.from(val) };
}
function segmentsOf(K) {
  const segs = []; let s0 = 0;
  for (let i = 1; i < K.n; i++) {
    const cut = (K.ms[i] - K.ms[i - 1] !== HOUR) || Math.max(K.o[i] / K.c[i - 1], K.c[i - 1] / K.o[i]) >= 1.5;
    if (cut) { segs.push({ s0, b: i - 1 }); s0 = i; }
  }
  if (K.n) segs.push({ s0, b: K.n - 1 });
  segs.forEach((sg, i) => { sg.segNo = i; sg.endType = K.ms[sg.b] === END_MS ? 'end_of_data' : 'closed'; });
  return segs;
}

// ---------------------------------------------------------------- swing_backtest.js functions (copied verbatim in logic)
function atrWilder(h, l, c, n) { const tr = c.map((_, i) => (i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])))); const o = new Array(c.length).fill(null); let s = 0; for (let i = 0; i < c.length; i++) { if (i < n) { s += tr[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr[i]) / n; } return o; }
const maxPrev = (a, i, n) => { let m = -Infinity; for (let k = i - n; k < i; k++) if (a[k] > m) m = a[k]; return m; };
const minPrev = (a, i, n) => { let m = Infinity; for (let k = i - n; k < i; k++) if (a[k] < m) m = a[k]; return m; };
function donchian(S, nIn, nOut) { const { high, low, close } = S; const pos = new Array(close.length).fill(0); let on = 0; for (let i = 0; i < close.length; i++) { if (i >= nIn) { if (!on && close[i] > maxPrev(high, i, nIn)) on = 1; else if (on && close[i] < minPrev(low, i, nOut)) on = 0; } pos[i] = on; } return pos; }
function supertrend(S, n, mult) { const { high, low, close } = S; const atr = atrWilder(high, low, close, n); const pos = new Array(close.length).fill(0); let fu = null, fl = null, up = null; for (let i = 0; i < close.length; i++) { if (atr[i] === null) continue; const mid = (high[i] + low[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i]; if (fu === null) { fu = bu; fl = bl; up = false; } else { const nfu = bu < fu || close[i - 1] > fu ? bu : fu; const nfl = bl > fl || close[i - 1] < fl ? bl : fl; if (up) up = !(close[i] < nfl); else up = close[i] > nfu; fu = nfu; fl = nfl; } pos[i] = up ? 1 : 0; } return pos; }
function htfBars(ms, o, h, l, c, L, dur) {
  const key = [], open = [], high = [], low = [], close = [];
  for (let i = 0; i < L; i++) {
    const k = Math.floor(ms[i] / dur) * dur;
    if (!key.length || key[key.length - 1] !== k) { key.push(k); open.push(o[i]); high.push(h[i]); low.push(l[i]); close.push(c[i]); }
    else { const q = key.length - 1; if (h[i] > high[q]) high[q] = h[i]; if (l[i] < low[q]) low[q] = l[i]; close[q] = c[i]; }
  }
  return { key, open, high, low, close, closeT: key.map((k) => k + dur) };
}
function alignHTF(ms, L, B, state) {
  const out = new Int8Array(L); let p = -1; const nB = B.key.length;
  for (let i = 0; i < L; i++) { const Ci = ms[i] + HOUR; while (p + 1 < nB && B.closeT[p + 1] <= Ci) p++; out[i] = p >= 0 ? state[p] : 0; }
  return out;
}

// ================================================================= WORKER SIDE
function jobScan(J) {
  const { dataDir, sym, firstSegOnly, hasOIFile } = J;
  const kbuf = fs.readFileSync(path.join(dataDir, 'k1h', sym + '.csv.gz'));
  const K = parseK(zlib.gunzipSync(kbuf), sym);
  const segsAll = segmentsOf(K);
  const segs = (firstSegOnly ? segsAll.slice(0, 1) : segsAll).filter((sg) => sg.b - sg.s0 + 1 >= 4320);
  const dropped = (firstSegOnly ? segsAll.slice(0, 1) : segsAll).filter((sg) => sg.b - sg.s0 + 1 < 4320).map((sg) => ({ segNo: sg.segNo, rows: sg.b - sg.s0 + 1 }));
  const integ = (rows) => {
    const r = { rows: 0, offHour: 0, nonFinite: 0, highBad: 0, lowBad: 0, priceLE0: 0, negVol: 0, vol0: 0, hEqL: 0, tbGtV: 0 };
    for (const [s0, b] of rows) for (let i = s0; i <= b; i++) {
      r.rows++;
      if (K.ms[i] % HOUR !== 0) r.offHour++;
      if (![K.ms[i], K.o[i], K.h[i], K.l[i], K.c[i], K.v[i], K.qv[i], K.tb[i]].every(Number.isFinite)) r.nonFinite++;
      if (K.h[i] < Math.max(K.o[i], K.c[i])) r.highBad++;
      if (K.l[i] > Math.min(K.o[i], K.c[i])) r.lowBad++;
      if (K.o[i] <= 0 || K.h[i] <= 0 || K.l[i] <= 0 || K.c[i] <= 0) r.priceLE0++;
      if (K.v[i] < 0 || K.tb[i] < 0 || K.qv[i] < 0) r.negVol++;
      if (K.v[i] === 0) r.vol0++;
      if (K.h[i] === K.l[i]) r.hEqL++;
      if (K.tb[i] > K.v[i]) r.tbGtV++;
    }
    return r;
  };
  const res = { sym, n: K.n, kSha: sha256(kbuf), segsAll: segsAll.map((s) => ({ segNo: s.segNo, s0: s.s0, b: s.b, endType: s.endType, rows: s.b - s.s0 + 1 })), dropped,
    segs: segs.map((s) => ({ segNo: s.segNo, s0: s.s0, b: s.b, endType: s.endType, rows: s.b - s.s0 + 1, msA: K.ms[s.s0 + 720], ms0: K.ms[s.s0], msB: K.ms[s.b] })),
    integKept: integ(segs.map((s) => [s.s0, s.b])), integAll: integ([[0, K.n - 1]]) };
  const fp = path.join(dataDir, 'funding', sym + '.csv');
  if (fs.existsSync(fp)) {
    const fb = fs.readFileSync(fp); const F = parseFunding(fb);
    let asc = true, onHour = true, dup = 0; for (let i = 0; i < F.fms.length; i++) { if (i && !(F.fms[i] > F.fms[i - 1])) asc = false; if (i && F.fms[i] === F.fms[i - 1]) dup++; if (F.fms[i] % HOUR !== 0) onHour = false; }
    res.funding = { sha: sha256(fb), rows: F.fms.length, ascending: asc, onHour, dup };
  }
  if (hasOIFile) {
    const ob = fs.readFileSync(path.join(dataDir, 'oi1h', sym + '.csv.gz')); const O = parseOI(zlib.gunzipSync(ob));
    let asc = true, onHour = true, pos = true; for (let i = 0; i < O.ms.length; i++) { if (i && !(O.ms[i] > O.ms[i - 1])) asc = false; if (O.ms[i] % HOUR !== 0) onHour = false; if (!(O.val[i] > 0)) pos = false; }
    const nO = O.ms.length; const missing = nO ? (O.ms[nO - 1] - O.ms[0]) / HOUR + 1 - nO : 0;
    res.oi = { sha: sha256(ob), rows: nO, ascending: asc, onHour, positive: pos, missing_hours_in_range: missing, first_ms: nO ? O.ms[0] : null };
  }
  return res;
}

function computeSeg(K, sg, ctx) {
  const s0 = sg.s0, b = sg.b, L = b - s0 + 1;
  const sd = { s0, b, L, a: 720, bL: L - 1, segNo: sg.segNo, endType: sg.endType, closed: sg.endType === 'closed' };
  const ms = K.ms.subarray(s0, b + 1), o = K.o.subarray(s0, b + 1), h = K.h.subarray(s0, b + 1), l = K.l.subarray(s0, b + 1), c = K.c.subarray(s0, b + 1), v = K.v.subarray(s0, b + 1), tb = K.tb.subarray(s0, b + 1), qv = K.qv.subarray(s0, b + 1);
  Object.assign(sd, { ms, o, h, l, c, v, tb, qv });
  const TR = new Float64Array(L); TR[0] = h[0] - l[0];
  for (let i = 1; i < L; i++) { const pc = c[i - 1]; TR[i] = Math.max(h[i] - l[i], Math.abs(h[i] - pc), Math.abs(l[i] - pc)); }
  const D = new Float64Array(L), UP = new Float64Array(L), DN = new Float64Array(L);
  for (let i = 0; i < L; i++) { D[i] = 2 * tb[i] - v[i]; UP[i] = c[i] > o[i] ? v[i] : 0; DN[i] = c[i] < o[i] ? v[i] : 0; }
  const PTR = prefix(TR, L), Pv = prefix(v, L), PD = prefix(D, L), PUP = prefix(UP, L), PDN = prefix(DN, L), PQV = prefix(qv, L);
  sd.PQV = PQV;
  const ATR = new Float64Array(L).fill(NaN), VMA168 = new Float64Array(L).fill(NaN), DSH = new Float64Array(L).fill(NaN), Sp = new Float64Array(L);
  for (let i = 0; i < L; i++) {
    if (i >= 23) ATR[i] = (PTR[i + 1] - PTR[i - 23]) / 24;
    if (i >= 168) VMA168[i] = (Pv[i] - Pv[i - 168]) / 168;
    if (v[i] !== 0) DSH[i] = fin(D[i] / v[i]);
    Sp[i] = h[i] - l[i];
  }
  sd.ATR = ATR;
  // funding by local hour index k: fms = ms[0] + k*HOUR
  const fk = [], fr = [];
  { const F = ctx.fund; const lo = ms[0] + HOUR, hi = ms[L - 1] + HOUR; let i = lowerBound(F.fms, lo);
    for (; i < F.fms.length && F.fms[i] <= hi; i++) { const k = (F.fms[i] - ms[0]) / HOUR; if (k === Math.floor(k)) { fk.push(k); fr.push(F.rate[i]); } } }
  sd.fk = Int32Array.from(fk); sd.fr = Float64Array.from(fr);
  // OI* (one bar lag)
  const OIs = new Float64Array(L).fill(NaN);
  if (ctx.oiAt) for (let i = 1; i < L; i++) OIs[i] = ctx.oiAt[s0 + i - 1];
  // extremes
  const RH3 = slidingMax(h, 336, L), RL3 = slidingMin(l, 336, L), RH72 = slidingMax(h, 72, L), RL72 = slidingMin(l, 72, L);
  sd.RH72 = RH72; sd.RL72 = RL72;
  // ---------------- blocks (Int8: 1, 0, -1 = null)
  const W1 = new Int8Array(L).fill(-1), W2 = new Int8Array(L).fill(-1), W3 = new Int8Array(L).fill(-1), W4 = new Int8Array(L).fill(-1);
  const C1L = new Int8Array(L).fill(-1), C1S = new Int8Array(L).fill(-1);
  const TH1 = 1 / 0.7, TH3 = 1 / 0.6;
  for (let i = 167; i < L; i++) { const den = (Pv[i + 1] - Pv[i - 167]) / 168; if (den === 0) continue; const x = fin(((Pv[i + 1] - Pv[i - 23]) / 24) / den); if (x === x) W1[i] = x >= TH1 ? 1 : 0; }
  { const RAT = new Float64Array(L).fill(-Infinity);
    for (let j = 168; j < L; j++) { const vm = VMA168[j]; if (vm === vm && vm !== 0) { const r = fin(v[j] / vm); if (r === r) RAT[j] = r; } }
    const MX = slidingMax(RAT, 72, L);
    for (let i = 71; i < L; i++) { const m = MX[i]; if (m > -Infinity) W2[i] = m >= 2.5 ? 1 : 0; } }
  { const RW = new Float64Array(L).fill(NaN); for (let i = 71; i < L; i++) RW[i] = (RH72[i] - RL72[i]) / c[i];
    const tmp = new Float64Array(30);
    for (let i = 720; i < L; i++) {
      if (!(RW[i] === RW[i])) continue; let ok = true;
      for (let q = 1; q <= 30; q++) { const r = RW[i - 24 * q]; if (!(r === r)) { ok = false; break; } tmp[q - 1] = r; }
      if (!ok) continue; tmp.sort(); const med = (tmp[14] + tmp[15]) / 2; if (med === 0) continue;
      const cr = fin(RW[i] / med); if (cr === cr) W3[i] = cr >= TH3 ? 1 : 0;
    } }
  if (ctx.hasOI) {
    const DOI = new Float64Array(L).fill(NaN);
    for (let i = 168; i < L; i++) if (OIs[i] === OIs[i] && OIs[i - 168] === OIs[i - 168]) DOI[i] = fin(OIs[i] / OIs[i - 168] - 1);
    for (let i = 2160; i < L; i++) {
      const q = DOI[i]; if (!(q === q)) continue; let cnt = 0, ok = true;
      for (let k = 1; k <= 90; k++) { const r = DOI[i - 24 * k]; if (!(r === r)) { ok = false; break; } if (r < q) cnt++; }
      if (ok) W4[i] = cnt / 90 >= 0.8 ? 1 : 0;
    }
  }
  for (let i = 47; i < L; i++) { const sv = Pv[i + 1] - Pv[i - 47]; if (sv === 0) continue; const nt = fin((PD[i + 1] - PD[i - 47]) / sv); if (!(nt === nt)) continue; C1L[i] = nt >= 0.05 ? 1 : 0; C1S[i] = nt <= -0.05 ? 1 : 0; }
  // G1: E3 per segment
  const B4 = htfBars(ms, o, h, l, c, L, 14400000), BD = htfBars(ms, o, h, l, c, L, 86400000);
  const kD = alignHTF(ms, L, BD, donchian(BD, 20, 10)), kC = alignHTF(ms, L, B4, donchian(B4, 55, 20)), kS = alignHTF(ms, L, B4, supertrend(B4, 10, 3));
  const KE3 = new Int8Array(L), G1L = new Int8Array(L), G1S = new Int8Array(L);
  for (let i = 0; i < L; i++) { const k = kD[i] + kS[i] + kC[i]; KE3[i] = k; G1L[i] = k >= 2 ? 1 : 0; G1S[i] = k <= 1 ? 1 : 0; }
  Object.assign(sd, { W1, W2, W3, W4, C1: [C1L, C1S], G1: [G1L, G1S], KE3 });
  // ---------------- anchors
  const stL = new Int8Array(L).fill(-1), stS = new Int8Array(L).fill(-1);
  for (let i = 72; i < L; i++) {
    const up = PUP[i + 1] - PUP[i - 71], dn = PDN[i + 1] - PDN[i - 71], sv = Pv[i + 1] - Pv[i - 71];
    if (dn === 0 || sv === 0) continue; const udv = fin(up / dn), nti = fin((PD[i + 1] - PD[i - 71]) / sv); if (!(udv === udv) || !(nti === nti)) continue;
    stS[i] = (c[i] >= c[i - 72] * (1 + 0.1) && udv >= 1.3 && nti > 0) ? 1 : 0;
    stL[i] = (c[i] <= c[i - 72] * (1 - 0.1) && udv <= 1 / 1.3 && nti < 0) ? 1 : 0;
  }
  const PL = new Uint8Array(L), PS = new Uint8Array(L);
  for (let i = 1; i < L; i++) { if (stL[i] === 1 && stL[i - 1] === 0) PL[i] = 1; if (stS[i] === 1 && stS[i - 1] === 0) PS[i] = 1; }
  // B = T7R3 (anchors T6aR3), exactly as WY section 4
  const N3 = 336; const t6L = new Uint8Array(L), t6S = new Uint8Array(L);
  for (let i = N3; i < L; i++) {
    const a1 = ATR[i - 1]; if (!(a1 === a1)) continue; const wp = RH3[i - 1] - RL3[i - 1]; if (!(wp > 0 && wp <= 17 * a1)) continue;
    const vm = (Pv[i] - Pv[i - N3]) / N3; const com = Sp[i] >= 1.5 * a1 && v[i] >= 1.5 * vm;
    if (com && c[i] > RH3[i - 1] && DSH[i] >= 0.10) t6L[i] = 1;
    if (com && c[i] < RL3[i - 1] && DSH[i] <= -0.10) t6S[i] = 1;
  }
  const BLo = new Uint8Array(L), BSo = new Uint8Array(L);
  for (let d = 0; d < 2; d++) {
    const base = d === 0 ? t6L : t6S; const out = d === 0 ? BLo : BSo;
    for (let s = 0; s < L; s++) {
      if (!base[s]) continue; const rh = RH3[s - 1], rl = RL3[s - 1], wp = RH3[s - 1] - RL3[s - 1], as = ATR[s];
      for (let j = s + 1; j <= Math.min(s + 48, L - 1); j++) {
        const mv = (Pv[j + 1] - Pv[s + 1]) / (j - s);
        if (d === 0) { if (l[j] <= rh + 0.5 * as) { if (c[j] >= rh - 0.25 * wp && mv <= 0.7 * v[s]) out[j] = 1; break; } }
        else { if (h[j] >= rl - 0.5 * as) { if (c[j] <= rl + 0.25 * wp && mv <= 0.7 * v[s]) out[j] = 1; break; } }
      }
    }
  }
  sd.ANC = [[PL, BLo], [PS, BSo]]; // [d][an]
  return sd;
}

function exitTables(sd) {
  const { L, a, bL, o, h, l, c, ATR, RL72, RH72 } = sd; const tabs = [];
  for (let d = 0; d < 2; d++) {
    const dir = d === 0 ? 1 : -1; const row = [];
    for (let x = 0; x < 6; x++) {
      const tb = { row: new Int32Array(L).fill(-1), px: new Float64Array(L), reason: new Uint8Array(L), gross: new Float64Array(L), fund: new Float64Array(L), net15: new Float64Array(L), net05: new Float64Array(L), net0: new Float64Array(L) };
      const cap = ZCAP[x], kind = ZKIND[x];
      for (let i = a; i <= bL - 1; i++) {
        const atr = ATR[i]; if (!(atr === atr)) continue;
        const E = o[i + 1]; let stop = NaN, take = NaN;
        if (kind === 1) { stop = dir > 0 ? E - 1 * atr : E + 1 * atr; take = dir > 0 ? E + 2 * atr : E - 2 * atr; }
        else if (kind === 2) { stop = dir > 0 ? Math.max(RL72[i] - 0.25 * atr, 0.85 * E) : Math.min(RH72[i] + 0.25 * atr, 1.15 * E); take = dir > 0 ? E * ZTAKE[x] : E * ZTAKE_S[x]; }
        let j = -1, px = NaN, rs = 0; const last = Math.min(i + cap, bL);
        if (kind !== 0) {
          for (let jj = i + 1; jj <= last; jj++) {
            if (dir > 0) {
              if (o[jj] <= stop) { j = jj; px = o[jj]; rs = 1; break; } if (o[jj] >= take) { j = jj; px = o[jj]; rs = 2; break; }
              if (l[jj] <= stop) { j = jj; px = stop; rs = 1; break; } if (h[jj] >= take) { j = jj; px = take; rs = 2; break; }
            } else {
              if (o[jj] >= stop) { j = jj; px = o[jj]; rs = 1; break; } if (o[jj] <= take) { j = jj; px = o[jj]; rs = 2; break; }
              if (h[jj] >= stop) { j = jj; px = stop; rs = 1; break; } if (l[jj] <= take) { j = jj; px = take; rs = 2; break; }
            }
          }
        }
        if (j < 0) {
          if (i + cap <= bL) { j = i + cap; px = c[j]; rs = 3; }
          else if (sd.closed) { j = bL; px = c[bL] * (1 - 0.02 * dir); rs = 4; }
          else { tb.row[i] = -2; continue; }
        }
        let fs = 0; for (let q = lowerBound(sd.fk, i + 2); q < sd.fk.length && sd.fk[q] <= j; q++) fs += sd.fr[q];
        const gross = dir * (px / E - 1), fund = dir * fs;
        tb.row[i] = j; tb.px[i] = px; tb.reason[i] = rs; tb.gross[i] = gross; tb.fund[i] = fund;
        tb.net15[i] = gross - 2 * 0.0015 - fund; tb.net05[i] = gross - 2 * 0.0005 - fund; tb.net0[i] = gross - 2 * 0 - fund;
      }
      row.push(tb);
    }
    tabs.push(row);
  }
  return tabs;
}

// growable typed buffers
class GrowF { constructor(n) { this.a = new Float64Array(n || 1024); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } out() { return this.a.slice(0, this.n); } }
class GrowI { constructor(n) { this.a = new Int32Array(n || 1024); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new Int32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } out() { return this.a.slice(0, this.n); } }
class GrowB { constructor(n) { this.a = new Int8Array(n || 1024); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new Int8Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } out() { return this.a.slice(0, this.n); } }

const blocksAt = (sd, d, i) => [sd.W1[i], sd.W2[i], sd.W3[i], sd.W4[i], sd.C1[d][i], sd.G1[d][i]];

function jobProc(J) {
  const { dataDir, tmpDir, sym, symIdx, half, hasOI, shifts, doN2 } = J;
  const NR = shifts.length;
  const K = parseK(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, 'k1h', sym + '.csv.gz'))), sym);
  const fund = parseFunding(fs.readFileSync(path.join(dataDir, 'funding', sym + '.csv')));
  let oiAt = null;
  if (hasOI) {
    const O = parseOI(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, 'oi1h', sym + '.csv.gz'))));
    const mp = new Map(); for (let i = 0; i < O.ms.length; i++) mp.set(O.ms[i], O.val[i]);
    oiAt = new Float64Array(K.n).fill(NaN); for (let i = 0; i < K.n; i++) { const x = mp.get(K.ms[i]); if (x !== undefined) oiAt[i] = x; }
  }
  const ctx = { fund, oiAt, hasOI };
  const SD = J.segs.map((sg) => computeSeg(K, sg, ctx));
  const nS = SD.length;
  // ---------- per-symbol info: rows in [a,b] by period of ms[i]; OI availability
  const info = { rowsAB: [0, 0], w4rows: [0, 0], firstW4ms: null, pb: [[0, 0], [0, 0]] };
  for (const sd of SD) for (let i = sd.a; i <= sd.bL; i++) { const per = sd.ms[i] < H_START ? 0 : 1; info.rowsAB[per]++; if (sd.W4[i] >= 0) { info.w4rows[per]++; if (info.firstW4ms === null) info.firstW4ms = sd.ms[i]; } }
  for (const sd of SD) sd.ex = exitTables(sd);
  // ---------- anchor events (fi = d*2 + an), rows i in [a, b-1]
  const EVO = [];
  for (let fi = 0; fi < 4; fi++) {
    const d = fi >> 1, an = fi & 1;
    const row = new GrowI(), seg = new GrowI(), sigMs = new GrowF(), entMs = new GrowF(), cell = new GrowB(), blk = new GrowB(), qvb = new GrowB(), rec = new GrowB(), reason = new GrowB(),
      gross = new GrowF(), fundA = new GrowF(), n15 = new GrowF(), n05 = new GrowF(), n0 = new GrowF(), nsc = new GrowB(1 << 14);
    for (const sd of SD) {
      const arr = sd.ANC[d][an]; const M = sd.bL - sd.a + 1;
      for (let i = sd.a; i <= sd.bL - 1; i++) {
        if (!arr[i]) continue;
        row.push(sd.s0 + i); seg.push(sd.segNo); sigMs.push(sd.ms[i]); entMs.push(sd.ms[i + 1]); cell.push(half * 2 + (sd.ms[i + 1] < H_START ? 0 : 1));
        for (const bv of blocksAt(sd, d, i)) blk.push(bv);
        const qv720 = (sd.PQV[i + 1] - sd.PQV[i - 719]) / 720; qvb.push(qv720 < 200000 ? 0 : (qv720 < 2000000 ? 1 : 2));
        for (let x = 0; x < 6; x++) {
          const tb = sd.ex[d][x]; const j = tb.row[i];
          if (j >= 0) { rec.push(1); reason.push(tb.reason[i]); gross.push(tb.gross[i]); fundA.push(tb.fund[i]); n15.push(tb.net15[i]); n05.push(tb.net05[i]); n0.push(tb.net0[i]); }
          else { rec.push(0); reason.push(0); gross.push(NaN); fundA.push(NaN); n15.push(NaN); n05.push(NaN); n0.push(NaN); }
        }
        for (let r = 0; r < NR; r++) {
          const s = shifts[r]; const src = sd.a + (((i - sd.a - s) % M) + M) % M;
          const w1 = sd.W1[src], w2 = sd.W2[src], w3 = sd.W3[src], c1 = sd.C1[d][src], g1 = sd.G1[d][src];
          nsc.push(w1 < 0 || w2 < 0 || w3 < 0 || c1 < 0 || g1 < 0 ? -1 : w1 + w2 + w3 + c1 + g1);
        }
      }
    }
    EVO.push({ n: row.n, row: row.out(), seg: seg.out(), sigMs: sigMs.out(), entMs: entMs.out(), cell: cell.out(), blk: blk.out(), qvb: qvb.out(), rec: rec.out(), reason: reason.out(), gross: gross.out(), fund: fundA.out(), n15: n15.out(), n05: n05.out(), n0: n0.out(), nsc: nsc.out() });
  }
  // P and B together (same dir, same bar), rows i in [a, b-1], period by entry time
  for (const sd of SD) for (let d = 0; d < 2; d++) { const P = sd.ANC[d][0], B = sd.ANC[d][1]; for (let i = sd.a; i <= sd.bL - 1; i++) if (P[i] && B[i]) info.pb[d][sd.ms[i + 1] < H_START ? 0 : 1]++; }
  // ---------- signal position lists per signal definition (positions in [a, b])
  const mS = new Int32Array(NSD * NMON);
  for (const sd of SD) {
    sd.pos = new Array(NSD);
    for (let d = 0; d < 2; d++) for (let an = 0; an < 2; an++) {
      const arr = sd.ANC[d][an]; const lists = []; for (let k = 0; k < 64; k++) lists.push([]);
      for (let i = sd.a; i <= sd.bL; i++) {
        if (!arr[i]) continue; let bits = 0; for (let bb = 0; bb < 5; bb++) { const col = BLK_COL[bb]; const val = col === 4 ? sd.C1[d][i] : col === 5 ? sd.G1[d][i] : (col === 0 ? sd.W1[i] : col === 1 ? sd.W2[i] : sd.W3[i]); if (val === 1) bits |= 1 << bb; }
        const w4 = hasOI && sd.W4[i] === 1;
        for (let m = 0; m < 32; m++) if ((bits & m) === m) { lists[m].push(i); if (w4) lists[32 + m].push(i); }
      }
      for (let f = 0; f < 2; f++) for (let m = 0; m < 32; m++) {
        const k = sdOf(f, d, an, m); const L0 = (f === 1 && !hasOI) ? [] : lists[f * 32 + m]; sd.pos[k] = Int32Array.from(L0);
        for (const i of L0) if (i <= sd.bL - 1) mS[k * NMON + monthOf(sd.ms[i + 1])]++;
      }
    }
  }
  const scoreAt = (sd, d, i, f) => { const B = blocksAt(sd, d, i); if (B[0] < 0 || B[1] < 0 || B[2] < 0 || B[4] < 0 || B[5] < 0) return -1; const s = B[0] + B[1] + B[2] + B[4] + B[5]; if (f === 0) return s; return B[3] < 0 ? -1 : s + B[3]; };
  // ---------- real variants
  const RF = 16; const ragg = new Float64Array(NV * 2 * RF); const liq = new Float64Array(NV * 2 * 3 * 5); const yr = new Float64Array(NV * 7 * 2);
  const mT = new Int32Array(NV * NMON);
  const rwOff = new Int32Array(NV + 1); const rwW = new GrowI(4096), rwS = new GrowF(4096), rwN = new GrowI(4096);
  const trades = new GrowF(1 << 16);
  for (let vi = 0; vi < NV; vi++) {
    const V = VARS[vi];
    if (V.f === 1 && !hasOI) { rwOff[vi + 1] = rwW.n; continue; }
    let last = -1, curW = -1, curS = 0, curN = 0, curPer = -1;
    const flush = () => { if (curW < 0) return; rwW.push(curW); rwS.push(curS); rwN.push(curN); const o = (vi * 2 + curPer) * RF; ragg[o + 12] += curS * curS; ragg[o + 13] += curS * curN; ragg[o + 14] += curN * curN; ragg[o + 15] += 1; };
    for (const sd of SD) {
      const tb = sd.ex[V.d][V.x]; const pos = sd.pos[V.sd];
      for (let q = 0; q < pos.length; q++) {
        const i = pos[q]; if (i > sd.bL - 1) break; const gi = sd.s0 + i; if (gi < last) continue;
        const j = tb.row[i]; if (j === -2) break; if (j < 0) continue;
        const entryMs = sd.ms[i + 1]; const per = entryMs < H_START ? 0 : 1; const w = weekOf(entryMs) - WK0;
        if (w !== curW) { flush(); curW = w; curS = 0; curN = 0; curPer = per; }
        const n15 = tb.net15[i]; curS += n15; curN++;
        const o = (vi * 2 + per) * RF;
        ragg[o]++; ragg[o + 1] += tb.gross[i]; ragg[o + 2] += n15; ragg[o + 3] += tb.net05[i]; ragg[o + 4] += tb.net0[i];
        if (n15 > 0) { ragg[o + 5]++; ragg[o + 6] += n15; } else if (n15 < 0) ragg[o + 7] += n15;
        ragg[o + 8] += j - i; if (tb.reason[i] === 4) { ragg[o + 9]++; ragg[o + 10] += n15; } ragg[o + 11] += n15 * n15;
        const y = yearOf(entryMs); yr[(vi * 7 + y) * 2]++; yr[(vi * 7 + y) * 2 + 1] += n15;
        mT[vi * NMON + monthOf(entryMs)]++;
        const qv720 = (sd.PQV[i + 1] - sd.PQV[i - 719]) / 720; const bk = qv720 < 200000 ? 0 : (qv720 < 2000000 ? 1 : 2);
        const lo = ((vi * 2 + per) * 3 + bk) * 5; liq[lo]++; liq[lo + 1] += n15; liq[lo + 2] += n15 * n15; if (n15 > 0) liq[lo + 3]++; liq[lo + 4] += tb.gross[i];
        trades.push(vi); trades.push(sd.segNo); trades.push(half * 2 + per); trades.push(sd.ms[i]); trades.push(entryMs); trades.push(sd.o[i + 1]); trades.push(sd.ms[j] + HOUR); trades.push(tb.px[i]); trades.push(tb.reason[i]); trades.push(tb.gross[i]); trades.push(tb.fund[i]); trades.push(scoreAt(sd, V.d, i, V.f));
        last = sd.s0 + j;
      }
    }
    flush(); rwOff[vi + 1] = rwW.n;
  }
  const trOut = trades.out(); fs.writeFileSync(path.join(tmpDir, `tr_${String(symIdx).padStart(4, '0')}.bin`), Buffer.from(trOut.buffer, trOut.byteOffset, trOut.byteLength));
  // ---------- N2 null (half A only): shift every signal array as a whole
  let nul = null;
  if (doN2) {
    const PF = 6; const npart = new Float64Array(NR * NV * 2 * PF);
    const nOff = new Int32Array(NR * NV + 1); const nwW = new GrowI(1 << 16), nwS = new GrowF(1 << 16), nwN = new GrowI(1 << 16);
    const bufs = SD.map((sd) => new Int32Array(sd.L)); const cnts = new Int32Array(nS);
    for (let r = 0; r < NR; r++) {
      const s = shifts[r];
      for (let k = 0; k < NSD; k++) {
        const f = k >> 7; if (f === 1 && !hasOI) { for (let x = 0; x < 6; x++) nOff[r * NV + k * 6 + x + 1] = nwW.n; continue; }
        const d = (k >> 6) & 1;
        SD.forEach((sd, si) => {
          const pos = sd.pos[k], M = sd.bL - sd.a + 1, a = sd.a, buf = bufs[si]; let n = 0;
          const cut = a + M - s; const k0 = lowerBound(pos, cut);
          for (let q = k0; q < pos.length; q++) buf[n++] = pos[q] + s - M;
          for (let q = 0; q < k0; q++) buf[n++] = pos[q] + s;
          cnts[si] = n;
        });
        for (let x = 0; x < 6; x++) {
          const vi = k * 6 + x; const cId = r * NV + vi;
          let last = -1, curW = -1, curS = 0, curN = 0, curPer = -1;
          const flush = () => { if (curW < 0) return; nwW.push(curW); nwS.push(curS); nwN.push(curN); const o = (cId * 2 + curPer) * PF; npart[o + 2] += curS * curS; npart[o + 3] += curS * curN; npart[o + 4] += curN * curN; npart[o + 5] += 1; };
          for (let si = 0; si < nS; si++) {
            const sd = SD[si]; const tb = sd.ex[d][x]; const buf = bufs[si]; const n = cnts[si];
            for (let q = 0; q < n; q++) {
              const i = buf[q]; if (i > sd.bL - 1) break; const gi = sd.s0 + i; if (gi < last) continue;
              const j = tb.row[i]; if (j === -2) break; if (j < 0) continue;
              const entryMs = sd.ms[i + 1]; const per = entryMs < H_START ? 0 : 1; const w = weekOf(entryMs) - WK0;
              if (w !== curW) { flush(); curW = w; curS = 0; curN = 0; curPer = per; }
              const n15 = tb.net15[i]; curS += n15; curN++;
              const o = (cId * 2 + per) * PF; npart[o] += n15; npart[o + 1]++;
              last = sd.s0 + j;
            }
          }
          flush(); nOff[cId + 1] = nwW.n;
        }
      }
    }
    nul = { npart, nOff, nwW: nwW.out(), nwS: nwS.out(), nwN: nwN.out() };
  }
  return { symIdx, info, EVO, mS, real: { ragg, liq, yr, mT, rwOff, rwW: rwW.out(), rwS: rwS.out(), rwN: rwN.out(), nTrades: trOut.length / 12 }, nul };
}

if (!isMainThread) {
  parentPort.on('message', (msg) => {
    try {
      if (msg.kind === 'scan') parentPort.postMessage({ id: msg.id, res: jobScan(msg.job) });
      else if (msg.kind === 'proc') {
        const res = jobProc(msg.job); const tr = [];
        for (const e of res.EVO) for (const k of Object.keys(e)) if (k !== 'n') tr.push(e[k].buffer);
        tr.push(res.mS.buffer); for (const k of Object.keys(res.real)) if (k !== 'nTrades') tr.push(res.real[k].buffer);
        if (res.nul) for (const k of Object.keys(res.nul)) tr.push(res.nul[k].buffer);
        parentPort.postMessage({ id: msg.id, res }, tr);
      }
    } catch (e) { parentPort.postMessage({ id: msg.id, err: String(e && e.stack || e) }); }
  });
}

// ================================================================= MAIN SIDE
function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const r10 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e10) / 1e10);

function runPool(nW, jobs, onResult) {
  return new Promise((resolve, reject) => {
    const workers = []; let next = 0, done = 0; const total = jobs.length;
    if (!total) { resolve(); return; }
    const give = (w) => { if (next >= total) { w.idle = true; return; } const id = next++; w.postMessage({ id, kind: jobs[id].kind, job: jobs[id].job }); };
    for (let i = 0; i < Math.min(nW, total); i++) {
      const w = new Worker(__filename, { resourceLimits: { maxOldGenerationSizeMb: 8192 } });
      w.on('message', (m) => {
        if (m.err) { workers.forEach((x) => x.terminate()); reject(new Error(m.err)); return; }
        try { onResult(m.id, m.res); } catch (e) { workers.forEach((x) => x.terminate()); reject(e); return; }
        done++; if (done === total) { workers.forEach((x) => x.terminate()); resolve(); } else give(w);
      });
      w.on('error', (e) => { workers.forEach((x) => x.terminate()); reject(e); });
      workers.push(w); give(w);
    }
  });
}
function vK(G, A, B, C, m, n) { return G / (G - 1) * (A - 2 * m * B + m * m * C) / (n * n); }

// clustered OLS slope t (plan section 5), arrays in canonical order
const WSUM = new Float64Array(NWK + 8), WCNT = new Int32Array(NWK + 8);
function slopeT(n, X, S, SY, WK) {
  const out = { n, beta: NaN, t: NaN, p: 1, df: null, G_sym: 0, G_wk: 0 };
  if (n === 0) return out;
  let ss = 0, sx = 0; for (let e = 0; e < n; e++) { ss += S[e]; sx += X[e]; }
  const sb = ss / n, xb = sx / n;
  let Sss = 0, Ssx = 0; for (let e = 0; e < n; e++) { const ds = S[e] - sb; Sss += ds * ds; Ssx += ds * (X[e] - xb); }
  WCNT.fill(0); WSUM.fill(0);
  let Gs = 0, Gsw = 0, Gw = 0;
  for (let e = 0; e < n; e++) { if (e === 0 || SY[e] !== SY[e - 1]) Gs++; if (e === 0 || SY[e] !== SY[e - 1] || WK[e] !== WK[e - 1]) Gsw++; if (!WCNT[WK[e]]) Gw++; WCNT[WK[e]]++; }
  out.G_sym = Gs; out.G_wk = Gw;
  if (Sss === 0) return out;
  const beta = Ssx / Sss; const alpha = xb - beta * sb; out.beta = beta;
  let As = 0, Asw = 0, cs = 0, csw = 0;
  for (let e = 0; e < n; e++) {
    if (e > 0 && SY[e] !== SY[e - 1]) { As += cs * cs; cs = 0; }
    if (e > 0 && (SY[e] !== SY[e - 1] || WK[e] !== WK[e - 1])) { Asw += csw * csw; csw = 0; }
    const u = X[e] - alpha - beta * S[e]; const psi = n * (S[e] - sb) * u / Sss;
    cs += psi; csw += psi; WSUM[WK[e]] += psi;
  }
  As += cs * cs; Asw += csw * csw;
  let Aw = 0; for (let w = 0; w < WSUM.length; w++) if (WCNT[w]) Aw += WSUM[w] * WSUM[w];
  const nn = n * n;
  const Vs = Gs / (Gs - 1) * As / nn, Vw = Gw / (Gw - 1) * Aw / nn, Vsw = Gsw / (Gsw - 1) * Asw / nn;
  const V = Math.max(Vs, Vw, Vs + Vw - Vsw);
  if (Math.min(Gs, Gw) < 10 || !(V > 0)) return out;
  out.t = beta / Math.sqrt(V); out.df = Math.min(Gs, Gw) - 1; out.p = pOneSided(out.t, out.df);
  return out;
}

async function main() {
  const T_START = Date.now();
  const dataDir = path.resolve(process.argv[2] || 'exports/big/wyckoff');
  const outDir = path.resolve(process.argv[3] || 'analysis/confluence');
  const X = process.env.CF_SUFFIX || 'B';
  const bigOut = path.resolve(dataDir, '..', 'confluence'); const tmpDir = path.join(bigOut, 'tmp_' + X);
  fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(bigOut, { recursive: true }); fs.rmSync(tmpDir, { recursive: true, force: true }); fs.mkdirSync(tmpDir, { recursive: true });
  const nW = Number(process.env.CF_WORKERS || Math.max(1, Math.min(20, os.cpus().length - 2)));
  const LIMIT = Number(process.env.CF_LIMIT || 0);
  const NR = Number(process.env.CF_NULLS || 100);
  log('builder', X, 'workers', nW, 'limit', LIMIT, 'nulls', NR);
  // ---------- manifest + universe candidates (WY 1.1)
  const manPath = path.join(dataDir, 'manifest.json'); const manBuf = fs.readFileSync(manPath); const manifest = JSON.parse(manBuf.toString('utf8'));
  const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']); const DROP = new Set(['BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT', 'USDCUSDT']);
  const excluded = []; const cands = [];
  for (const e of manifest.symbols) {
    if (!e.included) { excluded.push({ symbol: e.symbol, reason: 'manifest included=false' }); continue; }
    if (DROP.has(e.symbol)) { excluded.push({ symbol: e.symbol, reason: 'index/stable contract' }); continue; }
    if (e.assetClass !== 'crypto' && !RELAB.has(e.symbol)) { excluded.push({ symbol: e.symbol, reason: 'assetClass ' + e.assetClass }); continue; }
    cands.push(e);
  }
  cands.sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
  const oiFiles = new Set(fs.readdirSync(path.join(dataDir, 'oi1h')).filter((f) => f.endsWith('.csv.gz')).map((f) => f.replace('.csv.gz', '')));
  const scan = new Array(cands.length);
  await runPool(nW, cands.map((e) => ({ kind: 'scan', job: { dataDir, sym: e.symbol, firstSegOnly: RELAB.has(e.symbol), hasOIFile: oiFiles.has(e.symbol) } })), (id, res) => { scan[id] = res; });
  let U = [];
  for (let i = 0; i < cands.length; i++) {
    const s = scan[i]; const e = cands[i];
    if (!s.segs.length) { excluded.push({ symbol: e.symbol, reason: 'no segment with >= 4320 rows' }); continue; }
    U.push({ sym: e.symbol, man: e, scan: s, hasOI: oiFiles.has(e.symbol) && e.symbol !== 'BTCDOMUSDT', delistedGroup: e.delisted === true || e.symbol === 'ANTUSDT' || e.symbol === 'MDTUSDT' });
  }
  const integ = { universe_symbols: U.length, candidates: cands.length, kept_segments: 0, dropped_segments: [], two_segment_symbols: [], rows: 0, closed: 0, end_of_data: 0, min_M: Infinity, delisted_manifest: 0, delisted_group: 0, signal_before_2024: 0, firstBar_before_2022: 0, bars: {}, bars_all_candidate_rows: {}, btc_rows: null, funding: { files: 0, rows: 0, ascending: true, onHour: true, duplicate_fms: 0 }, oi: { files: 0, rows: 0, ascending: true, onHour: true, positive: true } };
  const addI = (acc, x) => { for (const k of Object.keys(x)) acc[k] = (acc[k] || 0) + x[k]; };
  for (const s of scan) addI(integ.bars_all_candidate_rows, s.integAll);
  for (const s of scan) for (const dsg of s.dropped) integ.dropped_segments.push({ symbol: s.sym, segNo: dsg.segNo, rows: dsg.rows });
  for (const u of U) {
    const s = u.scan; integ.kept_segments += s.segs.length; if (s.segs.length > 1) integ.two_segment_symbols.push(u.sym);
    for (const sg of s.segs) { integ.rows += sg.rows; if (sg.endType === 'closed') integ.closed++; else integ.end_of_data++; integ.min_M = Math.min(integ.min_M, sg.b - (sg.s0 + 720) + 1); }
    if (u.man.delisted === true) integ.delisted_manifest++; if (u.delistedGroup) integ.delisted_group++;
    if (s.segs.some((sg) => sg.msA < H_START)) integ.signal_before_2024++;
    if (Date.parse(u.man.firstBar) < Date.parse('2022-01-01T00:00:00Z')) integ.firstBar_before_2022++;
    addI(integ.bars, s.integKept);
    if (u.sym === 'BTCUSDT') integ.btc_rows = { rows: s.n, segments: s.segsAll.length };
    if (s.funding) { integ.funding.files++; integ.funding.rows += s.funding.rows; integ.funding.duplicate_fms += s.funding.dup; if (!s.funding.ascending) integ.funding.ascending = false; if (!s.funding.onHour) integ.funding.onHour = false; }
    if (u.hasOI && s.oi) { integ.oi.files++; integ.oi.rows += s.oi.rows; if (!s.oi.ascending) integ.oi.ascending = false; if (!s.oi.onHour) integ.oi.onHour = false; if (!s.oi.positive) integ.oi.positive = false; }
  }
  const combo = (list) => sha256(Buffer.from(list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([f, h]) => `${f}:${h}\n`).join(''), 'utf8'));
  const hashes = { manifest: { path: manPath, bytes: manBuf.length, sha256: sha256(manBuf) },
    k1h: combo(U.map((u) => [u.sym + '.csv.gz', u.scan.kSha])), oi1h: combo(U.filter((u) => u.hasOI).map((u) => [u.sym + '.csv.gz', u.scan.oi.sha])), funding: combo(U.map((u) => [u.sym + '.csv', u.scan.funding.sha])),
    files: { k1h: U.length, oi1h: U.filter((u) => u.hasOI).length, funding: U.length } };
  const EXPECT_INT = { universe_symbols: 649, kept_segments: 659, rows: 14566306, closed: 155, end_of_data: 504, min_M: 3618, delisted_manifest: 143, delisted_group: 145, signal_before_2024: 245, firstBar_before_2022: 134, two_segment_symbols: 10, dropped_segments: 3,
    all_rows_vol0: 306, all_rows_hEqL: 349, all_rows_tbGtV: 1, btc_rows: 60624, funding_files: 649, funding_rows: 2795435, oi_files: 80, oi_rows: 3515284 };
  const GOT_INT = { universe_symbols: integ.universe_symbols, kept_segments: integ.kept_segments, rows: integ.rows, closed: integ.closed, end_of_data: integ.end_of_data, min_M: integ.min_M, delisted_manifest: integ.delisted_manifest, delisted_group: integ.delisted_group, signal_before_2024: integ.signal_before_2024, firstBar_before_2022: integ.firstBar_before_2022,
    two_segment_symbols: integ.two_segment_symbols.length, dropped_segments: integ.dropped_segments.length, all_rows_vol0: integ.bars_all_candidate_rows.vol0, all_rows_hEqL: integ.bars_all_candidate_rows.hEqL, all_rows_tbGtV: integ.bars_all_candidate_rows.tbGtV, btc_rows: integ.btc_rows && integ.btc_rows.rows, funding_files: integ.funding.files, funding_rows: integ.funding.rows, oi_files: integ.oi.files, oi_rows: integ.oi.rows };
  const intChecks = Object.keys(EXPECT_INT).map((k) => ({ item: k, expected: EXPECT_INT[k], got: GOT_INT[k], ok: EXPECT_INT[k] === GOT_INT[k] }));
  const qualChecks = { offHour: integ.bars.offHour === 0, nonFinite: integ.bars.nonFinite === 0, highBad: integ.bars.highBad === 0, lowBad: integ.bars.lowBad === 0, priceLE0: integ.bars.priceLE0 === 0, negVol: integ.bars.negVol === 0, btc_continuous: integ.btc_rows && integ.btc_rows.segments === 1, funding_ascending: integ.funding.ascending, funding_onHour: integ.funding.onHour, funding_no_dup: integ.funding.duplicate_fms === 0, oi_ascending: integ.oi.ascending, oi_onHour: integ.oi.onHour, oi_positive: integ.oi.positive };
  const hashChecks = { manifest: hashes.manifest.sha256 === EXPECT_HASH.manifest && hashes.manifest.bytes === EXPECT_HASH.manifest_bytes, k1h: hashes.k1h === EXPECT_HASH.k1h, oi1h: hashes.oi1h === EXPECT_HASH.oi1h, funding: hashes.funding === EXPECT_HASH.funding };
  log('universe', U.length, 'segments', integ.kept_segments, 'rows', integ.rows, 'hashes', JSON.stringify(hashChecks));
  if (!Object.values(hashChecks).every(Boolean) || !intChecks.every((c) => c.ok) || !Object.values(qualChecks).every(Boolean)) {
    console.error(JSON.stringify({ hashChecks, intChecks: intChecks.filter((c) => !c.ok), qualChecks })); throw new Error('integrity check failed: stop (plan section 1)');
  }
  // halves (WY 1.3)
  const shuffled = U.map((u) => u.sym); { const rng = mulberry32(20261205); for (let k = shuffled.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = shuffled[k]; shuffled[k] = shuffled[j]; shuffled[j] = t; } }
  const nA = Math.ceil(shuffled.length / 2); const halfOf = {}; shuffled.forEach((s, i) => { halfOf[s] = i < nA ? 0 : 1; });
  const halves = { A: shuffled.slice(0, nA).sort(), B: shuffled.slice(nA).sort() };
  if (LIMIT) U = U.slice(0, LIMIT);
  const NU = U.length;
  U.forEach((u, i) => { u.idx = i; u.half = halfOf[u.sym]; });
  // null shifts (plan section 7)
  const shifts = []; for (let r = 1; r <= NR; r++) { const u = mulberry32(20261401 + r)(); shifts.push(720 + Math.floor(u * 2161)); }
  // ---------- accumulators
  const AF = 20; const acc = new Float64Array(NV * 4 * AF); const perSymS = new Float64Array(NV * 4 * NU), perSymN = new Int32Array(NV * 4 * NU);
  const wkS = new Float64Array(2 * NV * NWK), wkN = new Int32Array(2 * NV * NWK); const liq = new Float64Array(NV * 2 * 3 * 5);
  const yrS = new Float64Array(NV * 2 * 7), yrN = new Float64Array(NV * 2 * 7);
  const monT = new Float64Array(NV * NMON), monSym = new Float64Array(NV * NMON), monS = new Float64Array(NSD * NMON);
  const NF10 = 10; const nacc = new Float64Array(NR * NV * 2 * NF10); const nwS = new Float64Array(NR * NV * NWK), nwN = new Int32Array(NR * NV * NWK);
  const EVCH = [[], [], [], []]; const INFO = new Array(NU); let nTradesTotal = 0;
  const pending = new Map(); let nextMerge = 0;
  const merge = (res) => {
    const u = U[res.symIdx]; const hf = u.half;
    INFO[res.symIdx] = res.info;
    for (let fi = 0; fi < 4; fi++) EVCH[fi].push({ si: res.symIdx, ...res.EVO[fi] });
    for (let i = 0; i < res.mS.length; i++) monS[i] += res.mS[i];
    const R = res.real; nTradesTotal += R.nTrades;
    for (let v = 0; v < NV; v++) {
      for (let per = 0; per < 2; per++) {
        const s = (v * 2 + per) * 16; const n = R.ragg[s]; if (!n) continue; const cell = hf * 2 + per; const o = (v * 4 + cell) * AF;
        for (let f = 0; f < 12; f++) acc[o + f] += R.ragg[s + f];
        const S = R.ragg[s + 2]; acc[o + 12] += S * S; acc[o + 13] += S * n; acc[o + 14] += n * n; acc[o + 15] += 1;
        acc[o + 16] += R.ragg[s + 12]; acc[o + 17] += R.ragg[s + 13]; acc[o + 18] += R.ragg[s + 14]; acc[o + 19] += R.ragg[s + 15];
        perSymS[(v * 4 + cell) * NU + res.symIdx] = S; perSymN[(v * 4 + cell) * NU + res.symIdx] = n;
      }
      for (let y = 0; y < 7; y++) { yrN[(v * 2 + hf) * 7 + y] += R.yr[(v * 7 + y) * 2]; yrS[(v * 2 + hf) * 7 + y] += R.yr[(v * 7 + y) * 2 + 1]; }
      for (let mo = 0; mo < NMON; mo++) { const c = R.mT[v * NMON + mo]; if (c) { monT[v * NMON + mo] += c; monSym[v * NMON + mo]++; } }
    }
    for (let i = 0; i < R.liq.length; i++) liq[i] += R.liq[i];
    for (let v = 0; v < NV; v++) { const base = (hf * NV + v) * NWK; for (let q = R.rwOff[v]; q < R.rwOff[v + 1]; q++) { wkS[base + R.rwW[q]] += R.rwS[q]; wkN[base + R.rwW[q]] += R.rwN[q]; } }
    if (res.nul) {
      const N = res.nul;
      for (let cId = 0; cId < NR * NV; cId++) {
        for (let per = 0; per < 2; per++) {
          const s = (cId * 2 + per) * 6; const n = N.npart[s + 1]; if (!n) continue; const S = N.npart[s]; const o = (cId * 2 + per) * NF10;
          nacc[o] += n; nacc[o + 1] += S; nacc[o + 2] += S * S; nacc[o + 3] += S * n; nacc[o + 4] += n * n; nacc[o + 5] += 1;
          nacc[o + 6] += N.npart[s + 2]; nacc[o + 7] += N.npart[s + 3]; nacc[o + 8] += N.npart[s + 4]; nacc[o + 9] += N.npart[s + 5];
        }
        const base = cId * NWK; for (let q = N.nOff[cId]; q < N.nOff[cId + 1]; q++) { nwS[base + N.nwW[q]] += N.nwS[q]; nwN[base + N.nwW[q]] += N.nwN[q]; }
      }
    }
  };
  const tProc0 = Date.now();
  await runPool(nW, U.map((u, i) => ({ kind: 'proc', job: { dataDir, tmpDir, sym: u.sym, symIdx: i, half: u.half, hasOI: u.hasOI, shifts, doN2: u.half === 0,
    segs: u.scan.segs.map((s) => ({ s0: s.s0, b: s.b, segNo: s.segNo, endType: s.endType })) } })), (id, res) => {
    pending.set(id, res);
    while (pending.has(nextMerge)) { const r = pending.get(nextMerge); pending.delete(nextMerge); merge(r); nextMerge++; if (nextMerge % 50 === 0) log('merged', nextMerge, '/', NU); }
  });
  const procSec = (Date.now() - tProc0) / 1000;
  log('symbols processed in', procSec.toFixed(0), 's; real variant trades', nTradesTotal);

  // ---------- OI availability (plan section 1)
  const oiU = U.filter((u) => u.hasOI);
  const oiAvail = { oi_symbols: oiU.length, half_A: oiU.filter((u) => u.half === 0).length, half_B: oiU.filter((u) => u.half === 1).length,
    missing_hours_total: oiU.reduce((s, u) => s + u.scan.oi.missing_hours_in_range, 0), missing_hours_max_per_symbol: Math.max(0, ...oiU.map((u) => u.scan.oi.missing_hours_in_range)), symbols_with_missing: oiU.filter((u) => u.scan.oi.missing_hours_in_range > 0).length,
    w4_rows_R: oiU.reduce((s, u) => s + INFO[u.idx].w4rows[0], 0), rows_R: oiU.reduce((s, u) => s + INFO[u.idx].rowsAB[0], 0), w4_rows_H: oiU.reduce((s, u) => s + INFO[u.idx].w4rows[1], 0), rows_H: oiU.reduce((s, u) => s + INFO[u.idx].rowsAB[1], 0),
    first_w4: oiU.map((u) => ({ symbol: u.sym, first_ms: INFO[u.idx].firstW4ms, first_utc: INFO[u.idx].firstW4ms === null ? null : new Date(INFO[u.idx].firstW4ms).toISOString() })) };
  const fw = oiAvail.first_w4.filter((x) => x.symbol !== 'BTCUSDT').map((x) => (x.first_utc || '').slice(0, 10)); const fwSet = [...new Set(fw)].sort();
  oiAvail.first_w4_dates_non_btc = fwSet; oiAvail.first_w4_btc = (oiAvail.first_w4.find((x) => x.symbol === 'BTCUSDT') || {}).first_utc || null;
  const oiChecks = LIMIT ? null : { halves_40_40: oiAvail.half_A === 40 && oiAvail.half_B === 40, missing_1660: oiAvail.missing_hours_total === 1660, max_41: oiAvail.missing_hours_max_per_symbol === 41, every_symbol_has_missing: oiAvail.symbols_with_missing === 80,
    w4_R: oiAvail.w4_rows_R === 1210955 && oiAvail.rows_R === 2189303, w4_H: oiAvail.w4_rows_H === 1960350 && oiAvail.rows_H === 2044800, first_btc_2020_12_07: (oiAvail.first_w4_btc || '').slice(0, 10) === '2020-12-07', first_others_2022_03_08: fwSet.length === 1 && fwSet[0] === '2022-03-08' };
  if (oiChecks) log('OI availability checks', JSON.stringify(oiChecks));

  // ================================================================= EVENT-LEVEL ANALYSES
  const tEv = Date.now();
  const EV = [];
  for (let fi = 0; fi < 4; fi++) {
    const ch = EVCH[fi]; const n = ch.reduce((s, c) => s + c.n, 0);
    const E = { n, sym: new Int32Array(n), seg: new Int32Array(n), row: new Int32Array(n), sigMs: new Float64Array(n), entMs: new Float64Array(n), cell: new Int8Array(n), wk: new Int32Array(n), mon: new Int16Array(n), blk: new Int8Array(n * 6), qvb: new Int8Array(n),
      rec: new Int8Array(n * 6), reason: new Int8Array(n * 6), gross: new Float64Array(n * 6), fund: new Float64Array(n * 6), n15: new Float64Array(n * 6), n05: new Float64Array(n * 6), n0: new Float64Array(n * 6), nsc: new Int8Array(n * NR), oiSym: new Uint8Array(n) };
    let p = 0;
    for (const c of ch) {
      E.row.set(c.row, p); E.seg.set(c.seg, p); E.sigMs.set(c.sigMs, p); E.entMs.set(c.entMs, p); E.cell.set(c.cell, p); E.blk.set(c.blk, p * 6); E.qvb.set(c.qvb, p);
      E.rec.set(c.rec, p * 6); E.reason.set(c.reason, p * 6); E.gross.set(c.gross, p * 6); E.fund.set(c.fund, p * 6); E.n15.set(c.n15, p * 6); E.n05.set(c.n05, p * 6); E.n0.set(c.n0, p * 6); E.nsc.set(c.nsc, p * NR);
      for (let q = 0; q < c.n; q++) { E.sym[p + q] = c.si; E.wk[p + q] = weekOf(c.entMs[q]) - WK0; E.mon[p + q] = monthOf(c.entMs[q]); E.oiSym[p + q] = U[c.si].hasOI ? 1 : 0; }
      p += c.n;
    }
    E.mEval = new Uint8Array(n); E.oEval = new Uint8Array(n); E.score = new Int8Array(n).fill(-1); E.scoreO = new Int8Array(n).fill(-1); E.bits = new Uint8Array(n);
    for (let e = 0; e < n; e++) {
      const b = E.blk.subarray(e * 6, e * 6 + 6);
      if (b[0] >= 0 && b[1] >= 0 && b[2] >= 0 && b[4] >= 0 && b[5] >= 0) { E.mEval[e] = 1; E.score[e] = b[0] + b[1] + b[2] + b[4] + b[5]; if (b[3] >= 0) { E.oEval[e] = 1; E.scoreO[e] = E.score[e] + b[3]; } }
      let bits = 0; for (let bb = 0; bb < 5; bb++) if (b[BLK_COL[bb]] === 1) bits |= 1 << bb; E.bits[e] = bits;
    }
    EV.push(E);
  }
  log('events per family', EV.map((E, fi) => FAM_NAME[fi] + ':' + E.n).join(' '));
  const NEMAX = Math.max(1, ...EV.map((E) => E.n));
  const SX = new Float64Array(NEMAX), SS = new Float64Array(NEMAX), SSY = new Int32Array(NEMAX), SWK = new Int32Array(NEMAX);
  // generic ladder over a selection; sel(e) returns score or -1; x mode: 0 net, 1 win
  const runSel = (E, x, cm, scoreOf, mode) => {
    let n = 0;
    for (let e = 0; e < E.n; e++) {
      if (!((cm >> E.cell[e]) & 1)) continue; if (!E.rec[e * 6 + x]) continue; const s = scoreOf(e); if (s < 0) continue;
      const v = E.n15[e * 6 + x]; SX[n] = mode === 1 ? (v > 0 ? 1 : 0) : v; SS[n] = s; SSY[n] = E.sym[e]; SWK[n] = E.wk[e]; n++;
    }
    return slopeT(n, SX, SS, SSY, SWK);
  };
  const levelStats = (E, x, cm, scoreOf, maxS) => {
    const lv = []; for (let s = 0; s <= maxS; s++) lv.push({ n: 0, syms: new Set(), g: 0, a: 0, b: 0, c: 0, w: 0, vals: [] });
    const hc = { n: 0, syms: new Set(), a: 0 };
    let nonEvalRec = 0;
    for (let e = 0; e < E.n; e++) {
      if (!((cm >> E.cell[e]) & 1)) continue; if (!E.rec[e * 6 + x]) continue; const s = scoreOf(e); if (s < 0) { nonEvalRec++; continue; }
      const k = e * 6 + x; const L = lv[s]; L.n++; L.syms.add(E.sym[e]); L.g += E.gross[k]; L.a += E.n15[k]; L.b += E.n05[k]; L.c += E.n0[k]; if (E.n15[k] > 0) L.w++; L.vals.push(E.n15[k]);
      if (s >= 3) { hc.n++; hc.syms.add(E.sym[e]); hc.a += E.n15[k]; }
    }
    const levels = lv.map((L, s) => { if (!L.n) return { s, n: 0, n_symbols: 0, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, median_net_015: null };
      const vs = Float64Array.from(L.vals).sort(); return { s, n: L.n, n_symbols: L.syms.size, mean_gross: r8(L.g / L.n), mean_net_015: r8(L.a / L.n), mean_net_005: r8(L.b / L.n), mean_net_0: r8(L.c / L.n), win_rate: r8(L.w / L.n), median_net_015: r8(median(vs)) }; });
    return { levels, hc: { n: hc.n, n_symbols: hc.syms.size, mean_net_015: hc.n ? hc.a / hc.n : NaN }, nonEvalRec };
  };
  const countNonEval = (E, cm, oi) => { let all = 0, ne = 0; for (let e = 0; e < E.n; e++) { if (!((cm >> E.cell[e]) & 1)) continue; if (oi && !E.oiSym[e]) continue; all++; if (oi ? !E.oEval[e] : !E.mEval[e]) ne++; } return { events: all, non_evaluable: ne }; };
  const CELLN = ['RA', 'HA', 'RB', 'HB', 'R', 'H'];
  const ladders = []; const LAD = {}; // key `${U}|${fi}|${x}|${cell}`
  for (const uni of ['M', 'O']) for (let fi = 0; fi < 4; fi++) for (let x = 0; x < 6; x++) {
    const E = EV[fi]; const scoreOf = uni === 'M' ? (e) => E.score[e] : (e) => (E.oiSym[e] && E.oEval[e] ? E.scoreO[e] : -1);
    const ent = { universe: uni, family: FAM_NAME[fi], anchor: 'PB'[fi & 1], dir: 'LS'[fi >> 1], exit: 'Z' + (x + 1), cells: {} };
    for (const cn of CELLN) {
      const cm = CELLMASK[cn]; const net = runSel(E, x, cm, scoreOf, 0); const win = runSel(E, x, cm, scoreOf, 1); const ls = levelStats(E, x, cm, scoreOf, uni === 'M' ? 5 : 6); const ne = countNonEval(E, cm, uni === 'O');
      LAD[`${uni}|${fi}|${x}|${cn}`] = { net, win, hc: ls.hc };
      ent.cells[cn] = { n: net.n, n_symbols: 0, anchor_events_in_cell: ne.events, non_evaluable: ne.non_evaluable, non_evaluable_with_trade: ls.nonEvalRec, levels: ls.levels,
        beta_net: r10(net.beta), t: r4(net.t), p: r8(net.p), df: net.df, beta_win: r10(win.beta), t_win: r4(win.t), p_win: r8(win.p), G_sym: net.G_sym, G_wk: net.G_wk,
        high_confluence_s_ge_3: { n: ls.hc.n, n_symbols: ls.hc.n_symbols, mean_net_015: r8(ls.hc.mean_net_015) } };
      { const syms = new Set(); for (let e = 0; e < E.n; e++) if (((cm >> E.cell[e]) & 1) && E.rec[e * 6 + x] && scoreOf(e) >= 0) syms.add(E.sym[e]); ent.cells[cn].n_symbols = syms.size; }
    }
    // s>=3 events per month in H (all symbols, 35 months)
    { let c = 0; for (let e = 0; e < E.n; e++) if (((CELLMASK.H >> E.cell[e]) & 1) && E.rec[e * 6 + x] && scoreOf(e) >= 3) c++; ent.s_ge_3_events_H = c; ent.s_ge_3_per_month_H = r8(c / 35); }
    ladders.push(ent);
  }
  log('ladders done');
  // block rates at events (main-evaluable events; W4 on OI-evaluable events), pairwise co-occurrence
  const blockRates = [];
  for (let fi = 0; fi < 4; fi++) for (const cn of CELLN) {
    const E = EV[fi]; const cm = CELLMASK[cn]; let n = 0, nO = 0, w4 = 0; const one = new Array(5).fill(0); const pair = [0, 1, 2, 3, 4].map(() => new Array(5).fill(0));
    for (let e = 0; e < E.n; e++) {
      if (!((cm >> E.cell[e]) & 1) || !E.mEval[e]) continue; n++;
      for (let a = 0; a < 5; a++) { if (!((E.bits[e] >> a) & 1)) continue; one[a]++; for (let b = 0; b < 5; b++) if ((E.bits[e] >> b) & 1) pair[a][b]++; }
      if (E.oiSym[e] && E.oEval[e]) { nO++; if (E.blk[e * 6 + 3] === 1) w4++; }
    }
    blockRates.push({ family: FAM_NAME[fi], cell: cn, main_evaluable_events: n, rates: Object.fromEntries(BLK_NAMES.map((b, a) => [b, n ? r8(one[a] / n) : null])), oi_evaluable_events: nO, W4_rate: nO ? r8(w4 / nO) : null,
      pairwise_share: Object.fromEntries(BLK_NAMES.map((b, a) => [b, Object.fromEntries(BLK_NAMES.map((c, q) => [c, n ? r8(pair[a][q] / n) : null]))])), pairwise_count: Object.fromEntries(BLK_NAMES.map((b, a) => [b, Object.fromEntries(BLK_NAMES.map((c, q) => [c, pair[a][q]]))])) });
  }
  // ---------- primary tests (8): order dir (L,S) -> anchor (P,B) -> exit (Z3, Z6)
  const PRIM = []; for (let d = 0; d < 2; d++) for (let an = 0; an < 2; an++) for (const x of [2, 5]) PRIM.push({ fi: d * 2 + an, x, name: `${FAM_NAME[d * 2 + an]}_Z${x + 1}` });
  const mOf = (tR, tH) => Math.min(Number.isFinite(tR) ? tR : -Infinity, Number.isFinite(tH) ? tH : -Infinity);
  for (const P of PRIM) {
    const g = (cn) => LAD[`M|${P.fi}|${P.x}|${cn}`];
    P.pR = g('R').net.p; P.pH = g('H').net.p; P.p_test = Math.max(P.pR, P.pH);
    P.tR = g('R').net.t; P.tH = g('H').net.t; P.m = mOf(P.tR, P.tH);
    P.betaCells = Object.fromEntries(CELLN.map((cn) => [cn, g(cn).net.beta]));
    P.lc = g('R').net.beta > 0 && g('R').net.t >= 2 && g('H').net.beta > 0 && g('H').net.t >= 2;
    P.win = { R: { beta: g('R').win.beta, t: g('R').win.t }, H: { beta: g('H').win.beta, t: g('H').win.t } };
    P.win_rises = g('R').win.beta > 0 && g('R').win.t >= 2 && g('H').win.beta > 0 && g('H').win.t >= 2;
    P.hcR = g('R').hc; P.hcH = g('H').hc;
  }
  { const ord = PRIM.map((_, i) => i).sort((a, b) => (PRIM[a].p_test - PRIM[b].p_test) || (a - b)); let stop = false; PRIM.forEach((P) => { P.holm = false; });
    ord.forEach((ix, k) => { if (stop) return; if (PRIM[ix].p_test <= 0.05 / (8 - k)) PRIM[ix].holm = true; else stop = true; }); }
  // ---------- N1 null: shifted blocks, real anchors/trades
  const N1 = []; // per r: m_f[8]
  for (let r = 0; r < NR; r++) {
    const mf = [];
    for (const P of PRIM) {
      const E = EV[P.fi]; const so = (e) => E.nsc[e * NR + r];
      const tR = runSel(E, P.x, CELLMASK.R, so, 0), tH = runSel(E, P.x, CELLMASK.H, so, 0);
      mf.push({ m: mOf(tR.t, tH.t), lc: tR.beta > 0 && tR.t >= 2 && tH.beta > 0 && tH.t >= 2 });
    }
    N1.push({ r: r + 1, s_r: shifts[r], m_f: mf.map((q) => q.m), Lstar: Math.max(...mf.map((q) => q.m)), Lc: mf.filter((q) => q.lc).length });
    if ((r + 1) % 20 === 0) log('N1 replicate', r + 1);
  }
  const LstarReal = Math.max(...PRIM.map((P) => P.m)); const LcReal = PRIM.filter((P) => P.lc).length;
  PRIM.forEach((P, f) => { const ge = N1.filter((q) => q.m_f[f] >= P.m).length; P.n1_p = (1 + ge) / (NR + 1); });
  const pL = (1 + N1.filter((q) => q.Lstar >= LstarReal).length) / (NR + 1); const pLc = (1 + N1.filter((q) => q.Lc >= LcReal).length) / (NR + 1);
  const sumStat = (vals) => { const s = vals.slice().sort((a, b) => a - b); return { null_min: s[0], null_median: s.length >= 51 ? (s[49] + s[50]) / 2 : median(s), null_95th: s.length >= 95 ? s[94] : null, null_max: s[s.length - 1] }; };
  const tOut = (x) => (x === -Infinity ? null : r4(x));
  for (const P of PRIM) {
    const g = (cn) => LAD[`M|${P.fi}|${P.x}|${cn}`];
    P.confirmed = P.holm && ['RA', 'HA', 'RB', 'HB'].every((cn) => g(cn).net.beta > 0) && P.n1_p <= 0.05;
    const hcOK = (h) => h.mean_net_015 > 0 && h.n >= 30 && h.n_symbols >= 10;
    const ent = ladders.find((L) => L.universe === 'M' && L.family === FAM_NAME[P.fi] && L.exit === 'Z' + (P.x + 1));
    P.hc_per_month_H = ent.s_ge_3_events_H / 35;
    P.useful_mean = hcOK(P.hcR) && hcOK(P.hcH); P.useful_freq = P.hc_per_month_H >= 4;
    P.useful = P.confirmed && P.useful_mean && P.useful_freq;
    P.verdict = !P.confirmed ? 'сходинок немає' : (P.useful_mean ? (P.useful_freq ? 'сходинки є' : 'сходинки є, але рідко') : 'сходинки є, але верх у мінусі');
  }
  log('primary', PRIM.map((P) => `${P.name}: tR=${r4(P.tR)} tH=${r4(P.tH)} p=${r4(P.p_test)} holm=${P.holm} n1p=${r4(P.n1_p)} -> ${P.verdict}`).join(' | '));
  // liquidity ladders for the 8 primary tests
  const liqLadders = [];
  for (const P of PRIM) for (let bk = 0; bk < 3; bk++) {
    const E = EV[P.fi]; const so = (e) => (E.qvb[e] === bk ? E.score[e] : -1); const o = { test: P.name, bucket: ['low', 'mid', 'high'][bk] };
    for (const cn of ['R', 'H']) { const net = runSel(E, P.x, CELLMASK[cn], so, 0); const ls = levelStats(E, P.x, CELLMASK[cn], so, 5); o[cn] = { n: net.n, beta_net: r10(net.beta), t: r4(net.t), G_sym: net.G_sym, G_wk: net.G_wk, levels: ls.levels.map((L) => ({ s: L.s, n: L.n, mean_net_015: L.mean_net_015, win_rate: L.win_rate })) }; }
    liqLadders.push(o);
  }
  // ---------- 6a: does adding a condition help?
  const cellMeans = (E, x, pred) => { const S = new Float64Array(4), W = new Float64Array(4), N = new Float64Array(4), RS = [0, 0]; for (let e = 0; e < E.n; e++) { if (!E.rec[e * 6 + x] || !pred(e)) continue; const c = E.cell[e]; const v = E.n15[e * 6 + x]; S[c] += v; N[c]++; if (v > 0) W[c]++; } return { S, W, N }; };
  const comps = []; const helpsKey = new Set();
  for (let d = 0; d < 2; d++) for (let an = 0; an < 2; an++) for (let m = 1; m < 32; m++) for (let x = 0; x < 6; x++) {
    const fi = d * 2 + an; const E = EV[fi];
    const nb = bitCount(m); let ref = 0;
    if (nb >= 2) {
      let best = -1, bestMean = -Infinity, bestHas = false;
      for (let b = 0; b < 5; b++) { if (!((m >> b) & 1)) continue; const cm = cellMeans(E, x, (e) => E.mEval[e] && (E.bits[e] >> b) & 1); const nR = cm.N[0] + cm.N[2]; const has = nR > 0; const mean = has ? (cm.S[0] + cm.S[2]) / nR : -Infinity;
        if (best < 0) { best = b; bestMean = mean; bestHas = has; continue; }
        if (has && (!bestHas || mean > bestMean)) { best = b; bestMean = mean; bestHas = has; } }
      ref = 1 << best;
    }
    const cC = cellMeans(E, x, (e) => E.mEval[e] && (E.bits[e] & m) === m), cR = cellMeans(E, x, (e) => E.mEval[e] && (E.bits[e] & ref) === ref);
    const delta = {}, dwin = {};
    for (let c = 0; c < 4; c++) { const ok = cC.N[c] > 0 && cR.N[c] > 0; delta[CELLS[c]] = ok ? cC.S[c] / cC.N[c] - cR.S[c] / cR.N[c] : NaN; dwin[CELLS[c]] = ok ? cC.W[c] / cC.N[c] - cR.W[c] / cR.N[c] : NaN; }
    const zOf = (e) => (E.mEval[e] && (E.bits[e] & ref) === ref ? ((E.bits[e] & m) === m ? 1 : 0) : -1);
    const tR = runSel(E, x, CELLMASK.R, zOf, 0), tH = runSel(E, x, CELLMASK.H, zOf, 0);
    const helps = CELLS.every((c) => Number.isFinite(delta[c]) && delta[c] > 0) && Number.isFinite(tR.t) && tR.t >= 2 && Number.isFinite(tH.t) && tH.t >= 2;
    const key = `${d}|${an}|${m}|${x}`; if (helps) helpsKey.add(key);
    comps.push({ id: `${'LS'[d]}_${'PB'[an]}_${String(m).padStart(2, '0')}_Z${x + 1}`, spelled: `${'LS'[d]}_${'PB'[an]}+${maskNames(m).join('+')}_Z${x + 1}`, dir: 'LS'[d], anchor: 'PB'[an], mask: m, bits: nb, exit: 'Z' + (x + 1), ref_mask: ref, ref_name: ref ? maskNames(ref).join('+') : 'anchor alone',
      n: Object.fromEntries(CELLS.map((c, i) => [c, cC.N[i]])), n_ref: Object.fromEntries(CELLS.map((c, i) => [c, cR.N[i]])), delta: Object.fromEntries(CELLS.map((c) => [c, r8(delta[c])])), dwin: Object.fromEntries(CELLS.map((c) => [c, r8(dwin[c])])),
      t_in_out_R: r4(tR.t), t_in_out_H: r4(tH.t), beta_in_out_R: r10(tR.beta), beta_in_out_H: r10(tH.beta), helps, _d: d, _an: an, _x: x });
  }
  const oiAdds = [];
  for (let d = 0; d < 2; d++) for (let an = 0; an < 2; an++) for (let m = 0; m < 32; m++) for (let x = 0; x < 6; x++) {
    const E = EV[d * 2 + an]; const base = (e) => E.oiSym[e] && E.oEval[e] && (E.bits[e] & m) === m;
    const cC = cellMeans(E, x, (e) => base(e) && E.blk[e * 6 + 3] === 1), cR = cellMeans(E, x, base);
    const delta = {}; for (let c = 0; c < 4; c++) delta[CELLS[c]] = cC.N[c] > 0 && cR.N[c] > 0 ? cC.S[c] / cC.N[c] - cR.S[c] / cR.N[c] : NaN;
    const zOf = (e) => (base(e) ? (E.blk[e * 6 + 3] === 1 ? 1 : 0) : -1);
    const tR = runSel(E, x, CELLMASK.R, zOf, 0), tH = runSel(E, x, CELLMASK.H, zOf, 0);
    const helps = CELLS.every((c) => Number.isFinite(delta[c]) && delta[c] > 0) && Number.isFinite(tR.t) && tR.t >= 2 && Number.isFinite(tH.t) && tH.t >= 2;
    oiAdds.push({ id: `O_${'LS'[d]}_${'PB'[an]}_${String(m).padStart(2, '0')}_Z${x + 1}`, n: Object.fromEntries(CELLS.map((c, i) => [c, cC.N[i]])), n_ref: Object.fromEntries(CELLS.map((c, i) => [c, cR.N[i]])), delta: Object.fromEntries(CELLS.map((c) => [c, r8(delta[c])])), t_in_out_R: r4(tR.t), t_in_out_H: r4(tH.t), helps });
  }
  const evSec = (Date.now() - tEv) / 1000; log('event analyses in', evSec.toFixed(0), 's; adding helps', helpsKey.size, 'OI adds', oiAdds.filter((o) => o.helps).length);

  // ================================================================= VARIANT STATISTICS (6b)
  const cellStats = (v, cellName) => {
    const parts = cellName.length === 2 ? [CELLS.indexOf(cellName)] : (cellName === 'R' ? [0, 2] : [1, 3]);
    const F = new Float64Array(AF); for (const c of parts) { const o = (v * 4 + c) * AF; for (let k = 0; k < AF; k++) F[k] += acc[o + k]; }
    const n = F[0];
    if (!n) return { n: 0, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, pf: null, avg_hold_h: null, delist_n: 0, delist_mean_net: null, n_symbols: 0, top5_share: null, t_cl: null, p: 1, df: null, G_sym: 0, G_wk: 0, t_wk: null, t_sym: null, t_plain: null, _m: NaN, _bySum: [] };
    const m = F[2] / n;
    const per = cellName === 'RA' || cellName === 'RB' || cellName === 'R' ? 0 : 1; const w0 = per ? WK_H : 0, w1 = per ? NWK : WK_H;
    const hs = cellName === 'RA' || cellName === 'HA' ? [0] : (cellName === 'RB' || cellName === 'HB' ? [1] : [0, 1]);
    let Aw = 0, Bw = 0, Cw = 0, Gw = 0; for (let w = w0; w < w1; w++) { let s = 0, c = 0; for (const h of hs) { s += wkS[(h * NV + v) * NWK + w]; c += wkN[(h * NV + v) * NWK + w]; } if (c) { Aw += s * s; Bw += s * c; Cw += c * c; Gw++; } }
    const Gs = F[15], Gsw = F[19];
    const Vs = Gs > 1 ? vK(Gs, F[12], F[13], F[14], m, n) : NaN, Vw = Gw > 1 ? vK(Gw, Aw, Bw, Cw, m, n) : NaN, Vsw = Gsw > 1 ? vK(Gsw, F[16], F[17], F[18], m, n) : NaN;
    const V = Math.max(Vs, Vw, Vs + Vw - Vsw); let t = null, p = 1, df = null;
    if (Math.min(Gs, Gw) >= 2 && V > 0) { t = m / Math.sqrt(V); df = Math.min(Gs, Gw) - 1; p = pOneSided(t, df); }
    const sd = n > 1 ? Math.sqrt(Math.max(0, (F[11] - F[2] * F[2] / n) / (n - 1))) : NaN;
    const syms = []; for (const c of parts) for (let s = 0; s < NU; s++) { const k = (v * 4 + c) * NU + s; if (perSymN[k]) syms.push([s, perSymS[k], perSymN[k]]); }
    const bySum = syms.slice().sort((a, b) => (b[1] - a[1]) || (a[0] - b[0]));
    let top5 = 0; for (let i = 0; i < Math.min(5, bySum.length); i++) top5 += bySum[i][1];
    return { n, mean_gross: F[1] / n, mean_net_015: m, mean_net_005: F[3] / n, mean_net_0: F[4] / n, win_rate: F[5] / n, pf: F[7] < 0 ? F[6] / Math.abs(F[7]) : null, avg_hold_h: F[8] / n, delist_n: F[9], delist_mean_net: F[9] ? F[10] / F[9] : null,
      n_symbols: syms.length, top5_share: F[2] !== 0 ? top5 / F[2] : null, t_cl: t, p, df, G_sym: Gs, G_wk: Gw, t_wk: Vw > 0 ? m / Math.sqrt(Vw) : null, t_sym: Vs > 0 ? m / Math.sqrt(Vs) : null, t_plain: sd > 0 ? m / (sd / Math.sqrt(n)) : null, _m: m, _bySum: bySum };
  };
  const exTop3 = (c) => { const bs = c._bySum || []; let nR = 0; for (const x of bs.slice(0, 3)) nR += x[2]; const n = c.n - nR; if (n <= 0) return NaN; let S = 0; for (const x of bs.slice(3)) S += x[1]; return S / n; };
  const delisted = new Uint8Array(NU); U.forEach((u, i) => { delisted[i] = u.delistedGroup ? 1 : 0; });
  const symYears = [[0, 0], [0, 0]]; for (const u of U) for (let per = 0; per < 2; per++) { symYears[0][per] += INFO[u.idx].rowsAB[per] / 8760; if (u.hasOI) symYears[1][per] += INFO[u.idx].rowsAB[per] / 8760; }
  const RES = VARS.map((V) => {
    const vi = V.idx - 1; const r = { idx: V.idx, id: V.id, spelled: V.spelled, family: 'MO'[V.f], dir: 'LS'[V.d], anchor: 'PB'[V.an], mask: V.m, mask_blocks: maskNames(V.m), exit: 'Z' + (V.x + 1) }; r.cells = {}; for (const c of CELLN) r.cells[c] = cellStats(vi, c);
    const yrs = (h) => { const o = {}; for (let y = 0; y < 7; y++) { const n = h === 2 ? yrN[(vi * 2) * 7 + y] + yrN[(vi * 2 + 1) * 7 + y] : yrN[(vi * 2 + h) * 7 + y]; const s = h === 2 ? yrS[(vi * 2) * 7 + y] + yrS[(vi * 2 + 1) * 7 + y] : yrS[(vi * 2 + h) * 7 + y]; o[2020 + y] = { n, mean_net_015: n ? r8(s / n) : null }; } return o; };
    r.years = { all: yrs(2), A: yrs(0), B: yrs(1) };
    // delisted group per period
    r.delisted_group = {}; for (const [pn, cs] of [['R', [0, 2]], ['H', [1, 3]]]) { let n = 0, s = 0; const sy = new Set(); for (const c of cs) for (let q = 0; q < NU; q++) { if (!delisted[q]) continue; const k = (vi * 4 + c) * NU + q; if (perSymN[k]) { n += perSymN[k]; s += perSymS[k]; sy.add(q); } } r.delisted_group[pn] = { n, mean_net_015: n ? r8(s / n) : null, n_symbols: sy.size }; }
    // frequency
    const sig = monS.subarray(V.sd * NMON, V.sd * NMON + NMON), tr = monT.subarray(vi * NMON, vi * NMON + NMON), ms = monSym.subarray(vi * NMON, vi * NMON + NMON);
    const sumR = (a, m0, m1) => { let s = 0; for (let q = m0; q <= m1; q++) s += a[q]; return s; };
    const trH = sumR(tr, M_H0, NMON - 1) / 35;
    r.freq = { trades_per_month_R: sumR(tr, 0, M_H0 - 1) / 48, trades_per_month_H: trH, trades_per_month_last12: sumR(tr, M_L12, NMON - 1) / 12, signals_per_month_R: sumR(sig, 0, M_H0 - 1) / 48, signals_per_month_H: sumR(sig, M_H0, NMON - 1) / 35, signals_per_month_last12: sumR(sig, M_L12, NMON - 1) / 12,
      median_symbols_per_month_R: median(Array.from(ms.subarray(0, M_H0)).sort((a, b) => a - b)), median_symbols_per_month_H: median(Array.from(ms.subarray(M_H0)).sort((a, b) => a - b)), median_symbols_per_month_all: median(Array.from(ms).sort((a, b) => a - b)),
      trades_per_symbol_year: (() => { const sy = symYears[V.f][0] + symYears[V.f][1]; return sy ? sumR(tr, 0, NMON - 1) / sy : null; })(), trades_per_symbol_year_R: symYears[V.f][0] ? sumR(tr, 0, M_H0 - 1) / symYears[V.f][0] : null, trades_per_symbol_year_H: symYears[V.f][1] ? sumR(tr, M_H0, NMON - 1) / symYears[V.f][1] : null };
    if (V.f === 1) { r.freq.trades_per_month_R22_2022_03_2023_12 = sumR(tr, M_O0, M_H0 - 1) / 22; r.freq.signals_per_month_R22 = sumR(sig, M_O0, M_H0 - 1) / 22; }
    r.rare = trH < 4; r.very_rare = trH < 1;
    r._sig = sig; r._tr = tr; return r;
  });
  const elig = (c) => c.n >= 100 && c.G_wk >= 20 && c.G_sym >= 10;
  const bhRun = (pv) => { const m = pv.length; const ord = pv.map((p, i) => i).sort((a, b) => (pv[a] - pv[b]) || (a - b)); let k = 0; for (let r = 1; r <= m; r++) if (pv[ord[r - 1]] <= 0.05 * r / m) k = r; const sig = new Uint8Array(m); for (let r = 0; r < k; r++) sig[ord[r]] = 1; return { k, sig }; };
  const BHK = [];
  for (let f = 0; f < 2; f++) { const sub = RES.slice(f * NVF, (f + 1) * NVF); const bh = bhRun(sub.map((r) => (elig(r.cells.RA) ? r.cells.RA.p : 1))); BHK.push(bh.k); sub.forEach((r, i) => { r.eligible = elig(r.cells.RA); r.bh = !!bh.sig[i]; }); }
  for (const r of RES) {
    const c = r.cells; r.ha_mean_ex_top3 = exTop3(c.HA); r.hb_mean_ex_top3 = exTop3(c.HB);
    const pos = (cc) => cc.n > 0 && cc._m > 0; const t2 = (cc) => cc.t_cl !== null && cc.t_cl >= 2;
    r.pass_parts = { a: r.bh && pos(c.RA), b: c.HA.n >= 100 && pos(c.HA) && t2(c.HA) && c.HA.n_symbols >= 10, c: c.RB.n >= 50 && pos(c.RB) && t2(c.RB), d: c.HB.n >= 100 && pos(c.HB) && t2(c.HB) && c.HB.n_symbols >= 10, e: r.ha_mean_ex_top3 > 0 && r.hb_mean_ex_top3 > 0 };
    r.pass = Object.values(r.pass_parts).every(Boolean);
    r.lenient = ['RA', 'HA', 'RB', 'HB'].every((cn) => pos(c[cn]) && t2(c[cn])) && c.RA.n >= 100 && c.HA.n >= 50 && c.RB.n >= 30 && c.HB.n >= 50;
    const V = VARS[r.idx - 1]; r.adding_helps = V.m === 0 ? null : helpsKey.has(`${V.d}|${V.an}|${V.m}|${V.x}`);
    r.confluence_pass = r.pass && V.m !== 0 && r.adding_helps === true;
    r.pass_label = !r.pass ? null : (V.f === 1 ? 'OI pass, 80 surviving coins' : (V.m === 0 ? 'anchor-only pass' : (r.confluence_pass ? 'confluence pass' : 'pass (adding does not help)')));
  }
  // trade-level delta for the 744 comparisons (descriptive)
  for (const cp of comps) { const vC = RES[sdOf(0, cp._d, cp._an, cp.mask) * 6 + cp._x], vR = RES[sdOf(0, cp._d, cp._an, cp.ref_mask) * 6 + cp._x]; cp.trade_delta = Object.fromEntries(CELLS.map((c) => [c, vC.cells[c].n && vR.cells[c].n ? r8(vC.cells[c]._m - vR.cells[c]._m) : null])); cp.trade_delta_all_positive = CELLS.every((c) => cp.trade_delta[c] !== null && cp.trade_delta[c] > 0); }
  // reproduction check vs Wyckoff
  const reproFile = process.env.CF_REPRO_FILE || path.resolve(outDir, '..', 'wyckoff', 'results_B.json');
  const repro = { file: path.relative(path.resolve(outDir, '..', '..'), reproFile).replace(/\\/g, '/'), checks: [], ok: true };
  try {
    const W = JSON.parse(fs.readFileSync(reproFile, 'utf8')); const wv = new Map(W.variants.map((v) => [v.id, v]));
    const MAP = { Z3: 'X5', Z4: 'X3', Z5: 'X6', Z6: 'X4' };
    for (const d of ['L', 'S']) for (const z of ['Z3', 'Z4', 'Z5', 'Z6']) {
      const mine = RES.find((r) => r.id === `M_${d}_B_00_${z}`); const wid = `${d}_T7R3_${MAP[z]}`; const ref = wv.get(wid);
      for (const cn of CELLS) {
        const a = mine.cells[cn], b = ref.cells[cn];
        const ok = a.n === b.n && (a.n === 0 ? b.mean_net_015 === null : Math.abs(a.mean_net_015 - b.mean_net_015) <= 6e-9) && ((a.t_cl === null && b.t_cl === null) || (a.t_cl !== null && b.t_cl !== null && Math.abs(a.t_cl - b.t_cl) <= 6e-5)) && a.G_sym === b.G_sym && a.G_wk === b.G_wk;
        if (!ok) repro.ok = false;
        repro.checks.push({ id: mine.id, wyckoff_id: wid, cell: cn, n: a.n, n_ref: b.n, mean_net_015: r8(a.mean_net_015), mean_ref: b.mean_net_015, t_cl: r4(a.t_cl), t_ref: b.t_cl, G_sym: a.G_sym, G_sym_ref: b.G_sym, G_wk: a.G_wk, G_wk_ref: b.G_wk, ok });
      }
    }
  } catch (e) { repro.ok = false; repro.error = String(e); }
  log('reproduction check vs Wyckoff:', repro.ok ? 'OK' : 'MISMATCH');
  // ranking lists
  const tKey = (r) => (r.cells.RA.t_cl === null ? -Infinity : r.cells.RA.t_cl);
  const rankSort = (a, b) => (tKey(b) - tKey(a)) || (a.idx - b.idx);
  const top50 = [...RES.filter((r) => r.eligible).sort(rankSort), ...RES.filter((r) => !r.eligible).sort(rankSort)].slice(0, 50);
  // forward candidates (section 11)
  const fwdRank = (r) => Math.min(...['HA', 'RB', 'HB'].map((c) => (r.cells[c].t_cl === null ? -Infinity : r.cells[c].t_cl)));
  const pickDistinct = (list) => { const s = list.slice().sort((a, b) => (fwdRank(b) - fwdRank(a)) || (a.idx - b.idx)); const seen = new Set(); const out = []; for (const r of s) { const k = `${r.family}|${r.dir}|${r.anchor}|${r.mask}`; if (seen.has(k)) continue; seen.add(k); out.push(r); if (out.length === 3) break; } return out; };
  let tier = 1; let fwd = pickDistinct(RES.filter((r) => r.pass));
  if (!fwd.length) { tier = 2; fwd = pickDistinct(RES.filter((r) => ['RA', 'HA', 'RB', 'HB'].every((c) => r.cells[c].n > 0 && r.cells[c]._m > 0 && r.cells[c].t_cl !== null && r.cells[c].t_cl >= 2) && r.ha_mean_ex_top3 > 0 && r.hb_mean_ex_top3 > 0 && !r.rare && (r.mask === 0 || r.adding_helps === true))); }
  if (!fwd.length) tier = null;
  const liqOf = (r) => { const vi = r.idx - 1; const o = {}; for (const per of [0, 1]) ['low', 'mid', 'high'].forEach((bn, bk) => { const q = ((vi * 2 + per) * 3 + bk) * 5; const n = liq[q]; o[`${per ? 'H' : 'R'}_${bn}`] = { n, mean_net_015: n ? r8(liq[q + 1] / n) : null, mean_gross: n ? r8(liq[q + 4] / n) : null, win_rate: n ? r8(liq[q + 3] / n) : null, t_plain: n > 1 ? r4((liq[q + 1] / n) / (Math.sqrt(Math.max(0, (liq[q + 2] - liq[q + 1] * liq[q + 1] / n) / (n - 1))) / Math.sqrt(n))) : null }; }); return { id: r.id, ...o }; };

  // ================================================================= N2 NULL statistics
  const tN = Date.now();
  const tclNull = (r, vi, per) => {
    const cId = r * NV + vi; const o = (cId * 2 + per) * NF10; const n = nacc[o]; if (!n) return { n: 0, t: null, p: 1, Gs: 0, Gw: 0 };
    const m = nacc[o + 1] / n; const w0 = per ? WK_H : 0, w1 = per ? NWK : WK_H; let Aw = 0, Bw = 0, Cw = 0, Gw = 0;
    for (let w = w0; w < w1; w++) { const c = nwN[cId * NWK + w]; if (c) { const s = nwS[cId * NWK + w]; Aw += s * s; Bw += s * c; Cw += c * c; Gw++; } }
    const Gs = nacc[o + 5], Gsw = nacc[o + 9];
    const Vs = Gs > 1 ? vK(Gs, nacc[o + 2], nacc[o + 3], nacc[o + 4], m, n) : NaN, Vw = Gw > 1 ? vK(Gw, Aw, Bw, Cw, m, n) : NaN, Vsw = Gsw > 1 ? vK(Gsw, nacc[o + 6], nacc[o + 7], nacc[o + 8], m, n) : NaN;
    const V = Math.max(Vs, Vw, Vs + Vw - Vsw); if (!(Math.min(Gs, Gw) >= 2 && V > 0)) return { n, t: null, p: 1, Gs, Gw };
    const t = m / Math.sqrt(V); return { n, t, p: pOneSided(t, Math.min(Gs, Gw) - 1), Gs, Gw };
  };
  const Sstats = (f, getRA, getHA) => {
    let S1 = null, best = null, S2 = 0, S3 = 0, S4 = 0; const pv = new Array(NVF);
    for (let q = 0; q < NVF; q++) {
      const vi = f * NVF + q; const ra = getRA(vi), ha = getHA(vi); const el = ra.n >= 100 && ra.Gw >= 20 && ra.Gs >= 10; pv[q] = el ? ra.p : 1;
      if (el && ra.t !== null) { if (S1 === null || ra.t > S1) { S1 = ra.t; best = VARS[vi].id; } if (ra.t >= 2) S2++; }
      const haOK = ha.n >= 100 && ha.t !== null && ha.t >= 2; if (haOK) S3++; if (el && ra.t !== null && ra.t >= 2 && haOK) S4++;
    }
    const bh = bhRun(pv); return { S1, S2, S3, S4, S5: bh.k, bh_k: bh.k, best_id: best };
  };
  const realGet = (cell) => (vi) => { const c = RES[vi].cells[cell]; return { n: c.n, t: c.t_cl, p: c.p, Gs: c.G_sym, Gw: c.G_wk }; };
  const realN2 = [0, 1].map((f) => Sstats(f, realGet('RA'), realGet('HA')));
  const n2rep = [];
  for (let r = 0; r < NR; r++) n2rep.push([0, 1].map((f) => Sstats(f, (vi) => tclNull(r, vi, 0), (vi) => tclNull(r, vi, 1))));
  const n2Summary = [0, 1].map((f) => {
    const o = {};
    for (const key of ['S1', 'S2', 'S3', 'S4', 'S5']) {
      const vals = n2rep.map((x) => (x[f][key] === null ? -Infinity : x[f][key])); const real = realN2[f][key] === null ? -Infinity : realN2[f][key];
      const ss = sumStat(vals); const p = (1 + vals.filter((v) => v >= real).length) / (NR + 1);
      o[key] = { real: key === 'S1' ? tOut(real) : real, null_min: key === 'S1' ? tOut(ss.null_min) : ss.null_min, null_median: key === 'S1' ? tOut(ss.null_median) : ss.null_median, null_95th: key === 'S1' ? tOut(ss.null_95th) : ss.null_95th, null_max: key === 'S1' ? tOut(ss.null_max) : ss.null_max, empirical_p: r8(p), _p: p };
    }
    return o;
  });
  const variantsBeyond = n2Summary[0].S4._p <= 0.05 && realN2[0].S4 > 0;
  const nsec = (Date.now() - tN) / 1000;
  log('N2 real M', JSON.stringify(realN2[0]), 'p(S4_M)', n2Summary[0].S4.empirical_p);

  // ================================================================= OUTPUTS
  const runSec = (Date.now() - T_START) / 1000;
  const ambiguities = [
    'Blindness vs plan section 9: the workflow forbade opening any *_A* file, so the built-in Wyckoff reproduction check (section 6b) compares against analysis/wyckoff/results_B.json (the Wyckoff builder-B output that reconciled with A) instead of results_A.json; CF_REPRO_FILE=analysis/wyckoff/results_A.json reruns it against A without code change.',
    'Plan section 9 says builders may not read wy_B.js; the workflow task explicitly allowed builder B to reuse its own wy_B.js, so base series, T7R3, exits, funding, parsing and two-way-t code were adapted from it (independence from builder A is unaffected).',
    'P state is null when any of its inputs is null (i-72 < s0, UDV denominator 0, or sum v = 0 over 72 rows); onset needs state_{i-1} = 0 (null -> no fire).',
    'Ladder and 6a events = evaluable anchor events at i in [a, b-1] whose trade for that exit is recorded; the s>=3 frequency (>=4 per month in H) counts s>=3 events with a recorded trade for that exit, months by entry time, divided by 35.',
    'Block rates and pairwise co-occurrence are over all main-evaluable events of the family in the cell (not exit-specific); W4 rate over OI-evaluable events of OI symbols.',
    'non_evaluable in ladders counts all anchor events in the cell (cell by entry time) that are not main-evaluable (O ladders: OI-symbol events not OI-evaluable); non_evaluable_with_trade counts those with a recorded trade for that exit.',
    'confluence_pass and Tier-2 "adding helps" for an O variant with mask != 0 use the 6a result of the main combination with the same (dir, anchor, mask, exit).',
    'Top-50 (and the top-20 used for the liquidity table) = eligible variants by RA t_cl descending (null t last), then non-eligible by RA t_cl descending (null last), ties by canonical index; both families pooled.',
    'Trade CSV score column: M variants -> main score s if the signal bar is main-evaluable, else empty; O variants -> s^OI if OI-evaluable, else empty.',
    'P-and-B coincidence counts bars i in [a, b-1] where P and B of the same dir both fire; period by entry time ms[i+1].',
    'Distinct symbols per month: median over the 48 R months, the 35 H months and all 83 months, months with no trade counted as 0.',
    'Trades per symbol-year: trades / (rows in [a, b] of the family symbols, by ms[i], / 8760).',
    'Variant t_cl uses the WY section 6 null rule (min(G_sym, G_wk) < 2 or V = 0 -> null); ladder and 6a slope t use the section 5 rule (< 10 -> null). N2 null variant t uses the variant rule.',
    'Per-year statistics are given per variant pooled over halves (years.all) and per half (years.A, years.B); a year belongs to one period, so per-half equals per-cell.',
    'Delisted group: per variant, trades on delisted-group symbols pooled over halves, periods R and H (n, mean_net_015, n_symbols).',
    'Ref(C) choice: means in R compared as unrounded float64; ties -> lower bit; a single-block candidate with no R event ranks below any with events.',
    'Liquidity ladders: events bucketed by QV720 at the signal bar (WY section 6 cut-offs), ladder slope/t and per-level n/mean/win in R and H per bucket.',
    'N1 shifts W4 with the other blocks (as written) although no N1 statistic uses W4.',
    'Holm: sorted ascending p_test (ties by test order), reject while p_(k) <= 0.05/(8-k+1).',
  ];
  const deviations = ['Reproduction check source file (see ambiguity 1).', 'Reuse of wy_B.js code (see ambiguity 2).'];
  const metaBase = { plan: PLAN, builder: X, input_hashes: hashes, hash_checks: hashChecks, integrity: { ...integ, dropped_segments: integ.dropped_segments }, integrity_checks: intChecks, quality_checks: qualChecks, oi_availability: oiAvail, oi_availability_checks: oiChecks,
    halves: { A: halves.A.length, B: halves.B.length }, run_time: new Date().toISOString(), runtime_sec: { total: r4(runSec), symbols_pass: r4(procSec), event_analyses: r4(evSec), n2_stats: r4(nsec) }, limit: LIMIT || null, nulls: NR, workers: nW, ambiguities, deviations };
  const primOut = PRIM.map((P) => ({ test: P.name, family: FAM_NAME[P.fi], exit: 'Z' + (P.x + 1), t_R: r4(P.tR), t_H: r4(P.tH), p_R: r8(P.pR), p_H: r8(P.pH), p_test: r8(P.p_test), holm: P.holm, beta_net: Object.fromEntries(Object.entries(P.betaCells).map(([k, v]) => [k, r10(v)])),
    n1_p: r8(P.n1_p), m_f: tOut(P.m), confirmed: P.confirmed, hc_R: { n: P.hcR.n, n_symbols: P.hcR.n_symbols, mean_net_015: r8(P.hcR.mean_net_015) }, hc_H: { n: P.hcH.n, n_symbols: P.hcH.n_symbols, mean_net_015: r8(P.hcH.mean_net_015) }, hc_per_month_H: r8(P.hc_per_month_H),
    useful_mean: P.useful_mean, useful_freq: P.useful_freq, useful: P.useful, verdict: P.verdict, win: { R: { beta: r10(P.win.R.beta), t: r4(P.win.R.t) }, H: { beta: r10(P.win.H.beta), t: r4(P.win.H.t) } }, win_rises: P.win_rises }));
  const countBy = (list, keyf) => { const o = {}; for (const c of list) { const k = keyf(c); o[k] = o[k] || { comparisons: 0, helps: 0 }; o[k].comparisons++; if (c.helps) o[k].helps++; } return o; };
  const compsOut = comps.map(({ _d, _an, _x, ...c }) => c);
  fs.writeFileSync(path.join(outDir, `ladder_${X}.json`), JSON.stringify({ meta: metaBase, primary: primOut, holm_rejections: PRIM.filter((P) => P.holm).length,
    n1: { Lstar_real: tOut(LstarReal), Lc_real: LcReal, p_Lstar: r8(pL), p_Lc: r8(pLc), confluence_beyond_chance: pL <= 0.05 && LstarReal >= 2 },
    ladders, block_rates: blockRates, liquidity_ladders: liqLadders,
    adding_helps: { comparisons: compsOut.length, helps: compsOut.filter((c) => c.helps).length, by_bits: countBy(compsOut, (c) => c.bits), by_family: countBy(compsOut, (c) => `${c.anchor}-${c.dir}`), by_exit: countBy(compsOut, (c) => c.exit), trade_level_all_positive: compsOut.filter((c) => c.trade_delta_all_positive).length, list: compsOut },
    oi_adds: { comparisons: oiAdds.length, helps: oiAdds.filter((c) => c.helps).length, list: oiAdds } }));
  const cellOut = (c) => ({ n: c.n, mean_gross: r8(c.mean_gross), mean_net_015: r8(c.mean_net_015), mean_net_005: r8(c.mean_net_005), mean_net_0: r8(c.mean_net_0), win_rate: r8(c.win_rate), pf: r4(c.pf), avg_hold_h: r4(c.avg_hold_h), delist_n: c.delist_n, delist_mean_net: r8(c.delist_mean_net), n_symbols: c.n_symbols, top5_share: r8(c.top5_share), t_cl: r4(c.t_cl), p: r8(c.p), df: c.df, G_sym: c.G_sym, G_wk: c.G_wk, t_wk: r4(c.t_wk), t_sym: r4(c.t_sym), t_plain: r4(c.t_plain) });
  const freqOut = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? r8(v) : v]));
  const varOut = (r) => ({ idx: r.idx, id: r.id, spelled: r.spelled, family: r.family, dir: r.dir, anchor: r.anchor, mask: r.mask, mask_blocks: r.mask_blocks, exit: r.exit, cells: Object.fromEntries(Object.entries(r.cells).map(([k, c]) => [k, cellOut(c)])), years: r.years,
    eligible: r.eligible, bh: r.bh, ha_mean_ex_top3: r8(r.ha_mean_ex_top3), hb_mean_ex_top3: r8(r.hb_mean_ex_top3), pass_parts: r.pass_parts, pass: r.pass, pass_label: r.pass_label, lenient: r.lenient, adding_helps: r.adding_helps, confluence_pass: r.confluence_pass, rare: r.rare, very_rare: r.very_rare,
    trades_per_month_H: r8(r.freq.trades_per_month_H), delisted_group: r.delisted_group });
  const costSens = {}; for (const f of ['M', 'O']) { costSens[f] = {}; for (const [ck, fld] of [['c015', '_m'], ['c005', 'mean_net_005'], ['c0', 'mean_net_0']]) { const sub = RES.filter((r) => r.family === f); costSens[f][ck] = { mean_positive_all_four_cells: sub.filter((r) => CELLS.every((c) => r.cells[c].n > 0 && r.cells[c][fld] > 0)).length, ra_mean_positive_eligible: sub.filter((r) => r.eligible && r.cells.RA[fld] > 0).length, R_and_H_positive: sub.filter((r) => r.cells.R.n > 0 && r.cells.H.n > 0 && r.cells.R[fld] > 0 && r.cells.H[fld] > 0).length }; } }
  const summary = { m_per_family: NVF, bh_k: { M: BHK[0], O: BHK[1] }, eligible: { M: RES.filter((r) => r.family === 'M' && r.eligible).length, O: RES.filter((r) => r.family === 'O' && r.eligible).length },
    ra_p_lt_005_uncorrected: { M: RES.filter((r) => r.family === 'M' && r.cells.RA.p < 0.05).length, O: RES.filter((r) => r.family === 'O' && r.cells.RA.p < 0.05).length },
    pass: RES.filter((r) => r.pass).map((r) => ({ id: r.id, spelled: r.spelled, label: r.pass_label })), confluence_pass: RES.filter((r) => r.confluence_pass).map((r) => r.id), lenient: RES.filter((r) => r.lenient).map((r) => r.id),
    top50_by_RA_t: top50.map((r) => ({ id: r.id, spelled: r.spelled, eligible: r.eligible, rare: r.rare, RA: cellOut(r.cells.RA), HA: cellOut(r.cells.HA), RB: cellOut(r.cells.RB), HB: cellOut(r.cells.HB) })),
    reproduction_check: repro, liquidity_top20: top50.slice(0, 20).map(liqOf), liquidity_forward: fwd.map(liqOf),
    delisted_group_top20: top50.slice(0, 20).map((r) => ({ id: r.id, ...r.delisted_group })), cost_sensitivity: costSens,
    forward_candidates: { tier, list: fwd.map((r) => ({ id: r.id, spelled: r.spelled, rank_min_t: r4(fwdRank(r)), label: tier === 2 ? 'кандидат, не PASS' : 'PASS' })) }, real_trades_total: nTradesTotal };
  fs.writeFileSync(path.join(outDir, `results_${X}.json`), JSON.stringify({ meta: metaBase, summary, variants: RES.map(varOut) }));
  // null file
  const n1Out = N1.map((q) => ({ r: q.r, s_r: q.s_r, m_f: q.m_f.map(tOut), Lstar: tOut(q.Lstar), Lc: q.Lc }));
  const n1Sum = { Lstar: { real: tOut(LstarReal), ...Object.fromEntries(Object.entries(sumStat(N1.map((q) => q.Lstar))).map(([k, v]) => [k, tOut(v)])), empirical_p: r8(pL) }, Lc: { real: LcReal, ...sumStat(N1.map((q) => q.Lc)), empirical_p: r8(pLc) },
    per_test: PRIM.map((P, f) => ({ test: P.name, m_f_real: tOut(P.m), n1_p: r8(P.n1_p), ...Object.fromEntries(Object.entries(sumStat(N1.map((q) => q.m_f[f]))).map(([k, v]) => [k, tOut(v)])) })) };
  const n2Clean = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => { const { _p, ...rest } = v; return [k, rest]; }));
  fs.writeFileSync(path.join(outDir, `null_${X}.json`), JSON.stringify({ plan: PLAN, builder: X, shifts,
    replicates: N1.map((q, r) => ({ r: q.r, s_r: q.s_r, N1: { m_f: q.m_f.map(tOut), Lstar: tOut(q.Lstar), Lc: q.Lc }, N2: { M: { ...n2rep[r][0], S1: tOut(n2rep[r][0].S1 === null ? -Infinity : n2rep[r][0].S1) }, O: { ...n2rep[r][1], S1: tOut(n2rep[r][1].S1 === null ? -Infinity : n2rep[r][1].S1) } } })),
    real: { N1: { m_f: PRIM.map((P) => tOut(P.m)), Lstar: tOut(LstarReal), Lc: LcReal }, N2: { M: { ...realN2[0], S1: r4(realN2[0].S1) }, O: { ...realN2[1], S1: r4(realN2[1].S1) } } },
    summary: { N1: n1Sum, N2: { M: n2Clean(n2Summary[0]), O: n2Clean(n2Summary[1]) } },
    verdicts: { confluence_beyond_chance: pL <= 0.05 && LstarReal >= 2, variants_beyond_chance: variantsBeyond } }));
  void n1Out;
  // freq file
  const scoreDist = [];
  for (let fi = 0; fi < 4; fi++) { const E = EV[fi]; const o = { family: FAM_NAME[fi], main: {}, oi: {} }; for (const cn of CELLN) { const cm = CELLMASK[cn]; const a = new Array(6).fill(0), b = new Array(7).fill(0); for (let e = 0; e < E.n; e++) { if (!((cm >> E.cell[e]) & 1)) continue; if (E.mEval[e]) a[E.score[e]]++; if (E.oiSym[e] && E.oEval[e]) b[E.scoreO[e]]++; } o.main[cn] = a; o.oi[cn] = b; } scoreDist.push(o); }
  const pb = { L: [0, 0], S: [0, 0] }; for (const u of U) for (let d = 0; d < 2; d++) for (let per = 0; per < 2; per++) pb['LS'[d]][per] += INFO[u.idx].pb[d][per];
  fs.writeFileSync(path.join(outDir, `freq_${X}.json`), JSON.stringify({ plan: PLAN, builder: X, months: Array.from({ length: NMON }, (_, q) => `${2020 + Math.floor(q / 12)}-${String(q % 12 + 1).padStart(2, '0')}`),
    flags_rule: { rare: 'trades_per_month_H < 4', very_rare: 'trades_per_month_H < 1' },
    variants: RES.map((r) => ({ id: r.id, signals_monthly: Array.from(r._sig), trades_monthly: Array.from(r._tr), ...freqOut(r.freq), rare: r.rare, very_rare: r.very_rare })),
    score_distributions: scoreDist, p_and_b_same_bar: { L: { R: pb.L[0], H: pb.L[1] }, S: { R: pb.S[0], H: pb.S[1] } } }));
  // events csv
  { const lines = ['anchor,dir,symbol,seg,signal_ms,entry_ms,cell,W1,W2,W3,W4,C1,G1,net015_Z1,net015_Z2,net015_Z3,net015_Z4,net015_Z5,net015_Z6'];
    const bv = (x) => (x < 0 ? 'n' : String(x));
    for (const an of [0, 1]) for (const d of [0, 1]) { const E = EV[d * 2 + an]; for (let e = 0; e < E.n; e++) { const b = E.blk.subarray(e * 6, e * 6 + 6); const nets = []; for (let x = 0; x < 6; x++) nets.push(E.rec[e * 6 + x] ? r8(E.n15[e * 6 + x]) : '');
      lines.push(['PB'[an], 'LS'[d], U[E.sym[e]].sym, E.seg[e], E.sigMs[e], E.entMs[e], CELLS[E.cell[e]], bv(b[0]), bv(b[1]), bv(b[2]), bv(b[3]), bv(b[4]), bv(b[5]), ...nets].join(',')); } }
    fs.writeFileSync(path.join(bigOut, `events_${X}.csv.gz`), zlib.gzipSync(Buffer.from(lines.join('\n') + '\n'))); }
  // top-50 trades
  { const want = new Map(top50.map((r) => [r.idx - 1, r.id])); const rows = ['id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,score,gross,fund,net_015,net_005,net_0']; const RSN = ['', 'sl', 'tp', 'time', 'delist']; const recs = [];
    for (let s = 0; s < NU; s++) {
      const b = fs.readFileSync(path.join(tmpDir, `tr_${String(s).padStart(4, '0')}.bin`)); const a = new Float64Array(b.buffer, b.byteOffset, b.byteLength / 8);
      for (let q = 0; q < a.length; q += 12) { const vi = a[q]; if (!want.has(vi)) continue; const g = a[q + 9], fu = a[q + 10]; recs.push([vi, s, a[q + 4], [want.get(vi), U[s].sym, a[q + 1], CELLS[a[q + 2]], a[q + 3], a[q + 4], a[q + 5], a[q + 6], a[q + 7], RSN[a[q + 8]], a[q + 11] < 0 ? '' : a[q + 11], r8(g), r8(fu), r8(g - 2 * 0.0015 - fu), r8(g - 2 * 0.0005 - fu), r8(g - 0 - fu)].join(',')]); }
    }
    recs.sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2])); for (const r of recs) rows.push(r[3]);
    fs.writeFileSync(path.join(outDir, `trades_${X}_top.csv.gz`), zlib.gzipSync(Buffer.from(rows.join('\n') + '\n'))); }
  if (!process.env.CF_KEEP_TMP) fs.rmSync(tmpDir, { recursive: true, force: true });
  log('done in', ((Date.now() - T_START) / 1000).toFixed(0), 's');
  log('BH k M', BHK[0], 'O', BHK[1], 'PASS', summary.pass.length, 'lenient', summary.lenient.length, 'Lstar', r4(LstarReal), 'p(L*)', r4(pL), 'Lc', LcReal, 'S4_M', realN2[0].S4, 'p(S4_M)', n2Summary[0].S4.empirical_p, 'fwd tier', tier, fwd.map((r) => r.id).join(' '));
}

if (isMainThread) main().catch((e) => { console.error(e); process.exit(1); });
