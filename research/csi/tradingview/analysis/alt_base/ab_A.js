'use strict';
// Builder A for PREREGISTRATION_ALT_BASE.md (alt base at the bottom + big volume; Part 1 event study, Part 2 portfolio).
// Usage: node analysis/alt_base/ab_A.js exports/big/alt_base analysis/alt_base
// Plain Node v24, no packages, no network. Deterministic (only the seeds of the plan).
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const T_START = Date.now();
const DATA = path.resolve(process.argv[2] || 'exports/big/alt_base');
const OUTD = path.resolve(process.argv[3] || 'analysis/alt_base');
const BIG = path.join(DATA, 'out');
fs.mkdirSync(BIG, { recursive: true });
const X = 'A';
const D = 86400000, MS0 = Date.UTC(2017, 7, 17), MS_END = 1795996800000; // 2026-11-30
const NDAYS = (MS_END - MS0) / D + 1;
const FEE = 0.0015, SPLIT = 1704067200000;
const AMB = [];
const log = (...a) => console.log(((Date.now() - T_START) / 1000).toFixed(1) + 's', ...a);
const die = (m) => { console.error('ABORT: ' + m); process.exit(1); };

// ------------------------------------------------------------------ helpers
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
function shuffle(arr, rng) { for (let k = arr.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = arr[k]; arr[k] = arr[j]; arr[j] = t; } return arr; }
function medianOf(arr) { const s = Float64Array.from(arr).sort(); const n = s.length; if (!n) return NaN; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function quantNR(sortedAsc, p) { const n = sortedAsc.length; if (!n) return null; return sortedAsc[Math.max(0, Math.ceil(p * n) - 1)]; }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const r8 = (x) => (x == null || !Number.isFinite(x)) ? null : Math.round(x * 1e8) / 1e8;
const r4 = (x) => (x == null || !Number.isFinite(x)) ? null : Math.round(x * 1e4) / 1e4;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const dayIdxOfMs = (ms) => Math.round((ms - MS0) / D);
const DOW = new Uint8Array(NDAYS + 2); const DOM = new Uint8Array(NDAYS + 2);
for (let d = 0; d < NDAYS + 2; d++) { const dt = new Date(MS0 + d * D); DOW[d] = dt.getUTCDay(); DOM[d] = dt.getUTCDate(); }
const monthKey = (ms) => { const dt = new Date(ms); return 12 * dt.getUTCFullYear() + dt.getUTCMonth(); };
const yearOf = (ms) => new Date(ms).getUTCFullYear();

// statistics (regularized incomplete beta as in analysis/trend_delta/grid_A.js)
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

// ------------------------------------------------------------------ data
const manPath = path.join(DATA, 'manifest.json');
const manBuf = fs.readFileSync(manPath);
const man = JSON.parse(manBuf.toString('utf8'));
const fileHashes = { spot: [], perp: [] };

function readCsvGz(file, kind) {
  const buf = fs.readFileSync(file);
  fileHashes[kind].push([path.basename(file), sha(buf)]);
  const txt = zlib.gunzipSync(buf).toString('utf8');
  const lines = txt.split('\n');
  const hdr = lines[0].trim().split(',');
  const cols = hdr.map(() => []);
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i].trim(); if (!ln) continue;
    const p = ln.split(',');
    for (let k = 0; k < hdr.length; k++) cols[k].push(p[k] === '' || p[k] === undefined ? NaN : Number(p[k]));
  }
  const o = {}; hdr.forEach((h, k) => { o[h] = cols[k]; });
  const ms = o.ms; for (let i = 1; i < ms.length; i++) if (!(ms[i] > ms[i - 1])) die('non-ascending ms in ' + file);
  return o;
}

const BRIDGES = { BNXUSDT: ['2023-02-22', 0.01], BTCSTUSDT: ['2021-03-19', 0.1], COCOSUSDT: ['2021-01-23', 1000], DREPUSDT: ['2021-04-02', 100], QUICKUSDT: ['2023-07-21', 0.001], STRAXUSDT: ['2024-03-28', 0.1], SUNUSDT: ['2021-06-18', 0.001] };
const M_SET = new Set(man.spot.renameOrMigrationPairsPresent.filter(x => x.oldStatus !== 'TRADING').map(x => x.old));
const spotMan = new Map(man.spotSymbols.map(x => [x.symbol, x]));
const perpMan = new Map(man.perpSymbols.map(x => [x.symbol, x]));

function newU(name) { return { name, syms: [], segs: [], cols: { ms: [], o: [], h: [], l: [], c: [], v: [], qv: [], n: [], tbv: [], oi: [] }, segOfArr: [] }; }
function finalizeU(U) {
  const C = U.cols; U.N = C.ms.length;
  for (const k of Object.keys(C)) U[k] = Float64Array.from(C[k]);
  U.segOf = Int32Array.from(U.segOfArr); delete U.cols; delete U.segOfArr;
  U.day = new Int32Array(U.N); for (let g = 0; g < U.N; g++) U.day[g] = dayIdxOfMs(U.ms[g]);
  U.rowAt = U.syms.map(() => new Int32Array(NDAYS + 2).fill(-1));
  U.symIdx = new Map(U.syms.map((s, i) => [s, i]));
  U.symOfSeg = U.segs.map(s => s.si);
  U.symOfRow = new Int32Array(U.N);
  for (const sg of U.segs) for (let g = sg.g0; g <= sg.g1; g++) { U.rowAt[sg.si][U.day[g]] = g; U.symOfRow[g] = sg.si; }
  U.age = new Int32Array(U.N); for (const sg of U.segs) for (let g = sg.g0; g <= sg.g1; g++) U.age[g] = g - sg.g0 + 1;
  // last segment end type per symbol
  U.symEnd = U.syms.map(() => null); for (const sg of U.segs) U.symEnd[sg.si] = sg.end;
}
function pushRow(U, segIdx, r) { const C = U.cols; C.ms.push(r.ms); C.o.push(r.o); C.h.push(r.h); C.l.push(r.l); C.c.push(r.c); C.v.push(r.v); C.qv.push(r.qv); C.n.push(r.n); C.tbv.push(r.tbv); C.oi.push(r.oi); U.segOfArr.push(segIdx); }

log('loading SPOT');
const SPOT_SYMS = man.spotSymbols.filter(x => x.rows > 0 && x.flag !== 'commodity_backed' && x.symbol !== 'BTCUSDT').map(x => x.symbol).sort();
const SP = newU('SPOT');
const integ = { spot: { bridges: [] }, btc: {}, perp: {} };
let spRaw = 0, spQv0 = 0, spN0 = 0, spTbvGtV = 0, spKeptQv0 = 0, spKeptN0 = 0, spDiscarded = [];
for (const sym of SPOT_SYMS) {
  const r = readCsvGz(path.join(DATA, 'spot1d', sym + '.csv.gz'), 'spot');
  const n = r.ms.length; spRaw += n;
  const o = r.open, h = r.high, l = r.low, c = r.close, v = r.volume, tbv = r.taker_buy_volume;
  for (let i = 0; i < n; i++) { if (r.quote_volume[i] <= 0) spQv0++; if (r.trades[i] <= 0) spN0++; if (tbv[i] > v[i]) spTbvGtV++; }
  let kb = -1;
  if (BRIDGES[sym]) {
    const [ds, f] = BRIDGES[sym]; const bms = Date.parse(ds + 'T00:00:00Z');
    kb = r.ms.indexOf(bms); if (kb < 1) die('bridge row not found ' + sym);
    for (let i = 0; i < kb; i++) { o[i] *= f; h[i] *= f; l[i] *= f; c[i] *= f; v[i] /= f; tbv[i] /= f; }
    const jmp = Math.max(o[kb] / c[kb - 1], c[kb - 1] / o[kb]);
    if (!(jmp < 1.5)) die('bridge check failed ' + sym);
    integ.spot.bridges.push({ symbol: sym, date: ds, f, jump: r8(jmp) });
  }
  const segs = []; let a = 0;
  for (let k = 1; k < n; k++) {
    if (k === kb) continue;
    const jmp = Math.max(o[k] / c[k - 1], c[k - 1] / o[k]);
    if (r.ms[k] - r.ms[k - 1] !== D || jmp >= 1.5) { segs.push([a, k - 1]); a = k; }
  }
  segs.push([a, n - 1]);
  const si = SP.syms.length; SP.syms.push(sym);
  const kept = [];
  for (const [a0, b0] of segs) { if (b0 >= a0 + 1) kept.push([a0 + 1, b0]); else spDiscarded.push(sym + '@' + iso(r.ms[a0])); }
  kept.forEach(([a0, b0], no) => {
    const segIdx = SP.segs.length; const g0 = SP.cols.ms.length;
    for (let i = a0; i <= b0; i++) { pushRow(SP, segIdx, { ms: r.ms[i], o: o[i], h: h[i], l: l[i], c: c[i], v: v[i], qv: r.quote_volume[i], n: r.trades[i], tbv: tbv[i], oi: NaN }); if (r.quote_volume[i] <= 0) spKeptQv0++; if (r.trades[i] <= 0) spKeptN0++; }
    const last = no === kept.length - 1;
    const end = !last ? 'cut' : (r.ms[b0] === MS_END ? 'end_of_data' : (M_SET.has(sym) ? 'migration' : 'delisted'));
    SP.segs.push({ si, sym, no, g0, g1: SP.cols.ms.length - 1, end });
  });
}
finalizeU(SP);
{
  const et = {}; SP.segs.forEach(s => et[s.end] = (et[s.end] || 0) + 1);
  const cnt = new Map(); SP.segs.forEach(s => cnt.set(s.sym, (cnt.get(s.sym) || 0) + 1));
  Object.assign(integ.spot, { symbols: SP.syms.length, migration_set_M: M_SET.size, kept_segments: SP.segs.length, symbols_with_2plus_segments: [...cnt].filter(x => x[1] > 1).map(x => x[0]), discarded_segments: spDiscarded, kept_rows: SP.N, raw_rows: spRaw, end_types: et, bridges_passing: integ.spot.bridges.length, rows_qv_le0_raw: spQv0, rows_n_le0_raw: spN0, rows_qv_le0_kept: spKeptQv0, rows_n_le0_kept: spKeptN0, raw_rows_tbv_gt_v: spTbvGtV, kept_segments_lt150: SP.segs.filter(s => s.g1 - s.g0 + 1 < 150).length, timestamps_strictly_ascending: true });
}
// BTC benchmark
const BTC = readCsvGz(path.join(DATA, 'spot1d', 'BTCUSDT.csv.gz'), 'spot');
{
  let gaps = 0; for (let i = 1; i < BTC.ms.length; i++) if (BTC.ms[i] - BTC.ms[i - 1] !== D) gaps++;
  integ.btc = { rows: BTC.ms.length, first: iso(BTC.ms[0]), last: iso(BTC.ms[BTC.ms.length - 1]), calendar_gaps: gaps };
  BTC.rowAt = new Int32Array(NDAYS + 2).fill(-1); for (let i = 0; i < BTC.ms.length; i++) BTC.rowAt[dayIdxOfMs(BTC.ms[i])] = i;
}
log('SPOT', integ.spot.symbols, integ.spot.kept_segments, integ.spot.kept_rows);

