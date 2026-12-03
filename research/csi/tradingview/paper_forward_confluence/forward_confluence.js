#!/usr/bin/env node
// Paper (no real money) forward test of the Wyckoff breakdown short S_T7R3_X4 (= confluence M_S_B_00_Z6),
// exactly as ../PREREGISTRATION_FORWARD_CONFLUENCE.md. Rules and parameters: frozen_rule.json.
// Usage (from any folder):
//   node forward_confluence.js              live run: public Binance data -> STATUS_UA.md, status.json, trades_forward.csv
//   node forward_confluence.js --offline    same, computed from the cache only (no network)
//   node forward_confluence.js --selfcheck  history only (plan 9.2 step 1): must reproduce the 4,825 S_T7R3_X4 trades of
//                                           analysis/wyckoff/trades_A_top.csv.gz; prints the result, writes nothing in git
//                                           (alias: --history)
// Public endpoints only (fapi.binance.com time/exchangeInfo/klines/fundingRate, data.binance.vision). No keys, no orders.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const T_START = Date.now();
const DIR = __dirname;
const TV = path.join(DIR, '..');
const PLAN_FILE = path.join(TV, 'PREREGISTRATION_FORWARD_CONFLUENCE.md');
const WYD = path.join(TV, 'exports', 'big', 'wyckoff');
const CACHE = path.join(TV, 'exports', 'big', 'forward_confluence');
const REF_TRADES = path.join(TV, 'analysis', 'wyckoff', 'trades_A_top.csv.gz');
const REF_RESULTS = path.join(TV, 'analysis', 'wyckoff', 'results_A.json');
const RULE = JSON.parse(fs.readFileSync(path.join(DIR, 'frozen_rule.json'), 'utf8'));
const ARGS = process.argv.slice(2);
const SELFCHECK = ARGS.includes('--selfcheck') || ARGS.includes('--history');
const OFFLINE = ARGS.includes('--offline');
const FAPI = 'https://fapi.binance.com';
const VISION = 'https://data.binance.vision';
const UA = { 'User-Agent': 'paper-forward-test/1.0' };

const H = 3600000, DAY = 86400000;
const F0 = 1796083200000, END_MS = F0 - H; // 2026-12-01 00:00 UTC; last Wyckoff bar 2026-11-30 23:00
const R0 = 1577836800000, H0 = 1704067200000;
const PLAN_COMMIT_MS = RULE.plan.commit_time_ms;
const C0 = RULE.evaluation.C0_ms, CMAX = RULE.evaluation.C_max_ms, VERDICT_FROM = RULE.evaluation.verdict_from_ms;
const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']);
const DROPIDX = new Set(RULE.universe.named_exclusions);
const STABLE = new Set(RULE.universe.stablecoins);
const normBase = (b) => String(b || '').replace(/^(1000000|100000|10000|1000|1M)(?=.)/, '');
const weekOf = (ms) => Math.floor((ms - 345600000) / 604800000);
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const isoH = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(`[${((Date.now() - T_START) / 1000).toFixed(0)}s]`, ...a);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function fnv1a(str) { let h = 0x811c9dc5; for (const byte of Buffer.from(str, 'utf8')) { h ^= byte; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
function upperBound(a, n, x) { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; } return lo; }
function lowerBound(a, n, x) { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }
function atomicWrite(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = file + '.tmp' + process.pid; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file); }
function readJson(file, dflt) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return dflt; } }
const fail = (msg) => { console.error('ПОМИЛКА: ' + msg); process.exit(1); };

// ------------------------------------------------------------------ plan and rule integrity
const PLAN_SHA = sha256(fs.readFileSync(PLAN_FILE));
if (PLAN_SHA !== RULE.plan.sha256) fail('файл плану змінено після фіксації (SHA-256 не збігається з frozen_rule.json); запуск зупинено.');
const ENGINE_SHA = sha256(fs.readFileSync(__filename));

