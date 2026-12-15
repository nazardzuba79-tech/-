#!/usr/bin/env node
'use strict';
// wy_B.js - blind builder B for PREREGISTRATION_WYCKOFF.md (written from the plan text only).
// Usage (from research/csi/tradingview): node analysis/wyckoff/wy_B.js exports/big/wyckoff analysis/wyckoff
// Plain Node v24, no npm packages. Worker threads are used only to process symbols in parallel; every floating
// accumulation that crosses symbols is merged on the main thread in ascending symbol order (deterministic).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const PLAN = 'PREREGISTRATION_WYCKOFF.md';
const HOUR = 3600000;
const END_MS = 1796079600000;
const R_START = 1577836800000, H_START = 1704067200000, H_END = 1796083200000;
const weekOf = (ms) => Math.floor((ms - 345600000) / 604800000);
const WK0 = weekOf(R_START);
const NWK = weekOf(H_END - 1) - WK0 + 1;
const WK_H = weekOf(H_START) - WK0; // first holdout week (2024-01-01 is a Monday)

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const TYPES = [];
for (const dir of [1, -1]) for (const pct of [10, 20, 30]) for (const H of [72, 168]) TYPES.push({ idx: TYPES.length, id: `${dir > 0 ? 'up' : 'down'}_${pct}_${H}`, dir, X: pct / 100, H, pct });

const TRIGS = ['T0R1', 'T0R2', 'T0R3', 'T1R1q', 'T1R1a', 'T1R1t', 'T1R2q', 'T1R2a', 'T1R2t', 'T1R3q', 'T1R3a', 'T1R3t', 'T2a', 'T2b', 'T2c', 'T2d', 'T3a', 'T3b',
  'T4pR1', 'T4pR2', 'T4pR3', 'T4nR1', 'T4nR2', 'T4nR3', 'T5aR1', 'T5aR2', 'T5aR3', 'T5bR1', 'T5bR2', 'T5bR3', 'T6aR1', 'T6aR2', 'T6aR3', 'T6bR1', 'T6bR2',
  'T6bR3', 'T7R1', 'T7R2', 'T7R3', 'T8a', 'T8b', 'T8c', 'T8d', 'T9a', 'T9b', 'T10R1', 'T10R2', 'T10R3', 'T11R1', 'T11R2', 'T11R3', 'T12a', 'T12b', 'T13R1',
  'T13R2', 'T13R3', 'T14R1', 'T14R2', 'T14R3', 'T15R2', 'T15R3', 'T16R2s3', 'T16R2s4', 'T16R3s3', 'T16R3s4'];
const NT = TRIGS.length; // 65
const TI = {}; TRIGS.forEach((n, i) => { TI[n] = i; });
const BN = [72, 168, 336], BK = [8, 12, 17];
const EXIT_CAP = [72, 168, 72, 168, 24, 72];
const NV = 2 * NT * 6; // 780
const NPV = 2 * (NT - 3) * 6; // 744 pattern variants
const VARS = [];
for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) for (let x = 0; x < 6; x++) VARS.push({ idx: VARS.length + 1, id: `${d ? 'S' : 'L'}_${TRIGS[t]}_X${x + 1}`, d, t, x });
const pvOf = (d, t, x) => d * (NT - 3) * 6 + (t - 3) * 6 + x; // pattern variant index (t >= 3)

const WNAMES = ['CR', 'AGE', 'WIDTH', 'VDU', 'VSLOPE', 'NTI', 'LUDV', 'POS', 'HLOW', 'HHIGH', 'RET', 'RS', 'OICHG', 'FUND', 'VSPIKE'];
const FEATS = [];
for (let w = 0; w < 15; w++) for (const N of [72, 168]) FEATS.push(`W${String(w + 1).padStart(2, '0')}_${WNAMES[w]}_${N}`);
FEATS.push('G01_EVR24', 'G02_DLT24', 'G03_VREL720');
for (const d of ['L', 'S']) for (const t of TRIGS) FEATS.push(`OCC_${d}_${t}`);
const NF = FEATS.length; // 163
if (NF !== 163 || NT !== 65 || NV !== 780 || NPV !== 744) throw new Error('count mismatch');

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

// t distribution (as in analysis/trend_delta/grid_A.js)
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
function pTwoSided(t, df) { return 2 * pOneSided(Math.abs(t), df); }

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
function parseFunding(raw, name) {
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

// ---------------------------------------------------------------- events (shared)
function forwardExt(c, L, H) { // fmax[t] = max c[t+1..t+H] (NaN if t+H > L-1)
  const smax = slidingMax(c, H, L), smin = slidingMin(c, H, L);
  const fmax = new Float64Array(L).fill(NaN), fmin = new Float64Array(L).fill(NaN);
  for (let t = 0; t + H < L; t++) { fmax[t] = smax[t + H]; fmin[t] = smin[t + H]; }
  return { fmax, fmin };
}
function qualifies(ty, ct, fmax, fmin) { return ty.dir > 0 ? fmax >= ct * (1 + ty.X) : fmin <= ct * (1 - ty.X); }
function extractEvents(c, a, bL, ty, fe) {
  const out = []; const H = ty.H; let t = a;
  while (t <= bL - H) {
    if (qualifies(ty, c[t], fe.fmax[t], fe.fmin[t])) {
      const lvl = ty.dir > 0 ? c[t] * (1 + ty.X) : c[t] * (1 - ty.X);
      let p = -1, e = t + 1, ext = c[t + 1];
      for (let j = t + 1; j <= t + H; j++) {
        if (p < 0 && (ty.dir > 0 ? c[j] >= lvl : c[j] <= lvl)) p = j;
        if (ty.dir > 0 ? c[j] > ext : c[j] < ext) { ext = c[j]; e = j; }
      }
      out.push([t, p, e]); t = e + 1;
    } else t++;
  }
  return out;
}

// ================================================================= WORKER SIDE
let W_BTC = null;
function wBTC(dataDir) {
  if (W_BTC) return W_BTC;
  const K = parseK(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, 'k1h', 'BTCUSDT.csv.gz'))), 'BTCUSDT');
  for (let i = 1; i < K.n; i++) if (K.ms[i] - K.ms[i - 1] !== HOUR) throw new Error('BTC gap');
  W_BTC = { ms0: K.ms[0], c: K.c, n: K.n };
  return W_BTC;
}
function Bclose(ctx, ms) { const k = (ms - ctx.btc.ms0) / HOUR; if (k < 0 || k >= ctx.btc.n || k !== Math.floor(k)) return NaN; return ctx.btc.c[k]; }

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
    integKept: integ(segs.map((s) => [s.s0, s.b])), integAll: integ([[0, K.n - 1]]), evCount: new Array(12).fill(0) };
  for (const sg of segs) {
    const L = sg.b - sg.s0 + 1; const c = K.c.subarray(sg.s0, sg.b + 1);
    for (const H of [72, 168]) { const fe = forwardExt(c, L, H); for (const ty of TYPES) if (ty.H === H) res.evCount[ty.idx] += extractEvents(c, 720, L - 1, ty, fe).length; }
  }
  // funding and OI checks
  const fp = path.join(dataDir, 'funding', sym + '.csv');
  if (fs.existsSync(fp)) {
    const fb = fs.readFileSync(fp); const F = parseFunding(fb, sym);
    let asc = true, onHour = true; for (let i = 0; i < F.fms.length; i++) { if (i && !(F.fms[i] > F.fms[i - 1])) asc = false; if (F.fms[i] % HOUR !== 0) onHour = false; }
    res.funding = { sha: sha256(fb), rows: F.fms.length, ascending: asc, onHour };
  }
  if (hasOIFile) {
    const ob = fs.readFileSync(path.join(dataDir, 'oi1h', sym + '.csv.gz')); const O = parseOI(zlib.gunzipSync(ob));
    let asc = true, onHour = true, pos = true; for (let i = 0; i < O.ms.length; i++) { if (i && !(O.ms[i] > O.ms[i - 1])) asc = false; if (O.ms[i] % HOUR !== 0) onHour = false; if (!(O.val[i] > 0)) pos = false; }
    res.oi = { sha: sha256(ob), rows: O.ms.length, ascending: asc, onHour, positive: pos };
  }
  return res;
}