log('loading PERP');
const PERP_SYMS = man.perpSymbols.map(x => x.symbol).filter(s => !['BTCUSDT', 'PAXGUSDT', 'XAUTUSDT'].includes(s)).sort();
const PP = newU('PERP');
let ppRaw = 0, ppOiRows = 0, ppNonConsec = 0; const oiSyms = []; const oiFirst = new Set();
for (const sym of PERP_SYMS) {
  const r = readCsvGz(path.join(DATA, 'perp1d', sym + '.csv.gz'), 'perp');
  const n = r.ms.length; ppRaw += n;
  let firstOi = null;
  for (let i = 0; i < n; i++) if (!Number.isNaN(r.oi_close[i])) { ppOiRows++; if (firstOi === null) firstOi = r.ms[i]; }
  const si = PP.syms.length; PP.syms.push(sym);
  if (firstOi !== null) { oiSyms.push(sym); oiFirst.add(iso(firstOi)); }
  const runs = []; let a = 0;
  for (let k = 1; k < n; k++) if (r.seg[k] !== r.seg[k - 1]) { runs.push([a, k - 1]); a = k; }
  runs.push([a, n - 1]);
  const kept = [];
  for (const [a0, b0] of runs) { for (let k = a0 + 1; k <= b0; k++) if (r.ms[k] - r.ms[k - 1] !== D) ppNonConsec++; if (b0 >= a0 + 1) kept.push([a0 + 1, b0]); }
  kept.forEach(([a0, b0], no) => {
    const segIdx = PP.segs.length; const g0 = PP.cols.ms.length;
    for (let i = a0; i <= b0; i++) pushRow(PP, segIdx, { ms: r.ms[i], o: r.open[i], h: r.high[i], l: r.low[i], c: r.close[i], v: r.volume[i], qv: r.quote_volume[i], n: r.trades[i], tbv: r.taker_buy_volume[i], oi: r.oi_close[i] });
    const last = no === kept.length - 1;
    const end = !last ? 'cut' : (r.ms[b0] === MS_END ? 'end_of_data' : ((M_SET.has(sym) || sym === 'NUUSDT') ? 'migration' : 'delisted'));
    PP.segs.push({ si, sym, no, g0, g1: PP.cols.ms.length - 1, end });
  });
}
finalizeU(PP);
PP.oiSet = new Set(oiSyms);
{
  const et = {}; PP.segs.forEach(s => et[s.end] = (et[s.end] || 0) + 1);
  Object.assign(integ.perp, { symbols: PP.syms.length, manifest_delisted_true: PERP_SYMS.filter(s => perpMan.get(s).delisted).length, segments: PP.segs.length, kept_rows: PP.N, raw_rows: ppRaw, end_types: et, non_consecutive_days_inside_segments: ppNonConsec, oi_subset_symbols: oiSyms.length, raw_rows_with_oi: ppOiRows, first_oi_days: [...oiFirst].sort() });
}
log('PERP', integ.perp.symbols, integ.perp.segments, integ.perp.kept_rows);
const EXPECT = { spot: { symbols: 591, kept_segments: 597, kept_rows: 806389, end_types: { end_of_data: 395, delisted: 171, migration: 25, cut: 6 }, bridges_passing: 7, rows_qv_le0_raw: 0, rows_n_le0_raw: 0, raw_rows_tbv_gt_v: 5, kept_segments_lt150: 8 }, btc: { rows: 3393, calendar_gaps: 0 }, perp: { symbols: 647, manifest_delisted_true: 145, segments: 659, kept_rows: 602704, end_types: { end_of_data: 501, delisted: 131, migration: 15, cut: 12 }, non_consecutive_days_inside_segments: 0, oi_subset_symbols: 79, raw_rows_with_oi: 144253 } };
const integMismatch = [];
for (const u of Object.keys(EXPECT)) for (const k of Object.keys(EXPECT[u])) { const e = EXPECT[u][k], g = integ[u][k]; if (JSON.stringify(typeof e === 'object' ? Object.fromEntries(Object.entries(e).sort()) : e) !== JSON.stringify(typeof g === 'object' ? Object.fromEntries(Object.entries(g).sort()) : g)) integMismatch.push({ u, k, expected: e, got: g }); }
integ.matches_plan_1_4 = integMismatch.length === 0; integ.mismatches = integMismatch;
if (integMismatch.length) log('INTEGRITY MISMATCH', JSON.stringify(integMismatch));
function combinedHash(list) { const s = [...list].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(([f, h]) => f + ':' + h + '\n').join(''); return sha(Buffer.from(s, 'utf8')); }
const hashes = {
  manifest: { path: 'exports/big/alt_base/manifest.json', bytes: manBuf.length, sha256: sha(manBuf) },
  spot1d_591_plus_BTCUSDT: combinedHash(fileHashes.spot), spot1d_591: combinedHash(fileHashes.spot.filter(x => x[0] !== 'BTCUSDT.csv.gz')),
  perp1d_647: combinedHash(fileHashes.perp), spot_files: fileHashes.spot.length, perp_files: fileHashes.perp.length,
};
AMB.push('Input hash: "files used" for spot1d — BTCUSDT.csv.gz is used as benchmark (c); both hashes are reported: over 591 altcoin files and over 591+BTCUSDT. perp1d hash over the 647 universe files.');

// halves
const halfOf = new Map();
{ const arr = [...SPOT_SYMS]; shuffle(arr, mulberry32(20261204)); const n1 = Math.ceil(arr.length / 2); arr.forEach((s, i) => halfOf.set(s, i < n1 ? 'K1' : 'K2')); }
const K1 = SPOT_SYMS.filter(s => halfOf.get(s) === 'K1'), K2 = SPOT_SYMS.filter(s => halfOf.get(s) === 'K2');

// ------------------------------------------------------------------ derived quantities
const BASES = [{ id: 'L60X70', L: 60, X: 0.70, w: 0.50, dr: 0.25 }, { id: 'L60X85', L: 60, X: 0.85, w: 0.50, dr: 0.25 }, { id: 'L120X70', L: 120, X: 0.70, w: 0.70, dr: 0.35 }, { id: 'L120X85', L: 120, X: 0.85, w: 0.70, dr: 0.35 }];
const FAMS = ['S1', 'S2', 'S3', 'S4', 'S5'];
function derive(U) {
  const N = U.N; U.MAXC = new Float64Array(N); U.ATL = new Float64Array(N); U.LQ = new Float64Array(N); U.DD = new Float64Array(N);
  for (const sg of U.segs) {
    let mx = -Infinity, mn = Infinity;
    for (let g = sg.g0; g <= sg.g1; g++) {
      if (U.c[g] > mx) mx = U.c[g]; if (U.l[g] < mn) mn = U.l[g]; U.MAXC[g] = mx; U.ATL[g] = mn; U.DD[g] = 1 - U.c[g] / mx;
      const a = Math.max(sg.g0, g - 29); U.LQ[g] = medianOf(U.qv.subarray(a, g + 1));
    }
  }
  U.RH = {}; U.RL = {};
  for (const L of [60, 120]) {
    const RH = new Float64Array(N).fill(NaN), RL = new Float64Array(N).fill(NaN);
    for (const sg of U.segs) for (let g = sg.g0 + L - 1; g <= sg.g1; g++) { let hh = -Infinity, ll = Infinity; for (let j = g - L + 1; j <= g; j++) { if (U.h[j] > hh) hh = U.h[j]; if (U.l[j] < ll) ll = U.l[j]; } RH[g] = hh; RL[g] = ll; }
    U.RH[L] = RH; U.RL[L] = RL;
  }
  U.B = BASES.map((bd) => {
    const { L, X: XX, w, dr } = bd; const RH = U.RH[L], RL = U.RL[L];
    const BASE = new Uint8Array(N); const ep = new Int32Array(N).fill(-1); const epSeg = [], epFirst = [], epLast = [];
    const s1 = new Float64Array(N).fill(NaN), s2 = new Float64Array(N).fill(NaN), s3 = new Float64Array(N).fill(NaN), s5 = new Float64Array(N).fill(NaN);
    let nBase = 0;
    for (let si = 0; si < U.segs.length; si++) {
      const sg = U.segs[si]; let prevB = -1, curEp = -1;
      for (let g = sg.g0; g <= sg.g1; g++) {
        const age = g - sg.g0 + 1; if (age < L + 30) continue;
        if (!(U.DD[g] >= XX)) continue;
        if (!(Math.log(RH[g] / RL[g]) <= w)) continue;
        if (!(Math.abs(Math.log(U.c[g] / U.o[g - L + 1])) <= dr)) continue;
        if (!(RL[g] <= 1.25 * U.ATL[g])) continue;
        if (!(U.LQ[g] >= 100000)) continue;
        BASE[g] = 1; nBase++;
        if (prevB < 0 || prevB < g - 31) { curEp = epFirst.length; epSeg.push(si); epFirst.push(g); epLast.push(g); } else epLast[curEp] = g;
        ep[g] = curEp; prevB = g;
        // signal quantities over W
        const a = g - L + 1;
        const mq = medianOf(U.qv.subarray(a, g + 1)); let k1 = 0; for (let j = a; j <= g; j++) if (U.qv[j] >= 3 * mq) k1++; s1[g] = k1;
        let okN = true; const ats = new Float64Array(L); for (let j = a; j <= g; j++) { if (!(U.n[j] > 0)) { okN = false; break; } ats[j - a] = U.qv[j] / U.n[j]; }
        if (okN) { const ma = medianOf(ats); let k2 = 0; for (let j = 0; j < L; j++) if (ats[j] >= 2 * ma) k2++; s2[g] = k2; }
        let sd = 0, sv = 0; for (let j = a; j <= g; j++) { sd += 2 * U.tbv[j] - U.v[j]; sv += U.v[j]; } s3[g] = sv !== 0 ? sd / sv : NaN;
        const oiA = U.oi[g - 1], oiB = U.oi[g - L]; if (!Number.isNaN(oiA) && !Number.isNaN(oiB) && oiB !== 0) s5[g] = oiA / oiB;
      }
    }
    // base-anchored breakout (anchor = latest base row)
    const bo = computeBO(U, BASE, RH);
    return { bd, BASE, ep, epSeg: Int32Array.from(epSeg), epFirst: Int32Array.from(epFirst), epLast: Int32Array.from(epLast), nEp: epFirst.length, nBase, s1, s2, s3, s5, anchorBase: bo.anchor, boBase: bo.bo, fam: {} };
  });
}
function computeBO(U, A, RH) {
  const anchor = new Int32Array(U.N).fill(-1), bo = new Uint8Array(U.N);
  for (const sg of U.segs) {
    let lastA = -1, rm = -Infinity;
    for (let g = sg.g0; g <= sg.g1; g++) {
      if (lastA >= 0 && lastA >= g - 90) { anchor[g] = lastA; if (U.c[g] > RH[lastA] && rm <= RH[lastA]) bo[g] = 1; }
      if (A[g]) { lastA = g; rm = -Infinity; } else if (lastA >= 0) { if (U.c[g] > rm) rm = U.c[g]; }
    }
  }
  return { anchor, bo };
}
function famObj(U, bi, fam) {
  const B = U.B[bi]; if (B.fam[fam]) return B.fam[fam];
  const N = U.N; const sig = new Uint8Array(N);
  for (let g = 0; g < N; g++) {
    if (!B.BASE[g]) continue;
    const S1 = B.s1[g] >= 2, S2 = B.s2[g] >= 2, S3 = B.s3[g] > 0;
    let v = false;
    if (fam === 'S1') v = S1; else if (fam === 'S2') v = S2; else if (fam === 'S3') v = S3; else if (fam === 'S4') v = S1 && S3; else if (fam === 'S5') v = B.s5[g] >= 1.5;
    if (v) sig[g] = 1;
  }
  const firstSig = new Int32Array(B.nEp).fill(-1);
  for (let g = 0; g < N; g++) if (sig[g]) { const e = B.ep[g]; if (firstSig[e] < 0) firstSig[e] = g; }
  const noSig = (g) => { if (g < 0 || !B.BASE[g]) return false; const f = firstSig[B.ep[g]]; return f < 0 || f > g; };
  const { anchor: anchorSig, bo: boSig } = computeBO(U, sig, U.RH[B.bd.L]);
  const e2First = new Int32Array(B.nEp).fill(-1);
  for (let g = 0; g < N; g++) if (boSig[g]) { const e = B.ep[anchorSig[g]]; if (e2First[e] < 0) e2First[e] = g; }
  // reference (a) E2-type breakout
  const boRef = new Uint8Array(N);
  for (let g = 0; g < N; g++) if (B.boBase[g] && noSig(B.anchorBase[g])) boRef[g] = 1;
  return (B.fam[fam] = { sig, firstSig, noSig, anchorSig, boSig, e2First, boRef });
}
log('deriving SPOT'); derive(SP);
log('deriving PERP'); derive(PP);