// ------------------------------------------------------------------ statistics (WY 3.6, as in analysis/wyckoff/wy_A.js)
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgamma(x) { if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x); x -= 1; let s = LG[0]; const t = x + 7.5; for (let i = 1; i < 9; i++) s += LG[i] / (x + i); return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s); }
function betacf(a, b, x) {
  const MAXIT = 300, EPS = 3e-16, FPMIN = 1e-300; const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break; }
  return h;
}
function betai(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
function pOneSided(t, df) { const x = df / (df + t * t); const ib = betai(df / 2, 0.5, x); return t > 0 ? 0.5 * ib : 1 - 0.5 * ib; }
// two-way clustered t of plan 6.1 over items [{x, sym, wk}]
function clusterStats(items) {
  const n = items.length; if (!n) return { n: 0, mean: null, t: null, df: null, G_sym: 0, G_wk: 0, t_sym: null, t_wk: null, t_plain: null, p: null, V: null };
  let sx = 0; for (const it of items) sx += it.x; const m = sx / n;
  const sums = (keyOf, cmp) => { const mp = new Map(); for (const it of items) { const k = keyOf(it); const e = mp.get(k); if (e) { e.S += it.x; e.n++; } else mp.set(k, { S: it.x, n: 1, k }); } const ks = [...mp.values()].sort((a, b) => cmp(a.k, b.k)); let SS = 0, SN = 0, NN = 0; for (const e of ks) { SS += e.S * e.S; SN += e.S * e.n; NN += e.n * e.n; } const G = ks.length; return { G, V: G > 1 ? G / (G - 1) * (SS - 2 * m * SN + m * m * NN) / (n * n) : NaN }; };
  const sy = sums((it) => it.sym, cmpStr), wk = sums((it) => it.wk, (a, b) => a - b), sw = sums((it) => it.sym + '\u0000' + String(it.wk).padStart(8, '0'), (a, b) => { const [s1, w1] = a.split('\u0000'), [s2, w2] = b.split('\u0000'); return cmpStr(s1, s2) || (+w1 - +w2); });
  const V = Math.max(sy.V, wk.V, sy.V + wk.V - sw.V);
  let t = null, df = null, p = null;
  if (Math.min(sy.G, wk.G) >= 2 && V > 0 && Number.isFinite(V)) { t = m / Math.sqrt(V); df = Math.min(sy.G, wk.G) - 1; p = pOneSided(t, df); }
  let ss = 0; for (const it of items) ss += (it.x - m) * (it.x - m); const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : NaN;
  return { n, mean: m, t, df, p, V: Number.isFinite(V) ? V : null, G_sym: sy.G, G_wk: wk.G, t_sym: sy.V > 0 ? m / Math.sqrt(sy.V) : null, t_wk: wk.V > 0 ? m / Math.sqrt(wk.V) : null, t_plain: sd > 0 ? m / (sd / Math.sqrt(n)) : null };
}

// ------------------------------------------------------------------ bars
const KHEAD = 'ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume';
function linesToR(lines) {
  const n = lines.length; const R = { n, ms: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), qv: new Float64Array(n), tr: new Float64Array(n), tb: new Float64Array(n) };
  for (let i = 0; i < n; i++) { const f = lines[i].split(','); R.ms[i] = Number(f[0]); R.o[i] = Number(f[1]); R.h[i] = Number(f[2]); R.l[i] = Number(f[3]); R.c[i] = Number(f[4]); R.v[i] = Number(f[5]); R.qv[i] = Number(f[6]); R.tr[i] = Number(f[7]); R.tb[i] = Number(f[8]); }
  for (let i = 1; i < n; i++) if (!(R.ms[i] > R.ms[i - 1])) throw new Error('bars not strictly ascending');
  return R;
}
function readGzLines(file) { const txt = zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'); const ls = txt.split('\n'); if (ls[0].trim() !== KHEAD) throw new Error('bad header ' + file); const out = []; for (let i = 1; i < ls.length; i++) if (ls[i].trim().length) out.push(ls[i].trim()); return out; }
function loadStore(file) { const m = new Map(); if (!fs.existsSync(file)) return m; for (const ln of readGzLines(file)) m.set(Number(ln.split(',')[0]), ln); return m; }
function saveStore(file, m) { const ks = [...m.keys()].sort((a, b) => a - b); atomicWrite(file, zlib.gzipSync(KHEAD + '\n' + ks.map((k) => m.get(k)).join('\n') + '\n')); }
function readFundingWY(sym) { const f = path.join(WYD, 'funding', sym + '.csv'); if (!fs.existsSync(f)) return null; const ls = fs.readFileSync(f, 'latin1').split('\n'); if (ls[0].trim() !== 'ms,funding_rate,interval_hours,source') throw new Error('funding header ' + sym); const out = []; for (let i = 1; i < ls.length; i++) { const ln = ls[i]; if (!ln.trim().length) continue; const p = ln.split(','); out.push([Math.round(Number(p[0]) / 60000) * 60000, Number(p[1])]); } return out; }
function readFundingCache(sym) { const f = path.join(CACHE, 'funding', encodeURIComponent(sym) + '.csv'); if (!fs.existsSync(f)) return []; const out = []; for (const ln of fs.readFileSync(f, 'utf8').split('\n').slice(1)) { if (!ln.trim()) continue; const p = ln.split(','); out.push([Number(p[0]), Number(p[1])]); } return out; }
function fundingSeries(sym, wyRows, cacheRows) { // rows fms < F0 from the WY file when it exists, rows fms >= F0 (or all, without a WY file) from the API cache; duplicates keep the first
  const seen = new Set(); const rows = [];
  if (wyRows) for (const [ms, r] of wyRows) if (ms < F0 && !seen.has(ms)) { seen.add(ms); rows.push([ms, r]); }
  for (const [raw, r] of cacheRows) { const ms = Math.round(raw / 60000) * 60000; if (wyRows && ms < F0) continue; if (seen.has(ms)) continue; seen.add(ms); rows.push([ms, r]); }
  rows.sort((a, b) => a[0] - b[0]);
  const n = rows.length, fms = new Float64Array(n), FP = new Float64Array(n + 1); for (let i = 0; i < n; i++) { fms[i] = rows[i][0]; FP[i + 1] = FP[i] + rows[i][1]; }
  return { n, fms, FP };
}
const fundSum = (F, from, to) => { if (!F || !F.n) return 0; const lo = upperBound(F.fms, F.n, from), hi = lowerBound(F.fms, F.n, to); return hi > lo ? F.FP[hi] - F.FP[lo] : 0; };

// ------------------------------------------------------------------ per-segment arrays and signals (WY 2, 2.1, 4: T6aR3 short, T7R3 short, T0R3)
function prefix(x, L) { const P = new Float64Array(L + 1); for (let k = 0; k < L; k++) P[k + 1] = P[k] + x[k]; return P; }
function slideMax(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] <= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
function slideMin(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] >= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
const fin = (x) => (Number.isFinite(x) ? x : NaN);
function segCalc(K, s0, b) {
  const L = b - s0 + 1, e = b + 1;
  const ms = K.ms.subarray(s0, e), o = K.o.subarray(s0, e), h = K.h.subarray(s0, e), l = K.l.subarray(s0, e), c = K.c.subarray(s0, e), v = K.v.subarray(s0, e), qv = K.qv.subarray(s0, e), tb = K.tb.subarray(s0, e);
  const dS = new Float64Array(L), Sp = new Float64Array(L), TR = new Float64Array(L);
  for (let k = 0; k < L; k++) { const D = 2 * tb[k] - v[k]; dS[k] = v[k] !== 0 ? fin(D / v[k]) : NaN; Sp[k] = h[k] - l[k]; TR[k] = k === 0 ? h[k] - l[k] : Math.max(h[k] - l[k], Math.abs(h[k] - c[k - 1]), Math.abs(l[k] - c[k - 1])); }
  const Pv = prefix(v, L), PTR = prefix(TR, L), Pqv = prefix(qv, L);
  const ATR = new Float64Array(L).fill(NaN); for (let k = 23; k < L; k++) ATR[k] = (PTR[k + 1] - PTR[k - 23]) / 24;
  const HH72 = slideMax(h, 72, L);
  const N = 336, KK = 17;
  const RH = slideMax(h, N, L), RL = slideMin(l, N, L);
  const flat = new Int8Array(L).fill(-1);
  for (let k = N - 1; k < L; k++) { if (Number.isNaN(ATR[k])) continue; const W = RH[k] - RL[k]; flat[k] = (W > 0 && W <= KK * ATR[k] && Math.abs(c[k] - o[k - N + 1]) <= 0.25 * W) ? 1 : 0; }
  const anc = new Uint8Array(L);
  for (let k = N; k < L; k++) {
    const Wp = RH[k - 1] - RL[k - 1]; if (!(Wp > 0 && Wp <= KK * ATR[k - 1])) continue;
    const a1 = ATR[k - 1], vm = (Pv[k] - Pv[k - N]) / N;
    if (!(Sp[k] >= 1.5 * a1 && v[k] >= 1.5 * vm)) continue;
    if (c[k] < RL[k - 1] && dS[k] <= -0.10) anc[k] = 1;
  }
  const t7 = new Uint8Array(L);
  for (let s = 0; s < L; s++) {
    if (!anc[s]) continue; const as = ATR[s], rh = RH[s - 1], rl = RL[s - 1], wp = rh - rl;
    for (let j = s + 1; j <= s + 48 && j < L; j++) {
      if (h[j] >= rl - 0.5 * as) { const mv = (Pv[j + 1] - Pv[s + 1]) / (j - s); if (c[j] <= rl + 0.25 * wp && mv <= 0.7 * v[s]) t7[j] = 1; break; }
    }
  }
  const t0 = new Uint8Array(L);
  for (let k = 1; k < L; k++) { if (flat[k] !== 1) continue; const fp = flat[k - 1]; if (fp === -1 || fp === 1) continue; t0[k] = 1; }
  const sig = [], sigB0 = [];
  for (let k = 720; k < L; k++) { if (t7[k]) sig.push(k); if (t0[k]) sigB0.push(k); }
  return { L, ms, o, h, l, c, ATR, HH72, Pqv, sig, sigB0, closed: false };
}
// X4 exit (short): returns {j, px, reason} or {open: true}; A needs L, ms, o, h, l, c, ATR, HH72, closed
function x4(A, k) {
  const E = A.o[k + 1], atr = A.ATR[k];
  const stop = Math.min(A.HH72[k] + 0.25 * atr, 1.15 * E), take = E * 0.80;
  const hi = Math.min(k + 168, A.L - 1);
  for (let j = k + 1; j <= hi; j++) {
    const oj = A.o[j];
    if (oj >= stop) return { j, px: oj, reason: 'sl', stop, take };
    if (oj <= take) return { j, px: oj, reason: 'tp', stop, take };
    if (A.h[j] >= stop) return { j, px: stop, reason: 'sl', stop, take };
    if (A.l[j] <= take) return { j, px: take, reason: 'tp', stop, take };
  }
  if (k + 168 <= A.L - 1) return { j: k + 168, px: A.c[k + 168], reason: 'time', stop, take };
  if (A.closed) return { j: A.L - 1, px: A.c[A.L - 1] * (1 - 0.02 * -1), reason: 'delist', stop, take };
  return { open: true, stop, take };
}
// one-trade-per-symbol simulation over segments in time order. mode 'wy': end_of_data trades dropped (WY 5);
// mode 'live': an unfinished trade on an open segment stays open and blocks the rest.
function simulate(segs, key, mode) {
  const out = []; let prevExitMs = -Infinity;
  for (const G of segs) {
    if (!G.inU) continue;
    const sig = G[key];
    for (const k of sig) {
      if (k > G.L - 2) break;
      if (G.ms[k] < prevExitMs) continue;
      const r = x4(G, k);
      if (r.open) { if (mode === 'wy') break; out.push({ G, k, open: true, stop: r.stop, take: r.take }); return out; }
      out.push({ G, k, j: r.j, px: r.px, reason: r.reason, stop: r.stop, take: r.take });
      prevExitMs = G.ms[r.j];
    }
  }
  return out;
}

// ------------------------------------------------------------------ zero-trade handling, segments and the settled horizon (plan 3)
// row status: 0 traded, 1 zero kept (inner run < 24), 2 zero removed (run >= 24), 3 zero pending (trailing run < 24),
// 4 dropped after a registry closure, 5 leading zero dropped
function keepPass(R, closureSet) {
  const n = R.n, st = new Int8Array(n), forced = new Uint8Array(n); let pendingStart = null, trailingRemoved = false;
  let i = 0; while (i < n && R.tr[i] === 0) st[i++] = 5;
  let after = false;
  while (i < n) {
    if (R.tr[i] > 0) { st[i] = 0; if (after) { forced[i] = 1; after = false; } if (closureSet.has(R.ms[i])) after = true; i++; continue; }
    let j = i; while (j < n && R.tr[j] === 0) j++;
    let s; if (after) s = 4; else if (j < n) s = j - i >= 24 ? 2 : 1; else { s = j - i >= 24 ? 2 : 3; if (s === 3) pendingStart = R.ms[i]; else trailingRemoved = true; }
    for (let q = i; q < j; q++) st[q] = s;
    i = j;
  }
  return { st, forced, pendingStart, trailingRemoved };
}
function walk(R, KP, closureSet, gapSet, Hc, capTo) {
  const st = KP.st, rowAt = new Map(); for (let i = 0; i < R.n; i++) if (R.ms[i] >= F0 - H) rowAt.set(R.ms[i], i);
  const lastStored = R.n ? R.ms[R.n - 1] : -Infinity;
  const i0 = rowAt.get(F0 - H); let open = false;
  if (i0 !== undefined) { const s = st[i0]; open = (s === 0 || s === 1 || s === 3) && !closureSet.has(F0 - H); }
  let settled = F0 - H, stop = null;
  for (let t = F0; t <= Hc; t += H) {
    if (t > capTo) { stop = 'lagging'; break; }
    const i = rowAt.get(t);
    if (!open) { if (i !== undefined && st[i] === 0) { open = true; if (closureSet.has(t)) open = false; } settled = t; continue; }
    if (i !== undefined) {
      const s = st[i];
      if (s === 0 || s === 1) { settled = t; if (closureSet.has(t)) open = false; continue; }
      if (s === 3) { stop = 'pending_zero'; break; }
      settled = t; open = false; continue; // removed run or dropped rows: the segment is closed
    }
    if (gapSet.has(t)) { settled = t; open = false; continue; }
    if (t < lastStored) { stop = 'missing'; break; }
    stop = 'lagging'; break;
  }
  if (KP.pendingStart !== null) settled = Math.min(settled, KP.pendingStart - H);
  return { settled, stop, openAtEnd: open };
}
// missing hours (unconfirmed) inside open segments: between consecutive stored rows (ms >= F0 - 1h)
function missingHours(R, KP, closureSet, gapSet) {
  const out = [];
  for (let i = 1; i < R.n; i++) {
    if (R.ms[i] < F0) continue; const p = i - 1; if (R.ms[p] < F0 - H) continue;
    const s = KP.st[p]; if (!(s === 0 || s === 1) || closureSet.has(R.ms[p])) continue;
    for (let t = R.ms[p] + H; t < R.ms[i]; t += H) if (!gapSet.has(t)) out.push(t);
  }
  return out;
}

// ------------------------------------------------------------------ network (public, paced)
let lastK = 0, lastF = 0, lastV = 0, rateHits = 0, rateStop = false;
// network outage breaker (verifier fix 1): after 5 consecutive requests that failed all 3 attempts (timeouts, DNS, HTTP 5xx),
// the run stops fetching and computes with what is stored (as for repeated rate limits, plan 4.3); the next run retries.
let outageStop = false, consecFail = 0;
const netLog = { requests: 0, failures: [] };
async function pace(kind) { const gap = kind === 'f' ? 1000 : 200; const last = kind === 'f' ? lastF : kind === 'v' ? lastV : lastK; const w = last + gap - Date.now(); if (w > 0) await sleep(w); const now = Date.now(); if (kind === 'f') lastF = now; else if (kind === 'v') lastV = now; else lastK = now; }
async function apiGet(url, kind, asBuf) {
  if (rateStop) return { ok: false, err: 'fetching stopped after repeated rate limits' };
  if (outageStop) return { ok: false, err: 'fetching stopped after repeated network failures' };
  let last = 'unknown';
  for (let a = 0; a < 3; a++) {
    await pace(kind); netLog.requests++;
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) });
      if (r.status === 200) { const data = asBuf ? Buffer.from(await r.arrayBuffer()) : await r.json(); consecFail = 0; return { ok: true, data }; }
      if (r.status === 404 && kind === 'v') { consecFail = 0; return { ok: true, data: null, notFound: true }; }
      if (r.status === 429 || r.status === 418) { rateHits++; if (rateHits >= 2) { rateStop = true; return { ok: false, err: 'HTTP ' + r.status + ' (rate limit), fetching stopped for this run' }; } const ra = Math.min(+(r.headers.get('retry-after') || 60), 300); await sleep(ra * 1000); last = 'HTTP ' + r.status; continue; }
      last = 'HTTP ' + r.status; if (r.status === 400) { consecFail = 0; return { ok: false, err: last }; }
    } catch (e) { last = e.name === 'TimeoutError' ? 'timeout' : (e.message || String(e)); }
    await sleep(1000 * 2 ** a);
  }
  if (++consecFail >= 5) outageStop = true;
  return { ok: false, err: last };
}
function unzipOne(buf) { // one-file zip (as analysis/wyckoff/lib_vision.js)
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip');
  const method = buf.readUInt16LE(8), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28);
  let csize = buf.readUInt32LE(18); const start = 30 + nlen + xlen;
  if (csize === 0) { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); csize = buf.readUInt32LE(cd + 20); }
  const data = buf.subarray(start, start + csize);
  return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
}
// verified vision zip: {status: 'ok', rows: Map(ms -> line)} | {status: 'absent'} | {status: 'failed'|'checksum_mismatch'}
async function visionZip(sub, sym, fname) {
  const e = encodeURIComponent(sym); const url = `${VISION}/data/futures/um/${sub}/klines/${e}/1h/${encodeURIComponent(fname)}`;
  const z = await apiGet(url, 'v', true); if (!z.ok) return { status: 'failed', err: z.err }; if (z.notFound) return { status: 'absent' };
  const ck = await apiGet(url + '.CHECKSUM', 'v', true); if (!ck.ok) return { status: 'failed', err: ck.err }; if (ck.notFound) return { status: 'failed', err: 'no checksum file' };
  const want = ck.data.toString('utf8').trim().split(/\s+/)[0].toLowerCase(); if (want !== sha256(z.data)) return { status: 'checksum_mismatch' };
  const rows = new Map();
  for (const line of unzipOne(z.data).split('\n')) {
    const r = line.trim().split(','); if (r.length < 11 || !/^\d/.test(r[0])) continue;
    let ms = +r[0]; if (ms > 1e14) ms = Math.floor(ms / 1000); if (ms % H !== 0) continue;
    const o = +r[1], hh = +r[2], ll = +r[3], cc = +r[4]; if (!(o > 0 && hh > 0 && ll > 0 && cc > 0) || hh < ll) continue;
    rows.set(ms, `${ms},${r[1]},${r[2]},${r[3]},${r[4]},${r[5]},${r[7]},${r[8]},${r[9]}`);
  }
  return { status: 'ok', rows };
}
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
async function visionDaily(sym, day) { // cached when verified
  const f = path.join(CACHE, 'vision_daily', encodeURIComponent(sym), day + '.csv');
  if (fs.existsSync(f)) { const rows = new Map(); for (const ln of fs.readFileSync(f, 'utf8').split('\n')) if (ln.trim()) rows.set(Number(ln.split(',')[0]), ln.trim()); return { status: 'ok', rows }; }
  if (OFFLINE) return { status: 'failed', err: 'offline' };
  const z = await visionZip('daily', sym, `${sym}-1h-${day}.zip`);
  if (z.status === 'ok') atomicWrite(f, [...z.rows.keys()].sort((a, b) => a - b).map((k) => z.rows.get(k)).join('\n') + '\n');
  return z;
}
// history (< F0) of a candidate without a Wyckoff k1h file: monthly zips, daily zips for missing days (WY fetch_klines logic,
// SHA-256 checked); fapi klines if the archive lacks the symbol. Raw rows, zero-trade bars untouched.
async function buildHistory(sym, fromMs) {
  const bars = new Map(); const ck = { monthly: 0, daily: 0, mismatch: 0, failed: 0 };
  const start = new Date(fromMs); let y = start.getUTCFullYear(), mo = start.getUTCMonth();
  const monthsOk = new Set();
  while (Date.UTC(y, mo, 1) < F0) {
    const tag = `${y}-${String(mo + 1).padStart(2, '0')}`;
    const z = await visionZip('monthly', sym, `${sym}-1h-${tag}.zip`);
    if (z.status === 'ok') { ck.monthly++; monthsOk.add(tag); for (const [k, v] of z.rows) if (k < F0) bars.set(k, v); }
    else if (z.status === 'checksum_mismatch') ck.mismatch++; else if (z.status === 'failed') { ck.failed++; return { ok: false, err: z.err }; }
    mo++; if (mo === 12) { mo = 0; y++; }
  }
  const keys0 = [...bars.keys()].sort((a, b) => a - b);
  const first = keys0.length ? keys0[0] : null, last = keys0.length ? keys0[keys0.length - 1] : null;
  // without any monthly file, bars can only be in the newest month(s): scan the daily files of the last 31 days only
  const dayFrom = monthsOk.size ? Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()) : Math.max(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()), F0 - 31 * DAY);
  for (let d = dayFrom; d < F0; d += DAY) {
    const ds = dayStr(d); let need = !monthsOk.has(ds.slice(0, 7));
    if (!need && first !== null) for (let hh = 0; hh < 24; hh++) { const t = d + hh * H; if (t >= first && t <= last && !bars.has(t)) { need = true; break; } }
    if (!need) continue;
    const z = await visionDaily(sym, ds);
    if (z.status === 'ok') { ck.daily++; for (const [k, v] of z.rows) if (k < F0 && !bars.has(k)) bars.set(k, v); } else if (z.status === 'checksum_mismatch') ck.mismatch++; else if (z.status === 'failed') { ck.failed++; return { ok: false, err: z.err }; }
  }
  let source = 'data.binance.vision';
  if (!bars.size) { // archive lacks the symbol: fapi klines from its first bar
    source = 'fapi klines'; let s = Math.floor(fromMs / H) * H;
    while (s < F0) { const r = await apiGet(`${FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(sym)}&interval=1h&startTime=${s}&endTime=${F0 - 1}&limit=1500`, 'k'); if (!r.ok) return { ok: false, err: r.err }; if (!r.data.length) break; for (const k of r.data) if (k[0] < F0) bars.set(k[0], `${k[0]},${k[1]},${k[2]},${k[3]},${k[4]},${k[5]},${k[7]},${k[8]},${k[9]}`); const lastK2 = r.data[r.data.length - 1][0]; if (r.data.length < 1500) break; s = lastK2 + H; }
  }
  return { ok: true, bars, ck, source };
}

