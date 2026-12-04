#!/usr/bin/env node
'use strict';
// ab_B.js - blind builder B for PREREGISTRATION_ALT_BASE.md (written from the plan text only).
// Usage (from research/csi/tradingview): node analysis/alt_base/ab_B.js exports/big/alt_base analysis/alt_base
// Plain Node v24, no npm packages, no network. Single thread, deterministic (only the plan's seeds).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const T_START = Date.now();
const PLAN = 'PREREGISTRATION_ALT_BASE.md';
const D = 86400000;
const MS0 = Date.UTC(2017, 7, 17);
const END_MS = 1795996800000; // 2026-11-30
const H_START = 1704067200000; // 2024-01-01
const COST = 0.0015;
const dayOf = (ms) => Math.round((ms - MS0) / D);
const msOfDay = (d) => MS0 + d * D;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const isoMs = (s) => Date.parse(s + 'T00:00:00Z');
const NDAYS = dayOf(END_MS) + 1;
const log = (...a) => console.error(`[${((Date.now() - T_START) / 1000).toFixed(1)}s]`, ...a);
const ambiguities = [];
const amb = (s) => ambiguities.push(s);

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(arr, rng) { for (let k = arr.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = arr[k]; arr[k] = arr[j]; arr[j] = t; } return arr; }
function median(arr) { const a = Float64Array.from(arr).sort(); const n = a.length; if (!n) return NaN; return n % 2 ? a[(n - 1) >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2; }
function quantNR(sorted, p) { const n = sorted.length; if (!n) return null; return sorted[Math.max(0, Math.ceil(p * n) - 1)]; }
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 1e8) / 1e8;
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 1e4) / 1e4;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------- statistics (as analysis/trend_delta/grid_A.js)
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

// ---------------------------------------------------------------- definitions
const BASES = [
  { id: 'L60X70', L: 60, X: 0.70, w: 0.50, dr: 0.25 },
  { id: 'L60X85', L: 60, X: 0.85, w: 0.50, dr: 0.25 },
  { id: 'L120X70', L: 120, X: 0.70, w: 0.70, dr: 0.35 },
  { id: 'L120X85', L: 120, X: 0.85, w: 0.70, dr: 0.35 },
];
const FAMS = ['S1', 'S2', 'S3', 'S4', 'S5'];
const ENTRIES = ['E1', 'E2'];
const BRIDGES = { BNXUSDT: ['2023-02-22', 0.01], BTCSTUSDT: ['2021-03-19', 0.1], COCOSUSDT: ['2021-01-23', 1000], DREPUSDT: ['2021-04-02', 100], QUICKUSDT: ['2023-07-21', 0.001], STRAXUSDT: ['2024-03-28', 0.1], SUNUSDT: ['2021-06-18', 0.001] };
const KH = [[2, 90], [2, 180], [2, 365], [3, 90], [3, 180], [3, 365], [5, 90], [5, 180], [5, 365], [10, 90], [10, 180], [10, 365]];
const OUTS = KH.map(([k, H]) => `hit${k}_${H}`).concat(['death365']);
const PRIMARY = OUTS.indexOf('hit3_365');
const ab = (age) => (age < 365 ? 0 : age < 730 ? 1 : 2);

// tests: SPOT v 0..31; PERP v 0..39
function testList(uni) {
  const T = [];
  for (let b = 0; b < 4; b++) for (let f = 0; f < 4; f++) for (let e = 0; e < 2; e++) T.push({ v: 8 * b + 2 * f + e, b, f, e, id: `${BASES[b].id}_${FAMS[f]}_${ENTRIES[e]}` });
  if (uni === 'PERP') for (let b = 0; b < 4; b++) for (let e = 0; e < 2; e++) T.push({ v: 32 + 2 * b + e, b, f: 4, e, id: `${BASES[b].id}_S5_${ENTRIES[e]}` });
  for (const t of T) t.u = uni === 'SPOT' ? t.v : 100 + t.v;
  return T;
}

// ---------------------------------------------------------------- IO
const [, , IN_DIR_ARG, OUT_DIR_ARG] = process.argv;
if (!IN_DIR_ARG || !OUT_DIR_ARG) { console.error('usage: node ab_B.js <exports/big/alt_base> <analysis/alt_base>'); process.exit(1); }
const IN_DIR = path.resolve(IN_DIR_ARG), OUT_DIR = path.resolve(OUT_DIR_ARG);
const BIG_OUT = path.join(IN_DIR, 'out');
fs.mkdirSync(BIG_OUT, { recursive: true });

function readCsvGz(file) {
  const buf = fs.readFileSync(file);
  const txt = zlib.gunzipSync(buf).toString('utf8');
  const lines = txt.split('\n');
  const header = lines[0].trim().split(',');
  const rows = [];
  for (let i = 1; i < lines.length; i++) { const L = lines[i].trim(); if (!L) continue; rows.push(L.split(',')); }
  return { buf, header, rows };
}

const manifestPath = path.join(IN_DIR, 'manifest.json');
const manifestBuf = fs.readFileSync(manifestPath);
const manifest = JSON.parse(manifestBuf.toString('utf8'));
const meta = { plan: PLAN, builder: 'B', inputs: { manifest: { path: 'exports/big/alt_base/manifest.json', bytes: manifestBuf.length, sha256: sha(manifestBuf) } } };

// ---------------------------------------------------------------- SPOT universe
const spotMan = {}; for (const x of manifest.spotSymbols) spotMan[x.symbol] = x;
const SPOT_SYMS = manifest.spotSymbols.filter((x) => x.rows > 0 && x.flag !== 'commodity_backed' && x.symbol !== 'BTCUSDT').map((x) => x.symbol).sort(cmpStr);
const M_SET = new Set(manifest.spot.renameOrMigrationPairsPresent.filter((x) => x.oldStatus !== 'TRADING').map((x) => x.old));

// segment object: {uni, sym, s (sym idx), segNo, g, n, ms, day, o,h,l,c,v,qv,nt,tbv, oi, end, lastMs}
function mkSeg(uni, sym, s, segNo, rows) {
  const n = rows.length;
  const seg = { uni, sym, s, segNo, g: -1, n, ms: new Float64Array(n), day: new Int32Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), qv: new Float64Array(n), nt: new Float64Array(n), tbv: new Float64Array(n), oi: null };
  for (let i = 0; i < n; i++) { const r = rows[i]; seg.ms[i] = r.ms; seg.day[i] = dayOf(r.ms); seg.o[i] = r.o; seg.h[i] = r.h; seg.l[i] = r.l; seg.c[i] = r.c; seg.v[i] = r.v; seg.qv[i] = r.qv; seg.nt[i] = r.n; seg.tbv[i] = r.tbv; }
  if (uni === 'PERP') { seg.oi = new Float64Array(n); for (let i = 0; i < n; i++) seg.oi[i] = rows[i].oi; }
  seg.lastMs = seg.ms[n - 1];
  return seg;
}

function loadSpot() {
  log('loading SPOT');
  const segs = []; const fileHashes = []; const integ = { symbols: SPOT_SYMS.length, keptSegments: 0, keptRows: 0, endTypes: { end_of_data: 0, delisted: 0, migration: 0, cut: 0 }, bridges: 0, bridgesPassing: 0, qvLE0: 0, nLE0: 0, tbvGtV: 0, tbvGtVSymbols: [], strictlyAscending: true, segmentsShorterThan150: 0, discardedSegments: [] };
  const bySym = [];
  for (let s = 0; s < SPOT_SYMS.length; s++) {
    const sym = SPOT_SYMS[s];
    const fname = `${sym}.csv.gz`;
    const { buf, header, rows } = readCsvGz(path.join(IN_DIR, 'spot1d', fname));
    fileHashes.push([fname, sha(buf)]);
    const ix = (k) => header.indexOf(k);
    const I = { ms: ix('ms'), o: ix('open'), h: ix('high'), l: ix('low'), c: ix('close'), v: ix('volume'), qv: ix('quote_volume'), n: ix('trades'), tbv: ix('taker_buy_volume') };
    const raw = rows.map((r) => ({ ms: Number(r[I.ms]), o: Number(r[I.o]), h: Number(r[I.h]), l: Number(r[I.l]), c: Number(r[I.c]), v: Number(r[I.v]), qv: Number(r[I.qv]), n: Number(r[I.n]), tbv: Number(r[I.tbv]) }));
    for (let k = 1; k < raw.length; k++) if (!(raw[k].ms > raw[k - 1].ms)) { integ.strictlyAscending = false; throw new Error(`not ascending ${sym}`); }
    for (const r of raw) { if (r.qv <= 0) integ.qvLE0++; if (r.n <= 0) integ.nLE0++; if (r.tbv > r.v) { integ.tbvGtV++; if (!integ.tbvGtVSymbols.includes(sym)) integ.tbvGtVSymbols.push(sym); } }
    let bridgeK = -1;
    if (BRIDGES[sym]) {
      const [ds, f] = BRIDGES[sym]; const bms = isoMs(ds);
      bridgeK = raw.findIndex((r) => r.ms === bms);
      if (bridgeK <= 0) throw new Error(`bridge row missing ${sym}`);
      for (let k = 0; k < bridgeK; k++) { const r = raw[k]; r.o *= f; r.h *= f; r.l *= f; r.c *= f; r.v /= f; r.tbv /= f; }
      integ.bridges++;
      const rt = Math.max(raw[bridgeK].o / raw[bridgeK - 1].c, raw[bridgeK - 1].c / raw[bridgeK].o);
      if (!(rt < 1.5)) throw new Error(`bridge check failed ${sym} ${rt}`);
      integ.bridgesPassing++;
    }
    // cuts
    const runs = []; let cur = [raw[0]];
    for (let k = 1; k < raw.length; k++) {
      const a = raw[k - 1], b = raw[k];
      let cut = false;
      if (k !== bridgeK) cut = (b.ms - a.ms !== D) || (Math.max(b.o / a.c, a.c / b.o) >= 1.5);
      if (cut) { runs.push(cur); cur = []; }
      cur.push(b);
    }
    runs.push(cur);
    const kept = [];
    for (const run of runs) { const rr = run.slice(1); if (rr.length) kept.push(rr); else integ.discardedSegments.push(`${sym}@${iso(run[0].ms)}`); }
    const symSegs = [];
    kept.forEach((rr, idx) => {
      const seg = mkSeg('SPOT', sym, s, idx, rr);
      if (idx < kept.length - 1) seg.end = 'cut';
      else if (seg.lastMs === END_MS) seg.end = 'end_of_data';
      else if (M_SET.has(sym)) seg.end = 'migration';
      else seg.end = 'delisted';
      integ.endTypes[seg.end]++;
      integ.keptRows += seg.n; integ.keptSegments++;
      if (seg.n < 150) integ.segmentsShorterThan150++;
      seg.g = segs.length; segs.push(seg); symSegs.push(seg);
    });
    bySym.push(symSegs);
  }
  fileHashes.sort((a, b) => cmpStr(a[0], b[0]));
  integ.symbolsWithTwoOrMoreSegments = bySym.map((x, i) => [SPOT_SYMS[i], x.length]).filter((x) => x[1] > 1).map((x) => x[0]);
  return { segs, bySym, fileHashes, integ };
}