// ---------------------------------------------------------------- per-segment base series
function computeSeg(K, sg, ctx) {
  const s0 = sg.s0, b = sg.b, L = b - s0 + 1;
  const sd = { s0, b, L, a: 720, bL: L - 1, segNo: sg.segNo, endType: sg.endType, closed: sg.endType === 'closed' };
  const ms = K.ms.subarray(s0, b + 1), o = K.o.subarray(s0, b + 1), h = K.h.subarray(s0, b + 1), l = K.l.subarray(s0, b + 1), c = K.c.subarray(s0, b + 1), v = K.v.subarray(s0, b + 1), tb = K.tb.subarray(s0, b + 1), qv = K.qv.subarray(s0, b + 1);
  Object.assign(sd, { ms, o, h, l, c, v, tb, qv });
  const TR = new Float64Array(L); TR[0] = h[0] - l[0];
  for (let i = 1; i < L; i++) { const pc = c[i - 1]; TR[i] = Math.max(h[i] - l[i], Math.abs(h[i] - pc), Math.abs(l[i] - pc)); }
  const D = new Float64Array(L), UP = new Float64Array(L), DN = new Float64Array(L), VTP = new Float64Array(L);
  for (let i = 0; i < L; i++) { D[i] = 2 * tb[i] - v[i]; UP[i] = c[i] > o[i] ? v[i] : 0; DN[i] = c[i] < o[i] ? v[i] : 0; VTP[i] = v[i] * ((h[i] + l[i] + c[i]) / 3); }
  const PTR = prefix(TR, L), Pv = prefix(v, L), PD = prefix(D, L), PUP = prefix(UP, L), PDN = prefix(DN, L), PVTP = prefix(VTP, L), PQV = prefix(qv, L);
  Object.assign(sd, { TR, PTR, Pv, PD, PUP, PDN, PVTP, PQV });
  const ATR = new Float64Array(L).fill(NaN), VMA168 = new Float64Array(L).fill(NaN), DSH = new Float64Array(L).fill(NaN), CLV = new Float64Array(L).fill(NaN), Sp = new Float64Array(L), EVR = new Float64Array(L).fill(NaN);
  for (let i = 0; i < L; i++) {
    if (i >= 23) ATR[i] = (PTR[i + 1] - PTR[i - 23]) / 24;
    if (i >= 168) VMA168[i] = (Pv[i] - Pv[i - 168]) / 168;
    if (v[i] !== 0) DSH[i] = fin(D[i] / v[i]);
    Sp[i] = h[i] - l[i];
    if (h[i] !== l[i]) CLV[i] = (c[i] - l[i]) / (h[i] - l[i]);
  }
  for (let i = 1; i < L; i++) {
    const vm = VMA168[i], a1 = ATR[i - 1];
    if (!(vm > 0) || !(a1 > 0) || Sp[i] === 0) continue;
    EVR[i] = fin((v[i] / vm) / (Sp[i] / a1));
  }
  Object.assign(sd, { ATR, VMA168, DSH, CLV, Sp, EVR });
  // funding by local hour index k: fms = ms[0] + k*HOUR (k = 1..L)
  const fk = [], fr = [];
  { const F = ctx.fund; const lo = ms[0] + HOUR, hi = ms[L - 1] + HOUR; let i = lowerBound(F.fms, lo);
    for (; i < F.fms.length && F.fms[i] <= hi; i++) { const k = (F.fms[i] - ms[0]) / HOUR; if (k === Math.floor(k)) { fk.push(k); fr.push(F.rate[i]); } } }
  sd.fk = Int32Array.from(fk); sd.fr = Float64Array.from(fr);
  sd.fundN = (i, N) => { if (i - N + 1 < 0) return NaN; const lo = i - N + 2, hi = i + 1; let j = lowerBoundI(sd.fk, lo); let s = 0, cnt = 0; for (; j < sd.fk.length && sd.fk[j] <= hi; j++) { s += sd.fr[j]; cnt++; } return cnt ? (s * 8) / N : NaN; };
  // OI* (one bar lag)
  const OIs = new Float64Array(L).fill(NaN);
  if (ctx.oiAt) for (let i = 1; i < L; i++) OIs[i] = ctx.oiAt[s0 + i - 1];
  sd.OIs = OIs; sd.o0 = -1; for (let i = 0; i < L; i++) if (OIs[i] === OIs[i]) { sd.o0 = i; break; }
  // boxes
  sd.RH = []; sd.RL = []; sd.W = []; sd.FLAT = []; sd.VMAP = []; sd.NTI = []; sd.PRNTI = []; sd.DOI = []; sd.PRDOI = []; sd.UDV = []; sd.LUDV = []; sd.POS = []; sd.HL = []; sd.LH = []; sd.VF = []; sd.RS = []; sd.BR = []; sd.CR = []; sd.VDU = [];
  for (let bi = 0; bi < 3; bi++) {
    const N = BN[bi], k = BK[bi], third = N / 3;
    const RH = slidingMax(h, N, L), RL = slidingMin(l, N, L), W = new Float64Array(L).fill(NaN), FLAT = new Int8Array(L).fill(-1), VMAP = new Float64Array(L).fill(NaN);
    const NTI = new Float64Array(L).fill(NaN), DOI = new Float64Array(L).fill(NaN), UDV = new Float64Array(L).fill(NaN), LUDV = new Float64Array(L).fill(NaN), POS = new Float64Array(L).fill(NaN);
    const HL = new Float64Array(L).fill(NaN), LH = new Float64Array(L).fill(NaN), VF = new Int8Array(L).fill(-1), RS = new Float64Array(L).fill(NaN), BR = new Float64Array(L).fill(NaN), RW = new Float64Array(L).fill(NaN), CR = new Float64Array(L).fill(NaN), VDU = new Float64Array(L).fill(NaN);
    const mlT = slidingMin(l, third, L), mhT = slidingMax(h, third, L);
    for (let i = 0; i < L; i++) {
      if (i >= N) VMAP[i] = (Pv[i] - Pv[i - N]) / N;
      if (i - N + 1 < 0) continue;
      W[i] = RH[i] - RL[i];
      RW[i] = W[i] / c[i];
      if (ATR[i] === ATR[i]) FLAT[i] = (W[i] > 0 && W[i] <= k * ATR[i] && Math.abs(c[i] - o[i - N + 1]) <= 0.25 * W[i]) ? 1 : 0;
      const sv = Pv[i + 1] - Pv[i - N + 1];
      if (sv !== 0) { NTI[i] = fin((PD[i + 1] - PD[i - N + 1]) / sv); if (W[i] !== 0) POS[i] = fin(((PVTP[i + 1] - PVTP[i - N + 1]) / sv - RL[i]) / W[i]); }
      const up = PUP[i + 1] - PUP[i - N + 1], dn = PDN[i + 1] - PDN[i - N + 1];
      if (dn !== 0) UDV[i] = fin(up / dn);
      if (up !== 0 && dn !== 0) LUDV[i] = fin(Math.log(up / dn));
      HL[i] = mlT[i] - mlT[i - 2 * third]; LH[i] = mhT[i] - mhT[i - 2 * third];
      const vLast = Pv[i + 1] - Pv[i - third + 1], vFirst = Pv[i - N + third + 1] - Pv[i - N + 1];
      VF[i] = vLast < vFirst ? 1 : 0;
      if (i >= 23) { const den = sv / N; if (den !== 0) VDU[i] = fin(((Pv[i + 1] - Pv[i - 23]) / 24) / den); }
      if (i >= N) {
        if (OIs[i] === OIs[i] && OIs[i - N] === OIs[i - N]) DOI[i] = fin(OIs[i] / OIs[i - N] - 1);
        const b1 = Bclose(ctx, ms[i]), b0 = Bclose(ctx, ms[i - N]);
        const br = fin(Math.log(b1 / b0)); BR[i] = br;
        if (!ctx.isBTC) RS[i] = fin(Math.log(c[i] / c[i - N]) - br);
      }
    }
    const tmp = new Float64Array(30);
    for (let i = 0; i < L; i++) {
      if (!(RW[i] === RW[i]) || i - 720 < 0) continue;
      let ok = true; for (let q = 1; q <= 30; q++) { const r = RW[i - 24 * q]; if (!(r === r)) { ok = false; break; } tmp[q - 1] = r; }
      if (!ok) continue; tmp.sort(); const med = (tmp[14] + tmp[15]) / 2; if (med !== 0) CR[i] = fin(RW[i] / med);
    }
    sd.RH.push(RH); sd.RL.push(RL); sd.W.push(W); sd.FLAT.push(FLAT); sd.VMAP.push(VMAP); sd.NTI.push(NTI); sd.PRNTI.push(pr90(NTI, L)); sd.DOI.push(DOI); sd.PRDOI.push(pr90(DOI, L));
    sd.UDV.push(UDV); sd.LUDV.push(LUDV); sd.POS.push(POS); sd.HL.push(HL); sd.LH.push(LH); sd.VF.push(VF); sd.RS.push(RS); sd.BR.push(BR); sd.CR.push(CR); sd.VDU.push(VDU);
  }
  const F168 = new Float64Array(L).fill(NaN); for (let i = 0; i < L; i++) F168[i] = sd.fundN(i, 168);
  sd.F168 = F168; sd.ZF168 = z90(F168, L);
  return sd;
}
function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }
const lowerBoundI = lowerBound;
function pr90(Q, L) {
  const out = new Float64Array(L).fill(NaN);
  for (let i = 2160; i < L; i++) {
    const q = Q[i]; if (!(q === q)) continue; let cnt = 0, ok = true;
    for (let k = 1; k <= 90; k++) { const r = Q[i - 24 * k]; if (!(r === r)) { ok = false; break; } if (r < q) cnt++; }
    if (ok) out[i] = cnt / 90;
  }
  return out;
}
function z90(Q, L) {
  const out = new Float64Array(L).fill(NaN);
  for (let i = 2160; i < L; i++) {
    const q = Q[i]; if (!(q === q)) continue; let s = 0, ok = true;
    for (let k = 1; k <= 90; k++) { const r = Q[i - 24 * k]; if (!(r === r)) { ok = false; break; } s += r; }
    if (!ok) continue; const m = s / 90; let ss = 0; for (let k = 1; k <= 90; k++) { const d = Q[i - 24 * k] - m; ss += d * d; }
    const sd = Math.sqrt(ss / 89); if (sd !== 0) out[i] = fin((q - m) / sd);
  }
  return out;
}