// ------------------------------------------------------------------ outcomes
const HS = [90, 180, 365], KS = [2, 3, 5, 10];
const OUTNAMES = []; for (const k of KS) for (const H of HS) OUTNAMES.push('hit' + k + '_' + H); OUTNAMES.push('death365');
function outcome(U, ge) {
  if (!U.ocache) U.ocache = new Map();
  let r = U.ocache.get(ge); if (r) return r;
  const sg = U.segs[U.segOf[ge]]; const P0 = U.o[ge], m0 = U.ms[ge];
  r = new Float64Array(14).fill(NaN);
  const msB = U.ms[sg.g1]; const del = sg.end === 'delisted';
  let mx = -Infinity, mn = Infinity, g = ge; const mxH = [], mnH = [];
  for (const H of HS) { const end = m0 + H * D; while (g <= sg.g1 && U.ms[g] < end) { if (U.c[g] > mx) mx = U.c[g]; if (U.c[g] < mn) mn = U.c[g]; g++; } mxH.push(mx); mnH.push(mn); }
  HS.forEach((H, hi) => {
    const complete = msB >= m0 + (H - 1) * D || (del && msB < m0 + H * D);
    if (!complete) return;
    KS.forEach((k, ki) => { r[ki * 3 + hi] = mxH[hi] >= k * P0 ? 1 : 0; });
    if (H === 365) { r[12] = ((del && msB < m0 + 365 * D) || mnH[hi] <= 0.2 * P0) ? 1 : 0; r[13] = mxH[hi] / P0; }
  });
  U.ocache.set(ge, r); return r;
}
const ab = (age) => age < 365 ? 0 : age < 730 ? 1 : 2;
const periodOf = (ms) => ms < SPLIT ? 'R' : 'H';

// ------------------------------------------------------------------ Part 1
function decodeV(v) { if (v < 32) return { bi: v >> 3, fam: FAMS[(v >> 1) & 3], entry: v & 1 }; return { bi: (v - 32) >> 1, fam: 'S5', entry: (v - 32) & 1 }; }
function testId(v) { const { bi, fam, entry } = decodeV(v); return BASES[bi].id + '_' + fam + '_E' + (entry + 1); }
// random-reference day lists
function buildRandByDay(U) {
  const byDay = Array.from({ length: NDAYS + 2 }, () => []);
  for (let si = 0; si < U.syms.length; si++) { // symbol order
    for (const sg of U.segs) { if (sg.si !== si) continue;
      for (let g = sg.g0; g < sg.g1; g++) { if (U.day[g + 1] !== U.day[g] + 1) continue; if (!(U.LQ[g] >= 100000) || U.age[g] < 90) continue; byDay[U.day[g]].push(g); }
    }
  }
  return byDay;
}
AMB.push('5.2 random references: "kept rows at ms_e and the next day" read as a kept row at ms_e and a kept row at ms_e + 1 day in the same segment; entry at that next row\'s open.');
AMB.push('5.2 PERP S5 tests: control candidate rows must have non-null OI at the rows needed by the S5 condition — E1: rows e\'−1 and e\'−L; E2: rows a\'−1 and a\'−L of the anchor a\'. Events of S5 tests satisfy this by construction. Random references of S5 tests are not restricted to the OI subset (descriptive).');
AMB.push('5.4 p_rnd / OR_rnd (comparator round 1): p_rnd = mean over the usable events q (same q as p_sig/p_ctl; unmatched events are excluded per 5.2) that have >= 1 non-excluded random reference, of the mean over those references; OR_rnd = OR(p_sig of all usable events, p_rnd); controls vs random = OR(p_ctl of all usable events, p_rnd).');
AMB.push('5.4 bootstrap of OR: if any replicate has a null OR (a zero term), ci_OR is null (count of null replicates reported).');
AMB.push('5.2 balance table: computed over matched events (>= 1 control) and their used controls; "days since the episode\'s first row" = calendar days (ms_e − ms_first)/D; for E2 rows the episode is the anchor\'s episode; WID at a row = ln(RH/RL) of the L-row window ending at that row.');
AMB.push('5.4 subset "delisted-at-end" = event segment end type "delisted"; "USDT-late" = manifest usdtLagDays > 365.');

function twoWay(items) { // items: {d, sym, mon}
  const n = items.length; const res = { n, m: null, t: null, p: 1, G_sym: 0, G_mon: 0, flagged: true, V: null };
  if (!n) return res;
  let s = 0; for (const it of items) s += it.d; const m = s / n; res.m = m;
  const vk = (keyFn) => {
    const mp = new Map(); for (const it of items) { const k = keyFn(it); const e = mp.get(k); if (e) { e.S += it.d; e.n++; } else mp.set(k, { S: it.d, n: 1 }); }
    const keys = [...mp.keys()].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
    let A = 0, Bs = 0, C = 0; for (const k of keys) { const e = mp.get(k); A += e.S * e.S; Bs += e.S * e.n; C += e.n * e.n; }
    const G = keys.length; return { G, V: G > 1 ? G / (G - 1) * (A - 2 * m * Bs + m * m * C) / (n * n) : NaN };
  };
  const a = vk(it => it.sym), b = vk(it => it.mon), c = vk(it => it.sym + '|' + String(it.mon).padStart(6, '0'));
  res.G_sym = a.G; res.G_mon = b.G;
  const V = Math.max(a.V, b.V, a.V + b.V - c.V); res.V = V;
  if (n < 30 || a.G < 10 || b.G < 10 || !(V > 0)) return res;
  res.flagged = false; res.t = m / Math.sqrt(V); res.p = pOneSided(res.t, Math.min(a.G, b.G) - 1);
  return res;
}
const ORf = (ps, pc) => (ps == null || pc == null || ps <= 0 || ps >= 1 || pc <= 0 || pc >= 1) ? null : ps * (1 - pc) / (pc * (1 - ps));
function statsFor(evs, oi, refKey) { // evs: test events; oi outcome index; refKey 'ctl' or 'rnd'
  const items = []; let sy = 0, sc = 0;
  for (const e of evs) {
    const y = e.out[oi]; if (Number.isNaN(y)) continue;
    let s = 0, k = 0; for (const c of e[refKey]) { const yc = c.out[oi]; if (!Number.isNaN(yc)) { s += yc; k++; } }
    if (!k) continue; const cm = s / k; items.push({ d: y - cm, y, cm, sym: e.sym, mon: e.mon, e }); sy += y; sc += cm;
  }
  const tw = twoWay(items); const n = items.length;
  const ps = n ? sy / n : null, pc = n ? sc / n : null;
  return { tw, items, n, ps, pc, OR: ORf(ps, pc) };
}
function fullStats(evs, oi, u, boot) {
  // comparator fix (plan 5.2 "unmatched (excluded)" + 5.4 "Same against random references"): random-reference rates over the
  // usable events q only (same q as p_sig/p_ctl); OR_rnd and controls-vs-random use p_sig / p_ctl of all usable events.
  const sc = statsFor(evs, oi, 'ctl'), sr = statsFor(sc.items.map(i => i.e), oi, 'rnd');
  const pRnd = sr.n ? sr.pc : null;
  const out = { n: sc.n, G_sym: sc.tw.G_sym, G_mon: sc.tw.G_mon, p_sig: sc.ps, p_ctl: sc.pc, m: sc.tw.m, t: sc.tw.t, p: sc.tw.p, flagged: sc.tw.flagged, OR: sc.OR,
    n_rnd: sr.n, p_sig_rndset: sr.ps, p_rnd: pRnd, m_rnd: sr.tw.m, t_rnd: sr.tw.t, p_rnd_test: sr.tw.p, OR_rnd: pRnd == null ? null : ORf(sc.ps, pRnd) };
  // controls vs random
  out.ctl_vs_rnd = { n: sr.n, p_ctl: sc.pc, p_rnd: pRnd, OR: pRnd == null ? null : ORf(sc.pc, pRnd) };
  if (boot && sc.n) {
    const syms = [...new Set(sc.items.map(i => i.sym))].sort();
    const per = new Map(syms.map(s => [s, { d: 0, y: 0, c: 0, n: 0 }]));
    for (const it of sc.items) { const p = per.get(it.sym); p.d += it.d; p.y += it.y; p.c += it.cm; p.n++; }
    const arr = syms.map(s => per.get(s)); const G = arr.length; const rng = mulberry32(20261212 + u);
    const ms = [], ors = []; let orNull = 0;
    for (let b = 0; b < 1000; b++) { let d = 0, y = 0, c = 0, n = 0; for (let k = 0; k < G; k++) { const p = arr[Math.floor(rng() * G)]; d += p.d; y += p.y; c += p.c; n += p.n; } ms.push(d / n); const o = ORf(y / n, c / n); if (o == null) orNull++; else ors.push(o); }
    ms.sort((a, b) => a - b); out.ci_m = [ms[25], ms[974]];
    if (orNull === 0) { ors.sort((a, b) => a - b); out.ci_OR = [ors[25], ors[974]]; } else { out.ci_OR = null; out.ci_OR_null_replicates = orNull; }
  }
  return out;
}
function roundStats(s) { const o = {}; for (const [k, v] of Object.entries(s)) { if (k === 't' || k === 't_rnd') o[k] = r4(v); else if (Array.isArray(v)) o[k] = v.map(r8); else if (typeof v === 'number') o[k] = Number.isInteger(v) && !['m', 'p', 'OR'].includes(k) ? v : r8(v); else if (v && typeof v === 'object') o[k] = roundStats(v); else o[k] = v; } return o; }

