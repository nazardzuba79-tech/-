'use strict';
// Builder A for PREREGISTRATION_WYCKOFF.md (written from the plan text only).
// Usage: node analysis/wyckoff/wy_A.js exports/big/wyckoff analysis/wyckoff
// Test-only env: WY_LIMIT=<n symbols> (BTCUSDT always loaded as reference), WY_NREP=<null replicates, default 100>.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const T_START = Date.now();
const DATA = path.resolve(process.argv[2] || 'exports/big/wyckoff');
const OUTD = path.resolve(process.argv[3] || 'analysis/wyckoff');
const BIG = path.join(DATA, 'out');
const X = 'A';
const LIMIT = +(process.env.WY_LIMIT || 0);
const NREP = process.env.WY_NREP !== undefined ? +process.env.WY_NREP : 100;
fs.mkdirSync(BIG, { recursive: true });
function log(...a) { console.log(`[${((Date.now() - T_START) / 1000).toFixed(0)}s]`, ...a); }

// ------------------------------------------------------------------ constants
const HOUR = 3600000, END_MS = 1796079600000, R0 = 1577836800000, H0 = 1704067200000, H1 = 1796083200000;
const weekOf = (ms) => Math.floor((ms - 345600000) / 604800000);
const W0 = weekOf(R0), NW = weekOf(H1 - 1) - W0 + 1;
const NS = [72, 168, 336], KS = [8, 12, 17], T3S = [24, 56, 112];
const XS = [0.10, 0.20, 0.30], HS = [72, 168];
const TYPES = [];
for (let d = 0; d < 2; d++) for (let xi = 0; xi < 3; xi++) for (let hi = 0; hi < 2; hi++)
  TYPES.push({ idx: TYPES.length, d, xi, hi, X: XS[xi], H: HS[hi], id: `${d ? 'down' : 'up'}_${Math.round(XS[xi] * 100)}_${HS[hi]}` });
const TRIG = ['T0R1', 'T0R2', 'T0R3', 'T1R1q', 'T1R1a', 'T1R1t', 'T1R2q', 'T1R2a', 'T1R2t', 'T1R3q', 'T1R3a', 'T1R3t',
  'T2a', 'T2b', 'T2c', 'T2d', 'T3a', 'T3b', 'T4pR1', 'T4pR2', 'T4pR3', 'T4nR1', 'T4nR2', 'T4nR3', 'T5aR1', 'T5aR2', 'T5aR3',
  'T5bR1', 'T5bR2', 'T5bR3', 'T6aR1', 'T6aR2', 'T6aR3', 'T6bR1', 'T6bR2', 'T6bR3', 'T7R1', 'T7R2', 'T7R3', 'T8a', 'T8b',
  'T8c', 'T8d', 'T9a', 'T9b', 'T10R1', 'T10R2', 'T10R3', 'T11R1', 'T11R2', 'T11R3', 'T12a', 'T12b', 'T13R1', 'T13R2',
  'T13R3', 'T14R1', 'T14R2', 'T14R3', 'T15R2', 'T15R3', 'T16R2s3', 'T16R2s4', 'T16R3s3', 'T16R3s4'];
if (TRIG.length !== 65) throw new Error('trigger count');
const TI = {}; TRIG.forEach((t, i) => { TI[t] = i; });
const NV = 780, NT = 65;
const vIdx = (d, t, x) => d * 390 + t * 6 + x;
const VARS = [];
for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) for (let x = 0; x < 6; x++)
  VARS.push({ idx: VARS.length + 1, id: `${d ? 'S' : 'L'}_${TRIG[t]}_X${x + 1}`, d, t, x, pattern: t >= 3 });
