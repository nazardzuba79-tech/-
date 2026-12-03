'use strict';
// Builder A for PREREGISTRATION_CONFLUENCE.md.
// Usage: node analysis/confluence/cf_A.js exports/big/wyckoff analysis/confluence
// Test-only env: CF_LIMIT=<n symbols>, CF_NREP=<null replicates, default 100>, CF_SELFTEST=SYM1,SYM2 (look-ahead + exit check).
// Base series, universe/integrity code, T6aR3/T7R3 and the exit engine are adapted from builder A's own
// analysis/wyckoff/wy_A.js (disclosed in meta.deviations).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const T_START = Date.now();
const DATA = path.resolve(process.argv[2] || 'exports/big/wyckoff');
const OUTD = path.resolve(process.argv[3] || 'analysis/confluence');
const BIG = path.resolve(DATA, '..', 'confluence');
const X = 'A';
const LIMIT = +(process.env.CF_LIMIT || 0);
const NREP = process.env.CF_NREP !== undefined ? +process.env.CF_NREP : 100;
fs.mkdirSync(BIG, { recursive: true }); fs.mkdirSync(OUTD, { recursive: true });
function log(...a) { console.log(`[${((Date.now() - T_START) / 1000).toFixed(0)}s]`, ...a); }

// ------------------------------------------------------------------ constants
const HOUR = 3600000, END_MS = 1796079600000, R0 = 1577836800000, H0 = 1704067200000, H1 = 1796083200000;
const weekOf = (ms) => Math.floor((ms - 345600000) / 604800000);
const W0 = weekOf(R0), NW = weekOf(H1 - 1) - W0 + 1;
const NMON = 83; // 2020-01 .. 2026-11
const monthOf = (ms) => { const dt = new Date(ms); return (dt.getUTCFullYear() - 2020) * 12 + dt.getUTCMonth(); };
const CELLS = ['RA', 'HA', 'RB', 'HB', 'R', 'H'];
const BLK = ['W1', 'W2', 'W3', 'C1', 'G1']; // mask bit order
const ZN = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5', 'Z6'];
const ZCAP = [8, 24, 24, 72, 72, 168];
const FAMS = [0, 1, 2, 3].map((f) => ({ f, d: f >> 1, a: f & 1, name: `${f & 1 ? 'B' : 'P'}-${f >> 1 ? 'S' : 'L'}` })); // order dir (L,S) -> anchor (P,B)
const NV = 1536;
const VARS = [];
for (let F = 0; F < 2; F++) for (let d = 0; d < 2; d++) for (let a = 0; a < 2; a++) for (let m = 0; m < 32; m++) for (let z = 0; z < 6; z++) {
  const nb = [0, 1, 2, 3, 4].filter((q) => m & (1 << q)).length;
  VARS.push({ idx: VARS.length + 1, v: VARS.length, F, d, a, m, z, f: d * 2 + a, nbits: nb,
    id: `${F ? 'O' : 'M'}_${d ? 'S' : 'L'}_${a ? 'B' : 'P'}_${String(m).padStart(2, '0')}_${ZN[z]}`,
    name: `${F ? 'O' : 'M'}_${d ? 'S' : 'L'}_${[a ? 'B' : 'P', ...BLK.filter((_, q) => m & (1 << q)), ...(F ? ['W4'] : [])].join('+')}_${ZN[z]}` });
}
const vIndex = (F, d, a, m, z) => F * 768 + d * 384 + a * 192 + m * 6 + z;
if (VARS.length !== NV) throw new Error('variant count');
{ const c = [0, 0, 0, 0, 0, 0]; for (const V of VARS) if (V.F === 0) c[V.nbits]++; if (c[0] !== 24 || c[1] !== 120 || c[2] + c[3] + c[4] + c[5] !== 624) throw new Error('mask count ' + c); }

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const rN = (x, d) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const r8 = (x) => rN(x, 8), r4 = (x) => rN(x, 4), r10 = (x) => rN(x, 10);
const fin = (x) => (Number.isFinite(x) ? x : NaN);

// ------------------------------------------------------------------ statistics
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
function bhK(pv) { const m = pv.length; const ord = Array.from({ length: m }, (_, i) => i).sort((x, y) => pv[x] - pv[y] || x - y); let k = 0; for (let r = 1; r <= m; r++) if (pv[ord[r - 1]] <= 0.05 * r / m) k = r; const sig = new Uint8Array(m); for (let r = 0; r < k; r++) sig[ord[r]] = 1; return { k, sig }; }
// two-way clustered t of a mean (WY 3.6 expanded form)
function twoWay(n, sum, sy, wk, sw) {
  const res = { m: n > 0 ? sum / n : null, t: null, df: null, tsym: null, twk: null };
  if (n === 0) return res;
  const m = sum / n;
  const VK = (q) => (q.G > 1 ? q.G / (q.G - 1) * (q.SS - 2 * m * q.SN + m * m * q.NN) / (n * n) : NaN);
  const Vs = VK(sy), Vw = VK(wk), Vx = VK(sw);
  if (Vs > 0) res.tsym = m / Math.sqrt(Vs);
  if (Vw > 0) res.twk = m / Math.sqrt(Vw);
  const V = Math.max(Vs, Vw, Vs + Vw - Vx);
  res.df = Math.min(sy.G, wk.G) - 1;
  if (Number.isFinite(V) && V > 0) res.t = m / Math.sqrt(V);
  return res;
}
function wkSums(wS, wN) { let SS = 0, SN = 0, NN = 0, G = 0; for (let w = 0; w < NW; w++) { const n = wN[w]; if (!n) continue; const S = wS[w]; SS += S * S; SN += S * n; NN += n * n; G++; } return { SS, SN, NN, G }; }
function median(arr) { if (!arr.length) return null; const s = Float64Array.from(arr).sort(); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
// clustered OLS slope test of section 5 (events in canonical order; sym, wk, s, x indexable)
function slopeTest(n, sym, wk, s, x) {
  const res = { n, beta: null, alpha: null, t: null, p: 1, G_sym: 0, G_wk: 0, df: null };
  if (!n) return res;
  let ss = 0, sx = 0; for (let i = 0; i < n; i++) { ss += s[i]; sx += x[i]; }
  const sb = ss / n, xb = sx / n; let Sss = 0, Ssx = 0;
  for (let i = 0; i < n; i++) { const ds = s[i] - sb; Sss += ds * ds; Ssx += ds * (x[i] - xb); }
  let Gs = 0, ls = -1; const wc = new Int32Array(NW); for (let i = 0; i < n; i++) { if (sym[i] !== ls) { Gs++; ls = sym[i]; } wc[wk[i]]++; }
  let Gw = 0; for (let w = 0; w < NW; w++) if (wc[w]) Gw++;
  res.G_sym = Gs; res.G_wk = Gw;
  if (Sss === 0) return res;
  const beta = Ssx / Sss, alpha = xb - beta * sb; res.beta = beta; res.alpha = alpha;
  if (Math.min(Gs, Gw) < 10) return res;
  const wS = new Float64Array(NW); let SSs = 0, SSp = 0, cs = 0, cp = 0, Gp = 0; ls = -1; let lw = -1;
  for (let i = 0; i < n; i++) {
    const psi = n * (s[i] - sb) * (x[i] - alpha - beta * s[i]) / Sss;
    if (sym[i] !== ls) { if (ls >= 0) { SSs += cs * cs; SSp += cp * cp; } cs = 0; cp = 0; ls = sym[i]; lw = wk[i]; Gp++; }
    else if (wk[i] !== lw) { SSp += cp * cp; cp = 0; lw = wk[i]; Gp++; }
    cs += psi; cp += psi; wS[wk[i]] += psi;
  }
  SSs += cs * cs; SSp += cp * cp;
  let SSw = 0; for (let w = 0; w < NW; w++) if (wc[w]) SSw += wS[w] * wS[w];
  const n2 = n * n; const Vs = Gs / (Gs - 1) * SSs / n2, Vw = Gw / (Gw - 1) * SSw / n2, Vp = Gp > 1 ? Gp / (Gp - 1) * SSp / n2 : NaN;
  const V = Math.max(Vs, Vw, Vs + Vw - Vp);
  if (!(Number.isFinite(V) && V > 0)) return res;
  res.t = beta / Math.sqrt(V); res.df = Math.min(Gs, Gw) - 1; res.p = pOneSided(res.t, res.df);
  return res;
}

// ------------------------------------------------------------------ parsing
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function parseK1h(buf) {
  const txt = zlib.gunzipSync(buf).toString('latin1'); const lines = txt.split('\n');
  if (lines[0].trim() !== 'ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume') throw new Error('k1h header ' + lines[0]);
  let n = 0; for (let i = 1; i < lines.length; i++) if (lines[i].trim().length) n++;
  const K = { n, ms: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), qv: new Float64Array(n), tb: new Float64Array(n) };
  let r = 0;
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i]; if (!ln.trim().length) continue; const f = ln.split(',');
    K.ms[r] = Number(f[0]); K.o[r] = Number(f[1]); K.h[r] = Number(f[2]); K.l[r] = Number(f[3]); K.c[r] = Number(f[4]);
    K.v[r] = Number(f[5]); K.qv[r] = Number(f[6]); K.tb[r] = Number(f[8]); r++;
  }
  for (let i = 1; i < n; i++) if (!(K.ms[i] > K.ms[i - 1])) throw new Error('k1h not strictly ascending');
  return K;
}
function parseFunding(buf) {
  const lines = buf.toString('latin1').split('\n');
  if (lines[0].trim() !== 'ms,funding_rate,interval_hours,source') throw new Error('funding header');
  const fms = [], rate = [];
  for (let i = 1; i < lines.length; i++) { const ln = lines[i]; if (!ln.trim().length) continue; const f = ln.split(','); fms.push(Math.round(Number(f[0]) / 60000) * 60000); rate.push(Number(f[1])); }
  const F = { n: fms.length, fms: Float64Array.from(fms), rate: Float64Array.from(rate) };
  F.FP = new Float64Array(F.n + 1); for (let i = 0; i < F.n; i++) F.FP[i + 1] = F.FP[i] + F.rate[i];
  return F;
}
function parseOI(buf) {
  const lines = zlib.gunzipSync(buf).toString('latin1').split('\n');
  if (lines[0].trim() !== 'ms,open_interest') throw new Error('oi header');
  const ms = [], val = [];
  for (let i = 1; i < lines.length; i++) { const ln = lines[i]; if (!ln.trim().length) continue; const f = ln.split(','); ms.push(Number(f[0])); val.push(Number(f[1])); }
  return { n: ms.length, ms: Float64Array.from(ms), val: Float64Array.from(val) };
}
function upperBound(a, n, x) { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; } return lo; }
function lowerBound(a, n, x) { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; } return lo; }