const csvRows = [];
function runPart1(U, isPerp) {
  const randByDay = buildRandByDay(U);
  const vs = isPerp ? [...Array(40).keys()] : [...Array(32).keys()];
  const tests = [];
  for (const v of vs) {
    const { bi, fam, entry } = decodeV(v); const B = U.B[bi]; const F = famObj(U, bi, fam); const L = B.bd.L;
    const u = isPerp ? 100 + v : v; const id = testId(v);
    // events
    const evs = []; let noEntry = 0; const noEntryP = { R: 0, H: 0 };
    for (let e = 0; e < B.nEp; e++) {
      const row = entry === 0 ? F.firstSig[e] : (F.firstSig[e] >= 0 ? F.e2First[e] : -1); if (row < 0) continue;
      const sg = U.segs[B.epSeg[e]]; if (row + 1 > sg.g1) { noEntry++; continue; }
      evs.push({ g: row, ep: e });
    }
    if (evs.length >= 100000) die('too many events ' + id);
    evs.sort((a, b) => U.ms[a.g] - U.ms[b.g] || (U.symOfRow[a.g] - U.symOfRow[b.g]));
    // qualifying control rows by day
    const oiOk = (a) => a - L >= 0 && !Number.isNaN(U.oi[a - 1]) && !Number.isNaN(U.oi[a - L]) && U.segOf[a - L] === U.segOf[a];
    const byDay = Array.from({ length: NDAYS + 2 }, () => []);
    for (let g = 0; g < U.N; g++) {
      if (g + 1 >= U.N || U.segOf[g + 1] !== U.segOf[g]) continue;
      if (entry === 0) { if (!F.noSig(g)) continue; if (fam === 'S5' && !oiOk(g)) continue; byDay[U.day[g]].push({ g, ep: B.ep[g] }); }
      else { if (!F.boRef[g]) continue; const a = B.anchorBase[g]; if (fam === 'S5' && !oiOk(a)) continue; byDay[U.day[g]].push({ g, ep: B.ep[a] }); }
    }
    const used = new Uint8Array(B.nEp); const unmatched = { R: 0, H: 0 };
    evs.forEach((ev, q) => {
      ev.q = q; ev.sym = U.syms[U.symOfRow[ev.g]]; ev.si = U.symOfRow[ev.g]; ev.ms = U.ms[ev.g]; ev.entryG = ev.g + 1; ev.mon = monthKey(ev.ms);
      ev.period = periodOf(U.ms[ev.entryG]); ev.out = outcome(U, ev.entryG);
      const de = U.day[ev.g], abE = ab(U.age[ev.g]);
      const best = new Map();
      for (let dd = Math.max(0, de - 15); dd <= Math.min(NDAYS - 1, de + 15); dd++) for (const r of byDay[dd]) {
        if (U.symOfRow[r.g] === ev.si || used[r.ep] || ab(U.age[r.g]) !== abE) continue;
        const dist = Math.abs(dd - de); const b = best.get(r.ep);
        if (!b || dist < b.dist || (dist === b.dist && U.ms[r.g] < U.ms[b.g])) best.set(r.ep, { g: r.g, ep: r.ep, dist });
      }
      const cands = [...best.values()].sort((a, b) => (U.symOfRow[a.g] - U.symOfRow[b.g]) || (U.ms[a.g] - U.ms[b.g]));
      shuffle(cands, mulberry32(20261210 + 100000 * u + q));
      ev.ctl = cands.slice(0, 5).map(c => { used[c.ep] = 1; return { g: c.g, ep: c.ep, entryG: c.g + 1, out: outcome(U, c.g + 1) }; });
      if (!ev.ctl.length) unmatched[ev.period]++;
      const rl = randByDay[de].filter(g => U.symOfRow[g] !== ev.si);
      shuffle(rl, mulberry32(1000000000 + 100000 * u + q));
      ev.rnd = rl.slice(0, 5).map(g => ({ g, entryG: g + 1, out: outcome(U, g + 1) }));
    });
    // csv rows
    const half = (s) => isPerp ? '' : halfOf.get(s);
    const rowCsv = (role, q, g, ge) => { const sym = U.syms[U.symOfRow[g]]; const sg = U.segs[U.segOf[g]]; const o = outcome(U, ge); const f = (x) => Number.isNaN(x) ? '' : (Number.isInteger(x) ? String(x) : String(r8(x))); return [U.name, id, role, q, sym, sg.no, U.ms[g], U.ms[ge], U.o[ge], U.age[g], periodOf(U.ms[ge]), half(sym), ...Array.from(o.subarray(0, 13)).map(f), f(o[13])].join(','); };
    for (const ev of evs) { csvRows.push(rowCsv('event', ev.q, ev.g, ev.entryG)); for (const c of ev.ctl) csvRows.push(rowCsv('control', ev.q, c.g, c.entryG)); for (const c of ev.rnd) csvRows.push(rowCsv('random', ev.q, c.g, c.entryG)); }
    tests.push({ v, u, id, bi, fam, entry, evs, noEntry, unmatched });
  }
  return tests;
}
function epOfRow(U, B, g, entry, F) { if (B.BASE[g]) return B.ep[g]; const a = entry === 0 ? -1 : B.anchorBase[g]; return a >= 0 ? B.ep[a] : -1; }
function balanceTable(U, t) {
  const B = U.B[t.bi]; const L = B.bd.L;
  const desc = (g, ep) => ({ LQ: U.LQ[g], DD: U.DD[g], WID: Math.log(U.RH[L][g] / U.RL[L][g]), age: U.age[g], days: ep >= 0 ? (U.ms[g] - U.ms[B.epFirst[ep]]) / D : NaN });
  const E = [], C = [], ratios = [];
  for (const ev of t.evs) { if (!ev.ctl.length) continue; E.push(desc(ev.g, ev.ep)); const lqs = []; for (const c of ev.ctl) { C.push(desc(c.g, c.ep)); lqs.push(U.LQ[c.g]); } ratios.push(U.LQ[ev.g] / medianOf(lqs)); }
  const sm = (arr, k) => { const xs = arr.map(x => x[k]).filter(x => Number.isFinite(x)); if (!xs.length) return { median: null, mean: null }; let s = 0; for (const x of xs) s += x; return { median: r8(medianOf(xs)), mean: r8(s / xs.length) }; };
  const o = { n_events: E.length, n_controls: C.length, events: {}, controls: {} };
  for (const k of ['LQ', 'DD', 'WID', 'age', 'days']) { o.events[k] = sm(E, k); o.controls[k] = sm(C, k); }
  o.median_LQ_ratio_event_to_controls = ratios.length ? r8(medianOf(ratios)) : null;
  return o;
}
function part1Report(U, tests, isPerp) {
  const PRIM = 4; // hit3_365 index: k=3 (ki=1)*3 + H=365 (hi=2) = 5
  const oiPrim = OUTNAMES.indexOf('hit3_365');
  const res = [];
  for (const t of tests) {
    const s = fullStats(t.evs, oiPrim, t.u, true);
    const sub = (flt) => { const ev = t.evs.filter(flt); const x = fullStats(ev, oiPrim, t.u, false); return { n: x.n, G_sym: x.G_sym, G_mon: x.G_mon, p_sig: x.p_sig, p_ctl: x.p_ctl, m: x.m, t: x.t, p: x.p, OR: x.OR, flagged: x.flagged }; };
    const subsets = { R: sub(e => e.period === 'R'), H: sub(e => e.period === 'H') };
    if (!isPerp) {
      subsets.K1 = sub(e => halfOf.get(e.sym) === 'K1'); subsets.K2 = sub(e => halfOf.get(e.sym) === 'K2');
      subsets.without_entries_2020_2021 = sub(e => { const y = yearOf(U.ms[e.entryG]); return y !== 2020 && y !== 2021; });
      subsets.usdt_late = sub(e => (spotMan.get(e.sym).usdtLagDays || 0) > 365); subsets.usdt_not_late = sub(e => !((spotMan.get(e.sym).usdtLagDays || 0) > 365));
      subsets.delisted_at_end = sub(e => U.segs[U.segOf[e.g]].end === 'delisted'); subsets.not_delisted_at_end = sub(e => U.segs[U.segOf[e.g]].end !== 'delisted');
      const yrs = [...new Set(t.evs.map(e => yearOf(e.ms)))].sort(); subsets.by_year = {}; for (const y of yrs) subsets.by_year[y] = sub(e => yearOf(e.ms) === y);
    }
    const outcomes = {};
    OUTNAMES.forEach((nm, oi) => { const x = fullStats(t.evs, oi, t.u, false); outcomes[nm] = { n: x.n, p_sig: x.p_sig, p_ctl: x.p_ctl, p_rnd: x.p_rnd, m: x.m, t: x.t, p: x.p, OR: x.OR, OR_rnd: x.OR_rnd }; });
    const mmq = (arr) => { const xs = arr.filter(x => Number.isFinite(x)).sort((a, b) => a - b); return { n: xs.length, q50: r8(quantNR(xs, 0.5)), q75: r8(quantNR(xs, 0.75)), q90: r8(quantNR(xs, 0.9)), q99: r8(quantNR(xs, 0.99)) }; };
    const mm = { events: mmq(t.evs.map(e => e.out[13])), controls: mmq(t.evs.flatMap(e => e.ctl.map(c => c.out[13]))), random: mmq(t.evs.flatMap(e => e.rnd.map(c => c.out[13]))) };
    const usable = { R: 0, H: 0 }; for (const it of statsFor(t.evs, oiPrim, 'ctl').items) usable[it.e.period]++;
    res.push(Object.assign({ v: t.v, id: t.id, events: t.evs.length, no_entry: t.noEntry, unmatched: t.unmatched, usable_by_period: usable }, roundStats(s), { subsets: roundStats(subsets), outcomes: roundStats(outcomes), mm365: mm, balance: balanceTable(U, t) }));
  }
  return res;
}
function baseRates(U) {
  const out = [];
  const summarize = (list) => { // list of {entryG, ms}
    const o = { n: list.length }; OUTNAMES.forEach((nm, oi) => { let s = 0, k = 0; for (const x of list) { const y = outcome(U, x.entryG)[oi]; if (!Number.isNaN(y)) { s += y; k++; } } o[nm] = { n: k, rate: k ? r8(s / k) : null }; });
    const mm = list.map(x => outcome(U, x.entryG)[13]).filter(Number.isFinite).sort((a, b) => a - b); o.mm365 = { n: mm.length, q50: r8(quantNR(mm, .5)), q75: r8(quantNR(mm, .75)), q90: r8(quantNR(mm, .9)), q99: r8(quantNR(mm, .99)) }; return o;
  };
  const split = (list) => { const o = { all: summarize(list), R: summarize(list.filter(x => periodOf(U.ms[x.entryG]) === 'R')), H: summarize(list.filter(x => periodOf(U.ms[x.entryG]) === 'H')), by_year: {} }; const yrs = [...new Set(list.map(x => yearOf(x.ms)))].sort(); for (const y of yrs) o.by_year[y] = summarize(list.filter(x => yearOf(x.ms) === y)); return o; };
  for (const B of U.B) {
    const syms = new Set(); let del = 0; const firsts = [];
    for (let e = 0; e < B.nEp; e++) { const sg = U.segs[B.epSeg[e]]; syms.add(sg.si); if (U.symEnd[sg.si] === 'delisted') del++; const f = B.epFirst[e]; if (f + 1 <= sg.g1) firsts.push({ entryG: f + 1, ms: U.ms[f] }); }
    out.push({ base: B.bd.id, base_true_rows: B.nBase, episodes: B.nEp, symbols_with_episode: syms.size, share_episodes_symbol_delisted: r8(B.nEp ? del / B.nEp : null), episode_first_rows_with_entry: firsts.length, rates: split(firsts) });
  }
  const rnd = []; for (const sg of U.segs) for (let g = sg.g0; g < sg.g1; g++) if (DOM[U.day[g]] === 1 && U.LQ[g] >= 100000 && U.age[g] >= 90) rnd.push({ entryG: g + 1, ms: U.ms[g] });
  return { per_base: out, random_coin_days: Object.assign({ n: rnd.length }, split(rnd)) };
}
AMB.push('5.5 base rates by year use the year of the episode first row / coin-day (decision row), by period use the entry day; "symbols that ended delisted" = the symbol\'s last kept segment has end type "delisted"; random coin-day entry = next kept row of the segment.');

log('Part 1 SPOT'); const P1S = runPart1(SP, false);
log('Part 1 PERP'); const P1P = runPart1(PP, true);
log('Part 1 stats');
const p1spot = part1Report(SP, P1S, false), p1perp = part1Report(PP, P1P, true);
// BH over 32 SPOT primary tests
// use unrounded p for BH
const pRaw = P1S.map(t => fullStats(t.evs, OUTNAMES.indexOf('hit3_365'), t.u, false));
const ord = pRaw.map((s, i) => ({ i, p: s.p })).sort((a, b) => a.p - b.p || a.i - b.i);
let kStar = 0; ord.forEach((x, k) => { if (x.p <= 0.05 * (k + 1) / 32) kStar = k + 1; });
const bhSet = new Set(ord.slice(0, kStar).map(x => x.i));
p1spot.forEach((t, i) => { t.bh = bhSet.has(i); });
log('BH k*', kStar);