function loadBTC() {
  const fname = 'BTCUSDT.csv.gz';
  const { buf, header, rows } = readCsvGz(path.join(IN_DIR, 'spot1d', fname));
  const ix = (k) => header.indexOf(k);
  const day = new Int32Array(NDAYS).fill(-1);
  const o = [], c = [], ms = [];
  rows.forEach((r) => { ms.push(Number(r[ix('ms')])); o.push(Number(r[ix('open')])); c.push(Number(r[ix('close')])); });
  let gaps = 0;
  for (let i = 0; i < ms.length; i++) { if (i > 0 && ms[i] - ms[i - 1] !== D) gaps++; if (i > 0 && !(ms[i] > ms[i - 1])) throw new Error('BTC not ascending'); day[dayOf(ms[i])] = i; }
  return { fname, hash: sha(buf), o, c, ms, day, rows: ms.length, first: iso(ms[0]), last: iso(ms[ms.length - 1]), gaps };
}

// ---------------------------------------------------------------- PERP universe
function loadPerp() {
  log('loading PERP');
  const syms = manifest.perpSymbols.map((x) => x.symbol).filter((s) => !['BTCUSDT', 'PAXGUSDT', 'XAUTUSDT'].includes(s)).sort(cmpStr);
  const segs = [], bySym = [], fileHashes = [];
  const integ = { symbols: syms.length, manifestDelisted: 0, segments: 0, keptRows: 0, endTypes: { end_of_data: 0, delisted: 0, migration: 0, cut: 0 }, nonConsecutiveInsideSegment: 0, oiSubset: 0, oiRawRows: 0, oiFirstDays: {}, strictlyAscending: true, tradesLE0Rows: 0 };
  const pm = {}; for (const x of manifest.perpSymbols) pm[x.symbol] = x;
  const oiSubset = new Set();
  for (let s = 0; s < syms.length; s++) {
    const sym = syms[s]; if (pm[sym].delisted) integ.manifestDelisted++;
    const fname = `${sym}.csv.gz`;
    const { buf, header, rows } = readCsvGz(path.join(IN_DIR, 'perp1d', fname));
    fileHashes.push([fname, sha(buf)]);
    const ix = (k) => header.indexOf(k);
    const I = { ms: ix('ms'), o: ix('open'), h: ix('high'), l: ix('low'), c: ix('close'), v: ix('volume'), qv: ix('quote_volume'), n: ix('trades'), tbv: ix('taker_buy_volume'), seg: ix('seg'), oi: ix('oi_close') };
    const raw = rows.map((r) => ({ ms: Number(r[I.ms]), o: Number(r[I.o]), h: Number(r[I.h]), l: Number(r[I.l]), c: Number(r[I.c]), v: Number(r[I.v]), qv: Number(r[I.qv]), n: Number(r[I.n]), tbv: Number(r[I.tbv]), seg: r[I.seg], oi: r[I.oi] === '' || r[I.oi] === undefined ? NaN : Number(r[I.oi]) }));
    for (let k = 1; k < raw.length; k++) if (!(raw[k].ms > raw[k - 1].ms)) { integ.strictlyAscending = false; throw new Error(`perp not ascending ${sym}`); }
    let firstOi = null;
    for (const r of raw) { if (!Number.isNaN(r.oi)) { integ.oiRawRows++; oiSubset.add(sym); if (firstOi === null) firstOi = iso(r.ms); } if (r.n <= 0) integ.tradesLE0Rows++; }
    if (firstOi) integ.oiFirstDays[firstOi] = (integ.oiFirstDays[firstOi] || 0) + 1;
    const runs = []; let cur = [raw[0]];
    for (let k = 1; k < raw.length; k++) { if (raw[k].seg !== raw[k - 1].seg) { runs.push(cur); cur = []; } else if (raw[k].ms - raw[k - 1].ms !== D) integ.nonConsecutiveInsideSegment++; cur.push(raw[k]); }
    runs.push(cur);
    const kept = runs.map((r) => r.slice(1)).filter((r) => r.length);
    const symSegs = [];
    kept.forEach((rr, idx) => {
      const seg = mkSeg('PERP', sym, s, idx, rr);
      if (idx < kept.length - 1) seg.end = 'cut';
      else if (seg.lastMs === END_MS) seg.end = 'end_of_data';
      else if (M_SET.has(sym) || sym === 'NUUSDT') seg.end = 'migration';
      else seg.end = 'delisted';
      integ.endTypes[seg.end]++; integ.segments++; integ.keptRows += seg.n;
      seg.g = segs.length; segs.push(seg); symSegs.push(seg);
    });
    bySym.push(symSegs);
  }
  integ.oiSubset = oiSubset.size;
  fileHashes.sort((a, b) => cmpStr(a[0], b[0]));
  return { syms, segs, bySym, fileHashes, integ, oiSubset };
}

// ---------------------------------------------------------------- per-segment features
function computeLQ(seg) {
  const n = seg.n; const LQ = new Float64Array(n); const buf = [];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 29); buf.length = 0; for (let j = a; j <= i; j++) buf.push(seg.qv[j]); LQ[i] = median(buf); }
  seg.LQ = LQ;
  const MAXC = new Float64Array(n), ATL = new Float64Array(n);
  let mx = -Infinity, mn = Infinity;
  for (let i = 0; i < n; i++) { if (seg.c[i] > mx) mx = seg.c[i]; if (seg.l[i] < mn) mn = seg.l[i]; MAXC[i] = mx; ATL[i] = mn; }
  seg.MAXC = MAXC; seg.ATL = ATL;
}
function rangeHL(seg, i, L) { let RH = -Infinity, RL = Infinity; for (let j = i - L + 1; j <= i; j++) { if (seg.h[j] > RH) RH = seg.h[j]; if (seg.l[j] < RL) RL = seg.l[j]; } return [RH, RL]; }
// family values at row i (window W_i)
function famVals(seg, i, L) {
  const a = i - L + 1; const qvs = [], ats = []; let atsNull = false; let sd = 0, sv = 0;
  for (let j = a; j <= i; j++) { qvs.push(seg.qv[j]); if (seg.nt[j] > 0) ats.push(seg.qv[j] / seg.nt[j]); else { atsNull = true; ats.push(NaN); } sd += 2 * seg.tbv[j] - seg.v[j]; sv += seg.v[j]; }
  const mq = median(qvs); let s1 = 0; for (const x of qvs) if (x >= 3 * mq) s1++;
  let s2 = null;
  if (!atsNull) { const ma = median(ats); s2 = 0; for (const x of ats) if (x >= 2 * ma) s2++; }
  const s3 = sv > 0 ? sd / sv : null;
  return { s1, s2, s3 };
}

// per universe x base: arrays on each seg: B[b] = {base, RH, ep, bo0, fam: [{sig, noSig, boA, boP}]}
function computeStates(U, uniName) {
  const nF = uniName === 'PERP' ? 5 : 4;
  const res = [];
  for (let b = 0; b < 4; b++) {
    const { L, X, w, dr } = BASES[b];
    const episodes = []; let baseRows = 0; const baseByYear = {};
    for (const seg of U.segs) {
      const n = seg.n;
      const base = new Uint8Array(n), RH = new Float64Array(n).fill(NaN), RLa = new Float64Array(n).fill(NaN), ep = new Int32Array(n).fill(-1), bo0 = new Int32Array(n).fill(-1);
      for (let i = L - 1; i < n; i++) { const [rh, rl] = rangeHL(seg, i, L); RH[i] = rh; RLa[i] = rl; }
      let lastBase = -1, curEp = -1;
      for (let i = L + 29; i < n; i++) {
        if (seg.LQ[i] < 100000) continue;
        if (1 - seg.c[i] / seg.MAXC[i] < X) continue;
        const rh = RH[i], rl = RLa[i];
        if (!(Math.log(rh / rl) <= w)) continue;
        if (!(Math.abs(Math.log(seg.c[i] / seg.o[i - L + 1])) <= dr)) continue;
        if (!(rl <= 1.25 * seg.ATL[i])) continue;
        base[i] = 1; baseRows++;
        const y = new Date(seg.ms[i]).getUTCFullYear(); baseByYear[y] = (baseByYear[y] || 0) + 1;
        if (lastBase < 0 || lastBase < i - 31) { curEp = episodes.length; episodes.push({ g: seg.g, s: seg.s, sym: seg.sym, first: i }); }
        ep[i] = curEp; lastBase = i;
      }
      // S0 breakout anchors (latest base row in [j-90, j-1])
      let lb = -1;
      for (let j = 0; j < n; j++) {
        if (lb >= 0 && lb >= j - 90) {
          const a = lb; if (seg.c[j] > RH[a]) { let mx = -Infinity; for (let k = a + 1; k < j; k++) if (seg.c[k] > mx) mx = seg.c[k]; if (mx <= RH[a]) bo0[j] = a; }
        }
        if (base[j]) lb = j;
      }
      const fam = [];
      // family conditions at base rows
      const fv = new Array(n).fill(null);
      for (let i = 0; i < n; i++) if (base[i]) fv[i] = famVals(seg, i, L);
      for (let f = 0; f < nF; f++) {
        const sig = new Uint8Array(n), noSig = new Uint8Array(n), boA = new Int32Array(n).fill(-1), boP = new Int32Array(n).fill(-1);
        for (let i = 0; i < n; i++) {
          if (!base[i]) continue; const x = fv[i]; let ok = false;
          if (f === 0) ok = x.s1 >= 2;
          else if (f === 1) ok = x.s2 !== null && x.s2 >= 2;
          else if (f === 2) ok = x.s3 !== null && x.s3 > 0;
          else if (f === 3) ok = x.s1 >= 2 && x.s3 !== null && x.s3 > 0;
          else { const o1 = seg.oi[i - 1], o2 = seg.oi[i - L]; ok = !Number.isNaN(o1) && !Number.isNaN(o2) && o2 !== 0 && o1 / o2 >= 1.5; }
          if (ok) sig[i] = 1;
        }
        // no signal so far
        let curE = -1, has = false;
        for (let i = 0; i < n; i++) { if (!base[i]) continue; if (ep[i] !== curE) { curE = ep[i]; has = false; } if (sig[i]) has = true; if (!has) noSig[i] = 1; }
        // BO anchors
        let ls = -1;
        for (let j = 0; j < n; j++) {
          if (ls >= 0 && ls >= j - 90) {
            const a = ls; if (seg.c[j] > RH[a]) { let mx = -Infinity; for (let k = a + 1; k < j; k++) if (seg.c[k] > mx) mx = seg.c[k]; if (mx <= RH[a]) boA[j] = a; }
          }
          if (sig[j]) ls = j;
        }
        for (let j = 0; j < n; j++) if (bo0[j] >= 0 && noSig[bo0[j]]) boP[j] = bo0[j];
        fam.push({ sig, noSig, boA, boP });
      }
      if (!seg.B) seg.B = [];
      seg.B[b] = { base, RH, ep, bo0, fam };
    }
    res.push({ b, episodes, baseRows, baseByYear });
  }
  return res;
}