// ------------------------------------------------------------------ main
(async () => {
  // ---------------- reference trades (history) and manifest
  const refRows = new Map();
  { const ls = zlib.gunzipSync(fs.readFileSync(REF_TRADES)).toString('utf8').split('\n'); const hd = ls[0].split(','); for (let i = 1; i < ls.length; i++) { if (!ls[i].startsWith('S_T7R3_X4,')) continue; const f = ls[i].split(','); const o = {}; hd.forEach((k, q) => { o[k] = f[q]; }); refRows.set(`${o.symbol}|${o.signal_ms}|${o.entry_ms}|${o.exit_ms}|${o.reason}`, o); } }
  const MAN = JSON.parse(fs.readFileSync(path.join(WYD, 'manifest.json'), 'utf8'));
  const manBy = {}; for (const s of MAN.symbols) manBy[s.symbol] = s;
  // join check (plan 4.2): non-delisted included symbols end exactly at 2026-11-30 23:00, delisted ones earlier
  for (const s of MAN.symbols) if (s.included) { const lb = Date.parse(s.lastBar); if (s.delisted === false && lb !== END_MS) fail(`історія ${s.symbol} закінчується не о 2026-11-30 23:00`); if (s.delisted === true && !(lb < END_MS)) fail(`знята монета ${s.symbol} має свічку о 2026-11-30 23:00`); }
  const wyCands = MAN.symbols.filter((s) => s.included === true && (s.assetClass === 'crypto' || RELAB.has(s.symbol)) && !DROPIDX.has(s.symbol)).map((s) => s.symbol).sort(cmpStr);
  const sc = { universe_symbols: 0, segments: 0, trades: 0, ref_trades: refRows.size, missing: 0, extra: 0, value_mismatch: 0, examples: [], b0_cells: null, b0_ok: null, passed: false };
  const wyTradeKeys = new Set();
  const b0Cells = { RA: [0, 0], HA: [0, 0], RB: [0, 0], HB: [0, 0] };
  const wyUniSyms = [];

  // ---------------- live context
  let runTime = Date.now(), Hc, exInfo = null, online = !SELFCHECK && !OFFLINE, onlineNote = null;
  if (online) {
    const t = await apiGet(`${FAPI}/fapi/v1/time`, 'k');
    if (!t.ok || !Number.isFinite(t.data.serverTime)) { online = false; onlineNote = 'час сервера Binance прочитати не вдалося (' + (t.err || 'немає відповіді') + '), тому нові дані не завантажувались'; }
    else runTime = Math.min(Date.now(), t.data.serverTime);
  }
  Hc = Math.floor(runTime / H) * H - H;
  const prevStatus = readJson(path.join(DIR, 'status.json'), null);
  const REG = (prevStatus && prevStatus.registry) || readJson(path.join(CACHE, 'registry.json'), null) || {};
  for (const k of ['symbols', 'segments', 'closures', 'confirmed_gaps', 'fetched_to', 'funding_checked']) if (!REG[k]) REG[k] = {};
  if (!REG.anomalies) REG.anomalies = []; if (!REG.history_built) REG.history_built = {};
  const listed = new Map();
  if (online) {
    const r = await apiGet(`${FAPI}/fapi/v1/exchangeInfo`, 'k');
    if (!r.ok) { online = false; onlineNote = 'список контрактів Binance отримати не вдалося (' + r.err + '), тому нові дані не завантажувались'; }
    else {
      exInfo = r.data; atomicWrite(path.join(CACHE, 'exchangeinfo', isoH(runTime).replace(/:/g, '') + '.json'), JSON.stringify(exInfo));
      for (const s of exInfo.symbols) {
        if (s.quoteAsset !== 'USDT' || !/USDT$/.test(s.symbol) || s.symbol.includes('_')) continue;
        if (s.contractType !== 'PERPETUAL' && s.contractType !== 'TRADIFI_PERPETUAL') continue;
        listed.set(s.symbol, s);
        const rec = { onboardDate: s.onboardDate, contractType: s.contractType, underlyingType: s.underlyingType, baseAsset: s.baseAsset, quoteAsset: s.quoteAsset, status: s.status };
        if (!REG.symbols[s.symbol]) REG.symbols[s.symbol] = { first_seen: isoH(runTime), ...rec };
        REG.symbols[s.symbol].last_seen = isoH(runTime); REG.symbols[s.symbol].last_status = s.status; REG.symbols[s.symbol].last_contractType = s.contractType;
      }
    }
  }
  const exRule = (rec, sym) => { if (!rec) return { in: false, why: 'немає даних біржі' }; if (rec.contractType !== 'PERPETUAL') return { in: false, why: 'не криптовалютний безстроковий контракт (' + rec.contractType + ')' }; if (DROPIDX.has(sym)) return { in: false, why: 'виключено планом' }; if (rec.underlyingType === 'INDEX') return { in: false, why: 'індекс' }; if (STABLE.has(normBase(rec.baseAsset))) return { in: false, why: 'стейблкоїн' }; return { in: true, why: 'нова монета' }; };

  // ---------------- symbol list
  const syms = new Set();
  for (const s of wyCands) syms.add(s);
  if (!SELFCHECK) {
    for (const s of MAN.symbols) if (!s.included && s.assetClass === 'crypto' && !DROPIDX.has(s.symbol) && (s.lastBar && Date.parse(s.lastBar) === END_MS || listed.has(s.symbol))) syms.add(s.symbol);
    for (const [s, rec] of listed) { if (manBy[s]) { if (manBy[s].assetClass === 'crypto' && !DROPIDX.has(s)) syms.add(s); continue; } if (rec.contractType === 'PERPETUAL') syms.add(s); }
    for (const s of Object.keys(REG.symbols)) if (!manBy[s] && REG.symbols[s].contractType === 'PERPETUAL') syms.add(s);
    for (const s of Object.keys(REG.segments)) syms.add(s);
  }
  const SYMS = [...syms].sort(cmpStr);
  log('symbols to process', SYMS.length, online ? 'online' : 'offline', 'last closed hour', isoH(Hc));

  // ---------------- fetch phase (klines) for listed symbols
  const fetchFail = [], histInfo = {};
  const storeFile = (s) => path.join(CACHE, 'k1h_live', encodeURIComponent(s) + '.csv.gz');
  const histFile = (s) => path.join(CACHE, 'k1h_hist', encodeURIComponent(s) + '.csv.gz');
  const needsHist = (s) => { const m = manBy[s]; if (m && m.included) return false; if (m) return Date.parse(m.lastBar) === END_MS; const rec = REG.symbols[s]; return rec && rec.onboardDate < F0; };
  const mismatches = readJson(path.join(CACHE, 'mismatches.json'), []);
  if (online) {
    let done = 0;
    for (const s of SYMS) {
      // a contract that has not started trading (PENDING_TRADING) has no bars: nothing to fetch yet (plan 3.3: fetching is
      // allowed only while listed, not required)
      if (listed.has(s) && listed.get(s).status === 'PENDING_TRADING') continue;
      // history for non-Wyckoff candidates (once)
      if (needsHist(s) && !fs.existsSync(histFile(s))) {
        const from = manBy[s] ? Date.parse(manBy[s].firstBar) : REG.symbols[s].onboardDate;
        const hb = await buildHistory(s, from);
        if (hb.ok) { saveStore(histFile(s), hb.bars); REG.history_built[s] = { at: isoH(runTime), source: hb.source, rows: hb.bars.size, checks: hb.ck }; }
        else { fetchFail.push({ symbol: s, what: 'історія', err: hb.err }); continue; }
      }
      if (!listed.has(s)) continue;
      const rec = listed.get(s);
      const store = loadStore(storeFile(s));
      let lastMs = -Infinity; for (const k of store.keys()) if (k > lastMs) lastMs = k;
      const onb = Math.floor((rec.onboardDate || 0) / H) * H;
      let start = Math.max(lastMs === -Infinity ? F0 : lastMs + H, F0, onb); // plan 4.2 and 3.3: from F0, a new contract from its onboardDate
      let ok = true; let added = 0;
      while (start <= Hc) {
        const need = (Hc - start) / H + 1; const lim = need <= 99 ? 99 : need <= 499 ? 499 : 1500;
        const r = await apiGet(`${FAPI}/fapi/v1/klines?symbol=${encodeURIComponent(s)}&interval=1h&startTime=${start}&endTime=${Hc + H - 1}&limit=${lim}`, 'k');
        if (!r.ok) { ok = false; fetchFail.push({ symbol: s, what: 'свічки', err: r.err }); break; }
        let maxMs = -Infinity;
        for (const k of r.data) {
          if (!(k[0] <= Hc) || !(k[6] < runTime)) continue; maxMs = Math.max(maxMs, k[0]);
          const line = `${k[0]},${k[1]},${k[2]},${k[3]},${k[4]},${k[5]},${k[7]},${k[8]},${k[9]}`;
          if (store.has(k[0])) { if (store.get(k[0]) !== line) mismatches.push({ symbol: s, ms: k[0], source: 'fapi', at: isoH(runTime) }); continue; }
          store.set(k[0], line); added++;
        }
        if (r.data.length < lim || maxMs === -Infinity) break;
        start = maxMs + H;
      }
      if (added) saveStore(storeFile(s), store);
      if (ok) REG.fetched_to[s] = Hc;
      if (++done % 100 === 0) log('fetched', done);
      if (rateStop || outageStop) break;
    }
    log('klines fetched; requests', netLog.requests, 'failures', fetchFail.length);
  }

  // ---------------- per-symbol processing
  const FWD = [], CARRIED = [], B0F = [], TAILS = new Map(), SEGRANGES = new Map(), SETTLED = {}, LU = new Set();
  const dataInfo = { lagging: [], missing_open: [], pending_zero: [], symbols_processed: 0 };
  const step2 = { compared: 0, missing: 0, extra: 0, mismatch: 0, examples: [] };
  const liveWyKeys = new Set();
  const closuresNew = [];
  const visionNotes = [];
  for (const sym of SYMS) {
    const man = manBy[sym]; const isWY = !!(man && man.included);
    // ---- history rows
    let histLines = [];
    if (isWY) histLines = readGzLines(path.join(WYD, 'k1h', sym + '.csv.gz'));
    else if (fs.existsSync(histFile(sym))) histLines = [...loadStore(histFile(sym)).entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]).filter((ln) => Number(ln.split(',')[0]) < F0);
    const HR = linesToR(histLines);
    const wyFund = isWY ? readFundingWY(sym) : null;
    // ---- selfcheck (plan 9.2 step 1): WY universe, segments, end types, 4,320-row rule, end_of_data dropped
    if (isWY) {
      const cuts = []; let st = 0;
      for (let i = 1; i < HR.n; i++) if (HR.ms[i] - HR.ms[i - 1] !== H || Math.max(HR.o[i] / HR.c[i - 1], HR.c[i - 1] / HR.o[i]) >= 1.5) { cuts.push([st, i - 1]); st = i; }
      cuts.push([st, HR.n - 1]);
      const considered = RELAB.has(sym) ? cuts.slice(0, 1) : cuts;
      const kept = considered.map((x, num) => ({ num, s0: x[0], b: x[1] })).filter((x) => x.b - x.s0 + 1 >= 4320);
      if (kept.length) {
        wyUniSyms.push(sym); sc.universe_symbols++; sc.segments += kept.length;
        const F = fundingSeries(sym, wyFund, []);
        const segs = kept.map((x) => { const G = segCalc(HR, x.s0, x.b); G.closed = HR.ms[x.b] !== END_MS; G.inU = true; G.num = x.num; return G; });
        for (const t of simulate(segs, 'sig', 'wy')) {
          const G = t.G, k = t.k, E = G.o[k + 1], exitT = G.ms[t.j] + H; const g = -1 * (t.px / E - 1); const fu = -1 * fundSum(F, G.ms[k + 1], exitT);
          const key = `${sym}|${G.ms[k]}|${G.ms[k + 1]}|${exitT}|${t.reason}`; wyTradeKeys.add(key); sc.trades++;
          const ref = refRows.get(key);
          if (!ref) { sc.extra++; if (sc.examples.length < 10) sc.examples.push('лишня ' + key); continue; }
          const bad = String(E) !== ref.entry || String(t.px) !== ref.exit || Math.abs(g - +ref.gross) > 1e-8 || Math.abs(fu - +ref.fund) > 1e-8 || Math.abs((g - 2 * 0.0015 - fu) - +ref.net_015) > 1e-8 || String(G.num) !== ref.seg;
          if (bad) { sc.value_mismatch++; if (sc.examples.length < 10) sc.examples.push('значення ' + key); }
        }
        // B0 cells (descriptive check against results_A.json): collect per symbol; halves assigned after the loop
        const b0 = simulate(segs, 'sigB0', 'wy');
        histInfo[sym] = { b0: b0.map((t) => ({ per: t.G.ms[t.k + 1] < H0 ? 'R' : 'H', net: -1 * (t.px / t.G.o[t.k + 1] - 1) - 2 * 0.0015 - (-1 * fundSum(F, t.G.ms[t.k + 1], t.G.ms[t.j] + H)) })) };
      }
    }
    if (SELFCHECK) continue;
    // ---- live series
    const store = loadStore(storeFile(sym));
    const liveLines = [...store.entries()].filter((x) => x[0] >= F0).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const closureList = REG.closures[sym] || []; const closureSet = new Set(closureList.map((c) => c.b_ms));
    const gapSet = new Set(REG.confirmed_gaps[sym] || []);
    const isListed = listed.has(sym);
    const capTo = online ? (isListed ? (REG.fetched_to[sym] !== undefined ? REG.fetched_to[sym] : -Infinity) : Hc) : (REG.fetched_to[sym] !== undefined ? Math.min(Hc, REG.fetched_to[sym]) : (isListed ? -Infinity : Hc));
    let R = linesToR(histLines.concat(liveLines));
    let KP = keepPass(R, closureSet), W = walk(R, KP, closureSet, gapSet, Hc, capTo);
    // ---- vision daily files: fill or confirm missing hours; lag check
    const lastTradedIdx = (() => { for (let i = R.n - 1; i >= 0; i--) if (R.tr[i] > 0) return i; return -1; })();
    let changed = false;
    const miss = missingHours(R, KP, closureSet, gapSet);
    let lagVisionClean = null;
    if (miss.length || (W.openAtEnd && lastTradedIdx >= 0 && runTime >= R.ms[lastTradedIdx] + 7 * DAY && (W.stop === 'lagging' || W.stop === 'pending_zero'))) {
      const days = new Set(miss.map(dayStr));
      const lagDays = [];
      if (W.openAtEnd && lastTradedIdx >= 0 && runTime >= R.ms[lastTradedIdx] + 7 * DAY && (W.stop === 'lagging' || W.stop === 'pending_zero')) { for (let d = Math.floor((R.ms[lastTradedIdx] + H) / DAY) * DAY; d <= Hc && lagDays.length < 31; d += DAY) { lagDays.push(dayStr(d)); days.add(dayStr(d)); } }
      let lagClean = true, lagChecked = 0;
      for (const ds of [...days].sort()) {
        const z = await visionDaily(sym, ds);
        if (z.status === 'ok') {
          for (const [k, line] of z.rows) { if (k < F0 || k > Hc) continue; if (store.has(k)) { if (store.get(k) !== line) { mismatches.push({ symbol: sym, ms: k, source: 'vision daily', at: isoH(runTime) }); } continue; } if (k <= R.ms[R.n - 1] || lagDays.includes(ds)) { store.set(k, line); changed = true; } }
          if (lagDays.includes(ds)) { lagChecked++; for (const [k, line] of z.rows) if (k > R.ms[lastTradedIdx] && Number(line.split(',')[7]) > 0) lagClean = false; }
          for (const t of miss) if (dayStr(t) === ds && !z.rows.has(t)) { gapSet.add(t); (REG.confirmed_gaps[sym] = REG.confirmed_gaps[sym] || []).push(t); visionNotes.push(`${sym} ${isoH(t)}: годину підтверджено як пропуск (денний архів її не має)`); }
        } else if (z.status === 'checksum_mismatch') visionNotes.push(`${sym} ${ds}: контрольна сума денного архіву не збіглась`);
        for (const t of miss) if (dayStr(t) === ds && !gapSet.has(t) && !store.has(t) && online && runTime >= Date.parse(ds + 'T00:00:00Z') + DAY + 7 * DAY) { gapSet.add(t); (REG.confirmed_gaps[sym] = REG.confirmed_gaps[sym] || []).push(t); visionNotes.push(`${sym} ${isoH(t)}: годину підтверджено як пропуск (7 днів без даних)`); }
      }
      if (lagDays.length) lagVisionClean = lagClean; // days without a daily file count as "no traded bar found"
      if (changed) saveStore(storeFile(sym), store);
      if (changed || miss.length) { const ll = [...store.entries()].filter((x) => x[0] >= F0).sort((a, b) => a[0] - b[0]).map((x) => x[1]); R = linesToR(histLines.concat(ll)); KP = keepPass(R, closureSet); W = walk(R, KP, closureSet, gapSet, Hc, capTo); }
    }
    // ---- closure observations (plan 3.3 items 2 and 3)
    if (online && W.openAtEnd) {
      let lt = -1; for (let i = R.n - 1; i >= 0; i--) if (R.tr[i] > 0) { lt = i; break; }
      if (lt >= 0 && R.ms[lt] >= F0 - H && W.settled >= R.ms[lt] && !closureSet.has(R.ms[lt])) {
        const b = R.ms[lt]; const rec = listed.get(sym);
        let cause = null, status = null;
        if ((!rec || rec.status !== 'TRADING') && runTime >= b + 2 * H) { cause = 'status'; status = rec ? rec.status : 'не в списку біржі'; }
        else if (runTime >= b + 7 * DAY && REG.fetched_to[sym] === Hc && lagVisionClean === true) { cause = 'lag'; status = rec ? rec.status : null; }
        if (cause) {
          const c = { b_ms: b, cause, observed_at: isoH(runTime), status }; (REG.closures[sym] = REG.closures[sym] || []).push(c); closuresNew.push({ symbol: sym, ...c }); closureSet.add(b);
          KP = keepPass(R, closureSet); W = walk(R, KP, closureSet, gapSet, Hc, capTo);
        }
      }
    }
    for (let i = 0; i < R.n; i++) if (R.ms[i] >= F0 && KP.forced[i] && R.tr[i] > 0) { const key = `${sym} ${isoH(R.ms[i])}`; if (!REG.anomalies.some((a) => a.key === key)) REG.anomalies.push({ key, symbol: sym, what: 'після закриття монети знову з\'явились угоди; це новий відрізок', at: isoH(runTime) }); }
    const settled = W.settled; SETTLED[sym] = settled;
    if (W.stop === 'missing') dataInfo.missing_open.push({ symbol: sym, hours: missingHours(R, KP, closureSet, gapSet).map(isoH) });
    if (W.stop === 'pending_zero') dataInfo.pending_zero.push(sym);
    // ---- kept rows up to the settled horizon
    const keptIdx = []; for (let i = 0; i < R.n; i++) if ((KP.st[i] === 0 || KP.st[i] === 1) && R.ms[i] <= settled) keptIdx.push(i);
    const m = keptIdx.length;
    const K = { ms: new Float64Array(m), o: new Float64Array(m), h: new Float64Array(m), l: new Float64Array(m), c: new Float64Array(m), v: new Float64Array(m), qv: new Float64Array(m), tb: new Float64Array(m) };
    const forcedK = new Uint8Array(m);
    for (let p = 0; p < m; p++) { const i = keptIdx[p]; K.ms[p] = R.ms[i]; K.o[p] = R.o[i]; K.h[p] = R.h[i]; K.l[p] = R.l[i]; K.c[p] = R.c[i]; K.v[p] = R.v[i]; K.qv[p] = R.qv[i]; K.tb[p] = R.tb[i]; forcedK[p] = KP.forced[i]; }
    const rowAtR = new Map(); for (let i = 0; i < R.n; i++) rowAtR.set(R.ms[i], i);
    const segsRaw = []; { let s0 = 0; for (let p = 1; p < m; p++) if (K.ms[p] - K.ms[p - 1] !== H || Math.max(K.o[p] / K.c[p - 1], K.c[p - 1] / K.o[p]) >= 1.5 || forcedK[p]) { segsRaw.push([s0, p - 1]); s0 = p; } if (m) segsRaw.push([s0, m - 1]); }
    // ---- closure state and class of each segment
    const closureCause = new Map(closureList.map((c) => [c.b_ms, c.cause])); for (const c of REG.closures[sym] || []) closureCause.set(c.b_ms, c.cause);
    let hadPreU = false; const segs = [];
    const manCrypto = man && man.assetClass === 'crypto';
    for (let q = 0; q < segsRaw.length; q++) {
      const [s0, b] = segsRaw[q]; const firstMs = K.ms[s0], bMs = K.ms[b];
      let closed = false, cause = null;
      if (closureCause.has(bMs)) { closed = true; cause = closureCause.get(bMs); }
      else if (q < segsRaw.length - 1) { closed = true; const nx = rowAtR.get(bMs + H); const nextK = K.ms[b + 1]; cause = (nx !== undefined && KP.st[nx] === 2) ? 'zero_run_24' : (nextK - bMs !== H ? 'gap' : 'jump_1_5x'); }
      else { const nx = rowAtR.get(bMs + H); if (nx !== undefined && (KP.st[nx] === 2 || KP.st[nx] === 4)) { closed = true; cause = 'zero_run_24'; } else if (gapSet.has(bMs + H)) { closed = true; cause = 'gap'; } else if (bMs < END_MS && settled >= F0 - H) { closed = true; cause = 'history_end'; } }
      // class
      let cls;
      if (firstMs < F0) {
        if (man) cls = { in: (man.assetClass === 'crypto' || RELAB.has(sym)) && !DROPIDX.has(sym) && (!RELAB.has(sym) || q === 0), why: 'клас з тесту Вайкоффа' };
        else cls = (() => { const rec = REG.symbols[sym]; return rec && rec.contractType === 'PERPETUAL' && !DROPIDX.has(sym) ? { in: true, why: 'безстроковий контракт' } : { in: false, why: 'не безстроковий криптоконтракт' }; })();
        if (cls.in) hadPreU = true;
      } else {
        const regSegs = REG.segments[sym] = REG.segments[sym] || [];
        let rs = regSegs.find((x) => x.first_ms === firstMs);
        if (!rs) {
          const rec = listed.get(sym) || REG.symbols[sym] || null;
          const exrec = rec ? { contractType: rec.contractType, underlyingType: rec.underlyingType, baseAsset: rec.baseAsset, status: rec.status, onboardDate: rec.onboardDate } : null;
          const had = hadPreU || (man && !man.included && manCrypto && !DROPIDX.has(sym) && !RELAB.has(sym)) || (man && man.included && (manCrypto || RELAB.has(sym)) && !DROPIDX.has(sym));
          let c2;
          if (RELAB.has(sym)) c2 = { in: false, why: 'пізніший відрізок тікера, переданого під акцію' };
          else if (had) c2 = exrec && exrec.contractType !== 'PERPETUAL' ? { in: false, why: 'тікер відданий під інший тип контракту' } : { in: true, why: 'та сама монета після розрізу' };
          else c2 = exRule(exrec, sym);
          rs = { first_ms: firstMs, first: isoH(firstMs), class: c2.in ? 'in' : 'out', why: c2.why, exinfo: exrec, decided_at: isoH(runTime) }; regSegs.push(rs);
        }
        cls = { in: rs.class === 'in', why: rs.why };
      }
      const G = segCalc(K, s0, b); G.closed = closed; G.cause = cause; G.inU = cls.in; G.firstMs = firstMs; G.q = q;
      segs.push(G);
    }
    // ---- live universe membership
    const uSegs = segs.filter((G) => G.inU);
    const lastU = uSegs.length ? uSegs[uSegs.length - 1] : null;
    const eligibleNew = (() => { if (!listed.has(sym) || listed.get(sym).status !== 'TRADING') return false; if (RELAB.has(sym) || DROPIDX.has(sym)) return false; const rec = listed.get(sym); if (rec.contractType !== 'PERPETUAL') return false; if (man) return man.assetClass === 'crypto'; return exRule(rec, sym).in; })();
    if ((lastU && (!lastU.closed || lastU.ms[lastU.L - 1] >= F0 - H)) || eligibleNew) LU.add(sym);
    dataInfo.symbols_processed++;
    if (LU.has(sym) && settled < Hc) dataInfo.lagging.push({ symbol: sym, settled: isoH(settled), why: W.stop });
    // ---- rule trades (live semantics)
    const live = simulate(segs, 'sig', 'live');
    const wyLiveSet = isWY ? new Set(wyUniSegFirst(HR, sym)) : null;
    for (const t of live) {
      const G = t.G, k = t.k, entryMs = G.ms[k + 1];
      const rec = mkTrade(sym, G, t);
      if (!t.open && isWY && wyLiveSet.has(G.firstMs) && rec.exit_ms <= F0) { liveWyKeys.add(`${sym}|${G.ms[k]}|${entryMs}|${rec.exit_ms}|${t.reason}|${rec.entry}|${rec.exit}`); }
      if (entryMs >= F0) FWD.push(rec); else if (t.open || rec.exit_ms > F0) CARRIED.push(rec);
    }
    for (const t of simulate(segs, 'sigB0', 'live')) { if (t.G.ms[t.k + 1] >= F0) B0F.push(mkTrade(sym, t.G, t)); }
    // ---- tails for B1 and the account
    for (const G of uSegs) {
      if (G.ms[G.L - 1] < F0 - H) continue;
      let k0 = 0; if (G.ms[0] < F0 - H) k0 = (F0 - H - G.ms[0]) / H;
      const sl = (a) => Float64Array.from(a.subarray(k0));
      const T = { sym, firstMs: G.firstMs, aMs: G.L > 720 ? G.ms[720] : Infinity, L: G.L - k0, ms: sl(G.ms), o: sl(G.o), h: sl(G.h), l: sl(G.l), c: sl(G.c), ATR: sl(G.ATR), HH72: sl(G.HH72), closed: G.closed, cause: G.cause };
      if (!TAILS.has(sym)) TAILS.set(sym, []); TAILS.get(sym).push(T);
    }
  }
  // helper used above (WY segment identity): first ms of kept WY segments of a symbol
  function wyUniSegFirst(HR, sym) {
    const cuts = []; let st = 0;
    for (let i = 1; i < HR.n; i++) if (HR.ms[i] - HR.ms[i - 1] !== H || Math.max(HR.o[i] / HR.c[i - 1], HR.c[i - 1] / HR.o[i]) >= 1.5) { cuts.push([st, i - 1]); st = i; }
    if (HR.n) cuts.push([st, HR.n - 1]);
    const considered = RELAB.has(sym) ? cuts.slice(0, 1) : cuts;
    return considered.filter((x) => x[1] - x[0] + 1 >= 4320).map((x) => HR.ms[x[0]]);
  }
  function mkTrade(sym, G, t) {
    const k = t.k, E = G.o[k + 1], entryMs = G.ms[k + 1];
    const qv720 = (G.Pqv[k + 1] - G.Pqv[k - 719]) / 720;
    const o = { symbol: sym, seg_start_ms: G.firstMs, signal_ms: G.ms[k], entry_ms: entryMs, entry: E, stop: t.stop, take: t.take, time_exit_ms: entryMs + 168 * H, open: !!t.open, qv720, seg_age_days: (entryMs - G.firstMs) / DAY, seg_closed: G.closed, seg_last_ms: G.ms[G.L - 1], seg_cause: G.cause };
    if (!t.open) { o.exit_bar_ms = G.ms[t.j]; o.exit_ms = G.ms[t.j] + H; o.exit = t.px; o.reason = t.reason; o.gross = -1 * (t.px / E - 1); o.close_cause = t.reason === 'delist' ? G.cause : ''; }
    else { o.last_close = G.c[G.L - 1]; o.last_ms = G.ms[G.L - 1]; }
    return o;
  }

  // ---------------- selfcheck result (step 1)
  for (const key of refRows.keys()) if (!wyTradeKeys.has(key)) { sc.missing++; if (sc.examples.length < 10) sc.examples.push('бракує ' + key); }
  {
    const shuf = wyUniSyms.slice().sort(cmpStr); const rng = mulberry32(20261205); for (let k = shuf.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const tmp = shuf[k]; shuf[k] = shuf[j]; shuf[j] = tmp; }
    const inA = new Set(shuf.slice(0, Math.ceil(shuf.length / 2)));
    for (const s of wyUniSyms.slice().sort(cmpStr)) for (const t of histInfo[s].b0) { const c = b0Cells[t.per + (inA.has(s) ? 'A' : 'B')]; c[0]++; c[1] += t.net; }
    const ref = (readJson(REF_RESULTS, {}).variants || []).find((v) => v.id === 'S_T0R3_X4');
    sc.b0_cells = {}; let ok = !!ref;
    for (const cn of ['RA', 'HA', 'RB', 'HB']) { const [n, sx] = b0Cells[cn]; const mean = n ? sx / n : null; sc.b0_cells[cn] = { n, mean: r8(mean), ref_n: ref ? ref.cells[cn].n : null, ref_mean: ref ? ref.cells[cn].mean_net_015 : null }; if (!ref || ref.cells[cn].n !== n || Math.abs(r8(mean) - ref.cells[cn].mean_net_015) > 1e-8) ok = false; }
    sc.b0_ok = ok;
  }
  sc.passed = sc.universe_symbols === 649 && sc.segments === 659 && sc.trades === 4825 && sc.missing === 0 && sc.extra === 0 && sc.value_mismatch === 0;
  log(`selfcheck step 1: universe ${sc.universe_symbols} symbols, ${sc.segments} segments; trades ${sc.trades} vs reference ${sc.ref_trades}; missing ${sc.missing}, extra ${sc.extra}, value mismatches ${sc.value_mismatch}; B0 cells ${sc.b0_ok ? 'match' : 'DIFFER'}`);
  if (SELFCHECK) {
    console.log(JSON.stringify(sc, null, 1));
    console.log(sc.passed ? 'САМОПЕРЕВІРКА ПРОЙДЕНА: 4825 угод історії відтворено точно.' : 'САМОПЕРЕВІРКА НЕ ПРОЙДЕНА.');
    process.exit(sc.passed ? 0 : 1);
  }
  if (!sc.passed) fail('самоперевірка на історії не пройдена; нічого не записано. ' + sc.examples.join('; '));
  // step 2: live record on WY segments with exit_time <= F0 equals step 1
  {
    const refSet = new Set(); for (const o of refRows.values()) refSet.add(`${o.symbol}|${o.signal_ms}|${o.entry_ms}|${o.exit_ms}|${o.reason}|${o.entry}|${o.exit}`);
    step2.compared = liveWyKeys.size;
    for (const k of refSet) if (!liveWyKeys.has(k)) { step2.missing++; if (step2.examples.length < 10) step2.examples.push('бракує ' + k); }
    for (const k of liveWyKeys) if (!refSet.has(k)) { step2.extra++; if (step2.examples.length < 10) step2.examples.push('лишня ' + k); }
    log('selfcheck step 2: live trades on WY segments with exit <= F0', step2.compared, 'missing', step2.missing, 'extra', step2.extra);
    if (step2.missing || step2.extra) fail('самоперевірка (крок 2) не пройдена: живий запис змінив минуле. ' + step2.examples.join('; '));
  }
  atomicWrite(path.join(CACHE, 'mismatches.json'), JSON.stringify(mismatches));

  // ---------------- completeness
  let minSettled = Infinity; for (const s of LU) minSettled = Math.min(minSettled, SETTLED[s]);
  if (minSettled === Infinity) minSettled = Hc;
  const luSettledCount = [...LU].filter((s) => SETTLED[s] >= Hc).length;

  // ---------------- B1 controls (plan 7 item 10)
  const segRangeList = []; for (const [s, ts] of TAILS) for (const T of ts) segRangeList.push(T);
  segRangeList.sort((a, b) => cmpStr(a.sym, b.sym) || a.firstMs - b.firstMs);
  function drawControl(tr) {
    if (minSettled < tr.entry_ms) return { status: 'waiting_data' };
    const pool = []; const seen = new Set();
    for (const T of segRangeList) {
      if (T.sym === tr.symbol || seen.has(T.sym)) continue;
      const r = tr.entry_ms - H; if (!(T.aMs <= r) || !(T.ms[0] <= r) || !(T.ms[T.L - 1] >= tr.entry_ms)) continue;
      const kr = (r - T.ms[0]) / H; if (!Number.isFinite(T.ATR[kr])) continue;
      pool.push({ T, kr }); seen.add(T.sym);
    }
    pool.sort((a, b) => cmpStr(a.T.sym, b.T.sym));
    if (!pool.length) return { status: 'empty_pool' };
    const seed = fnv1a(`${tr.symbol}|${tr.entry_ms}|20261201`); const k = Math.floor(mulberry32(seed)() * pool.length);
    const { T, kr } = pool[k]; const x = x4(T, kr); const E = T.o[kr + 1];
    const o = { symbol: T.sym, signal_ms: T.ms[kr], entry_ms: T.ms[kr + 1], entry: E, pool: pool.length, open: !!x.open };
    if (!x.open) { o.exit_ms = T.ms[x.j] + H; o.exit = x.px; o.reason = x.reason; o.gross = -1 * (x.px / E - 1); }
    return { status: 'drawn', c: o };
  }

  // ---------------- funding
  const allTr = [...FWD, ...CARRIED, ...B0F];
  const fundingFinal = (tr) => !tr.open && (REG.funding_checked[tr.symbol] || -Infinity) >= tr.exit_ms + H;
  const needFund = new Set(); for (const tr of allTr) if (!fundingFinal(tr)) needFund.add(tr.symbol);
  // B1 controls need their own symbols' funding: draw them first for final-candidate forward trades
  const fundFail = [];
  const fetchFunding = async (s) => {
    const f = path.join(CACHE, 'funding', encodeURIComponent(s) + '.csv'); const cur = readFundingCache(s);
    const hasWY = fs.existsSync(path.join(WYD, 'funding', s + '.csv'));
    let start = cur.length ? cur[cur.length - 1][0] + 1 : (hasWY ? F0 : (() => { const T = (TAILS.get(s) || [])[0]; const ob = REG.symbols[s] && REG.symbols[s].onboardDate; return Math.min(T ? T.firstMs : Infinity, ob || Infinity, F0); })());
    if (!Number.isFinite(start)) start = F0 - 400 * DAY;
    const rows = cur.slice(); let ok = true;
    for (;;) {
      const r = await apiGet(`${FAPI}/fapi/v1/fundingRate?symbol=${encodeURIComponent(s)}&startTime=${start}&limit=1000`, 'f');
      if (!r.ok) { ok = false; fundFail.push({ symbol: s, err: r.err }); break; }
      const fresh = r.data.filter((x) => x.fundingTime >= start && x.fundingTime < runTime);
      for (const x of fresh) rows.push([x.fundingTime, Number(x.fundingRate)]);
      if (r.data.length < 1000 || !fresh.length) break; start = fresh[fresh.length - 1].fundingTime + 1;
      if (rateStop || outageStop) { ok = false; break; }
    }
    if (rows.length !== cur.length) atomicWrite(f, 'fundingTime,fundingRate\n' + rows.map((x) => `${x[0]},${x[1]}`).join('\n') + '\n');
    if (ok) REG.funding_checked[s] = runTime;
  };
  // first pass of controls to know which control symbols need funding
  const ctrlPre = []; for (const tr of FWD) if (!tr.open) { const d = drawControl(tr); if (d.status === 'drawn') ctrlPre.push(d.c); }
  for (const c of ctrlPre) if (c.open || (REG.funding_checked[c.symbol] || -Infinity) < c.exit_ms + H) needFund.add(c.symbol);
  for (const tr of FWD) if (tr.open) needFund.add(tr.symbol);
  if (online) { let n = 0; for (const s of [...needFund].sort(cmpStr)) { await fetchFunding(s); if (++n % 50 === 0) log('funding', n, '/', needFund.size); if (rateStop || outageStop) break; } log('funding fetched for', needFund.size, 'symbols; failures', fundFail.length); }
  const FUNDC = new Map(); const fundOf = (s) => { if (!FUNDC.has(s)) FUNDC.set(s, fundingSeries(s, readFundingWY(s), readFundingCache(s))); return FUNDC.get(s); };
  const finish = (tr) => {
    if (tr.open) { tr.status = 'open'; return; }
    const F = fundOf(tr.symbol); tr.fund = -1 * fundSum(F, tr.entry_ms, tr.exit_ms);
    tr.net_015 = tr.gross - 2 * 0.0015 - tr.fund; tr.net_005 = tr.gross - 2 * 0.0005 - tr.fund; tr.net_0 = tr.gross - tr.fund;
    if (fundingFinal(tr)) tr.status = 'final';
    else if (runTime >= tr.exit_ms + 7 * DAY) { tr.status = 'final'; tr.funding_flag = 'funding incomplete (no successful funding answer within 7 days after exit)'; }
    else tr.status = 'closed_pending_funding';
  };
  for (const tr of allTr) finish(tr);
  for (const tr of FWD) {
    tr.week = weekOf(tr.entry_ms); tr.before_plan_commit = tr.entry_ms < PLAN_COMMIT_MS;
    const closeMs = tr.seg_closed ? tr.seg_last_ms + H : null;
    tr.closed_within_30d = closeMs !== null ? (closeMs <= tr.entry_ms + 30 * DAY ? 'yes' : 'no') : (SETTLED[tr.symbol] >= tr.entry_ms + 30 * DAY ? 'no' : '');
  }
  // controls with funding
  const CTRL = [];
  for (const tr of FWD) {
    if (tr.status !== 'final') continue;
    const d = drawControl(tr); if (d.status !== 'drawn') { CTRL.push({ fwd: tr, status: d.status }); continue; }
    const c = d.c; if (c.open) { CTRL.push({ fwd: tr, status: 'open', c }); continue; }
    const F = fundOf(c.symbol); c.fund = -1 * fundSum(F, c.entry_ms, c.exit_ms); c.net_015 = c.gross - 2 * 0.0015 - c.fund;
    const fin2 = (REG.funding_checked[c.symbol] || -Infinity) >= c.exit_ms + H || runTime >= c.exit_ms + 7 * DAY;
    CTRL.push({ fwd: tr, status: fin2 ? 'final' : 'closed_pending_funding', c });
  }

  // ---------------- statistics
  const item = (tr) => ({ x: tr.net_015, sym: tr.symbol, wk: weekOf(tr.entry_ms) });
  const finalF = FWD.filter((t) => t.status === 'final').sort((a, b) => a.entry_ms - b.entry_ms || cmpStr(a.symbol, b.symbol));
  const st = (arr) => { const s = clusterStats(arr.map(item)); const win = arr.length ? arr.filter((t) => t.net_015 > 0).length / arr.length : null; return { ...s, win_rate: win }; };
  const interim = st(finalF);
  const secondary = (arr) => {
    const out = {}; const n = arr.length; const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    out.n = n; out.win_rate = n ? arr.filter((t) => t.net_015 > 0).length / n : null; out.mean_net_005 = mean(arr.map((t) => t.net_005)); out.mean_net_0 = mean(arr.map((t) => t.net_0)); out.break_even_cost_per_side = n ? mean(arr.map((t) => t.gross - t.fund)) / 2 : null;
    out.by_reason = {}; for (const r of ['sl', 'tp', 'time', 'delist']) { const a = arr.filter((t) => t.reason === r); out.by_reason[r] = { n: a.length, share: n ? a.length / n : null, mean: mean(a.map((t) => t.net_015)), avg_hold_h: mean(a.map((t) => (t.exit_ms - t.entry_ms) / H)) }; }
    const ci = interim.V ? [interim.mean - 2 * Math.sqrt(interim.V), interim.mean + 2 * Math.sqrt(interim.V)] : null;
    out.vs_history = { history_mean: 0.01901, history_win: 0.5773, HA: 0.0184, HB: 0.0196, history_inside_interval: ci && arr === finalF ? (0.01901 >= ci[0] && 0.01901 <= ci[1]) : null, interval: ci && arr === finalF ? ci : null };
    out.liquidity = {}; for (const [nm, f] of [['low', (q) => q < 200000], ['mid', (q) => q >= 200000 && q < 2000000], ['high', (q) => q >= 2000000]]) { const a = arr.filter((t) => f(t.qv720)); out.liquidity[nm] = { n: a.length, mean: mean(a.map((t) => t.net_015)) }; }
    out.segment_age = { young: (() => { const a = arr.filter((t) => t.seg_age_days < 180); return { n: a.length, mean: mean(a.map((t) => t.net_015)) }; })(), old: (() => { const a = arr.filter((t) => t.seg_age_days >= 180); return { n: a.length, mean: mean(a.map((t) => t.net_015)) }; })() };
    const c30 = arr.filter((t) => t.closed_within_30d === 'yes'); out.closed_within_30d = { n: c30.length, mean: mean(c30.map((t) => t.net_015)) };
    out.delist_by_cause = {}; for (const t of arr.filter((x) => x.reason === 'delist')) { const c = t.close_cause || 'unknown'; out.delist_by_cause[c] = out.delist_by_cause[c] || { n: 0, sum: 0 }; out.delist_by_cause[c].n++; out.delist_by_cause[c].sum += t.net_015; }
    const byW = new Map(), byS = new Map(); for (const t of arr) { byW.set(t.week, (byW.get(t.week) || 0) + t.net_015); byS.set(t.symbol, (byS.get(t.symbol) || 0) + t.net_015); }
    const tot = arr.reduce((a, t) => a + t.net_015, 0); const top = (mp, k) => [...mp.values()].sort((a, b) => b - a).slice(0, k).reduce((a, b) => a + b, 0);
    const top3 = new Set([...byS.entries()].sort((a, b) => b[1] - a[1] || cmpStr(a[0], b[0])).slice(0, 3).map((x) => x[0]));
    out.clustering = { weeks: byW.size, best5_weeks_share: tot ? top(byW, 5) / tot : null, best5_symbols_share: tot ? top(byS, 5) / tot : null, mean_without_top3_symbols: mean(arr.filter((t) => !top3.has(t.symbol)).map((t) => t.net_015)), trades_per_week_max: Math.max(0, ...[...arr.reduce((mp, t) => mp.set(t.week, (mp.get(t.week) || 0) + 1), new Map()).values()]) };
    const bp = arr.filter((t) => t.before_plan_commit); out.before_plan_commit = { n: bp.length, mean: mean(bp.map((t) => t.net_015)), stats_without: st(arr.filter((t) => !t.before_plan_commit)) };
    return out;
  };
  const sec = secondary(finalF);
  const b0Final = B0F.filter((t) => t.status === 'final');
  const b0 = st(b0Final);
  const ctrlFinal = CTRL.filter((c) => c.status === 'final');
  const b1 = { n: ctrlFinal.length, control_mean: ctrlFinal.length ? ctrlFinal.reduce((a, c) => a + c.c.net_015, 0) / ctrlFinal.length : null, waiting: CTRL.length - ctrlFinal.length, paired: clusterStats(ctrlFinal.map((c) => ({ x: c.fwd.net_015 - c.c.net_015, sym: c.fwd.symbol, wk: weekOf(c.fwd.entry_ms) }))) };

  // ---------------- evaluation (plan 6.2; computed once, never revised)
  let evaluation = prevStatus && prevStatus.evaluation && prevStatus.evaluation.verdict ? prevStatus.evaluation : null;
  let evalNote = null;
  if (!evaluation) {
    if (runTime < VERDICT_FROM) evalNote = 'ще рано';
    else {
      for (let C = C0; C <= CMAX; C += DAY) {
        if (minSettled < C - H) { evalNote = 'оцінка чекає повних даних'; break; }
        const coh = FWD.filter((t) => t.entry_ms >= F0 && t.entry_ms < C);
        const n = coh.length;
        if (n < 100 && C < CMAX) continue;
        const complete = minSettled >= C + 7 * DAY - H && coh.every((t) => t.status === 'final');
        if (!complete) { evalNote = 'оцінка чекає повних даних'; break; }
        const s = st(coh);
        const verdict = n < 100 ? RULE.evaluation.verdicts.too_few : (s.mean > 0 && s.t !== null && s.t >= 2 ? RULE.evaluation.verdicts.success : RULE.evaluation.verdicts.fail);
        evaluation = { verdict, cut: isoH(C), n, mean: r8(s.mean), t: r4(s.t), df: s.df, G_sym: s.G_sym, G_wk: s.G_wk, p: r8(s.p), computed_at: isoH(runTime), secondary: secondary(coh) };
        break;
      }
    }
  }
  const verdictText = evaluation ? evaluation.verdict : (evalNote || 'ще рано');

  // ---------------- paper account (plan 8)
  const acc = (() => {
    const E0 = RULE.account.start_usd, NOT = RULE.account.notional_per_trade_usd;
    const lastD = Math.floor((minSettled + H) / DAY) * DAY;
    let peak = E0, mdd = 0, eq = E0; const series = [];
    const closePx = (sym, ms) => { for (const T of TAILS.get(sym) || []) { const k = (ms - T.ms[0]) / H; if (k >= 0 && k < T.L && T.ms[k] === ms) return T.c[k]; } return null; };
    for (let D = F0; D <= lastD; D += DAY) {
      let v = E0; let openN = 0;
      for (const tr of FWD) {
        if (!tr.open && tr.exit_ms <= D) { v += NOT * tr.net_015; continue; }
        if (tr.entry_ms < D) { const cl = closePx(tr.symbol, D - H); if (cl === null) continue; const F = fundOf(tr.symbol); const f = -1 * fundSum(F, tr.entry_ms, D); v += NOT * (-(cl / tr.entry - 1) - 0.003 - f); openN++; }
      }
      eq = v; if (eq > peak) peak = eq; mdd = Math.max(mdd, (peak - eq) / peak); series.push({ day: isoH(D).slice(0, 10), equity: +eq.toFixed(2), open: openN });
    }
    const ev = []; for (const tr of FWD) { ev.push([tr.entry_ms, 1]); ev.push([tr.open ? Infinity : tr.exit_ms, -1]); }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let cur = 0, mx = 0; for (const [, d] of ev) { cur += d; mx = Math.max(mx, cur); }
    return { start_usd: E0, equity_usd: +eq.toFixed(2), return_pct: +((eq / E0 - 1) * 100).toFixed(2), max_drawdown_pct: +(mdd * 100).toFixed(2), max_concurrent: mx, max_open_notional_pct: +(mx * NOT / E0 * 100).toFixed(1), equity_through: lastD >= F0 ? isoH(lastD) : null, daily: series };
  })();

  // ---------------- outputs
  const csvCols = ['symbol', 'seg_start_ms', 'signal_ms', 'entry_ms', 'entry', 'stop', 'take', 'time_exit_ms', 'status', 'exit_ms', 'exit', 'reason', 'gross', 'fund', 'net_015', 'net_005', 'net_0', 'week', 'qv720', 'seg_age_days', 'closed_within_30d', 'close_cause', 'before_plan_commit'];
  const fwdSorted = FWD.slice().sort((a, b) => a.entry_ms - b.entry_ms || cmpStr(a.symbol, b.symbol));
  const csv = [csvCols.join(',')].concat(fwdSorted.map((t) => csvCols.map((c) => {
    const v = t[c]; if (t.open && ['exit_ms', 'exit', 'reason', 'gross', 'fund', 'net_015', 'net_005', 'net_0', 'close_cause'].includes(c)) return '';
    if (['gross', 'fund', 'net_015', 'net_005', 'net_0'].includes(c)) return v === undefined ? '' : r8(v);
    if (c === 'qv720') return r4(v); if (c === 'seg_age_days') return (+v).toFixed(2); if (c === 'before_plan_commit') return v ? 'yes' : 'no';
    return v === undefined || v === null ? '' : v;
  }).join(','))).join('\n') + '\n';

  const pick = (s) => (s ? { n: s.n, mean: r8(s.mean), win_rate: r8(s.win_rate), t: r4(s.t), df: s.df, p: r8(s.p), G_sym: s.G_sym, G_wk: s.G_wk, t_sym: r4(s.t_sym), t_wk: r4(s.t_wk), t_plain: r4(s.t_plain) } : null);
  const trOut = (t) => ({ symbol: t.symbol, signal: isoH(t.signal_ms), entry_time: isoH(t.entry_ms), entry: t.entry, stop: t.stop, take: t.take, time_exit_by: isoH(t.time_exit_ms), status: t.status, exit_time: t.open ? null : isoH(t.exit_ms), exit: t.open ? null : t.exit, reason: t.open ? null : t.reason, net_015: t.open ? null : r8(t.net_015), last_close: t.open ? t.last_close : undefined, last_close_time: t.open ? isoH(t.last_ms) : undefined, provisional_net_015: t.open ? r8(-(t.last_close / t.entry - 1) - 0.003 - (-1 * fundSum(fundOf(t.symbol), t.entry_ms, t.last_ms + H))) : undefined, before_plan_commit: t.before_plan_commit, close_cause: t.close_cause || undefined, funding_flag: t.funding_flag });
  const dataBlock = {
    online, note: onlineNote, run_time: new Date(runTime).toISOString(), last_closed_hour: isoH(Hc), live_universe_symbols: LU.size, settled_through_last_hour: luSettledCount,
    all_settled: luSettledCount === LU.size, settled_through_all: isoH(minSettled),
    lagging: dataInfo.lagging.map((x) => ({ ...x })), open_missing_hours: dataInfo.missing_open, pending_zero_trade_runs: dataInfo.pending_zero,
    confirmed_gaps: Object.entries(REG.confirmed_gaps).reduce((a, [, v]) => a + v.length, 0), fetch_failures_this_run: fetchFail.concat(fundFail.map((f) => ({ symbol: f.symbol, what: 'фінансування', err: f.err }))),
    mismatches: mismatches.length, requests_this_run: netLog.requests, rate_limit_stop: rateStop, network_outage_stop: outageStop, vision_notes: visionNotes, new_closures: closuresNew,
  };
  const status = {
    what: 'Paper forward test (no real money) of S_T7R3_X4 = M_S_B_00_Z6; plan PREREGISTRATION_FORWARD_CONFLUENCE.md',
    generated_at: new Date().toISOString(), last_closed_hour: isoH(Hc), plan_sha256: PLAN_SHA, engine_sha256: ENGINE_SHA, frozen_rule_sha256: sha256(fs.readFileSync(path.join(DIR, 'frozen_rule.json'))),
    plan_commit: RULE.plan.added_in_commit, plan_commit_time: RULE.plan.commit_time,
    selfcheck: { step1: { universe_symbols: sc.universe_symbols, segments: sc.segments, trades: sc.trades, reference: sc.ref_trades, missing: sc.missing, extra: sc.extra, value_mismatch: sc.value_mismatch, passed: sc.passed, b0_cells: sc.b0_cells, b0_match: sc.b0_ok }, step2: { compared: step2.compared, missing: step2.missing, extra: step2.extra, passed: !step2.missing && !step2.extra } },
    data: dataBlock,
    verdict: verdictText, evaluation: evaluation || { verdict: null, note: verdictText, C0: RULE.evaluation.C0, C_max: RULE.evaluation.C_max, verdict_from: '2027-06-01T00:00Z' },
    interim: { label: 'проміжні числа, нічого не вирішують', ...pick(interim), forward_trades_total: FWD.length, open: FWD.filter((t) => t.open).length, closed_pending_funding: FWD.filter((t) => t.status === 'closed_pending_funding').length },
    secondary: { ...sec, before_plan_commit: { n: sec.before_plan_commit.n, mean: r8(sec.before_plan_commit.mean), stats_without: pick(sec.before_plan_commit.stats_without) } },
    baselines: { B0: { ...pick(b0), forward_total: B0F.length, open: B0F.filter((t) => t.open).length }, B1: { n: b1.n, control_mean: r8(b1.control_mean), not_ready: b1.waiting, paired_diff_mean: r8(b1.paired.mean), paired_t: r4(b1.paired.t), paired_df: b1.paired.df } },
    account: acc,
    open_trades: fwdSorted.filter((t) => t.open).map(trOut),
    carried_over: CARRIED.sort((a, b) => a.entry_ms - b.entry_ms || cmpStr(a.symbol, b.symbol)).map(trOut),
    implementation_notes: [
      'Цей файл і папка названі за планом (розділ 9.1): paper_forward_confluence/, програма forward_confluence.js.',
      'Години після закриття монети (зняття з торгів, перерва, стрибок ціни) вважаються вирішеними, доки не з\'явиться свічка з угодами; правило «пропущеної години» застосовується лише всередині відкритого відрізка (план 3.3/3.4).',
      'Відрізки, що закінчились до 01.12.2026 і після яких до 01.12.2026 нічого не було, позначені як закриті з причиною history_end (план 4.1); на рахунок і оцінку це не впливає.',
      'Монети без файлу плану Вайкоффа і без запису в маніфесті до 01.12.2026 класифікуються за типом контракту біржі (PERPETUAL).',
      'Паперовий рахунок враховує й закриті угоди, у яких фінансування ще не завантажено (за вже збереженими ставками).',
      'Закриття «за відставанням» (план 3.3 пункт 3): потрібна успішна відповідь біржі в цьому запуску, у збережених даних після останньої свічки з угодами немає жодної свічки з угодами, і денні архіви за перевірені дні теж їх не мають.',
    ],
    registry: REG,
    runtime_sec: Math.round((Date.now() - T_START) / 1000),
  };

  // ---------------- STATUS_UA.md
  const fmtT = (ms) => { const d = new Date(ms); const p = (x) => String(x).padStart(2, '0'); return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`; };
  const pct = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : (x >= 0 ? '+' : '') + (x * 100).toFixed(d).replace('.', ',') + '%');
  const num = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toFixed(d).replace('.', ','));
  const px = (x) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : String(+x.toPrecision(6)).replace('.', ','));
  const reasonUA = { sl: 'стоп', tp: 'тейк', time: '7 днів минуло', delist: 'зняття з торгів / закриття монети' };
  const causeUA = { status: 'біржа зняла з торгів', zero_run_24: 'добу без угод', gap: 'пропуск у даних', jump_1_5x: 'стрибок ціни в 1,5 раза', lag: 'монета перестала друкувати свічки', history_end: 'дані закінчились до 01.12.2026' };
  const L = [];
  L.push('# Паперовий тест: шорт після пробою вниз двотижневого коридору');
  L.push('');
  L.push('**Що це.** Перевірка на нових днях (з 01.12.2026) єдиного правила, що лишилось після тестів Вайкоффа і «збігу ознак». Лише папір: без грошей, без ордерів, без ключів біржі. Усі правила записані заздалегідь у плані [PREREGISTRATION_FORWARD_CONFLUENCE.md](../PREREGISTRATION_FORWARD_CONFLUENCE.md) і не змінюються.');
  L.push('');
  L.push(`Оновлено: ${fmtT(Date.now())}. Остання закрита година: ${fmtT(Hc)}.`);
  if (!online) L.push(`Увага: цей запуск рахував лише з уже збережених даних${onlineNote ? ' — ' + onlineNote : ''}.`);
  L.push(`Дані: монет у тесті зараз ${LU.size}; повністю завантажено до останньої години — ${luSettledCount}${luSettledCount === LU.size ? ' (усі).' : '.'}${luSettledCount < LU.size ? ` Для всіх монет разом дані повні до ${fmtT(minSettled)}.` : ''}`);
  if (dataInfo.lagging.length) L.push(`Монети, по яких бракує свіжих годин (дорахуються пізніше, нічого не губиться): ${dataInfo.lagging.slice(0, 30).map((x) => `${x.symbol} (є до ${fmtT(Date.parse(x.settled))})`).join(', ')}${dataInfo.lagging.length > 30 ? ` і ще ${dataInfo.lagging.length - 30}` : ''}.`);
  if (outageStop) L.push("Під час цього запуску зв'язок з біржею обірвався, тому решту даних не завантажено; наступний запуск завантажить їх (нічого не губиться).");
  if (rateStop) L.push('Біржа тимчасово обмежила кількість запитів, тому частину даних не завантажено; наступний запуск завантажить їх.');
  if (dataBlock.fetch_failures_this_run.length) L.push(`Цього разу біржа не віддала дані по ${dataBlock.fetch_failures_this_run.length} запитах; наступний запуск спробує знову.`);
  if (dataInfo.missing_open.length) L.push(`Неперевірені пропущені години: ${dataInfo.missing_open.map((x) => x.symbol + ' (' + x.hours.length + ')').join(', ')}.`);
  if (REG.anomalies.length) L.push(`Особливі випадки: ${REG.anomalies.map((a) => a.key + ' — ' + a.what).join('; ')}.`);
  L.push('');
  L.push('## Головне: чи працює правило');
  L.push('');
  L.push(`**Вердикт: ${verdictText}.** Оцінка одна, заздалегідь: за угодами з входом з 01.12.2026 до 25.05.2027, рахується на першому запуску від 01.06.2027. Успіх — лише якщо угод щонайменше 100, середня угода після витрат більша за нуль і t не менше 2 (t враховує, що угоди в один тиждень і угоди однієї монети залежні). Якщо 100 угод не набереться до 01.12.2027 — «недостатньо угод».`);
  L.push('');
  if (evaluation) L.push(`Оцінка (${fmtT(Date.parse(evaluation.cut))}): угод ${evaluation.n}, середня ${pct(evaluation.mean)}, t ${num(evaluation.t)}.`);
  L.push(`Проміжні числа (нічого не вирішують): закрито й дораховано угод — ${interim.n}; середня угода після витрат — ${pct(interim.mean)}; у плюсі — ${interim.win_rate === null ? '—' : num(interim.win_rate * 100, 1) + '%'}; t — ${interim.t === null ? '— (замало угод або тижнів)' : num(interim.t)}. Відкритих угод — ${FWD.filter((t) => t.open).length}; закритих, по яких ще не завантажено фінансування, — ${FWD.filter((t) => t.status === 'closed_pending_funding').length}.`);
  if (sec.before_plan_commit.n) L.push(`З них угод із входом до запису плану (01–03.12.2026): ${sec.before_plan_commit.n}, середня ${pct(sec.before_plan_commit.mean)}; без них: угод ${sec.before_plan_commit.stats_without.n}, середня ${pct(sec.before_plan_commit.stats_without.mean)} (лише для довідки).`);
  L.push('');
  L.push('## Відкриті угоди');
  L.push('');
  const openT = fwdSorted.filter((t) => t.open);
  if (!openT.length) L.push('Немає.');
  else { L.push('| Монета | Вхід | Ціна входу | Стоп | Тейк | Вихід за часом не пізніше | Зараз (попередньо, після витрат) |'); L.push('|---|---|---|---|---|---|---|'); for (const t of openT) { const o = trOut(t); L.push(`| ${t.symbol} | ${fmtT(t.entry_ms)} | ${px(t.entry)} | ${px(t.stop)} | ${px(t.take)} | ${fmtT(t.time_exit_ms)} | ${pct(o.provisional_net_015)} |`); } }
  L.push('');
  L.push('## Закриті угоди (останні 50)');
  L.push('');
  const closedT = fwdSorted.filter((t) => !t.open).sort((a, b) => b.exit_ms - a.exit_ms || cmpStr(a.symbol, b.symbol)).slice(0, 50);
  if (!closedT.length) L.push('Ще немає.');
  else { L.push('| Монета | Вхід | Вихід | Причина | Результат після витрат |'); L.push('|---|---|---|---|---|'); for (const t of closedT) L.push(`| ${t.symbol} | ${fmtT(t.entry_ms)} | ${fmtT(t.exit_ms)} | ${reasonUA[t.reason]}${t.reason === 'delist' && t.close_cause ? ' (' + (causeUA[t.close_cause] || t.close_cause) + ')' : ''} | ${pct(t.net_015)}${t.status === 'closed_pending_funding' ? ' (фінансування ще не завантажено)' : ''} |`); }
  L.push('');
  L.push('Повний список — у файлі `trades_forward.csv` у цій папці.');
  L.push('');
  L.push('## Перенесені з історії (не рахуються)');
  L.push('');
  L.push('Угоди, відкриті ще до 01.12.2026. Вони не входять у жодне число тесту, але поки вони відкриті, на тій самій монеті нова угода не відкривається — так само, як в історичному тесті.');
  L.push('');
  if (!CARRIED.length) L.push('Немає.');
  else { L.push('| Монета | Вхід | Стан | Вихід | Причина | Результат після витрат |'); L.push('|---|---|---|---|---|---|'); for (const t of CARRIED) L.push(`| ${t.symbol} | ${fmtT(t.entry_ms)} | ${t.open ? 'відкрита' : 'закрита'} | ${t.open ? '—' : fmtT(t.exit_ms)} | ${t.open ? '—' : reasonUA[t.reason]} | ${t.open ? '—' : pct(t.net_015)} |`); }
  L.push('');
  L.push('## Паперовий рахунок (лише для наочності)');
  L.push('');
  L.push(`Старт 10 000 USD, кожна угода — 200 USD, без плеча, кількість одночасних угод не обмежена. Рахунок${acc.equity_through ? ' на ' + fmtT(Date.parse(acc.equity_through)) : ''}: ${num(acc.equity_usd)} USD (${acc.return_pct >= 0 ? '+' : ''}${num(acc.return_pct)}%); найбільша просадка ${num(acc.max_drawdown_pct)}%; найбільше одночасних угод ${acc.max_concurrent} (у позиціях до ${num(acc.max_open_notional_pct, 1)}% від стартового рахунку). На історії 2024–2026 те саме дало б 24 140 USD, просадку 11,7% і до 162 одночасних угод.`);
  L.push('');
  L.push('## Для порівняння (лише довідка)');
  L.push('');
  L.push(`- Історія 2024–2026 (не доказ, бо правило вибрали після неї): у середньому +1,90% на угоду, 57,7% угод у плюсі; стоп 25%, тейк 15,2%, вихід за часом 59,7% угод.`);
  if (interim.n) {
    const br = sec.by_reason; L.push(`- Нові дні за причинами виходу: стоп ${br.sl.n} (${pct(br.sl.mean)}), тейк ${br.tp.n} (${pct(br.tp.mean)}), 7 днів ${br.time.n} (${pct(br.time.mean)}), закриття монети ${br.delist.n} (${pct(br.delist.mean)}).`);
    L.push(`- При меншій комісії: 0,05% за дію — ${pct(sec.mean_net_005)}, без комісії — ${pct(sec.mean_net_0)}; комісія «в нуль» — ${pct(sec.break_even_cost_per_side, 3)} за дію.`);
    L.push(`- За ліквідністю монети: тонкі ${sec.liquidity.low.n} (${pct(sec.liquidity.low.mean)}), середні ${sec.liquidity.mid.n} (${pct(sec.liquidity.mid.mean)}), ліквідні ${sec.liquidity.high.n} (${pct(sec.liquidity.high.mean)}).`);
    L.push(`- Молоді монети (до 180 днів історії): ${sec.segment_age.young.n} (${pct(sec.segment_age.young.mean)}); старші: ${sec.segment_age.old.n} (${pct(sec.segment_age.old.mean)}).`);
    L.push(`- Монети, закриті протягом 30 днів після входу: ${sec.closed_within_30d.n} (${pct(sec.closed_within_30d.mean)}).`);
    L.push(`- Скупчення: тижнів з угодами ${sec.clustering.weeks}; частка 5 найкращих тижнів у сумі результату ${sec.clustering.best5_weeks_share === null ? '—' : num(sec.clustering.best5_weeks_share * 100, 0) + '%'}, 5 найкращих монет ${sec.clustering.best5_symbols_share === null ? '—' : num(sec.clustering.best5_symbols_share * 100, 0) + '%'}; середня без 3 найприбутковіших монет ${pct(sec.clustering.mean_without_top3_symbols)}.`);
  }
  L.push(`- «Порожнє» правило 1 (шорт просто на початку бічного коридору): угод ${b0.n}, середня ${pct(b0.mean)}${b0.t !== null ? ', t ' + num(b0.t) : ''}. Історія 2024–2026: близько нуля.`);
  L.push(`- «Порожнє» правило 2 (шорт випадкової монети в ту саму годину): пар ${b1.n}, середня випадкового шорту ${pct(b1.control_mean)}, різниця «правило мінус випадковий» ${pct(b1.paired.mean)}${b1.paired.t !== null ? ', t ' + num(b1.paired.t) : ''}.`);
  L.push('');
  L.push('## Як це читати');
  L.push('');
  L.push('- Програма запускається раз на день і рахує заднім числом, що правило зробило б погодинно. Це перевірка правила, а не того, чи встигли б ви його виконати.');
  L.push('- До 01.06.2027 числа проміжні: тест не можна зупинити ні тому, що «вже добре», ні тому, що «вже погано», і правило не можна змінити.');
  L.push('- Правило вибрали після того, як побачили історію 2020–2026, тому лише нові дні щось покажуть; навіть успіх — це «на папері, на одному відрізку часу».');
  L.push('- Комісія на тонких монетах може бути вищою за 0,15% (спред, прослизання). На монетах перед зняттям з торгів відкрити шорт насправді могло бути неможливо.');
  L.push('- Шорти скупчуються в часі (загальні падіння ринку); стоп широкий — у середньому −12,7%, в історії до −19,1%; одночасних угод може бути сотні.');
  L.push('- Пропуск у даних або стрибок ціни в 1,5 раза закриває угоду зі штрафом 2%, як і в історичному тесті.');
  L.push('- Лише папір. Будь-які реальні дії — тільки ваше рішення і тільки після оцінки.');
  L.push('');
  L.push(`Самоперевірка програми: історичні 4 825 угод відтворено точно (${sc.passed && !step2.missing && !step2.extra ? 'так' : 'НІ'}).`);
  L.push('');

  atomicWrite(path.join(DIR, 'trades_forward.csv'), csv);
  atomicWrite(path.join(DIR, 'status.json'), JSON.stringify(status, null, 1) + '\n');
  atomicWrite(path.join(DIR, 'STATUS_UA.md'), L.join('\n'));
  atomicWrite(path.join(CACHE, 'registry.json'), JSON.stringify(REG));
  log(`done: forward trades ${FWD.length} (final ${finalF.length}, open ${FWD.filter((t) => t.open).length}), carried ${CARRIED.length}, B0 forward ${B0F.length}, live universe ${LU.size}, settled ${luSettledCount}, runtime ${status.runtime_sec}s`);
})().catch((e) => { console.error('ПОМИЛКА: ' + (e && e.stack || e)); process.exit(1); });