// ------------------------------------------------------------------ Part 2 (SPOT)
log('Part 2 setup');
const dayOf = (s) => dayIdxOfMs(Date.parse(s + 'T00:00:00Z'));
const CELLS = [
  { id: 'R', start: dayOf('2018-01-01'), end: dayOf('2023-12-31'), coins: SPOT_SYMS },
  { id: 'H', start: dayOf('2024-01-01'), end: dayOf('2026-11-30'), coins: SPOT_SYMS },
  { id: 'K1', start: dayOf('2018-01-01'), end: dayOf('2026-11-30'), coins: K1 },
  { id: 'K2', start: dayOf('2018-01-01'), end: dayOf('2026-11-30'), coins: K2 },
  { id: 'RK1', start: dayOf('2018-01-01'), end: dayOf('2023-12-31'), coins: K1 },
  { id: 'RK2', start: dayOf('2018-01-01'), end: dayOf('2023-12-31'), coins: K2 },
  { id: 'HK1', start: dayOf('2024-01-01'), end: dayOf('2026-11-30'), coins: K1 },
  { id: 'HK2', start: dayOf('2024-01-01'), end: dayOf('2026-11-30'), coins: K2 },
];
for (const c of CELLS) { c.mask = new Uint8Array(SP.syms.length); for (const s of c.coins) c.mask[SP.symIdx.get(s)] = 1; }
const U2 = SP;
// tradable Sunday rows
const sundayRows = new Map();
for (let d = 0; d < NDAYS; d++) { if (DOW[d] !== 0) continue; const arr = []; for (let si = 0; si < U2.syms.length; si++) { const g = U2.rowAt[si][d]; if (g < 0) continue; const g2 = U2.rowAt[si][d + 1]; if (g2 !== g + 1 || U2.segOf[g2] !== U2.segOf[g]) continue; arr.push(g); } sundayRows.set(d, arr); }
const byPriority = (a, b) => (U2.LQ[b] - U2.LQ[a]) || (U2.symOfRow[a] - U2.symOfRow[b]);
function e2At(g, bo, anchor, okAnchor) { // exists j in [d-6, d] same segment, bo[j], c_d > RH_a
  const sg = U2.segs[U2.segOf[g]]; const d = U2.day[g]; const RH = this;
  for (let j = g; j >= sg.g0 && U2.day[j] >= d - 6; j--) { if (!bo[j]) continue; const a = anchor[j]; if (okAnchor && !okAnchor(a)) continue; if (U2.c[g] > RH[a]) return true; }
  return false;
}
const candCache = new Map();
function candidates(kind, bi, fam, entry) { // kind: var | ref | s0
  const key = kind + bi + fam + entry; if (candCache.has(key)) return candCache.get(key);
  const B = U2.B[bi], RH = U2.RH[B.bd.L]; const F = kind === 's0' ? null : famObj(U2, bi, fam);
  const mp = new Map();
  for (const [d, rows] of sundayRows) {
    const arr = [];
    for (const g of rows) {
      let ok = false;
      if (kind === 'var') ok = entry === 0 ? !!F.sig[g] : e2At.call(RH, g, F.boSig, F.anchorSig, null);
      else if (kind === 'ref') ok = entry === 0 ? F.noSig(g) : e2At.call(RH, g, F.boRef, B.anchorBase, null);
      else ok = entry === 0 ? !!B.BASE[g] : e2At.call(RH, g, B.boBase, B.anchorBase, null);
      if (ok) arr.push(g);
    }
    if (arr.length) mp.set(d, arr.sort(byPriority));
  }
  candCache.set(key, mp); return mp;
}
const poolCache = new Map();
function pools(bi) { if (poolCache.has(bi)) return poolCache.get(bi); const B = U2.B[bi]; const mp = new Map(); for (const [d, rows] of sundayRows) { const arr = rows.filter(g => B.BASE[g]); if (arr.length) mp.set(d, arr); } poolCache.set(bi, mp); return mp; }
AMB.push('6.2 E2 candidates at d: any row j of the same segment with ms_j in [d−6 days, d] (by calendar day), BO_j true and c_d > RH of that j\'s anchor; (a) E2-type uses BO\' (anchor = latest base row satisfying "no signal so far"), S0 uses the base-anchored breakout.');
AMB.push('6.2 X3: the 10 look-back rows must all be inside the segment (as written), otherwise no Donchian exit that day; X3 has no time limit. X4: stop checked at the close of every row from the entry row; if a stop is pending, the exit reason is "stop" even if the time exit falls on the same open.');
AMB.push('6.4 positions_A.csv pnl_stressed for a main-run position = −(amount invested) if the exit reason is delisted or cut, else = pnl (the stressed run itself is a separate simulation whose metrics are in part2_A.json).');
AMB.push('6.4 turnover = (sum of buy amounts + sum of gross sale values qty·price, excluding period_end marks) / mean daily close equity / (N/365.25). Positions per month = positions / (N·12/365.25).');
AMB.push('6.5 null: on an entry day the random portfolio draws all min(n_t, free slots, |pool|) coins first, then buys them in draw order applying the same S < T/2 stop rule. Pool rows need a kept row at d and at t = d+1 in the same segment, like candidates; "not held" = held after the close of d.');

function simulate(o) {
  // o: {cell, cands (Map d->[g]) | null, nullCfg {nSched Map t->n, pools, rng}, exit 1..4, stressed, neutral Set, kind, id, record}
  const { cell } = o; const U = U2; const start = cell.start, end = cell.end; const mask = cell.mask;
  const H = (o.exit === 1 || o.exit === 4) ? 365 : (o.exit === 2 ? 180 : 0);
  let cash = 1; const pos = []; const N = end - start + 1; const eq = new Float64Array(N); const closed = []; const opens = new Map();
  let buyNotional = 0, sellNotional = 0, sumOpen = 0, sumInv = 0;
  const sell = (p, px, ms, reason, valuePx) => { const proceeds = p.qty * valuePx * (1 - FEE); cash += proceeds; sellNotional += p.qty * valuePx; closed.push({ p, exit_ms: ms, exit_px: valuePx, reason, proceeds }); };
  for (let t = start; t <= end; t++) {
    const monday = DOW[t] === 1;
    const heldAtD = monday ? new Set(pos.map(p => p.si)) : null;
    // (1) exits at the open
    for (let i = pos.length - 1; i >= 0; i--) {
      const p = pos[i]; const g = U.rowAt[p.si][t]; if (g < 0 || g < p.g0 || g > p.g1 || g <= p.lastG) continue;
      let reason = null; if (p.pend) reason = p.pend; else if (H && U.ms[g] >= p.entryMs + H * D) reason = 'hold';
      if (reason) { sell(p, U.o[g], U.ms[g], reason, p.neutral ? p.entryPx : U.o[g]); pos.splice(i, 1); }
    }
    // (2) buys
    if (monday) {
      const d = t - 1; const Ed = d < start ? 1 : eq[d - start]; const T = Ed / 20;
      let free = 20 - pos.length; let list = [];
      if (o.nullCfg) {
        const nt = o.nullCfg.nSched.get(t) || 0;
        if (nt > 0) { const pool = (o.nullCfg.pools.get(d) || []).filter(g => mask[U.symOfRow[g]] && !heldAtD.has(U.symOfRow[g])); const k = Math.min(nt, free, pool.length); for (let i = 0; i < k; i++) { const j = Math.floor(o.nullCfg.rng() * pool.length); list.push(pool[j]); pool.splice(j, 1); } }
      } else list = (o.cands.get(d) || []).filter(g => mask[U.symOfRow[g]] && !heldAtD.has(U.symOfRow[g]));
      let nOpen = 0;
      for (const g of list) {
        if (free <= 0) break; const S = Math.min(T, cash); if (S < T / 2) break;
        const ge = g + 1; const px = U.o[ge]; const qty = S * (1 - FEE) / px; cash -= S; buyNotional += S;
        const sg = U.segs[U.segOf[ge]]; const si = U.symOfRow[ge];
        const neutral = !!(o.neutral && o.neutral.has(si + '|' + U.ms[ge]));
        pos.push({ si, g0: sg.g0, g1: sg.g1, end: sg.end, segNo: sg.no, entryG: ge, entryMs: U.ms[ge], entryPx: px, qty, S, lastG: -1, lc: px, pend: null, decisionMs: U.ms[g], neutral });
        free--; nOpen++;
      }
      if (nOpen) opens.set(t, nOpen);
    }
    // (3) mark at the close, exit checks
    for (let i = pos.length - 1; i >= 0; i--) {
      const p = pos[i]; const g = U.rowAt[p.si][t]; if (g < 0 || g < p.g0 || g > p.g1 || g < p.entryG) continue;
      p.lastG = g; p.lc = p.neutral ? p.entryPx : U.c[g];
      if (o.exit === 3 && !p.pend && g - 10 >= p.g0) { let mn = Infinity; for (let j = g - 10; j < g; j++) if (U.l[j] < mn) mn = U.l[j]; if (U.c[g] < mn) p.pend = 'donchian'; }
      if (o.exit === 4 && !p.pend && U.c[g] <= 0.5 * p.entryPx) p.pend = 'stop';
      if (g === p.g1 && p.end !== 'end_of_data') {
        const dead = (p.end === 'delisted' || p.end === 'cut');
        const vpx = p.neutral ? p.entryPx : ((o.stressed && dead) ? 0 : U.c[g]);
        sell(p, U.c[g], U.ms[g], p.end, vpx); pos.splice(i, 1);
      }
    }
    let val = 0; for (const p of pos) val += p.qty * p.lc;
    const E = cash + val; eq[t - start] = E; sumOpen += pos.length; sumInv += E > 0 ? val / E : 0;
  }
  const endMs = MS0 + end * D;
  const openAtEnd = pos.map(p => ({ p, exit_ms: endMs, exit_px: p.lc, reason: 'period_end', proceeds: p.qty * p.lc * (1 - FEE) }));
  const all = closed.concat(openAtEnd).map(x => { const pnl = x.proceeds - x.p.S; return { si: x.p.si, sym: U.syms[x.p.si], segNo: x.p.segNo, decision_ms: x.p.decisionMs, entry_ms: x.p.entryMs, entry_px: x.p.entryPx, qty: x.p.qty, exit_ms: x.exit_ms, exit_px: x.exit_px, reason: x.reason, S: x.p.S, net_ret: x.proceeds / x.p.S - 1, pnl, pnl_stressed: (x.reason === 'delisted' || x.reason === 'cut') ? -x.p.S : pnl }; });
  all.sort((a, b) => a.entry_ms - b.entry_ms || a.si - b.si);
  return { eq, positions: all, opens, buyNotional, sellNotional, meanOpen: sumOpen / N, meanInv: sumInv / N, start, end };
}
function metrics(r, full) {
  const { eq, start, end } = r; const N = end - start + 1; const E = eq[N - 1];
  const cagr = Math.pow(E, 365.25 / N) - 1;
  let peak = 1, mdd = 0, s = 0; for (let i = 0; i < N; i++) { if (eq[i] > peak) peak = eq[i]; const dd = eq[i] / peak - 1; if (dd < mdd) mdd = dd; s += eq[i]; }
  const o = { final_equity: r8(E), CAGR: r8(cagr), maxDD: r8(mdd), cagr_over_absdd: mdd < 0 ? r8(cagr / Math.abs(mdd)) : null, positions: r.positions.length };
  if (!full) return o;
  const years = {}; let prevE = 1; for (let i = 0; i < N; i++) { const y = yearOf(MS0 + (start + i) * D); const last = i === N - 1 || yearOf(MS0 + (start + i + 1) * D) !== y; if (last) { years[y] = r8(eq[i] / prevE - 1); prevE = eq[i]; } }
  const P = r.positions; const rets = P.map(p => p.net_ret).sort((a, b) => a - b);
  const wins = P.filter(p => p.net_ret > 0), losses = P.filter(p => p.net_ret <= 0);
  const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const byPnl = [...P].sort((a, b) => b.pnl - a.pnl || (a.sym < b.sym ? -1 : a.sym > b.sym ? 1 : 0) || a.entry_ms - b.entry_ms);
  let sAll = 0; for (const p of P) sAll += p.pnl; let s5 = 0; for (const p of byPnl.slice(0, 5)) s5 += p.pnl;
  const reasons = {}; for (const p of P) { const x = reasons[p.reason] || (reasons[p.reason] = { n: 0, s: 0 }); x.n++; x.s += p.net_ret; }
  for (const k of Object.keys(reasons)) reasons[k] = { n: reasons[k].n, mean_ret: r8(reasons[k].s / reasons[k].n) };
  Object.assign(o, { calendar_years: years, symbols: new Set(P.map(p => p.sym)).size, positions_per_month: r8(P.length / (N * 12 / 365.25)), mean_open_positions: r8(r.meanOpen), mean_invested_share: r8(r.meanInv),
    pct_winning: P.length ? r8(wins.length / P.length) : null, mean_win: r8(mean(wins.map(p => p.net_ret))), mean_loss: r8(mean(losses.map(p => p.net_ret))), median_ret: r8(P.length ? medianOf(rets) : null), max_ret: P.length ? r8(rets[rets.length - 1]) : null,
    top5_profit_share: sAll > 0 ? r8(s5 / sAll) : null, top5_pnl_sum: r8(s5), all_pnl_sum: r8(sAll), turnover: r8((r.buyNotional + r.sellNotional) / (s / N) / (N / 365.25)), exits_by_reason: reasons });
  return o;
}
const posCsv = ['kind,id,cell,exit,symbol,seg,decision_ms,entry_ms,entry_px,qty,exit_ms,exit_px,reason,net_ret,pnl,pnl_stressed'];
const addPos = (kind, id, cell, exit, r) => { for (const p of r.positions) posCsv.push([kind, id, cell, exit, p.sym, p.segNo, p.decision_ms, p.entry_ms, p.entry_px, r8(p.qty), p.exit_ms, p.exit_px, p.reason, r8(p.net_ret), r8(p.pnl), r8(p.pnl_stressed)].join(',')); };