// ---------------------------------------------------------------- outcomes
function makeOutcome(U) {
  const cache = new Map();
  return function (seg, er) {
    const key = seg.g * 8192 + er; const hit = cache.get(key); if (hit) return hit;
    const P0 = seg.o[er], ms1 = seg.ms[er];
    const mx = [-Infinity, -Infinity, -Infinity]; let mn365 = Infinity; const HS = [90, 180, 365];
    for (let k = er; k < seg.n; k++) {
      const dm = seg.ms[k] - ms1; if (dm >= 365 * D) break;
      const c = seg.c[k];
      for (let h = 0; h < 3; h++) if (dm < HS[h] * D && c > mx[h]) mx[h] = c;
      if (c < mn365) mn365 = c;
    }
    const complete = HS.map((H) => seg.lastMs >= ms1 + (H - 1) * D || seg.end === 'delisted');
    const out = new Array(OUTS.length).fill(null);
    KH.forEach(([k, H], idx) => { const h = HS.indexOf(H); if (complete[h]) out[idx] = mx[h] >= k * P0 ? 1 : 0; });
    if (complete[2]) out[12] = ((seg.end === 'delisted' && seg.lastMs < ms1 + 365 * D) || mn365 <= 0.2 * P0) ? 1 : 0;
    const res = { out, mm365: complete[2] ? mx[2] / P0 : null, P0, entryMs: ms1 };
    cache.set(key, res);
    return res;
  };
}

// ---------------------------------------------------------------- Part 1 statistics
function clusterV(items, keyFn, cmpKey, m, n) {
  const mp = new Map();
  for (const it of items) { const k = keyFn(it); let c = mp.get(k); if (!c) { c = { k, S: 0, n: 0 }; mp.set(k, c); } c.S += it.d; c.n++; }
  const arr = [...mp.values()].sort((a, b) => cmpKey(a.k, b.k));
  let s1 = 0, s2 = 0, s3 = 0; for (const c of arr) { s1 += c.S * c.S; s2 += c.S * c.n; s3 += c.n * c.n; }
  const G = arr.length;
  const V = G > 1 ? G / (G - 1) * (s1 - 2 * m * s2 + m * m * s3) / (n * n) : NaN;
  return { V, G };
}
const cmpNum = (a, b) => a - b;
const cmpSM = (a, b) => { const [sa, ma] = a.split('|'); const [sb, mb] = b.split('|'); return sa !== sb ? cmpStr(sa, sb) : Number(ma) - Number(mb); };
function orOf(p1, p0) { const num = p1 * (1 - p0), den = p0 * (1 - p1); if (num === 0 || den === 0) return null; return num / den; }
// items: {Y, cm, rm, sym, mon, d}
function p1stats(items) {
  const n = items.length;
  const o = { n, G_sym: 0, G_mon: 0, p_sig: null, p_ctl: null, p_rnd: null, m: null, t: null, p: 1, OR: null, OR_rnd: null, OR_ctl_rnd: null, flagged: false, n_rnd: 0 };
  if (!n) { o.flagged = true; return o; }
  let sd = 0, sy = 0, sc = 0, sr = 0, nr = 0;
  for (const it of items) { sd += it.d; sy += it.Y; sc += it.cm; if (it.rm !== null) { sr += it.rm; nr++; } }
  const m = sd / n; o.m = m; o.p_sig = sy / n; o.p_ctl = sc / n; o.n_rnd = nr; o.p_rnd = nr ? sr / nr : null;
  o.OR = orOf(o.p_sig, o.p_ctl);
  if (o.p_rnd !== null) { o.OR_rnd = orOf(o.p_sig, o.p_rnd); o.OR_ctl_rnd = orOf(o.p_ctl, o.p_rnd); }
  const vs = clusterV(items, (it) => it.sym, cmpStr, m, n);
  const vm = clusterV(items, (it) => it.mon, cmpNum, m, n);
  const vsm = clusterV(items, (it) => `${it.sym}|${it.mon}`, cmpSM, m, n);
  o.G_sym = vs.G; o.G_mon = vm.G;
  const V = Math.max(vs.V, vm.V, vs.V + vm.V - vsm.V);
  o.V = V;
  if (n < 30 || vs.G < 10 || vm.G < 10 || !(V > 0)) { o.flagged = true; o.t = null; o.p = 1; return o; }
  const t = m / Math.sqrt(V); const df = Math.min(vs.G, vm.G) - 1;
  o.t = t; o.df = df; o.p = pOneSided(t, df);
  return o;
}
function bootstrap(items, seedU) {
  const syms = [...new Set(items.map((x) => x.sym))].sort(cmpStr);
  const G = syms.length; const by = new Map(); syms.forEach((s) => by.set(s, { d: 0, y: 0, c: 0, n: 0 }));
  for (const it of items) { const a = by.get(it.sym); a.d += it.d; a.y += it.Y; a.c += it.cm; a.n++; }
  const arr = syms.map((s) => by.get(s));
  const rng = mulberry32(20261212 + seedU);
  const ms = [], ors = [];
  for (let b = 0; b < 1000; b++) {
    let d = 0, y = 0, c = 0, n = 0;
    for (let g = 0; g < G; g++) { const k = Math.floor(rng() * G); const a = arr[k]; d += a.d; y += a.y; c += a.c; n += a.n; }
    ms.push(d / n); ors.push(orOf(y / n, c / n));
  }
  ms.sort(cmpNum);
  const orv = ors.filter((x) => x !== null).sort(cmpNum);
  return { ci_m: G ? [ms[25], ms[974]] : null, ci_OR: orv.length === 1000 ? [orv[25], orv[974]] : null, ci_OR_null_replicates: 1000 - orv.length };
}
const roundStats = (o) => ({ n: o.n, G_sym: o.G_sym, G_mon: o.G_mon, p_sig: r8(o.p_sig), p_ctl: r8(o.p_ctl), p_rnd: r8(o.p_rnd), n_rnd: o.n_rnd, m: r8(o.m), t: r4(o.t), p: r8(o.p), OR: r8(o.OR), OR_rnd: r8(o.OR_rnd), OR_ctl_rnd: r8(o.OR_ctl_rnd), flagged: o.flagged });

// ---------------------------------------------------------------- MAIN
const SPOT = loadSpot();
const BTC = loadBTC();
const PERP = loadPerp();
const SPOT_IDX = {}; SPOT_SYMS.forEach((s, i) => { SPOT_IDX[s] = i; });
for (const seg of SPOT.segs) computeLQ(seg);
for (const seg of PERP.segs) computeLQ(seg);
log('data loaded; SPOT segs', SPOT.segs.length, 'PERP segs', PERP.segs.length);

// hashes
function combinedHash(list) { return sha(Buffer.from(list.map(([f, h]) => `${f}:${h}\n`).join(''), 'utf8')); }
const spotUsed = SPOT.fileHashes.concat([[BTC.fname, BTC.hash]]).sort((a, b) => cmpStr(a[0], b[0]));
meta.inputs.spot1d = { combined_sha256_591_altcoins: combinedHash(SPOT.fileHashes), files_591: SPOT.fileHashes.length, combined_sha256_591_plus_BTCUSDT: combinedHash(spotUsed), files_592: spotUsed.length };
meta.inputs.perp1d = { combined_sha256: combinedHash(PERP.fileHashes), files: PERP.fileHashes.length };
amb('Input hash for spot1d: "files used" read as the 591 altcoin files plus BTCUSDT (benchmark c); both the 591-file and the 592-file combined hashes are reported.');

// halves
const shuffled = SPOT_SYMS.slice(); shuffle(shuffled, mulberry32(20261204));
const K1 = shuffled.slice(0, Math.ceil(shuffled.length / 2)).sort(cmpStr), K2 = shuffled.slice(Math.ceil(shuffled.length / 2)).sort(cmpStr);
const halfOf = new Uint8Array(SPOT_SYMS.length); K1.forEach((s) => { halfOf[SPOT_IDX[s]] = 1; }); K2.forEach((s) => { halfOf[SPOT_IDX[s]] = 2; });
meta.halves = { K1, K2, note: 'Fisher-Yates of the 591 symbols (ascending) with mulberry32(20261204); first 296 -> K1 (listed here in ascending order)', K1_shuffled_order: shuffled.slice(0, 296) };

// USDT late
const usdtLate = new Uint8Array(SPOT_SYMS.length);
SPOT_SYMS.forEach((s, i) => { const x = spotMan[s]; if (x.anyQuoteFirstBar && x.firstBar && (isoMs(x.firstBar) - isoMs(x.anyQuoteFirstBar)) / D > 365) usdtLate[i] = 1; });

log('computing states');
const SPOT_ST = computeStates(SPOT, 'SPOT');
const PERP_ST = computeStates(PERP, 'PERP');
log('states done');

const integrity = {
  SPOT: SPOT.integ,
  BTCUSDT: { rows: BTC.rows, first: BTC.first, last: BTC.last, calendarGaps: BTC.gaps },
  PERP: PERP.integ,
  expected_plan_1_4: { SPOT: { symbols: 591, keptSegments: 597, keptRows: 806389, endTypes: { end_of_data: 395, delisted: 171, migration: 25, cut: 6 }, bridges: 7, tbvGtV: 5, segmentsShorterThan150: 8 }, BTC: { rows: 3393 }, PERP: { symbols: 647, manifestDelisted: 145, segments: 659, keptRows: 602704, endTypes: { end_of_data: 501, delisted: 131, migration: 15, cut: 12 }, oiSubset: 79, oiRawRows: 144253 } },
};
{
  const e = integrity.expected_plan_1_4; const S = SPOT.integ, P = PERP.integ;
  const checks = [[S.symbols, e.SPOT.symbols], [S.keptSegments, e.SPOT.keptSegments], [S.keptRows, e.SPOT.keptRows], [S.endTypes.end_of_data, 395], [S.endTypes.delisted, 171], [S.endTypes.migration, 25], [S.endTypes.cut, 6], [S.bridgesPassing, 7], [S.tbvGtV, 5], [S.segmentsShorterThan150, 8], [S.qvLE0, 0], [S.nLE0, 0], [BTC.rows, 3393], [BTC.gaps, 0],
    [P.symbols, 647], [P.manifestDelisted, 145], [P.segments, 659], [P.keptRows, 602704], [P.endTypes.end_of_data, 501], [P.endTypes.delisted, 131], [P.endTypes.migration, 15], [P.endTypes.cut, 12], [P.oiSubset, 79], [P.oiRawRows, 144253], [P.nonConsecutiveInsideSegment, 0]];
  integrity.all_match_plan = checks.every(([a, b]) => a === b);
  integrity.mismatches = checks.filter(([a, b]) => a !== b);
  log('integrity match:', integrity.all_match_plan, JSON.stringify(integrity.mismatches));
}
meta.integrity = integrity;
meta.universes = { SPOT: SPOT_SYMS, PERP: PERP.syms, PERP_OI_subset: [...PERP.oiSubset].sort(cmpStr), M: [...M_SET].sort(cmpStr) };
meta.segments = {
  SPOT: SPOT.segs.map((s) => ({ symbol: s.sym, seg: s.segNo, first: iso(s.ms[0]), last: iso(s.lastMs), rows: s.n, end: s.end })),
  PERP: PERP.segs.map((s) => ({ symbol: s.sym, seg: s.segNo, first: iso(s.ms[0]), last: iso(s.lastMs), rows: s.n, end: s.end })),
};

// ---------------------------------------------------------------- Part 1
const UNIS = { SPOT: { U: SPOT, ST: SPOT_ST, syms: SPOT_SYMS }, PERP: { U: PERP, ST: PERP_ST, syms: PERP.syms } };
for (const k of Object.keys(UNIS)) UNIS[k].outcome = makeOutcome(UNIS[k].U);