if (VARS.length !== 780 || VARS.filter((v) => v.pattern).length !== 744) throw new Error('variant count');
// T0 baseline box for section 9
function baseBoxOf(tn) { // T0 box index for section 9: same box for boxed families; T0R2 for T2, T3, T8, T9, T12
  const fam = tn.match(/^T(\d+)/)[1];
  if (['2', '3', '8', '9', '12'].includes(fam)) return 1;
  return +tn.match(/R(\d)/)[1] - 1;
}
const NF = 163, NTEST = 12 * NF;
const FEAT_NAMES = [];
for (let w = 1; w <= 15; w++) for (const N of [72, 168]) FEAT_NAMES.push(`W${String(w).padStart(2, '0')}_${N}`);
FEAT_NAMES.push('G01', 'G02', 'G03');
for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) FEAT_NAMES.push(`OCC_${d ? 'S' : 'L'}_${TRIG[t]}`);
if (FEAT_NAMES.length !== NF) throw new Error('feature count');

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e8) / 1e8);
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);
const lnS = (x) => (x > 0 && Number.isFinite(x) ? Math.log(x) : NaN);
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
function pTwoSided(t, df) { return betai(df / 2, 0.5, df / (df + t * t)); }
function bhK(pv) { // pv: array of p (index = canonical/test order); returns {k, sig: Uint8Array}
  const m = pv.length; const ord = Array.from({ length: m }, (_, i) => i).sort((x, y) => pv[x] - pv[y] || x - y);
  let k = 0; for (let r = 1; r <= m; r++) if (pv[ord[r - 1]] <= 0.05 * r / m) k = r;
  const sig = new Uint8Array(m); for (let r = 0; r < k; r++) sig[ord[r]] = 1; return { k, sig };
}
// two-way clustered variance pieces -> {m, t, Vsym, Vwk, Vsw, V, df, tsym, twk}
function twoWay(n, sum, sy, wk, sw) { // sy/wk/sw = {SS, SN, NN, G}
  const res = { m: n > 0 ? sum / n : null, t: null, df: null, tsym: null, twk: null, Gsym: sy.G, Gwk: wk.G };
  if (n === 0) return res;
  const m = sum / n;
  const VK = (q) => (q.G > 1 ? q.G / (q.G - 1) * (q.SS - 2 * m * q.SN + m * m * q.NN) / (n * n) : NaN);
  const Vs = VK(sy), Vw = VK(wk), Vx = VK(sw);
  if (Vs > 0) res.tsym = m / Math.sqrt(Vs);
  if (Vw > 0) res.twk = m / Math.sqrt(Vw);
  const V = Math.max(Vs, Vw, Vs + Vw - Vx);
  res.V = V; res.df = Math.min(sy.G, wk.G) - 1;
  if (Number.isFinite(V) && V > 0) res.t = m / Math.sqrt(V);
  return res;
}
function median(arr) { if (!arr.length) return null; const s = Float64Array.from(arr).sort(); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function pctNearestRank(arr, p) { if (!arr.length) return null; const s = Float64Array.from(arr).sort(); return s[Math.max(0, Math.ceil(p * s.length) - 1)]; }
class FA { constructor(n = 256) { this.a = new Float64Array(n); this.n = 0; } push(x) { if (this.n === this.a.length) { const b = new Float64Array(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = x; } view() { return this.a.subarray(0, this.n); } }

// ------------------------------------------------------------------ parsing
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function parseK1h(buf) {
  const txt = zlib.gunzipSync(buf).toString('latin1');
  const lines = txt.split('\n');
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

// ------------------------------------------------------------------ pass 0: manifest, universe, segments, integrity
const manPath = path.join(DATA, 'manifest.json');
const manBuf = fs.readFileSync(manPath);
const MAN = JSON.parse(manBuf.toString('utf8'));
const manBy = {}; for (const s of MAN.symbols) manBy[s.symbol] = s;
const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']);
const DROPIDX = new Set(['BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT', 'USDCUSDT']);
const integ = { manifestIncluded: 0, manifestCrypto: 0, manifestTradfi: 0, manifestDelisted: 0 };
for (const s of MAN.symbols) if (s.included === true) { integ.manifestIncluded++; if (s.assetClass === 'crypto') integ.manifestCrypto++; if (s.assetClass === 'tradfi') integ.manifestTradfi++; if (s.delisted === true) integ.manifestDelisted++; }
let cands = MAN.symbols.filter((s) => s.included === true && (s.assetClass === 'crypto' || RELAB.has(s.symbol)) && !DROPIDX.has(s.symbol)).map((s) => s.symbol).sort(cmpStr);
integ.candidates = cands.length;
log('candidates', cands.length);

const excluded = [];
const UNI = []; // universe entries
const droppedSegs = [];
const barChk = { rows: 0, notOnHour: 0, notAscending: 0, nonFinite: 0, highBelow: 0, lowAbove: 0, priceNonPos: 0, negVol: 0, vol0: 0, hEqL: 0, tbGtV: 0 };
const k1hHashes = {}, k1hHashesAllCands = {};
for (const sym of cands) {
  const file = path.join(DATA, 'k1h', sym + '.csv.gz');
  const buf = fs.readFileSync(file); const hsh = sha256(buf); k1hHashesAllCands[sym] = hsh;
  const K = parseK1h(buf);
  for (let i = 0; i < K.n; i++) { barChk.allCandRows = (barChk.allCandRows || 0) + 1; if (K.v[i] === 0) barChk.allCandVol0 = (barChk.allCandVol0 || 0) + 1; if (K.h[i] === K.l[i]) barChk.allCandHeqL = (barChk.allCandHeqL || 0) + 1; }
  const cuts = []; let st = 0;
  for (let i = 1; i < K.n; i++) {
    if (K.ms[i] - K.ms[i - 1] !== HOUR || Math.max(K.o[i] / K.c[i - 1], K.c[i - 1] / K.o[i]) >= 1.5) { cuts.push([st, i - 1]); st = i; }
  }
  cuts.push([st, K.n - 1]);
  const segAll = cuts.map((sb, num) => ({ num, s0: sb[0], b: sb[1], L: sb[1] - sb[0] + 1 }));
  const consider = RELAB.has(sym) ? segAll.slice(0, 1) : segAll;
  const kept = [];
  for (const sg of consider) { if (sg.L >= 4320) kept.push(sg); else droppedSegs.push({ symbol: sym, seg: sg.num, rows: sg.L, firstMs: K.ms[sg.s0] }); }
  if (!kept.length) { excluded.push({ symbol: sym, reason: 'no segment with >= 4320 rows' }); continue; }
  for (const sg of kept) {
    sg.endType = K.ms[sg.b] === END_MS ? 'end_of_data' : 'closed';
    sg.a = sg.s0 + 720;
    for (let i = sg.s0; i <= sg.b; i++) {
      barChk.rows++;
      if (K.ms[i] % HOUR !== 0) barChk.notOnHour++;
      const o = K.o[i], h = K.h[i], l = K.l[i], c = K.c[i], v = K.v[i], tb = K.tb[i];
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
log('universe', UNI.length, 'segments', UNI.reduce((s, u) => s + u.segs.length, 0));
// halves
const uniSyms = UNI.map((u) => u.sym);
const shuf = uniSyms.slice(); { const rng = mulberry32(20261205); for (let k = shuf.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const tmp = shuf[k]; shuf[k] = shuf[j]; shuf[j] = tmp; } }
const halfA = shuf.slice(0, Math.ceil(shuf.length / 2)), halfB = shuf.slice(Math.ceil(shuf.length / 2));
const inA = new Set(halfA);
UNI.forEach((u, i) => { u.idx = i; u.half = inA.has(u.sym) ? 0 : 1; });
const NSYM = UNI.length;
// funding, OI
const fundHashes = {}, oiHashes = {};
const fundChk = { files: 0, rows: 0, notAscending: 0, notOnHour: 0, dupFms: 0 };
const oiChk = { files: 0, rows: 0, notOnHour: 0, notAscending: 0, nonPos: 0 };
for (const u of UNI) {
  const fb = fs.readFileSync(path.join(DATA, 'funding', u.sym + '.csv')); fundHashes[u.sym] = sha256(fb);
  u.F = parseFunding(fb); fundChk.files++; fundChk.rows += u.F.n;
  for (let i = 0; i < u.F.n; i++) { if (u.F.fms[i] % HOUR !== 0) fundChk.notOnHour++; if (i > 0) { if (u.F.fms[i] === u.F.fms[i - 1]) fundChk.dupFms++; else if (!(u.F.fms[i] > u.F.fms[i - 1])) fundChk.notAscending++; } }
  if (fundChk.notAscending) throw new Error('funding not ascending ' + u.sym);
  const of = path.join(DATA, 'oi1h', u.sym + '.csv.gz');
  if (fs.existsSync(of)) {
    const ob = fs.readFileSync(of); oiHashes[u.sym] = sha256(ob); u.OI = parseOI(ob); oiChk.files++; oiChk.rows += u.OI.n;
    for (let i = 0; i < u.OI.n; i++) { if (u.OI.ms[i] % HOUR !== 0) oiChk.notOnHour++; if (i > 0 && !(u.OI.ms[i] > u.OI.ms[i - 1])) oiChk.notAscending++; if (!(u.OI.val[i] > 0)) oiChk.nonPos++; }
  } else u.OI = null;
}
const DELISTED = new Set(UNI.filter((u) => u.man.delisted === true || u.sym === 'ANTUSDT' || u.sym === 'MDTUSDT').map((u) => u.sym));
function folderHash(map) { const names = Object.keys(map).sort(cmpStr); return sha256(Buffer.from(names.map((s) => `${s}:${map[s]}\n`).join(''), 'utf8')); }
function fileNameMap(map, ext) { const o = {}; for (const s of Object.keys(map)) o[s + ext] = map[s]; return o; }
const hashes = {
  manifest: { path: manPath, bytes: manBuf.length, sha256: sha256(manBuf) },
  k1h: folderHash(fileNameMap(k1hHashes, '.csv.gz')),
  k1h_all_candidates_incl_NUUSDT: folderHash(fileNameMap(k1hHashesAllCands, '.csv.gz')),
  oi1h: folderHash(fileNameMap(oiHashes, '.csv.gz')),
  funding: folderHash(fileNameMap(fundHashes, '.csv')),
};
{
  let rows = 0, closed = 0, eod = 0, minM = Infinity, two = 0, aBefore2024 = 0, fb2022 = 0, delTrue = 0;
  for (const u of UNI) {
    if (u.segs.length === 2) two++;
    let aMin = Infinity;
    for (const sg of u.segs) { rows += sg.L; if (sg.endType === 'closed') closed++; else eod++; minM = Math.min(minM, sg.b - sg.a + 1); aMin = Math.min(aMin, u.K.ms[sg.a]); }
    if (aMin < H0) aBefore2024++;
    if (Date.parse(u.man.firstBar) < Date.parse('2022-01-01T00:00:00Z')) fb2022++;
    if (u.man.delisted === true) delTrue++;
  }
  Object.assign(integ, { universe: UNI.length, segments: UNI.reduce((s, u) => s + u.segs.length, 0), droppedSegments: droppedSegs, symbolsWithTwoSegments: UNI.filter((u) => u.segs.length === 2).map((u) => u.sym), nTwo: two, rows, closed, end_of_data: eod, minM, manifestDelistedTrue: delTrue, delistedGroup: DELISTED.size, signalRegionBefore2024: aBefore2024, firstBarBefore2022: fb2022, bars: barChk, funding: fundChk, oi: oiChk, oiSubset: UNI.filter((u) => u.OI).length });
  log('integrity', JSON.stringify({ ...integ, droppedSegments: droppedSegs.length }));
}
// BTC reference
const BTC = UNI.find((u) => u.sym === 'BTCUSDT');
const btcMs0 = BTC.K.ms[0], btcN = BTC.K.n;
function Bclose(ms) { const i = (ms - btcMs0) / HOUR; if (i < 0 || i >= btcN || !Number.isInteger(i) || BTC.K.ms[i] !== ms) return NaN; return BTC.K.c[i]; }

// ------------------------------------------------------------------ helpers
function prefix(x, L) { const P = new Float64Array(L + 1); for (let k = 0; k < L; k++) P[k + 1] = P[k] + x[k]; return P; }
function slideMax(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] <= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
function slideMin(x, N, L) { const out = new Float64Array(L).fill(NaN); const dq = new Int32Array(L); let hd = 0, tl = 0; for (let k = 0; k < L; k++) { while (tl > hd && x[dq[tl - 1]] >= x[k]) tl--; dq[tl++] = k; if (dq[hd] <= k - N) hd++; if (k >= N - 1) out[k] = x[dq[hd]]; } return out; }
// max with NaN skipped; result NaN if window has no finite value or window starts before 0
function slideMaxSkip(x, N, L) { const y = new Float64Array(L); for (let k = 0; k < L; k++) y[k] = Number.isNaN(x[k]) ? -Infinity : x[k]; const m = slideMax(y, N, L); for (let k = 0; k < L; k++) if (m[k] === -Infinity) m[k] = NaN; return m; }

// ------------------------------------------------------------------ per-segment preparation
function prepSeg(U, sg, wantOcc) {
  const K = U.K, s0 = sg.s0, b = sg.b, L = b - s0 + 1;
  const G = { s0, b, L, num: sg.num, closed: sg.endType === 'closed', endType: sg.endType };
  const ms = G.ms = K.ms.subarray(s0, b + 1), o = G.o = K.o.subarray(s0, b + 1), h = G.h = K.h.subarray(s0, b + 1), l = G.l = K.l.subarray(s0, b + 1);
  const c = G.c = K.c.subarray(s0, b + 1), v = G.v = K.v.subarray(s0, b + 1), qv = G.qv = K.qv.subarray(s0, b + 1), tb = K.tb.subarray(s0, b + 1);
  const D = new Float64Array(L), dS = G.dS = new Float64Array(L), Sp = G.Sp = new Float64Array(L), CLV = G.CLV = new Float64Array(L), TR = new Float64Array(L), vTP = new Float64Array(L), up = new Float64Array(L), dn = new Float64Array(L);
  for (let k = 0; k < L; k++) {
    D[k] = 2 * tb[k] - v[k]; dS[k] = v[k] !== 0 ? fin(D[k] / v[k]) : NaN; Sp[k] = h[k] - l[k];
    CLV[k] = h[k] !== l[k] ? (c[k] - l[k]) / (h[k] - l[k]) : NaN;
    const TP = (h[k] + l[k] + c[k]) / 3; vTP[k] = v[k] * TP;
    TR[k] = k === 0 ? h[k] - l[k] : Math.max(h[k] - l[k], Math.abs(h[k] - c[k - 1]), Math.abs(l[k] - c[k - 1]));
    up[k] = c[k] > o[k] ? v[k] : 0; dn[k] = c[k] < o[k] ? v[k] : 0;
  }
  const Pv = G.Pv = prefix(v, L), PD = G.PD = prefix(D, L), PTR = prefix(TR, L), PvTP = G.PvTP = prefix(vTP, L), Pup = G.Pup = prefix(up, L), Pdn = G.Pdn = prefix(dn, L);
  G.Pqv = prefix(qv, L);
  const ATR = G.ATR = new Float64Array(L).fill(NaN), VMA = G.VMA168 = new Float64Array(L).fill(NaN), ATRP = G.ATRP = new Float64Array(L).fill(NaN);
  for (let k = 0; k < L; k++) {
    if (k >= 23) ATR[k] = (PTR[k + 1] - PTR[k - 23]) / 24;
    if (k >= 168) VMA[k] = (Pv[k] - Pv[k - 168]) / 168;
    if (k >= 167) ATRP[k] = ((PTR[k + 1] - PTR[k - 167]) / 168) / c[k];
  }
  // v / VMA168 and EVR
  const VR = G.VR = new Float64Array(L).fill(NaN), EVR = G.EVR = new Float64Array(L).fill(NaN);
  for (let k = 0; k < L; k++) {
    const vm = VMA[k]; if (!(vm > 0)) continue; const r1 = fin(v[k] / vm); VR[k] = r1;
    if (k >= 1) { const a1 = ATR[k - 1]; if (Sp[k] !== 0 && a1 > 0) { const r2 = Sp[k] / a1; EVR[k] = fin(r1 / r2); } }
  }
  // boxes
  G.RH = []; G.RL = []; G.flat = []; G.validP = []; G.VMAp = []; G.NTI = []; G.UDV = []; G.POS = []; G.HL = []; G.LH = []; G.vF = []; G.vL = []; G.minL3 = []; G.maxH3 = []; G.RS = []; G.bret = []; G.dOI = [];
  for (let bi = 0; bi < 3; bi++) {
    const N = NS[bi], KK = KS[bi], T3 = T3S[bi];
    const RH = slideMax(h, N, L), RL = slideMin(l, N, L);
    const flat = new Int8Array(L).fill(-1), validP = new Uint8Array(L), VMAp = new Float64Array(L).fill(NaN);
    const NTI = new Float64Array(L).fill(NaN), UDV = new Float64Array(L).fill(NaN), POS = new Float64Array(L).fill(NaN);
    const HL = new Float64Array(L).fill(NaN), LH = new Float64Array(L).fill(NaN), vF = new Float64Array(L).fill(NaN), vL = new Float64Array(L).fill(NaN);
    const minL3 = slideMin(l, T3, L), maxH3 = slideMax(h, T3, L);
    for (let k = N - 1; k < L; k++) {
      const W = RH[k] - RL[k];
      if (!Number.isNaN(ATR[k])) flat[k] = (W > 0 && W <= KK * ATR[k] && Math.abs(c[k] - o[k - N + 1]) <= 0.25 * W) ? 1 : 0;
      if (k >= N) {
        const Wp = RH[k - 1] - RL[k - 1];
        validP[k] = (Wp > 0 && Wp <= KK * ATR[k - 1]) ? 1 : 0;
        VMAp[k] = (Pv[k] - Pv[k - N]) / N;
      }
      const sv = Pv[k + 1] - Pv[k - N + 1];
      if (sv !== 0) NTI[k] = fin((PD[k + 1] - PD[k - N + 1]) / sv);
      const su = Pup[k + 1] - Pup[k - N + 1], sd = Pdn[k + 1] - Pdn[k - N + 1];
      if (sd !== 0) UDV[k] = fin(su / sd);
      if (sv !== 0 && W !== 0) { const vwap = (PvTP[k + 1] - PvTP[k - N + 1]) / sv; POS[k] = fin((vwap - RL[k]) / W); }
      HL[k] = minL3[k] - minL3[k - N + T3]; LH[k] = maxH3[k] - maxH3[k - N + T3];
      vF[k] = Pv[k - N + T3 + 1] - Pv[k - N + 1]; vL[k] = Pv[k + 1] - Pv[k - T3 + 1];
    }
    G.RH.push(RH); G.RL.push(RL); G.flat.push(flat); G.validP.push(validP); G.VMAp.push(VMAp); G.NTI.push(NTI); G.UDV.push(UDV); G.POS.push(POS);
    G.HL.push(HL); G.LH.push(LH); G.vF.push(vF); G.vL.push(vL); G.minL3.push(minL3); G.maxH3.push(maxH3);
    const bret = new Float64Array(L).fill(NaN), RS = new Float64Array(L).fill(NaN);
    for (let k = N; k < L; k++) { bret[k] = lnS(Bclose(ms[k]) / Bclose(ms[k - N])); if (!U.isBTC) RS[k] = lnS(c[k] / c[k - N]) - bret[k]; }
    G.bret.push(bret); G.RS.push(RS);
  }
  G.minL167 = slideMin(l, 167, L); G.maxH167 = slideMax(h, 167, L);
  // OI*
  const oiAt = new Float64Array(L).fill(NaN);
  if (U.OI) { const OI = U.OI; let j = lowerBound(OI.ms, OI.n, ms[0]); for (let k = 0; k < L; k++) { while (j < OI.n && OI.ms[j] < ms[k]) j++; if (j < OI.n && OI.ms[j] === ms[k]) oiAt[k] = OI.val[j]; } }
  const OIs = G.OIs = new Float64Array(L).fill(NaN); for (let k = 1; k < L; k++) OIs[k] = oiAt[k - 1];
  G.o0 = -1; for (let k = 0; k < L; k++) if (!Number.isNaN(OIs[k])) { G.o0 = k; break; }
  for (let bi = 0; bi < 3; bi++) { const N = NS[bi]; const a = new Float64Array(L).fill(NaN); for (let k = N; k < L; k++) a[k] = fin(OIs[k] / OIs[k - N] - 1); G.dOI.push(a); }
  // funding FUND_168 for every row
  G.F168 = new Float64Array(L).fill(NaN);
  for (let k = 167; k < L; k++) G.F168[k] = fundN(U, G, k, 168);
  // future max/min of closes (window [k+1, k+H])
  G.futMax = []; G.futMin = [];
  for (const H of HS) { const mx = slideMax(c, H, L), mn = slideMin(c, H, L); const fM = new Float64Array(L).fill(NaN), fm = new Float64Array(L).fill(NaN); for (let k = 0; k + H < L; k++) { fM[k] = mx[k + H]; fm[k] = mn[k + H]; } G.futMax.push(fM); G.futMin.push(fm); }
  computeTriggers(U, G);
  // signal lists in [720, L-1]
  G.sig = [[], []];
  for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) { const tr = G.trig[d][t]; let n = 0; for (let k = 720; k < L; k++) if (tr[k]) n++; const s = new Int32Array(n); n = 0; for (let k = 720; k < L; k++) if (tr[k]) s[n++] = k; G.sig[d].push(s); }
  if (wantOcc) {
    G.occP = [[], []];
    for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) { const tr = G.trig[d][t]; const P = new Int32Array(L + 1); for (let k = 0; k < L; k++) P[k + 1] = P[k] + tr[k]; G.occP[d].push(P); }
  }
  return G;
}
// FUND_N at local row k: (sum of rates with fms in (ms+H-N*H, ms+H]) * 8 / N ; null if k-N+1<0 or no rows
function fundN(U, G, k, N) {
  if (k - N + 1 < 0) return NaN;
  const F = U.F; const top = G.ms[k] + HOUR; const lo = upperBound(F.fms, F.n, top - N * HOUR), hi = upperBound(F.fms, F.n, top);
  if (hi <= lo) return NaN;
  let s = 0; for (let j = lo; j < hi; j++) s += F.rate[j];
  return s * 8 / N;
}
function pr90(Q, k) { if (k - 2160 < 0) return NaN; const q = Q[k]; if (Number.isNaN(q)) return NaN; let cnt = 0; for (let j = 1; j <= 90; j++) { const r = Q[k - 24 * j]; if (Number.isNaN(r)) return NaN; if (r < q) cnt++; } return cnt / 90; }
function z90(Q, k) {
  if (k - 2160 < 0) return NaN; const q = Q[k]; if (Number.isNaN(q)) return NaN;
  let s = 0; for (let j = 1; j <= 90; j++) { const r = Q[k - 24 * j]; if (Number.isNaN(r)) return NaN; s += r; }
  const mu = s / 90; let ss = 0; for (let j = 1; j <= 90; j++) { const dd = Q[k - 24 * j] - mu; ss += dd * dd; }
  const sd = Math.sqrt(ss / 89); if (!(sd > 0)) return NaN; return fin((q - mu) / sd);
}
function crAt(G, bi, k) {
  const N = NS[bi]; if (k - 720 < N - 1) return NaN;
  const RW = (j) => (G.RH[bi][j] - G.RL[bi][j]) / G.c[j];
  const refs = new Float64Array(30); for (let m = 1; m <= 30; m++) refs[m - 1] = RW(k - 24 * m);
  refs.sort(); const med = (refs[14] + refs[15]) / 2; if (med === 0) return NaN;
  return fin(RW(k) / med);
}
function vduAt(G, bi, k) { const N = NS[bi]; if (k < N - 1 || k < 23) return NaN; const den = (G.Pv[k + 1] - G.Pv[k - N + 1]) / N; if (den === 0) return NaN; return fin(((G.Pv[k + 1] - G.Pv[k - 23]) / 24) / den); }

// ------------------------------------------------------------------ triggers (section 4)
function computeTriggers(U, G) {
  const L = G.L, o = G.o, h = G.h, l = G.l, c = G.c, v = G.v, ATR = G.ATR, dS = G.dS, Sp = G.Sp, CLV = G.CLV, VMA = G.VMA168, Pv = G.Pv;
  const trig = G.trig = [[], []];
  for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) trig[d].push(new Uint8Array(L));
  const T = (d, name) => trig[d][TI[name]];
  const onset = (out, flat, cond) => { // cond(k): -1 null, 0, 1
    for (let k = 1; k < L; k++) {
      if (flat[k] !== 1) continue; if (cond(k) !== 1) continue;
      const fp = flat[k - 1]; if (fp === -1) continue; const cp = cond(k - 1); if (cp === -1) continue;
      if (fp === 1 && cp === 1) continue; out[k] = 1;
    }
  };
  const one = () => 1;
  const R = ['R1', 'R2', 'R3'];
  // T0
  for (let bi = 0; bi < 3; bi++) { onset(T(0, 'T0' + R[bi]), G.flat[bi], one); T(1, 'T0' + R[bi]).set(T(0, 'T0' + R[bi])); }
  // T1 and core spring / upthrust
  G.coreP = [[], []];
  for (let bi = 0; bi < 3; bi++) {
    const N = NS[bi], RH = G.RH[bi], RL = G.RL[bi], vp = G.validP[bi], VMAp = G.VMAp[bi];
    const Lq = T(0, `T1${R[bi]}q`), La = T(0, `T1${R[bi]}a`), Lt = T(0, `T1${R[bi]}t`), Sq = T(1, `T1${R[bi]}q`), Sa = T(1, `T1${R[bi]}a`), St = T(1, `T1${R[bi]}t`);
    const coreL = new Uint8Array(L), coreS = new Uint8Array(L);
    for (let k = N; k < L; k++) {
      if (!vp[k]) continue; const a1 = ATR[k - 1], rl = RL[k - 1], rh = RH[k - 1], vm = VMAp[k];
      if (l[k] < rl && c[k] > rl && rl - l[k] <= a1) {
        coreL[k] = 1;
        if (v[k] < vm) Lq[k] = 1;
        if (v[k] >= 1.5 * vm && dS[k] >= 0.10) La[k] = 1;
        if (v[k] >= 1.5 * vm && dS[k] <= -0.10) Lt[k] = 1;
      }
      if (h[k] > rh && c[k] < rh && h[k] - rh <= a1) {
        coreS[k] = 1;
        if (v[k] < vm) Sq[k] = 1;
        if (v[k] >= 1.5 * vm && dS[k] <= -0.10) Sa[k] = 1;
        if (v[k] >= 1.5 * vm && dS[k] >= 0.10) St[k] = 1;
      }
    }
    G.coreP[0].push(prefix(coreL, L)); G.coreP[1].push(prefix(coreS, L));
  }
  // T2
  const T2m = [2.5, 2.5, 4, 4], T2d = [0, 1, 0, 1], T2n = ['T2a', 'T2b', 'T2c', 'T2d'];
  for (let k = 168; k < L; k++) {
    const vm = VMA[k]; if (Number.isNaN(vm)) continue; const a1 = ATR[k - 1];
    if (!(Sp[k] >= 1.5 * a1)) continue;
    const lowOk = l[k] <= G.minL167[k - 1] && CLV[k] >= 0.5, highOk = h[k] >= G.maxH167[k - 1] && CLV[k] <= 0.5;
    for (let q = 0; q < 4; q++) {
      if (!(v[k] >= T2m[q] * vm)) continue;
      if (lowOk && (!T2d[q] || dS[k] <= -0.10)) T(0, T2n[q])[k] = 1;
      if (highOk && (!T2d[q] || dS[k] >= 0.10)) T(1, T2n[q])[k] = 1;
    }
  }
  G.T2aP = [prefix(T(0, 'T2a'), L), prefix(T(1, 'T2a'), L)];
  // T3
  for (let d = 0; d < 2; d++) {
    const anc = T(d, 'T2a'), A3 = T(d, 'T3a'), B3 = T(d, 'T3b');
    for (let cc = 0; cc < L; cc++) {
      if (!anc[cc]) continue; const ac = ATR[cc];
      for (let j = cc + 3; j <= cc + 72 && j < L; j++) {
        if (d === 0 ? l[j] <= l[cc] + 0.5 * ac : h[j] >= h[cc] - 0.5 * ac) {
          const ok = d === 0 ? l[j] >= l[cc] - 0.25 * ac : h[j] <= h[cc] + 0.25 * ac;
          if (ok && v[j] <= 0.5 * v[cc]) A3[j] = 1;
          if (ok && v[j] <= 0.33 * v[cc]) B3[j] = 1;
          break;
        }
      }
    }
  }
  // T4p / T4n
  for (let bi = 0; bi < 3; bi++) {
    const NTI = G.NTI[bi], flat = G.flat[bi];
    const hiC = (k) => { const p = pr90(NTI, k); return Number.isNaN(p) ? -1 : (p >= 0.8 ? 1 : 0); };
    const loC = (k) => { const p = pr90(NTI, k); return Number.isNaN(p) ? -1 : (p <= 0.2 ? 1 : 0); };
    onset(T(0, 'T4p' + R[bi]), flat, hiC); onset(T(1, 'T4p' + R[bi]), flat, loC);
    T(0, 'T4n' + R[bi]).set(T(1, 'T4p' + R[bi])); T(1, 'T4n' + R[bi]).set(T(0, 'T4p' + R[bi]));
  }
  // T5 (OI subset)
  if (U.OI) for (let bi = 0; bi < 3; bi++) {
    const NTI = G.NTI[bi], flat = G.flat[bi], dOI = G.dOI[bi];
    const mk = (sgn) => (k) => { const p = pr90(dOI, k); const nt = NTI[k]; if (Number.isNaN(p) || Number.isNaN(nt)) return -1; return (p >= 0.8 && (sgn < 0 ? nt < 0 : nt > 0)) ? 1 : 0; };
    onset(T(0, 'T5a' + R[bi]), flat, mk(-1)); onset(T(1, 'T5a' + R[bi]), flat, mk(+1));
    onset(T(0, 'T5b' + R[bi]), flat, mk(+1)); onset(T(1, 'T5b' + R[bi]), flat, mk(-1));
  }
  // T6a, T6b, T7
  for (let bi = 0; bi < 3; bi++) {
    const N = NS[bi], RH = G.RH[bi], RL = G.RL[bi], vp = G.validP[bi], VMAp = G.VMAp[bi];
    const L6a = T(0, 'T6a' + R[bi]), S6a = T(1, 'T6a' + R[bi]), L6b = T(0, 'T6b' + R[bi]), S6b = T(1, 'T6b' + R[bi]);
    for (let k = N; k < L; k++) {
      if (!vp[k]) continue; const a1 = ATR[k - 1], vm = VMAp[k];
      if (!(Sp[k] >= 1.5 * a1 && v[k] >= 1.5 * vm)) continue;
      const dry = k >= 24 && vm !== 0 ? ((Pv[k] - Pv[k - 24]) / 24) / vm <= 0.7 : false;
      if (c[k] > RH[k - 1] && dS[k] >= 0.10) { L6a[k] = 1; if (dry) L6b[k] = 1; }
      if (c[k] < RL[k - 1] && dS[k] <= -0.10) { S6a[k] = 1; if (dry) S6b[k] = 1; }
    }
    for (let d = 0; d < 2; d++) {
      const anc = d === 0 ? L6a : S6a, out = T(d, 'T7' + R[bi]);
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
  }
  // T8 (box R2)
  {
    const bi = 1, N = NS[bi], RH = G.RH[bi], RL = G.RL[bi], vp = G.validP[bi], EVR = G.EVR;
    const e = [2.5, 2.5, 4, 4], ab = [0, 1, 0, 1], nm = ['T8a', 'T8b', 'T8c', 'T8d'];
    for (let k = N; k < L; k++) {
      if (!vp[k]) continue; const ev = EVR[k]; if (Number.isNaN(ev)) continue; const rh = RH[k - 1], rl = RL[k - 1], wp = rh - rl;
      const lo = l[k] <= rl + 0.25 * wp, hiE = h[k] >= rh - 0.25 * wp;
      for (let q = 0; q < 4; q++) {
        if (!(ev >= e[q])) continue;
        if (lo && (!ab[q] || (dS[k] <= -0.10 && c[k] >= o[k]))) T(0, nm[q])[k] = 1;
        if (hiE && (!ab[q] || (dS[k] >= 0.10 && c[k] <= o[k]))) T(1, nm[q])[k] = 1;
      }
    }
  }
  // T9 Weis waves
  {
    const i0 = 23; let dir = 1, ws = i0, ext = i0; let prevUp = null, prevDn = null;
    const L9a = T(0, 'T9a'), L9b = T(0, 'T9b'), S9a = T(1, 'T9a'), S9b = T(1, 'T9b');
    for (let k = i0 + 1; k < L; k++) {
      const th = ATR[k];
      if (dir === 1) {
        if (c[k] > c[ext]) ext = k;
        else if (c[ext] - c[k] >= th) {
          const vol = Pv[ext + 1] - Pv[ws + 1], trv = Math.abs(c[ext] - c[ws]);
          if (prevUp) { const VRr = prevUp.vol !== 0 ? vol / prevUp.vol : NaN, PRr = prevUp.trv !== 0 ? trv / prevUp.trv : NaN; if (VRr >= 1.3 && PRr <= 0.7) S9a[k] = 1; if (VRr <= 0.6) S9b[k] = 1; }
          prevUp = { vol, trv }; dir = -1; ws = ext; ext = k;
        }
      } else {
        if (c[k] < c[ext]) ext = k;
        else if (c[k] - c[ext] >= th) {
          const vol = Pv[ext + 1] - Pv[ws + 1], trv = Math.abs(c[ext] - c[ws]);
          if (prevDn) { const VRr = prevDn.vol !== 0 ? vol / prevDn.vol : NaN, PRr = prevDn.trv !== 0 ? trv / prevDn.trv : NaN; if (VRr >= 1.3 && PRr <= 0.7) L9a[k] = 1; if (VRr <= 0.6) L9b[k] = 1; }
          prevDn = { vol, trv }; dir = 1; ws = ext; ext = k;
        }
      }
    }
  }
  // T10, T11
  for (let bi = 0; bi < 3; bi++) {
    const flat = G.flat[bi], UDV = G.UDV[bi], POS = G.POS[bi];
    onset(T(0, 'T10' + R[bi]), flat, (k) => (Number.isNaN(UDV[k]) ? -1 : (UDV[k] >= 1.3 ? 1 : 0)));
    onset(T(1, 'T10' + R[bi]), flat, (k) => (Number.isNaN(UDV[k]) ? -1 : (UDV[k] <= 1 / 1.3 ? 1 : 0)));
    onset(T(0, 'T11' + R[bi]), flat, (k) => (Number.isNaN(POS[k]) ? -1 : (POS[k] <= 0.35 ? 1 : 0)));
    onset(T(1, 'T11' + R[bi]), flat, (k) => (Number.isNaN(POS[k]) ? -1 : (POS[k] >= 0.65 ? 1 : 0)));
  }
  // T12 (box R2)
  {
    const flat = G.flat[1], F = G.F168;
    onset(T(0, 'T12a'), flat, (k) => { const z = z90(F, k); return Number.isNaN(z) ? -1 : (z <= -2 ? 1 : 0); });
    onset(T(1, 'T12a'), flat, (k) => { const z = z90(F, k); return Number.isNaN(z) ? -1 : (z >= 2 ? 1 : 0); });
    onset(T(0, 'T12b'), flat, (k) => (Number.isNaN(F[k]) ? -1 : (F[k] <= -0.0001 ? 1 : 0)));
    onset(T(1, 'T12b'), flat, (k) => (Number.isNaN(F[k]) ? -1 : (F[k] >= 0.0003 ? 1 : 0)));
  }
  // T13
  for (let bi = 0; bi < 3; bi++) {
    const N = NS[bi], RH = G.RH[bi], RL = G.RL[bi], vp = G.validP[bi];
    const Lo = T(0, 'T13' + R[bi]), So = T(1, 'T13' + R[bi]);
    for (let k = Math.max(N, 2); k < L; k++) {
      if (!vp[k]) continue; if (!(v[k] <= Math.min(v[k - 1], v[k - 2]))) continue;
      const rh = RH[k - 1], rl = RL[k - 1], wp = rh - rl;
      if ((c[k] < c[k - 1] || l[k] < l[k - 1]) && CLV[k] >= 0.75 && l[k] <= rl + 0.25 * wp) Lo[k] = 1;
      if ((c[k] > c[k - 1] || h[k] > h[k - 1]) && CLV[k] <= 0.25 && h[k] >= rh - 0.25 * wp) So[k] = 1;
    }
  }
  // T14
  for (let bi = 0; bi < 3; bi++) {
    const flat = G.flat[bi], HL = G.HL[bi], LH = G.LH[bi], vF = G.vF[bi], vL = G.vL[bi];
    onset(T(0, 'T14' + R[bi]), flat, (k) => (Number.isNaN(HL[k]) || Number.isNaN(ATR[k]) ? -1 : (HL[k] > 0.5 * ATR[k] && vL[k] < vF[k] ? 1 : 0)));
    onset(T(1, 'T14' + R[bi]), flat, (k) => (Number.isNaN(LH[k]) || Number.isNaN(ATR[k]) ? -1 : (LH[k] < -0.5 * ATR[k] && vL[k] < vF[k] ? 1 : 0)));
  }
  // T15 (R2, R3), not for BTC
  if (!U.isBTC) for (const bi of [1, 2]) {
    const flat = G.flat[bi], RS = G.RS[bi], br = G.bret[bi];
    onset(T(0, 'T15' + R[bi]), flat, (k) => (Number.isNaN(RS[k]) || Number.isNaN(br[k]) ? -1 : (RS[k] > 0 && br[k] < 0 ? 1 : 0)));
    onset(T(1, 'T15' + R[bi]), flat, (k) => (Number.isNaN(RS[k]) || Number.isNaN(br[k]) ? -1 : (RS[k] < 0 && br[k] > 0 ? 1 : 0)));
  }
  // T16
  for (const bi of [1, 2]) {
    const N = NS[bi], flat = G.flat[bi];
    for (let d = 0; d < 2; d++) {
      const cache = new Map();
      const score = (k) => {
        let s = cache.get(k); if (s !== undefined) return s; s = 0;
        if (crAt(G, bi, k) <= 0.6) s++;
        if (vduAt(G, bi, k) <= 0.7) s++;
        if (k - N + 1 >= 0) {
          const P2 = G.T2aP[d]; if (P2[k + 1] - P2[k - N + 1] > 0) s++;
          const PC = G.coreP[d][bi]; if (PC[k + 1] - PC[k - N + 1] > 0) s++;
        }
        if (d === 0 ? (G.HL[bi][k] > 0.5 * ATR[k] && G.vL[bi][k] < G.vF[bi][k]) : (G.LH[bi][k] < -0.5 * ATR[k] && G.vL[bi][k] < G.vF[bi][k])) s++;
        cache.set(k, s); return s;
      };
      for (const th of [3, 4]) onset(T(d, `T16${R[bi]}s${th}`), flat, (k) => (score(k) >= th ? 1 : 0));
    }
  }
}

// ------------------------------------------------------------------ exits (section 5)
function buildLift(x, L, isMin) { const lv = [x]; for (let q = 1; q < 8; q++) { const prev = lv[q - 1], half = 1 << (q - 1), a = new Float64Array(L); for (let k = 0; k < L; k++) { const k2 = k + half; a[k] = k2 < L ? (isMin ? Math.min(prev[k], prev[k2]) : Math.max(prev[k], prev[k2])) : prev[k]; } lv.push(a); } return lv; }
function firstLE(lv, thr, lo, hi) { let pos = lo; for (let q = 7; q >= 0; q--) { const len = 1 << q; if (pos + len - 1 <= hi && lv[q][pos] > thr) pos += len; } return pos <= hi ? pos : -1; }
function firstGE(lv, thr, lo, hi) { let pos = lo; for (let q = 7; q >= 0; q--) { const len = 1 << q; if (pos + len - 1 <= hi && lv[q][pos] < thr) pos += len; } return pos <= hi ? pos : -1; }
const CAPS = [72, 168, 72, 168, 24, 72];
function buildExitTables(U, G) {
  const L = G.L, o = G.o, h = G.h, l = G.l, c = G.c, ms = G.ms, ATR = G.ATR, F = U.F;
  const mnL = buildLift(l, L, true), mxH = buildLift(h, L, false);
  G.tabs = [];
  for (let d = 0; d < 2; d++) for (let x = 0; x < 6; x++) {
    const ek = new Int32Array(L).fill(-1), gross = new Float64Array(L), fund = new Float64Array(L), net = new Float64Array(L), reason = new Uint8Array(L), exitPx = new Float64Array(L);
    const cap = CAPS[x], dirS = d === 0 ? 1 : -1;
    for (let k = 720; k <= L - 2; k++) {
      const E = o[k + 1], atr = ATR[k]; if (Number.isNaN(atr)) continue;
      const hi = Math.min(k + cap, L - 1);
      let j = -1, px = NaN, rs = 0;
      if (x < 4) {
        let stop, take;
        if (d === 0) {
          stop = x === 0 ? E - 2 * atr : x === 1 ? E - 3 * atr : Math.max(G.RL[0][k] - 0.25 * atr, 0.85 * E);
          take = (x === 0 || x === 2) ? E * 1.10 : E * 1.20;
          const j1 = firstLE(mnL, stop, k + 1, hi), j2 = firstGE(mxH, take, k + 1, hi);
          j = j1 < 0 ? j2 : j2 < 0 ? j1 : Math.min(j1, j2);
          if (j >= 0) { if (o[j] <= stop) { px = o[j]; rs = 0; } else if (o[j] >= take) { px = o[j]; rs = 1; } else if (l[j] <= stop) { px = stop; rs = 0; } else { px = take; rs = 1; } }
        } else {
          stop = x === 0 ? E + 2 * atr : x === 1 ? E + 3 * atr : Math.min(G.RH[0][k] + 0.25 * atr, 1.15 * E);
          take = (x === 0 || x === 2) ? E * 0.90 : E * 0.80;
          const j1 = firstGE(mxH, stop, k + 1, hi), j2 = firstLE(mnL, take, k + 1, hi);
          j = j1 < 0 ? j2 : j2 < 0 ? j1 : Math.min(j1, j2);
          if (j >= 0) { if (o[j] >= stop) { px = o[j]; rs = 0; } else if (o[j] <= take) { px = o[j]; rs = 1; } else if (h[j] >= stop) { px = stop; rs = 0; } else { px = take; rs = 1; } }
        }
      }
      if (j < 0) {
        if (k + cap <= L - 1) { j = k + cap; px = c[j]; rs = 2; }
        else if (G.closed) { j = L - 1; px = c[j] * (1 - 0.02 * dirS); rs = 3; }
        else continue; // end_of_data: not recorded
      }
      const g = dirS * (px / E - 1);
      const exitTime = ms[j] + HOUR; const lo = upperBound(F.fms, F.n, ms[k + 1]), hiF = lowerBound(F.fms, F.n, exitTime);
      const fsum = hiF > lo ? F.FP[hiF] - F.FP[lo] : 0;
      const fu = dirS * fsum;
      ek[k] = j; gross[k] = g; fund[k] = fu; net[k] = g - 2 * 0.0015 - fu; reason[k] = rs; exitPx[k] = px;
    }
    G.tabs.push({ ek, gross, fund, net, reason, exitPx });
  }
  // per entry row: week index and period
  G.wk = new Int16Array(L).fill(-1); G.per = new Uint8Array(L);
  for (let k = 0; k <= L - 2; k++) { const em = ms[k + 1]; G.wk[k] = weekOf(em) - W0; G.per[k] = em < H0 ? 0 : 1; }
}

// ------------------------------------------------------------------ Part 1 features at local row k
function features33(U, G, k, out, off) {
  const c = G.c, v = G.v, ATR = G.ATR, Pv = G.Pv, ms = G.ms;
  for (let ni = 0; ni < 2; ni++) {
    const N = NS[ni], bi = ni; const ok = k >= N - 1; const RH = G.RH[bi][k], RL = G.RL[bi][k], W = RH - RL;
    const set = (w, val) => { out[off + (w - 1) * 2 + ni] = Number.isFinite(val) ? val : NaN; };
    set(1, crAt(G, bi, k));
    if (ok) { let m = 0; for (let j = k - N; j >= 0 && m < 720; j--) { const cj = c[j]; if (RL <= cj && cj <= RH) m++; else break; } set(2, (N + m) / 24); } else set(2, NaN);
    set(3, ok && ATR[k] !== 0 ? W / ATR[k] : NaN);
    set(4, vduAt(G, bi, k));
    if (ok) {
      const Sv = Pv[k + 1] - Pv[k - N + 1];
      if (Sv === 0) set(5, NaN); else {
        let Sxv = 0; const st = k - N + 1; for (let x = 0; x < N; x++) Sxv += x * v[st + x];
        const Sx = N * (N - 1) / 2, Sxx = (N - 1) * N * (2 * N - 1) / 6;
        const slope = (N * Sxv - Sx * Sv) / (N * Sxx - Sx * Sx); set(5, slope * N / (Sv / N));
      }
    } else set(5, NaN);
    set(6, G.NTI[bi][k]);
    if (ok) { const su = G.Pup[k + 1] - G.Pup[k - N + 1], sd = G.Pdn[k + 1] - G.Pdn[k - N + 1]; set(7, su !== 0 && sd !== 0 ? lnS(su / sd) : NaN); } else set(7, NaN);
    set(8, G.POS[bi][k]);
    set(9, ok && ATR[k] !== 0 ? G.HL[bi][k] / ATR[k] : NaN);
    set(10, ok && ATR[k] !== 0 ? G.LH[bi][k] / ATR[k] : NaN);
    set(11, k >= N ? lnS(c[k] / c[k - N]) : NaN);
    set(12, U.isBTC ? NaN : G.RS[bi][k]);
    set(13, k >= N ? lnS(G.OIs[k] / G.OIs[k - N]) : NaN);
    set(14, fundN(U, G, k, N));
    if (ok) { let mx = -Infinity; for (let j = k - N + 1; j <= k; j++) { const r = G.VR[j]; if (!Number.isNaN(r) && r > mx) mx = r; } set(15, mx === -Infinity ? NaN : mx); } else set(15, NaN);
  }
  // G01..G03
  if (k >= 23) {
    let mx = -Infinity; for (let j = k - 23; j <= k; j++) { const e = G.EVR[j]; if (!Number.isNaN(e) && e > mx) mx = e; }
    out[off + 30] = mx === -Infinity ? NaN : mx;
    const sv = Pv[k + 1] - Pv[k - 23]; out[off + 31] = sv !== 0 ? fin((G.PD[k + 1] - G.PD[k - 23]) / sv) : NaN;
  } else { out[off + 30] = NaN; out[off + 31] = NaN; }
  if (k >= 719) { const den = (Pv[k + 1] - Pv[k - 719]) / 720; out[off + 32] = den !== 0 ? fin(((Pv[k + 1] - Pv[k - 23]) / 24) / den) : NaN; } else out[off + 32] = NaN;
  // OCC
  for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) {
    let val;
    if (k < 2600) val = NaN;
    else if (t >= 24 && t <= 29 && (!U.OI || G.o0 < 0 || k < G.o0 + 2600)) val = NaN;
    else if ((t === 59 || t === 60) && U.isBTC) val = NaN;
    else { const P = G.occP[d][t]; val = P[k + 1] - P[k - 71] > 0 ? 1 : 0; }
    out[off + 33 + d * NT + t] = val;
  }
}

// ------------------------------------------------------------------ accumulators
// Part 1
const P1 = {};
for (const cs of ['c1', 'c2']) {
  P1[cs] = { n: new Float64Array(NTEST), S: new Float64Array(NTEST), wS: new Float64Array(NTEST * NW), wN: new Int32Array(NTEST * NW), symS: new Float64Array(NTEST * 700), symN: new Int32Array(NTEST * 700), pSS: new Float64Array(NTEST), pSN: new Float64Array(NTEST), pNN: new Float64Array(NTEST), pG: new Int32Array(NTEST), subS: new Float64Array(NTEST * 4), subN: new Float64Array(NTEST * 4) };
}
const medE = [], medC = [], medSym = []; // numeric tests: values per test + per-symbol block starts
const occCnt = new Int32Array(NTEST * 4); // e0,e1,c0,c1 (OCC tests)
const occSym = new Int32Array(NTEST * 700 * 4);
for (let ti = 0; ti < NTEST; ti++) { if (ti % NF < 33) { medE[ti] = new FA(); medC[ti] = new FA(); medSym[ti] = []; } }
const evCount = TYPES.map(() => ({ total: 0, byPeriodHalf: [[0, 0], [0, 0]], unmatchedC1: 0, unmatchedC2: 0, unmatchedC1ByPerDec: Array.from({ length: 2 }, () => new Array(10).fill(0)), unmatchedC2ByPerDec: Array.from({ length: 2 }, () => new Array(10).fill(0)), pool1: [], pool2: [] }));
const evLines = TYPES.map(() => []);
// base rates: per type, period, group
const GROUPS = ['all', 'BTC', 'ETH', 'SOL', 'listed_before_2022', 'listed_2022_or_later', 'delisted', 'half_A', 'half_B'];
const BR = TYPES.map(() => [0, 1].map(() => GROUPS.map(() => ({ events: 0, elig: 0, qual: 0, hit: [], gain: [], dd: [] }))));
const BRdec = TYPES.map(() => [0, 1].map(() => Array.from({ length: 10 }, () => ({ elig: 0, qual: 0 }))));
const BRreg = TYPES.map(() => [0, 1].map(() => Array.from({ length: 3 }, () => ({ elig: 0, qual: 0 }))));
// precision: [d][t][per][half][xh] -> n, q, opp, sQs, sQd, skS, skD
const PREC = new Float64Array(2 * NT * 2 * 2 * 6 * 7);
const precIdx = (d, t, per, half, xh) => ((((d * NT + t) * 2 + per) * 2 + half) * 6 + xh) * 7;
// Part 2 real grid: 4 cells (RA=0, HA=1, RB=2, HB=3)
const RG = { n: new Int32Array(NV * 4), sg: new Float64Array(NV * 4), sf: new Float64Array(NV * 4), sx: new Float64Array(NV * 4), sxx: new Float64Array(NV * 4), win: new Int32Array(NV * 4), pos: new Float64Array(NV * 4), neg: new Float64Array(NV * 4), nneg: new Int32Array(NV * 4), hold: new Float64Array(NV * 4), del: new Int32Array(NV * 4), delSx: new Float64Array(NV * 4),
  symSS: new Float64Array(NV * 4), symSN: new Float64Array(NV * 4), symNN: new Float64Array(NV * 4), symG: new Int32Array(NV * 4), pSS: new Float64Array(NV * 4), pSN: new Float64Array(NV * 4), pNN: new Float64Array(NV * 4), pG: new Int32Array(NV * 4),
  symSum: new Float64Array(NV * 4 * 700), symCnt: new Int32Array(NV * 4 * 700), wS: new Float64Array(NV * 2 * NW), wN: new Int32Array(NV * 2 * NW), liq: new Float64Array(NV * 2 * 3 * 3) };
// Null (half A only, cells RA=0, HA=1)
const NU = NREP > 0 ? { n: new Int32Array(NREP * NV * 2), sx: new Float64Array(NREP * NV * 2), symSS: new Float64Array(NREP * NV * 2), symSN: new Float64Array(NREP * NV * 2), symNN: new Float64Array(NREP * NV * 2), symG: new Int32Array(NREP * NV * 2), pSS: new Float64Array(NREP * NV * 2), pSN: new Float64Array(NREP * NV * 2), pNN: new Float64Array(NREP * NV * 2), pG: new Int32Array(NREP * NV * 2), wS: new Float64Array(NREP * NV * NW), wN: new Int32Array(NREP * NV * NW) } : null;
const SHIFTS = []; for (let r = 1; r <= NREP; r++) { const u = mulberry32(20261209 + r)(); SHIFTS.push(720 + Math.floor(u * 2161)); }
const typeOffset = new Int32Array(12); // running global event index per type
let totalRealTrades = 0, totalNullTrades = 0;

// ------------------------------------------------------------------ per-symbol processing
function drawControls(P, seed) {
  const rng = mulberry32(seed); const chosen = []; const used = new Set(); let draws = 0;
  while (chosen.length < 5 && draws < 1000) { const k = Math.floor(rng() * P.length); draws++; if (!used.has(k)) { used.add(k); chosen.push(P[k]); } }
  for (let k = 0; k < P.length && chosen.length < 5; k++) if (!used.has(k)) { used.add(k); chosen.push(P[k]); }
  return chosen;
}
function processSymbol(U) {
  const segs = U.segs.map((sg) => prepSeg(U, sg, true));
  const si = U.idx, half = U.half;
  // ---------------- deciles and regimes
  for (const G of segs) { G.dec = new Int8Array(G.L).fill(-1); G.reg = new Int8Array(G.L).fill(-1); }
  for (let per = 0; per < 2; per++) {
    const rows = [];
    for (let g = 0; g < segs.length; g++) { const G = segs[g]; for (let k = 720; k < G.L; k++) { const m = G.ms[k]; if ((m < H0 ? 0 : 1) === per) rows.push([G.ATRP[k], m, g, k]); } }
    rows.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const n = rows.length; for (let p = 0; p < n; p++) segs[rows[p][2]].dec[rows[p][3]] = Math.floor(10 * p / n);
  }
  for (const G of segs) for (let k = 720; k < G.L; k++) { const r30 = Bclose(G.ms[k]) / Bclose(G.ms[k] - 720 * HOUR) - 1; if (Number.isNaN(r30)) continue; G.reg[k] = r30 <= -0.10 ? 0 : r30 >= 0.10 ? 2 : 1; }
  const grp = [true, U.sym === 'BTCUSDT', U.sym === 'ETHUSDT', U.sym === 'SOLUSDT', Date.parse(U.man.firstBar) < Date.parse('2022-01-01T00:00:00Z'), !(Date.parse(U.man.firstBar) < Date.parse('2022-01-01T00:00:00Z')), DELISTED.has(U.sym), half === 0, half === 1];
  // ---------------- events and controls per type
  const qSym = TYPES.map(() => [NaN, NaN]); const qDec = TYPES.map(() => [new Float64Array(10).fill(NaN), new Float64Array(10).fill(NaN)]);
  const evs = [];
  const need = new Map(); // global row -> matrix row
  const needRows = [];
  const addNeed = (g, k) => { const key = segs[g].s0 + k; if (!need.has(key)) { need.set(key, needRows.length); needRows.push([g, k]); } return need.get(key); };
  for (const ty of TYPES) {
    const { d, X, H, hi } = ty; const fac = d === 0 ? 1 + X : 1 - X, fu = 1 + X / 2, fd = 1 - X / 2;
    const pool1 = new Map(), pool1b = new Map(), pool2 = new Map(), pool2b = new Map();
    const eligCnt = [0, 0], qualCnt = [0, 0], eligDec = [new Float64Array(10), new Float64Array(10)], qualDec = [new Float64Array(10), new Float64Array(10)];
    const tEvents = [];
    for (let g = 0; g < segs.length; g++) {
      const G = segs[g], c = G.c, fM = G.futMax[hi], fm = G.futMin[hi], last = G.L - 1 - H;
      const qual = (k) => (d === 0 ? fM[k] >= c[k] * fac : fm[k] <= c[k] * fac);
      for (let k = 720; k <= last; k++) {
        const per = G.ms[k] < H0 ? 0 : 1, dec = G.dec[k], reg = G.reg[k]; const q = qual(k);
        eligCnt[per]++; eligDec[per][dec]++; if (q) { qualCnt[per]++; qualDec[per][dec]++; }
        for (let gi = 0; gi < GROUPS.length; gi++) if (grp[gi]) { BR[ty.idx][per][gi].elig++; if (q) BR[ty.idx][per][gi].qual++; }
        BRdec[ty.idx][per][dec].elig++; if (q) BRdec[ty.idx][per][dec].qual++;
        if (reg >= 0) { BRreg[ty.idx][per][reg].elig++; if (q) BRreg[ty.idx][per][reg].qual++; }
        if (reg < 0) continue;
        const gr = G.s0 + k;
        if (fM[k] < c[k] * fu && fm[k] > c[k] * fd) { const key = per * 100 + dec * 3 + reg, kb = per * 100 + dec; if (!pool1.has(key)) pool1.set(key, []); pool1.get(key).push(gr); if (!pool1b.has(kb)) pool1b.set(kb, []); pool1b.get(kb).push(gr); }
        if (!q) { const key = per * 100 + dec * 3 + reg, kb = per * 100 + dec; if (!pool2.has(key)) pool2.set(key, []); pool2.get(key).push(gr); if (!pool2b.has(kb)) pool2b.set(kb, []); pool2b.get(kb).push(gr); }
      }
      let t = 720;
      while (t <= last) {
        if (qual(t)) {
          const thr = c[t] * fac; let p = -1, e = t + 1, best = c[t + 1];
          for (let j = t + 1; j <= t + H; j++) { if (p < 0 && (d === 0 ? c[j] >= thr : c[j] <= thr)) p = j; if (d === 0 ? c[j] > best : c[j] < best) { best = c[j]; e = j; } }
          let ext = c[t]; for (let j = t; j <= p; j++) ext = d === 0 ? Math.min(ext, c[j]) : Math.max(ext, c[j]);
          const dd = d === 0 ? ext / c[t] - 1 : 1 - ext / c[t];
          const gain = d === 0 ? c[e] / c[t] - 1 : 1 - c[e] / c[t];
          tEvents.push({ g, t0: t, p, e, dd, gain });
          t = e + 1;
        } else t++;
      }
    }
    for (let per = 0; per < 2; per++) { qSym[ty.idx][per] = eligCnt[per] > 0 ? qualCnt[per] / eligCnt[per] : NaN; for (let dc = 0; dc < 10; dc++) qDec[ty.idx][per][dc] = eligDec[per][dc] > 0 ? qualDec[per][dc] / eligDec[per][dc] : NaN; }
    // controls
    const ec = evCount[ty.idx];
    for (let qi = 0; qi < tEvents.length; qi++) {
      const ev = tEvents[qi], G = segs[ev.g], k = ev.t0; const q = typeOffset[ty.idx] + qi;
      const per = G.ms[k] < H0 ? 0 : 1, dec = G.dec[k], reg = G.reg[k];
      ev.per = per; ev.dec = dec; ev.reg = reg; ev.ms = G.ms[k];
      ec.total++; ec.byPeriodHalf[per][half]++;
      for (const [cs, pA, pB, seed0] of [['c1', pool1, pool1b, 20261203], ['c2', pool2, pool2b, 20261213]]) {
        let P = reg >= 0 ? (pA.get(per * 100 + dec * 3 + reg) || []) : [];
        if (reg >= 0 && P.length < 5) P = pB.get(per * 100 + dec) || [];
        if (reg < 0 || P.length < 5) { ev[cs] = null; if (cs === 'c1') { ec.unmatchedC1++; ec.unmatchedC1ByPerDec[per][dec]++; } else { ec.unmatchedC2++; ec.unmatchedC2ByPerDec[per][dec]++; } continue; }
        (cs === 'c1' ? ec.pool1 : ec.pool2).push(P.length);
        ev[cs] = drawControls(P, seed0 + 7919 * ty.idx + q);
      }
      // base rates
      for (let gi = 0; gi < GROUPS.length; gi++) if (grp[gi]) { const br = BR[ty.idx][per][gi]; br.events++; br.hit.push(ev.p - ev.t0); br.gain.push(ev.gain); br.dd.push(ev.dd); }
      // needed rows
      ev.row = addNeed(ev.g, k);
      for (const cs of ['c1', 'c2']) if (ev[cs]) ev[cs + 'r'] = ev[cs].map((gr) => { const gg = segs.findIndex((S) => gr >= S.s0 && gr <= S.b); return addNeed(gg, gr - segs[gg].s0); });
      const msOf = (gr) => { const gg = segs.findIndex((S) => gr >= S.s0 && gr <= S.b); return segs[gg].ms[gr - segs[gg].s0]; };
      evLines[ty.idx].push(`${ty.id},${U.sym},${G.num},${G.ms[k]},${G.ms[ev.p]},${G.ms[ev.e]},${G.c[k]},${r8(ev.gain)},${r8(ev.dd)},${per ? 'H' : 'R'},${half ? 'B' : 'A'},${dec},${['down', 'flat', 'up'][reg] || ''},${ev.c1 ? ev.c1.map(msOf).join(';') : ''},${ev.c2 ? ev.c2.map(msOf).join(';') : ''}`);
    }
    typeOffset[ty.idx] += tEvents.length;
    evs.push(tEvents);
  }
  // ---------------- features at needed rows
  const FM = new Float64Array(needRows.length * NF);
  for (let r = 0; r < needRows.length; r++) { const [g, k] = needRows[r]; features33(U, segs[g], k, FM, r * NF); }
  // ---------------- Part 1 accumulation
  for (const ty of TYPES) {
    const tEvents = evs[ty.idx];
    const curW = { c1: new Int32Array(NF).fill(-1), c2: new Int32Array(NF).fill(-1) }, curS = { c1: new Float64Array(NF), c2: new Float64Array(NF) }, curN = { c1: new Int32Array(NF), c2: new Int32Array(NF) };
    for (const ev of tEvents) {
      const w = weekOf(ev.ms) - W0; const re = ev.row * NF;
      for (let f = 0; f < NF; f++) {
        const fe = FM[re + f]; if (Number.isNaN(fe)) continue; const ti = ty.idx * NF + f;
        for (const cs of ['c1', 'c2']) {
          const cr = ev[cs + 'r']; if (!cr) continue;
          let cnt = 0, num = 0; for (let j = 0; j < cr.length; j++) { const fc = FM[cr[j] * NF + f]; if (Number.isNaN(fc)) continue; cnt++; num += fe > fc ? 2 : fe === fc ? 1 : 0; }
          if (cnt === 0) continue;
          const s = num / (2 * cnt) - 0.5; const A = P1[cs];
          A.n[ti]++; A.S[ti] += s; A.wS[ti * NW + w] += s; A.wN[ti * NW + w]++; A.symS[ti * 700 + si] += s; A.symN[ti * 700 + si]++;
          A.subS[ti * 4 + ev.per] += s; A.subN[ti * 4 + ev.per]++; A.subS[ti * 4 + 2 + half] += s; A.subN[ti * 4 + 2 + half]++;
          if (curW[cs][f] !== w) { if (curW[cs][f] >= 0) { const S = curS[cs][f], N = curN[cs][f]; A.pSS[ti] += S * S; A.pSN[ti] += S * N; A.pNN[ti] += N * N; A.pG[ti]++; } curW[cs][f] = w; curS[cs][f] = 0; curN[cs][f] = 0; }
          curS[cs][f] += s; curN[cs][f]++;
          if (cs === 'c1') {
            if (f < 33) {
              const ms = medSym[ti]; if (!ms.length || ms[ms.length - 1][0] !== si) ms.push([si, medE[ti].n, medC[ti].n]);
              medE[ti].push(fe); for (let j = 0; j < cr.length; j++) { const fc = FM[cr[j] * NF + f]; if (!Number.isNaN(fc)) medC[ti].push(fc); }
            } else {
              occCnt[ti * 4 + (fe ? 1 : 0)]++; occSym[(ti * 700 + si) * 4 + (fe ? 1 : 0)]++;
              for (let j = 0; j < cr.length; j++) { const fc = FM[cr[j] * NF + f]; if (Number.isNaN(fc)) continue; occCnt[ti * 4 + 2 + (fc ? 1 : 0)]++; occSym[(ti * 700 + si) * 4 + 2 + (fc ? 1 : 0)]++; }
            }
          }
        }
      }
    }
    for (const cs of ['c1', 'c2']) for (let f = 0; f < NF; f++) if (curW[cs][f] >= 0) { const ti = ty.idx * NF + f, A = P1[cs], S = curS[cs][f], N = curN[cs][f]; A.pSS[ti] += S * S; A.pSN[ti] += S * N; A.pNN[ti] += N * N; A.pG[ti]++; }
  }
  // ---------------- precision table
  for (const G of segs) {
    for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) {
      const sig = G.sig[d][t];
      for (let xh = 0; xh < 6; xh++) {
        const xi = xh >> 1, hi = xh & 1, H = HS[hi], Xv = XS[xi], last = G.L - 1 - H;
        const tyIdx = d * 6 + xi * 2 + hi;
        for (let z = 0; z < sig.length; z++) {
          const k = sig[z]; if (k > last) break;
          const per = G.ms[k] < H0 ? 0 : 1; const o = precIdx(d, t, per, half, xh);
          const qU = G.futMax[hi][k] >= G.c[k] * (1 + Xv), qD = G.futMin[hi][k] <= G.c[k] * (1 - Xv);
          PREC[o]++; if (d === 0 ? qU : qD) PREC[o + 1]++; if (d === 0 ? qD : qU) PREC[o + 2]++;
          const qs = qSym[tyIdx][per]; if (Number.isNaN(qs)) PREC[o + 5]++; else PREC[o + 3] += qs;
          const qd = qDec[tyIdx][per][G.dec[k]]; if (Number.isNaN(qd)) PREC[o + 6]++; else PREC[o + 4] += qd;
        }
      }
    }
  }
  // ---------------- Part 2
  for (const G of segs) { buildExitTables(U, G); G.occP = null; G.futMax = null; G.futMin = null; }
  runReal(U, segs);
  if (NU && half === 0) runNull(U, segs);
}

function runReal(U, segs) {
  const si = U.idx, half = U.half;
  for (let v = 0; v < NV; v++) {
    const V = VARS[v]; let prevExit = -Infinity;
    const cS = [0, 0, 0, 0], cN = [0, 0, 0, 0]; let pw = -1, pS = 0, pN = 0, pc = 0;
    for (const G of segs) {
      const tab = G.tabs[V.d * 6 + V.x], sig = G.sig[V.d][V.t], L = G.L;
      for (let z = 0; z < sig.length; z++) {
        const k = sig[z]; if (k > L - 2) break; const gi = G.s0 + k; if (gi < prevExit) continue;
        const ek = tab.ek[k]; if (ek < 0) break;
        const per = G.per[k], cell = half * 2 + per, w = G.wk[k], o = v * 4 + cell, x = tab.net[k];
        RG.n[o]++; RG.sg[o] += tab.gross[k]; RG.sf[o] += tab.fund[k]; RG.sx[o] += x; RG.sxx[o] += x * x;
        if (x > 0) { RG.win[o]++; RG.pos[o] += x; } else if (x < 0) { RG.nneg[o]++; RG.neg[o] += x; }
        RG.hold[o] += ek - k; if (tab.reason[k] === 3) { RG.del[o]++; RG.delSx[o] += x; }
        RG.wS[(v * 2 + half) * NW + w] += x; RG.wN[(v * 2 + half) * NW + w]++;
        cS[cell] += x; cN[cell]++;
        if (w !== pw) { if (pw >= 0) { const q = v * 4 + pc; RG.pSS[q] += pS * pS; RG.pSN[q] += pS * pN; RG.pNN[q] += pN * pN; RG.pG[q]++; } pw = w; pS = 0; pN = 0; pc = cell; }
        pS += x; pN++;
        const qv = (G.Pqv[k + 1] - G.Pqv[k - 719]) / 720; const bk = qv < 200000 ? 0 : qv < 2000000 ? 1 : 2; const lo = ((v * 2 + per) * 3 + bk) * 3; RG.liq[lo]++; RG.liq[lo + 1] += x; RG.liq[lo + 2] += x * x;
        totalRealTrades++;
        prevExit = G.s0 + ek;
      }
    }
    if (pw >= 0) { const q = v * 4 + pc; RG.pSS[q] += pS * pS; RG.pSN[q] += pS * pN; RG.pNN[q] += pN * pN; RG.pG[q]++; }
    for (let cell = 0; cell < 4; cell++) if (cN[cell] > 0) { const o = v * 4 + cell; RG.symSS[o] += cS[cell] * cS[cell]; RG.symSN[o] += cS[cell] * cN[cell]; RG.symNN[o] += cN[cell] * cN[cell]; RG.symG[o]++; RG.symSum[o * 700 + si] = cS[cell]; RG.symCnt[o * 700 + si] = cN[cell]; }
  }
}
function runNull(U, segs) {
  const cS = [0, 0], cN = [0, 0];
  for (let r = 0; r < NREP; r++) {
    const s = SHIFTS[r];
    const splits = segs.map((G) => { const M = G.L - 720; const thr = 720 + M - s; return G.sig.map((arr) => arr.map((sig) => lowerBound(sig, sig.length, thr))); });
    for (let d = 0; d < 2; d++) for (let t = 3; t < NT; t++) for (let x = 0; x < 6; x++) {
      const v = vIdx(d, t, x), rv = r * NV + v; let prevExit = -Infinity;
      cS[0] = cS[1] = 0; cN[0] = cN[1] = 0; let pw = -1, pS = 0, pN = 0, pc = 0;
      for (let g = 0; g < segs.length; g++) {
        const G = segs[g], tab = G.tabs[d * 6 + x], sig = G.sig[d][t], L = G.L, M = L - 720, sp = splits[g][d][t], ek = tab.ek, net = tab.net, s0 = G.s0;
        const nS = sig.length;
        for (let z = 0; z < nS; z++) {
          const idx = z + sp < nS ? z + sp : z + sp - nS;
          const k = z + sp < nS ? sig[idx] + s - M : sig[idx] + s;
          if (k > L - 2) continue; if (s0 + k < prevExit) continue;
          const e = ek[k]; if (e < 0) break;
          const xx = net[k], cell = G.per[k], w = G.wk[k];
          NU.wS[rv * NW + w] += xx; NU.wN[rv * NW + w]++;
          cS[cell] += xx; cN[cell]++;
          if (w !== pw) { if (pw >= 0) { const q = rv * 2 + pc; NU.pSS[q] += pS * pS; NU.pSN[q] += pS * pN; NU.pNN[q] += pN * pN; NU.pG[q]++; } pw = w; pS = 0; pN = 0; pc = cell; }
          pS += xx; pN++;
          totalNullTrades++;
          prevExit = s0 + e;
        }
      }
      if (pw >= 0) { const q = rv * 2 + pc; NU.pSS[q] += pS * pS; NU.pSN[q] += pS * pN; NU.pNN[q] += pN * pN; NU.pG[q]++; }
      for (let cell = 0; cell < 2; cell++) if (cN[cell] > 0) { const o = rv * 2 + cell; NU.n[o] += cN[cell]; NU.sx[o] += cS[cell]; NU.symSS[o] += cS[cell] * cS[cell]; NU.symSN[o] += cS[cell] * cN[cell]; NU.symNN[o] += cN[cell] * cN[cell]; NU.symG[o]++; }
    }
  }
}

// ------------------------------------------------------------------ main pass
const RUN = LIMIT ? UNI.slice(0, LIMIT) : UNI;
UNI.forEach((u) => { u.isBTC = u.sym === 'BTCUSDT'; });
// self-test: no look-ahead. Recompute triggers / features on history truncated at row m; every value at k <= m must match.
if (process.env.WY_SELFTEST) {
  const syms = process.env.WY_SELFTEST.split(',');
  for (const sym of syms) {
    const U = UNI.find((u) => u.sym === sym); const sg = U.segs[U.segs.length - 1];
    const full = prepSeg(U, sg, true); buildExitTables(U, full);
    let bad = 0, checked = 0;
    for (const frac of [0.3, 0.55, 0.8]) {
      const m = Math.floor(sg.L * frac);
      const tr = prepSeg(U, { ...sg, b: sg.s0 + m, endType: 'end_of_data' }, true);
      for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) for (let k = 0; k <= m; k++) { checked++; if (full.trig[d][t][k] !== tr.trig[d][t][k]) { if (bad < 10) console.log('LOOKAHEAD trig', sym, d, TRIG[t], k, m); bad++; } }
      const o1 = new Float64Array(NF), o2 = new Float64Array(NF);
      for (let k = 2700; k <= m; k += 97) { features33(U, full, k, o1, 0); features33(U, tr, k, o2, 0); for (let f = 0; f < NF; f++) { checked++; if (!(o1[f] === o2[f] || (Number.isNaN(o1[f]) && Number.isNaN(o2[f])))) { if (bad < 20) console.log('LOOKAHEAD feat', sym, FEAT_NAMES[f], k, o1[f], o2[f]); bad++; } } }
    }
    // exit sanity: recompute some exits by brute force
    let ebad = 0;
    for (let k = 720; k <= full.L - 2; k += 53) for (let d = 0; d < 2; d++) for (let x = 0; x < 4; x++) {
      const E = full.o[k + 1], atr = full.ATR[k], dirS = d ? -1 : 1, cap = CAPS[x];
      let stop, take; if (d === 0) { stop = x === 0 ? E - 2 * atr : x === 1 ? E - 3 * atr : Math.max(full.RL[0][k] - 0.25 * atr, 0.85 * E); take = x % 2 === 0 ? E * 1.10 : E * 1.20; } else { stop = x === 0 ? E + 2 * atr : x === 1 ? E + 3 * atr : Math.min(full.RH[0][k] + 0.25 * atr, 1.15 * E); take = x % 2 === 0 ? E * 0.90 : E * 0.80; }
      let j = -1, px;
      for (let q = k + 1; q <= Math.min(k + cap, full.L - 1); q++) {
        const o = full.o[q], h = full.h[q], l = full.l[q];
        if (d === 0) { if (o <= stop) { px = o; j = q; break; } if (o >= take) { px = o; j = q; break; } if (l <= stop) { px = stop; j = q; break; } if (h >= take) { px = take; j = q; break; } }
        else { if (o >= stop) { px = o; j = q; break; } if (o <= take) { px = o; j = q; break; } if (h >= stop) { px = stop; j = q; break; } if (l <= take) { px = take; j = q; break; } }
      }
      if (j < 0 && k + cap <= full.L - 1) { j = k + cap; px = full.c[j]; }
      const tab = full.tabs[d * 6 + x];
      if (j < 0) { if (tab.ek[k] !== -1 && !full.closed) ebad++; continue; }
      if (tab.ek[k] !== j || Math.abs(tab.gross[k] - dirS * (px / E - 1)) > 1e-12) { if (ebad < 5) console.log('EXIT mismatch', sym, k, d, x, tab.ek[k], j); ebad++; }
    }
    console.log(`selftest ${sym}: checked ${checked}, look-ahead mismatches ${bad}, exit mismatches ${ebad}; signals per (d,t):`, full.sig.map((a) => a.map((s) => s.length).join(' ')).join(' | '));
  }
  process.exit(0);
}
let tPass = Date.now();
for (let i = 0; i < RUN.length; i++) {
  const U = RUN[i];
  processSymbol(U);
  if (i % 25 === 0 || i === RUN.length - 1) log(`symbol ${i + 1}/${RUN.length} ${U.sym} rows ${U.segs.reduce((s, g) => s + g.L, 0)} realTrades ${totalRealTrades} nullTrades ${totalNullTrades} rss ${(process.memoryUsage().rss / 1e9).toFixed(2)}GB`);
}
const passSec = (Date.now() - tPass) / 1000;
log('main pass done', passSec.toFixed(0), 's');

// ------------------------------------------------------------------ Part 1 statistics
function wkSums(wS, wN, base) { let SS = 0, SN = 0, NN = 0, G = 0; for (let w = 0; w < NW; w++) { const n = wN[base + w]; if (!n) continue; const S = wS[base + w]; SS += S * S; SN += S * n; NN += n * n; G++; } return { SS, SN, NN, G }; }
function symSums(symS, symN, base) { let SS = 0, SN = 0, NN = 0, G = 0; for (let s = 0; s < NSYM; s++) { const n = symN[base + s]; if (!n) continue; const S = symS[base + s]; SS += S * S; SN += S * n; NN += n * n; G++; } return { SS, SN, NN, G }; }
function weightedOrderStat(sortedV, sortedSym, wts, pos) { let acc = 0; for (let i = 0; i < sortedV.length; i++) { acc += wts[sortedSym[i]]; if (acc > pos) return sortedV[i]; } return NaN; }
const tests = [];
const pvals = new Float64Array(NTEST);
for (let ti = 0; ti < NTEST; ti++) {
  const ty = TYPES[Math.floor(ti / NF)], f = ti % NF; const A = P1.c1, B2 = P1.c2;
  const n = A.n[ti];
  const sy = symSums(A.symS, A.symN, ti * 700), wk = wkSums(A.wS, A.wN, ti * NW), sw = { SS: A.pSS[ti], SN: A.pSN[ti], NN: A.pNN[ti], G: A.pG[ti] };
  const tw = twoWay(n, A.S[ti], sy, wk, sw);
  let t = null, p = 1, flagged = false;
  if (n > 0 && Math.min(sy.G, wk.G) >= 10 && tw.t !== null) { t = tw.t; p = pTwoSided(t, tw.df); } else flagged = n > 0;
  pvals[ti] = p;
  const sy2 = symSums(B2.symS, B2.symN, ti * 700), wk2 = wkSums(B2.wS, B2.wN, ti * NW), sw2 = { SS: B2.pSS[ti], SN: B2.pSN[ti], NN: B2.pNN[ti], G: B2.pG[ti] };
  const tw2 = twoWay(B2.n[ti], B2.S[ti], sy2, wk2, sw2);
  const sub = (k) => (A.subN[ti * 4 + k] > 0 ? 0.5 + A.subS[ti * 4 + k] / A.subN[ti * 4 + k] : null);
  // median difference
  let mdiff = null;
  if (n > 0) {
    if (f < 33) { mdiff = median(medE[ti].view()) - median(medC[ti].view()); }
    else { const e0 = occCnt[ti * 4], e1 = occCnt[ti * 4 + 1], c0 = occCnt[ti * 4 + 2], c1 = occCnt[ti * 4 + 3]; const md = (z, o) => { const W = z + o; const at = (q) => (q < z ? 0 : 1); return W % 2 ? at((W - 1) / 2) : (at(W / 2 - 1) + at(W / 2)) / 2; }; mdiff = md(e0, e1) - md(c0, c1); }
  }
  // bootstrap AUC CI by symbols
  let ci = null;
  if (n > 0) {
    const used = []; for (let s = 0; s < NSYM; s++) if (A.symN[ti * 700 + s] > 0) used.push(s);
    const rng = mulberry32(20261207 + ti); const vals = new Float64Array(1000); const Gs = used.length;
    for (let bb = 0; bb < 1000; bb++) { let S = 0, N = 0; for (let q = 0; q < Gs; q++) { const s = used[Math.floor(rng() * Gs)]; S += A.symS[ti * 700 + s]; N += A.symN[ti * 700 + s]; } vals[bb] = 0.5 + S / N; }
    vals.sort(); ci = [vals[25], vals[974]];
  }
  tests.push({ ti, type: ty.id, feature: FEAT_NAMES[f], n_events: n, G_sym: sy.G, G_wk: wk.G, G_sw: sw.G, auc: n > 0 ? 0.5 + A.S[ti] / n : null, auc_ci: ci, t, p, flagged, t_sym: tw.tsym, t_wk: tw.twk, median_diff: mdiff, auc_R: sub(0), auc_H: sub(1), auc_A: sub(2), auc_B: sub(3), auc_c2: B2.n[ti] > 0 ? 0.5 + B2.S[ti] / B2.n[ti] : null, t_c2: tw2.t, n_c2: B2.n[ti] });
}
const bh1 = bhK(Array.from(pvals));
for (const T of tests) {
  T.bh = !!bh1.sig[T.ti];
  const dlt = T.auc === null ? 0 : T.auc - 0.5; const sg = Math.sign(dlt);
  T.robust = T.bh && Math.abs(dlt) >= 0.05 && [T.auc_R, T.auc_H, T.auc_A, T.auc_B].every((a) => a !== null && Math.sign(a - 0.5) === sg) && T.auc_c2 !== null && Math.sign(T.auc_c2 - 0.5) === sg && sg !== 0;
}
// top-100 by |AUC-0.5| with median-difference CIs (same bootstrap draws)
const top100 = tests.filter((T) => T.auc !== null).sort((a, b) => Math.abs(b.auc - 0.5) - Math.abs(a.auc - 0.5) || a.ti - b.ti).slice(0, 100);
for (const T of top100) {
  const ti = T.ti, f = ti % NF, A = P1.c1;
  const used = []; for (let s = 0; s < NSYM; s++) if (A.symN[ti * 700 + s] > 0) used.push(s);
  const rng = mulberry32(20261207 + ti); const Gs = used.length; const md = new Float64Array(1000);
  let eV, eS, cV, cS2;
  if (f < 33) {
    const blocks = medSym[ti]; const E = medE[ti].view(), C = medC[ti].view();
    const symE = new Int32Array(E.length), symC = new Int32Array(C.length);
    for (let bI = 0; bI < blocks.length; bI++) { const [s, e0, c0] = blocks[bI]; const e1 = bI + 1 < blocks.length ? blocks[bI + 1][1] : E.length, c1 = bI + 1 < blocks.length ? blocks[bI + 1][2] : C.length; symE.fill(s, e0, e1); symC.fill(s, c0, c1); }
    const ordE = Array.from({ length: E.length }, (_, i) => i).sort((a, b) => E[a] - E[b]); const ordC = Array.from({ length: C.length }, (_, i) => i).sort((a, b) => C[a] - C[b]);
    eV = Float64Array.from(ordE, (i) => E[i]); eS = Int32Array.from(ordE, (i) => symE[i]); cV = Float64Array.from(ordC, (i) => C[i]); cS2 = Int32Array.from(ordC, (i) => symC[i]);
  }
  for (let bb = 0; bb < 1000; bb++) {
    const wts = new Float64Array(700); for (let q = 0; q < Gs; q++) wts[used[Math.floor(rng() * Gs)]]++;
    if (f < 33) {
      let WE = 0, WC = 0; for (const s of used) { if (!wts[s]) continue; WE += wts[s] * A.symN[ti * 700 + s]; }
      // event value counts per symbol = symN (one value per used event); control counts from blocks
      const blocks = medSym[ti]; WC = 0; const Cn = medC[ti].n; for (let bI = 0; bI < blocks.length; bI++) { const s = blocks[bI][0]; const c1 = bI + 1 < blocks.length ? blocks[bI + 1][2] : Cn; WC += wts[s] * (c1 - blocks[bI][2]); }
      const medW = (vv, ss, W) => (W % 2 ? weightedOrderStat(vv, ss, wts, (W - 1) / 2) : (weightedOrderStat(vv, ss, wts, W / 2 - 1) + weightedOrderStat(vv, ss, wts, W / 2)) / 2);
      md[bb] = medW(eV, eS, WE) - medW(cV, cS2, WC);
    } else {
      let e0 = 0, e1 = 0, c0 = 0, c1 = 0; for (const s of used) { const w = wts[s]; if (!w) continue; const o = (ti * 700 + s) * 4; e0 += w * occSym[o]; e1 += w * occSym[o + 1]; c0 += w * occSym[o + 2]; c1 += w * occSym[o + 3]; }
      const mdn = (z, o) => { const W = z + o; const at = (q) => (q < z ? 0 : 1); return W % 2 ? at((W - 1) / 2) : (at(W / 2 - 1) + at(W / 2)) / 2; };
      md[bb] = mdn(e0, e1) - mdn(c0, c1);
    }
  }
  md.sort(); T.median_diff_ci = [md[25], md[974]];
}
log('part 1 stats done; BH k', bh1.k, 'robust', tests.filter((T) => T.robust).length);

// ------------------------------------------------------------------ Part 2 statistics
const CELLS = ['RA', 'HA', 'RB', 'HB', 'R', 'H'];
function cellStats(v, cname) {
  const comps = cname === 'R' ? [0, 2] : cname === 'H' ? [1, 3] : [CELLS.indexOf(cname)];
  let n = 0, sg = 0, sf = 0, sx = 0, sxx = 0, win = 0, pos = 0, neg = 0, nneg = 0, hold = 0, del = 0, delSx = 0, symG = 0;
  const sy = { SS: 0, SN: 0, NN: 0, G: 0 }, sw = { SS: 0, SN: 0, NN: 0, G: 0 };
  const symMap = [];
  for (const cc of comps) {
    const o = v * 4 + cc; n += RG.n[o]; sg += RG.sg[o]; sf += RG.sf[o]; sx += RG.sx[o]; sxx += RG.sxx[o]; win += RG.win[o]; pos += RG.pos[o]; neg += RG.neg[o]; nneg += RG.nneg[o]; hold += RG.hold[o]; del += RG.del[o]; delSx += RG.delSx[o];
    sy.SS += RG.symSS[o]; sy.SN += RG.symSN[o]; sy.NN += RG.symNN[o]; sy.G += RG.symG[o]; sw.SS += RG.pSS[o]; sw.SN += RG.pSN[o]; sw.NN += RG.pNN[o]; sw.G += RG.pG[o];
    for (let s = 0; s < NSYM; s++) if (RG.symCnt[o * 700 + s]) symMap.push([s, RG.symSum[o * 700 + s], RG.symCnt[o * 700 + s]]);
  }
  // weeks: combine halves
  const per = cname === 'R' || cname === 'RA' || cname === 'RB' ? 0 : 1;
  const halves = cname === 'R' || cname === 'H' ? [0, 1] : [cname.endsWith('A') ? 0 : 1];
  const wS = new Float64Array(NW), wN = new Int32Array(NW);
  for (const hf of halves) for (let w = 0; w < NW; w++) { const msW = (w + W0) * 604800000 + 345600000; const pw = msW < H0 ? 0 : 1; if (pw !== per) continue; wS[w] += RG.wS[(v * 2 + hf) * NW + w]; wN[w] += RG.wN[(v * 2 + hf) * NW + w]; }
  const wk = wkSums(wS, wN, 0);
  const res = { n, mean_gross: null, mean_net_015: null, mean_net_005: null, mean_net_0: null, win_rate: null, pf: null, avg_hold_h: null, delist_n: del, delist_mean_net: del ? delSx / del : null, n_symbols: sy.G, top5_share: null, G_sym: sy.G, G_wk: wk.G, t_cl: null, p: 1, t_wk: null, t_sym: null, t_plain: null };
  res._wS = wS; res._wN = wN; res._sym = symMap; res._sx = sx;
  if (n === 0) return res;
  const m = sx / n;
  res.mean_gross = sg / n; res.mean_net_015 = m; res.mean_net_005 = sg / n - 2 * 0.0005 - sf / n; res.mean_net_0 = sg / n - sf / n;
  res.win_rate = win / n; res.pf = nneg > 0 ? pos / Math.abs(neg) : null; res.avg_hold_h = hold / n;
  const sorted = symMap.slice().sort((a, b) => b[1] - a[1] || a[0] - b[0]); let t5 = 0; for (let i = 0; i < Math.min(5, sorted.length); i++) t5 += sorted[i][1]; res.top5_share = sx !== 0 ? t5 / sx : null;
  const tw = twoWay(n, sx, sy, wk, sw); res.t_wk = tw.twk; res.t_sym = tw.tsym;
  if (Math.min(sy.G, wk.G) >= 2 && tw.t !== null) { res.t_cl = tw.t; res.p = pOneSided(tw.t, tw.df); }
  if (n >= 2) { const sd = Math.sqrt((sxx - n * m * m) / (n - 1)); if (sd > 0) res.t_plain = m / (sd / Math.sqrt(n)); }
  res._sorted = sorted;
  return res;
}
const results = VARS.map((V) => { const cs = {}; for (const c of CELLS) cs[c] = cellStats(V.idx - 1, c); return { ...V, cells: cs }; });
for (const R of results) { const ra = R.cells.RA; R.eligible = ra.n >= 100 && ra.G_wk >= 20 && ra.G_sym >= 10; R.pRA = R.eligible ? ra.p : 1; }
const bh2 = bhK(results.map((R) => R.pRA));
results.forEach((R, i) => { R.bh = !!bh2.sig[i]; });
const eligSorted = results.filter((R) => R.eligible && R.cells.RA.t_cl !== null && R.cells.RA.t_cl > 0).sort((a, b) => b.cells.RA.t_cl - a.cells.RA.t_cl || a.idx - b.idx);
const holdSet = new Set(eligSorted.slice(0, 20).map((R) => R.idx)); for (const R of results) if (R.bh) holdSet.add(R.idx);
for (const R of results) {
  const c = R.cells; R.in_holdout_set = holdSet.has(R.idx);
  let dOk = false;
  if (c.HA.n > 0) { const top3 = c.HA._sorted ? c.HA._sorted.slice(0, 3) : []; let s = c.HA._sx, n = c.HA.n; for (const q of top3) { s -= q[1]; n -= q[2]; } dOk = n > 0 && s / n > 0; R.HA_mean_without_top3 = n > 0 ? s / n : null; }
  R.pass = R.bh && c.RA.mean_net_015 > 0 && c.HA.n >= 100 && c.HA.mean_net_015 > 0 && c.HA.t_cl !== null && c.HA.t_cl >= 2 && c.RB.n >= 50 && c.RB.mean_net_015 > 0 && c.HB.n >= 100 && c.HB.mean_net_015 > 0 && c.HB.t_cl !== null && c.HB.t_cl >= 2 && dOk;
  R.range_only_pass = R.pass && !R.pattern;
  R.lenient = c.RA.n >= 100 && c.RA.t_cl !== null && c.RA.t_cl >= 2 && c.HA.n >= 50 && c.HA.mean_net_015 > 0 && c.HA.t_cl !== null && c.HA.t_cl >= 1.5 && c.HB.n >= 50 && c.HB.mean_net_015 > 0;
}
// bootstrap CIs for holdout-set variants
for (const R of results) if (R.in_holdout_set) {
  R.boot = {};
  for (const cn of ['RA', 'HA', 'RB', 'HB']) {
    const c = R.cells[cn]; const wl = []; for (let w = 0; w < NW; w++) if (c._wN[w]) wl.push(w);
    if (!wl.length) { R.boot[cn] = null; continue; }
    const rng = mulberry32(20261211 + R.idx); const vals = new Float64Array(2000); const Gw = wl.length;
    for (let bb = 0; bb < 2000; bb++) { let S = 0, N = 0; for (let q = 0; q < Gw; q++) { const w = wl[Math.floor(rng() * Gw)]; S += c._wS[w]; N += c._wN[w]; } vals[bb] = S / N; }
    vals.sort(); R.boot[cn] = [r8(vals[49]), r8(vals[1949])];
  }
}
// null statistics
function sStats(get) { // get(v) -> {ra:{n,t,Gsym,Gwk}, ha:{n,t}, p}
  let S1 = -Infinity, best = null, S2 = 0, S3 = 0, S4 = 0; const pv = new Array(NV);
  for (let v = 0; v < NV; v++) {
    const g = get(v); const el = g.ra.n >= 100 && g.ra.Gwk >= 20 && g.ra.Gsym >= 10; pv[v] = el ? g.ra.p : 1;
    if (!VARS[v].pattern) continue;
    if (el && g.ra.t !== null) { if (g.ra.t > S1) { S1 = g.ra.t; best = VARS[v].id; } if (g.ra.t >= 2) S2++; }
    const hOk = g.ha.n >= 100 && g.ha.t !== null && g.ha.t >= 2; if (hOk) S3++;
    if (el && g.ra.t !== null && g.ra.t >= 2 && hOk) S4++;
  }
  const b = bhK(pv); let S5 = 0; for (let v = 0; v < NV; v++) if (VARS[v].pattern && b.sig[v]) S5++;
  return { S1: S1 === -Infinity ? null : S1, S2, S3, S4, S5, bh_k: b.k, best_id: best };
}
const realS = sStats((v) => { const R = results[v]; return { ra: { n: R.cells.RA.n, t: R.cells.RA.t_cl, p: R.cells.RA.p, Gsym: R.cells.RA.G_sym, Gwk: R.cells.RA.G_wk }, ha: { n: R.cells.HA.n, t: R.cells.HA.t_cl } }; });
const nullEntries = [];
for (let r = 0; r < NREP; r++) {
  const st = sStats((v) => {
    if (!VARS[v].pattern) { const R = results[v]; return { ra: { n: R.cells.RA.n, t: R.cells.RA.t_cl, p: R.cells.RA.p, Gsym: R.cells.RA.G_sym, Gwk: R.cells.RA.G_wk }, ha: { n: R.cells.HA.n, t: R.cells.HA.t_cl } }; }
    const rv = r * NV + v; const out = {};
    for (const cell of [0, 1]) {
      const o = rv * 2 + cell; const n = NU.n[o];
      const wS = new Float64Array(NW), wN = new Int32Array(NW);
      for (let w = 0; w < NW; w++) { const msW = (w + W0) * 604800000 + 345600000; if ((msW < H0 ? 0 : 1) !== cell) continue; wS[w] = NU.wS[rv * NW + w]; wN[w] = NU.wN[rv * NW + w]; }
      const wk = wkSums(wS, wN, 0); const sy = { SS: NU.symSS[o], SN: NU.symSN[o], NN: NU.symNN[o], G: NU.symG[o] }; const sw = { SS: NU.pSS[o], SN: NU.pSN[o], NN: NU.pNN[o], G: NU.pG[o] };
      const tw = twoWay(n, NU.sx[o], sy, wk, sw); let t = null, p = 1; if (n > 0 && Math.min(sy.G, wk.G) >= 2 && tw.t !== null) { t = tw.t; p = pOneSided(t, tw.df); }
      out[cell ? 'ha' : 'ra'] = { n, t, p, Gsym: sy.G, Gwk: wk.G };
    }
    return out;
  });
  nullEntries.push({ r: r + 1, shift: SHIFTS[r], ...st, S1: r4(st.S1) });
  nullEntries[nullEntries.length - 1]._S1 = st.S1;
}
function nullSummary(key) {
  const real = realS[key]; const arr = nullEntries.map((e) => (key === 'S1' ? (e._S1 === null ? -Infinity : e._S1) : e[key])).sort((a, b) => a - b);
  const rv = real === null ? -Infinity : real;
  const ge = arr.filter((x) => x >= rv).length;
  return { real: key === 'S1' ? r4(real) : real, null_min: arr.length ? arr[0] : null, null_median: arr.length >= 51 ? (arr[49] + arr[50]) / 2 : null, null_95th: arr.length >= 95 ? arr[94] : null, null_max: arr.length ? arr[arr.length - 1] : null, p: arr.length ? (1 + ge) / (1 + arr.length) : null };
}
const nullSum = {}; for (const k of ['S1', 'S2', 'S3', 'S4', 'S5']) nullSum[k] = nullSummary(k);
const S1_95 = nullSum.S1.null_95th;
// working pattern (section 9)
for (const R of results) {
  if (!R.pattern) { R.working = false; continue; }
  const bb = baseBoxOf(TRIG[R.t]); const base = results[vIdx(R.d, bb, R.x)];
  R.base_id = base.id;
  R.working = R.pass && S1_95 !== null && R.cells.RA.t_cl > S1_95 && R.cells.RA.mean_net_015 > base.cells.RA.mean_net_015 && R.cells.HA.mean_net_015 > base.cells.HA.mean_net_015;
}
log('part 2 stats done; BH k', bh2.k, 'pass', results.filter((R) => R.pass).length, 'lenient', results.filter((R) => R.lenient).length);

// ------------------------------------------------------------------ second pass: trades of top-50 variants by RA t_cl
const top50 = results.filter((R) => R.cells.RA.t_cl !== null).sort((a, b) => b.cells.RA.t_cl - a.cells.RA.t_cl || a.idx - b.idx).slice(0, 50);
const tradeLines = ['id,symbol,seg,cell,signal_ms,entry_ms,entry,exit_ms,exit,reason,gross,fund,net_015,net_005,net_0'];
{
  const want = top50.map((R) => R.idx - 1);
  for (const U of RUN) {
    const segs = U.segs.map((sg) => prepSeg(U, sg, false)); for (const G of segs) buildExitTables(U, G);
    for (const v of want) {
      const V = VARS[v]; let prevExit = -Infinity;
      for (const G of segs) {
        const tab = G.tabs[V.d * 6 + V.x], sig = G.sig[V.d][V.t];
        for (let z = 0; z < sig.length; z++) {
          const k = sig[z]; if (k > G.L - 2) break; if (G.s0 + k < prevExit) continue; const ek = tab.ek[k]; if (ek < 0) break;
          const cell = CELLS[U.half * 2 + G.per[k]]; const g = tab.gross[k], fu = tab.fund[k];
          tradeLines.push(`${V.id},${U.sym},${G.num},${cell},${G.ms[k]},${G.ms[k + 1]},${G.o[k + 1]},${G.ms[ek] + HOUR},${tab.exitPx[k]},${['sl', 'tp', 'time', 'delist'][tab.reason[k]]},${r8(g)},${r8(fu)},${r8(g - 2 * 0.0015 - fu)},${r8(g - 2 * 0.0005 - fu)},${r8(g - fu)}`);
          prevExit = G.s0 + ek;
        }
      }
    }
  }
  log('second pass done, trades', tradeLines.length - 1);
}

// ------------------------------------------------------------------ outputs
const runSec = (Date.now() - T_START) / 1000;
const meta = {
  plan: 'PREREGISTRATION_WYCKOFF.md', builder: X, node: process.version, run_time: new Date().toISOString(), runtime_sec: Math.round(runSec), main_pass_sec: Math.round(passSec), limit: LIMIT || null, null_reps: NREP,
  input_hashes: hashes, integrity: integ,
  universe: UNI.map((u) => ({ symbol: u.sym, half: u.half ? 'B' : 'A', delisted_group: DELISTED.has(u.sym), oi: !!u.OI, segments: u.segs.map((sg) => ({ seg: sg.num, first_ms: u.K.ms[sg.s0], last_ms: u.K.ms[sg.b], rows: sg.L, s0_row: sg.s0, b_row: sg.b, end_type: sg.endType })) })),
  halves: { A: halfA.slice().sort(cmpStr), B: halfB.slice().sort(cmpStr), shuffled_order: shuf },
  excluded_symbols: excluded, null_shifts: SHIFTS, total_real_trades: totalRealTrades, total_null_trades: totalNullTrades,
};
const evTypes = TYPES.map((ty) => {
  const ec = evCount[ty.idx]; const p1 = ec.pool1.slice().sort((a, b) => a - b), p2 = ec.pool2.slice().sort((a, b) => a - b);
  const br = {}; for (const per of [0, 1]) { br[per ? 'H' : 'R'] = {}; GROUPS.forEach((gn, gi) => { const b = BR[ty.idx][per][gi]; const sy = b.elig / 8760; br[per ? 'H' : 'R'][gn] = { events: b.events, symbol_years: r8(sy), events_per_symbol_year: sy > 0 ? r8(b.events / sy) : null, qualifying_share: b.elig ? r8(b.qual / b.elig) : null, median_hit_hours: median(b.hit), median_gain: r8(median(b.gain)), median_dd_before_hit: r8(median(b.dd)), p10_dd_before_hit: r8(pctNearestRank(b.dd, 0.10)) }; }); }
  const byDec = {}, byReg = {}; for (const per of [0, 1]) { byDec[per ? 'H' : 'R'] = BRdec[ty.idx][per].map((q) => (q.elig ? r8(q.qual / q.elig) : null)); byReg[per ? 'H' : 'R'] = Object.fromEntries(['down', 'flat', 'up'].map((nm, i) => [nm, BRreg[ty.idx][per][i].elig ? r8(BRreg[ty.idx][per][i].qual / BRreg[ty.idx][per][i].elig) : null])); }
  return { type: ty.id, typeIdx: ty.idx, events: ec.total, by_period_half: { RA: ec.byPeriodHalf[0][0], RB: ec.byPeriodHalf[0][1], HA: ec.byPeriodHalf[1][0], HB: ec.byPeriodHalf[1][1] }, unmatched_c1: ec.unmatchedC1, unmatched_c2: ec.unmatchedC2, unmatched_c1_by_period_decile: { R: ec.unmatchedC1ByPerDec[0], H: ec.unmatchedC1ByPerDec[1] }, unmatched_c2_by_period_decile: { R: ec.unmatchedC2ByPerDec[0], H: ec.unmatchedC2ByPerDec[1] }, pool_c1_min: p1[0] ?? null, pool_c1_median: median(p1), pool_c2_min: p2[0] ?? null, pool_c2_median: median(p2), base_rates: br, qualifying_share_by_decile: byDec, qualifying_share_by_regime: byReg };
});
fs.writeFileSync(path.join(OUTD, `events_${X}.json`), JSON.stringify({ meta, types: evTypes }, null, 1));
{
  const lines = ['type,symbol,seg,t0_ms,p_ms,e_ms,c0,gain,dd_before_hit,period,half,dec,regime,controls,controls_c2']; for (const ty of TYPES) for (const ln of evLines[ty.idx]) lines.push(ln);
  fs.writeFileSync(path.join(BIG, `events_${X}.csv.gz`), zlib.gzipSync(Buffer.from(lines.join('\n') + '\n')));
}
const testOut = tests.map((T) => ({ type: T.type, feature: T.feature, n_events: T.n_events, G_sym: T.G_sym, G_wk: T.G_wk, auc: r8(T.auc), auc_ci: T.auc_ci ? T.auc_ci.map(r8) : null, t: r4(T.t), p: r8(T.p), flagged: T.flagged, t_sym: r4(T.t_sym), t_wk: r4(T.t_wk), median_diff: r8(T.median_diff), bh: T.bh, robust: T.robust, auc_R: r8(T.auc_R), auc_H: r8(T.auc_H), auc_A: r8(T.auc_A), auc_B: r8(T.auc_B), auc_c2: r8(T.auc_c2), t_c2: r4(T.t_c2), n_c2: T.n_c2 }));
fs.writeFileSync(path.join(OUTD, `features_${X}.json`), JSON.stringify({
  meta: { builder: X, run_time: meta.run_time, tests: NTEST, duplicate_note: 'T0 long = T0 short; T4p-long = T4n-short; T4p-short = T4n-long; T5a-long = T5b-short; T5a-short = T5b-long (same arrays, kept in all counts)' },
  bh_k: bh1.k, robust: tests.filter((T) => T.robust).map((T) => `${T.type}|${T.feature}`),
  top100: top100.map((T) => ({ type: T.type, feature: T.feature, auc: r8(T.auc), auc_ci: T.auc_ci.map(r8), p: r8(T.p), bh: T.bh, robust: T.robust, auc_c2: r8(T.auc_c2), median_diff: r8(T.median_diff), median_diff_ci: T.median_diff_ci.map(r8), n_events: T.n_events })),
  tests: testOut,
}));
const cellOut = (c) => ({ n: c.n, mean_gross: r8(c.mean_gross), mean_net_015: r8(c.mean_net_015), mean_net_005: r8(c.mean_net_005), mean_net_0: r8(c.mean_net_0), win_rate: r8(c.win_rate), pf: r4(c.pf), avg_hold_h: r4(c.avg_hold_h), delist_n: c.delist_n, delist_mean_net: r8(c.delist_mean_net), n_symbols: c.n_symbols, top5_share: r8(c.top5_share), G_sym: c.G_sym, G_wk: c.G_wk, t_cl: r4(c.t_cl), p: r8(c.p), t_wk: r4(c.t_wk), t_sym: r4(c.t_sym), t_plain: r4(c.t_plain) });
const varOut = results.map((R) => ({ idx: R.idx, id: R.id, pattern: R.pattern, cells: Object.fromEntries(CELLS.map((c) => [c, cellOut(R.cells[c])])), eligible: R.eligible, bh: R.bh, in_holdout_set: R.in_holdout_set, pass: R.pass, range_only_pass: R.range_only_pass, lenient: R.lenient, working: R.working, HA_mean_without_top3: r8(R.HA_mean_without_top3), boot: R.boot || null, base_id: R.base_id || null }));
const brief = (R) => ({ id: R.id, RA: { n: R.cells.RA.n, mean: r8(R.cells.RA.mean_net_015), t_cl: r4(R.cells.RA.t_cl), win: r8(R.cells.RA.win_rate) }, HA: { n: R.cells.HA.n, mean: r8(R.cells.HA.mean_net_015), t_cl: r4(R.cells.HA.t_cl) }, RB: { n: R.cells.RB.n, mean: r8(R.cells.RB.mean_net_015), t_cl: r4(R.cells.RB.t_cl) }, HB: { n: R.cells.HB.n, mean: r8(R.cells.HB.mean_net_015), t_cl: r4(R.cells.HB.t_cl) }, mean_005_RA: r8(R.cells.RA.mean_net_005), mean_0_RA: r8(R.cells.RA.mean_net_0), eligible: R.eligible, bh: R.bh, pass: R.pass, lenient: R.lenient });
const liqTable = results.filter((R) => R.in_holdout_set).map((R) => { const v = R.idx - 1; const o = {}; for (const per of [0, 1]) for (const bk of [0, 1, 2]) { const q = ((v * 2 + per) * 3 + bk) * 3; const n = RG.liq[q]; o[`${per ? 'H' : 'R'}_${['low', 'mid', 'high'][bk]}`] = { n, mean_net_015: n ? r8(RG.liq[q + 1] / n) : null }; } return { id: R.id, ...o }; });
const precOut = [];
for (let d = 0; d < 2; d++) for (let t = 0; t < NT; t++) for (let per = 0; per < 2; per++) for (const hv of ['pooled', 'A', 'B']) for (let xh = 0; xh < 6; xh++) {
  let n = 0, q = 0, op = 0, sQs = 0, sQd = 0, skS = 0, skD = 0;
  for (const hf of hv === 'pooled' ? [0, 1] : hv === 'A' ? [0] : [1]) { const o = precIdx(d, t, per, hf, xh); n += PREC[o]; q += PREC[o + 1]; op += PREC[o + 2]; sQs += PREC[o + 3]; sQd += PREC[o + 4]; skS += PREC[o + 5]; skD += PREC[o + 6]; }
  const prec = n ? q / n : null, es = n - skS > 0 ? sQs / (n - skS) : null, ed = n - skD > 0 ? sQd / (n - skD) : null;
  precOut.push({ trigger: TRIG[t], dir: d ? 'S' : 'L', period: per ? 'H' : 'R', half: hv, X: XS[xh >> 1], H: HS[xh & 1], n, precision: r8(prec), opposite_share: n ? r8(op / n) : null, expected_sym: r8(es), expected_dec: r8(ed), lift_sym: prec !== null && es ? r8(prec / es) : null, lift_dec: prec !== null && ed ? r8(prec / ed) : null, skipped_sym: skS, skipped_dec: skD });
}
const baselineTable = results.filter((R) => !R.pattern).map(brief);
fs.writeFileSync(path.join(OUTD, `results_${X}.json`), JSON.stringify({
  meta: { builder: X, run_time: meta.run_time, m: NV, cost_per_side: 0.0015 },
  summary: { bh_k: bh2.k, eligible: results.filter((R) => R.eligible).length, raw_p05_RA: results.filter((R) => R.cells.RA.p < 0.05).length, pass: results.filter((R) => R.pass).map((R) => R.id), range_only_pass: results.filter((R) => R.range_only_pass).map((R) => R.id), lenient: results.filter((R) => R.lenient).map((R) => R.id), working: results.filter((R) => R.working).map((R) => R.id), holdout_set: results.filter((R) => R.in_holdout_set).map((R) => R.id), top50_by_RA_t_cl: top50.map(brief), top10_by_RA_win_rate: results.filter((R) => R.eligible).sort((a, b) => b.cells.RA.win_rate - a.cells.RA.win_rate || a.idx - b.idx).slice(0, 10).map(brief), baseline_table: baselineTable, liquidity_table: liqTable, bootstrap_cis: results.filter((R) => R.in_holdout_set).map((R) => ({ id: R.id, ...R.boot })) },
  variants: varOut,
  precision: precOut,
}));
fs.writeFileSync(path.join(OUTD, `null_${X}.json`), JSON.stringify({ meta: { builder: X, reps: NREP, shifts: SHIFTS }, real: { ...realS, S1: r4(realS.S1) }, summary: nullSum, verdict: nullSum.S4.p !== null && nullSum.S4.p <= 0.05 && realS.S4 > 0 ? 'beyond chance' : 'not beyond chance', S1_95th: S1_95, entries: nullEntries.map((e) => ({ r: e.r, shift: e.shift, S1: e.S1, S2: e.S2, S3: e.S3, S4: e.S4, S5: e.S5, bh_k: e.bh_k, best_id: e.best_id })) }, null, 1));
fs.writeFileSync(path.join(OUTD, `trades_${X}_top.csv.gz`), zlib.gzipSync(Buffer.from(tradeLines.join('\n') + '\n')));
log('done; runtime', Math.round((Date.now() - T_START) / 1000), 's');