// benchmarks
function benchB(cell) {
  const U = U2; let cash = 1; const hold = new Map(); const N = cell.end - cell.start + 1; const eq = new Float64Array(N); let lastE = 1; let nReb = 0;
  for (let t = cell.start; t <= cell.end; t++) {
    if (DOM[t] === 1) {
      const elig = []; for (let si = 0; si < U.syms.length; si++) { if (!cell.mask[si]) continue; const g = U.rowAt[si][t]; if (g < 0) continue; const gp = g - 1; if (gp < 0 || U.segOf[gp] !== U.segOf[g] || U.day[gp] !== t - 1) continue; if (!(U.LQ[gp] >= 100000) || U.age[gp] < 31) continue; elig.push(g); }
      const pxNow = (si, h) => { const g = U.rowAt[si][t]; return (g >= 0 && g >= h.g0 && g <= h.g1) ? U.o[g] : h.lc; };
      let V = cash; const cur = new Map(); for (const [si, h] of hold) { const val = h.qty * pxNow(si, h); V += val; cur.set(si, val); }
      const n = elig.length; let TO = 0; const tgt = new Map(elig.map(g => [U.symOfRow[g], n ? 1 / n : 0]));
      const keys = new Set([...cur.keys(), ...tgt.keys()]); const sorted = [...keys].sort((a, b) => a - b);
      for (const si of sorted) TO += Math.abs((tgt.get(si) || 0) - (V > 0 ? (cur.get(si) || 0) / V : 0));
      const V2 = V * (1 - FEE * TO); hold.clear();
      if (n) { cash = 0; for (const g of elig) { const sg = U.segs[U.segOf[g]]; hold.set(U.symOfRow[g], { qty: (V2 / n) / U.o[g], lc: U.o[g], g0: sg.g0, g1: sg.g1, end: sg.end }); } } else cash = V2;
      nReb++;
    }
    for (const [si, h] of [...hold]) { const g = U.rowAt[si][t]; if (g < 0 || g < h.g0 || g > h.g1) continue; h.lc = U.c[g]; if (g === h.g1 && h.end !== 'end_of_data') { cash += h.qty * U.c[g] * (1 - FEE); hold.delete(si); } }
    let val = 0; for (const h of hold.values()) val += h.qty * h.lc; eq[t - cell.start] = cash + val;
  }
  return { eq, positions: [], start: cell.start, end: cell.end, rebalances: nReb };
}
AMB.push('6.3 (b): eligibility decision row = the kept row at t−1 in the same segment as the coin\'s row at t (LQ >= 100,000, age >= 31 there); held coins valued at the open of t (last close if no row at t); coins dropped at a rebalance are sold inside the turnover cost; turnover sums over the union in ascending symbol order.');
function benchC(cell) {
  const N = cell.end - cell.start + 1; const eq = new Float64Array(N); const g0 = BTC.rowAt[cell.start]; const qty = (1 - FEE) / BTC.open[g0]; let lc = BTC.open[g0];
  for (let t = cell.start; t <= cell.end; t++) { const g = BTC.rowAt[t]; if (g >= 0) lc = BTC.close[g]; eq[t - cell.start] = qty * lc; }
  return { eq, positions: [], start: cell.start, end: cell.end };
}
// Donchian 20/10 state per SPOT row (clipped look-back; first kept row of a segment: no change)
const DST = new Uint8Array(U2.N);
for (const sg of U2.segs) { let st = 0; for (let g = sg.g0; g <= sg.g1; g++) { if (g > sg.g0) { let hh = -Infinity, ll = Infinity; for (let j = Math.max(sg.g0, g - 20); j < g; j++) if (U2.h[j] > hh) hh = U2.h[j]; for (let j = Math.max(sg.g0, g - 10); j < g; j++) if (U2.l[j] < ll) ll = U2.l[j]; if (st === 0 && U2.c[g] > hh) st = 1; else if (st === 1 && U2.c[g] < ll) st = 0; } DST[g] = st; } }
AMB.push('6.3 (d): Donchian look-backs clipped to the segment (general clipping rule); state starts "out" at the first kept row (no change on that row). Basket = 10 cell coins with the largest LQ at their row at t−1 (age >= 60), ties by symbol. Each day, a basket coin with state "in" at its row t−1 (same segment as its row t), not held, is bought at the open of t with min(E_{t−1}/10, cash) if > 0 (basket order); held coins are sold at the next row\'s open after their state turns out, or at the month-start open if they leave the basket (last close if no row that day); segment ends per 6.2.');
function benchD(cell) {
  const U = U2; let cash = 1; const pos = new Map(); const N = cell.end - cell.start + 1; const eq = new Float64Array(N); let basket = []; const closed = []; let buyN = 0, sellN = 0, sumOpen = 0, sumInv = 0;
  const sell = (si, p, px, ms, reason) => { const pr = p.qty * px * (1 - FEE); cash += pr; sellN += p.qty * px; closed.push({ p, exit_ms: ms, exit_px: px, reason, proceeds: pr }); pos.delete(si); };
  for (let t = cell.start; t <= cell.end; t++) {
    if (DOM[t] === 1) { const c = []; for (let si = 0; si < U.syms.length; si++) { if (!cell.mask[si]) continue; const gp = U.rowAt[si][t - 1]; if (gp < 0 || U.age[gp] < 60 || !Number.isFinite(U.LQ[gp])) continue; c.push(gp); } c.sort(byPriority); basket = c.slice(0, 10).map(g => U.symOfRow[g]); }
    // (1) sells at open
    for (const [si, p] of [...pos].sort((a, b) => a[0] - b[0])) {
      const g = U.rowAt[si][t]; const has = g >= 0 && g >= p.g0 && g <= p.g1 && g > p.lastG;
      if (p.pend && has) { sell(si, p, U.o[g], U.ms[g], 'donchian'); continue; }
      if (DOM[t] === 1 && !basket.includes(si)) sell(si, p, has ? U.o[g] : p.lc, MS0 + t * D, 'basket');
    }
    // (2) buys
    const Ed = t - 1 < cell.start ? 1 : eq[t - 1 - cell.start];
    for (const si of basket) { if (pos.has(si)) continue; const g = U.rowAt[si][t]; if (g < 0) continue; const gp = g - 1; if (gp < 0 || U.segOf[gp] !== U.segOf[g] || U.day[gp] !== t - 1 || !DST[gp]) continue; const amt = Math.min(Ed / 10, cash); if (!(amt > 0)) continue; const sg = U.segs[U.segOf[g]]; cash -= amt; buyN += amt; pos.set(si, { si, qty: amt * (1 - FEE) / U.o[g], S: amt, entryPx: U.o[g], entryMs: U.ms[g], decisionMs: U.ms[gp], g0: sg.g0, g1: sg.g1, end: sg.end, segNo: sg.no, lc: U.o[g], lastG: -1, pend: false }); }
    // (3) close
    for (const [si, p] of [...pos]) { const g = U.rowAt[si][t]; if (g < 0 || g < p.g0 || g > p.g1) continue; p.lastG = g; p.lc = U.c[g]; if (!DST[g]) p.pend = true; if (g === p.g1 && p.end !== 'end_of_data') sell(si, p, U.c[g], U.ms[g], p.end); }
    let val = 0; for (const p of pos.values()) val += p.qty * p.lc; const E = cash + val; eq[t - cell.start] = E; sumOpen += pos.size; sumInv += E > 0 ? val / E : 0;
  }
  const endMs = MS0 + cell.end * D;
  const all = closed.concat([...pos.values()].map(p => ({ p, exit_ms: endMs, exit_px: p.lc, reason: 'period_end', proceeds: p.qty * p.lc * (1 - FEE) }))).map(x => { const pnl = x.proceeds - x.p.S; return { si: x.p.si, sym: U.syms[x.p.si], segNo: x.p.segNo, decision_ms: x.p.decisionMs, entry_ms: x.p.entryMs, entry_px: x.p.entryPx, qty: x.p.qty, exit_ms: x.exit_ms, exit_px: x.exit_px, reason: x.reason, S: x.p.S, net_ret: x.proceeds / x.p.S - 1, pnl, pnl_stressed: (x.reason === 'delisted' || x.reason === 'cut') ? -x.p.S : pnl }; });
  all.sort((a, b) => a.entry_ms - b.entry_ms || a.si - b.si);
  return { eq, positions: all, buyNotional: buyN, sellNotional: sellN, meanOpen: sumOpen / N, meanInv: sumInv / N, start: cell.start, end: cell.end };
}