// ---------------------------------------------------------------- triggers (130 arrays: d*65 + t)
function buildTriggers(sd, ctx) {
  const { L, o, h, l, c, v, Pv, ATR, VMA168, DSH, CLV, EVR, Sp, RH, RL, W, FLAT, VMAP } = sd;
  const T = []; for (let k = 0; k < 2 * NT; k++) T.push(new Uint8Array(L));
  const A = (d, name) => T[d * NT + TI[name]];
  const vp = (bi, i) => { const N = BN[bi]; if (i < N) return false; const a1 = ATR[i - 1]; if (!(a1 === a1)) return false; const wp = W[bi][i - 1]; return wp > 0 && wp <= BK[bi] * a1; };
  const onset = (arr, st) => { let prev = -1; for (let i = 0; i < L; i++) { const s = st(i); if (s === 1 && prev === 0) arr[i] = 1; prev = s; } };
  // T0
  for (let bi = 0; bi < 3; bi++) { const F = FLAT[bi]; onset(A(0, 'T0R' + (bi + 1)), (i) => F[i]); onset(A(1, 'T0R' + (bi + 1)), (i) => F[i]); }
  // T1 + core spring/upthrust
  const coreL = [], coreS = [];
  for (let bi = 0; bi < 3; bi++) {
    const R = 'T1R' + (bi + 1); const qL = A(0, R + 'q'), aL = A(0, R + 'a'), tL = A(0, R + 't'), qS = A(1, R + 'q'), aS = A(1, R + 'a'), tS = A(1, R + 't');
    const cL = new Uint8Array(L), cS = new Uint8Array(L);
    for (let i = 0; i < L; i++) {
      if (!vp(bi, i)) continue; const a1 = ATR[i - 1], rl = RL[bi][i - 1], rh = RH[bi][i - 1], vm = VMAP[bi][i];
      if (l[i] < rl && c[i] > rl && rl - l[i] <= a1) { cL[i] = 1; if (v[i] < vm) qL[i] = 1; if (v[i] >= 1.5 * vm && DSH[i] >= 0.10) aL[i] = 1; if (v[i] >= 1.5 * vm && DSH[i] <= -0.10) tL[i] = 1; }
      if (h[i] > rh && c[i] < rh && h[i] - rh <= a1) { cS[i] = 1; if (v[i] < vm) qS[i] = 1; if (v[i] >= 1.5 * vm && DSH[i] <= -0.10) aS[i] = 1; if (v[i] >= 1.5 * vm && DSH[i] >= 0.10) tS[i] = 1; }
    }
    coreL.push(cL); coreS.push(cS);
  }
  // T2
  { const mins = slidingMin(l, 167, L), maxs = slidingMax(h, 167, L); const M = [2.5, 2.5, 4, 4], DL = [0, 1, 0, 1], nm = ['T2a', 'T2b', 'T2c', 'T2d'];
    for (let i = 168; i < L; i++) {
      const vm = VMA168[i], a1 = ATR[i - 1]; if (!(vm === vm) || !(a1 === a1)) continue;
      const bl = l[i] <= mins[i - 1] && Sp[i] >= 1.5 * a1 && CLV[i] >= 0.5;
      const bs = h[i] >= maxs[i - 1] && Sp[i] >= 1.5 * a1 && CLV[i] <= 0.5;
      for (let x = 0; x < 4; x++) {
        if (bl && v[i] >= M[x] * vm && (!DL[x] || DSH[i] <= -0.10)) A(0, nm[x])[i] = 1;
        if (bs && v[i] >= M[x] * vm && (!DL[x] || DSH[i] >= 0.10)) A(1, nm[x])[i] = 1;
      }
    } }
  // T3
  for (let d = 0; d < 2; d++) {
    const base = A(d, 'T2a'), ta = A(d, 'T3a'), tbb = A(d, 'T3b');
    for (let cc = 0; cc < L; cc++) {
      if (!base[cc]) continue; const ac = ATR[cc];
      for (let j = cc + 3; j <= Math.min(cc + 72, L - 1); j++) {
        if (d === 0) { if (l[j] <= l[cc] + 0.5 * ac) { if (l[j] >= l[cc] - 0.25 * ac) { if (v[j] <= 0.5 * v[cc]) ta[j] = 1; if (v[j] <= 0.33 * v[cc]) tbb[j] = 1; } break; } }
        else { if (h[j] >= h[cc] - 0.5 * ac) { if (h[j] <= h[cc] + 0.25 * ac) { if (v[j] <= 0.5 * v[cc]) ta[j] = 1; if (v[j] <= 0.33 * v[cc]) tbb[j] = 1; } break; } }
      }
    }
  }
  // T4p / T4n
  for (let bi = 0; bi < 3; bi++) {
    const F = FLAT[bi], P = sd.PRNTI[bi]; const R = 'R' + (bi + 1);
    const hi = (i) => { const f = F[i], p = P[i]; if (f < 0 || !(p === p)) return -1; return (f === 1 && p >= 0.8) ? 1 : 0; };
    const lo = (i) => { const f = F[i], p = P[i]; if (f < 0 || !(p === p)) return -1; return (f === 1 && p <= 0.2) ? 1 : 0; };
    onset(A(0, 'T4p' + R), hi); onset(A(1, 'T4p' + R), lo); onset(A(0, 'T4n' + R), lo); onset(A(1, 'T4n' + R), hi);
  }
  // T5 (OI subset)
  if (ctx.hasOI) for (let bi = 0; bi < 3; bi++) {
    const F = FLAT[bi], P = sd.PRDOI[bi], Nt = sd.NTI[bi]; const R = 'R' + (bi + 1);
    const mk = (sgn) => (i) => { const f = F[i], p = P[i], nt = Nt[i]; if (f < 0 || !(p === p) || !(nt === nt)) return -1; return (f === 1 && p >= 0.8 && (sgn < 0 ? nt < 0 : nt > 0)) ? 1 : 0; };
    onset(A(0, 'T5a' + R), mk(-1)); onset(A(1, 'T5a' + R), mk(1)); onset(A(0, 'T5b' + R), mk(1)); onset(A(1, 'T5b' + R), mk(-1));
  }
  // T6a / T6b
  const t6L = [], t6S = [];
  for (let bi = 0; bi < 3; bi++) {
    const R = 'R' + (bi + 1); const aL = A(0, 'T6a' + R), aS = A(1, 'T6a' + R), bL = A(0, 'T6b' + R), bS = A(1, 'T6b' + R);
    for (let i = 0; i < L; i++) {
      if (!vp(bi, i)) continue; const a1 = ATR[i - 1], rh = RH[bi][i - 1], rl = RL[bi][i - 1], vm = VMAP[bi][i];
      const com = Sp[i] >= 1.5 * a1 && v[i] >= 1.5 * vm;
      const dryR = vm !== 0 ? fin(((Pv[i] - Pv[i - 24]) / 24) / vm) : NaN; const dry = dryR <= 0.7;
      if (com && c[i] > rh && DSH[i] >= 0.10) { aL[i] = 1; if (dry) bL[i] = 1; }
      if (com && c[i] < rl && DSH[i] <= -0.10) { aS[i] = 1; if (dry) bS[i] = 1; }
    }
    t6L.push(aL); t6S.push(aS);
  }
  // T7
  for (let bi = 0; bi < 3; bi++) for (let d = 0; d < 2; d++) {
    const base = d === 0 ? t6L[bi] : t6S[bi]; const out = A(d, 'T7R' + (bi + 1));
    for (let s = 0; s < L; s++) {
      if (!base[s]) continue; const rh = RH[bi][s - 1], rl = RL[bi][s - 1], wp = W[bi][s - 1], as = ATR[s];
      for (let j = s + 1; j <= Math.min(s + 48, L - 1); j++) {
        const mv = (Pv[j + 1] - Pv[s + 1]) / (j - s);
        if (d === 0) { if (l[j] <= rh + 0.5 * as) { if (c[j] >= rh - 0.25 * wp && mv <= 0.7 * v[s]) out[j] = 1; break; } }
        else { if (h[j] >= rl - 0.5 * as) { if (c[j] <= rl + 0.25 * wp && mv <= 0.7 * v[s]) out[j] = 1; break; } }
      }
    }
  }
  // T8 (box R2)
  { const E = [2.5, 2.5, 4, 4], AB = [0, 1, 0, 1], nm = ['T8a', 'T8b', 'T8c', 'T8d'];
    for (let i = 0; i < L; i++) {
      if (!vp(1, i)) continue; const e = EVR[i]; if (!(e === e)) continue; const rl = RL[1][i - 1], rh = RH[1][i - 1], wp = W[1][i - 1];
      const zl = l[i] <= rl + 0.25 * wp, zs = h[i] >= rh - 0.25 * wp;
      for (let x = 0; x < 4; x++) {
        if (!(e >= E[x])) continue;
        if (zl && (!AB[x] || (DSH[i] <= -0.10 && c[i] >= o[i]))) A(0, nm[x])[i] = 1;
        if (zs && (!AB[x] || (DSH[i] >= 0.10 && c[i] <= o[i]))) A(1, nm[x])[i] = 1;
      }
    } }
  // T9 Weis waves
  { const L9a = A(0, 'T9a'), L9b = A(0, 'T9b'), S9a = A(1, 'T9a'), S9b = A(1, 'T9b'); const i0 = 23;
    if (L > i0 + 1) {
      let dir = 1, ws = i0, ext = i0, prevUp = null, prevDn = null;
      for (let i = i0 + 1; i < L; i++) {
        const th = ATR[i];
        if (dir === 1) {
          if (c[i] > c[ext]) ext = i;
          else if (c[ext] - c[i] >= th) {
            const vol = Pv[ext + 1] - Pv[ws + 1], tr = Math.abs(c[ext] - c[ws]);
            if (prevUp) { const VR = prevUp.vol !== 0 ? vol / prevUp.vol : NaN, PR = prevUp.tr !== 0 ? tr / prevUp.tr : NaN; if (VR >= 1.3 && PR <= 0.7) S9a[i] = 1; if (VR <= 0.6) S9b[i] = 1; }
            prevUp = { vol, tr }; dir = -1; ws = ext; ext = i;
          }
        } else {
          if (c[i] < c[ext]) ext = i;
          else if (c[i] - c[ext] >= th) {
            const vol = Pv[ext + 1] - Pv[ws + 1], tr = Math.abs(c[ext] - c[ws]);
            if (prevDn) { const VR = prevDn.vol !== 0 ? vol / prevDn.vol : NaN, PR = prevDn.tr !== 0 ? tr / prevDn.tr : NaN; if (VR >= 1.3 && PR <= 0.7) L9a[i] = 1; if (VR <= 0.6) L9b[i] = 1; }
            prevDn = { vol, tr }; dir = 1; ws = ext; ext = i;
          }
        }
      }
    } }
  // T10, T11
  for (let bi = 0; bi < 3; bi++) {
    const F = FLAT[bi], U = sd.UDV[bi], P = sd.POS[bi]; const R = 'R' + (bi + 1);
    const st = (Q, cond) => (i) => { const f = F[i], q = Q[i]; if (f < 0 || !(q === q)) return -1; return (f === 1 && cond(q)) ? 1 : 0; };
    onset(A(0, 'T10' + R), st(U, (q) => q >= 1.3)); onset(A(1, 'T10' + R), st(U, (q) => q <= 1 / 1.3));
    onset(A(0, 'T11' + R), st(P, (q) => q <= 0.35)); onset(A(1, 'T11' + R), st(P, (q) => q >= 0.65));
  }
  // T12 (box R2)
  { const F = FLAT[1], Z = sd.ZF168, FU = sd.F168;
    const st = (Q, cond) => (i) => { const f = F[i], q = Q[i]; if (f < 0 || !(q === q)) return -1; return (f === 1 && cond(q)) ? 1 : 0; };
    onset(A(0, 'T12a'), st(Z, (q) => q <= -2)); onset(A(1, 'T12a'), st(Z, (q) => q >= 2));
    onset(A(0, 'T12b'), st(FU, (q) => q <= -0.0001)); onset(A(1, 'T12b'), st(FU, (q) => q >= 0.0003)); }
  // T13
  for (let bi = 0; bi < 3; bi++) {
    const outL = A(0, 'T13R' + (bi + 1)), outS = A(1, 'T13R' + (bi + 1));
    for (let i = 2; i < L; i++) {
      if (!vp(bi, i)) continue; const rl = RL[bi][i - 1], rh = RH[bi][i - 1], wp = W[bi][i - 1];
      const volOK = v[i] <= Math.min(v[i - 1], v[i - 2]);
      if ((c[i] < c[i - 1] || l[i] < l[i - 1]) && volOK && CLV[i] >= 0.75 && l[i] <= rl + 0.25 * wp) outL[i] = 1;
      if ((c[i] > c[i - 1] || h[i] > h[i - 1]) && volOK && CLV[i] <= 0.25 && h[i] >= rh - 0.25 * wp) outS[i] = 1;
    }
  }
  // T14
  for (let bi = 0; bi < 3; bi++) {
    const F = FLAT[bi], HL = sd.HL[bi], LH = sd.LH[bi], VF = sd.VF[bi]; const R = 'R' + (bi + 1);
    onset(A(0, 'T14' + R), (i) => { const f = F[i]; if (f < 0 || !(HL[i] === HL[i]) || !(ATR[i] === ATR[i]) || VF[i] < 0) return -1; return (f === 1 && HL[i] > 0.5 * ATR[i] && VF[i] === 1) ? 1 : 0; });
    onset(A(1, 'T14' + R), (i) => { const f = F[i]; if (f < 0 || !(LH[i] === LH[i]) || !(ATR[i] === ATR[i]) || VF[i] < 0) return -1; return (f === 1 && LH[i] < -0.5 * ATR[i] && VF[i] === 1) ? 1 : 0; });
  }
  // T15 (R2, R3; not BTC)
  if (!ctx.isBTC) for (const bi of [1, 2]) {
    const F = FLAT[bi], RS = sd.RS[bi], BR = sd.BR[bi]; const R = 'R' + (bi + 1);
    onset(A(0, 'T15' + R), (i) => { const f = F[i]; if (f < 0 || !(RS[i] === RS[i]) || !(BR[i] === BR[i])) return -1; return (f === 1 && RS[i] > 0 && BR[i] < 0) ? 1 : 0; });
    onset(A(1, 'T15' + R), (i) => { const f = F[i]; if (f < 0 || !(RS[i] === RS[i]) || !(BR[i] === BR[i])) return -1; return (f === 1 && RS[i] < 0 && BR[i] > 0) ? 1 : 0; });
  }
  // T16 Wyckoff score
  { const P2L = prefix(A(0, 'T2a'), L), P2S = prefix(A(1, 'T2a'), L);
    for (const bi of [1, 2]) {
      const N = BN[bi], F = FLAT[bi], CRb = sd.CR[bi], VD = sd.VDU[bi], HL = sd.HL[bi], LH = sd.LH[bi], VF = sd.VF[bi];
      const PcL = prefix(coreL[bi], L), PcS = prefix(coreS[bi], L);
      const score = (i, d) => {
        let s = 0; if (CRb[i] <= 0.6) s++; if (VD[i] <= 0.7) s++;
        if (i - N + 1 >= 0) { const P2 = d === 0 ? P2L : P2S, Pc = d === 0 ? PcL : PcS; if (P2[i + 1] - P2[i - N + 1] > 0) s++; if (Pc[i + 1] - Pc[i - N + 1] > 0) s++; }
        if (d === 0) { if (HL[i] > 0.5 * ATR[i] && VF[i] === 1) s++; } else { if (LH[i] < -0.5 * ATR[i] && VF[i] === 1) s++; }
        return s;
      };
      for (const th of [3, 4]) for (let d = 0; d < 2; d++) onset(A(d, `T16R${bi + 1}s${th}`), (i) => { const f = F[i]; if (f < 0) return -1; return (f === 1 && score(i, d) >= th) ? 1 : 0; });
    } }
  return T;
}

// ---------------------------------------------------------------- Part 1 feature vector at local row t
function featAt(sd, T, t, ctx) {
  const out = new Float64Array(NF).fill(NaN);
  const { c, v, Pv, PD, ATR, VMA168, EVR, ms } = sd;
  for (let ni = 0; ni < 2; ni++) {
    const N = [72, 168][ni], bi = ni; const inWin = t - N + 1 >= 0; const atr = ATR[t];
    const put = (w, x) => { out[w * 2 + ni] = fin(x); };
    put(0, sd.CR[bi][t]);
    if (inWin) { const rh = sd.RH[bi][t], rl = sd.RL[bi][t]; let m = 0; for (let j = t - N; j >= 0 && m < 720; j--) { if (rl <= c[j] && c[j] <= rh) m++; else break; } put(1, (N + m) / 24); }
    if (inWin && atr !== 0) put(2, sd.W[bi][t] / atr);
    put(3, sd.VDU[bi][t]);
    if (inWin) {
      const Sv = Pv[t + 1] - Pv[t - N + 1];
      if (Sv !== 0) { let Sxv = 0; for (let j = t - N + 1, x = 0; j <= t; j++, x++) Sxv += x * v[j]; const Sx = N * (N - 1) / 2, Sxx = (N - 1) * N * (2 * N - 1) / 6; const slope = (N * Sxv - Sx * Sv) / (N * Sxx - Sx * Sx); put(4, slope * N / (Sv / N)); }
    }
    put(5, sd.NTI[bi][t]); put(6, sd.LUDV[bi][t]); put(7, sd.POS[bi][t]);
    if (atr !== 0) { put(8, sd.HL[bi][t] / atr); put(9, sd.LH[bi][t] / atr); }
    if (t - N >= 0) { put(10, Math.log(c[t] / c[t - N])); put(11, sd.RS[bi][t]); const a0 = sd.OIs[t], a1 = sd.OIs[t - N]; if (a0 === a0 && a1 === a1) put(12, Math.log(a0 / a1)); }
    put(13, sd.fundN(t, N));
    if (inWin) { let mx = NaN; for (let j = t - N + 1; j <= t; j++) { const vm = VMA168[j]; if (!(vm === vm) || vm === 0) continue; const r = v[j] / vm; if (!(mx >= r)) mx = r; } put(14, mx); }
  }
  if (t - 23 >= 0) {
    let mx = NaN; for (let j = t - 23; j <= t; j++) { const e = EVR[j]; if (e === e && !(mx >= e)) mx = e; } out[30] = mx;
    const sv = Pv[t + 1] - Pv[t - 23]; if (sv !== 0) out[31] = fin((PD[t + 1] - PD[t - 23]) / sv);
  }
  if (t - 719 >= 0) { const den = (Pv[t + 1] - Pv[t - 719]) / 720; if (den !== 0) out[32] = fin(((Pv[t + 1] - Pv[t - 23]) / 24) / den); }
  // OCC
  if (t >= 2600) {
    for (let k = 0; k < 2 * NT; k++) {
      const name = TRIGS[k % NT];
      if (name.startsWith('T5') && (!ctx.hasOI || sd.o0 < 0 || t < sd.o0 + 2600)) continue;
      if (name.startsWith('T15') && ctx.isBTC) continue;
      const arr = T[k]; let f = 0; for (let j = t - 71; j <= t; j++) if (arr[j]) { f = 1; break; }
      out[33 + k] = f;
    }
  }
  return out;
}