// ------------------------------------------------------------------ pass 0: manifest, universe, segments, integrity (WY section 1)
const manPath = path.join(DATA, 'manifest.json');
const manBuf = fs.readFileSync(manPath);
const MAN = JSON.parse(manBuf.toString('utf8'));
const manBy = {}; for (const s of MAN.symbols) manBy[s.symbol] = s;
const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']);
const DROPIDX = new Set(['BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT', 'USDCUSDT']);
const integ = { manifestIncluded: 0, manifestCrypto: 0, manifestTradfi: 0, manifestDelisted: 0 };
for (const s of MAN.symbols) if (s.included === true) { integ.manifestIncluded++; if (s.assetClass === 'crypto') integ.manifestCrypto++; if (s.assetClass === 'tradfi') integ.manifestTradfi++; if (s.delisted === true) integ.manifestDelisted++; }
const cands = MAN.symbols.filter((s) => s.included === true && (s.assetClass === 'crypto' || RELAB.has(s.symbol)) && !DROPIDX.has(s.symbol)).map((s) => s.symbol).sort(cmpStr);
integ.candidates = cands.length;
const excluded = [], UNI = [], droppedSegs = [];
const barChk = { rows: 0, notOnHour: 0, nonFinite: 0, highBelow: 0, lowAbove: 0, priceNonPos: 0, negVol: 0, vol0: 0, hEqL: 0, tbGtV: 0, allCandRows: 0, allCandVol0: 0, allCandHeqL: 0 };
const k1hHashes = {};
for (const sym of cands) {
  const buf = fs.readFileSync(path.join(DATA, 'k1h', sym + '.csv.gz')); const hsh = sha256(buf);
  const K = parseK1h(buf);
  for (let i = 0; i < K.n; i++) { barChk.allCandRows++; if (K.v[i] === 0) barChk.allCandVol0++; if (K.h[i] === K.l[i]) barChk.allCandHeqL++; }
  const cuts = []; let st = 0;
  for (let i = 1; i < K.n; i++) if (K.ms[i] - K.ms[i - 1] !== HOUR || Math.max(K.o[i] / K.c[i - 1], K.c[i - 1] / K.o[i]) >= 1.5) { cuts.push([st, i - 1]); st = i; }
  cuts.push([st, K.n - 1]);
  const segAll = cuts.map((sb, num) => ({ num, s0: sb[0], b: sb[1], L: sb[1] - sb[0] + 1 }));
  const consider = RELAB.has(sym) ? segAll.slice(0, 1) : segAll;
  const kept = [];
  for (const sg of consider) { if (sg.L >= 4320) kept.push(sg); else droppedSegs.push({ symbol: sym, seg: sg.num, rows: sg.L }); }
  if (!kept.length) { excluded.push({ symbol: sym, reason: 'no segment with >= 4320 rows' }); continue; }
  for (const sg of kept) {
    sg.endType = K.ms[sg.b] === END_MS ? 'end_of_data' : 'closed';
    for (let i = sg.s0; i <= sg.b; i++) {
      barChk.rows++;
      const o = K.o[i], h = K.h[i], l = K.l[i], c = K.c[i], v = K.v[i], tb = K.tb[i];
      if (K.ms[i] % HOUR !== 0) barChk.notOnHour++;
      if (![K.ms[i], o, h, l, c, v, K.qv[i], tb].every(Number.isFinite)) barChk.nonFinite++;
      if (h < Math.max(o, c)) barChk.highBelow++;
      if (l > Math.min(o, c)) barChk.lowAbove++;
      if (o <= 0 || h <= 0 || l <= 0 || c <= 0) barChk.priceNonPos++;
      if (v < 0) barChk.negVol++;
      if (v === 0) barChk.vol0++;
      if (h === l) barChk.hEqL++;
      if (tb > v) barChk.tbGtV++;
    }
  }
  k1hHashes[sym] = hsh;
  UNI.push({ sym, K, segs: kept, man: manBy[sym] });
}
const uniSyms = UNI.map((u) => u.sym);
const shuf = uniSyms.slice(); { const rng = mulberry32(20261205); for (let k = shuf.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const tmp = shuf[k]; shuf[k] = shuf[j]; shuf[j] = tmp; } }
const halfA = shuf.slice(0, Math.ceil(shuf.length / 2)), halfB = shuf.slice(Math.ceil(shuf.length / 2));
const inA = new Set(halfA);
UNI.forEach((u, i) => { u.idx = i; u.half = inA.has(u.sym) ? 0 : 1; });
const NSYM = UNI.length;
const fundHashes = {}, oiHashes = {};
const fundChk = { files: 0, rows: 0, notAscending: 0, notOnHour: 0, dupFms: 0 };
const oiChk = { files: 0, rows: 0, notOnHour: 0, notAscending: 0, nonPos: 0 };
const oiAvail = { symbols: 0, halfA: 0, halfB: 0, missingHoursTotal: 0, missingHoursMaxPerSymbol: 0, symbolsWithMissing: 0, rowsR: 0, rowsH: 0, w4RowsR: 0, w4RowsH: 0, firstW4: {} };
for (const u of UNI) {
  const fb = fs.readFileSync(path.join(DATA, 'funding', u.sym + '.csv')); fundHashes[u.sym] = sha256(fb);
  u.F = parseFunding(fb); fundChk.files++; fundChk.rows += u.F.n;
  for (let i = 0; i < u.F.n; i++) { if (u.F.fms[i] % HOUR !== 0) fundChk.notOnHour++; if (i > 0) { if (u.F.fms[i] === u.F.fms[i - 1]) fundChk.dupFms++; else if (!(u.F.fms[i] > u.F.fms[i - 1])) fundChk.notAscending++; } }
  if (fundChk.notAscending) throw new Error('funding not ascending ' + u.sym);
  const of = path.join(DATA, 'oi1h', u.sym + '.csv.gz');
  if (fs.existsSync(of)) {
    const ob = fs.readFileSync(of); oiHashes[u.sym] = sha256(ob); u.OI = parseOI(ob); oiChk.files++; oiChk.rows += u.OI.n;
    for (let i = 0; i < u.OI.n; i++) { if (u.OI.ms[i] % HOUR !== 0) oiChk.notOnHour++; if (i > 0 && !(u.OI.ms[i] > u.OI.ms[i - 1])) oiChk.notAscending++; if (!(u.OI.val[i] > 0)) oiChk.nonPos++; }
    const miss = (u.OI.ms[u.OI.n - 1] - u.OI.ms[0]) / HOUR + 1 - u.OI.n;
    oiAvail.symbols++; if (u.half === 0) oiAvail.halfA++; else oiAvail.halfB++;
    oiAvail.missingHoursTotal += miss; if (miss > 0) oiAvail.symbolsWithMissing++; oiAvail.missingHoursMaxPerSymbol = Math.max(oiAvail.missingHoursMaxPerSymbol, miss);
  } else u.OI = null;
}
const DELISTED = new Set(UNI.filter((u) => u.man.delisted === true || u.sym === 'ANTUSDT' || u.sym === 'MDTUSDT').map((u) => u.sym));
UNI.forEach((u) => { u.del = DELISTED.has(u.sym); });
function folderHash(map, ext) { const names = Object.keys(map).map((s) => s + ext).sort(cmpStr); return sha256(Buffer.from(names.map((nm) => `${nm}:${map[nm.slice(0, -ext.length)]}\n`).join(''), 'utf8')); }
const hashes = { manifest: { path: manPath, bytes: manBuf.length, sha256: sha256(manBuf) }, k1h: folderHash(k1hHashes, '.csv.gz'), oi1h: folderHash(oiHashes, '.csv.gz'), funding: folderHash(fundHashes, '.csv') };
{
  let rows = 0, closed = 0, eod = 0, minM = Infinity, aBefore2024 = 0, fb2022 = 0, delTrue = 0;
  for (const u of UNI) {
    let aMin = Infinity;
    for (const sg of u.segs) { rows += sg.L; if (sg.endType === 'closed') closed++; else eod++; minM = Math.min(minM, sg.b - sg.s0 - 720 + 1); aMin = Math.min(aMin, u.K.ms[sg.s0 + 720]); }
    if (aMin < H0) aBefore2024++;
    if (Date.parse(u.man.firstBar) < Date.parse('2022-01-01T00:00:00Z')) fb2022++;
    if (u.man.delisted === true) delTrue++;
  }
  const btc = UNI.find((u) => u.sym === 'BTCUSDT');
  Object.assign(integ, { universe: UNI.length, segments: UNI.reduce((s, u) => s + u.segs.length, 0), droppedSegments: droppedSegs, symbolsWithTwoSegments: UNI.filter((u) => u.segs.length === 2).map((u) => u.sym), rows, closed, end_of_data: eod, minM, manifestDelistedTrue: delTrue, delistedGroup: DELISTED.size, signalRegionBefore2024: aBefore2024, firstBarBefore2022: fb2022, btcRows: btc.K.n, btcSegments: btc.segs.length, bars: barChk, funding: fundChk, oi: oiChk, oiSubset: UNI.filter((u) => u.OI).length });
}
const EXPECT = {
  'hashes.manifest.sha256': '7bedd52908d7d3d4b4054ae2d982d619324f23212ba1c95c946d0df1f0f8c687', 'hashes.manifest.bytes': 1019969,
  'hashes.k1h': 'bec094b8fcffdcd92afeae51a65f5355ac15f5bafe2fb05fc65186d6d3cf4f6c', 'hashes.oi1h': 'dceebb7cd9ad5f1a0e570375a2e878cdf4037cc823caa04494870c56cc9d82e6',
  'hashes.funding': '810b3645046c72fcee3290a48ef91a1699bc16d18e7d2ae1510e4446cdd2ec59',
  'integ.candidates': 650, 'integ.universe': 649, 'integ.segments': 659, 'integ.droppedSegments.length': 3, 'integ.symbolsWithTwoSegments.length': 10, 'integ.rows': 14566306,
  'integ.closed': 155, 'integ.end_of_data': 504, 'integ.minM': 3618, 'integ.manifestDelistedTrue': 143, 'integ.delistedGroup': 145, 'integ.signalRegionBefore2024': 245,
  'integ.firstBarBefore2022': 134, 'integ.btcRows': 60624, 'integ.btcSegments': 1, 'integ.bars.notOnHour': 0, 'integ.bars.nonFinite': 0, 'integ.bars.highBelow': 0, 'integ.bars.lowAbove': 0,
  'integ.bars.priceNonPos': 0, 'integ.bars.negVol': 0, 'integ.bars.allCandVol0': 306, 'integ.bars.allCandHeqL': 349, 'integ.bars.tbGtV': 1,
  'integ.funding.files': 649, 'integ.funding.rows': 2795435, 'integ.funding.notOnHour': 0, 'integ.funding.dupFms': 0, 'integ.oi.files': 80, 'integ.oi.rows': 3515284,
  'integ.oi.notOnHour': 0, 'integ.oi.notAscending': 0, 'integ.oi.nonPos': 0, 'integ.oiSubset': 80,
};
const getPath = (o, p) => p.split('.').reduce((x, k) => (x === undefined || x === null ? x : (k === 'length' ? x.length : x[k])), o);
const integrityCheck = {}; let integrityOk = true;
for (const [k, exp] of Object.entries(EXPECT)) { const got = getPath({ hashes, integ }, k); const ok = got === exp; integrityCheck[k] = { expected: exp, got, ok }; if (!ok) integrityOk = false; }
log('integrity', integrityOk ? 'all expected counts and hashes reproduced' : 'MISMATCH', JSON.stringify(Object.fromEntries(Object.entries(integrityCheck).filter(([, v]) => !v.ok))));
if (!integrityOk && !LIMIT) throw new Error('integrity mismatch: stop per plan section 1');