amb('S2 when a row in W_i has trades <= 0 (ATS null): the whole S2 condition at that row is false (no such SPOT rows exist; PERP count in meta.integrity.PERP.tradesLE0Rows).');
amb('Random-coin references: "kept rows at ms_e and the next day" read as row r with ms = ms_e and row r+1 of the same segment with ms = ms_e + 1 day; LQ and age at row r. For PERP S5 tests random references are not restricted to the OI subset.');
amb('PERP S5 controls: "non-null OI at the needed rows" read as OI non-null at e\'-1 and e\'-L (E1) or at a\'-1 and a\'-L (E2), symbol in OI subset.');
amb('p_rnd = mean over usable events that have >= 1 random reference with a non-excluded outcome of the mean over those references; OR_rnd uses p_sig of all usable events.');
amb('Bootstrap: one stream per test; m* = sum d / count and OR* from pooled p_sig*/p_ctl* over drawn symbols; ci_OR null if any replicate has a null OR (count reported). Subsets: no bootstrap.');
amb('Part 1 month key = 12*UTCyear + (UTC month 1..12) of ms_e.');
amb('USDT-late split: (firstBar - anyQuoteFirstBar) > 365 days from the manifest; delisted-at-end subset = event segment end type "delisted".');
amb('Balance table: computed over matched events (>= 1 control) and their used controls for the primary test; days since episode start = calendar days from the episode\'s first row to the event/control row; for E2 rows the episode is the anchor\'s episode.');

const csvLines = ['universe,test,role,q,symbol,seg,e_ms,entry_ms,P0,age,period,half,' + OUTS.slice(0, 12).join(',') + ',death365,mm365'];
const part1 = { SPOT: [], PERP: [] };
const eventsMeta = { SPOT: { bases: [], tests: [] }, PERP: { bases: [], tests: [] } };
const baseRates = { SPOT: [], PERP: [] };

function buildRandomDayLists(U) {
  const lists = Array.from({ length: NDAYS }, () => []);
  for (const seg of U.segs) for (let r = 89; r < seg.n - 1; r++) { if (seg.LQ[r] < 100000) continue; if (seg.ms[r + 1] !== seg.ms[r] + D) continue; lists[seg.day[r]].push({ s: seg.s, seg, r }); }
  for (const L of lists) L.sort((a, b) => a.s - b.s);
  return lists;
}

function periodOf(ms) { return ms < H_START ? 'R' : 'H'; }
function monthKey(ms) { const d = new Date(ms); return 12 * d.getUTCFullYear() + d.getUTCMonth() + 1; }

for (const uniName of ['SPOT', 'PERP']) {
  const { U, ST } = UNIS[uniName]; const outcome = UNIS[uniName].outcome;
  const randLists = buildRandomDayLists(U);
  const tests = testList(uniName);
  // base-level reporting
  for (let b = 0; b < 4; b++) {
    const st = ST[b];
    const symsWith = new Set(st.episodes.map((e) => e.sym));
    const lastEnd = {}; for (const seg of U.segs) lastEnd[seg.sym] = seg.end;
    eventsMeta[uniName].bases.push({ base: BASES[b].id, baseTrueRows: st.baseRows, baseTrueRowsByYear: st.baseByYear, episodes: st.episodes.length, symbolsWithEpisode: symsWith.size, shareEpisodesOnDelistedSymbols: r8(st.episodes.filter((e) => lastEnd[e.sym] === 'delisted').length / Math.max(1, st.episodes.length)), episodeList: st.episodes.map((e) => [e.sym, U.segs[e.g].segNo, iso(U.segs[e.g].ms[e.first])]) });
  }
  // base rates (5.5)
  const rateBlock = (obsList) => {
    const mk = (list) => {
      const o = { n: list.length };
      OUTS.forEach((nm, k) => { const v = list.map((x) => x.out[k]).filter((x) => x !== null); o[nm] = { n: v.length, rate: v.length ? r8(v.reduce((a, b) => a + b, 0) / v.length) : null }; });
      const mm = list.map((x) => x.mm365).filter((x) => x !== null).sort(cmpNum);
      o.mm365 = { n: mm.length, q50: r8(quantNR(mm, 0.5)), q75: r8(quantNR(mm, 0.75)), q90: r8(quantNR(mm, 0.9)), q99: r8(quantNR(mm, 0.99)) };
      return o;
    };
    const res = { all: mk(obsList), R: mk(obsList.filter((x) => x.period === 'R')), H: mk(obsList.filter((x) => x.period === 'H')), byYear: {} };
    const years = [...new Set(obsList.map((x) => x.year))].sort(cmpNum);
    for (const y of years) res.byYear[y] = mk(obsList.filter((x) => x.year === y));
    return res;
  };
  for (let b = 0; b < 4; b++) {
    const obs = [];
    for (const e of ST[b].episodes) { const seg = U.segs[e.g]; if (e.first + 1 >= seg.n) continue; const oc = outcome(seg, e.first + 1); obs.push({ out: oc.out, mm365: oc.mm365, period: periodOf(oc.entryMs), year: new Date(seg.ms[e.first]).getUTCFullYear() }); }
    baseRates[uniName].push({ base: BASES[b].id, episodeFirstRows: rateBlock(obs) });
  }
  {
    const obs = [];
    for (const seg of U.segs) for (let r = 89; r < seg.n - 1; r++) { if (new Date(seg.ms[r]).getUTCDate() !== 1) continue; if (seg.LQ[r] < 100000) continue; const oc = outcome(seg, r + 1); obs.push({ out: oc.out, mm365: oc.mm365, period: periodOf(oc.entryMs), year: new Date(seg.ms[r]).getUTCFullYear() }); }
    baseRates[uniName].push({ base: 'random_coin_days', note: 'kept rows on the 1st calendar day of a UTC month, LQ >= 100000, age >= 90, entry next row open', rates: rateBlock(obs) });
  }
  log(uniName, 'base rates done');

  const testResults = [];
  for (const T of tests) {
    const { b, f, e: E, v, u } = T; const L = BASES[b].L;
    const isS5 = f === 4;
    const oiOk = (seg, a) => a - L >= 0 && a - 1 >= 0 && !Number.isNaN(seg.oi[a - 1]) && !Number.isNaN(seg.oi[a - L]);
    // events
    const evs = []; let noEntry = 0;
    for (const seg of U.segs) {
      const B = seg.B[b], F = B.fam[f];
      if (E === 0) {
        const seen = new Set();
        for (let i = 0; i < seg.n; i++) if (F.sig[i] && !seen.has(B.ep[i])) { seen.add(B.ep[i]); if (i + 1 < seg.n) evs.push({ seg, e: i, ep: B.ep[i], a: i }); else noEntry++; }
      } else {
        const seen = new Set();
        for (let j = 0; j < seg.n; j++) if (F.boA[j] >= 0) { const ep = B.ep[F.boA[j]]; if (seen.has(ep)) continue; seen.add(ep); if (j + 1 < seg.n) evs.push({ seg, e: j, ep, a: F.boA[j] }); else noEntry++; }
      }
    }
    evs.sort((x, y) => (x.seg.ms[x.e] - y.seg.ms[y.e]) || cmpStr(x.seg.sym, y.seg.sym));
    if (evs.length >= 100000) throw new Error('>= 100000 events');
    // control rows by day
    const ctlDays = Array.from({ length: NDAYS }, () => []);
    for (const seg of U.segs) {
      if (isS5 && !PERP.oiSubset.has(seg.sym)) continue;
      const B = seg.B[b], F = B.fam[f];
      for (let i = 0; i < seg.n - 1; i++) {
        if (E === 0) { if (!F.noSig[i]) continue; if (isS5 && !oiOk(seg, i)) continue; ctlDays[seg.day[i]].push({ seg, r: i, ep: B.ep[i], a: i }); }
        else { const a = F.boP[i]; if (a < 0) continue; if (isS5 && !oiOk(seg, a)) continue; ctlDays[seg.day[i]].push({ seg, r: i, ep: B.ep[a], a }); }
      }
    }
    const used = new Set();
    let unmatched = { R: 0, H: 0 };
    const recs = [];
    evs.forEach((ev, q) => {
      const seg = ev.seg; const de = seg.day[ev.e]; const msE = seg.ms[ev.e]; const abE = ab(ev.e + 1);
      const best = new Map();
      for (let dd = Math.max(0, de - 15); dd <= Math.min(NDAYS - 1, de + 15); dd++) {
        for (const c of ctlDays[dd]) {
          if (c.seg.sym === seg.sym) continue; if (used.has(c.ep)) continue; if (ab(c.r + 1) !== abE) continue;
          const dist = Math.abs(c.seg.ms[c.r] - msE); const cur = best.get(c.ep);
          if (!cur || dist < cur.dist || (dist === cur.dist && c.seg.ms[c.r] < cur.c.seg.ms[cur.c.r])) best.set(c.ep, { c, dist });
        }
      }
      const cands = [...best.values()].map((x) => x.c).sort((x, y) => cmpStr(x.seg.sym, y.seg.sym) || (x.seg.ms[x.r] - y.seg.ms[y.r]));
      shuffle(cands, mulberry32(20261210 + 100000 * u + q));
      const ctls = cands.slice(0, 5); for (const c of ctls) used.add(c.ep);
      // randoms
      const rl = randLists[de].filter((x) => x.seg.sym !== seg.sym);
      shuffle(rl, mulberry32(1000000000 + 100000 * u + q));
      const rnd = rl.slice(0, 5);
      const oc = outcome(seg, ev.e + 1);
      const period = periodOf(oc.entryMs);
      if (!ctls.length) unmatched[period]++;
      recs.push({ q, ev, oc, period, ctls: ctls.map((c) => ({ c, oc: outcome(c.seg, c.r + 1) })), rnd: rnd.map((x) => ({ x, oc: outcome(x.seg, x.r + 1) })) });
    });
    // csv
    const halfStr = (seg) => uniName === 'SPOT' ? `K${halfOf[seg.s]}` : '';
    const line = (role, q, seg, r, oc) => `${uniName},${T.id},${role},${q},${seg.sym},${seg.segNo},${seg.ms[r]},${oc.entryMs},${oc.P0},${r + 1},${periodOf(oc.entryMs)},${halfStr(seg)},${oc.out.map((x) => (x === null ? '' : x)).join(',')},${oc.mm365 === null ? '' : oc.mm365}`;
    for (const R of recs) {
      csvLines.push(line('event', R.q, R.ev.seg, R.ev.e, R.oc));
      for (const c of R.ctls) csvLines.push(line('control', R.q, c.c.seg, c.c.r, c.oc));
      for (const x of R.rnd) csvLines.push(line('random', R.q, x.x.seg, x.x.r, x.oc));
    }
    // items per outcome
    const itemsFor = (k) => {
      const items = [];
      for (const R of recs) {
        const Y = R.oc.out[k]; if (Y === null) continue;
        const cy = R.ctls.map((c) => c.oc.out[k]).filter((x) => x !== null); if (!cy.length) continue;
        const ry = R.rnd.map((x) => x.oc.out[k]).filter((x) => x !== null);
        const cm = cy.reduce((a, b2) => a + b2, 0) / cy.length; const rm = ry.length ? ry.reduce((a, b2) => a + b2, 0) / ry.length : null;
        const seg = R.ev.seg; const msE = seg.ms[R.ev.e];
        items.push({ Y, cm, rm, d: Y - cm, sym: seg.sym, mon: monthKey(msE), period: R.period, half: uniName === 'SPOT' ? halfOf[seg.s] : 0, entryYear: new Date(R.oc.entryMs).getUTCFullYear(), year: new Date(msE).getUTCFullYear(), late: uniName === 'SPOT' ? usdtLate[seg.s] : 0, delisted: seg.end === 'delisted' });
      }
      return items;
    };
    const prim = itemsFor(PRIMARY);
    const st = p1stats(prim);
    const bs = bootstrap(prim, u);
    const subsets = {};
    const subDefs = uniName === 'SPOT'
      ? { R: (x) => x.period === 'R', H: (x) => x.period === 'H', K1: (x) => x.half === 1, K2: (x) => x.half === 2, without_entries_2020_2021: (x) => x.entryYear !== 2020 && x.entryYear !== 2021, usdt_late: (x) => x.late === 1, usdt_not_late: (x) => x.late === 0, delisted_at_end: (x) => x.delisted, not_delisted_at_end: (x) => !x.delisted }
      : { R: (x) => x.period === 'R', H: (x) => x.period === 'H', without_entries_2020_2021: (x) => x.entryYear !== 2020 && x.entryYear !== 2021, delisted_at_end: (x) => x.delisted, not_delisted_at_end: (x) => !x.delisted };
    for (const [nm, fn] of Object.entries(subDefs)) subsets[nm] = roundStats(p1stats(prim.filter(fn)));
    subsets.byYear = {};
    for (const y of [...new Set(prim.map((x) => x.year))].sort(cmpNum)) subsets.byYear[y] = roundStats(p1stats(prim.filter((x) => x.year === y)));
    const outcomes = {};
    OUTS.forEach((nm, k) => { const it = k === PRIMARY ? prim : itemsFor(k); const s = p1stats(it); outcomes[nm] = { ...roundStats(s), R: roundStats(p1stats(it.filter((x) => x.period === 'R'))), H: roundStats(p1stats(it.filter((x) => x.period === 'H'))) }; });
    // MM365 descriptive
    const mmE = recs.map((R) => R.oc.mm365).filter((x) => x !== null).sort(cmpNum);
    const mmC = recs.flatMap((R) => R.ctls.map((c) => c.oc.mm365)).filter((x) => x !== null).sort(cmpNum);
    const mmQ = (a) => ({ n: a.length, q50: r8(quantNR(a, 0.5)), q75: r8(quantNR(a, 0.75)), q90: r8(quantNR(a, 0.9)), q99: r8(quantNR(a, 0.99)) });
    // balance table
    const balRow = (seg, r, ep) => {
      const B = seg.B[b]; const [rh, rl] = rangeHL(seg, r, L); const st0 = UNIS[uniName].ST[b].episodes[ep];
      return { LQ: seg.LQ[r], DD: 1 - seg.c[r] / seg.MAXC[r], WID: Math.log(rh / rl), age: r + 1, daysInEp: (seg.ms[r] - seg.ms[st0.first]) / D };
    };
    const evB = [], ctB = [], ratio = [];
    for (const R of recs) { if (!R.ctls.length) continue; const eb = balRow(R.ev.seg, R.ev.e, R.ev.ep); evB.push(eb); const lqs = []; for (const c of R.ctls) { const cb = balRow(c.c.seg, c.c.r, c.c.ep); ctB.push(cb); lqs.push(cb.LQ); } ratio.push(eb.LQ / median(lqs)); }
    const summ = (arr) => { const o = {}; for (const k of ['LQ', 'DD', 'WID', 'age', 'daysInEp']) { const v = arr.map((x) => x[k]); o[k] = { median: r8(median(v)), mean: r8(v.reduce((a, b2) => a + b2, 0) / Math.max(1, v.length)) }; } o.n = arr.length; return o; };
    const balance = { events: summ(evB), controls: summ(ctB), median_LQ_ratio_event_to_controls: r8(median(ratio)) };
    const usableBy = { R: prim.filter((x) => x.period === 'R').length, H: prim.filter((x) => x.period === 'H').length };
    const res = { v, u, id: T.id, ...roundStats(st), ci_m: bs.ci_m ? bs.ci_m.map(r8) : null, ci_OR: bs.ci_OR ? bs.ci_OR.map(r8) : null, ci_OR_null_replicates: bs.ci_OR_null_replicates, bh: false, events: evs.length, no_entry: noEntry, unmatched, usable: prim.length, usable_by_period: usableBy, subsets, outcomes, mm365_events: mmQ(mmE), mm365_controls: mmQ(mmC), balance, _p: st.p, _m: st.m };
    testResults.push(res);
    eventsMeta[uniName].tests.push({ v, id: T.id, events: evs.length, no_entry: noEntry, unmatched, matched: recs.filter((R) => R.ctls.length).length, usable_primary: prim.length, usable_by_period: usableBy, events_by_period: { R: recs.filter((R) => R.period === 'R').length, H: recs.filter((R) => R.period === 'H').length } });
    log(uniName, T.id, 'events', evs.length, 'usable', prim.length, 'm', st.m === null ? null : st.m.toFixed(4), 'p', st.p.toFixed(4));
  }
  if (uniName === 'SPOT') {
    const ord = testResults.map((x) => x).sort((a, b) => (a._p - b._p) || (a.v - b.v));
    let kStar = 0; ord.forEach((x, i) => { if (x._p <= 0.05 * (i + 1) / 32) kStar = i + 1; });
    for (let i = 0; i < kStar; i++) ord[i].bh = true;
    part1.BH = { q: 0.05, m: 32, k_star: kStar, set: ord.slice(0, kStar).map((x) => x.id) };
  }
  part1[uniName] = testResults;
}
for (const u of ['SPOT', 'PERP']) for (const x of part1[u]) { x._keep = { p: x._p, m: x._m }; delete x._p; delete x._m; }
log('Part 1 done');