log('Part 2 runs');
const EXITS = ['X1', 'X2', 'X3', 'X4'];
const P2 = { variants: {}, ref_a: {}, s0: {}, benchmarks: {}, top5_neutralised: {} };
const mainX1 = {}; // id|cell -> result
const portfolios = [];
for (let v = 0; v < 32; v++) { const { bi, fam, entry } = decodeV(v); portfolios.push({ kind: 'var', id: testId(v), v, bi, fam, entry }); portfolios.push({ kind: 'ref', id: 'ref_' + testId(v), v, bi, fam, entry }); }
for (let bi = 0; bi < 4; bi++) for (let entry = 0; entry < 2; entry++) portfolios.push({ kind: 's0', id: BASES[bi].id + '_S0_E' + (entry + 1), bi, fam: null, entry });
for (const pf of portfolios) {
  const cands = candidates(pf.kind, pf.bi, pf.fam, pf.entry);
  const tgt = pf.kind === 'var' ? P2.variants : pf.kind === 'ref' ? P2.ref_a : P2.s0;
  const o = tgt[pf.id] = {};
  for (const cell of CELLS) {
    o[cell.id] = {};
    for (let x = 1; x <= 4; x++) {
      const r = simulate({ cell, cands, exit: x });
      addPos(pf.kind, pf.id, cell.id, EXITS[x - 1], r);
      o[cell.id][EXITS[x - 1]] = metrics(r, true);
      if (x === 1) {
        mainX1[pf.id + '|' + cell.id] = r;
        const rs = simulate({ cell, cands, exit: 1, stressed: true }); o[cell.id].X1_stressed = metrics(rs, false);
      }
    }
  }
  log('portfolio', pf.id);
}
// top-5 neutralised (variants, X1, cells H, K1, K2)
for (let v = 0; v < 32; v++) {
  const id = testId(v); const { bi, fam, entry } = decodeV(v); const cands = candidates('var', bi, fam, entry); P2.top5_neutralised[id] = {};
  for (const cid of ['H', 'K1', 'K2']) {
    const cell = CELLS.find(c => c.id === cid); const r = mainX1[id + '|' + cid];
    const top = [...r.positions].sort((a, b) => b.pnl - a.pnl || (a.sym < b.sym ? -1 : a.sym > b.sym ? 1 : 0) || a.entry_ms - b.entry_ms).slice(0, 5);
    const rr = simulate({ cell, cands, exit: 1, neutral: new Set(top.map(p => p.si + '|' + p.entry_ms)) });
    P2.top5_neutralised[id][cid] = Object.assign(metrics(rr, false), { neutralised: top.map(p => ({ symbol: p.sym, entry_ms: p.entry_ms, pnl: r8(p.pnl) })) });
  }
}
for (const cell of CELLS) {
  const b = benchB(cell), c = benchC(cell), d = benchD(cell);
  addPos('d', 'd', cell.id, 'donchian', d);
  P2.benchmarks[cell.id] = { b_equal_weight: Object.assign(metrics(b, false), { rebalances: b.rebalances, calendar_years: metrics(Object.assign(b, { positions: [], buyNotional: 0, sellNotional: 0, meanOpen: 0, meanInv: 0 }), true).calendar_years }), c_btc_hold: Object.assign(metrics(c, false), { calendar_years: metrics(Object.assign(c, { positions: [], buyNotional: 0, sellNotional: 0, meanOpen: 0, meanInv: 0 }), true).calendar_years }), d_donchian_top10: metrics(d, true) };
}
log('Part 2 null');
const NULL = {};
const CELLIDX = { R: 0, H: 1, K1: 2, K2: 3 };
for (let v = 0; v < 32; v++) {
  const id = testId(v); const { bi } = decodeV(v); NULL[id] = {};
  for (const cid of ['R', 'H', 'K1', 'K2']) {
    const cell = CELLS.find(c => c.id === cid); const real = mainX1[id + '|' + cid]; const realCagr = Math.pow(real.eq[real.eq.length - 1], 365.25 / real.eq.length) - 1;
    const cagrs = [];
    for (let r = 1; r <= 100; r++) { const rng = mulberry32(2000000000 + 100000 * CELLIDX[cid] + 1000 * v + r); const rr = simulate({ cell, cands: null, exit: 1, nullCfg: { nSched: real.opens, pools: pools(bi), rng } }); cagrs.push(Math.pow(rr.eq[rr.eq.length - 1], 365.25 / rr.eq.length) - 1); }
    const s = [...cagrs].sort((a, b) => a - b);
    NULL[id][cid] = { cagr_real: r8(realCagr), cagrs: cagrs.map(r8), min: r8(s[0]), median: r8((s[49] + s[50]) / 2), p95: r8(s[94]), max: r8(s[99]), p_null: r8((1 + cagrs.filter(x => x >= realCagr).length) / 101), median_raw: (s[49] + s[50]) / 2 };
  }
}
AMB.push('Plan 1.5 (descriptive, not a 1.4 integrity count): episodes starting in R / in 2024–2025 — builder A reproduces L60X70 534/377 and L120X70 367/276 and the L60X70 base-true rows by year exactly, but gets L60X85 434/314 (plan 452/314) and L120X85 307/228 (plan 311/228). Rules applied literally as in section 3; recorded as a discrepancy with the plan text.');
AMB.push('6.5 null "95th" = the 95th of 100 ascending values = 0-based index 94.');

// ------------------------------------------------------------------ PASS
log('PASS');
const cagrRaw = (id, cid) => { const r = mainX1[id + '|' + cid]; return Math.pow(r.eq[r.eq.length - 1], 365.25 / r.eq.length) - 1; };
const stressedCagrRaw = {}; // recompute raw for H
function rawStressed(pfKind, id, bi, fam, entry, cid) { const key = id + '|' + cid; if (stressedCagrRaw[key] != null) return stressedCagrRaw[key]; const cell = CELLS.find(c => c.id === cid); const r = simulate({ cell, cands: candidates(pfKind, bi, fam, entry), exit: 1, stressed: true }); return (stressedCagrRaw[key] = Math.pow(r.eq[r.eq.length - 1], 365.25 / r.eq.length) - 1); }
function rawTop5(v, cid) { const id = testId(v); const { bi, fam, entry } = decodeV(v); const cell = CELLS.find(c => c.id === cid); const r = mainX1[id + '|' + cid]; const top = [...r.positions].sort((a, b) => b.pnl - a.pnl || (a.sym < b.sym ? -1 : a.sym > b.sym ? 1 : 0) || a.entry_ms - b.entry_ms).slice(0, 5); const rr = simulate({ cell, cands: candidates('var', bi, fam, entry), exit: 1, neutral: new Set(top.map(p => p.si + '|' + p.entry_ms)) }); return Math.pow(rr.eq[rr.eq.length - 1], 365.25 / rr.eq.length) - 1; }
const benchRaw = {}; for (const cid of ['H']) { const cell = CELLS.find(c => c.id === cid); const cg = (r) => Math.pow(r.eq[r.eq.length - 1], 365.25 / r.eq.length) - 1; const mdd = (r) => { let pk = 1, m = 0; for (const e of r.eq) { if (e > pk) pk = e; m = Math.min(m, e / pk - 1); } return m; }; const b = benchB(cell), c = benchC(cell), d = benchD(cell); benchRaw[cid] = { b: cg(b), c: cg(c), d: cg(d), bDD: mdd(b) }; }
const maxDDraw = (r) => { let pk = 1, m = 0; for (const e of r.eq) { if (e > pk) pk = e; m = Math.min(m, e / pk - 1); } return m; };
const passList = [], usefulList = [], lenientList = [], verdicts = {};
const pRawStats = pRaw; // unrounded primary stats
for (let v = 0; v < 32; v++) {
  const id = testId(v); const { bi, fam, entry } = decodeV(v); const reasons = []; const t = p1spot[v]; const s = pRawStats[v];
  const c1 = s.m != null && s.m > 0 && bhSet.has(v); if (!c1) reasons.push('1: Part 1 m=' + r8(s.m) + ', p=' + r8(s.p) + ', BH=' + bhSet.has(v));
  const subOk = (k) => { const ev = P1S[v].evs.filter(k); const x = statsFor(ev, OUTNAMES.indexOf('hit3_365'), 'ctl'); return { n: x.n, m: x.tw.m }; };
  const subs = { R: subOk(e => e.period === 'R'), H: subOk(e => e.period === 'H'), K1: subOk(e => halfOf.get(e.sym) === 'K1'), K2: subOk(e => halfOf.get(e.sym) === 'K2') };
  const c2 = Object.values(subs).every(x => x.n >= 15 && x.m > 0); if (!c2) reasons.push('2: subsets ' + Object.entries(subs).map(([k, x]) => k + ' n=' + x.n + ' m=' + r8(x.m)).join('; '));
  const pp = statsFor(P1P[v].evs, OUTNAMES.indexOf('hit3_365'), 'ctl'); let c3 = true, perpNote = null;
  if (pp.n >= 30) { c3 = pp.tw.m > 0; if (!c3) reasons.push('3: PERP m=' + r8(pp.tw.m) + ' n=' + pp.n); } else perpNote = 'не перевірити (PERP usable n=' + pp.n + ')';
  const cv = {}, ca = {}; for (const cid of ['R', 'H', 'K1', 'K2']) { cv[cid] = cagrRaw(id, cid); ca[cid] = cagrRaw('ref_' + id, cid); }
  const c4 = ['R', 'H', 'K1', 'K2'].every(c => cv[c] > ca[c]); if (!c4) reasons.push('4: X1 CAGR v vs (a): ' + ['R', 'H', 'K1', 'K2'].map(c => c + ' ' + r8(cv[c]) + ' vs ' + r8(ca[c])).join('; '));
  const nl = NULL[id]; const c5 = (Number(nl.H.p_null) <= 0.05) && cv.K1 > nl.K1.median_raw && cv.K2 > nl.K2.median_raw; if (!c5) reasons.push('5: p_null(H)=' + nl.H.p_null + ', K1 ' + r8(cv.K1) + ' vs median ' + nl.K1.median + ', K2 ' + r8(cv.K2) + ' vs median ' + nl.K2.median);
  const hs = rawStressed('var', id, bi, fam, entry, 'H'), has_ = rawStressed('ref', 'ref_' + id, bi, fam, entry, 'H'), ht5 = rawTop5(v, 'H');
  const c6 = cv.H > 0 && hs > has_ && ht5 > ca.H; if (!c6) reasons.push('6: H CAGR=' + r8(cv.H) + ', stressed ' + r8(hs) + ' vs (a) stressed ' + r8(has_) + ', top5-neutralised ' + r8(ht5) + ' vs (a) ' + r8(ca.H));
  const act = (cid) => { const P = mainX1[id + '|' + cid].positions; return { n: P.length, syms: new Set(P.map(p => p.sym)).size }; };
  const aH = act('H'), aR = act('R'); const c7 = aH.n >= 30 && aR.n >= 30 && aH.syms >= 10 && aR.syms >= 10; if (!c7) reasons.push('7: positions H ' + aH.n + '/' + aH.syms + ' symbols, R ' + aR.n + '/' + aR.syms + ' symbols');
  const pass = c1 && c2 && c3 && c4 && c5 && c6 && c7;
  const lenient = !pass && s.m > 0 && s.p < 0.05 && cv.R > ca.R && cv.H > ca.H && cv.H > nl.H.median_raw;
  let useful = null;
  if (pass) { const hdd = maxDDraw(mainX1[id + '|H']); useful = cv.H > benchRaw.H.b && cv.H > benchRaw.H.c && cv.H > benchRaw.H.d && hdd >= benchRaw.H.bDD; if (useful) usefulList.push(id); passList.push(id); }
  if (lenient) lenientList.push(id);
  verdicts[id] = { pass, conditions: { c1, c2, c3, c4, c5, c6, c7 }, failed_reasons: reasons, perp_note: perpNote, lenient, useful, subsets: Object.fromEntries(Object.entries(subs).map(([k, x]) => [k, { n: x.n, m: r8(x.m) }])), perp: { n: pp.n, m: r8(pp.tw.m) }, cagr_X1: Object.fromEntries(Object.entries(cv).map(([k, x]) => [k, r8(x)])), cagr_X1_ref_a: Object.fromEntries(Object.entries(ca).map(([k, x]) => [k, r8(x)])), H_stressed: r8(hs), H_stressed_ref_a: r8(has_), H_top5_neutralised: r8(ht5), activity: { H: aH, R: aR } };
}
for (const k of Object.keys(NULL)) for (const c of Object.keys(NULL[k])) delete NULL[k][c].median_raw;