// ------------------------------------------------------------------ helpers
function prefix(x, L) { const P = new Float64Array(L + 1); for (let k = 0; k < L; k++) P[k + 1] = P[k] + x[k]; return P; }
function slideMax(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] <= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
function slideMin(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] >= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
function slideMaxSkip(x, N, L) { const y = new Float64Array(L); for (let k = 0; k < L; k++) y[k] = Number.isNaN(x[k]) ? -Infinity : x[k]; const m = slideMax(y, N, L); for (let k = 0; k < L; k++) if (m[k] === -Infinity) m[k] = NaN; return m; }
function pr90(Q, k) { if (k - 2160 < 0) return NaN; const q = Q[k]; if (Number.isNaN(q)) return NaN; let cnt = 0; for (let j = 1; j <= 90; j++) { const r = Q[k - 24 * j]; if (Number.isNaN(r)) return NaN; if (r < q) cnt++; } return cnt / 90; }
// swing_backtest.js donchian / atrWilder / supertrend (copied verbatim in logic)
function atrWilder(h, l, c, n) { const tr = c.map((_, i) => (i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])))); const o = new Array(c.length).fill(null); let s = 0; for (let i = 0; i < c.length; i++) { if (i < n) { s += tr[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr[i]) / n; } return o; }
const maxPrev = (a, i, n) => { let m = -Infinity; for (let k = i - n; k < i; k++) if (a[k] > m) m = a[k]; return m; };
const minPrev = (a, i, n) => { let m = Infinity; for (let k = i - n; k < i; k++) if (a[k] < m) m = a[k]; return m; };
function donchian(S, nIn, nOut) { const { high, low, close } = S; const pos = new Array(close.length).fill(0); let on = 0; for (let i = 0; i < close.length; i++) { if (i >= nIn) { if (!on && close[i] > maxPrev(high, i, nIn)) on = 1; else if (on && close[i] < minPrev(low, i, nOut)) on = 0; } pos[i] = on; } return pos; }
function supertrend(S, n, mult) { const { high, low, close } = S; const atr = atrWilder(high, low, close, n); const pos = new Array(close.length).fill(0); let fu = null, fl = null, up = null; for (let i = 0; i < close.length; i++) { if (atr[i] === null) continue; const mid = (high[i] + low[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i]; if (fu === null) { fu = bu; fl = bl; up = false; } else { const nfu = bu < fu || close[i - 1] > fu ? bu : fu; const nfl = bl > fl || close[i - 1] < fl ? bl : fl; if (up) up = !(close[i] < nfl); else up = close[i] > nfu; fu = nfu; fl = nfl; } pos[i] = up ? 1 : 0; } return pos; }

// ------------------------------------------------------------------ per-segment preparation
function e3Seg(G) {
  const L = G.L, ms = G.ms, h = G.h, l = G.l, c = G.c;
  const build = (span) => {
    const key = [], high = [], low = [], close = [], rowBar = new Int32Array(L);
    for (let k = 0; k < L; k++) {
      const kk = Math.floor(ms[k] / span) * span;
      if (!key.length || key[key.length - 1] !== kk) { key.push(kk); high.push(h[k]); low.push(l[k]); close.push(c[k]); }
      else { const j = key.length - 1; if (h[k] > high[j]) high[j] = h[k]; if (l[k] < low[j]) low[j] = l[k]; close[j] = c[k]; }
      rowBar[k] = key.length - 1;
    }
    return { key, high, low, close, rowBar };
  };
  const B4 = build(4 * HOUR), BD = build(24 * HOUR);
  const Dst = donchian(BD, 20, 10), Cst = donchian(B4, 55, 20), Sst = supertrend(B4, 10, 3);
  const k3 = new Uint8Array(L);
  for (let k = 0; k < L; k++) {
    const Ck = ms[k] + HOUR;
    let j4 = B4.rowBar[k]; if (B4.key[j4] + 4 * HOUR > Ck) j4--;
    let jd = BD.rowBar[k]; if (BD.key[jd] + 24 * HOUR > Ck) jd--;
    k3[k] = (jd >= 0 ? Dst[jd] : 0) + (j4 >= 0 ? Sst[j4] + Cst[j4] : 0);
  }
  return k3;
}
function fundSum(F, entMs, exitTime) { const lo = upperBound(F.fms, F.n, entMs), hi = lowerBound(F.fms, F.n, exitTime); let s = 0; for (let q = lo; q < hi; q++) s += F.rate[q]; return s; } // comparator fix r1: WY §5 ascending Σ, not prefix difference
function buildLift(x, L, isMin) { const lv = [x]; for (let q = 1; q < 8; q++) { const prev = lv[q - 1], half = 1 << (q - 1), a = new Float64Array(L); for (let k = 0; k < L; k++) { const k2 = k + half; a[k] = k2 < L ? (isMin ? Math.min(prev[k], prev[k2]) : Math.max(prev[k], prev[k2])) : prev[k]; } lv.push(a); } return lv; }
function firstLE(lv, thr, lo, hi) { let pos = lo; for (let q = 7; q >= 0; q--) { const len = 1 << q; if (pos + len - 1 <= hi && lv[q][pos] > thr) pos += len; } return pos <= hi ? pos : -1; }
function firstGE(lv, thr, lo, hi) { let pos = lo; for (let q = 7; q >= 0; q--) { const len = 1 << q; if (pos + len - 1 <= hi && lv[q][pos] < thr) pos += len; } return pos <= hi ? pos : -1; }
function stopTake(G, k, d, z, E, atr) { // returns [stop, take] or null for time exits
  if (z === 0 || z === 2 || z === 4) return null;
  if (d === 0) {
    if (z === 1) return [E - 1 * atr, E + 2 * atr];
    const st = Math.max(G.RL72[k] - 0.25 * atr, 0.85 * E); return [st, z === 3 ? E * 1.10 : E * 1.20];
  }
  if (z === 1) return [E + 1 * atr, E - 2 * atr];
  const st = Math.min(G.RH72[k] + 0.25 * atr, 1.15 * E); return [st, z === 3 ? E * 0.90 : E * 0.80];
}
function buildExitTables(U, G) {
  const L = G.L, o = G.o, h = G.h, l = G.l, c = G.c, ms = G.ms, ATR = G.ATR, F = U.F;
  const mnL = buildLift(l, L, true), mxH = buildLift(h, L, false);
  G.tabs = [];
  for (let d = 0; d < 2; d++) for (let z = 0; z < 6; z++) {
    const ek = new Int32Array(L).fill(-1), gross = new Float64Array(L), fund = new Float64Array(L), net = new Float64Array(L), reason = new Uint8Array(L), exitPx = new Float64Array(L);
    const cap = ZCAP[z], dirS = d === 0 ? 1 : -1;
    for (let k = 720; k <= L - 2; k++) {
      const E = o[k + 1], atr = ATR[k]; if (Number.isNaN(atr)) continue;
      const hi = Math.min(k + cap, L - 1);
      let j = -1, px = NaN, rs = 0;
      const stp = stopTake(G, k, d, z, E, atr);
      if (stp) {
        const [stop, take] = stp;
        if (d === 0) {
          const j1 = firstLE(mnL, stop, k + 1, hi), j2 = firstGE(mxH, take, k + 1, hi);
          j = j1 < 0 ? j2 : j2 < 0 ? j1 : Math.min(j1, j2);
          if (j >= 0) { if (o[j] <= stop) { px = o[j]; rs = 0; } else if (o[j] >= take) { px = o[j]; rs = 1; } else if (l[j] <= stop) { px = stop; rs = 0; } else { px = take; rs = 1; } }
        } else {
          const j1 = firstGE(mxH, stop, k + 1, hi), j2 = firstLE(mnL, take, k + 1, hi);
          j = j1 < 0 ? j2 : j2 < 0 ? j1 : Math.min(j1, j2);
          if (j >= 0) { if (o[j] >= stop) { px = o[j]; rs = 0; } else if (o[j] <= take) { px = o[j]; rs = 1; } else if (h[j] >= stop) { px = stop; rs = 0; } else { px = take; rs = 1; } }
        }
      }
      if (j < 0) {
        if (k + cap <= L - 1) { j = k + cap; px = c[j]; rs = 2; }
        else if (G.closed) { j = L - 1; px = c[j] * (1 - 0.02 * dirS); rs = 3; }
        else continue;
      }
      const g = dirS * (px / E - 1);
      const fu = dirS * fundSum(F, ms[k + 1], ms[j] + HOUR);
      ek[k] = j; gross[k] = g; fund[k] = fu; net[k] = g - 2 * 0.0015 - fu; reason[k] = rs; exitPx[k] = px;
    }
    G.tabs.push({ ek, gross, fund, net, reason, exitPx });
  }
}
function prepSeg(U, sg, withExits) {
  const K = U.K, s0 = sg.s0, b = sg.b, L = b - s0 + 1;
  const G = { s0, b, L, num: sg.num, closed: sg.endType === 'closed' };
  const ms = G.ms = K.ms.subarray(s0, b + 1), o = G.o = K.o.subarray(s0, b + 1), h = G.h = K.h.subarray(s0, b + 1), l = G.l = K.l.subarray(s0, b + 1);
  const c = G.c = K.c.subarray(s0, b + 1), v = G.v = K.v.subarray(s0, b + 1), qv = K.qv.subarray(s0, b + 1), tb = K.tb.subarray(s0, b + 1);
  const D = new Float64Array(L), dS = new Float64Array(L), Sp = new Float64Array(L), TR = new Float64Array(L), up = new Float64Array(L), dn = new Float64Array(L);
  for (let k = 0; k < L; k++) {
    D[k] = 2 * tb[k] - v[k]; dS[k] = v[k] !== 0 ? fin(D[k] / v[k]) : NaN; Sp[k] = h[k] - l[k];
    TR[k] = k === 0 ? h[k] - l[k] : Math.max(h[k] - l[k], Math.abs(h[k] - c[k - 1]), Math.abs(l[k] - c[k - 1]));
    up[k] = c[k] > o[k] ? v[k] : 0; dn[k] = c[k] < o[k] ? v[k] : 0;
  }
  const Pv = G.Pv = prefix(v, L), PD = prefix(D, L), PTR = prefix(TR, L), Pup = prefix(up, L), Pdn = prefix(dn, L);
  G.Pqv = prefix(qv, L);
  const ATR = G.ATR = new Float64Array(L).fill(NaN), VMA = new Float64Array(L).fill(NaN), VR = new Float64Array(L).fill(NaN);
  for (let k = 0; k < L; k++) {
    if (k >= 23) ATR[k] = (PTR[k + 1] - PTR[k - 23]) / 24;
    if (k >= 168) VMA[k] = (Pv[k] - Pv[k - 168]) / 168;
    const vm = VMA[k]; if (vm > 0) VR[k] = fin(v[k] / vm);
  }
  G.RH72 = slideMax(h, 72, L); G.RL72 = slideMin(l, 72, L);
  // ---- blocks (tri-state Int8: -1 null, 0, 1)
  const W1 = G.W1 = new Int8Array(L).fill(-1), W2 = G.W2 = new Int8Array(L).fill(-1), W3 = G.W3 = new Int8Array(L).fill(-1), W4 = G.W4 = new Int8Array(L).fill(-1);
  const C1 = G.C1 = [new Int8Array(L).fill(-1), new Int8Array(L).fill(-1)], G1 = G.G1 = [new Int8Array(L), new Int8Array(L)];
  const thrW1 = 1 / 0.7, thrW3 = 1 / 0.6;
  for (let k = 167; k < L; k++) {
    const den = (Pv[k + 1] - Pv[k - 167]) / 168; if (den === 0) continue;
    const r = fin(((Pv[k + 1] - Pv[k - 23]) / 24) / den); if (Number.isNaN(r)) continue;
    W1[k] = r >= thrW1 ? 1 : 0;
  }
  const VS = slideMaxSkip(VR, 72, L);
  for (let k = 0; k < L; k++) if (!Number.isNaN(VS[k])) W2[k] = VS[k] >= 2.5 ? 1 : 0;
  const RW = new Float64Array(L).fill(NaN); for (let k = 71; k < L; k++) RW[k] = (G.RH72[k] - G.RL72[k]) / c[k];
  const refs = new Float64Array(30);
  for (let k = 791; k < L; k++) {
    for (let m = 1; m <= 30; m++) refs[m - 1] = RW[k - 24 * m];
    refs.sort(); const med = (refs[14] + refs[15]) / 2; if (med === 0 || Number.isNaN(med)) continue;
    const cr = fin(RW[k] / med); if (Number.isNaN(cr)) continue; W3[k] = cr >= thrW3 ? 1 : 0;
  }
  // OI* (one bar lag), dOI_168, W4
  G.hasOI = !!U.OI;
  if (U.OI) {
    const OI = U.OI, oiAt = new Float64Array(L).fill(NaN); let j = lowerBound(OI.ms, OI.n, ms[0]);
    for (let k = 0; k < L; k++) { while (j < OI.n && OI.ms[j] < ms[k]) j++; if (j < OI.n && OI.ms[j] === ms[k]) oiAt[k] = OI.val[j]; }
    const OIs = new Float64Array(L).fill(NaN); for (let k = 1; k < L; k++) OIs[k] = oiAt[k - 1];
    const dOI = new Float64Array(L).fill(NaN); for (let k = 168; k < L; k++) dOI[k] = fin(OIs[k] / OIs[k - 168] - 1);
    for (let k = 2160; k < L; k++) { const p = pr90(dOI, k); if (!Number.isNaN(p)) W4[k] = p >= 0.8 ? 1 : 0; }
  }
  for (let k = 47; k < L; k++) {
    const sv = Pv[k + 1] - Pv[k - 47]; if (sv === 0) continue; const nt = fin((PD[k + 1] - PD[k - 47]) / sv); if (Number.isNaN(nt)) continue;
    C1[0][k] = nt >= 0.05 ? 1 : 0; C1[1][k] = nt <= -0.05 ? 1 : 0;
  }
  const k3 = G.k3 = e3Seg(G);
  for (let k = 0; k < L; k++) { G1[0][k] = k3[k] >= 2 ? 1 : 0; G1[1][k] = k3[k] <= 1 ? 1 : 0; }
  // ---- anchor P (state onset)
  const stL = new Int8Array(L).fill(-1), stS = new Int8Array(L).fill(-1);
  for (let k = 72; k < L; k++) {
    const su = Pup[k + 1] - Pup[k - 71], sd = Pdn[k + 1] - Pdn[k - 71]; const udv = sd !== 0 ? fin(su / sd) : NaN;
    const sv = Pv[k + 1] - Pv[k - 71]; const nti = sv !== 0 ? fin((PD[k + 1] - PD[k - 71]) / sv) : NaN;
    if (Number.isNaN(udv) || Number.isNaN(nti)) continue;
    stS[k] = (c[k] >= c[k - 72] * (1 + 0.1) && udv >= 1.3 && nti > 0) ? 1 : 0;
    stL[k] = (c[k] <= c[k - 72] * (1 - 0.1) && udv <= 1 / 1.3 && nti < 0) ? 1 : 0;
  }
  const PL = new Uint8Array(L), PS = new Uint8Array(L);
  for (let k = 1; k < L; k++) { if (stL[k] === 1 && stL[k - 1] === 0) PL[k] = 1; if (stS[k] === 1 && stS[k - 1] === 0) PS[k] = 1; }
  // ---- anchor B = T7R3 (WY section 4)
  const N = 336, KK = 17, RH = slideMax(h, N, L), RL = slideMin(l, N, L);
  const validP = new Uint8Array(L), VMAp = new Float64Array(L).fill(NaN);
  for (let k = N; k < L; k++) { const Wp = RH[k - 1] - RL[k - 1]; validP[k] = (Wp > 0 && Wp <= KK * ATR[k - 1]) ? 1 : 0; VMAp[k] = (Pv[k] - Pv[k - N]) / N; }
  const L6 = new Uint8Array(L), S6 = new Uint8Array(L);
  for (let k = N; k < L; k++) {
    if (!validP[k]) continue; const a1 = ATR[k - 1], vm = VMAp[k];
    if (!(Sp[k] >= 1.5 * a1 && v[k] >= 1.5 * vm)) continue;
    if (c[k] > RH[k - 1] && dS[k] >= 0.10) L6[k] = 1;
    if (c[k] < RL[k - 1] && dS[k] <= -0.10) S6[k] = 1;
  }
  const BL = new Uint8Array(L), BS = new Uint8Array(L);
  for (let d = 0; d < 2; d++) {
    const anc = d === 0 ? L6 : S6, out = d === 0 ? BL : BS;
    for (let s = 0; s < L; s++) {
      if (!anc[s]) continue; const as = ATR[s], rh = RH[s - 1], rl = RL[s - 1], wp = rh - rl;
      for (let j = s + 1; j <= s + 48 && j < L; j++) {
        if (d === 0 ? l[j] <= rh + 0.5 * as : h[j] >= rl - 0.5 * as) {
          const mv = (Pv[j + 1] - Pv[s + 1]) / (j - s);
          if ((d === 0 ? c[j] >= rh - 0.25 * wp : c[j] <= rl + 0.25 * wp) && mv <= 0.7 * v[s]) out[j] = 1;
          break;
        }
      }
    }
  }
  G.anc = [PL, BL, PS, BS]; // index f = d*2 + a
  if (withExits) {
    buildExitTables(U, G);
    G.wk = new Int16Array(L).fill(-1); G.per = new Uint8Array(L);
    for (let k = 0; k <= L - 2; k++) { const em = ms[k + 1]; G.wk[k] = weekOf(em) - W0; G.per[k] = em < H0 ? 0 : 1; }
  }
  return G;
}

// ------------------------------------------------------------------ self-test (look-ahead and exit brute force)
if (process.env.CF_SELFTEST) {
  for (const sym of process.env.CF_SELFTEST.split(',')) {
    const U = UNI.find((u) => u.sym === sym); const sg = U.segs[U.segs.length - 1];
    const full = prepSeg(U, sg, true);
    let bad = 0, checked = 0;
    for (const frac of [0.3, 0.55, 0.8]) {
      const m = Math.floor(sg.L * frac);
      const tr = prepSeg(U, { ...sg, b: sg.s0 + m, endType: 'end_of_data' }, false);
      const arrs = (G) => [G.W1, G.W2, G.W3, G.W4, G.C1[0], G.C1[1], G.G1[0], G.G1[1], ...G.anc];
      const A1 = arrs(full), A2 = arrs(tr);
      for (let q = 0; q < A1.length; q++) for (let k = 0; k <= m; k++) { checked++; if (A1[q][k] !== A2[q][k]) { if (bad < 10) console.log('LOOKAHEAD', sym, q, k, m, A1[q][k], A2[q][k]); bad++; } }
    }
    let ebad = 0, echk = 0;
    for (let k = 720; k <= full.L - 2; k += 37) for (let d = 0; d < 2; d++) for (let z = 0; z < 6; z++) {
      const E = full.o[k + 1], atr = full.ATR[k], dirS = d ? -1 : 1, cap = ZCAP[z]; const stp = stopTake(full, k, d, z, E, atr);
      let j = -1, px;
      if (stp) {
        const [stop, take] = stp;
        for (let q = k + 1; q <= Math.min(k + cap, full.L - 1); q++) {
          const o = full.o[q], h = full.h[q], l = full.l[q];
          if (d === 0) { if (o <= stop) { px = o; j = q; break; } if (o >= take) { px = o; j = q; break; } if (l <= stop) { px = stop; j = q; break; } if (h >= take) { px = take; j = q; break; } }
          else { if (o >= stop) { px = o; j = q; break; } if (o <= take) { px = o; j = q; break; } if (h >= stop) { px = stop; j = q; break; } if (l <= take) { px = take; j = q; break; } }
        }
      }
      if (j < 0 && k + cap <= full.L - 1) { j = k + cap; px = full.c[j]; }
      const tab = full.tabs[d * 6 + z]; echk++;
      if (j < 0) { if (tab.ek[k] !== -1 && !full.closed) ebad++; continue; }
      if (tab.ek[k] !== j || Math.abs(tab.gross[k] - dirS * (px / E - 1)) > 1e-12) { if (ebad < 5) console.log('EXIT mismatch', sym, k, d, z, tab.ek[k], j); ebad++; }
    }
    const cnt = (a) => { let n = 0; for (let k = 720; k < a.length; k++) if (a[k]) n++; return n; };
    console.log(`selftest ${sym}: look-ahead checked ${checked}, mismatches ${bad}; exits checked ${echk}, mismatches ${ebad}; anchors P-L ${cnt(full.anc[0])} B-L ${cnt(full.anc[1])} P-S ${cnt(full.anc[2])} B-S ${cnt(full.anc[3])}`);
  }
  process.exit(0);
}

// ------------------------------------------------------------------ stores
class I8 { constructor() { this.a = new Int8Array(1 << 16); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new Int8Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } view() { return this.a.subarray(0, this.n); } }
const COLS = ['sym', 'seg', 'k', 'g', 'sms', 'ems', 'wk', 'cell', 'per', 'yr', 'mo', 'lq', 'ep', 'W1', 'W2', 'W3', 'W4', 'C1', 'G1', 'k3'];
const EV = FAMS.map(() => { const o = {}; for (const c of COLS) o[c] = []; for (const q of ['ek', 'gr', 'fu', 'net', 'xp', 'xms', 'rs']) o[q] = [[], [], [], [], [], []]; o.n1 = new I8(); return o; });
const SHIFTS = []; for (let r = 1; r <= NREP; r++) { const u = mulberry32(20261401 + r)(); SHIFTS.push(720 + Math.floor(u * 2161)); }
const NU = NREP > 0 ? { n: new Int32Array(NREP * NV * 2), sx: new Float64Array(NREP * NV * 2), symSS: new Float64Array(NREP * NV * 2), symSN: new Float64Array(NREP * NV * 2), symNN: new Float64Array(NREP * NV * 2), symG: new Int32Array(NREP * NV * 2), pSS: new Float64Array(NREP * NV * 2), pSN: new Float64Array(NREP * NV * 2), pNN: new Float64Array(NREP * NV * 2), pG: new Int32Array(NREP * NV * 2), wS: new Float64Array(NREP * NV * NW), wN: new Int32Array(NREP * NV * NW) } : null;
const famRows = { M: { all: 0, R: 0, H: 0 }, O: { all: 0, R: 0, H: 0 } }; // rows in [a, b-1] by period of ms[i+1]
const PB = [[0, 0], [0, 0]]; // [dir][period] P and B fire on the same bar
let totalNullTrades = 0;

function processSymbol(U) {
  const segs = U.segs.map((sg) => prepSeg(U, sg, true));
  const si = U.idx;
  for (const G of segs) {
    const L = G.L, M = L - 720;
    for (let k = 720; k <= L - 2; k++) { const per = G.per[k]; famRows.M.all++; famRows.M[per ? 'H' : 'R']++; if (U.OI) { famRows.O.all++; famRows.O[per ? 'H' : 'R']++; } }
    for (let d = 0; d < 2; d++) for (let k = 720; k <= L - 2; k++) if (G.anc[d * 2][k] && G.anc[d * 2 + 1][k]) PB[d][G.per[k]]++;
    // OI availability: W4 computable rows in [a, b] by ms[i]
    if (U.OI) for (let k = 720; k < L; k++) { const pr = G.ms[k] < H0 ? 'R' : 'H'; oiAvail['rows' + pr]++; if (G.W4[k] >= 0) { oiAvail['w4Rows' + pr]++; if (!(U.sym in oiAvail.firstW4)) oiAvail.firstW4[U.sym] = new Date(G.ms[k]).toISOString().slice(0, 10); } }
    G.lists = [];
    for (let f = 0; f < 4; f++) {
      const d = f >> 1, A = G.anc[f], C1 = G.C1[d], G1 = G.G1[d];
      const ks = [], bits = [];
      for (let k = 720; k < L; k++) {
        if (!A[k]) continue;
        const bt = (G.W1[k] === 1 ? 1 : 0) | (G.W2[k] === 1 ? 2 : 0) | (G.W3[k] === 1 ? 4 : 0) | (C1[k] === 1 ? 8 : 0) | (G1[k] === 1 ? 16 : 0) | (G.W4[k] === 1 ? 32 : 0);
        ks.push(k); bits.push(bt);
        if (k > L - 2) continue;
        const E = EV[f]; const em = G.ms[k + 1];
        E.sym.push(si); E.seg.push(G.num); E.k.push(k); E.g.push(G.s0 + k); E.sms.push(G.ms[k]); E.ems.push(em); E.wk.push(G.wk[k]); E.cell.push(U.half * 2 + G.per[k]); E.per.push(G.per[k]);
        E.yr.push(new Date(em).getUTCFullYear()); E.mo.push(monthOf(em));
        const qv = (G.Pqv[k + 1] - G.Pqv[k - 719]) / 720; E.lq.push(qv < 200000 ? 0 : qv < 2000000 ? 1 : 2); E.ep.push(G.o[k + 1]);
        E.W1.push(G.W1[k]); E.W2.push(G.W2[k]); E.W3.push(G.W3[k]); E.W4.push(G.W4[k]); E.C1.push(C1[k]); E.G1.push(G1[k]); E.k3.push(G.k3[k]);
        for (let z = 0; z < 6; z++) {
          const tab = G.tabs[d * 6 + z], e = tab.ek[k];
          E.ek[z].push(e >= 0 ? G.s0 + e : -1); E.gr[z].push(e >= 0 ? tab.gross[k] : NaN); E.fu[z].push(e >= 0 ? tab.fund[k] : NaN); E.net[z].push(e >= 0 ? tab.net[k] : NaN);
          E.xp[z].push(e >= 0 ? tab.exitPx[k] : NaN); E.xms[z].push(e >= 0 ? G.ms[e] + HOUR : -1); E.rs[z].push(e >= 0 ? tab.reason[k] : -1);
        }
        // N1: shifted block values at this real event
        for (let r = 0; r < NREP; r++) {
          const src = 720 + (((k - 720 - SHIFTS[r]) % M) + M) % M;
          const w1 = G.W1[src], w2 = G.W2[src], w3 = G.W3[src], c1 = C1[src], g1 = G1[src];
          E.n1.push(w1 < 0 || w2 < 0 || w3 < 0 || c1 < 0 || g1 < 0 ? -1 : w1 + w2 + w3 + c1 + g1);
        }
      }
      G.lists.push({ k: Int32Array.from(ks), bits: Uint8Array.from(bits) });
    }
  }
  if (NU && U.half === 0) runN2(U, segs);
}

function runN2(U, segs) {
  const famsF = U.OI ? [0, 1] : [0];
  for (let r = 0; r < NREP; r++) {
    const s = SHIFTS[r];
    for (let f = 0; f < 4; f++) {
      const d = f >> 1, a = f & 1;
      const rot = segs.map((G) => {
        const Ls = G.lists[f], n = Ls.k.length, M = G.L - 720, thr = 720 + M - s, sp = lowerBound(Ls.k, n, thr);
        const rk = new Int32Array(n), rb = new Uint8Array(n);
        for (let q = 0; q < n; q++) { const idx = q + sp; if (idx < n) { rk[q] = Ls.k[idx] + s - M; rb[q] = Ls.bits[idx]; } else { rk[q] = Ls.k[idx - n] + s; rb[q] = Ls.bits[idx - n]; } }
        return { rk, rb, n };
      });
      for (const F of famsF) for (let m = 0; m < 32; m++) {
        const need = F === 1 ? (m | 32) : m;
        let total = 0;
        const filt = rot.map((R) => { let cnt = 0; for (let q = 0; q < R.n; q++) if ((R.rb[q] & need) === need) cnt++; const out = new Int32Array(cnt); cnt = 0; for (let q = 0; q < R.n; q++) if ((R.rb[q] & need) === need) out[cnt++] = R.rk[q]; total += cnt; return out; });
        if (!total) continue;
        for (let z = 0; z < 6; z++) {
          const v = vIndex(F, d, a, m, z), rv = r * NV + v; let prevExit = -Infinity;
          let cS0 = 0, cS1 = 0, cN0 = 0, cN1 = 0, pw = -1, pS = 0, pN = 0, pc = 0;
          for (let g = 0; g < segs.length; g++) {
            const G = segs[g], tab = G.tabs[d * 6 + z], ek = tab.ek, net = tab.net, L = G.L, s0 = G.s0, list = filt[g], per = G.per, wkA = G.wk;
            for (let q = 0; q < list.length; q++) {
              const k = list[q]; if (k > L - 2) continue; if (s0 + k < prevExit) continue;
              const e = ek[k]; if (e < 0) break;
              const xx = net[k], cell = per[k], w = wkA[k];
              NU.wS[rv * NW + w] += xx; NU.wN[rv * NW + w]++;
              if (cell) { cS1 += xx; cN1++; } else { cS0 += xx; cN0++; }
              if (w !== pw) { if (pw >= 0) { const qq = rv * 2 + pc; NU.pSS[qq] += pS * pS; NU.pSN[qq] += pS * pN; NU.pNN[qq] += pN * pN; NU.pG[qq]++; } pw = w; pS = 0; pN = 0; pc = cell; }
              pS += xx; pN++; totalNullTrades++;
              prevExit = s0 + e;
            }
          }
          if (pw >= 0) { const qq = rv * 2 + pc; NU.pSS[qq] += pS * pS; NU.pSN[qq] += pS * pN; NU.pNN[qq] += pN * pN; NU.pG[qq]++; }
          if (cN0 > 0) { const o = rv * 2; NU.n[o] += cN0; NU.sx[o] += cS0; NU.symSS[o] += cS0 * cS0; NU.symSN[o] += cS0 * cN0; NU.symNN[o] += cN0 * cN0; NU.symG[o]++; }
          if (cN1 > 0) { const o = rv * 2 + 1; NU.n[o] += cN1; NU.sx[o] += cS1; NU.symSS[o] += cS1 * cS1; NU.symSN[o] += cS1 * cN1; NU.symNN[o] += cN1 * cN1; NU.symG[o]++; }
        }
      }
    }
  }
}

// ------------------------------------------------------------------ main pass
const RUN = LIMIT ? UNI.slice(0, LIMIT) : UNI;
const tPass = Date.now();
for (let i = 0; i < RUN.length; i++) {
  const U = RUN[i]; processSymbol(U); U.K = null;
  if (i % 25 === 0 || i === RUN.length - 1) log(`symbol ${i + 1}/${RUN.length} ${U.sym} events ${EV.map((E) => E.sym.length).join('/')} nullTrades ${totalNullTrades} rss ${(process.memoryUsage().rss / 1e9).toFixed(2)}GB`);
}
const passSec = (Date.now() - tPass) / 1000;
log('main pass done', passSec.toFixed(0), 's');
// finalize event stores
for (const E of EV) {
  E.n = E.sym.length;
  for (const c of ['sym', 'seg', 'k', 'g', 'wk', 'cell', 'per', 'yr', 'mo', 'lq']) E[c] = Int32Array.from(E[c]);
  for (const c of ['sms', 'ems', 'ep']) E[c] = Float64Array.from(E[c]);
  for (const c of ['W1', 'W2', 'W3', 'W4', 'C1', 'G1', 'k3']) E[c] = Int8Array.from(E[c]);
  for (const q of ['ek', 'xms']) E[q] = E[q].map((a) => Float64Array.from(a));
  for (const q of ['gr', 'fu', 'net', 'xp']) E[q] = E[q].map((a) => Float64Array.from(a));
  E.rs = E.rs.map((a) => Int8Array.from(a));
  E.n1 = E.n1.view();
  E.bits = new Uint8Array(E.n); E.evalM = new Uint8Array(E.n); E.evalO = new Uint8Array(E.n); E.s = new Int8Array(E.n); E.sOI = new Int8Array(E.n); E.s0 = new Int8Array(E.n); E.sOI0 = new Int8Array(E.n);
  for (let i = 0; i < E.n; i++) {
    const b = [E.W1[i], E.W2[i], E.W3[i], E.C1[i], E.G1[i]];
    let bits = 0, s0 = 0; b.forEach((x, q) => { if (x === 1) { bits |= 1 << q; s0++; } });
    if (E.W4[i] === 1) bits |= 32;
    E.bits[i] = bits; E.s0[i] = s0; E.sOI0[i] = s0 + (E.W4[i] === 1 ? 1 : 0);
    E.evalM[i] = b.every((x) => x >= 0) ? 1 : 0; E.evalO[i] = E.evalM[i] && E.W4[i] >= 0 ? 1 : 0;
    E.s[i] = E.evalM[i] ? s0 : -1; E.sOI[i] = E.evalO[i] ? s0 + E.W4[i] : -1;
  }
}

// ------------------------------------------------------------------ generic helpers over event subsets
function subset(f, pred) { const E = EV[f]; const out = []; for (let i = 0; i < E.n; i++) if (pred(E, i)) out.push(i); return out; }
const inCell = (E, i, cn) => (cn === 'R' ? E.per[i] === 0 : cn === 'H' ? E.per[i] === 1 : E.cell[i] === CELLS.indexOf(cn));
function slopeOn(f, idx, sArr, xFn) { const E = EV[f]; const n = idx.length; const sym = new Int32Array(n), wk = new Int32Array(n), s = new Float64Array(n), x = new Float64Array(n); for (let q = 0; q < n; q++) { const i = idx[q]; sym[q] = E.sym[i]; wk[q] = E.wk[i]; s[q] = sArr[i]; x[q] = xFn(i); } return slopeTest(n, sym, wk, s, x); }
function levelStats(f, z, idx) {
  const E = EV[f]; const n = idx.length; if (!n) return { n: 0, n_symbols: 0, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, median_net_015: null };
  let sg = 0, sf = 0, sx = 0, win = 0, syms = 0, ls = -1; const vals = new Float64Array(n);
  for (let q = 0; q < n; q++) { const i = idx[q]; sg += E.gr[z][i]; sf += E.fu[z][i]; sx += E.net[z][i]; if (E.net[z][i] > 0) win++; if (E.sym[i] !== ls) { syms++; ls = E.sym[i]; } vals[q] = E.net[z][i]; }
  return { n, n_symbols: syms, mean_gross: sg / n, mean_net_015: sx / n, mean_net_005: sg / n - 2 * 0.0005 - sf / n, mean_net_0: sg / n - sf / n, win_rate: win / n, median_net_015: median(vals) };
}
const outLevel = (L) => ({ n: L.n, n_symbols: L.n_symbols, mean_gross: r8(L.mean_gross), mean_net_015: r8(L.mean_net_015), mean_net_005: r8(L.mean_net_005), mean_net_0: r8(L.mean_net_0), win_rate: r8(L.win_rate), median_net_015: r8(L.median_net_015) });
const outSlope = (S) => ({ beta: r10(S.beta), t: r4(S.t), p: r8(S.p), G_sym: S.G_sym, G_wk: S.G_wk });

// ------------------------------------------------------------------ section 5: ladders
log('ladders');
const LADDERS = [];
const ladderBase = {}; // key `${U}|${f}|${z}` -> {all: idx with trade recorded in universe, ev: evaluable idx}
for (const UN of ['M', 'O']) for (const FM of FAMS) for (let z = 0; z < 6; z++) {
  const f = FM.f, E = EV[f], sArr = UN === 'M' ? E.s : E.sOI, nLev = UN === 'M' ? 6 : 7;
  const all = subset(f, (E2, i) => E2.ek[z][i] >= 0 && (UN === 'M' || UNI[E2.sym[i]].OI));
  const ev = all.filter((i) => sArr[i] >= 0);
  ladderBase[`${UN}|${f}|${z}`] = { all, ev };
  const cells = {};
  for (const cn of CELLS) {
    const idx = ev.filter((i) => inCell(E, i, cn)); const nonEval = all.filter((i) => inCell(E, i, cn) && sArr[i] < 0).length;
    const levels = []; for (let s = 0; s < nLev; s++) levels.push(outLevel(levelStats(f, z, idx.filter((i) => sArr[i] === s))));
    const sn = slopeOn(f, idx, sArr, (i) => E.net[z][i]), sw = slopeOn(f, idx, sArr, (i) => (E.net[z][i] > 0 ? 1 : 0));
    let syms = 0, ls = -1; for (const i of idx) if (E.sym[i] !== ls) { syms++; ls = E.sym[i]; }
    cells[cn] = { n: idx.length, n_symbols: syms, non_evaluable: nonEval, levels, beta_net: r10(sn.beta), t: r4(sn.t), p: r8(sn.p), beta_win: r10(sw.beta), t_win: r4(sw.t), G_sym: sn.G_sym, G_wk: sn.G_wk, _sn: sn, _sw: sw };
  }
  // s >= 3 group
  const hi3 = (cn) => { const idx = ev.filter((i) => inCell(E, i, cn) && sArr[i] >= 3); return levelStats(f, z, idx); };
  const g3R = hi3('R'), g3H = hi3('H');
  LADDERS.push({ universe: UN, family: FM.name, f, anchor: FM.a ? 'B' : 'P', dir: FM.d ? 'S' : 'L', exit: ZN[z], z, cells, s3: { R: outLevel(g3R), H: outLevel(g3H) }, s3_events_per_month_H: r8(g3H.n / 35), _g3R: g3R, _g3H: g3H });
}
const getLadder = (UN, f, z) => LADDERS.find((L) => L.universe === UN && L.f === f && L.z === z);
// block rates (main-evaluable events, all anchor events in [a, b-1])
const BLOCK_RATES = FAMS.map((FM) => {
  const f = FM.f, E = EV[f]; const cells = {};
  for (const cn of CELLS) {
    const idx = subset(f, (E2, i) => E2.evalM[i] && inCell(E2, i, cn)); const n = idx.length;
    const arr = [E.W1, E.W2, E.W3, E.C1, E.G1];
    const rates = {}; BLK.forEach((nm, q) => { let c = 0; for (const i of idx) if (arr[q][i] === 1) c++; rates[nm] = n ? r8(c / n) : null; });
    const cooc = BLK.map((_, q1) => BLK.map((__, q2) => { let c = 0; for (const i of idx) if (arr[q1][i] === 1 && arr[q2][i] === 1) c++; return n ? r8(c / n) : null; }));
    const idxO = subset(f, (E2, i) => E2.evalO[i] && inCell(E2, i, cn)); let c4 = 0; for (const i of idxO) if (E.W4[i] === 1) c4++;
    const nonEval = subset(f, (E2, i) => !E2.evalM[i] && inCell(E2, i, cn)).length;
    cells[cn] = { n_main_evaluable: n, n_not_evaluable: nonEval, rates, cooccurrence_order: BLK, cooccurrence: cooc, W4: { n_oi_evaluable: idxO.length, rate: idxO.length ? r8(c4 / idxO.length) : null } };
  }
  return { family: FM.name, cells };
});
// primary tests
const PRIM = []; for (const FM of FAMS) for (const z of [2, 5]) PRIM.push({ f: FM.f, z, name: `${FM.name}_${ZN[z]}` });
for (const P of PRIM) {
  const Ld = getLadder('M', P.f, P.z); P.L = Ld;
  P.pR = Ld.cells.R._sn.p; P.pH = Ld.cells.H._sn.p; P.p_test = Math.max(P.pR, P.pH);
  P.tR = Ld.cells.R._sn.t; P.tH = Ld.cells.H._sn.t; P.m_real = Math.min(P.tR === null ? -Infinity : P.tR, P.tH === null ? -Infinity : P.tH);
}
{ const ord = PRIM.map((_, i) => i).sort((x, y) => PRIM[x].p_test - PRIM[y].p_test || x - y); let stop = false; ord.forEach((i, r) => { if (!stop && PRIM[i].p_test <= 0.05 / (8 - r)) PRIM[i].holm = true; else { stop = true; PRIM[i].holm = false; } }); }

// ------------------------------------------------------------------ N1 null (ladder)
log('N1 null');
const N1 = [];
const n1Base = PRIM.map((P) => { const E = EV[P.f]; const all = ladderBase[`M|${P.f}|${P.z}`].all; return { all, E }; });
for (let r = 0; r < NREP; r++) {
  const mf = [];
  let Lc = 0;
  PRIM.forEach((P, pi) => {
    const { all, E } = n1Base[pi]; const ts = {}; let ok = true;
    for (const per of [0, 1]) {
      const idx = all.filter((i) => E.per[i] === per && E.n1[i * NREP + r] >= 0);
      const n = idx.length, sym = new Int32Array(n), wk = new Int32Array(n), s = new Float64Array(n), x = new Float64Array(n);
      for (let q = 0; q < n; q++) { const i = idx[q]; sym[q] = E.sym[i]; wk[q] = E.wk[i]; s[q] = E.n1[i * NREP + r]; x[q] = E.net[P.z][i]; }
      const st = slopeTest(n, sym, wk, s, x); ts[per] = st; if (!(st.beta > 0 && st.t !== null && st.t >= 2)) ok = false;
    }
    mf.push(Math.min(ts[0].t === null ? -Infinity : ts[0].t, ts[1].t === null ? -Infinity : ts[1].t));
    if (ok) Lc++;
  });
  N1.push({ r: r + 1, s_r: SHIFTS[r], m_f: mf, Lstar: Math.max(...mf), Lc });
}
const realLstar = Math.max(...PRIM.map((P) => P.m_real));
const realLc = PRIM.filter((P) => { const R = P.L.cells.R._sn, H = P.L.cells.H._sn; return R.beta > 0 && R.t !== null && R.t >= 2 && H.beta > 0 && H.t !== null && H.t >= 2; }).length;
PRIM.forEach((P, pi) => { P.n1_p = NREP ? (1 + N1.filter((e) => e.m_f[pi] >= P.m_real).length) / (1 + NREP) : null; });
function nullSummaryArr(arr, real) { const a = arr.slice().sort((x, y) => x - y); const ge = a.filter((x) => x >= real).length; return { real, null_min: a.length ? a[0] : null, null_median: a.length >= 51 ? (a[49] + a[50]) / 2 : null, null_95th: a.length >= 95 ? a[94] : null, null_max: a.length ? a[a.length - 1] : null, p: a.length ? (1 + ge) / (1 + a.length) : null }; }
const sumLstar = nullSummaryArr(N1.map((e) => e.Lstar), realLstar), sumLc = nullSummaryArr(N1.map((e) => e.Lc), realLc);
const finiteOrNull = (x) => (Number.isFinite(x) ? x : null);

// primary verdicts
for (const P of PRIM) {
  const c = P.L.cells; const bOk = ['RA', 'HA', 'RB', 'HB'].every((cn) => c[cn]._sn.beta !== null && c[cn]._sn.beta > 0);
  P.beta_pos_all4 = bOk; P.confirmed = !!P.holm && bOk && P.n1_p !== null && P.n1_p <= 0.05;
  const g3ok = (g) => g.n >= 30 && g.n_symbols >= 10 && g.mean_net_015 > 0;
  P.top_ok = g3ok(P.L._g3R) && g3ok(P.L._g3H); P.freq_ok = P.L._g3H.n / 35 >= 4;
  P.useful = P.confirmed && P.top_ok && P.freq_ok;
  P.verdict = !P.confirmed ? 'сходинок немає' : P.useful ? 'сходинки є' : P.top_ok ? 'сходинки є, але рідко' : 'сходинки є, але верх у мінусі';
  const R = P.L.cells.R._sw, H = P.L.cells.H._sw; P.win_rises = R.beta > 0 && R.t !== null && R.t >= 2 && H.beta > 0 && H.t !== null && H.t >= 2;
}
// liquidity ladders for the 8 primary tests
const LIQ_LADDERS = PRIM.map((P) => {
  const E = EV[P.f], ev = ladderBase[`M|${P.f}|${P.z}`].ev; const o = { test: P.name };
  for (const per of [0, 1]) for (let bk = 0; bk < 3; bk++) {
    const idx = ev.filter((i) => E.per[i] === per && E.lq[i] === bk);
    const lv = []; for (let s = 0; s < 6; s++) { const L = levelStats(P.f, P.z, idx.filter((i) => E.s[i] === s)); lv.push({ n: L.n, mean_net_015: r8(L.mean_net_015) }); }
    const sn = slopeOn(P.f, idx, E.s, (i) => E.net[P.z][i]);
    o[`${per ? 'H' : 'R'}_${['low', 'mid', 'high'][bk]}`] = { n: idx.length, levels: lv, ...outSlope(sn) };
  }
  return o;
});

// ------------------------------------------------------------------ section 6b: variants (real)
log('variants');
function simVariant(V) {
  const E = EV[V.f], z = V.z, need = V.F === 1 ? (V.m | 32) : V.m; const out = [];
  let curSym = -1, curSeg = -1, prevExit = -Infinity, dead = false;
  for (let i = 0; i < E.n; i++) {
    if (E.sym[i] !== curSym) { curSym = E.sym[i]; prevExit = -Infinity; curSeg = -1; }
    if (E.seg[i] !== curSeg) { curSeg = E.seg[i]; dead = false; }
    if (dead) continue;
    if ((E.bits[i] & need) !== need) continue;
    if (E.g[i] < prevExit) continue;
    const ek = E.ek[z][i]; if (ek < 0) { dead = true; continue; }
    out.push(i); prevExit = ek;
  }
  return out;
}
function cellStats(f, z, list) {
  const E = EV[f]; const n = list.length;
  let sg = 0, sf = 0, sx = 0, sxx = 0, win = 0, pos = 0, neg = 0, nneg = 0, hold = 0, del = 0, delSx = 0;
  const sy = { SS: 0, SN: 0, NN: 0, G: 0 }, sw = { SS: 0, SN: 0, NN: 0, G: 0 }; const wS = new Float64Array(NW), wN = new Int32Array(NW); const symList = [];
  let ls = -1, cS = 0, cN = 0, pw = -1, pS = 0, pN = 0;
  const flushP = () => { if (pN) { sw.SS += pS * pS; sw.SN += pS * pN; sw.NN += pN * pN; sw.G++; } pS = 0; pN = 0; };
  const flushS = () => { if (cN) { sy.SS += cS * cS; sy.SN += cS * cN; sy.NN += cN * cN; sy.G++; symList.push([ls, cS, cN]); } cS = 0; cN = 0; };
  for (const i of list) {
    const x = E.net[z][i], g = E.gr[z][i], fu = E.fu[z][i], w = E.wk[i];
    if (E.sym[i] !== ls) { flushP(); flushS(); ls = E.sym[i]; pw = w; } else if (w !== pw) { flushP(); pw = w; }
    sg += g; sf += fu; sx += x; sxx += x * x; if (x > 0) { win++; pos += x; } else if (x < 0) { nneg++; neg += x; }
    hold += E.ek[z][i] - E.g[i]; if (E.rs[z][i] === 3) { del++; delSx += x; }
    wS[w] += x; wN[w]++; cS += x; cN++; pS += x; pN++;
  }
  flushP(); flushS();
  const wk = wkSums(wS, wN);
  const res = { n, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, pf: null, avg_hold_h: null, delist_n: del, delist_mean_net: del ? delSx / del : null, n_symbols: sy.G, top5_share: null, G_sym: sy.G, G_wk: wk.G, t_cl: null, p: 1, t_wk: null, t_sym: null, t_plain: null };
  if (n === 0) { res._sorted = []; res._sx = 0; return res; }
  const m = sx / n;
  res.mean_gross = sg / n; res.mean_net_015 = m; res.mean_net_005 = sg / n - 2 * 0.0005 - sf / n; res.mean_net_0 = sg / n - sf / n;
  res.win_rate = win / n; res.pf = nneg > 0 ? pos / Math.abs(neg) : null; res.avg_hold_h = hold / n;
  const sorted = symList.slice().sort((a, b) => b[1] - a[1] || a[0] - b[0]); let t5 = 0; for (let q = 0; q < Math.min(5, sorted.length); q++) t5 += sorted[q][1]; res.top5_share = sx !== 0 ? t5 / sx : null;
  const tw = twoWay(n, sx, sy, wk, sw); res.t_wk = tw.twk; res.t_sym = tw.tsym;
  if (Math.min(sy.G, wk.G) >= 2 && tw.t !== null) { res.t_cl = tw.t; res.p = pOneSided(tw.t, tw.df); }
  if (n >= 2) { const sd = Math.sqrt((sxx - n * m * m) / (n - 1)); if (sd > 0) res.t_plain = m / (sd / Math.sqrt(n)); }
  res._sorted = sorted; res._sx = sx;
  return res;
}
const withoutTop3 = (c) => { if (!c.n) return null; let s = c._sx, n = c.n; for (const q of c._sorted.slice(0, 3)) { s -= q[1]; n -= q[2]; } return n > 0 ? s / n : null; };
const RES = VARS.map((V) => {
  const E = EV[V.f]; const tr = simVariant(V); const cells = {};
  for (const cn of CELLS) cells[cn] = cellStats(V.f, V.z, tr.filter((i) => inCell(E, i, cn)));
  const years = {}; for (let y = 2020; y <= 2026; y++) { const l = tr.filter((i) => E.yr[i] === y); let s = 0; for (const i of l) s += E.net[V.z][i]; years[y] = { n: l.length, mean_net_015: l.length ? s / l.length : null }; }
  const liq = {}; for (const per of [0, 1]) for (let bk = 0; bk < 3; bk++) { const l = tr.filter((i) => E.per[i] === per && E.lq[i] === bk); let s = 0; for (const i of l) s += E.net[V.z][i]; liq[`${per ? 'H' : 'R'}_${['low', 'mid', 'high'][bk]}`] = { n: l.length, mean_net_015: l.length ? s / l.length : null }; }
  const delis = {}; for (const cn of CELLS) { const l = tr.filter((i) => UNI[E.sym[i]].del && inCell(E, i, cn)); let s = 0; for (const i of l) s += E.net[V.z][i]; delis[cn] = { n: l.length, mean_net_015: l.length ? s / l.length : null }; }
  // frequency: signals (before one-trade rule) and trades per month, distinct traded symbols per month
  const need = V.F === 1 ? (V.m | 32) : V.m; const sigM = new Int32Array(NMON), trM = new Int32Array(NMON), symM = new Int32Array(NMON), lastSym = new Int32Array(NMON).fill(-1);
  for (let i = 0; i < E.n; i++) if ((E.bits[i] & need) === need) sigM[E.mo[i]]++;
  for (const i of tr) { const mo = E.mo[i]; trM[mo]++; if (lastSym[mo] !== E.sym[i]) { lastSym[mo] = E.sym[i]; symM[mo]++; } }
  return { V, tr, cells, years, liq, delis, sigM, trM, symM };
});
for (const R of RES) {
  const ra = R.cells.RA; R.eligible = ra.n >= 100 && ra.G_wk >= 20 && ra.G_sym >= 10; R.pRA = R.eligible ? ra.p : 1;
}
const BH = [0, 1].map((F) => { const list = RES.filter((R) => R.V.F === F); const b = bhK(list.map((R) => R.pRA)); list.forEach((R, i) => { R.bh = !!b.sig[i]; }); return b.k; });
for (const R of RES) {
  const c = R.cells;
  R.HA_wo3 = withoutTop3(c.HA); R.HB_wo3 = withoutTop3(c.HB);
  const tOk = (x) => x.t_cl !== null && x.t_cl >= 2;
  R.pass = R.bh && c.RA.mean_net_015 > 0
    && c.HA.n >= 100 && c.HA.mean_net_015 > 0 && tOk(c.HA) && c.HA.n_symbols >= 10
    && c.RB.n >= 50 && c.RB.mean_net_015 > 0 && tOk(c.RB)
    && c.HB.n >= 100 && c.HB.mean_net_015 > 0 && tOk(c.HB) && c.HB.n_symbols >= 10
    && R.HA_wo3 !== null && R.HA_wo3 > 0 && R.HB_wo3 !== null && R.HB_wo3 > 0;
  R.lenient = c.RA.n >= 100 && c.HA.n >= 50 && c.RB.n >= 30 && c.HB.n >= 50 && ['RA', 'HA', 'RB', 'HB'].every((cn) => c[cn].mean_net_015 > 0 && tOk(c[cn]));
  let sH = 0; for (let mo = 48; mo < 83; mo++) sH += R.trM[mo];
  R.trades_per_month_H = sH / 35; R.rare = R.trades_per_month_H < 4; R.very_rare = R.trades_per_month_H < 1;
}
log('variants done; BH k M', BH[0], 'O', BH[1], 'pass', RES.filter((R) => R.pass).length);

// reproduction check vs Wyckoff results_A.json
const REPRO = [];
{
  let WYR = null; try { WYR = JSON.parse(fs.readFileSync(path.resolve(DATA, '..', '..', '..', 'analysis', 'wyckoff', 'results_A.json'), 'utf8')); } catch (e) { WYR = null; }
  const map = { 2: 'X5', 3: 'X3', 4: 'X6', 5: 'X4' };
  for (const d of [0, 1]) for (const z of [2, 3, 4, 5]) {
    const R = RES[vIndex(0, d, 1, 0, z)]; const wid = `${d ? 'S' : 'L'}_T7R3_${map[z]}`; const W = WYR ? WYR.variants.find((q) => q.id === wid) : null;
    const cells = {}; let ok = !!W;
    for (const cn of ['RA', 'HA', 'RB', 'HB']) {
      const a = R.cells[cn], w = W ? W.cells[cn] : null;
      const chk = w ? { n: a.n === w.n, mean: (a.mean_net_015 === null && w.mean_net_015 === null) || Math.abs(a.mean_net_015 - w.mean_net_015) <= 6e-9, t: (a.t_cl === null && w.t_cl === null) || (a.t_cl !== null && w.t_cl !== null && Math.abs(a.t_cl - w.t_cl) <= 6e-5), G_sym: a.G_sym === w.G_sym, G_wk: a.G_wk === w.G_wk } : null;
      if (!chk || !Object.values(chk).every(Boolean)) ok = false;
      cells[cn] = { ours: { n: a.n, mean_net_015: r8(a.mean_net_015), t_cl: r4(a.t_cl), G_sym: a.G_sym, G_wk: a.G_wk }, wyckoff: w ? { n: w.n, mean_net_015: w.mean_net_015, t_cl: w.t_cl, G_sym: w.G_sym, G_wk: w.G_wk } : null, ok: chk };
    }
    REPRO.push({ id: R.V.id, wyckoff_id: wid, ok, cells });
  }
  log('reproduction check', REPRO.every((q) => q.ok) ? 'OK (8/8)' : 'MISMATCH', REPRO.filter((q) => !q.ok).map((q) => q.id).join(','));
  if (!REPRO.every((q) => q.ok) && !LIMIT) log('WARNING: reproduction mismatch; per plan the run must be traced before reporting');
}

// ------------------------------------------------------------------ section 6a
log('6a comparisons');
const meanR = (f, z, idx) => { let s = 0, n = 0; for (const i of idx) if (EV[f].per[i] === 0) { s += EV[f].net[z][i]; n++; } return n ? s / n : null; };
function compare(f, z, refIdx, inC) { // inC(i) -> bool, refIdx: event idx of Ref
  const E = EV[f]; const res = { cells: {} }; let allPos = true;
  for (const cn of ['RA', 'HA', 'RB', 'HB']) {
    let sC = 0, nC = 0, wC = 0, sR = 0, nR = 0, wR = 0;
    for (const i of refIdx) { if (!inCell(E, i, cn)) continue; const x = E.net[z][i]; sR += x; nR++; if (x > 0) wR++; if (inC(i)) { sC += x; nC++; if (x > 0) wC++; } }
    const d = nC && nR ? sC / nC - sR / nR : null, dw = nC && nR ? wC / nC - wR / nR : null;
    res.cells[cn] = { n_C: nC, n_ref: nR, delta: d, delta_win: dw };
    if (!(d !== null && d > 0)) allPos = false;
  }
  const zArr = new Float64Array(E.n); for (const i of refIdx) zArr[i] = inC(i) ? 1 : 0;
  for (const cn of ['R', 'H']) { const idx = refIdx.filter((i) => inCell(E, i, cn)); res['t_' + cn] = slopeOn(f, idx, zArr, (i) => E.net[z][i]).t; }
  res.helps = allPos && res.t_R !== null && res.t_R >= 2 && res.t_H !== null && res.t_H >= 2;
  return res;
}
const CMP_MAIN = [], CMP_OI = [];
const helpsMap = new Map(); // `${d}|${a}|${m}|${z}` -> helps (main)
for (const FM of FAMS) for (let z = 0; z < 6; z++) {
  const f = FM.f, E = EV[f]; const base = ladderBase[`M|${f}|${z}`].ev; // main-evaluable with recorded trade
  const withMask = (m) => base.filter((i) => (E.bits[i] & m) === m);
  const single = [0, 1, 2, 3, 4].map((q) => ({ q, idx: withMask(1 << q) })); single.forEach((S) => { S.mR = meanR(f, z, S.idx); });
  for (let m = 1; m < 32; m++) {
    const bitsOf = [0, 1, 2, 3, 4].filter((q) => m & (1 << q));
    let refMask = 0;
    if (bitsOf.length >= 2) {
      const cand = bitsOf.map((q) => single[q]); let best = null;
      for (const C of cand) { if (best === null) { best = C; continue; } const bm = best.mR, cm = C.mR; if (bm === null && cm !== null) best = C; else if (bm !== null && cm !== null && cm > bm) best = C; }
      refMask = 1 << best.q;
    }
    const refIdx = withMask(refMask);
    const cmp = compare(f, z, refIdx, (i) => (E.bits[i] & m) === m);
    const Rv = RES[vIndex(0, FM.d, FM.a, m, z)], Rr = RES[vIndex(0, FM.d, FM.a, refMask, z)];
    const tradeDelta = {}; for (const cn of ['RA', 'HA', 'RB', 'HB']) { const a1 = Rv.cells[cn].mean_net_015, a2 = Rr.cells[cn].mean_net_015; tradeDelta[cn] = a1 !== null && a2 !== null ? r8(a1 - a2) : null; }
    helpsMap.set(`${FM.d}|${FM.a}|${m}|${z}`, cmp.helps);
    CMP_MAIN.push({ id: `${FM.d ? 'S' : 'L'}_${FM.a ? 'B' : 'P'}_${String(m).padStart(2, '0')}_${ZN[z]}`, family: FM.name, exit: ZN[z], mask: m, nbits: bitsOf.length, ref_mask: refMask,
      cells: Object.fromEntries(Object.entries(cmp.cells).map(([k, c]) => [k, { n_C: c.n_C, n_ref: c.n_ref, delta: r8(c.delta), delta_win: r8(c.delta_win) }])), t_R: r4(cmp.t_R), t_H: r4(cmp.t_H), helps: cmp.helps, trade_level_delta: tradeDelta });
  }
  // OI adds?
  const baseO = ladderBase[`O|${f}|${z}`].ev; // OI-evaluable of OI symbols with recorded trade
  for (let m = 0; m < 32; m++) {
    const refIdx = baseO.filter((i) => (E.bits[i] & m) === m);
    const cmp = compare(f, z, refIdx, (i) => E.W4[i] === 1);
    CMP_OI.push({ id: `O_${FM.d ? 'S' : 'L'}_${FM.a ? 'B' : 'P'}_${String(m).padStart(2, '0')}_${ZN[z]}`, family: FM.name, exit: ZN[z], mask: m,
      cells: Object.fromEntries(Object.entries(cmp.cells).map(([k, c]) => [k, { n_C: c.n_C, n_ref: c.n_ref, delta: r8(c.delta), delta_win: r8(c.delta_win) }])), t_R: r4(cmp.t_R), t_H: r4(cmp.t_H), helps: cmp.helps });
  }
}
// canonical order for CMP_MAIN: dir -> anchor -> mask -> exit
const cmpKey = (c) => { const d = c.id[0] === 'S' ? 1 : 0, a = c.id.includes('_B_') ? 1 : 0; return ((d * 2 + a) * 32 + c.mask) * 6 + ZN.indexOf(c.exit); };
CMP_MAIN.sort((x, y) => cmpKey(x) - cmpKey(y)); CMP_OI.sort((x, y) => cmpKey({ ...x, id: x.id.slice(2) }) - cmpKey({ ...y, id: y.id.slice(2) }));
const cmpCounts = { main_total: CMP_MAIN.length, main_helps: CMP_MAIN.filter((c) => c.helps).length, by_nbits: {}, by_family_exit: {}, oi_total: CMP_OI.length, oi_helps: CMP_OI.filter((c) => c.helps).length, oi_by_family_exit: {} };
for (let nb = 1; nb <= 5; nb++) { const l = CMP_MAIN.filter((c) => c.nbits === nb); cmpCounts.by_nbits[nb] = { total: l.length, helps: l.filter((c) => c.helps).length }; }
for (const FM of FAMS) for (const zn of ZN) { const l = CMP_MAIN.filter((c) => c.family === FM.name && c.exit === zn); cmpCounts.by_family_exit[`${FM.name}_${zn}`] = { total: l.length, helps: l.filter((c) => c.helps).length }; const lo = CMP_OI.filter((c) => c.family === FM.name && c.exit === zn); cmpCounts.oi_by_family_exit[`${FM.name}_${zn}`] = { total: lo.length, helps: lo.filter((c) => c.helps).length }; }
if (CMP_MAIN.length !== 744 || CMP_OI.length !== 768) throw new Error('comparison count');
for (const R of RES) { R.helps = R.V.m === 0 ? null : helpsMap.get(`${R.V.d}|${R.V.a}|${R.V.m}|${R.V.z}`); R.confluence_pass = R.pass && R.V.m !== 0 && R.helps === true; R.pass_label = !R.pass ? null : R.V.m === 0 ? (R.V.F ? 'OI pass, 80 surviving coins (anchor-only)' : 'anchor-only pass') : R.V.F ? (R.confluence_pass ? 'OI pass, 80 surviving coins (confluence pass)' : 'OI pass, 80 surviving coins') : (R.confluence_pass ? 'confluence pass' : 'pass'); }

// ------------------------------------------------------------------ forward candidates (section 11)
const rankKey = (R) => Math.min(R.cells.HA.t_cl, R.cells.RB.t_cl, R.cells.HB.t_cl);
function pickDistinct(list) { const sorted = list.slice().sort((x, y) => rankKey(y) - rankKey(x) || x.V.idx - y.V.idx); const seen = new Set(), out = []; for (const R of sorted) { const key = `${R.V.F}|${R.V.d}|${R.V.a}|${R.V.m}`; if (seen.has(key)) continue; seen.add(key); out.push(R); if (out.length === 3) break; } return out; }
const tier1 = pickDistinct(RES.filter((R) => R.pass));
const tier2 = tier1.length ? [] : pickDistinct(RES.filter((R) => ['RA', 'HA', 'RB', 'HB'].every((cn) => R.cells[cn].mean_net_015 > 0 && R.cells[cn].t_cl !== null && R.cells[cn].t_cl >= 2) && R.HA_wo3 !== null && R.HA_wo3 > 0 && R.HB_wo3 !== null && R.HB_wo3 > 0 && !R.rare && (R.V.m === 0 || R.helps === true)));

// ------------------------------------------------------------------ N2 null (variants)
log('N2 null');
function sStats(F, get) {
  let S1 = -Infinity, best = null, S2 = 0, S3 = 0, S4 = 0; const vs = VARS.filter((V) => V.F === F); const pv = new Array(vs.length);
  vs.forEach((V, q) => {
    const g = get(V.v); const el = g.ra.n >= 100 && g.ra.Gwk >= 20 && g.ra.Gsym >= 10; pv[q] = el ? g.ra.p : 1;
    if (el && g.ra.t !== null) { if (g.ra.t > S1) { S1 = g.ra.t; best = V.id; } if (g.ra.t >= 2) S2++; }
    const hOk = g.ha.n >= 100 && g.ha.t !== null && g.ha.t >= 2; if (hOk) S3++;
    if (el && g.ra.t !== null && g.ra.t >= 2 && hOk) S4++;
  });
  const b = bhK(pv);
  return { S1: S1 === -Infinity ? null : S1, S2, S3, S4, S5: b.k, bh_k: b.k, best_id: best };
}
const realGet = (v) => { const c = RES[v].cells; return { ra: { n: c.RA.n, t: c.RA.t_cl, p: c.RA.p, Gsym: c.RA.G_sym, Gwk: c.RA.G_wk }, ha: { n: c.HA.n, t: c.HA.t_cl } }; };
const realS = [sStats(0, realGet), sStats(1, realGet)];
const N2 = [];
for (let r = 0; r < NREP; r++) {
  const get = (v) => {
    const rv = r * NV + v; const out = {};
    for (const cell of [0, 1]) {
      const o = rv * 2 + cell, n = NU.n[o]; const wS = new Float64Array(NW), wN = new Int32Array(NW);
      for (let w = 0; w < NW; w++) { const msW = (w + W0) * 604800000 + 345600000; if ((msW < H0 ? 0 : 1) !== cell) continue; wS[w] = NU.wS[rv * NW + w]; wN[w] = NU.wN[rv * NW + w]; }
      const wk = wkSums(wS, wN); const sy = { SS: NU.symSS[o], SN: NU.symSN[o], NN: NU.symNN[o], G: NU.symG[o] }; const sw = { SS: NU.pSS[o], SN: NU.pSN[o], NN: NU.pNN[o], G: NU.pG[o] };
      const tw = twoWay(n, NU.sx[o], sy, wk, sw); let t = null, p = 1; if (n > 0 && Math.min(sy.G, wk.G) >= 2 && tw.t !== null) { t = tw.t; p = pOneSided(t, tw.df); }
      out[cell ? 'ha' : 'ra'] = { n, t, p, Gsym: sy.G, Gwk: wk.G };
    }
    return out;
  };
  N2.push({ M: sStats(0, get), O: sStats(1, get) });
}
const n2Sum = {}; for (const F of ['M', 'O']) { n2Sum[F] = {}; const fi = F === 'M' ? 0 : 1; for (const k of ['S1', 'S2', 'S3', 'S4', 'S5']) { const real = realS[fi][k] === null ? -Infinity : realS[fi][k]; n2Sum[F][k] = nullSummaryArr(N2.map((e) => (e[F][k] === null ? -Infinity : e[F][k])), real); } }

// ------------------------------------------------------------------ outputs
log('writing outputs');
const runSec = (Date.now() - T_START) / 1000;
const AMBIG = [
  'P state (2.1): if UDV_72 or NTI_72 is null the whole state is null (tri-state rule "null = an input is null"), so it neither fires nor allows an onset at the next bar, even if the price condition alone is false.',
  'Block rates at events (section 5) use all main-evaluable anchor events with signal in [a, b-1], whether or not a trade is recorded for a given exit; cells by entry time. W4 rate on OI-evaluable events.',
  'Ladder "useful": the s >= 3 group is taken from the test event set (main-evaluable, trade recorded for that exit), pooled R and pooled H; frequency = number of such events with entry in H / 35.',
  'Ladder confirmed (b): beta_net must be non-null and > 0 in each of RA, HA, RB, HB.',
  'Confluence pass and Tier 2 "adding helps" for family O variants use the main 6a comparison with the same (dir, anchor, mask, exit); 6a defines "adding helps" only for main combinations.',
  'Trades CSV "score": main score s for M variants and s + W4 for O variants, with null blocks counted as 0 (variant convention), so it is defined for non-evaluable events too.',
  'N2 shifted signal arrays cover [a, b] (anchor fires at row b are part of the shifted array, as in the WY null); real trades only from signals in [a, b-1].',
  'Frequency (6c): signals = anchor AND mask blocks (AND W4 for O) with signal in [a, b-1], counted by entry month; distinct symbols per month = symbols with at least one variant trade that month, median over the H months (35), the R months (48) and for O the 22 months 2022-03..2023-12; trades per symbol-year = trades / (rows in [a, b-1] of the family symbols / 8760).',
  'P and B coincidence counted on rows in [a, b-1], same dir and bar, period by entry time ms[i+1].',
  'Liquidity ladder (section 5): per bucket (QV720 at the signal bar) and period R/H: per-level n and mean net_015 plus the clustered slope of net_015 on s.',
  'Delisted group (6b): per variant and cell, n and mean net_015 of the variant trades of the 145 delisted-group symbols.',
  '6a trade-level delta: mean net_015 of the C variant minus mean of the Ref(C) variant (Ref chosen at event level), per cell.',
  'OI ladder non-evaluable count = events of OI symbols with a recorded trade that are not OI-evaluable; main ladder non-evaluable = events with a recorded trade that are not main-evaluable.',
  'Top-50 by RA t_cl: eligible variants with non-null RA t_cl by t_cl descending, then the remaining variants with non-null RA t_cl by t_cl descending; ties canonical index. The same ordering gives the top-20 for the liquidity table.',
  'Score distributions (6c): over evaluable events with signal in [a, b-1] (main: 0..5 on all symbols; O: OI score 0..6 on OI symbols), no trade requirement.',
  'N1 "t null -> -inf": a primary test with null t in R or H gets m_f = -inf; empirical p counts null m_f >= real m_f (so a real -inf gives p = 1).',
  'Block W2 window: rows [i-71, i] must lie in the segment (null if i-71 < s0), j with null v/VMA168 skipped.',
];
const DEVIATIONS = [
  'Plan section 9 says builders may not read wy_A.js. The orchestrating task explicitly allowed builder A to reuse its own earlier analysis/wyckoff/wy_A.js; universe/integrity parsing, base series, the T6aR3/T7R3 code and the exit engine were adapted from it. Builder B code was not read.',
];
const meta = {
  plan: 'PREREGISTRATION_CONFLUENCE.md', builder: X, node: process.version, run_time: new Date().toISOString(), runtime_sec: Math.round(runSec), main_pass_sec: Math.round(passSec), limit: LIMIT || null, null_reps: NREP,
  input_hashes: hashes, integrity: { ...integ, droppedSegments: integ.droppedSegments }, integrity_check: { ok: integrityOk, items: integrityCheck },
  oi_availability: { ...oiAvail, expected: { halfA: 40, halfB: 40, missingHoursTotal: 1660, missingHoursMaxPerSymbol: 41, w4RowsR: 1210955, rowsR: 2189303, w4RowsH: 1960350, rowsH: 2044800, firstW4_BTC: '2020-12-07', firstW4_others: '2022-03-08' } },
  halves: { A: halfA.slice().sort(cmpStr), B: halfB.slice().sort(cmpStr) }, null_shifts: SHIFTS, events_per_family: Object.fromEntries(FAMS.map((FM) => [FM.name, EV[FM.f].n])),
  total_null_trades_N2: totalNullTrades, ambiguities: AMBIG, deviations: DEVIATIONS,
};
{ const fw = oiAvail.firstW4; const others = Object.entries(fw).filter(([s]) => s !== 'BTCUSDT').map(([, d]) => d); meta.oi_availability.firstW4_BTC = fw.BTCUSDT || null; meta.oi_availability.firstW4_others_min = others.length ? others.slice().sort()[0] : null; meta.oi_availability.firstW4_others_max = others.length ? others.slice().sort()[others.length - 1] : null; meta.oi_availability.firstW4_others_count = others.length; }
const cleanCells = (cells) => Object.fromEntries(Object.entries(cells).map(([k, c]) => { const { _sn, _sw, ...rest } = c; return [k, rest]; }));
fs.writeFileSync(path.join(OUTD, `ladder_${X}.json`), JSON.stringify({
  meta,
  primary_tests: PRIM.map((P) => ({ test: P.name, family: FAMS[P.f].name, exit: ZN[P.z], p_R: r8(P.pR), p_H: r8(P.pH), p_test: r8(P.p_test), t_R: r4(P.tR), t_H: r4(P.tH), m_f: r4(finiteOrNull(P.m_real)), holm: P.holm, beta_net_pos_in_RA_HA_RB_HB: P.beta_pos_all4, n1_p: r8(P.n1_p), confirmed: P.confirmed,
    s3: { R: outLevel(P.L._g3R), H: outLevel(P.L._g3H), events_per_month_H: r8(P.L._g3H.n / 35) }, top_ok: P.top_ok, freq_ok: P.freq_ok, useful: P.useful, verdict: P.verdict,
    beta_net: Object.fromEntries(CELLS.map((cn) => [cn, { beta: r10(P.L.cells[cn]._sn.beta), t: r4(P.L.cells[cn]._sn.t) }])), beta_win: Object.fromEntries(CELLS.map((cn) => [cn, { beta: r10(P.L.cells[cn]._sw.beta), t: r4(P.L.cells[cn]._sw.t) }])), win_rate_rises: P.win_rises })),
  Lstar: { real: r4(finiteOrNull(realLstar)), p: r8(sumLstar.p), beyond_chance: sumLstar.p !== null && sumLstar.p <= 0.05 && realLstar >= 2 },
  ladders: LADDERS.map((L) => ({ universe: L.universe, family: L.family, anchor: L.anchor, dir: L.dir, exit: L.exit, cells: cleanCells(L.cells), s3: L.s3, s3_events_per_month_H: L.s3_events_per_month_H })),
  block_rates: BLOCK_RATES, liquidity_ladders: LIQ_LADDERS,
  comparisons_6a: { counts: cmpCounts, main: CMP_MAIN, oi_adds: CMP_OI },
}));
const cellOut = (c) => ({ n: c.n, mean_gross: r8(c.mean_gross), mean_net_015: r8(c.mean_net_015), mean_net_005: r8(c.mean_net_005), mean_net_0: r8(c.mean_net_0), win_rate: r8(c.win_rate), pf: r4(c.pf), avg_hold_h: r4(c.avg_hold_h), delist_n: c.delist_n, delist_mean_net: r8(c.delist_mean_net), n_symbols: c.n_symbols, top5_share: r8(c.top5_share), G_sym: c.G_sym, G_wk: c.G_wk, t_cl: r4(c.t_cl), p: r8(c.p), t_wk: r4(c.t_wk), t_sym: r4(c.t_sym), t_plain: r4(c.t_plain) });
const brief = (R) => ({ id: R.V.id, name: R.V.name, ...Object.fromEntries(['RA', 'HA', 'RB', 'HB'].map((cn) => [cn, { n: R.cells[cn].n, mean: r8(R.cells[cn].mean_net_015), t_cl: r4(R.cells[cn].t_cl), win: r8(R.cells[cn].win_rate) }])), mean_005_RA: r8(R.cells.RA.mean_net_005), mean_0_RA: r8(R.cells.RA.mean_net_0), eligible: R.eligible, bh: R.bh, pass: R.pass, lenient: R.lenient, trades_per_month_H: r8(R.trades_per_month_H), rare: R.rare });
const tOrd = (list) => list.filter((R) => R.cells.RA.t_cl !== null).sort((a, b) => b.cells.RA.t_cl - a.cells.RA.t_cl || a.V.idx - b.V.idx);
const TOP = [...tOrd(RES.filter((R) => R.eligible)), ...tOrd(RES.filter((R) => !R.eligible))];
const top50 = TOP.slice(0, 50), top20 = TOP.slice(0, 20);
const costSens = {}; for (const [k, key] of [['c015', 'mean_net_015'], ['c005', 'mean_net_005'], ['c0', 'mean_net_0']]) for (const F of [0, 1]) costSens[`${F ? 'O' : 'M'}_${k}`] = { positive_in_all_4_cells: RES.filter((R) => R.V.F === F && ['RA', 'HA', 'RB', 'HB'].every((cn) => R.cells[cn][key] > 0)).length, positive_RA: RES.filter((R) => R.V.F === F && R.cells.RA[key] > 0).length };
fs.writeFileSync(path.join(OUTD, `results_${X}.json`), JSON.stringify({
  meta: { builder: X, run_time: meta.run_time, m_per_family: 768, cost_per_side: 0.0015 },
  summary: {
    bh_k: { M: BH[0], O: BH[1] }, eligible: { M: RES.filter((R) => R.V.F === 0 && R.eligible).length, O: RES.filter((R) => R.V.F === 1 && R.eligible).length },
    raw_p05_RA: { M: RES.filter((R) => R.V.F === 0 && R.cells.RA.p < 0.05).length, O: RES.filter((R) => R.V.F === 1 && R.cells.RA.p < 0.05).length },
    pass: RES.filter((R) => R.pass).map((R) => ({ id: R.V.id, label: R.pass_label })), lenient: RES.filter((R) => R.lenient).map((R) => R.V.id), confluence_pass: RES.filter((R) => R.confluence_pass).map((R) => R.V.id),
    top50_by_RA_t_cl: top50.map(brief), reproduction_check: { ok: REPRO.every((q) => q.ok), items: REPRO },
    liquidity: [...new Set([...top20, ...tier1, ...tier2])].map((R) => ({ id: R.V.id, ...Object.fromEntries(Object.entries(R.liq).map(([k, q]) => [k, { n: q.n, mean_net_015: r8(q.mean_net_015) }])) })),
    delisted_group: RES.filter((R) => R.delis.RA.n + R.delis.HA.n + R.delis.RB.n + R.delis.HB.n > 0).length + ' variants with delisted-group trades (per-variant numbers under variants[].delisted)',
    cost_sensitivity: costSens,
    forward_candidates: { tier1: tier1.map((R) => R.V.id), tier2: tier2.map((R) => R.V.id), statement: tier1.length ? 'Tier 1 (PASS)' : tier2.length ? 'Tier 2: кандидат, не PASS' : 'нічого з цього тесту не йде на паперовий тест' },
  },
  variants: RES.map((R) => ({ idx: R.V.idx, id: R.V.id, name: R.V.name, family: R.V.F ? 'O' : 'M', dir: R.V.d ? 'S' : 'L', anchor: R.V.a ? 'B' : 'P', mask: R.V.m, exit: ZN[R.V.z],
    cells: Object.fromEntries(CELLS.map((cn) => [cn, cellOut(R.cells[cn])])), years: Object.fromEntries(Object.entries(R.years).map(([y, q]) => [y, { n: q.n, mean_net_015: r8(q.mean_net_015) }])),
    eligible: R.eligible, bh: R.bh, pass: R.pass, pass_label: R.pass_label, lenient: R.lenient, adding_helps: R.helps, confluence_pass: R.confluence_pass, HA_mean_without_top3: r8(R.HA_wo3), HB_mean_without_top3: r8(R.HB_wo3),
    trades_per_month_H: r8(R.trades_per_month_H), rare: R.rare, very_rare: R.very_rare, delisted: Object.fromEntries(Object.entries(R.delis).map(([k, q]) => [k, { n: q.n, mean_net_015: r8(q.mean_net_015) }])) })),
}));
const nullEntries = N1.map((e, r) => ({ r: e.r, s_r: e.s_r, N1: { m_f: e.m_f.map((x) => r4(finiteOrNull(x))), Lstar: r4(finiteOrNull(e.Lstar)), Lc: e.Lc }, N2: { M: { ...N2[r].M, S1: r4(N2[r].M.S1) }, O: { ...N2[r].O, S1: r4(N2[r].O.S1) } } }));
const fmtSum = (s) => ({ real: Number.isFinite(s.real) ? s.real : null, null_min: finiteOrNull(s.null_min), null_median: finiteOrNull(s.null_median), null_95th: finiteOrNull(s.null_95th), null_max: finiteOrNull(s.null_max), p: r8(s.p) });
fs.writeFileSync(path.join(OUTD, `null_${X}.json`), JSON.stringify({
  meta: { builder: X, reps: NREP, shifts: SHIFTS, seed_rule: 'u_r = mulberry32(20261401 + r)() first draw; s_r = 720 + floor(u_r * 2161)' },
  N1: { real: { m_f: PRIM.map((P) => ({ test: P.name, m_f: r4(finiteOrNull(P.m_real)), p_f: r8(P.n1_p) })), Lstar: r4(finiteOrNull(realLstar)), Lc: realLc },
    summary: { Lstar: fmtSum(sumLstar), Lc: fmtSum(sumLc) }, verdict: sumLstar.p !== null && sumLstar.p <= 0.05 && realLstar >= 2 ? 'confluence beyond chance' : 'confluence not beyond chance' },
  N2: { real: { M: { ...realS[0], S1: r4(realS[0].S1) }, O: { ...realS[1], S1: r4(realS[1].S1) } }, summary: n2Sum,
    verdict: n2Sum.M.S4.p !== null && n2Sum.M.S4.p <= 0.05 && realS[0].S4 > 0 ? 'variants beyond chance' : 'variants not beyond chance' },
  entries: nullEntries,
}, null, 1));
// freq
{
  const symYears = { M: famRows.M.all / 8760, O: famRows.O.all / 8760 };
  const meanMo = (arr, a, b) => { let s = 0; for (let m = a; m <= b; m++) s += arr[m]; return s / (b - a + 1); };
  const medMo = (arr, a, b) => median(Array.from(arr.slice(a, b + 1)));
  const scoreDist = [];
  for (const UN of ['M', 'O']) for (const FM of FAMS) {
    const E = EV[FM.f], sArr = UN === 'M' ? E.s : E.sOI, nL = UN === 'M' ? 6 : 7; const cells = {};
    for (const cn of CELLS) { const cnt = new Array(nL).fill(0); for (let i = 0; i < E.n; i++) if (sArr[i] >= 0 && inCell(E, i, cn) && (UN === 'M' || UNI[E.sym[i]].OI)) cnt[sArr[i]]++; cells[cn] = cnt; }
    scoreDist.push({ universe: UN, family: FM.name, cells });
  }
  fs.writeFileSync(path.join(OUTD, `freq_${X}.json`), JSON.stringify({
    meta: { builder: X, months: '2020-01..2026-11 (83), index 0 = 2020-01', R_months: 48, H_months: 35, O_R_months: '22 (2022-03..2023-12)', last12: '2025-12..2026-11', symbol_years: symYears, rows_signal_region: famRows },
    pb_coincidence: { L: { R: PB[0][0], H: PB[0][1] }, S: { R: PB[1][0], H: PB[1][1] } },
    score_distributions: scoreDist,
    variants: RES.map((R) => ({ id: R.V.id, signals_per_month: Array.from(R.sigM), trades_per_month: Array.from(R.trM),
      mean_trades_per_month: { R: r8(meanMo(R.trM, 0, 47)), R_O_22: R.V.F ? r8(meanMo(R.trM, 26, 47)) : null, H: r8(meanMo(R.trM, 48, 82)), last12: r8(meanMo(R.trM, 71, 82)) },
      mean_signals_per_month: { R: r8(meanMo(R.sigM, 0, 47)), H: r8(meanMo(R.sigM, 48, 82)), last12: r8(meanMo(R.sigM, 71, 82)) },
      median_distinct_symbols_per_month: { R: medMo(R.symM, 0, 47), H: medMo(R.symM, 48, 82), R_O_22: R.V.F ? medMo(R.symM, 26, 47) : null },
      trades_per_symbol_year: r8(R.tr.length / symYears[R.V.F ? 'O' : 'M']), flag: R.very_rare ? 'дуже рідко, практично неторгово' : R.rare ? 'рідко' : null })),
  }));
}
// trades of top-50
{
  const lines = ['id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,score,gross,fund,net_015,net_005,net_0'];
  for (const R of top50) { const E = EV[R.V.f], z = R.V.z; for (const i of R.tr) { const g = E.gr[z][i], fu = E.fu[z][i]; lines.push(`${R.V.id},${UNI[E.sym[i]].sym},${E.seg[i]},${CELLS[E.cell[i]]},${E.sms[i]},${E.ems[i]},${E.ep[i]},${E.xms[z][i]},${E.xp[z][i]},${['sl', 'tp', 'time', 'delist'][E.rs[z][i]]},${R.V.F ? E.sOI0[i] : E.s0[i]},${r8(g)},${r8(fu)},${r8(g - 2 * 0.0015 - fu)},${r8(g - 2 * 0.0005 - fu)},${r8(g - fu)}`); } }
  fs.writeFileSync(path.join(OUTD, `trades_${X}_top.csv.gz`), zlib.gzipSync(Buffer.from(lines.join('\n') + '\n')));
}
// events (anchor, dir, symbol, signal_ms)
{
  const lines = ['anchor,dir,symbol,seg,signal_ms,entry_ms,cell,W1,W2,W3,W4,C1,G1,net_015_Z1,net_015_Z2,net_015_Z3,net_015_Z4,net_015_Z5,net_015_Z6'];
  const tv = (x) => (x < 0 ? 'n' : String(x));
  for (const a of [0, 1]) for (const d of [0, 1]) { const E = EV[d * 2 + a]; for (let i = 0; i < E.n; i++) lines.push(`${a ? 'B' : 'P'},${d ? 'S' : 'L'},${UNI[E.sym[i]].sym},${E.seg[i]},${E.sms[i]},${E.ems[i]},${CELLS[E.cell[i]]},${tv(E.W1[i])},${tv(E.W2[i])},${tv(E.W3[i])},${tv(E.W4[i])},${tv(E.C1[i])},${tv(E.G1[i])},${[0, 1, 2, 3, 4, 5].map((z) => (E.ek[z][i] >= 0 ? r8(E.net[z][i]) : '')).join(',')}`); }
  fs.writeFileSync(path.join(BIG, `events_${X}.csv.gz`), zlib.gzipSync(Buffer.from(lines.join('\n') + '\n')));
}
log('done; runtime', Math.round((Date.now() - T_START) / 1000), 's');