// ---------------------------------------------------------------- Part 2
const CELLS = [
  { id: 'R', start: '2018-01-01', end: '2023-12-31', half: 0 },
  { id: 'H', start: '2024-01-01', end: '2026-11-30', half: 0 },
  { id: 'K1', start: '2018-01-01', end: '2026-11-30', half: 1 },
  { id: 'K2', start: '2018-01-01', end: '2026-11-30', half: 2 },
  { id: 'RK1', start: '2018-01-01', end: '2023-12-31', half: 1 },
  { id: 'RK2', start: '2018-01-01', end: '2023-12-31', half: 2 },
  { id: 'HK1', start: '2024-01-01', end: '2026-11-30', half: 1 },
  { id: 'HK2', start: '2024-01-01', end: '2026-11-30', half: 2 },
];
for (const c of CELLS) { c.sd = dayOf(isoMs(c.start)); c.ed = dayOf(isoMs(c.end)); c.N = c.ed - c.sd + 1; c.inCell = (s) => c.half === 0 || halfOf[s] === c.half; }
const EXITS = ['X1', 'X2', 'X3', 'X4'];
const isSunday = (day) => new Date(msOfDay(day)).getUTCDay() === 0;

// candidate lists per kind per Sunday
// kinds: variants (32): kind index v; (a) refs: 32+v; S0: 64 + 2*b + e
const KINDS = [];
for (let b = 0; b < 4; b++) for (let f = 0; f < 4; f++) for (let e = 0; e < 2; e++) KINDS.push({ k: KINDS.length, type: 'variant', b, f, e, v: 8 * b + 2 * f + e, id: `${BASES[b].id}_${FAMS[f]}_${ENTRIES[e]}` });
for (let b = 0; b < 4; b++) for (let f = 0; f < 4; f++) for (let e = 0; e < 2; e++) KINDS.push({ k: KINDS.length, type: 'a', b, f, e, v: 8 * b + 2 * f + e, id: `${BASES[b].id}_${FAMS[f]}_${ENTRIES[e]}_a` });
for (let b = 0; b < 4; b++) for (let e = 0; e < 2; e++) KINDS.push({ k: KINDS.length, type: 'S0', b, f: -1, e, id: `${BASES[b].id}_S0_${ENTRIES[e]}` });
const varKind = (v) => KINDS[v];
const aKind = (v) => KINDS[32 + v];

log('building candidate lists');
const CANDS = KINDS.map(() => new Array(NDAYS).fill(null));
const POOLS = [0, 1, 2, 3].map(() => new Array(NDAYS).fill(null));
for (const seg of SPOT.segs) {
  for (let r = 0; r < seg.n - 1; r++) {
    const d = seg.day[r]; if (!isSunday(d)) continue; if (seg.day[r + 1] !== d + 1) continue;
    const cand = { s: seg.s, seg, r, LQ: seg.LQ[r] };
    const push = (k) => { if (!CANDS[k][d]) CANDS[k][d] = []; CANDS[k][d].push(cand); };
    for (let b = 0; b < 4; b++) {
      const B = seg.B[b];
      if (B.base[r]) { if (!POOLS[b][d]) POOLS[b][d] = []; POOLS[b][d].push(cand); }
      // look-back rows j with ms in [d-6, d]
      const js = []; for (let j = r; j >= 0 && seg.ms[j] >= seg.ms[r] - 6 * D; j--) js.push(j);
      const brk = (arr) => js.some((j) => arr[j] >= 0 && seg.c[r] > B.RH[arr[j]]);
      if (B.base[r]) push(64 + 2 * b);
      if (brk(B.bo0)) push(64 + 2 * b + 1);
      for (let f = 0; f < 4; f++) {
        const F = B.fam[f]; const v = 8 * b + 2 * f;
        if (F.sig[r]) push(v);
        if (brk(F.boA)) push(v + 1);
        if (F.noSig[r]) push(32 + v);
        if (brk(F.boP)) push(32 + v + 1);
      }
    }
  }
}
for (const K of CANDS) for (const L of K) if (L) L.sort((a, b) => (b.LQ - a.LQ) || (a.s - b.s));
for (const P of POOLS) for (const L of P) if (L) L.sort((a, b) => a.s - b.s);
log('candidate lists built');

amb('Part 2: a position whose segment ends at row b on the cell end day is sold by the segment-end rule (not marked period_end); the close-of-day equity mark is taken after segment-end sales.');
amb('Part 2 X4: if a stop was triggered at the previous close and the 365-day exit falls on the same open, the reason is "stop" (same price).');
amb('Part 2 X3 has no time limit (Donchian trailing only).');
amb('Part 2 (comparator round 1): "coins already held are not candidates" = held after the close of the decision day d (before exits at the open of t); a coin sold at the open of t is not re-bought that day. Same for the null pool.');
amb('Part 2 positions per month = positions opened / (N / 30.4375); turnover = (sum of buy cash + sum of gross sale notional qty*px) / mean daily close equity / (N / 365.25).');
amb('pnl_stressed in positions CSV = pnl of that main-run position if dead coins (delisted/cut exits) were priced at 0 (-cost basis); the stressed portfolio run itself is a separate simulation (X1, all cells, variants, (a) and S0).');
amb('Null: the min(n_t, free slots, |pool|) coins are drawn first (all draws consumed), then bought in draw order with the normal sizing (stop at S < T/2). Pool coins need a kept row at d and at t in the same segment.');
amb('Calendar-year returns: equity at the last day of each year inside the cell divided by equity at the end of the previous year (1 at the cell start) minus 1.');