// ------------------------------------------------------------------ watchlist
log('watchlist');
AMB.push('8 watchlist (comparator round 1): S0 list per base = E1 (base-true on 2026-11-30) and E2 (S0 breakout 2026-11-24..30 still above RH of its anchor); S1/S2/S3/S5 fields = 4.1 quantities at the row even if it is not base-true; PERP firstBar/anyQuoteFirstBar = manifest spot fields of the same symbol (null if no spot pair).');
function watch(U, isPerp) {
  const d = NDAYS - 1; const out = { date: '2026-11-30', by_variant: {}, s0_by_base: {}, coins: [] };
  const coinRec = new Map();
  const rec = (g, bi, vid) => {
    const key = U.symOfRow[g] + '|' + bi; let r = coinRec.get(key); const B = U.B[bi]; const L = B.bd.L;
    if (!r) {
      const sym = U.syms[U.symOfRow[g]]; const ep = B.BASE[g] ? B.ep[g] : (B.anchorBase[g] >= 0 ? B.ep[B.anchorBase[g]] : -1);
      const fs = {}; for (const f of (isPerp ? FAMS : FAMS.slice(0, 4))) { const F = famObj(U, bi, f); fs[f] = ep >= 0 && F.firstSig[ep] >= 0 ? iso(U.ms[F.firstSig[ep]]) : null; }
      const mf = isPerp ? perpMan.get(sym) : spotMan.get(sym);
      // comparator fix (plan 8 fields S1 spike count, S2 count, S3 delta ratio, S5 OI ratio = family quantities of 4.1 at the row, also when the row is not base-true, e.g. E2 coins)
      const wv = (() => { const a = g - L + 1; const sg = U.segs[U.segOf[g]]; if (a < sg.g0) return { s1: NaN, s2: NaN, s3: NaN, s5: NaN }; const mq = medianOf(U.qv.subarray(a, g + 1)); let k1 = 0; for (let j = a; j <= g; j++) if (U.qv[j] >= 3 * mq) k1++; let okN = true; const ats = new Float64Array(L); for (let j = a; j <= g; j++) { if (!(U.n[j] > 0)) { okN = false; break; } ats[j - a] = U.qv[j] / U.n[j]; } let k2 = NaN; if (okN) { const ma = medianOf(ats); k2 = 0; for (let j = 0; j < L; j++) if (ats[j] >= 2 * ma) k2++; } let sd = 0, sv = 0; for (let j = a; j <= g; j++) { sd += 2 * U.tbv[j] - U.v[j]; sv += U.v[j]; } let s5 = NaN; if (U.oi && g - L >= sg.g0) { const oiA = U.oi[g - 1], oiB = U.oi[g - L]; if (!Number.isNaN(oiA) && !Number.isNaN(oiB) && oiB !== 0) s5 = oiA / oiB; } return { s1: k1, s2: k2, s3: sv !== 0 ? sd / sv : NaN, s5 }; })();
      r = { symbol: sym, base: B.bd.id, variants: [], base_true: !!B.BASE[g], DD: r8(U.DD[g]), WID: r8(Math.log(U.RH[L][g] / U.RL[L][g])), RH: U.RH[L][g], RL: U.RL[L][g], last_close: U.c[g], days_since_episode_start: ep >= 0 ? (U.ms[g] - U.ms[B.epFirst[ep]]) / D : null, first_sig_date_in_episode: fs, S1_spike_count: Number.isNaN(wv.s1) ? null : wv.s1, S2_count: Number.isNaN(wv.s2) ? null : wv.s2, S3_delta_ratio: r8(wv.s3), LQ: r8(U.LQ[g]), firstBar: isPerp ? (spotMan.get(sym) ? spotMan.get(sym).firstBar : null) : mf.firstBar, anyQuoteFirstBar: isPerp ? (spotMan.get(sym) ? spotMan.get(sym).anyQuoteFirstBar : null) : mf.anyQuoteFirstBar };
      if (isPerp) r.S5_oi_ratio = r8(wv.s5);
      coinRec.set(key, r);
    }
    if (vid) r.variants.push(vid);
  };
  const nv = isPerp ? 40 : 32;
  for (let v = 0; v < nv; v++) {
    const id = testId(v); const { bi, fam, entry } = decodeV(v); const F = famObj(U, bi, fam); const RH = U.RH[U.B[bi].bd.L]; const list = [];
    for (let si = 0; si < U.syms.length; si++) {
      const g = U.rowAt[si][d]; if (g < 0) continue;
      let ok = false;
      if (entry === 0) ok = !!F.sig[g];
      else { const sg = U.segs[U.segOf[g]]; for (let j = g; j >= sg.g0 && U.day[j] >= d - 6; j--) if (F.boSig[j] && U.c[g] > RH[F.anchorSig[j]]) { ok = true; break; } }
      if (ok) { list.push(U.syms[si]); rec(g, bi, id); }
    }
    out.by_variant[id] = list;
  }
  // comparator fix (plan 8 "also the S0 list"; S0 has E1- and E2-type references, 4.2): E1 = base-true at d; E2 = S0 breakout in d-6..d still closing above RH of its anchor
  for (let bi = 0; bi < 4; bi++) { const B0 = U.B[bi]; const RH0 = U.RH[B0.bd.L]; const l1 = [], l2 = []; for (let si = 0; si < U.syms.length; si++) { const g = U.rowAt[si][d]; if (g < 0) continue; if (B0.BASE[g]) { l1.push(U.syms[si]); rec(g, bi, null); } const sg = U.segs[U.segOf[g]]; let ok = false; for (let j = g; j >= sg.g0 && U.day[j] >= d - 6; j--) if (B0.boBase[j] && U.c[g] > RH0[B0.anchorBase[j]]) { ok = true; break; } if (ok) { l2.push(U.syms[si]); rec(g, bi, null); } } out.s0_by_base[BASES[bi].id] = { E1: l1, E2: l2 }; }
  out.coins = [...coinRec.values()].sort((a, b) => a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : a.base < b.base ? -1 : 1);
  if (isPerp) {
    const si = U.symIdx.get('BRUSDT'); const hist = {};
    if (si != null) for (let bi = 0; bi < 4; bi++) { const B = U.B[bi]; const runs = (arr) => { const rs = []; let st = null, prev = null; for (const sg of U.segs) { if (sg.si !== si) continue; for (let g = sg.g0; g <= sg.g1; g++) { if (arr[g]) { if (st === null) st = g; prev = g; } else if (st !== null) { rs.push([iso(U.ms[st]), iso(U.ms[prev])]); st = null; } } if (st !== null) { rs.push([iso(U.ms[st]), iso(U.ms[prev])]); st = null; } } return rs; }; hist[B.bd.id] = { base: runs(B.BASE) }; for (const f of FAMS) hist[B.bd.id][f] = runs(famObj(U, bi, f).sig); }
    out.BRUSDT_state_history = hist;
    out.BRUSDT_note = 'descriptive only: the owner\'s example, chosen in hindsight';
  }
  return out;
}
const watchlist = { plan: 'PREREGISTRATION_ALT_BASE.md', builder: X, note: 'Not a recommendation. See plan section 8.', spot: watch(SP, false), perp: watch(PP, true) };

// ------------------------------------------------------------------ outputs
log('writing outputs');
const runtimeSec = (Date.now() - T_START) / 1000;
const segList = (U) => U.segs.map(s => ({ symbol: s.sym, seg: s.no, first: iso(U.ms[s.g0]), last: iso(U.ms[s.g1]), rows: s.g1 - s.g0 + 1, end: s.end }));
const perBase = (U) => U.B.map(B => ({ base: B.bd.id, base_true_rows: B.nBase, base_true_rows_by_year: (() => { const o = {}; for (let g = 0; g < U.N; g++) if (B.BASE[g]) { const y = yearOf(U.ms[g]); o[y] = (o[y] || 0) + 1; } return o; })(), episodes: B.nEp, episodes_by_start_period: (() => { const o = { R: 0, H: 0, start_2024_2025: 0 }; for (let e = 0; e < B.nEp; e++) { const ms = U.ms[B.epFirst[e]]; o[periodOf(ms)]++; if (ms >= SPLIT && ms < Date.UTC(2026, 0, 1)) o.start_2024_2025++; } return o; })(), episode_list: Array.from({ length: B.nEp }, (_, e) => { const sg = U.segs[B.epSeg[e]]; return [sg.sym, sg.no, iso(U.ms[B.epFirst[e]]), iso(U.ms[B.epLast[e]])]; }) }));
const testCounts = (tests) => tests.map(t => { const usable = { R: 0, H: 0 }; for (const it of statsFor(t.evs, OUTNAMES.indexOf('hit3_365'), 'ctl').items) usable[it.e.period]++; const evP = { R: 0, H: 0 }; for (const e of t.evs) evP[e.period]++; return { v: t.v, id: t.id, events: t.evs.length, events_by_period: evP, no_entry: t.noEntry, unmatched: t.unmatched, usable_primary_by_period: usable }; });
const meta = { plan: 'PREREGISTRATION_ALT_BASE.md', builder: X, run_time: new Date().toISOString(), runtime_sec: null, node: process.version, inputs: hashes, integrity: integ, universes: { SPOT: SP.syms.length, PERP: PP.syms.length, PERP_OI_subset: [...PP.oiSet].sort() }, halves: { K1, K2 }, ambiguities: AMB };
const eventsJson = { meta, segments: { SPOT: segList(SP), PERP: segList(PP) }, per_base: { SPOT: perBase(SP), PERP: perBase(PP) }, tests: { SPOT: testCounts(P1S), PERP: testCounts(P1P) }, base_rates: { SPOT: baseRates(SP), PERP: baseRates(PP) } };
const part1 = { plan: 'PREREGISTRATION_ALT_BASE.md', builder: X, primary: 'hit3_365', spot: p1spot, bh: { q: 0.05, m: 32, k_star: kStar, set: [...bhSet].sort((a, b) => a - b).map(testId) }, perp: (() => { const out = p1perp; return out; })() };
const part2 = Object.assign({ plan: 'PREREGISTRATION_ALT_BASE.md', builder: X }, P2, { pass: passList, useful_for_owner: usefulList, lenient_not_passed: lenientList, verdicts, benchmarks_H_raw: { b: r8(benchRaw.H.b), c: r8(benchRaw.H.c), d: r8(benchRaw.H.d), b_maxDD: r8(benchRaw.H.bDD) } });
const nullJson = { plan: 'PREREGISTRATION_ALT_BASE.md', builder: X, null: NULL };
meta.runtime_sec = Math.round((Date.now() - T_START) / 1000);
fs.writeFileSync(path.join(OUTD, 'events_' + X + '.json'), JSON.stringify(eventsJson));
fs.writeFileSync(path.join(OUTD, 'part1_' + X + '.json'), JSON.stringify(part1, null, 1));
fs.writeFileSync(path.join(OUTD, 'part2_' + X + '.json'), JSON.stringify(part2, null, 1));
fs.writeFileSync(path.join(OUTD, 'null_' + X + '.json'), JSON.stringify(nullJson));
fs.writeFileSync(path.join(OUTD, 'watchlist_' + X + '.json'), JSON.stringify(watchlist, null, 1));
const evHdr = ['universe', 'test', 'role', 'q', 'symbol', 'seg', 'e_ms', 'entry_ms', 'P0', 'age', 'period', 'half', ...OUTNAMES, 'mm365'].join(',');
fs.writeFileSync(path.join(BIG, 'events_' + X + '.csv.gz'), zlib.gzipSync(evHdr + '\n' + csvRows.join('\n') + '\n'));
fs.writeFileSync(path.join(BIG, 'positions_' + X + '.csv.gz'), zlib.gzipSync(posCsv.join('\n') + '\n'));
log('done', 'runtime', meta.runtime_sec, 's', 'PASS', JSON.stringify(passList), 'lenient', JSON.stringify(lenientList));