// ---------------------------------------------------------------- exit tables
function exitTables(sd) {
  const { L, a, bL, o, h, l, c, ATR, RL, RH } = sd; const tabs = [];
  for (let d = 0; d < 2; d++) {
    const dir = d === 0 ? 1 : -1; const row = [];
    for (let x = 0; x < 6; x++) {
      const tb = { row: new Int32Array(L).fill(-1), px: new Float64Array(L), reason: new Uint8Array(L), gross: new Float64Array(L), fund: new Float64Array(L), net15: new Float64Array(L), net05: new Float64Array(L), net0: new Float64Array(L) };
      const cap = EXIT_CAP[x];
      for (let i = a; i <= bL - 1; i++) {
        const atr = ATR[i]; if (!(atr === atr)) continue;
        const E = o[i + 1]; let stop = NaN, take = NaN;
        if (x === 0 || x === 1) { const m = x === 0 ? 2 : 3; stop = dir > 0 ? E - m * atr : E + m * atr; }
        else if (x === 2 || x === 3) { stop = dir > 0 ? Math.max(RL[0][i] - 0.25 * atr, 0.85 * E) : Math.min(RH[0][i] + 0.25 * atr, 1.15 * E); }
        if (x <= 3) take = dir > 0 ? (x === 0 || x === 2 ? E * 1.10 : E * 1.20) : (x === 0 || x === 2 ? E * 0.90 : E * 0.80);
        let j = -1, px = NaN, rs = 0; const last = Math.min(i + cap, bL);
        if (x <= 3) {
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
        let fs = 0; for (let q = lowerBoundI(sd.fk, i + 2); q < sd.fk.length && sd.fk[q] <= j; q++) fs += sd.fr[q];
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

// ---------------------------------------------------------------- main per-symbol job
function jobProc(J) {
  const { dataDir, tmpDir, sym, symIdx, half, hasOI, isBTC, qOff, shifts } = J;
  const K = parseK(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, 'k1h', sym + '.csv.gz'))), sym);
  const fund = parseFunding(fs.readFileSync(path.join(dataDir, 'funding', sym + '.csv')), sym);
  const btc = wBTC(dataDir);
  let oiAt = null;
  if (hasOI) {
    const O = parseOI(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, 'oi1h', sym + '.csv.gz'))));
    const mp = new Map(); for (let i = 0; i < O.ms.length; i++) mp.set(O.ms[i], O.val[i]);
    oiAt = new Float64Array(K.n).fill(NaN); for (let i = 0; i < K.n; i++) { const x = mp.get(K.ms[i]); if (x !== undefined) oiAt[i] = x; }
  }
  const ctx = { btc, fund, oiAt, hasOI, isBTC };
  const SD = J.segs.map((sg) => { const sd = computeSeg(K, sg, ctx); sd.T = buildTriggers(sd, ctx); return sd; });
  const nS = SD.length;
  // ---------- Part 1 matching variables
  for (const sd of SD) {
    const { L, a, bL, PTR, c, ms } = sd;
    sd.ATRP = new Float64Array(L).fill(NaN); sd.per = new Int8Array(L).fill(-1); sd.dec = new Int8Array(L).fill(-1); sd.reg = new Int8Array(L).fill(-1);
    for (let t = a; t <= bL; t++) {
      sd.ATRP[t] = ((PTR[t + 1] - PTR[t - 167]) / 168) / c[t];
      sd.per[t] = ms[t] < H_START ? 0 : 1;
      const b1 = Bclose(ctx, ms[t]), b0 = Bclose(ctx, ms[t] - 720 * HOUR);
      if (b1 === b1 && b0 === b0) { const r30 = b1 / b0 - 1; sd.reg[t] = r30 <= -0.10 ? 0 : (r30 >= 0.10 ? 2 : 1); }
    }
  }
  for (let per = 0; per < 2; per++) {
    const rows = []; SD.forEach((sd, si) => { for (let t = sd.a; t <= sd.bL; t++) if (sd.per[t] === per) rows.push([sd.ATRP[t], sd.ms[t], si, t]); });
    rows.sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]));
    const n = rows.length; rows.forEach((r, pos) => { SD[r[2]].dec[r[3]] = Math.floor(10 * pos / n); });
  }
  // ---------- qualifying arrays, base counts, events, pools
  const base = { elig: new Float64Array(24), qual: new Float64Array(24), eligDec: new Float64Array(240), qualDec: new Float64Array(240), eligReg: new Float64Array(72), qualReg: new Float64Array(72) };
  for (const sd of SD) { sd.fe = {}; for (const H of [72, 168]) sd.fe[H] = forwardExt(sd.c, sd.L, H); sd.Q = []; }
  const p1 = [];
  const needRows = new Map(); // key si*1e7+t -> feature vector
  const need = (si, t) => { const k = si * 1e7 + t; if (!needRows.has(k)) needRows.set(k, null); return k; };
  for (const ty of TYPES) {
    const H = ty.H; const evs = []; const pool1 = new Map(), pool1any = new Map(), pool2 = new Map(), pool2any = new Map();
    const addPool = (mp, key, item) => { let a = mp.get(key); if (!a) { a = []; mp.set(key, a); } a.push(item); };
    SD.forEach((sd, si) => {
      const { a, bL, c } = sd; const fe = sd.fe[H]; const Q = new Uint8Array(sd.L); sd.Q[ty.idx] = Q;
      for (let t = a; t <= bL - H; t++) {
        const q = qualifies(ty, c[t], fe.fmax[t], fe.fmin[t]); if (q) Q[t] = 1;
        const per = sd.per[t], dec = sd.dec[t], reg = sd.reg[t];
        base.elig[ty.idx * 2 + per]++; if (q) base.qual[ty.idx * 2 + per]++;
        base.eligDec[(ty.idx * 2 + per) * 10 + dec]++; if (q) base.qualDec[(ty.idx * 2 + per) * 10 + dec]++;
        if (reg >= 0) { base.eligReg[(ty.idx * 2 + per) * 3 + reg]++; if (q) base.qualReg[(ty.idx * 2 + per) * 3 + reg]++; }
        if (reg < 0) continue;
        const quiet = fe.fmax[t] < c[t] * (1 + ty.X / 2) && fe.fmin[t] > c[t] * (1 - ty.X / 2);
        const item = [si, t, sd.ms[t]];
        if (quiet) { addPool(pool1, (per * 10 + dec) * 3 + reg, item); addPool(pool1any, per * 10 + dec, item); }
        if (!q) { addPool(pool2, (per * 10 + dec) * 3 + reg, item); addPool(pool2any, per * 10 + dec, item); }
      }
      for (const [t0, p, e] of extractEvents(c, a, bL, ty, fe)) evs.push({ si, t0, p, e });
    });
    const draw = (P, seed) => {
      const rng = mulberry32(seed); const ch = []; const used = new Set(); let draws = 0;
      while (ch.length < 5 && draws < 1000) { const k = Math.floor(rng() * P.length); draws++; if (!used.has(k)) { used.add(k); ch.push(P[k]); } }
      if (ch.length < 5) for (let k = 0; k < P.length && ch.length < 5; k++) if (!used.has(k)) { used.add(k); ch.push(P[k]); }
      return ch;
    };
    const outEv = [];
    evs.forEach((ev, li) => {
      const sd = SD[ev.si]; const { t0, p, e } = ev; const c = sd.c; const q = qOff[ty.idx] + li;
      const per = sd.per[t0], dec = sd.dec[t0], reg = sd.reg[t0];
      let mn = Infinity, mx = -Infinity; for (let j = t0; j <= p; j++) { if (c[j] < mn) mn = c[j]; if (c[j] > mx) mx = c[j]; }
      const o = { si: ev.si, seg: sd.segNo, t0, t0ms: sd.ms[t0], pms: sd.ms[p], ems: sd.ms[e], c0: c[t0], hit: p - t0,
        gain: ty.dir > 0 ? c[e] / c[t0] - 1 : 1 - c[e] / c[t0], dd: ty.dir > 0 ? mn / c[t0] - 1 : 1 - mx / c[t0], per, dec, reg, wk: weekOf(sd.ms[t0]) - WK0,
        m1: 0, m2: 0, c1: [], c2: [], pool1: 0, pool2: 0, k0: need(ev.si, t0), k1: [], k2: [] };
      if (reg >= 0) {
        let P = pool1.get((per * 10 + dec) * 3 + reg) || []; if (P.length < 5) P = pool1any.get(per * 10 + dec) || [];
        if (P.length >= 5) { o.m1 = 1; o.pool1 = P.length; for (const it of draw(P, 20261203 + 7919 * ty.idx + q)) { o.c1.push(it[2]); o.k1.push(need(it[0], it[1])); } }
        let P2 = pool2.get((per * 10 + dec) * 3 + reg) || []; if (P2.length < 5) P2 = pool2any.get(per * 10 + dec) || [];
        if (P2.length >= 5) { o.m2 = 1; o.pool2 = P2.length; for (const it of draw(P2, 20261213 + 7919 * ty.idx + q)) { o.c2.push(it[2]); o.k2.push(need(it[0], it[1])); } }
      }
      outEv.push(o);
    });
    p1.push(outEv);
  }
  for (const k of needRows.keys()) { const si = Math.floor(k / 1e7), t = k - si * 1e7; needRows.set(k, featAt(SD[si], SD[si].T, t, ctx)); }
  const p1out = [];
  for (const ty of TYPES) {
    const evs = p1[ty.idx]; const nE = evs.length; const F = new Float64Array(nE * NF * 6).fill(NaN); const C2 = new Uint8Array(nE * NF * 2);
    evs.forEach((o, e) => {
      const fe = needRows.get(o.k0); const f1 = o.k1.map((k) => needRows.get(k)); const f2 = o.k2.map((k) => needRows.get(k));
      for (let f = 0; f < NF; f++) {
        const base6 = (e * NF + f) * 6; const x = fe[f]; F[base6] = x;
        for (let j = 0; j < f1.length; j++) F[base6 + 1 + j] = f1[j][f];
        if (x === x) { let num = 0, cnt = 0; for (let j = 0; j < f2.length; j++) { const y = f2[j][f]; if (y === y) { cnt++; num += x > y ? 2 : (x === y ? 1 : 0); } } C2[(e * NF + f) * 2] = num; C2[(e * NF + f) * 2 + 1] = cnt; }
      }
      delete o.k0; delete o.k1; delete o.k2;
    });
    p1out.push({ evs, F, C2 });
  }
  needRows.clear();
  // ---------- precision table counts: [k(130)][per 2][xh 6][7]
  const prec = new Float64Array(130 * 2 * 6 * 7);
  const qsym = (ti, per) => (base.elig[ti * 2 + per] > 0 ? base.qual[ti * 2 + per] / base.elig[ti * 2 + per] : NaN);
  const qdec = (ti, per, dec) => { const e = base.eligDec[(ti * 2 + per) * 10 + dec]; return e > 0 ? base.qualDec[(ti * 2 + per) * 10 + dec] / e : NaN; };
  for (const sd of SD) {
    for (let k = 0; k < 130; k++) {
      const d = k < NT ? 0 : 1; const arr = sd.T[k];
      for (let i = sd.a; i <= sd.bL; i++) {
        if (!arr[i]) continue; const per = sd.per[i], dec = sd.dec[i];
        for (let xh = 0; xh < 6; xh++) {
          const H = xh % 2 ? 168 : 72; if (i > sd.bL - H) continue;
          const tS = d === 0 ? xh : 6 + xh, tO = d === 0 ? 6 + xh : xh; const o = ((k * 2 + per) * 6 + xh) * 7;
          prec[o]++; if (sd.Q[tS][i]) prec[o + 1]++; if (sd.Q[tO][i]) prec[o + 2]++;
          const qs = qsym(tS, per); if (qs === qs) { prec[o + 3] += qs; prec[o + 4]++; }
          const qd = qdec(tS, per, dec); if (qd === qd) { prec[o + 5] += qd; prec[o + 6]++; }
        }
      }
    }
  }
  // ---------- Part 2
  for (const sd of SD) {
    sd.ex = exitTables(sd);
    sd.pos = []; // sorted trigger positions in [a, bL]
    for (let k = 0; k < 130; k++) { const arr = sd.T[k]; const g = []; for (let i = sd.a; i <= sd.bL; i++) if (arr[i]) g.push(i); sd.pos.push(Int32Array.from(g)); }
  }
  // real grid
  const RF = 16; const ragg = new Float64Array(NV * 2 * RF); const liq = new Float64Array(NV * 2 * 3 * 5);
  const rwOff = new Int32Array(NV + 1); const rwW = new GrowI(4096), rwS = new GrowF(4096), rwN = new GrowI(4096);
  const trades = new GrowF(1 << 16);
  for (let vi = 0; vi < NV; vi++) {
    const V = VARS[vi]; const k = V.d * NT + V.t; const dir = V.d === 0 ? 1 : -1;
    let last = -1, curW = -1, curS = 0, curN = 0, curPer = -1;
    const flush = () => { if (curW < 0) return; rwW.push(curW); rwS.push(curS); rwN.push(curN); const o = (vi * 2 + curPer) * RF; ragg[o + 12] += curS * curS; ragg[o + 13] += curS * curN; ragg[o + 14] += curN * curN; ragg[o + 15] += 1; };
    for (const sd of SD) {
      const tb = sd.ex[V.d][V.x]; const pos = sd.pos[k];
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
        const qv720 = (sd.PQV[i + 1] - sd.PQV[i - 719]) / 720; const bk = qv720 < 200000 ? 0 : (qv720 < 2000000 ? 1 : 2);
        const lo = ((vi * 2 + per) * 3 + bk) * 5; liq[lo]++; liq[lo + 1] += n15; liq[lo + 2] += n15 * n15; if (n15 > 0) liq[lo + 3]++; liq[lo + 4] += tb.gross[i];
        trades.push(vi); trades.push(sd.segNo); trades.push(half * 2 + per); trades.push(sd.ms[i]); trades.push(entryMs); trades.push(sd.o[i + 1]); trades.push(sd.ms[j] + HOUR); trades.push(tb.px[i]); trades.push(tb.reason[i]); trades.push(tb.gross[i]); trades.push(tb.fund[i]);
        last = sd.s0 + j;
      }
    }
    flush(); rwOff[vi + 1] = rwW.n;
  }
  const trOut = trades.out(); fs.writeFileSync(path.join(tmpDir, `tr_${String(symIdx).padStart(4, '0')}.bin`), Buffer.from(trOut.buffer, trOut.byteOffset, trOut.byteLength));
  // null grid (half A only)
  let nul = null;
  if (shifts) {
    const NR = shifts.length; const PF = 6; const npart = new Float64Array(NR * NPV * 2 * PF);
    const nOff = new Int32Array(NR * NPV + 1); const nwW = new GrowI(1 << 16), nwS = new GrowF(1 << 16), nwN = new GrowI(1 << 16);
    const bufs = SD.map((sd) => new Int32Array(sd.L));
    const cnts = new Int32Array(nS);
    for (let r = 0; r < NR; r++) {
      const s = shifts[r];
      for (let d = 0; d < 2; d++) for (let t = 3; t < NT; t++) {
        const k = d * NT + t;
        SD.forEach((sd, si) => {
          const pos = sd.pos[k], M = sd.bL - sd.a + 1, a = sd.a, buf = bufs[si]; let n = 0;
          const cut = a + M - s; const k0 = lowerBoundI(pos, cut);
          for (let q = k0; q < pos.length; q++) buf[n++] = pos[q] + s - M;
          for (let q = 0; q < k0; q++) buf[n++] = pos[q] + s;
          cnts[si] = n;
        });
        for (let x = 0; x < 6; x++) {
          const cId = r * NPV + pvOf(d, t, x);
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
  return { symIdx, p1: p1out, base, prec, real: { ragg, liq, rwOff, rwW: rwW.out(), rwS: rwS.out(), rwN: rwN.out(), nTrades: trOut.length / 11 }, nul };
}

if (!isMainThread) {
  parentPort.on('message', (msg) => {
    try {
      if (msg.kind === 'scan') parentPort.postMessage({ id: msg.id, res: jobScan(msg.job) });
      else if (msg.kind === 'proc') {
        const res = jobProc(msg.job); const tr = [];
        for (const p of res.p1) { tr.push(p.F.buffer, p.C2.buffer); }
        tr.push(res.prec.buffer, res.real.ragg.buffer, res.real.liq.buffer, res.real.rwOff.buffer, res.real.rwW.buffer, res.real.rwS.buffer, res.real.rwN.buffer);
        if (res.nul) tr.push(res.nul.npart.buffer, res.nul.nOff.buffer, res.nul.nwW.buffer, res.nul.nwS.buffer, res.nul.nwN.buffer);
        parentPort.postMessage({ id: msg.id, res }, tr);
      }
    } catch (e) { parentPort.postMessage({ id: msg.id, err: String(e && e.stack || e) }); }
  });
}

// ================================================================= MAIN SIDE
function log(...a) { console.log(new Date().toISOString().slice(11, 19), ...a); }
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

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

// two-way clustered statistics from cluster sums (expanded form)
function vK(G, A, B, C, m, n) { return G / (G - 1) * (A - 2 * m * B + m * m * C) / (n * n); }

async function main() {
  const T_START = Date.now();
  const dataDir = path.resolve(process.argv[2] || 'exports/big/wyckoff');
  const outDir = path.resolve(process.argv[3] || 'analysis/wyckoff');
  const X = process.env.WY_SUFFIX || 'B';
  const bigOut = path.join(dataDir, 'out'); const tmpDir = path.join(bigOut, 'tmp_' + X);
  fs.mkdirSync(bigOut, { recursive: true }); fs.rmSync(tmpDir, { recursive: true, force: true }); fs.mkdirSync(tmpDir, { recursive: true });
  const nW = Number(process.env.WY_WORKERS || Math.max(1, Math.min(20, os.cpus().length - 2)));
  const LIMIT = Number(process.env.WY_LIMIT || 0);
  const NR = Number(process.env.WY_NULLS || 100);
  log('builder', X, 'workers', nW, 'limit', LIMIT, 'nulls', NR);
  // ---------- manifest + universe candidates
  const manPath = path.join(dataDir, 'manifest.json'); const manBuf = fs.readFileSync(manPath); const manifest = JSON.parse(manBuf.toString('utf8'));
  const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']); const DROP = new Set(['BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT', 'USDCUSDT']);
  const excluded = []; const cands = [];
  for (const e of manifest.symbols) {
    if (!e.included) { excluded.push({ symbol: e.symbol, reason: 'manifest included=false: ' + (e.excludedReason || '') }); continue; }
    if (DROP.has(e.symbol)) { excluded.push({ symbol: e.symbol, reason: 'index/stable contract' }); continue; }
    if (e.assetClass !== 'crypto' && !RELAB.has(e.symbol)) { excluded.push({ symbol: e.symbol, reason: 'assetClass ' + e.assetClass }); continue; }
    cands.push(e);
  }
  cands.sort((a, b) => (a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : 0));
  const oiFiles = new Set(fs.readdirSync(path.join(dataDir, 'oi1h')).filter((f) => f.endsWith('.csv.gz')).map((f) => f.replace('.csv.gz', '')));
  log('candidates', cands.length);
  const scan = new Array(cands.length);
  await runPool(nW, cands.map((e) => ({ kind: 'scan', job: { dataDir, sym: e.symbol, firstSegOnly: RELAB.has(e.symbol), hasOIFile: oiFiles.has(e.symbol) } })), (id, res) => { scan[id] = res; });
  let U = [];
  for (let i = 0; i < cands.length; i++) {
    const s = scan[i]; const e = cands[i];
    if (!s.segs.length) { excluded.push({ symbol: e.symbol, reason: 'no segment with >= 4320 rows' }); continue; }
    U.push({ sym: e.symbol, man: e, scan: s, hasOI: oiFiles.has(e.symbol) && e.symbol !== 'BTCDOMUSDT', delistedGroup: e.delisted === true || e.symbol === 'ANTUSDT' || e.symbol === 'MDTUSDT' });
  }
  // integrity counts (full universe, before any LIMIT)
  const integ = { universe_symbols: U.length, candidates: cands.length, kept_segments: 0, dropped_segments: [], two_segment_symbols: [], rows: 0, closed: 0, end_of_data: 0, min_M: Infinity, delisted_manifest: 0, delisted_group: 0, signal_before_2024: 0, firstBar_before_2022: 0, bars: {}, bars_all_candidate_rows: {}, btc_rows: null, funding: { files: 0, rows: 0, ascending: true, onHour: true }, oi: { files: 0, rows: 0, ascending: true, onHour: true, positive: true } };
  const addI = (acc, x) => { for (const k of Object.keys(x)) acc[k] = (acc[k] || 0) + x[k]; };
  for (const s of scan) addI(integ.bars_all_candidate_rows, s.integAll); // all rows of the 650 candidate files (plan's 306 / 349 / 1 counts)
  for (const s of scan) for (const dsg of s.dropped) integ.dropped_segments.push({ symbol: s.sym, segNo: dsg.segNo, rows: dsg.rows });
  for (const u of U) {
    const s = u.scan; integ.kept_segments += s.segs.length; if (s.segs.length > 1) integ.two_segment_symbols.push(u.sym);
    for (const sg of s.segs) { integ.rows += sg.rows; if (sg.endType === 'closed') integ.closed++; else integ.end_of_data++; integ.min_M = Math.min(integ.min_M, sg.b - (sg.s0 + 720) + 1); }
    if (u.man.delisted === true) integ.delisted_manifest++; if (u.delistedGroup) integ.delisted_group++;
    if (s.segs.some((sg) => sg.msA < H_START)) integ.signal_before_2024++;
    if (Date.parse(u.man.firstBar) < Date.parse('2022-01-01T00:00:00Z')) integ.firstBar_before_2022++;
    addI(integ.bars, s.integKept);
    if (u.sym === 'BTCUSDT') integ.btc_rows = { rows: s.n, segments: s.segsAll.length };
    if (s.funding) { integ.funding.files++; integ.funding.rows += s.funding.rows; if (!s.funding.ascending) integ.funding.ascending = false; if (!s.funding.onHour) integ.funding.onHour = false; }
    if (u.hasOI && s.oi) { integ.oi.files++; integ.oi.rows += s.oi.rows; if (!s.oi.ascending) integ.oi.ascending = false; if (!s.oi.onHour) integ.oi.onHour = false; if (!s.oi.positive) integ.oi.positive = false; }
  }
  // hashes
  const combo = (list) => sha256(Buffer.from(list.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([f, h]) => `${f}:${h}\n`).join(''), 'utf8'));
  const hashes = { manifest: { path: manPath, bytes: manBuf.length, sha256: sha256(manBuf) },
    k1h: combo(U.map((u) => [u.sym + '.csv.gz', u.scan.kSha])), oi1h: combo(U.filter((u) => u.hasOI).map((u) => [u.sym + '.csv.gz', u.scan.oi.sha])), funding: combo(U.map((u) => [u.sym + '.csv', u.scan.funding.sha])),
    files: { k1h: U.length, oi1h: U.filter((u) => u.hasOI).length, funding: U.length } };
  log('universe', U.length, 'segments', integ.kept_segments, 'rows', integ.rows, 'closed', integ.closed, 'eod', integ.end_of_data, 'minM', integ.min_M);
  // halves (always on the full universe)
  const shuffled = U.map((u) => u.sym); { const rng = mulberry32(20261205); for (let k = shuffled.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = shuffled[k]; shuffled[k] = shuffled[j]; shuffled[j] = t; } }
  const nA = Math.ceil(shuffled.length / 2); const halfOf = {}; shuffled.forEach((s, i) => { halfOf[s] = i < nA ? 0 : 1; });
  const halves = { A: shuffled.slice(0, nA).sort(), B: shuffled.slice(nA).sort() };
  if (LIMIT) U = U.slice(0, LIMIT);
  const NU = U.length;
  U.forEach((u, i) => { u.idx = i; u.half = halfOf[u.sym]; });
  // q offsets
  const qOffs = []; { const acc = new Array(12).fill(0); for (const u of U) { qOffs.push(acc.slice()); for (let t = 0; t < 12; t++) acc[t] += u.scan.evCount[t]; } log('events per type', acc.join(',')); }
  // null shifts
  const shifts = []; for (let r = 1; r <= NR; r++) { const u = mulberry32(20261209 + r)(); shifts.push(720 + Math.floor(u * 2161)); }
  // ---------- accumulators
  const AF = 20; const acc = new Float64Array(NV * 4 * AF); const perSymS = new Float64Array(NV * 4 * NU), perSymN = new Int32Array(NV * 4 * NU);
  const wkS = new Float64Array(2 * NV * NWK), wkN = new Int32Array(2 * NV * NWK); const liq = new Float64Array(NV * 2 * 3 * 5);
  const NF10 = 10; const nacc = new Float64Array(NR * NPV * 2 * NF10); const nwS = new Float64Array(NR * NPV * NWK), nwN = new Int32Array(NR * NPV * NWK);
  const prec = new Float64Array(3 * 130 * 2 * 6 * 7); // [halfGroup: 0 pooled,1 A,2 B]
  const P1 = TYPES.map(() => []); const baseBySym = new Array(NU); let nTradesTotal = 0;
  const pending = new Map(); let nextMerge = 0;
  const merge = (res) => {
    const u = U[res.symIdx]; const hf = u.half;
    for (let t = 0; t < 12; t++) P1[t].push({ si: res.symIdx, half: hf, ...res.p1[t] });
    baseBySym[res.symIdx] = res.base;
    for (let i = 0; i < res.prec.length; i++) { prec[i] += res.prec[i]; prec[(1 + hf) * res.prec.length + i] += res.prec[i]; }
    const R = res.real; nTradesTotal += R.nTrades;
    for (let v = 0; v < NV; v++) for (let per = 0; per < 2; per++) {
      const s = (v * 2 + per) * 16; const n = R.ragg[s]; if (!n) continue; const cell = hf * 2 + per; const o = (v * 4 + cell) * AF;
      for (let f = 0; f < 12; f++) acc[o + f] += R.ragg[s + f];
      const S = R.ragg[s + 2]; acc[o + 12] += S * S; acc[o + 13] += S * n; acc[o + 14] += n * n; acc[o + 15] += 1;
      acc[o + 16] += R.ragg[s + 12]; acc[o + 17] += R.ragg[s + 13]; acc[o + 18] += R.ragg[s + 14]; acc[o + 19] += R.ragg[s + 15];
      perSymS[(v * 4 + cell) * NU + res.symIdx] = S; perSymN[(v * 4 + cell) * NU + res.symIdx] = n;
    }
    for (let i = 0; i < R.liq.length; i++) liq[i] += R.liq[i];
    for (let v = 0; v < NV; v++) { const base = (hf * NV + v) * NWK; for (let q = R.rwOff[v]; q < R.rwOff[v + 1]; q++) { wkS[base + R.rwW[q]] += R.rwS[q]; wkN[base + R.rwW[q]] += R.rwN[q]; } }
    if (res.nul) {
      const N = res.nul;
      for (let cId = 0; cId < NR * NPV; cId++) {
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
  const order = U.map((u, i) => i);
  await runPool(nW, order.map((i) => ({ kind: 'proc', job: { dataDir, tmpDir, sym: U[i].sym, symIdx: i, half: U[i].half, hasOI: U[i].hasOI, isBTC: U[i].sym === 'BTCUSDT', qOff: qOffs[i],
    segs: U[i].scan.segs.map((s) => ({ s0: s.s0, b: s.b, segNo: s.segNo, endType: s.endType })), shifts: U[i].half === 0 ? shifts : null } })), (id, res) => {
    pending.set(id, res);
    while (pending.has(nextMerge)) { const r = pending.get(nextMerge); pending.delete(nextMerge); merge(r); nextMerge++; if (nextMerge % 50 === 0) log('merged', nextMerge, '/', NU); }
  });
  const procSec = (Date.now() - tProc0) / 1000;
  log('symbols processed in', procSec.toFixed(0), 's; real trades', nTradesTotal);

  // ================================================================= PART 1 statistics
  const tP1 = Date.now();
  const typeMeta = TYPES.map((ty) => {
    const chunks = P1[ty.idx]; let nE = 0, un = 0, un2 = 0; const unBy = {}; const pools1 = [], pools2 = []; const cnt = { R: 0, H: 0, A: 0, B: 0, RA: 0, HA: 0, RB: 0, HB: 0 };
    for (const ch of chunks) for (const e of ch.evs) {
      nE++; const P = e.per ? 'H' : 'R', HH = ch.half ? 'B' : 'A'; cnt[P]++; cnt[HH]++; cnt[P + HH]++;
      if (!e.m1) { un++; const k = `${P}_dec${e.dec}`; unBy[k] = (unBy[k] || 0) + 1; } else pools1.push(e.pool1);
      if (!e.m2) un2++; else pools2.push(e.pool2);
    }
    pools1.sort((a, b) => a - b); pools2.sort((a, b) => a - b);
    return { type: ty.id, events: nE, counts: cnt, unmatched: un, unmatched_by_period_decile: unBy, unmatched_c2: un2, pool_min: pools1.length ? pools1[0] : null, pool_median: median(pools1), pool_c2_min: pools2.length ? pools2[0] : null, pool_c2_median: median(pools2) };
  });
  // two-way t helper for event-level data (x ordered by symbol then time)
  const twoWayArr = (x, sy, wk, n) => {
    let S = 0; for (let i = 0; i < n; i++) S += x[i]; const m = S / n;
    let Aa = 0, Ba = 0, Ca = 0, Gs = 0, As = 0, Bs = 0, Cs = 0, Gsw = 0;
    let i = 0; while (i < n) { let j = i, s = 0; while (j < n && sy[j] === sy[i]) { s += x[j]; j++; } const c = j - i; Aa += s * s; Ba += s * c; Ca += c * c; Gs++;
      let k = i; while (k < j) { let q = k, s2 = 0; while (q < j && wk[q] === wk[k]) { s2 += x[q]; q++; } const c2 = q - k; As += s2 * s2; Bs += s2 * c2; Cs += c2 * c2; Gsw++; k = q; } i = j; }
    const ws = new Float64Array(NWK + 10), wn = new Int32Array(NWK + 10); for (let q = 0; q < n; q++) { ws[wk[q]] += x[q]; wn[wk[q]]++; }
    let Aw = 0, Bw = 0, Cw = 0, Gw = 0; for (let w = 0; w < ws.length; w++) if (wn[w]) { Aw += ws[w] * ws[w]; Bw += ws[w] * wn[w]; Cw += wn[w] * wn[w]; Gw++; }
    const Vs = Gs > 1 ? vK(Gs, Aa, Ba, Ca, m, n) : NaN, Vw = Gw > 1 ? vK(Gw, Aw, Bw, Cw, m, n) : NaN, Vsw = Gsw > 1 ? vK(Gsw, As, Bs, Cs, m, n) : NaN;
    return { m, Gs, Gw, Vs, Vw, Vsw };
  };
  const tests = []; const NE_MAX = Math.max(...typeMeta.map((t) => t.events), 1);
  const X1 = new Float64Array(NE_MAX), SY = new Int32Array(NE_MAX), WKa = new Int32Array(NE_MAX), PER = new Uint8Array(NE_MAX), HF = new Uint8Array(NE_MAX), EVV = new Float64Array(NE_MAX);
  const CTV = new Float64Array(NE_MAX * 5), CTSY = new Int32Array(NE_MAX * 5); const X2 = new Float64Array(NE_MAX), SY2 = new Int32Array(NE_MAX), WK2 = new Int32Array(NE_MAX);
  const collect = (ty, f) => { // fills arrays, returns counts
    let n = 0, nc = 0, n2 = 0;
    for (const ch of P1[ty.idx]) {
      const F = ch.F, C2 = ch.C2;
      for (let e = 0; e < ch.evs.length; e++) {
        const ev = ch.evs[e]; const b6 = (e * NF + f) * 6; const fe = F[b6]; if (!(fe === fe)) continue;
        if (ev.m1) { let num = 0, cnt = 0; for (let j = 1; j <= 5; j++) { const fc = F[b6 + j]; if (fc === fc) { cnt++; num += fe > fc ? 2 : (fe === fc ? 1 : 0); } }
          if (cnt) { X1[n] = num / (2 * cnt) - 0.5; SY[n] = ch.si; WKa[n] = ev.wk; PER[n] = ev.per; HF[n] = ch.half; EVV[n] = fe; n++; for (let j = 1; j <= 5; j++) { const fc = F[b6 + j]; if (fc === fc) { CTV[nc] = fc; CTSY[nc] = ch.si; nc++; } } } }
        if (ev.m2) { const c2n = C2[(e * NF + f) * 2], c2c = C2[(e * NF + f) * 2 + 1]; if (c2c) { X2[n2] = c2n / (2 * c2c) - 0.5; SY2[n2] = ch.si; WK2[n2] = ev.wk; n2++; } }
      }
    }
    return { n, nc, n2 };
  };
  const symSums = (n) => { const syms = [], S = [], N = []; for (let i = 0; i < n; i++) { if (!syms.length || syms[syms.length - 1] !== SY[i]) { syms.push(SY[i]); S.push(0); N.push(0); } S[S.length - 1] += X1[i]; N[N.length - 1]++; } return { syms, S, N }; };
  for (const ty of TYPES) {
    for (let f = 0; f < NF; f++) {
      const ti = ty.idx * NF + f; const { n, nc, n2 } = collect(ty, f);
      const T = { test: ti, type: ty.id, feature: FEATS[f], n_events: n, G_sym: 0, G_wk: 0, auc: null, auc_ci: null, t: null, p: 1, t_sym: null, t_wk: null, median_diff: null, bh: false, robust: false, auc_R: null, auc_H: null, auc_A: null, auc_B: null, auc_c2: null, t_c2: null, n_c2: n2, flagged: false };
      if (n > 0) {
        const tw = twoWayArr(X1, SY, WKa, n); T.G_sym = tw.Gs; T.G_wk = tw.Gw; T._auc = 0.5 + tw.m; T.auc = T._auc;
        const V = Math.max(tw.Vs, tw.Vw, tw.Vs + tw.Vw - tw.Vsw);
        if (Math.min(tw.Gs, tw.Gw) < 10 || !(V > 0)) { T.flagged = true; T._p = 1; } else { const t = tw.m / Math.sqrt(V); const df = Math.min(tw.Gs, tw.Gw) - 1; T._t = t; T._p = pTwoSided(t, df); T.df = df; }
        if (tw.Vs > 0) T.t_sym = tw.m / Math.sqrt(tw.Vs); if (tw.Vw > 0) T.t_wk = tw.m / Math.sqrt(tw.Vw);
        // subsets
        const sub = [[0, 0, 0, 0], [0, 0, 0, 0]]; let sR = 0, nR = 0, sH = 0, nH = 0, sA = 0, nA2 = 0, sB = 0, nB = 0;
        for (let i = 0; i < n; i++) { if (PER[i]) { sH += X1[i]; nH++; } else { sR += X1[i]; nR++; } if (HF[i]) { sB += X1[i]; nB++; } else { sA += X1[i]; nA2++; } }
        T._aR = nR ? 0.5 + sR / nR : null; T._aH = nH ? 0.5 + sH / nH : null; T._aA = nA2 ? 0.5 + sA / nA2 : null; T._aB = nB ? 0.5 + sB / nB : null;
        // medians
        const ev = EVV.slice(0, n).sort(), ct = CTV.slice(0, nc).sort(); T._md = median(ev) - median(ct);
        // bootstrap AUC by symbol clusters
        const ss = symSums(n); const G = ss.syms.length; const rng = mulberry32(20261207 + ti); const bs = new Float64Array(1000);
        for (let bI = 0; bI < 1000; bI++) { let S = 0, N = 0; for (let g = 0; g < G; g++) { const k = Math.floor(rng() * G); S += ss.S[k]; N += ss.N[k]; } bs[bI] = 0.5 + S / N; }
        bs.sort(); T._ci = [bs[25], bs[974]];
      }
      if (n2 > 0) {
        let S = 0; for (let i = 0; i < n2; i++) S += X2[i]; T._auc2 = 0.5 + S / n2;
        const tw = twoWayArr(X2, SY2, WK2, n2); const V = Math.max(tw.Vs, tw.Vw, tw.Vs + tw.Vw - tw.Vsw);
        if (!(Math.min(tw.Gs, tw.Gw) < 10 || !(V > 0))) T._t2 = tw.m / Math.sqrt(V);
      }
      tests.push(T);
    }
    log('part1 type', ty.id, 'done');
  }
  // BH
  const M1 = tests.length; const ord1 = tests.map((t, i) => i).sort((a, b) => ((tests[a]._p ?? 1) - (tests[b]._p ?? 1)) || (a - b));
  let k1 = 0; for (let r = 1; r <= M1; r++) if ((tests[ord1[r - 1]]._p ?? 1) <= 0.05 * r / M1) k1 = r;
  for (let r = 0; r < k1; r++) tests[ord1[r]].bh = true;
  const sgn = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  for (const T of tests) {
    if (T._auc === undefined) continue; const s = sgn(T._auc - 0.5);
    T.robust = T.bh && Math.abs(T._auc - 0.5) >= 0.05 && s !== 0 && [T._aR, T._aH, T._aA, T._aB].every((a) => a !== null && sgn(a - 0.5) === s) && T._auc2 !== undefined && sgn(T._auc2 - 0.5) === s;
  }
  // top-100 by |AUC-0.5| with median-difference CIs (same bootstrap draws)
  const withAuc = tests.filter((t) => t._auc !== undefined); withAuc.sort((a, b) => (Math.abs(b._auc - 0.5) - Math.abs(a._auc - 0.5)) || (a.test - b.test));
  const top100 = withAuc.slice(0, 100);
  const wMedian = (vals, syms, n, w) => { // vals sorted with parallel syms
    let W = 0; for (let i = 0; i < n; i++) W += w[syms[i]]; if (!W) return NaN; const r1 = Math.floor((W - 1) / 2), r2 = Math.floor(W / 2); let acc2 = 0, v1 = NaN, v2 = NaN;
    for (let i = 0; i < n; i++) { const ww = w[syms[i]]; if (!ww) continue; const lo = acc2, hi = acc2 + ww - 1; if (v1 !== v1 && r1 >= lo && r1 <= hi) v1 = vals[i]; if (r2 >= lo && r2 <= hi) { v2 = vals[i]; break; } acc2 += ww; }
    return (v1 + v2) / 2;
  };
  for (const T of top100) {
    const ty = TYPES[Math.floor(T.test / NF)], f = T.test % NF; const { n, nc } = collect(ty, f);
    const eo = Array.from({ length: n }, (_, i) => i).sort((a, b) => EVV[a] - EVV[b]); const ev = Float64Array.from(eo, (i) => EVV[i]), evs = Int32Array.from(eo, (i) => SY[i]);
    const co = Array.from({ length: nc }, (_, i) => i).sort((a, b) => CTV[a] - CTV[b]); const cv = Float64Array.from(co, (i) => CTV[i]), cvs = Int32Array.from(co, (i) => CTSY[i]);
    const ss = symSums(n); const G = ss.syms.length; const rng = mulberry32(20261207 + T.test); const md = new Float64Array(1000); const w = new Int32Array(NU);
    for (let bI = 0; bI < 1000; bI++) { w.fill(0); for (let g = 0; g < G; g++) { const k = Math.floor(rng() * G); w[ss.syms[k]]++; } md[bI] = wMedian(ev, evs, n, w) - wMedian(cv, cvs, nc, w); }
    md.sort(); T._mdci = [md[25], md[974]];
  }
  const p1sec = (Date.now() - tP1) / 1000; log('part1 stats in', p1sec.toFixed(0), 's; BH k', k1);
  const testOut = (T) => ({ test: T.test, type: T.type, feature: T.feature, n_events: T.n_events, G_sym: T.G_sym, G_wk: T.G_wk, auc: r8(T._auc), auc_ci: T._ci ? T._ci.map(r8) : null, t: r4(T._t), p: r8(T._p ?? 1), df: T.df ?? null,
    t_sym: r4(T.t_sym), t_wk: r4(T.t_wk), median_diff: r8(T._md), bh: T.bh, robust: T.robust, auc_R: r8(T._aR), auc_H: r8(T._aH), auc_A: r8(T._aA), auc_B: r8(T._aB), auc_c2: r8(T._auc2), t_c2: r4(T._t2), n_c2: T.n_c2, flagged: T.flagged });

  // ---------- base rates (3.7)
  const groupsOf = (u) => { const g = ['all']; if (u.sym === 'BTCUSDT') g.push('BTC'); if (u.sym === 'ETHUSDT') g.push('ETH'); if (u.sym === 'SOLUSDT') g.push('SOL'); g.push(Date.parse(u.man.firstBar) < Date.parse('2022-01-01T00:00:00Z') ? 'listed_pre2022' : 'listed_2022plus'); if (u.delistedGroup) g.push('delisted'); g.push(u.half ? 'half_B' : 'half_A'); return g; };
  const GROUPS = ['all', 'BTC', 'ETH', 'SOL', 'listed_pre2022', 'listed_2022plus', 'delisted', 'half_A', 'half_B'];
  const pct = (sorted, p) => (sorted.length ? sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] : null);
  const baseRates = TYPES.map((ty) => {
    const out = {};
    for (const per of [0, 1]) for (const g of GROUPS) {
      let elig = 0, qual = 0; const hit = [], gain = [], dd = [];
      for (const u of U) { if (!groupsOf(u).includes(g)) continue; const b = baseBySym[u.idx]; elig += b.elig[ty.idx * 2 + per]; qual += b.qual[ty.idx * 2 + per]; }
      for (const ch of P1[ty.idx]) { if (!groupsOf(U[ch.si]).includes(g)) continue; for (const e of ch.evs) if (e.per === per) { hit.push(e.hit); gain.push(e.gain); dd.push(e.dd); } }
      hit.sort((a, b) => a - b); gain.sort((a, b) => a - b); dd.sort((a, b) => a - b);
      const sy = elig / 8760;
      out[`${per ? 'H' : 'R'}_${g}`] = { events: hit.length, symbol_years: r4(sy), events_per_symbol_year: sy ? r4(hit.length / sy) : null, qualifying_share: elig ? r8(qual / elig) : null, median_hit_hours: median(hit), median_gain: r8(median(gain)), median_dd_before_hit: r8(median(dd)), p10_dd_before_hit: r8(pct(dd, 0.1)) };
    }
    const byDec = {}, byReg = {};
    for (const per of [0, 1]) {
      for (let d = 0; d < 10; d++) { let e = 0, q = 0; for (const u of U) { const b = baseBySym[u.idx]; e += b.eligDec[(ty.idx * 2 + per) * 10 + d]; q += b.qualDec[(ty.idx * 2 + per) * 10 + d]; } byDec[`${per ? 'H' : 'R'}_dec${d}`] = { eligible_rows: e, qualifying_share: e ? r8(q / e) : null }; }
      ['down', 'flat', 'up'].forEach((rn, ri) => { let e = 0, q = 0; for (const u of U) { const b = baseBySym[u.idx]; e += b.eligReg[(ty.idx * 2 + per) * 3 + ri]; q += b.qualReg[(ty.idx * 2 + per) * 3 + ri]; } byReg[`${per ? 'H' : 'R'}_${rn}`] = { eligible_rows: e, qualifying_share: e ? r8(q / e) : null }; });
    }
    return { type: ty.id, groups: out, qualifying_share_by_decile_all: byDec, qualifying_share_by_regime_all: byReg };
  });

  // ================================================================= PART 2 statistics
  const tP2 = Date.now();
  const CELLS = ['RA', 'HA', 'RB', 'HB'];
  const cellStats = (v, cellName) => {
    const parts = cellName.length === 2 ? [CELLS.indexOf(cellName)] : (cellName === 'R' ? [0, 2] : [1, 3]);
    const F = new Float64Array(AF); for (const c of parts) { const o = (v * 4 + c) * AF; for (let k = 0; k < AF; k++) F[k] += acc[o + k]; }
    const n = F[0]; const st = { n };
    if (!n) return { n: 0, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, pf: null, avg_hold_h: null, delist_n: 0, delist_mean_net: null, n_symbols: 0, top5_share: null, t_cl: null, p: 1, df: null, G_sym: 0, G_wk: 0, t_wk: null, t_sym: null, t_plain: null, _m: NaN };
    const m = F[2] / n;
    const per = cellName === 'RA' || cellName === 'RB' || cellName === 'R' ? 0 : 1; const w0 = per ? WK_H : 0, w1 = per ? NWK : WK_H;
    const hs = cellName === 'RA' || cellName === 'HA' ? [0] : (cellName === 'RB' || cellName === 'HB' ? [1] : [0, 1]);
    let Aw = 0, Bw = 0, Cw = 0, Gw = 0; for (let w = w0; w < w1; w++) { let s = 0, c = 0; for (const h of hs) { s += wkS[(h * NV + v) * NWK + w]; c += wkN[(h * NV + v) * NWK + w]; } if (c) { Aw += s * s; Bw += s * c; Cw += c * c; Gw++; } }
    const Gs = F[15], Gsw = F[19];
    const Vs = Gs > 1 ? vK(Gs, F[12], F[13], F[14], m, n) : NaN, Vw = Gw > 1 ? vK(Gw, Aw, Bw, Cw, m, n) : NaN, Vsw = Gsw > 1 ? vK(Gsw, F[16], F[17], F[18], m, n) : NaN;
    const V = Math.max(Vs, Vw, Vs + Vw - Vsw); let t = null, p = 1, df = null;
    if (Math.min(Gs, Gw) >= 2 && V > 0) { t = m / Math.sqrt(V); df = Math.min(Gs, Gw) - 1; p = pOneSided(t, df); }
    const sd = n > 1 ? Math.sqrt(Math.max(0, (F[11] - F[2] * F[2] / n) / (n - 1))) : NaN;
    // per-symbol sums
    const syms = []; for (const c of parts) for (let s = 0; s < NU; s++) { const k = (v * 4 + c) * NU + s; if (perSymN[k]) syms.push([s, perSymS[k], perSymN[k]]); }
    const bySum = syms.slice().sort((a, b) => (b[1] - a[1]) || (a[0] - b[0]));
    let top5 = 0; for (let i = 0; i < Math.min(5, bySum.length); i++) top5 += bySum[i][1];
    return { n, mean_gross: F[1] / n, mean_net_015: m, mean_net_005: F[3] / n, mean_net_0: F[4] / n, win_rate: F[5] / n, pf: F[7] < 0 ? F[6] / Math.abs(F[7]) : null, avg_hold_h: F[8] / n, delist_n: F[9], delist_mean_net: F[9] ? F[10] / F[9] : null,
      n_symbols: syms.length, top5_share: F[2] !== 0 ? top5 / F[2] : null, t_cl: t, p, df, G_sym: Gs, G_wk: Gw, t_wk: Vw > 0 ? m / Math.sqrt(Vw) : null, t_sym: Vs > 0 ? m / Math.sqrt(Vs) : null, t_plain: sd > 0 ? m / (sd / Math.sqrt(n)) : null, _m: m, _bySum: bySum };
  };
  const RES = VARS.map((V) => { const r = { idx: V.idx, id: V.id, dir: V.d ? 'S' : 'L', trigger: TRIGS[V.t], exit: 'X' + (V.x + 1), baseline: V.t < 3 }; r.cells = {}; for (const c of ['RA', 'HA', 'RB', 'HB', 'R', 'H']) r.cells[c] = cellStats(V.idx - 1, c); return r; });
  const elig = (c) => c.n >= 100 && c.G_wk >= 20 && c.G_sym >= 10;
  const pRA = RES.map((r) => (elig(r.cells.RA) ? r.cells.RA.p : 1));
  const bhRun = (pv) => { const m = pv.length; const ord = pv.map((p, i) => i).sort((a, b) => (pv[a] - pv[b]) || (a - b)); let k = 0; for (let r = 1; r <= m; r++) if (pv[ord[r - 1]] <= 0.05 * r / m) k = r; const sig = new Uint8Array(m); for (let r = 0; r < k; r++) sig[ord[r]] = 1; return { k, sig }; };
  const BH2 = bhRun(pRA);
  RES.forEach((r, i) => { r.eligible = elig(r.cells.RA); r.bh = !!BH2.sig[i]; });
  const eligSorted = RES.filter((r) => r.eligible && r.cells.RA.t_cl !== null).sort((a, b) => (b.cells.RA.t_cl - a.cells.RA.t_cl) || (a.idx - b.idx));
  const top20 = eligSorted.filter((r) => r.cells.RA.t_cl > 0).slice(0, 20);
  const hold = new Set([...top20.map((r) => r.idx), ...RES.filter((r) => r.bh).map((r) => r.idx)]);
  RES.forEach((r) => {
    r.in_holdout_set = hold.has(r.idx); const c = r.cells;
    const top3 = c.HA._bySum ? c.HA._bySum.slice(0, 3) : []; let sR = 0, nR = 0; for (const x of top3) { sR += x[1]; nR += x[2]; }
    const haExAlt = (() => { let S = 0; const n = c.HA.n - nR; if (n <= 0) return NaN; for (const x of (c.HA._bySum || []).slice(3)) S += x[1]; return S / n; })();
    r.ha_mean_ex_top3 = haExAlt; void sR;
    r.pass = r.bh && c.RA._m > 0 && c.HA.n >= 100 && c.HA._m > 0 && c.HA.t_cl !== null && c.HA.t_cl >= 2 && c.RB.n >= 50 && c.RB._m > 0 && c.HB.n >= 100 && c.HB._m > 0 && c.HB.t_cl !== null && c.HB.t_cl >= 2 && haExAlt > 0;
    r.lenient = c.RA.n >= 100 && c.RA.t_cl !== null && c.RA.t_cl >= 2 && c.HA.n >= 50 && c.HA._m > 0 && c.HA.t_cl !== null && c.HA.t_cl >= 1.5 && c.HB.n >= 50 && c.HB._m > 0;
  });
  // week block bootstrap for holdout set
  const bootCI = (v, cellName, seed) => {
    const h = cellName[1] === 'A' ? 0 : 1, per = cellName[0] === 'R' ? 0 : 1; const w0 = per ? WK_H : 0, w1 = per ? NWK : WK_H; const S = [], N = [];
    for (let w = w0; w < w1; w++) { const c = wkN[(h * NV + v) * NWK + w]; if (c) { S.push(wkS[(h * NV + v) * NWK + w]); N.push(c); } }
    const G = S.length; if (!G) return null; const rng = mulberry32(seed); const bs = new Float64Array(2000);
    for (let b = 0; b < 2000; b++) { let s = 0, n = 0; for (let g = 0; g < G; g++) { const k = Math.floor(rng() * G); s += S[k]; n += N[k]; } bs[b] = s / n; }
    bs.sort(); return [bs[49], bs[1949]];
  };
  for (const r of RES) if (r.in_holdout_set) { r.boot_ci = {}; for (const c of CELLS) r.boot_ci[c] = (bootCI(r.idx - 1, c, 20261211 + r.idx) || []).map(r8); }
  const p2sec = (Date.now() - tP2) / 1000;

  // ================================================================= NULL statistics
  const tN = Date.now();
  const tclNull = (r, pv, per) => {
    const cId = r * NPV + pv; const o = (cId * 2 + per) * NF10; const n = nacc[o]; if (!n) return { n: 0, t: null, p: 1, Gs: 0, Gw: 0 };
    const m = nacc[o + 1] / n; const w0 = per ? WK_H : 0, w1 = per ? NWK : WK_H; let Aw = 0, Bw = 0, Cw = 0, Gw = 0;
    for (let w = w0; w < w1; w++) { const c = nwN[cId * NWK + w]; if (c) { const s = nwS[cId * NWK + w]; Aw += s * s; Bw += s * c; Cw += c * c; Gw++; } }
    const Gs = nacc[o + 5], Gsw = nacc[o + 9];
    const Vs = Gs > 1 ? vK(Gs, nacc[o + 2], nacc[o + 3], nacc[o + 4], m, n) : NaN, Vw = Gw > 1 ? vK(Gw, Aw, Bw, Cw, m, n) : NaN, Vsw = Gsw > 1 ? vK(Gsw, nacc[o + 6], nacc[o + 7], nacc[o + 8], m, n) : NaN;
    const V = Math.max(Vs, Vw, Vs + Vw - Vsw); if (!(Math.min(Gs, Gw) >= 2 && V > 0)) return { n, t: null, p: 1, Gs, Gw };
    const t = m / Math.sqrt(V); return { n, t, p: pOneSided(t, Math.min(Gs, Gw) - 1), Gs, Gw };
  };
  const Sstats = (getRA, getHA) => { // over pattern variants; getRA(vi) -> {n,t,p,Gs,Gw}
    let S1 = null, best = null, S2 = 0, S3 = 0, S4 = 0; const pv = new Float64Array(NV);
    for (let vi = 0; vi < NV; vi++) {
      const V = VARS[vi]; const ra = getRA(vi), ha = getHA(vi); const el = ra.n >= 100 && ra.Gw >= 20 && ra.Gs >= 10; pv[vi] = el ? ra.p : 1;
      if (V.t < 3) continue;
      if (el && ra.t !== null) { if (S1 === null || ra.t > S1) { S1 = ra.t; best = V.id; } if (ra.t >= 2) S2++; }
      const haOK = ha.n >= 100 && ha.t !== null && ha.t >= 2; if (haOK) S3++; if (el && ra.t !== null && ra.t >= 2 && haOK) S4++;
    }
    const bh = bhRun(Array.from(pv)); let S5 = 0; for (let vi = 0; vi < NV; vi++) if (VARS[vi].t >= 3 && bh.sig[vi]) S5++;
    return { S1, S2, S3, S4, S5, bh_k: bh.k, best_id: best };
  };
  const realGet = (cell) => (vi) => { const c = RES[vi].cells[cell]; return { n: c.n, t: c.t_cl, p: c.p, Gs: c.G_sym, Gw: c.G_wk }; };
  const realS = Sstats(realGet('RA'), realGet('HA'));
  const nulls = [];
  for (let r = 0; r < NR; r++) {
    const g = (per) => (vi) => { const V = VARS[vi]; if (V.t < 3) return realGet(per ? 'HA' : 'RA')(vi); return tclNull(r, pvOf(V.d, V.t, V.x), per); };
    const s = Sstats(g(0), g(1)); nulls.push({ r: r + 1, shift: shifts[r], S1: r4(s.S1), S2: s.S2, S3: s.S3, S4: s.S4, S5: s.S5, bh_k: s.bh_k, best_id: s.best_id, _S1: s.S1 });
  }
  const nullSummary = {};
  for (const key of ['S1', 'S2', 'S3', 'S4', 'S5']) {
    const vals = nulls.map((x) => (key === 'S1' ? (x._S1 === null ? -Infinity : x._S1) : x[key])).sort((a, b) => a - b);
    const real = key === 'S1' ? (realS.S1 === null ? -Infinity : realS.S1) : realS[key];
    const ge = vals.filter((x) => x >= real).length;
    nullSummary[key] = { real: key === 'S1' ? r4(realS.S1) : real, null_min: vals[0], null_median: vals.length >= 51 ? (vals[49] + vals[50]) / 2 : median(vals), null_95th: vals.length >= 95 ? vals[94] : null, null_max: vals[vals.length - 1], empirical_p: r8((1 + ge) / (vals.length + 1)) };
    if (key === 'S1') for (const f of ['null_min', 'null_median', 'null_95th', 'null_max']) nullSummary[key][f] = r4(nullSummary[key][f]);
  }
  const beyond = nullSummary.S4.empirical_p <= 0.05 && realS.S4 > 0;
  const s1_95 = nullSummary.S1.null_95th;
  const nsec = (Date.now() - tN) / 1000;
  // working patterns (section 9)
  const baseIdx = (V) => { const m = TRIGS[V.t].match(/R([123])/); const box = m ? Number(m[1]) : 2; /* T2, T3, T8, T9, T12 have no box -> T0R2 */ return V.d * NT * 6 + (box - 1) * 6 + V.x; };
  RES.forEach((r, vi) => {
    const V = VARS[vi]; r.working = false; if (V.t < 3) return;
    const b = RES[baseIdx(V)]; r.baseline_id = b.id;
    r.working = r.pass && s1_95 !== null && r.cells.RA.t_cl > s1_95 && r.cells.RA._m > b.cells.RA._m && r.cells.HA._m > b.cells.HA._m;
  });

  // ================================================================= precision table
  const precOut = [];
  for (let k = 0; k < 130; k++) for (let per = 0; per < 2; per++) for (let hg = 0; hg < 3; hg++) for (let xh = 0; xh < 6; xh++) {
    const o = hg * 130 * 2 * 6 * 7 + ((k * 2 + per) * 6 + xh) * 7; const n = prec[o];
    const P = n ? prec[o + 1] / n : null, es = prec[o + 4] ? prec[o + 3] / prec[o + 4] : null, ed = prec[o + 6] ? prec[o + 5] / prec[o + 6] : null;
    precOut.push({ trigger: TRIGS[k % NT], dir: k < NT ? 'L' : 'S', period: per ? 'H' : 'R', half: ['pooled', 'A', 'B'][hg], X: [0.1, 0.2, 0.3][Math.floor(xh / 2)], H: xh % 2 ? 168 : 72, n,
      precision: r8(P), opposite: n ? r8(prec[o + 2] / n) : null, expected_sym: r8(es), expected_dec: r8(ed), lift_sym: P !== null && es ? r8(P / es) : null, lift_dec: P !== null && ed ? r8(P / ed) : null, skipped_sym: n - prec[o + 4], skipped_dec: n - prec[o + 6] });
  }

  // ================================================================= outputs
  const runSec = (Date.now() - T_START) / 1000;
  const cellOut = (c) => ({ n: c.n, mean_gross: r8(c.mean_gross), mean_net_015: r8(c.mean_net_015), mean_net_005: r8(c.mean_net_005), mean_net_0: r8(c.mean_net_0), win_rate: r8(c.win_rate), pf: r4(c.pf), avg_hold_h: r4(c.avg_hold_h), delist_n: c.delist_n, delist_mean_net: r8(c.delist_mean_net), n_symbols: c.n_symbols, top5_share: r8(c.top5_share), t_cl: r4(c.t_cl), p: r8(c.p), df: c.df, G_sym: c.G_sym, G_wk: c.G_wk, t_wk: r4(c.t_wk), t_sym: r4(c.t_sym), t_plain: r4(c.t_plain) });
  const varOut = (r) => ({ idx: r.idx, id: r.id, dir: r.dir, trigger: r.trigger, exit: r.exit, baseline: r.baseline, cells: Object.fromEntries(Object.entries(r.cells).map(([k, c]) => [k, cellOut(c)])), eligible: r.eligible, bh: r.bh, in_holdout_set: r.in_holdout_set, ha_mean_ex_top3: r8(r.ha_mean_ex_top3), pass: r.pass, lenient: r.lenient, working: r.working, baseline_id: r.baseline_id || null, boot_ci: r.boot_ci || null });
  const universeOut = U.map((u) => ({ symbol: u.sym, half: u.half ? 'B' : 'A', oi: u.hasOI, delisted_group: u.delistedGroup, firstBar: u.man.firstBar, segments: u.scan.segs.map((s) => ({ segNo: s.segNo, rows: s.rows, first_ms: s.ms0, last_ms: s.msB, end_type: s.endType })) }));
  const meta = { plan: PLAN, builder: X, input_hashes: hashes, integrity: integ, universe: universeOut, halves, excluded, run_time: new Date().toISOString(), runtime_sec: { total: r4(runSec), symbols_pass: r4(procSec), part1_stats: r4(p1sec), part2_stats: r4(p2sec), null_stats: r4(nsec) }, limit: LIMIT || null, workers: nW };
  fs.writeFileSync(path.join(outDir, `events_${X}.json`), JSON.stringify({ meta, types: typeMeta, base_rates: baseRates }, null, 1));
  // events csv
  { const lines = ['type,symbol,seg,t0_ms,p_ms,e_ms,c0,gain,dd_before_hit,period,half,dec,regime,controls,controls_c2'];
    for (const ty of TYPES) for (const ch of P1[ty.idx]) for (const e of ch.evs) lines.push([ty.id, U[ch.si].sym, e.seg, e.t0ms, e.pms, e.ems, e.c0, r8(e.gain), r8(e.dd), e.per ? 'H' : 'R', ch.half ? 'B' : 'A', e.dec, ['down', 'flat', 'up'][e.reg] || '', e.c1.join(';'), e.c2.join(';')].join(','));
    fs.writeFileSync(path.join(bigOut, `events_${X}.csv.gz`), zlib.gzipSync(Buffer.from(lines.join('\n') + '\n'))); }
  fs.writeFileSync(path.join(outDir, `features_${X}.json`), JSON.stringify({ plan: PLAN, builder: X, m: M1, bh_k: k1, tests: tests.map(testOut), robust: tests.filter((t) => t.robust).map((t) => ({ test: t.test, type: t.type, feature: t.feature, auc: r8(t._auc), auc_c2: r8(t._auc2), p: r8(t._p) })),
    top100: top100.map((t) => ({ ...testOut(t), median_diff_ci: t._mdci ? t._mdci.map(r8) : null })), duplicate_note: 'T0 L=S; T4p-L=T4n-S; T4p-S=T4n-L; T5a-L=T5b-S; T5a-S=T5b-L (15 duplicated OCC arrays per type, all kept)' }, null, 1));
  // Plan section 10 table (results/trades rows): "top-50 by RA t_cl" has no eligibility filter (unlike the holdout rule
  // of section 6, "top-20 eligible"), so all variants with a non-null RA t_cl are ranked (fix round 1, recorded as plan error).
  const top50 = RES.filter((r) => r.cells.RA.t_cl !== null).sort((a, b) => (b.cells.RA.t_cl - a.cells.RA.t_cl) || (a.idx - b.idx)).slice(0, 50);
  const top10win = RES.filter((r) => r.eligible).sort((a, b) => (b.cells.RA.win_rate - a.cells.RA.win_rate) || (a.idx - b.idx)).slice(0, 10);
  const liqOut = RES.filter((r) => r.in_holdout_set).map((r) => { const vi = r.idx - 1; const o = {}; for (const per of [0, 1]) ['low', 'mid', 'high'].forEach((bn, bk) => { const q = ((vi * 2 + per) * 3 + bk) * 5; const n = liq[q]; o[`${per ? 'H' : 'R'}_${bn}`] = { n, mean_net_015: n ? r8(liq[q + 1] / n) : null, mean_gross: n ? r8(liq[q + 4] / n) : null, win_rate: n ? r8(liq[q + 3] / n) : null, t_plain: n > 1 ? r4((liq[q + 1] / n) / (Math.sqrt(Math.max(0, (liq[q + 2] - liq[q + 1] * liq[q + 1] / n) / (n - 1))) / Math.sqrt(n))) : null }; }); return { id: r.id, ...o }; });
  const summary = { m: NV, bh_k: BH2.k, eligible: RES.filter((r) => r.eligible).length, ra_p_lt_005_uncorrected: RES.filter((r) => r.cells.RA.p < 0.05).length, // plan section 6: "number of variants with RA p < 0.05 uncorrected" (all 780, no eligibility filter; fix round 1)
    holdout_set: RES.filter((r) => r.in_holdout_set).map((r) => r.id), pass: RES.filter((r) => r.pass).map((r) => r.id + (r.baseline ? ' (range-only pass)' : '')),
    lenient: RES.filter((r) => r.lenient).map((r) => r.id), working: RES.filter((r) => r.working).map((r) => r.id),
    top50_by_RA_t: top50.map((r) => ({ id: r.id, eligible: r.eligible, RA: cellOut(r.cells.RA), HA: cellOut(r.cells.HA), RB: cellOut(r.cells.RB), HB: cellOut(r.cells.HB) })),
    top10_by_RA_win_rate: top10win.map((r) => ({ id: r.id, RA_win_rate: r8(r.cells.RA.win_rate), RA_mean_net_015: r8(r.cells.RA.mean_net_015), HA_mean_net_015: r8(r.cells.HA.mean_net_015), RB_mean_net_015: r8(r.cells.RB.mean_net_015), HB_mean_net_015: r8(r.cells.HB.mean_net_015) })),
    baseline_table: RES.filter((r) => r.baseline).map((r) => ({ id: r.id, RA: cellOut(r.cells.RA), HA: cellOut(r.cells.HA), RB: cellOut(r.cells.RB), HB: cellOut(r.cells.HB) })), liquidity_table: liqOut,
    bootstrap_ci: RES.filter((r) => r.in_holdout_set).map((r) => ({ id: r.id, ...r.boot_ci })), real_trades_total: nTradesTotal };
  fs.writeFileSync(path.join(outDir, `results_${X}.json`), JSON.stringify({ plan: PLAN, builder: X, summary, variants: RES.map(varOut), precision: precOut }, null, 1));
  fs.writeFileSync(path.join(outDir, `null_${X}.json`), JSON.stringify({ plan: PLAN, builder: X, replicates: nulls.map(({ _S1, ...x }) => x), real: { ...realS, S1: r4(realS.S1) }, summary: nullSummary, verdict: beyond ? 'beyond chance' : 'not beyond chance', s1_null_95th: s1_95 }, null, 1));
  // top-50 trades
  { const want = new Map(top50.map((r) => [r.idx - 1, r.id])); const rows = ['id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0']; const RS = ['', 'sl', 'tp', 'time', 'delist']; const recs = [];
    for (let s = 0; s < NU; s++) {
      const fp = path.join(tmpDir, `tr_${String(s).padStart(4, '0')}.bin`); const b = fs.readFileSync(fp); const a = new Float64Array(b.buffer, b.byteOffset, b.byteLength / 8);
      for (let q = 0; q < a.length; q += 11) { const vi = a[q]; if (!want.has(vi)) continue; const g = a[q + 9], fu = a[q + 10]; recs.push([vi, s, a[q + 4], [want.get(vi), U[s].sym, a[q + 1], CELLS[a[q + 2]], a[q + 3], a[q + 4], a[q + 5], a[q + 6], a[q + 7], RS[a[q + 8]], r8(g), r8(fu), r8(g - 2 * 0.0015 - fu), r8(g - 2 * 0.0005 - fu), r8(g - 0 - fu)].join(',')]); }
    }
    recs.sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2])); for (const r of recs) rows.push(r[3]);
    fs.writeFileSync(path.join(outDir, `trades_${X}_top.csv.gz`), zlib.gzipSync(Buffer.from(rows.join('\n') + '\n'))); }
  if (!process.env.WY_KEEP_TMP) fs.rmSync(tmpDir, { recursive: true, force: true });
  log('done in', ((Date.now() - T_START) / 1000).toFixed(0), 's');
  log('PART1 BH k', k1, 'robust', tests.filter((t) => t.robust).length);
  log('PART2 BH k', BH2.k, 'pass', summary.pass.length, 'lenient', summary.lenient.length, 'S', JSON.stringify(realS), 'p(S4)', nullSummary.S4.empirical_p);
}

if (isMainThread) main().catch((e) => { console.error(e); process.exit(1); });