function simulate(cfg) {
  // cfg: cell, exit, kind (candidates array by day) | null, stressed, neutral (Set) | null, nullMode {counts, pool, rng} | null, record
  const { cell, exit } = cfg; const hold = exit === 'X2' ? 180 : 365; const timeExit = exit !== 'X3';
  let cash = 1; const pos = []; const held = new Uint8Array(SPOT_SYMS.length);
  const N = cell.N; const eq = new Float64Array(N); let eqPrev = 1;
  const positions = cfg.record ? [] : null; const opened = new Int32Array(N);
  let sumOpen = 0, sumInv = 0, traded = 0;
  const closePos = (p, px, ms, reason, stressedZero) => {
    const proceeds = stressedZero ? 0 : p.qty * px * (1 - COST);
    cash += proceeds; traded += p.qty * px; held[p.s] = 0;
    if (positions) {
      const pnl = proceeds - p.S;
      const dead = reason === 'delisted' || reason === 'cut';
      positions.push({ symbol: p.seg.sym, s: p.s, seg: p.seg.segNo, decision_ms: p.decMs, entry_ms: p.entryMs, entry_px: p.entryPx, qty: p.qty, exit_ms: ms, exit_px: stressedZero ? 0 : px, reason, net_ret: proceeds / p.S - 1, pnl, pnl_stressed: dead ? -p.S : pnl, S: p.S });
    }
  };
  for (let ti = 0; ti < N; ti++) {
    const t = cell.sd + ti;
    // comparator fix (plan 6.2 "Coins already held are not candidates", candidates at d): held = held after the close of d, before exits at the open of t
    const heldD = isSunday(t - 1) ? held.slice() : null;
    // (1) exits at open
    for (let k = pos.length - 1; k >= 0; k--) {
      const p = pos[k]; if (p.nx >= p.seg.n || p.seg.day[p.nx] !== t) continue;
      const r = p.nx; let reason = null;
      if (p.pending) reason = p.pending;
      else if (timeExit && p.seg.ms[r] >= p.entryMs + hold * D) reason = 'hold';
      if (reason) { const px = p.neutral ? p.entryPx : p.seg.o[r]; closePos(p, px, p.seg.ms[r], reason, false); pos.splice(k, 1); }
    }
    // (2) buys
    if (isSunday(t - 1)) {
      const d = t - 1; const T = eqPrev / 20; let free = 20 - pos.length;
      let list = null;
      if (cfg.nullMode) {
        const nt = cfg.nullMode.counts[ti];
        if (nt > 0) {
          const pool = (cfg.nullMode.pool[d] || []).filter((x) => cell.inCell(x.s) && !heldD[x.s]);
          const kk = Math.min(nt, free, pool.length); list = [];
          for (let z = 0; z < kk; z++) { const j = Math.floor(cfg.nullMode.rng() * pool.length); list.push(pool[j]); pool.splice(j, 1); }
        }
      } else list = cfg.cands[d];
      if (list) {
        for (const c of list) {
          if (free <= 0) break;
          if (!cell.inCell(c.s) || held[c.s] || heldD[c.s]) continue;
          const S = Math.min(T, cash); if (S < T / 2) break;
          const r = c.r + 1; const px = c.seg.o[r];
          const qty = S * (1 - COST) / px; cash -= S; traded += S;
          const entryMs = c.seg.ms[r];
          const neutral = cfg.neutral ? cfg.neutral.has(`${c.seg.sym}|${entryMs}`) : false;
          pos.push({ s: c.s, seg: c.seg, nx: r, entryMs, entryPx: px, qty, S, decMs: c.seg.ms[c.r], last: px, pending: null, neutral });
          held[c.s] = 1; free--; opened[ti]++;
        }
      }
    }
    // (3) close
    for (let k = pos.length - 1; k >= 0; k--) {
      const p = pos[k]; if (p.nx >= p.seg.n || p.seg.day[p.nx] !== t) continue;
      const r = p.nx; const seg = p.seg; p.last = seg.c[r]; p.nx = r + 1;
      if (r === seg.n - 1 && seg.end !== 'end_of_data') {
        const zero = cfg.stressed && (seg.end === 'delisted' || seg.end === 'cut');
        closePos(p, p.neutral ? p.entryPx : seg.c[r], seg.ms[r], seg.end, zero); pos.splice(k, 1); continue;
      }
      if (exit === 'X3') { let mn = Infinity; for (let j = Math.max(0, r - 10); j < r; j++) if (seg.l[j] < mn) mn = seg.l[j]; if (r - 10 >= 0 && seg.c[r] < mn) p.pending = 'donchian'; }
      if (exit === 'X4' && seg.c[r] <= 0.5 * p.entryPx) p.pending = 'stop';
    }
    let val = 0; for (const p of pos) val += p.qty * (p.neutral ? p.entryPx : p.last);
    const E = cash + val; eq[ti] = E; eqPrev = E;
    sumOpen += pos.length; sumInv += E > 0 ? val / E : 0;
  }
  // period end
  const endMs = msOfDay(cell.ed);
  if (positions) for (const p of pos) { const lastMs = p.nx - 1 >= 0 ? p.seg.ms[p.nx - 1] : endMs; const px = p.neutral ? p.entryPx : p.last; const proceeds = p.qty * px * (1 - COST); const pnl = proceeds - p.S; positions.push({ symbol: p.seg.sym, s: p.s, seg: p.seg.segNo, decision_ms: p.decMs, entry_ms: p.entryMs, entry_px: p.entryPx, qty: p.qty, exit_ms: lastMs, exit_px: px, reason: 'period_end', net_ret: proceeds / p.S - 1, pnl, pnl_stressed: pnl, S: p.S }); }
  const E_end = eq[N - 1];
  const cagr = E_end > 0 ? Math.pow(E_end, 365.25 / N) - 1 : -1;
  return { eq, E_end, cagr, positions, opened, meanOpen: sumOpen / N, meanInv: sumInv / N, traded };
}

function eqMetrics(eq, cell) {
  const N = cell.N; let peak = 1, mdd = 0; let s = 0;
  for (let i = 0; i < N; i++) { if (eq[i] > peak) peak = eq[i]; const dd = eq[i] / peak - 1; if (dd < mdd) mdd = dd; s += eq[i]; }
  const E_end = eq[N - 1]; const cagr = E_end > 0 ? Math.pow(E_end, 365.25 / N) - 1 : -1;
  const years = {}; let prev = 1;
  for (let i = 0; i < N; i++) { const dt = new Date(msOfDay(cell.sd + i)); const y = dt.getUTCFullYear(); const last = i === N - 1 || new Date(msOfDay(cell.sd + i + 1)).getUTCFullYear() !== y; if (last) { years[y] = r8(eq[i] / prev - 1); prev = eq[i]; } }
  return { final_equity: E_end, CAGR: cagr, maxDD: mdd, calmar: mdd < 0 ? cagr / Math.abs(mdd) : null, years, meanEq: s / N };
}
function fullMetrics(sim, cell) {
  const em = eqMetrics(sim.eq, cell);
  const P = sim.positions || [];
  const rets = P.map((p) => p.net_ret).sort(cmpNum);
  const wins = P.filter((p) => p.net_ret > 0), losses = P.filter((p) => p.net_ret <= 0);
  const byPnl = P.slice().sort((a, b) => (b.pnl - a.pnl) || cmpStr(a.symbol, b.symbol) || (a.entry_ms - b.entry_ms));
  const sumAll = P.reduce((a, p) => a + p.pnl, 0); const sumTop = byPnl.slice(0, 5).reduce((a, p) => a + p.pnl, 0);
  const reasons = {}; for (const p of P) { if (!reasons[p.reason]) reasons[p.reason] = { n: 0, sumRet: 0 }; reasons[p.reason].n++; reasons[p.reason].sumRet += p.net_ret; }
  for (const k of Object.keys(reasons)) reasons[k] = { n: reasons[k].n, mean_ret: r8(reasons[k].sumRet / reasons[k].n) };
  return {
    final_equity: r8(em.final_equity), CAGR: r8(em.CAGR), maxDD: r8(em.maxDD), CAGR_over_absDD: r8(em.calmar), years: em.years,
    positions: P.length, symbols: new Set(P.map((p) => p.symbol)).size, positions_per_month: r8(P.length / (cell.N / 30.4375)), mean_open_positions: r8(sim.meanOpen), mean_invested_share: r8(sim.meanInv),
    win_pct: P.length ? r8(wins.length / P.length) : null, mean_win: wins.length ? r8(wins.reduce((a, p) => a + p.net_ret, 0) / wins.length) : null, mean_loss: losses.length ? r8(losses.reduce((a, p) => a + p.net_ret, 0) / losses.length) : null,
    median_ret: rets.length ? r8(rets.length % 2 ? rets[(rets.length - 1) / 2] : (rets[rets.length / 2 - 1] + rets[rets.length / 2]) / 2) : null, max_ret: rets.length ? r8(rets[rets.length - 1]) : null,
    top5_share: sumAll > 0 ? r8(sumTop / sumAll) : null, top5_pnl_sum: r8(sumTop), all_pnl_sum: r8(sumAll),
    turnover: r8(sim.traded / em.meanEq / (cell.N / 365.25)), exits: reasons,
  };
}

const POS_FILE = path.join(BIG_OUT, 'positions_B.csv.gz');
fs.writeFileSync(POS_FILE, zlib.gzipSync('kind,id,cell,exit,symbol,seg,decision_ms,entry_ms,entry_px,qty,exit_ms,exit_px,reason,net_ret,pnl,pnl_stressed\n'));
let posCsv = []; let posCount = 0;
const flushPos = () => { if (posCsv.length) { fs.appendFileSync(POS_FILE, zlib.gzipSync(posCsv.join('\n') + '\n')); posCount += posCsv.length; posCsv = []; } };
const pushPos = (kind, id, cell, exit, P) => { for (const p of P) posCsv.push(`${kind},${id},${cell},${exit},${p.symbol},${p.seg},${p.decision_ms},${p.entry_ms},${p.entry_px},${p.qty},${p.exit_ms},${p.exit_px},${p.reason},${p.net_ret},${p.pnl},${p.pnl_stressed}`); };

const P2 = { variants: {}, a: {}, S0: {}, benchmarks: {} };
const realRuns = {}; // `${v}|${cell}` -> sim X1 main
log('Part 2 simulations');
for (const K of KINDS) {
  const out = {};
  for (const cell of CELLS) {
    out[cell.id] = {};
    for (const exit of EXITS) {
      const sim = simulate({ cell, exit, cands: CANDS[K.k], record: true });
      const met = fullMetrics(sim, cell);
      out[cell.id][exit] = met;
      pushPos(K.type, K.id, cell.id, exit, sim.positions);
      if (exit === 'X1') {
        const ss = simulate({ cell, exit, cands: CANDS[K.k], stressed: true, record: false });
        const sm = eqMetrics(ss.eq, cell);
        out[cell.id].X1_stressed = { final_equity: r8(sm.final_equity), CAGR: r8(sm.CAGR), maxDD: r8(sm.maxDD) };
        out[cell.id].X1._cagr = sim.cagr; out[cell.id].X1_stressed._cagr = ss.cagr;
        if (K.type === 'variant') {
          realRuns[`${K.v}|${cell.id}`] = sim;
          if (['H', 'K1', 'K2'].includes(cell.id)) {
            const top = sim.positions.slice().sort((a, b) => (b.pnl - a.pnl) || cmpStr(a.symbol, b.symbol) || (a.entry_ms - b.entry_ms)).slice(0, 5);
            const neutral = new Set(top.map((p) => `${p.symbol}|${p.entry_ms}`));
            const tn = simulate({ cell, exit, cands: CANDS[K.k], neutral, record: false });
            const tm = eqMetrics(tn.eq, cell);
            out[cell.id].X1_top5_neutralised = { neutralised: top.map((p) => ({ symbol: p.symbol, entry_ms: p.entry_ms, pnl: r8(p.pnl) })), final_equity: r8(tm.final_equity), CAGR: r8(tm.CAGR), maxDD: r8(tm.maxDD), _cagr: tn.cagr };
          }
        }
      }
    }
  }
  flushPos();
  (K.type === 'variant' ? P2.variants : K.type === 'a' ? P2.a : P2.S0)[K.id] = out;
}
log('Part 2 main sims done');

// ---------------------------------------------------------------- benchmarks
// per symbol day maps for SPOT
const segAt = SPOT_SYMS.map(() => new Int32Array(NDAYS).fill(-1));
const rowAt = SPOT_SYMS.map(() => new Int32Array(NDAYS).fill(-1));
for (const seg of SPOT.segs) for (let i = 0; i < seg.n; i++) { segAt[seg.s][seg.day[i]] = seg.g; rowAt[seg.s][seg.day[i]] = i; }
// Donchian state per segment
for (const seg of SPOT.segs) {
  const st = new Uint8Array(seg.n); let cur = 0;
  for (let j = 0; j < seg.n; j++) {
    if (j >= 1) {
      let mxh = -Infinity, mnl = Infinity;
      for (let k = Math.max(0, j - 20); k < j; k++) if (seg.h[k] > mxh) mxh = seg.h[k];
      for (let k = Math.max(0, j - 10); k < j; k++) if (seg.l[k] < mnl) mnl = seg.l[k];
      if (seg.c[j] > mxh) cur = 1; else if (seg.c[j] < mnl) cur = 0;
    }
    st[j] = cur;
  }
  seg.dState = st;
}
amb('(b): a held coin without a row on the rebalance day is valued at its last close and sold at that price as part of the rebalance turnover; eligibility needs kept rows at d (decision) and t in the same segment.');
amb('(d): Donchian windows clipped at the segment start (j >= 1); the state starts "out"; buys need S = min(E/10, cash) > 0 (no half-size rule); buy order = basket order (LQ desc, symbol); E = equity at the previous day close; month-start sells before buys; state-out sells (reason donchian) take priority over basket exits (reason basket) on the same open (comparator round 1); a basket coin is bought at the open of a row whose previous row (same segment) closed with state "in".');
function benchB(cell) {
  let cash = 1; let hold = new Map(); // s -> {seg, qty, last, nx}
  const N = cell.N; const eq = new Float64Array(N);
  for (let ti = 0; ti < N; ti++) {
    const t = cell.sd + ti; const dt = new Date(msOfDay(t));
    if (dt.getUTCDate() === 1) {
      const d = t - 1; const elig = [];
      for (let s = 0; s < SPOT_SYMS.length; s++) {
        if (!cell.inCell(s)) continue; const g = segAt[s][t]; if (g < 0 || segAt[s][d] !== g) continue;
        const seg = SPOT.segs[g]; const rd = rowAt[s][d]; if (seg.LQ[rd] < 100000 || rd + 1 < 31) continue; elig.push({ s, seg, r: rowAt[s][t] });
      }
      let V = cash; const cur = new Map();
      for (const [s, h] of hold) { const g = segAt[s][t]; const px = (g === h.seg.g) ? h.seg.o[rowAt[s][t]] : h.last; const val = h.qty * px; V += val; cur.set(s, val); }
      const n = elig.length;
      if (V > 0) {
        let TO = 0; const tgt = new Map(); for (const e of elig) tgt.set(e.s, 1 / n);
        const union = new Set([...cur.keys(), ...tgt.keys()]);
        for (const s of [...union].sort(cmpNum)) TO += Math.abs((tgt.get(s) || 0) - (cur.get(s) || 0) / V);
        const V2 = V * (1 - COST * TO);
        hold = new Map();
        if (n) { for (const e of elig) { const px = e.seg.o[e.r]; hold.set(e.s, { seg: e.seg, qty: (V2 / n) / px, last: px, nx: e.r }); } cash = 0; } else cash = V2;
      }
    }
    for (const [s, h] of [...hold]) {
      if (h.nx >= h.seg.n || h.seg.day[h.nx] !== t) continue; const r = h.nx; h.last = h.seg.c[r]; h.nx = r + 1;
      if (r === h.seg.n - 1 && h.seg.end !== 'end_of_data') { cash += h.qty * h.last * (1 - COST); hold.delete(s); }
    }
    let val = 0; for (const h of hold.values()) val += h.qty * h.last; eq[ti] = cash + val;
  }
  return eq;
}
function benchC(cell) {
  const N = cell.N; const eq = new Float64Array(N); const i0 = BTC.day[cell.sd]; const qty = (1 - COST) / BTC.o[i0]; let last = BTC.o[i0];
  for (let ti = 0; ti < N; ti++) { const i = BTC.day[cell.sd + ti]; if (i >= 0) last = BTC.c[i]; eq[ti] = qty * last; }
  return eq;
}
function benchD(cell) {
  let cash = 1; const pos = new Map(); let basket = [];
  const N = cell.N; const eq = new Float64Array(N); let eqPrev = 1; const positions = [];
  const sell = (s, p, px, ms, reason) => { const proceeds = p.qty * px * (1 - COST); cash += proceeds; positions.push({ symbol: p.seg.sym, s, seg: p.seg.segNo, decision_ms: p.decMs, entry_ms: p.entryMs, entry_px: p.entryPx, qty: p.qty, exit_ms: ms, exit_px: px, reason, net_ret: proceeds / p.S - 1, pnl: proceeds - p.S, pnl_stressed: (reason === 'delisted' || reason === 'cut') ? -p.S : proceeds - p.S, S: p.S }); pos.delete(s); };
  for (let ti = 0; ti < N; ti++) {
    const t = cell.sd + ti; const dt = new Date(msOfDay(t));
    if (dt.getUTCDate() === 1) {
      const d = t - 1; const c = [];
      for (let s = 0; s < SPOT_SYMS.length; s++) { if (!cell.inCell(s)) continue; const g = segAt[s][t]; if (g < 0 || segAt[s][d] !== g) continue; const seg = SPOT.segs[g]; const rd = rowAt[s][d]; if (rd + 1 < 60) continue; c.push({ s, LQ: seg.LQ[rd] }); }
      c.sort((a, b) => (b.LQ - a.LQ) || (a.s - b.s)); basket = c.slice(0, 10).map((x) => x.s);
    }
    // state-out sells at open
    for (const [s, p] of [...pos]) { if (p.nx >= p.seg.n || p.seg.day[p.nx] !== t) continue; const r = p.nx; if (r >= 1 && !p.seg.dState[r - 1] && r - 1 >= p.entryRow) sell(s, p, p.seg.o[r], p.seg.ms[r], 'donchian'); }
    // comparator fix (plan 6.3 (d): "sold at the next open after its state turns out, or at the month-start open if it leaves the basket"):
    // state-out (first rule) takes priority when both fall on the same open; basket-exit reason label 'basket'
    if (dt.getUTCDate() === 1) for (const [s, p] of [...pos]) if (!basket.includes(s)) { const g = segAt[s][t]; if (g === p.seg.g) sell(s, p, p.seg.o[rowAt[s][t]], msOfDay(t), 'basket'); else sell(s, p, p.last, p.seg.ms[p.nx - 1], 'basket'); }
    // buys
    const E = eqPrev;
    for (const s of basket) {
      if (pos.has(s)) continue; const g = segAt[s][t]; if (g < 0) continue; const seg = SPOT.segs[g]; const r = rowAt[s][t]; if (r < 1) continue;
      if (!seg.dState[r - 1]) continue;
      const S = Math.min(E / 10, cash); if (!(S > 0)) continue;
      const px = seg.o[r]; const qty = S * (1 - COST) / px; cash -= S;
      pos.set(s, { seg, qty, S, entryPx: px, entryMs: seg.ms[r], entryRow: r, decMs: seg.ms[r - 1], last: px, nx: r });
    }
    for (const [s, p] of [...pos]) {
      if (p.nx >= p.seg.n || p.seg.day[p.nx] !== t) continue; const r = p.nx; p.last = p.seg.c[r]; p.nx = r + 1;
      if (r === p.seg.n - 1 && p.seg.end !== 'end_of_data') sell(s, p, p.last, p.seg.ms[r], p.seg.end);
    }
    let val = 0; for (const p of pos.values()) val += p.qty * p.last; eq[ti] = cash + val; eqPrev = eq[ti];
  }
  for (const [s, p] of pos) { const proceeds = p.qty * p.last * (1 - COST); positions.push({ symbol: p.seg.sym, s, seg: p.seg.segNo, decision_ms: p.decMs, entry_ms: p.entryMs, entry_px: p.entryPx, qty: p.qty, exit_ms: p.seg.ms[p.nx - 1], exit_px: p.last, reason: 'period_end', net_ret: proceeds / p.S - 1, pnl: proceeds - p.S, pnl_stressed: proceeds - p.S, S: p.S }); }
  return { eq, positions };
}
for (const cell of CELLS) {
  const eb = benchB(cell), ec = benchC(cell), dd = benchD(cell);
  const mB = eqMetrics(eb, cell), mC = eqMetrics(ec, cell), mD = eqMetrics(dd.eq, cell);
  const pack = (m) => ({ final_equity: r8(m.final_equity), CAGR: r8(m.CAGR), maxDD: r8(m.maxDD), CAGR_over_absDD: r8(m.calmar), years: m.years, _cagr: m.CAGR, _dd: m.maxDD });
  P2.benchmarks[cell.id] = { b_equal_weight: pack(mB), c_btc_hold: pack(mC), d_donchian_top10: { ...pack(mD), positions: dd.positions.length } };
  pushPos('d', 'donchian_top10', cell.id, 'donchian', dd.positions);
}
log('benchmarks done');

// ---------------------------------------------------------------- null
const NULL = {};
const NULL_CELLS = ['R', 'H', 'K1', 'K2'];
for (let v = 0; v < 32; v++) {
  const K = varKind(v); NULL[K.id] = {};
  NULL_CELLS.forEach((cid, cellIdx) => {
    const cell = CELLS.find((c) => c.id === cid); const real = realRuns[`${v}|${cid}`];
    const cagrs = [];
    for (let r = 1; r <= 100; r++) {
      const rng = mulberry32(2000000000 + 100000 * cellIdx + 1000 * v + r);
      const sim = simulate({ cell, exit: 'X1', nullMode: { counts: real.opened, pool: POOLS[K.b], rng }, record: false });
      cagrs.push(sim.cagr);
    }
    const srt = cagrs.slice().sort(cmpNum);
    const ge = cagrs.filter((x) => x >= real.cagr).length;
    NULL[K.id][cid] = { real_CAGR: r8(real.cagr), cagrs: cagrs.map(r8), min: r8(srt[0]), median: r8((srt[49] + srt[50]) / 2), p95: r8(srt[94]), max: r8(srt[99]), p_null: r8((1 + ge) / 101), _median: (srt[49] + srt[50]) / 2, _p: (1 + ge) / 101 };
  });
  log('null', K.id, NULL[K.id].H.p_null);
}

// ---------------------------------------------------------------- PASS
const passList = [], usefulList = [], lenientList = [], verdicts = {};
for (let v = 0; v < 32; v++) {
  const K = varKind(v); const A = aKind(v); const id = K.id;
  const t1 = part1.SPOT[v]; const tp = part1.PERP[v];
  const V2 = P2.variants[id], A2 = P2.a[A.id];
  const fails = [];
  // 1
  if (!(t1._keep.m > 0 && t1.bh)) fails.push(`1: Part 1 m=${r8(t1._keep.m)} p=${r8(t1._keep.p)} bh=${t1.bh}`);
  // 2
  for (const s of ['R', 'H', 'K1', 'K2']) { const x = t1.subsets[s]; if (x.n < 15 || !(x.m > 0)) fails.push(`2: subset ${s} n=${x.n} m=${x.m}`); }
  // 3
  let perpNote = null; if (tp.usable >= 30) { if (!(tp._keep.m > 0)) fails.push(`3: PERP m=${r8(tp._keep.m)} (n=${tp.usable})`); } else perpNote = 'не перевірити';
  // 4
  for (const c of ['R', 'H', 'K1', 'K2']) if (!(V2[c].X1._cagr > A2[c].X1._cagr)) fails.push(`4: ${c} CAGR ${V2[c].X1.CAGR} <= (a) ${A2[c].X1.CAGR}`);
  // 5
  if (!(NULL[id].H._p <= 0.05)) fails.push(`5: H p_null=${NULL[id].H.p_null}`);
  for (const c of ['K1', 'K2']) if (!(V2[c].X1._cagr > NULL[id][c]._median)) fails.push(`5: ${c} CAGR ${V2[c].X1.CAGR} <= null median ${NULL[id][c].median}`);
  // 6
  if (!(V2.H.X1._cagr > 0)) fails.push(`6: H CAGR ${V2.H.X1.CAGR} <= 0`);
  if (!(V2.H.X1_stressed._cagr > A2.H.X1_stressed._cagr)) fails.push(`6: H stressed ${V2.H.X1_stressed.CAGR} <= (a) stressed ${A2.H.X1_stressed.CAGR}`);
  if (!(V2.H.X1_top5_neutralised._cagr > A2.H.X1._cagr)) fails.push(`6: H top5-neutralised ${V2.H.X1_top5_neutralised.CAGR} <= (a) ${A2.H.X1.CAGR}`);
  // 7
  for (const c of ['H', 'R']) { const x = V2[c].X1; if (x.positions < 30 || x.symbols < 10) fails.push(`7: ${c} positions=${x.positions} symbols=${x.symbols}`); }
  const pass = fails.length === 0;
  const lenFails = [];
  if (!(t1._keep.p < 0.05 && t1._keep.m > 0)) lenFails.push(`Part 1 uncorrected p=${r8(t1._keep.p)} m=${r8(t1._keep.m)}`);
  for (const c of ['R', 'H']) if (!(V2[c].X1._cagr > A2[c].X1._cagr)) lenFails.push(`${c} CAGR <= (a)`);
  if (!(V2.H.X1._cagr > NULL[id].H._median)) lenFails.push('H CAGR <= null median');
  const lenient = lenFails.length === 0;
  let useful = null;
  if (pass) {
    const B = P2.benchmarks.H; const uf = [];
    if (!(V2.H.X1._cagr > B.b_equal_weight._cagr)) uf.push('<= (b)'); if (!(V2.H.X1._cagr > B.c_btc_hold._cagr)) uf.push('<= (c)'); if (!(V2.H.X1._cagr > B.d_donchian_top10._cagr)) uf.push('<= (d)');
    if (!(V2.H.X1.maxDD >= B.b_equal_weight._dd)) uf.push('maxDD deeper than (b)');
    useful = uf.length === 0; if (useful) usefulList.push(id);
  }
  if (pass) passList.push(id); if (lenient) lenientList.push(id);
  verdicts[id] = { pass, fails, perp_note: perpNote, lenient, lenient_fails: lenFails, useful };
}
log('PASS:', passList.length, 'lenient:', lenientList.length);

// ---------------------------------------------------------------- watchlist
function watchUni(uniName) {
  const { U } = UNIS[uniName]; const nF = uniName === 'PERP' ? 5 : 4;
  const byVariant = {}; const coins = [];
  for (let b = 0; b < 4; b++) {
    const L = BASES[b].L;
    byVariant[`${BASES[b].id}_S0_E1`] = []; byVariant[`${BASES[b].id}_S0_E2`] = [];
    for (let f = 0; f < nF; f++) for (let e = 0; e < 2; e++) byVariant[`${BASES[b].id}_${FAMS[f]}_${ENTRIES[e]}`] = [];
    for (const seg of U.segs) {
      if (seg.lastMs !== END_MS) continue; const r = seg.n - 1; const B = seg.B[b];
      const ids = [];
      const brk = (arr) => { for (let j = r; j >= 0 && seg.ms[j] >= END_MS - 6 * D; j--) if (arr[j] >= 0 && seg.c[r] > B.RH[arr[j]]) return true; return false; };
      if (B.base[r]) ids.push(`${BASES[b].id}_S0_E1`); if (brk(B.bo0)) ids.push(`${BASES[b].id}_S0_E2`);
      for (let f = 0; f < nF; f++) { const F = B.fam[f]; if (F.sig[r]) ids.push(`${BASES[b].id}_${FAMS[f]}_E1`); if (brk(F.boA)) ids.push(`${BASES[b].id}_${FAMS[f]}_E2`); }
      if (!ids.length) continue;
      for (const id of ids) byVariant[id].push(seg.sym);
      // episode of current or latest anchor
      let epRow = r; if (!B.base[r]) { for (let j = r; j >= Math.max(0, r - 90); j--) if (B.base[j]) { epRow = j; break; } }
      const ep = B.ep[epRow]; const epFirst = ep >= 0 ? UNIS[uniName].ST[b].episodes[ep].first : null;
      const firstSig = {};
      for (let f = 0; f < nF; f++) { const F = B.fam[f]; let fs = null; if (epFirst !== null) for (let j = epFirst; j <= r; j++) if (F.sig[j] && B.ep[j] === ep) { fs = iso(seg.ms[j]); break; } firstSig[FAMS[f]] = fs; }
      const fv = famVals(seg, r, L); const [rh, rl] = rangeHL(seg, r, L);
      const man = uniName === 'SPOT' ? spotMan[seg.sym] : (spotMan[seg.sym] || {});
      const rec = { symbol: seg.sym, base: BASES[b].id, variant_ids: ids, DD: r8(1 - seg.c[r] / seg.MAXC[r]), WID: r8(Math.log(rh / rl)), RH: rh, RL: rl, last_close: seg.c[r], days_since_episode_start: epFirst !== null ? (seg.ms[r] - seg.ms[epFirst]) / D : null, episode_start: epFirst !== null ? iso(seg.ms[epFirst]) : null, first_sig_date: firstSig, S1_spike_count: fv.s1, S2_count: fv.s2, S3_delta_ratio: r8(fv.s3), LQ: r8(seg.LQ[r]), firstBar: man.firstBar || null, anyQuoteFirstBar: man.anyQuoteFirstBar || null };
      if (uniName === 'PERP') { const o1 = seg.oi[r - 1], o2 = seg.oi[r - L]; rec.S5_oi_ratio = (!Number.isNaN(o1) && !Number.isNaN(o2) && o2 !== 0) ? r8(o1 / o2) : null; rec.perp_firstDay = iso(seg.ms[0]); }
      coins.push(rec);
    }
  }
  return { byVariant, coins };
}
const watch = { as_of: '2026-11-30', note: 'Descriptive only. Not a recommendation. If no variant passed, these coins only match a pattern that did not beat its references.', SPOT: watchUni('SPOT'), PERP: watchUni('PERP') };
{
  const brSegs = PERP.segs.filter((s) => s.sym === 'BRUSDT'); const hist = {};
  for (const seg of brSegs) for (let b = 0; b < 4; b++) {
    const B = seg.B[b]; const runs = (arr) => { const out = []; let st = -1; for (let i = 0; i <= seg.n; i++) { const on = i < seg.n && arr[i]; if (on && st < 0) st = i; if (!on && st >= 0) { out.push([iso(seg.ms[st]), iso(seg.ms[i - 1])]); st = -1; } } return out; };
    hist[BASES[b].id] = { base: runs(B.base) }; for (let f = 0; f < 5; f++) hist[BASES[b].id][FAMS[f]] = runs(B.fam[f].sig);
    hist[BASES[b].id].E2_breakouts = {}; for (let f = 0; f < 5; f++) hist[BASES[b].id].E2_breakouts[FAMS[f]] = [...B.fam[f].boA].map((a, j) => (a >= 0 ? iso(seg.ms[j]) : null)).filter(Boolean);
  }
  watch.PERP.BRUSDT_history = { note: 'Owner example chosen in hindsight; descriptive only.', segments: brSegs.map((s) => ({ seg: s.segNo, first: iso(s.ms[0]), last: iso(s.lastMs) })), states: hist };
}

// ---------------------------------------------------------------- write outputs
const runtimeSec = (Date.now() - T_START) / 1000;
meta.run_time = new Date().toISOString(); meta.runtime_seconds = Math.round(runtimeSec);
meta.ambiguities = ambiguities;
const stripPriv = (obj) => JSON.parse(JSON.stringify(obj, (k, v) => (k.startsWith('_') ? undefined : v)));

flushPos(); meta.positions_rows = posCount;
const eventsJson = { meta, SPOT: eventsMeta.SPOT, PERP: eventsMeta.PERP, base_rates: baseRates };
fs.writeFileSync(path.join(OUT_DIR, 'events_B.json'), JSON.stringify(eventsJson));
fs.writeFileSync(path.join(BIG_OUT, 'events_B.csv.gz'), zlib.gzipSync(csvLines.join('\n') + '\n'));
fs.writeFileSync(path.join(OUT_DIR, 'part1_B.json'), JSON.stringify(stripPriv({ plan: PLAN, builder: 'B', primary: 'hit3_365', BH: part1.BH, SPOT: part1.SPOT, PERP: part1.PERP }), null, 0));
const part2Out = { plan: PLAN, builder: 'B', cells: CELLS.map((c) => ({ id: c.id, start: c.start, end: c.end, half: c.half ? `K${c.half}` : 'all', N: c.N })), variants: P2.variants, a_references: P2.a, S0: P2.S0, benchmarks: P2.benchmarks, PASS: passList, korysno: usefulList, lenient_ne_proishlo: lenientList, verdicts };
fs.writeFileSync(path.join(OUT_DIR, 'part2_B.json'), JSON.stringify(stripPriv(part2Out)));
fs.writeFileSync(path.join(OUT_DIR, 'null_B.json'), JSON.stringify(stripPriv({ plan: PLAN, builder: 'B', null: NULL })));
fs.writeFileSync(path.join(OUT_DIR, 'watchlist_B.json'), JSON.stringify(watch, null, 1));
log('done; runtime', runtimeSec.toFixed(1), 's');
