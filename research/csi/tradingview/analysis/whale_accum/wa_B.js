#!/usr/bin/env node
'use strict';
// wa_B.js - blind builder B for PREREGISTRATION_WHALE_ACCUM.md (written from the plan text only).
// Usage (from research/csi/tradingview):
//   node --max-old-space-size=12288 analysis/whale_accum/wa_B.js --stage=U|main exports/big analysis/whale_accum
// Plain Node v24, no npm packages, no network. Deterministic (only the plan's seeds). Never places orders.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const T_START = Date.now();
const PLAN = 'PREREGISTRATION_WHALE_ACCUM.md';
const argv = process.argv.slice(2);
const STAGE = (argv.find((a) => a.startsWith('--stage=')) || '--stage=main').split('=')[1];
const ALLOW_NO_0B = argv.includes('--allow-missing-0b');
const posArgs = argv.filter((a) => !a.startsWith('--'));
const BIG = path.resolve(posArgs[0] || 'exports/big');
const ANA = path.resolve(posArgs[1] || 'analysis/whale_accum');
const WA = path.join(BIG, 'whale_accum');
const AB = path.join(BIG, 'alt_base');
const OUTB = path.join(WA, 'out');
fs.mkdirSync(OUTB, { recursive: true });
const LOGF = path.join(OUTB, `wa_B_${STAGE}.log`);
fs.writeFileSync(LOGF, '');
const log = (...a) => { const s = `[${((Date.now() - T_START) / 1000).toFixed(1)}s] ${a.join(' ')}`; console.error(s); fs.appendFileSync(LOGF, s + '\n'); };
const ambiguities = [];
const amb = (s) => { if (!ambiguities.includes(s)) ambiguities.push(s); };

// ---------------------------------------------------------------- constants
const D = 86400000;
const DAY0 = 18993; // 2022-01-01
const DAYN = 20787; // 2026-11-30
const DLAST_EVAL = 20786;
const ND = DAYN - DAY0 + 1;
const COST = 0.0015;
const K2 = (1 - COST) * (1 - COST);
const ZERO = '0x0000000000000000000000000000000000000000';
const DEAD = '0x000000000000000000000000000000000000dead';
const ONE = '0x0000000000000000000000000000000000000001';
const BORN_TS = 1641081600;
const INF = 0x3fffffff;
const WS = [30, 60];
const TIERS = [{ id: 'S', p: 0.001, U: 100000 }, { id: 'L', p: 0.0025, U: 250000 }];
const KDAYS = { 30: 4, 60: 6 };
const dayOfMs = (ms) => { const d = ms / D; if (!Number.isInteger(d)) throw new Error('ms not at midnight ' + ms); return d; };
const isoDay = (d) => new Date(d * D).toISOString().slice(0, 10);
const ymOfDay = (d) => new Date(d * D).toISOString().slice(0, 7);
const dayOfIso = (s) => Date.parse(s + 'T00:00:00Z') / D;
const yearOfDay = (d) => new Date(d * D).getUTCFullYear();
const monthKey = (d) => { const x = new Date(d * D); return 12 * x.getUTCFullYear() + x.getUTCMonth() + 1; };

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shuffle(arr, rng) { for (let k = arr.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = arr[k]; arr[k] = arr[j]; arr[j] = t; } return arr; }
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const cmpNum = (a, b) => a - b;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const r8 = (x) => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 1e8) / 1e8;
const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 1e4) / 1e4;
function median(arr) { const a = Float64Array.from(arr).sort(); const n = a.length; if (!n) return null; return n % 2 ? a[(n - 1) >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2; }
function quantNR(arr, p) { const a = Float64Array.from(arr).sort(); const n = a.length; if (!n) return null; return a[Math.max(0, Math.ceil(p * n) - 1)]; }
const meanOf = (arr) => { if (!arr.length) return null; let s = 0; for (const x of arr) s += x; return s / arr.length; };

// ---------------------------------------------------------------- statistics (t distribution via regularized incomplete beta)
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

// ---------------------------------------------------------------- inputs
const meta = { plan: PLAN, builder: 'B', stage: STAGE, inputs: {} };
function readJsonHashed(rel, key) {
  const p = path.join(BIG, rel); const buf = fs.readFileSync(p);
  meta.inputs[key] = { path: 'exports/big/' + rel.replace(/\\/g, '/'), bytes: buf.length, sha256: sha(buf) };
  return JSON.parse(buf.toString('utf8'));
}
const universe = readJsonHashed('whale_accum/universe.json', 'universe');
const coverage = readJsonHashed('whale_accum/coverage.json', 'coverage');
const knownJ = readJsonHashed('whale_accum/labels/known_addresses.json', 'known_addresses');
const lpPools = readJsonHashed('whale_accum/labels/lp_pools.json', 'lp_pools');
const codeCache = readJsonHashed('whale_accum/labels/code_cache.json', 'code_cache');
const liqRank = readJsonHashed('whale_accum/liquidity_rank.json', 'liquidity_rank');
const manifest = readJsonHashed('alt_base/manifest.json', 'alt_base_manifest');
let codeCacheWa = null;
const CCWA = path.join(WA, 'labels', 'code_cache_wa.json');
if (fs.existsSync(CCWA)) codeCacheWa = readJsonHashed('whale_accum/labels/code_cache_wa.json', 'code_cache_wa');
{
  const p = path.join(WA, 'labels', 'address_flags.csv.gz'); const st = fs.statSync(p);
  meta.inputs.address_flags = { path: 'exports/big/whale_accum/labels/address_flags.csv.gz', bytes: st.size, sha256: sha(fs.readFileSync(p)) };
}

// token universe T
const uniByBase = new Map(universe.tokens.map((t) => [t.base, t]));
const TOK = coverage.tokens.filter((t) => t.status === 'done').map((c) => ({ cov: c, u: uniByBase.get(c.base) })).filter((x) => x.u).sort((a, b) => cmpStr(a.cov.base, b.cov.base));
const BASES = TOK.map((t) => t.cov.base);
if (BASES.length !== 105) log('WARNING: universe size', BASES.length);
const NT = BASES.length;

// halves
const halfShuf = BASES.slice(); shuffle(halfShuf, mulberry32(20261205));
const K1 = halfShuf.slice(0, 53), K2L = halfShuf.slice(53);
const halfOf = new Map(); K1.forEach((b) => halfOf.set(b, 'K1')); K2L.forEach((b) => halfOf.set(b, 'K2'));

// labels
const known = new Map(Object.entries(knownJ.addresses).map(([a, v]) => [a.toLowerCase(), v.category]));
const KNOWN_EXCL_CATS = new Set(['fund', 'public figure / politically connected']);
const KNOWN_MKT_CATS = new Set(['exchange', 'dex', 'market maker']);
const POOL = new Set(); for (const arr of Object.values(lpPools)) for (const p of arr) POOL.add(p.pool.toLowerCase());
const SINK = new Set(), MULTI = new Set();
{
  const lines = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'labels', 'address_flags.csv.gz'))).toString('latin1').split('\n');
  const h = lines[0].trim().split(','); const iA = h.indexOf('address'), iS = h.indexOf('candidate_exchange_sink'), iM = h.indexOf('top_receiver_tokens');
  for (let i = 1; i < lines.length; i++) { const L = lines[i]; if (!L) continue; const f = L.split(','); if (Number(f[iS]) === 1) SINK.add(f[iA].trim().toLowerCase()); if (Number(f[iM]) >= 10) MULTI.add(f[iA].trim().toLowerCase()); }
}
const codeKind = new Map();
for (const [a, v] of Object.entries(codeCache)) codeKind.set(a.toLowerCase(), v.k);
if (codeCacheWa) for (const [a, v] of Object.entries(codeCacheWa)) { const k = a.toLowerCase(); const prev = codeKind.get(k); if (prev === 'contract') continue; if (v.k === 'contract' || prev === undefined || prev === 'unknown') codeKind.set(k, v.k); }
const codeOkAddr = (a) => { const k = codeKind.get(a); return k === 'eoa' || k === 'eoa_7702_delegated'; };
log('labels: known', known.size, 'pools', POOL.size, 'sink', SINK.size, 'multi', MULTI.size, 'code', codeKind.size, 'code_cache_wa', codeCacheWa ? Object.keys(codeCacheWa).length : 'MISSING');
amb('Rule 8 with two caches: an address is "contract" if either cache says contract; otherwise the kind from whichever cache has it (eoa / eoa_7702_delegated allowed; missing or unknown excluded).');

function perTokenLabels(tok) {
  const fn = path.basename(tok.cov.file).replace('.csv.gz', '.json.gz');
  const p = path.join(WA, 'labels', 'per_token', fn);
  const buf = fs.readFileSync(p);
  const j = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
  const FWD = new Set([...(j.forwardersToKnownExchange || []), ...(j.forwardersToCandidateSink || [])].map((a) => a.toLowerCase()));
  const MINTR = new Set((j.mintRecipients || []).filter((x) => x.shareOfMinted >= 0.001).map((x) => x.address.toLowerCase()));
  return { FWD, MINTR, hash: sha(buf), file: fn };
}

// ---------------------------------------------------------------- prices
const M_SET = new Set(manifest.spot.renameOrMigrationPairsPresent.filter((x) => x.oldStatus !== 'TRADING').map((x) => x.old));
const BRIDGES = { BNXUSDT: ['2023-02-22', 0.01], BTCSTUSDT: ['2021-03-19', 0.1], COCOSUSDT: ['2021-01-23', 1000], DREPUSDT: ['2021-04-02', 100], QUICKUSDT: ['2023-07-21', 0.001], STRAXUSDT: ['2024-03-28', 0.1], SUNUSDT: ['2021-06-18', 0.001] };
const priceHashes = { spot: [], perp: [] };
function parsePriceCsv(file) {
  const buf = fs.readFileSync(file);
  const lines = zlib.gunzipSync(buf).toString('utf8').split('\n');
  const h = lines[0].trim().split(',');
  const rows = []; for (let i = 1; i < lines.length; i++) { const L = lines[i].trim(); if (L) rows.push(L.split(',')); }
  return { buf, h, rows };
}
function loadSeries(kind, sym) {
  const fname = `${sym}.csv.gz`;
  const { buf, h, rows } = parsePriceCsv(path.join(AB, kind === 'spot' ? 'spot1d' : 'perp1d', fname));
  const ix = (k) => h.indexOf(k);
  const I = { ms: ix('ms'), o: ix('open'), c: ix('close'), seg: ix('seg'), f: ix('funding_sum') };
  const raw = rows.map((r) => ({ ms: Number(r[I.ms]), o: Number(r[I.o]), c: Number(r[I.c]), seg: kind === 'perp' ? r[I.seg] : null, f: kind === 'perp' ? (r[I.f] === '' || r[I.f] === undefined ? 0 : Number(r[I.f])) : 0 }));
  let fundingNaN = 0; for (const r of raw) if (!Number.isFinite(r.f)) { fundingNaN++; r.f = 0; }
  for (let k = 1; k < raw.length; k++) if (!(raw[k].ms > raw[k - 1].ms)) throw new Error(`not ascending ${kind} ${sym}`);
  let rawGaps = 0; for (let k = 1; k < raw.length; k++) if (raw[k].ms - raw[k - 1].ms !== D) rawGaps++;
  const runs = [];
  if (kind === 'spot') {
    let bridgeK = -1;
    if (BRIDGES[sym]) { const [ds, f] = BRIDGES[sym]; const bms = Date.parse(ds + 'T00:00:00Z'); bridgeK = raw.findIndex((r) => r.ms === bms); for (let k = 0; k < bridgeK; k++) { raw[k].o *= f; raw[k].c *= f; } }
    let cur = [raw[0]];
    for (let k = 1; k < raw.length; k++) { const a = raw[k - 1], b = raw[k]; let cut = false; if (k !== bridgeK) cut = (b.ms - a.ms !== D) || (Math.max(b.o / a.c, a.c / b.o) >= 1.5); if (cut) { runs.push(cur); cur = []; } cur.push(b); }
    runs.push(cur);
  } else {
    let cur = [raw[0]];
    for (let k = 1; k < raw.length; k++) { if (raw[k].seg !== raw[k - 1].seg) { runs.push(cur); cur = []; } cur.push(raw[k]); }
    runs.push(cur);
  }
  const kept = runs.map((r) => r.slice(1)).filter((r) => r.length);
  const n = kept.reduce((s, r) => s + r.length, 0);
  const ser = { kind, sym, n, day: new Int32Array(n), o: new Float64Array(n), c: new Float64Array(n), f: new Float64Array(n), segOf: new Int32Array(n), segs: [], rowOfDay: new Int32Array(DAYN + 3).fill(-1), rawFirstDay: dayOfMs(raw[0].ms), rawLastDay: dayOfMs(raw[raw.length - 1].ms), rawGaps, fundingNaN, hash: sha(buf), fname };
  let i = 0;
  kept.forEach((rr, sIdx) => {
    const s0 = i;
    for (const r of rr) { const d = dayOfMs(r.ms); ser.day[i] = d; ser.o[i] = r.o; ser.c[i] = r.c; ser.f[i] = r.f; ser.segOf[i] = sIdx; if (d <= DAYN + 2) ser.rowOfDay[d] = i; i++; }
    let end;
    if (sIdx < kept.length - 1) end = 'cut';
    else if (rr[rr.length - 1].ms === DAYN * D) end = 'end_of_data';
    else if (M_SET.has(sym) || (kind === 'perp' && sym === 'NUUSDT')) end = 'migration';
    else end = 'delisted';
    ser.segs.push({ s: s0, e: i - 1, end, first: isoDay(ser.day[s0]), last: isoDay(ser.day[i - 1]), rows: i - s0 });
  });
  return ser;
}
const okRow = (ser, d) => { if (!ser) return -1; const i = ser.rowOfDay[d]; if (i < 0 || i + 1 >= ser.n) return -1; if (ser.segOf[i + 1] !== ser.segOf[i] || ser.day[i + 1] !== d + 1) return -1; return i; };
// instrument of day d: returns {ser, i} (row of day d) or null
function instOf(P, d) { let i = okRow(P.spot, d); if (i >= 0) return { ser: P.spot, i }; i = okRow(P.perp, d); if (i >= 0) return { ser: P.perp, i }; return null; }
function instWatch(P, d) { if (P.spot && P.spot.rowOfDay[d] >= 0) return { ser: P.spot, i: P.spot.rowOfDay[d] }; if (P.perp && P.perp.rowOfDay[d] >= 0) return { ser: P.perp, i: P.perp.rowOfDay[d] }; return null; }

let BTC = null;
function loadBTC() {
  const { buf, h, rows } = parsePriceCsv(path.join(AB, 'spot1d', 'BTCUSDT.csv.gz'));
  const ix = (k) => h.indexOf(k);
  const o = new Float64Array(DAYN + 3).fill(NaN), c = new Float64Array(DAYN + 3).fill(NaN);
  let last = 0, n = 0;
  for (const r of rows) { const d = dayOfMs(Number(r[ix('ms')])); if (d <= DAYN + 2) { o[d] = Number(r[ix('open')]); c[d] = Number(r[ix('close')]); } last = d; n++; }
  return { o, c, last, n, hash: sha(buf) };
}

// outcomes from an entry row (section 6), cached per series
function outcome(ser, er) {
  if (!ser.oc) ser.oc = new Map();
  const hit = ser.oc.get(er); if (hit) return hit;
  const e = ser.day[er]; const P0 = ser.o[er]; const seg = ser.segs[ser.segOf[er]]; const b = seg.e; const dayB = ser.day[b];
  const res = { e, P0, inst: ser.kind, segEnd: seg.end, x: {}, net: {}, exitRow: {}, delistExit: {} };
  for (const H of [30, 90, 180]) {
    const xH = e + H - 1; let exit = -1, delistExit = false;
    if (dayB >= xH) { exit = er; while (exit + 1 <= b && ser.day[exit + 1] <= xH) exit++; } else if (seg.end === 'delisted') { exit = b; delistExit = true; }
    if (exit < 0) { res.x[H] = null; res.net[H] = null; res.exitRow[H] = -1; continue; }
    const R = ser.c[exit] / P0; let FS = 0; if (ser.kind === 'perp') for (let k = er; k <= exit; k++) FS += ser.f[k];
    const net = K2 * R - 1 - FS;
    const netB = K2 * BTC.c[ser.day[exit]] / BTC.o[e] - 1;
    res.net[H] = net; res.x[H] = net - netB; res.exitRow[H] = exit; res.delistExit[H] = delistExit; res['FS' + H] = FS;
    if (H === 180) { let mx = -Infinity, mn = Infinity; for (let k = er; k <= exit; k++) { if (ser.c[k] > mx) mx = ser.c[k]; if (ser.c[k] < mn) mn = ser.c[k]; } res.hit2_180 = mx >= 2 * P0 ? 1 : 0; res.death180 = ((seg.end === 'delisted' && dayB < xH) || mn <= 0.2 * P0) ? 1 : 0; }
  }
  if (res.x[180] === null) { res.hit2_180 = null; res.death180 = null; }
  res.stressed90 = res.net[90] === null ? null : (res.delistExit[90] ? -1 - res.FS90 : res.net[90]);
  ser.oc.set(er, res);
  return res;
}
amb('stressed90 in events_B.csv.gz is the stressed net return in USD (not excess vs BTC): -1 - FS when the 90-day exit is the delisting exit, else net90.');

// ---------------------------------------------------------------- log parsing
function parseLogs(file) {
  const gz = fs.readFileSync(file);
  const buf = zlib.gunzipSync(gz);
  const len = buf.length;
  let nl = 0; for (let p = buf.indexOf(10); p >= 0; p = buf.indexOf(10, p + 1)) nl++;
  const hdrEnd = buf.indexOf(10);
  const header = buf.latin1Slice(0, hdrEnd).trim();
  if (header !== 'block,ts,logIndex,tx,from,to,amount') throw new Error('bad header ' + file);
  const cap = nl + 1;
  const day = new Int32Array(cap), from = new Int32Array(cap), to = new Int32Array(cap); const amt = new Array(cap);
  const addrs = []; const idMap = new Map();
  const intern = (s) => { let id = idMap.get(s); if (id === undefined) { id = addrs.length; addrs.push(s); idMap.set(s, id); } return id; };
  const st = { rawRows: 0, byYear: {}, ascViol: 0, dup: 0, nonInt: 0, zeroAmt: 0, self: 0, zeroAndSelf: 0, used: 0, firstTs: null, firstFrom: null, lastTs: null, outsideWindow: 0 };
  const YB = [[2022, 18993], [2023, 19358], [2024, 19723], [2025, 20089], [2026, 20454], [2027, 20819]];
  let pb = -1, pl = -1, n = 0; let p = hdrEnd + 1;
  const DIG = /^[0-9]+$/;
  while (p < len) {
    let e = buf.indexOf(10, p); if (e < 0) e = len;
    let le = e; if (le > p && buf[le - 1] === 13) le--;
    if (le <= p) { p = e + 1; continue; }
    const c1 = buf.indexOf(44, p), c2 = buf.indexOf(44, c1 + 1), c3 = buf.indexOf(44, c2 + 1), c4 = buf.indexOf(44, c3 + 1), c5 = buf.indexOf(44, c4 + 1), c6 = buf.indexOf(44, c5 + 1);
    const block = Number(buf.latin1Slice(p, c1)); const ts = Number(buf.latin1Slice(c1 + 1, c2)); const li = Number(buf.latin1Slice(c2 + 1, c3));
    const fs_ = buf.latin1Slice(c4 + 1, c5).toLowerCase(), ts_ = buf.latin1Slice(c5 + 1, c6).toLowerCase(); const as = buf.latin1Slice(c6 + 1, le);
    st.rawRows++;
    if (st.firstTs === null) { st.firstTs = ts; st.firstFrom = fs_; }
    st.lastTs = ts;
    if (block < pb || (block === pb && li < pl)) st.ascViol++; else if (block === pb && li === pl) st.dup++;
    pb = block; pl = li;
    const d = Math.floor(ts / 86400);
    if (d < DAY0 || d > DAYN) st.outsideWindow++;
    let y = 0; for (let k = 0; k < 5; k++) if (d >= YB[k][1] && d < YB[k + 1][1]) y = YB[k][0];
    st.byYear[y] = (st.byYear[y] || 0) + 1;
    if (!DIG.test(as)) { st.nonInt++; p = e + 1; continue; }
    const a = BigInt(as);
    const isZ = a === 0n, isS = fs_ === ts_;
    if (isZ) st.zeroAmt++; if (isS) st.self++; if (isZ && isS) st.zeroAndSelf++;
    if (isZ || isS) { p = e + 1; continue; }
    day[n] = d; from[n] = intern(fs_); to[n] = intern(ts_); amt[n] = a; n++;
    p = e + 1;
  }
  st.used = n;
  return { gzHash: sha(gz), n, day, from, to, amt, addrs, idMap, st };
}

// range-min over positive BigInt CS (sparse table)
function buildRMQ(CS) {
  const n = CS.length; const lv = [CS.map((x) => (x > 0n ? x : null))];
  for (let k = 1; (1 << k) <= n; k++) { const prev = lv[k - 1]; const cur = new Array(n - (1 << k) + 1); const h = 1 << (k - 1); for (let i = 0; i < cur.length; i++) { const a = prev[i], b = prev[i + h]; cur[i] = a === null ? b : b === null ? a : (a < b ? a : b); } lv.push(cur); }
  return (l, r) => { const k = 31 - Math.clz32(r - l + 1); const a = lv[k][l], b = lv[k][r - (1 << k) + 1]; return a === null ? b : b === null ? a : (a < b ? a : b); };
}

// supply pass (section 1.5 / 3)
function passSupply(R, isSrc, watch) {
  const nA = R.addrs.length; const F = new Array(nA).fill(0n), m = new Array(nA).fill(0n);
  const netCum = new Array(ND), sumMArr = new Array(ND), Lw = watch.map(() => new Array(ND));
  let net = 0n, sumM = 0n, cur = 0, mintSum = 0n, burnSum = 0n;
  const fin = (dd) => { netCum[dd] = net; sumMArr[dd] = sumM; watch.forEach((id, j) => { Lw[j][dd] = id >= 0 ? F[id] - m[id] : 0n; }); };
  for (let r = 0; r < R.n; r++) {
    const dd = R.day[r] - DAY0; while (cur < dd) { fin(cur); cur++; }
    const a = R.amt[r], f = R.from[r], t = R.to[r];
    if (isSrc[f]) { net += a; mintSum += a; } else { const nf = F[f] - a; F[f] = nf; if (nf < m[f]) { sumM += nf - m[f]; m[f] = nf; } }
    if (isSrc[t]) { net -= a; burnSum += a; } else { F[t] += a; }
  }
  while (cur < ND) { fin(cur); cur++; }
  let mNeg = 0; for (let i = 0; i < nA; i++) if (!isSrc[i] && m[i] < 0n) mNeg++;
  return { netCum, sumMArr, Lw, total: net, mintSum, burnSum, mNeg };
}

// ---------------------------------------------------------------- per-token processing
const integ = { files: 0, rows: 0, byYear: {}, ascViol: 0, dup: 0, nonInt: 0, zeroAmt: 0, self: 0, zeroAndSelf: 0, rowsUsed: 0, outsideWindow: 0, born: [], bornFirstRowMint: 0, olderFirstRowOn20220101: 0, olderFirstRowOtherDay: [], supplyRatioBorn: {}, bornOutside01pct: [], olderStartSupplyNonPositive: [], olderStartSupplyRel: {}, bornAddrMNeg: 0, bornAddrMNegByToken: {}, selfIssuers: [], selfIssuerFailDaysZeroOnly: {}, failDaysZeroOnlyByToken: {}, failDaysFinalByToken: {}, failDaysFinalTotal: 0 };
const lookahead = { byRule: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }, uniqueAddrByLowestRuleOverTokens: {} };
const laUnique = new Map(); // addr -> min rule over tokens
const U_ALL = new Set(); const U_perToken = {}; const U_sizeQual = {};
const logHashes = [];

function tokenCore(tok) {
  const base = tok.cov.base; const contract = tok.u.contract.toLowerCase();
  const R = parseLogs(path.join(WA, tok.cov.file));
  logHashes.push([base, path.basename(tok.cov.file), R.gzHash]);
  const s = R.st;
  integ.files++; integ.rows += s.rawRows; for (const [y, c] of Object.entries(s.byYear)) integ.byYear[y] = (integ.byYear[y] || 0) + c;
  integ.ascViol += s.ascViol; integ.dup += s.dup; integ.nonInt += s.nonInt; integ.zeroAmt += s.zeroAmt; integ.self += s.self; integ.zeroAndSelf += s.zeroAndSelf; integ.rowsUsed += s.used; integ.outsideWindow += s.outsideWindow;
  const firstDay = Math.floor(s.firstTs / 86400);
  const born = s.firstTs >= BORN_TS;
  if (born) { integ.born.push(base); if (s.firstFrom === ZERO) integ.bornFirstRowMint++; } else { if (firstDay === DAY0) integ.olderFirstRowOn20220101++; else integ.olderFirstRowOtherDay.push(base); }
  const idOf = (a) => { const v = R.idMap.get(a); return v === undefined ? -1 : v; };
  const zeroId = idOf(ZERO), deadId = idOf(DEAD), oneId = idOf(ONE), cId = idOf(contract);
  const TS_ref = BigInt(tok.u.chain_check.totalSupplyRaw);
  const nA = R.addrs.length;
  const mkSrc = (self) => { const a = new Uint8Array(nA); if (zeroId >= 0) a[zeroId] = 1; if (self && cId >= 0) a[cId] = 1; return a; };
  const supplyArrays = (sp) => {
    const S = new Array(ND), SL = new Array(ND); let fail = 0;
    for (let dd = 0; dd < ND; dd++) { S[dd] = born ? sp.netCum[dd] : TS_ref - (sp.total - sp.netCum[dd]); SL[dd] = sp.netCum[dd] - sp.sumMArr[dd]; if (SL[dd] > S[dd]) fail++; }
    return { S, SL, fail };
  };
  let isSrc = mkSrc(false);
  let sp = passSupply(R, isSrc, [deadId, oneId]);
  let sa = supplyArrays(sp);
  const failZeroOnly = sa.fail;
  integ.failDaysZeroOnlyByToken[base] = failZeroOnly;
  if (born) {
    const ratio = Number(sp.total) / Number(TS_ref); integ.supplyRatioBorn[base] = r8(ratio); if (Math.abs(ratio - 1) > 0.001) integ.bornOutside01pct.push(base);
  } else {
    const S0 = TS_ref - sp.total; integ.olderStartSupplyRel[base] = r8(Number(S0) / Number(TS_ref)); if (S0 <= 0n) integ.olderStartSupplyNonPositive.push(base);
  }
  let selfIssuer = false;
  if (failZeroOnly > 0) { selfIssuer = true; integ.selfIssuers.push(base); integ.selfIssuerFailDaysZeroOnly[base] = failZeroOnly; isSrc = mkSrc(true); sp = passSupply(R, isSrc, [deadId, oneId]); sa = supplyArrays(sp); }
  if (born) { integ.bornAddrMNeg += sp.mNeg; if (sp.mNeg) integ.bornAddrMNegByToken[base] = sp.mNeg; }
  integ.failDaysFinalByToken[base] = sa.fail; integ.failDaysFinalTotal += sa.fail;
  const CS = new Array(ND); for (let dd = 0; dd < ND; dd++) CS[dd] = sa.S[dd] - sp.Lw[0][dd] - sp.Lw[1][dd];
  const CSnum = new Float64Array(ND); for (let dd = 0; dd < ND; dd++) CSnum[dd] = Number(CS[dd]);
  // hubs (2.2): rows with amount > 0, from != to; mint sources never hubs
  const cnt = new Int32Array(nA); const hubFrom = new Int32Array(nA).fill(INF);
  for (let r = 0; r < R.n; r++) { const f = R.from[r], t = R.to[r]; if (++cnt[f] === 1000) hubFrom[f] = R.day[r]; if (++cnt[t] === 1000) hubFrom[t] = R.day[r]; }
  for (let i = 0; i < nA; i++) if (isSrc[i]) hubFrom[i] = INF;
  // labels / exclusion rules 1-7
  const PL = perTokenLabels(tok);
  const exclRule = new Uint8Array(nA); // 0 = not excluded
  for (let i = 0; i < nA; i++) {
    const a = R.addrs[i]; let rule = 0;
    if (a === ZERO || a === DEAD || a === ONE || a === contract) rule = 1;
    else if (known.has(a) && !KNOWN_EXCL_CATS.has(known.get(a))) rule = 2;
    else if (POOL.has(a)) rule = 3;
    else if (SINK.has(a)) rule = 4;
    else if (PL.FWD.has(a)) rule = 5;
    else if (PL.MINTR.has(a)) rule = 6;
    else if (MULTI.has(a)) rule = 7;
    exclRule[i] = rule;
  }
  // stage 0a: U (exact run method)
  const rmq = buildRMQ(CS);
  const qual = new Uint8Array(nA);
  {
    const F = new Array(nA).fill(0n), m = new Array(nA).fill(0n); const lastDay = new Int32Array(nA).fill(-1);
    const evalRun = (x, d1, d2) => {
      if (hubFrom[x] <= d1) return; const mn = rmq(d1 - DAY0, d2 - DAY0); if (mn === null) return;
      if (Number(F[x] - m[x]) / Number(mn) >= 0.001) qual[x] = 1;
    };
    for (let r = 0; r < R.n; r++) {
      const d = R.day[r], a = R.amt[r], f = R.from[r], t = R.to[r];
      if (!isSrc[f]) { if (lastDay[f] !== d) { if (lastDay[f] >= 0 && !qual[f]) evalRun(f, lastDay[f], d - 1); lastDay[f] = d; } const nf = F[f] - a; F[f] = nf; if (nf < m[f]) m[f] = nf; }
      if (!isSrc[t]) { if (lastDay[t] !== d) { if (lastDay[t] >= 0 && !qual[t]) evalRun(t, lastDay[t], d - 1); lastDay[t] = d; } F[t] += a; }
    }
    for (let x = 0; x < nA; x++) if (!isSrc[x] && lastDay[x] >= 0 && !qual[x]) evalRun(x, lastDay[x], DAYN);
  }
  const Uids = []; let nQual = 0; for (let x = 0; x < nA; x++) if (qual[x]) nQual++; U_sizeQual[base] = nQual;
  for (let x = 0; x < nA; x++) {
    if (!qual[x]) continue;
    const rule = exclRule[x];
    if (rule) { lookahead.byRule[rule]++; const a = R.addrs[x]; const prev = laUnique.get(a); if (prev === undefined || rule < prev) laUnique.set(a, rule); continue; }
    Uids.push(x);
  }
  Uids.sort((a, b) => cmpStr(R.addrs[a], R.addrs[b]));
  U_perToken[base] = Uids.length; for (const x of Uids) U_ALL.add(R.addrs[x]);
  return { base, contract, R, born, firstDay, selfIssuer, isSrc, CS, CSnum, S: sa.S, SL: sa.SL, hubFrom, exclRule, PL, Uids, zeroId, cId };
}

// ---------------------------------------------------------------- STAGE U
if (STAGE === 'U') {
  for (const tok of TOK) {
    const c = tokenCore(tok);
    log(`U ${c.base} rows=${c.R.st.rawRows} addrs=${c.R.addrs.length} U=${c.Uids.length}${c.selfIssuer ? ' SELF-ISSUER' : ''}`);
  }
  const Ulist = [...U_ALL].sort(cmpStr);
  const notInCache = Ulist.filter((a) => !Object.prototype.hasOwnProperty.call(codeCache, a)).length;
  const out = { count: Ulist.length, sha256: sha(Buffer.from(Ulist.join('\n'), 'utf8')), perToken: U_perToken, builder: 'B', sizeQualifiedBeforeRules1to7_perToken: U_sizeQual, lookahead, not_in_code_cache: notInCache, run_seconds: Math.round((Date.now() - T_START) / 1000) };
  fs.writeFileSync(path.join(ANA, 'U_B.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(OUTB, 'U_B_addresses.txt'), Ulist.join('\n'));
  log('U count', Ulist.length, 'not in code_cache', notInCache, 'sha', out.sha256);
  process.exit(0);
}

// ================================================================= MAIN
if (!codeCacheWa && !ALLOW_NO_0B) { log('code_cache_wa.json (stage 0b) missing; refusing to run main (use --allow-missing-0b for a provisional run)'); process.exit(2); }
if (!codeCacheWa) { meta.PROVISIONAL = 'stage 0b output code_cache_wa.json missing: addresses not in code_cache.json are excluded by rule 8 (missing code kind). Results are NOT the preregistered run.'; }
BTC = loadBTC();

// variant definitions
const TESTS = []; for (let w = 0; w < 2; w++) for (let ta = 0; ta < 2; ta++) for (let mu = 0; mu < 2; mu++) for (let xi = 0; xi < 2; xi++) { const v = ((w * 2 + ta) * 2 + mu) * 2 + xi; TESTS[v] = { kind: 'test', v, u: v, w, ta, M: mu ? 3 : 2, X: xi, id: `W${WS[w]}_${TIERS[ta].id}_M${mu ? 3 : 2}_X${xi}` }; }
const REFS = []; for (let w = 0; w < 2; w++) for (let ta = 0; ta < 2; ta++) for (let xi = 0; xi < 2; xi++) { const r1 = (w * 2 + ta) * 2 + xi; REFS[r1] = { kind: 'ref', v: r1, u: 100 + r1, w, ta, M: 1, X: xi, id: `W${WS[w]}_${TIERS[ta].id}_M1_X${xi}` }; REFS[8 + r1] = { kind: 'ref', v: 8 + r1, u: 108 + r1, w, ta, M: 5, X: xi, id: `W${WS[w]}_${TIERS[ta].id}_M5_X${xi}` }; }
const STRICT = TESTS.map((t) => ({ ...t, kind: 'strict', u: 200 + t.v, strict: true }));
const ALLV = [...TESTS, ...REFS, ...STRICT];

const TK = []; // per-token stored results
const accLines = [[], [], [], []]; // wt = w*2+ta
const priceInteg = { both: 0, spotOnly: 0, perpOnly: 0, none: 0, perpMultNot1: 0, multiPerp: 0, endBefore20261130: [], spotRawGaps: {}, noPriceBefore20220401: [], noPriceOnOrBefore20220401: [], fundingNaN: 0, contractAfterBinance30d: [], spotSegments: 0, perpSegments: 0 };

for (let ti = 0; ti < NT; ti++) {
  const tok = TOK[ti];
  const core = tokenCore(tok);
  const { base, R, CS, CSnum, S, SL, hubFrom, isSrc, Uids, PL, exclRule } = core;
  const dec = tok.u.chain_check.decimals; const TEN = 10 ** dec;
  // prices
  const P = { spot: tok.u.spot ? loadSeries('spot', tok.u.spot.symbol) : null, perp: tok.u.perp && tok.u.perp.length ? loadSeries('perp', tok.u.perp[0].symbol) : null };
  if (tok.u.perp && tok.u.perp.length > 1) priceInteg.multiPerp++;
  if (tok.u.perp) for (const pp of tok.u.perp) if (pp.mult !== 1) priceInteg.perpMultNot1++;
  if (P.spot && P.perp) priceInteg.both++; else if (P.spot) priceInteg.spotOnly++; else if (P.perp) priceInteg.perpOnly++; else priceInteg.none++;
  if (P.spot) { priceHashes.spot.push([base, P.spot.fname, P.spot.hash]); if (P.spot.rawGaps) priceInteg.spotRawGaps[base] = P.spot.rawGaps; priceInteg.spotSegments += P.spot.segs.length; priceInteg.fundingNaN += P.spot.fundingNaN; }
  if (P.perp) { priceHashes.perp.push([base, P.perp.fname, P.perp.hash]); priceInteg.perpSegments += P.perp.segs.length; priceInteg.fundingNaN += P.perp.fundingNaN; }
  const rawLast = Math.max(P.spot ? P.spot.rawLastDay : -1, P.perp ? P.perp.rawLastDay : -1);
  const rawFirst = Math.min(P.spot ? P.spot.rawFirstDay : INF, P.perp ? P.perp.rawFirstDay : INF);
  if (rawLast < DAYN) priceInteg.endBefore20261130.push(base);
  if (rawFirst >= dayOfIso('2022-04-01')) priceInteg.noPriceBefore20220401.push(base);
  if (core.born && core.firstDay - rawFirst > 30) priceInteg.contractAfterBinance30d.push(base);
  if (rawFirst > dayOfIso('2022-04-01')) priceInteg.noPriceOnOrBefore20220401.push(base);
  const aY = Math.max(DAY0, core.firstDay) + 90;

  // ---- main pass over rows for U addresses
  const nA = R.addrs.length; const nU = Uids.length;
  const uIdx = new Int32Array(nA).fill(-1); Uids.forEach((x, k) => { uIdx[x] = k; });
  const mktStatic = new Uint8Array(nA), exSet = new Uint8Array(nA);
  for (let i = 0; i < nA; i++) {
    if (isSrc[i]) continue; const a = R.addrs[i]; const cat = known.get(a);
    const kmkt = cat !== undefined && KNOWN_MKT_CATS.has(cat);
    if (kmkt || SINK.has(a) || PL.FWD.has(a) || POOL.has(a)) mktStatic[i] = 1;
    if (cat === 'exchange' || SINK.has(a) || PL.FWD.has(a)) exSet[i] = 1;
  }
  const eDay = Array.from({ length: nU }, () => []), eF = Array.from({ length: nU }, () => []), eM = Array.from({ length: nU }, () => []), eB = Array.from({ length: nU }, () => []), eBS = Array.from({ length: nU }, () => []);
  const Fu = new Array(nU).fill(0n), Mu = new Array(nU).fill(0n);
  const Gd = new Array(ND); let G = 0n; let cur = 0;
  const links = new Map();
  for (let r = 0; r < R.n; r++) {
    const d = R.day[r], dd = d - DAY0; while (cur < dd) { Gd[cur] = G; cur++; }
    const a = R.amt[r], f = R.from[r], t = R.to[r];
    const kf = uIdx[f], kt = uIdx[t];
    if (kf >= 0) {
      let L = eDay[kf].length; if (L === 0 || eDay[kf][L - 1] !== d) { eDay[kf].push(d); eF[kf].push(0n); eM[kf].push(0n); eB[kf].push(0n); eBS[kf].push(0n); L++; }
      const nf = Fu[kf] - a; Fu[kf] = nf; if (nf < Mu[kf]) Mu[kf] = nf; eF[kf][L - 1] = nf; eM[kf][L - 1] = Mu[kf];
      if (!isSrc[t]) { if (mktStatic[t]) { eB[kf][L - 1] -= a; eBS[kf][L - 1] -= a; } else if (hubFrom[t] <= d - 1) eB[kf][L - 1] -= a; }
    }
    if (kt >= 0) {
      let L = eDay[kt].length; if (L === 0 || eDay[kt][L - 1] !== d) { eDay[kt].push(d); eF[kt].push(0n); eM[kt].push(0n); eB[kt].push(0n); eBS[kt].push(0n); L++; }
      const nt = Fu[kt] + a; Fu[kt] = nt; eF[kt][L - 1] = nt; eM[kt][L - 1] = Mu[kt];
      if (!isSrc[f]) { if (mktStatic[f]) { eB[kt][L - 1] += a; eBS[kt][L - 1] += a; } else if (hubFrom[f] <= d - 1) eB[kt][L - 1] += a; }
    }
    if (exSet[f]) G -= a; if (exSet[t]) G += a;
    if (kf >= 0 && kt >= 0 && CS[dd] > 0n && Number(a) / CSnum[dd] >= 0.0002) { const key = kf < kt ? kf * 65536 + kt : kt * 65536 + kf; if (!links.has(key)) links.set(key, d); }
  }
  while (cur < ND) { Gd[cur] = G; cur++; }
  // comparator fix r1 (7.5 WHALE count): eligible addresses outside U (rules 1-8 pass, not a mint source) can be WHALE
  // by the USD term alone; track their lower-bound balance at the end of each touched day for the per-token-day count.
  const oIdx = new Int32Array(nA).fill(-1); const oDay = [], oL = [], oAddrIds = [];
  for (let i = 0; i < nA; i++) if (uIdx[i] < 0 && !isSrc[i] && exclRule[i] === 0 && codeOkAddr(R.addrs[i])) { oIdx[i] = oDay.length; oDay.push([]); oL.push([]); oAddrIds.push(i); }
  if (oDay.length) {
    const Fo = new Array(oDay.length).fill(0n), Mo = new Array(oDay.length).fill(0n);
    const touch = (o, d) => { const L = oDay[o].length; if (L === 0 || oDay[o][L - 1] !== d) { oDay[o].push(d); oL[o].push(0); } oL[o][oDay[o].length - 1] = Number(Fo[o] - Mo[o]); };
    for (let r = 0; r < R.n; r++) {
      const d = R.day[r], a = R.amt[r], of = oIdx[R.from[r]], ot = oIdx[R.to[r]];
      if (of >= 0) { const nf = Fo[of] - a; Fo[of] = nf; if (nf < Mo[of]) Mo[of] = nf; touch(of, d); }
      if (ot >= 0) { Fo[ot] += a; touch(ot, d); }
    }
  }
  const oPtr = new Int32Array(oDay.length).fill(-1);
  // per-U derived arrays
  const codeOK = Uids.map((x) => codeOkAddr(R.addrs[x]));
  const Lnum = [], Pb = [], PbS = [], idxOf = [];
  for (let k = 0; k < nU; k++) {
    const n = eDay[k].length; const ln = new Float64Array(n); const pb = new Array(n), ps = new Array(n); let s1 = 0n, s2 = 0n;
    for (let i = 0; i < n; i++) { ln[i] = Number(eF[k][i] - eM[k][i]); s1 += eB[k][i]; s2 += eBS[k][i]; pb[i] = s1; ps[i] = s2; }
    Lnum.push(ln); Pb.push(pb); PbS.push(ps);
    const ix = new Int32Array(ND).fill(-1); let j = -1; for (let dd = 0; dd < ND; dd++) { while (j + 1 < n && eDay[k][j + 1] <= DAY0 + dd) j++; ix[dd] = j; } idxOf.push(ix);
  }
  // ---- day loop
  const evalMask = new Uint8Array(ND); let watchOK = 0;
  const cDay = new Float64Array(ND).fill(NaN); const instDay = new Array(ND).fill(null);
  const NE = [0, 1, 2, 3].map(() => new Int16Array(ND)), NEs = [0, 1, 2, 3].map(() => new Int16Array(ND));
  const aggSh = [0, 1].map(() => new Float64Array(ND).fill(NaN)), exfSh = [0, 1].map(() => new Float64Array(ND).fill(NaN));
  const whaleCnt = new Int32Array(ND);
  const accByDay = [0, 1, 2, 3].map(() => new Map()); // dd -> [{k, NQ, BM, bd, L, ent}]
  for (let dd = 0; dd < ND; dd++) {
    const d = DAY0 + dd;
    let inst = null, isEval = false, isWatch = false;
    if (d >= aY && CS[dd] > 0n && SL[dd] <= S[dd]) {
      if (d <= DLAST_EVAL) { inst = instOf(P, d); if (inst) isEval = true; } else if (d === DAYN) { inst = instWatch(P, d); if (inst) isWatch = true; }
    }
    if (!isEval && !isWatch) continue;
    if (isEval) evalMask[dd] = 1; else watchOK = 1;
    const c = inst.ser.c[inst.i]; cDay[dd] = c; instDay[dd] = inst;
    const CSn = CSnum[dd];
    const agg = [0n, 0n]; const accL = [[], [], [], []], accS = [[], [], [], []];
    let wc = 0;
    for (let k = 0; k < nU; k++) {
      if (!codeOK[k] || hubFrom[Uids[k]] <= d) continue;
      const ix = idxOf[k]; const i = ix[dd];
      const Ln = i >= 0 ? Lnum[k][i] : 0;
      const shareL = Ln / CSn >= 0.0025;
      const whale = shareL || (Ln / TEN) * c >= 250000;
      const Fd = i >= 0 ? eF[k][i] : 0n;
      for (let w = 0; w < 2; w++) {
        const W = WS[w]; const ddW = dd - W; const iW = ix[ddW];
        let lh = shareL;
        if (!lh && CS[ddW] > 0n) { const LnW = iW >= 0 ? Lnum[k][iW] : 0; lh = LnW / CSnum[ddW] >= 0.0025; }
        const FW = iW >= 0 ? eF[k][iW] : 0n;
        if (lh) agg[w] += Fd - FW;
        if (!whale) continue;
        const NQ = Fd - FW; const NQn = Number(NQ);
        for (let ta = 0; ta < 2; ta++) {
          const { p, U } = TIERS[ta];
          if (!(NQn / CSn >= p && (NQn / TEN) * c >= U)) continue;
          for (let sMode = 0; sMode < 2; sMode++) {
            const Pp = sMode ? PbS[k] : Pb[k]; const Eb = sMode ? eBS[k] : eB[k];
            const BM = (i >= 0 ? Pp[i] : 0n) - (iW >= 0 ? Pp[iW] : 0n);
            if (!(Number(BM) / CSn >= p)) continue;
            const thr = 0.05 * p; let bdays = 0, mx = 0n, sumPos = 0n; let touched = 0;
            for (let j = iW + 1; j <= i; j++) { const b = Eb[j]; touched++; if (Number(b) / CSn >= thr) bdays++; if (b > mx) mx = b; if (b > 0n) sumPos += b; }
            if (touched >= W) { mx = Eb[iW + 1]; for (let j = iW + 1; j <= i; j++) if (Eb[j] > mx) mx = Eb[j]; }
            if (bdays < KDAYS[W]) continue;
            if (!(2n * mx <= sumPos)) continue;
            const rec = { k, NQ, BM, bd: bdays, L: i >= 0 ? eF[k][i] - eM[k][i] : 0n };
            (sMode ? accS : accL)[w * 2 + ta].push(rec);
          }
        }
      }
      if (whale) wc++;
    }
    if (isEval) for (let o = 0; o < oDay.length; o++) { // comparator fix r1: non-U eligible whales (7.5 count only)
      const od = oDay[o]; let p = oPtr[o]; while (p + 1 < od.length && od[p + 1] <= d) p++; oPtr[o] = p;
      if (p < 0) continue; const xo = oAddrIds[o]; if (hubFrom[xo] <= d) continue;
      const Lo = oL[o][p]; if (Lo / CSn >= 0.0025 || (Lo / TEN) * c >= 250000) wc++;
    }
    whaleCnt[dd] = wc;
    for (let w = 0; w < 2; w++) { aggSh[w][dd] = Number(agg[w]) / CSn; exfSh[w][dd] = Number(Gd[dd] - Gd[dd - WS[w]]) / CSn; }
    for (let wt = 0; wt < 4; wt++) {
      for (let sMode = 0; sMode < 2; sMode++) {
        const list = sMode ? accS[wt] : accL[wt]; if (!list.length) continue;
        const n = list.length; const par = list.map((_, j) => j);
        const find = (j) => { while (par[j] !== j) { par[j] = par[par[j]]; j = par[j]; } return j; };
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const ka = list[a].k, kb = list[b].k; const key = ka < kb ? ka * 65536 + kb : kb * 65536 + ka; const ld = links.get(key); if (ld !== undefined && ld <= d) { const ra = find(a), rb = find(b); if (ra !== rb) { if (ra < rb) par[rb] = ra; else par[ra] = rb; } } }
        let comps = 0; for (let j = 0; j < n; j++) if (find(j) === j) comps++;
        if (sMode) { NEs[wt][dd] = comps; continue; }
        NE[wt][dd] = comps;
        for (let j = 0; j < n; j++) list[j].ent = R.addrs[Uids[list[find(j)].k]];
        accByDay[wt].set(dd, list);
      }
    }
  }
  // acc csv lines (evaluable days only)
  for (let wt = 0; wt < 4; wt++) {
    const W = WS[wt >> 1], tier = TIERS[wt & 1].id;
    for (const [dd, list] of accByDay[wt]) { if (!evalMask[dd]) continue; for (const r of list) accLines[wt].push(`${W},${tier},${base},${DAY0 + dd},${R.addrs[Uids[r.k]]},${r.ent},${r.NQ},${r.BM},${r.bd},${r.L},${CS[dd]}`); }
  }
  // SIG arrays
  const sigOf = (V) => {
    const wt = V.w * 2 + V.ta; const p = TIERS[V.ta].p; const ne = V.strict ? NEs[wt] : NE[wt];
    const thrA = 0.5 * V.M * p, thrX = -0.5 * V.M * p;
    const sig = new Uint8Array(ND);
    for (let dd = 0; dd < ND; dd++) { if (!evalMask[dd] && !(dd === ND - 1 && watchOK)) continue; if (ne[dd] >= V.M && aggSh[V.w][dd] >= thrA && (!V.X || exfSh[V.w][dd] <= thrX)) sig[dd] = 1; }
    return sig;
  };
  const sig = ALLV.map(sigOf);
  // x90 for every evaluable day (null)
  const x90 = new Float64Array(ND).fill(NaN);
  for (let dd = 0; dd < ND; dd++) if (evalMask[dd]) { const ins = instDay[dd]; const oc = outcome(ins.ser, ins.i + 1); if (oc.x[90] !== null) x90[dd] = oc.x[90]; }
  let nEval = 0; for (let dd = 0; dd < ND; dd++) nEval += evalMask[dd];
  TK.push({ ti, base, contract: core.contract, tok, dec, TEN, aY, born: core.born, firstDay: core.firstDay, selfIssuer: core.selfIssuer, P, evalMask, watchOK, cDay, instDay, NE, NEs, aggSh, exfSh, whaleCnt, accByDay, sig, x90, nEval, CS: CS.map((x) => x), uAddrs: Uids.map((x) => R.addrs[x]), liq: liqRank.byBase[base] || null, liqQuartile: tok.u.liqQuartile, delisted: tok.u.delisted, half: halfOf.get(base) });
  log(`main ${base} rows=${R.st.rawRows} U=${nU} eval=${nEval} links=${links.size}${core.selfIssuer ? ' SELF-ISSUER' : ''} heap=${Math.round(process.memoryUsage().heapUsed / 1e6)}MB`);
}

// ---------------------------------------------------------------- integrity & meta
const Ulist = [...U_ALL].sort(cmpStr);
const Uout = { count: Ulist.length, sha256: sha(Buffer.from(Ulist.join('\n'), 'utf8')), perToken: U_perToken };
let Ucheck = null; try { const prev = JSON.parse(fs.readFileSync(path.join(ANA, 'U_B.json'), 'utf8')); Ucheck = { matches_U_B_json: prev.count === Uout.count && prev.sha256 === Uout.sha256 }; } catch (e) { Ucheck = { matches_U_B_json: null, note: 'U_B.json not found' }; }
for (const [a, r] of laUnique) lookahead.uniqueAddrByLowestRuleOverTokens[r] = (lookahead.uniqueAddrByLowestRuleOverTokens[r] || 0) + 1;
lookahead.note = 'byRule = (address, token) pairs meeting the stage-0a size condition (L >= 0.001*CS on some day, not hub) but excluded by rules 1-7, by lowest-numbered rule; uniqueAddr... = distinct addresses by their lowest rule over tokens';
const combined = (list) => sha(Buffer.from(list.map(([, f, h]) => `${f}:${h}\n`).join(''), 'utf8'));
logHashes.sort((a, b) => cmpStr(a[0], b[0])); priceHashes.spot.sort((a, b) => cmpStr(a[0], b[0])); priceHashes.perp.sort((a, b) => cmpStr(a[0], b[0]));
meta.inputs.logs = { files: logHashes.length, combined_sha256: combined(logHashes), expected: '3f077ed6f427df0db3efb259838a3ba52834da8b7345a5edc28041c87f0b21c1' };
meta.inputs.logs.matches_plan = meta.inputs.logs.combined_sha256 === meta.inputs.logs.expected;
meta.inputs.spot1d = { files: priceHashes.spot.length, combined_sha256: combined(priceHashes.spot), combined_sha256_plus_BTCUSDT_last: combined(priceHashes.spot.concat([['~BTC', 'BTCUSDT.csv.gz', BTC.hash]])), BTCUSDT_sha256: BTC.hash };
meta.inputs.perp1d = { files: priceHashes.perp.length, combined_sha256: combined(priceHashes.perp) };
amb('Price file combined hashes: files of T tokens in ascending base order (filename = basename); BTCUSDT reported separately and as a variant appended last.');
amb('Integrity 1.2 "48 tokens have no Binance price before 2022-04-01": literal reading (first raw Binance bar of any instrument on or after 2022-04-01) gives 49 because the first BIFI bar is exactly 2022-04-01; first bar strictly after 2022-04-01 gives 48. Both are reported (noPriceBefore20220401 / noPriceOnOrBefore20220401); descriptive only, no rule uses it.');
amb('Integrity 1.2 "contract appeared > 30 days after first Binance bar": evaluated for born tokens only (older tokens appear in the logs at the window start, not at contract creation).');
const migrTok = ['AVA', 'LSK', 'BIFI', 'KITE', 'UXLINK'];
const lrMonths = BASES.reduce((s, b) => s + (liqRank.byBase[b] ? Object.keys(liqRank.byBase[b]).length : 0), 0);
const integrity = {
  logs: integ,
  prices: { ...priceInteg, M_in_T: BASES.filter((b) => { const t = uniByBase.get(b); return (t.spot && M_SET.has(t.spot.symbol)) || (t.perp && t.perp.some((p) => M_SET.has(p.symbol))); }), BTCUSDT_last_day: isoDay(BTC.last) },
  liquidity: { basesPresent: BASES.filter((b) => liqRank.byBase[b]).length, baseMonths: lrMonths },
  evaluableDays: Object.fromEntries(TK.map((t) => [t.base, t.nEval])),
  U: { ...Uout, check: Ucheck },
};
const E = { files: 105, rows: 46713512, byYear: { 2022: 6432326, 2023: 5732309, 2024: 8847262, 2025: 13163360, 2026: 12538255 }, ascViol: 0, dup: 0, nonInt: 0, zeroAmt: 397322, self: 95397, born: 39, older: 66, rowsUsed: 46221219, zeroAndSelf: 426, bnt1665: 1665, both: 61, spotOnly: 23, perpOnly: 21, none: 0, endBefore: 39, noPriceBefore: 48, liqBases: 105, liqMonths: 4316 };
const checks = {
  files: [integ.files, E.files], rows: [integ.rows, E.rows], byYear: [JSON.stringify(integ.byYear), JSON.stringify(E.byYear)], ascViol: [integ.ascViol, 0], dup: [integ.dup, 0], nonInt: [integ.nonInt, 0], zeroAmt: [integ.zeroAmt, E.zeroAmt], self: [integ.self, E.self],
  born: [integ.born.length, 39], bornFirstRowMint: [integ.bornFirstRowMint, 39], olderFirstRowOn20220101: [integ.olderFirstRowOn20220101, 66], bornOutside01pct: [JSON.stringify(integ.bornOutside01pct.sort()), JSON.stringify(['AEVO', 'IN'])], olderStartNonPositive: [JSON.stringify(integ.olderStartSupplyNonPositive.sort()), JSON.stringify(['T'])],
  rowsUsed: [integ.rowsUsed, E.rowsUsed], zeroAndSelf: [integ.zeroAndSelf, 426], selfIssuers: [JSON.stringify(integ.selfIssuers), JSON.stringify(['BNT'])], bntFailZeroOnly: [integ.failDaysZeroOnlyByToken.BNT, 1665], failDaysFinal: [integ.failDaysFinalTotal, 0],
  priceBoth: [priceInteg.both, 61], spotOnly: [priceInteg.spotOnly, 23], perpOnly: [priceInteg.perpOnly, 21], none: [priceInteg.none, 0], perpMultNot1: [priceInteg.perpMultNot1, 0], endBefore: [priceInteg.endBefore20261130.length, 39], spotGaps: [JSON.stringify(priceInteg.spotRawGaps), JSON.stringify({ CVC: 1, FTT: 1 })], noPriceBefore20220401: [priceInteg.noPriceBefore20220401.length, 48],
  contractAfter30d: [JSON.stringify(priceInteg.contractAfterBinance30d.slice().sort()), JSON.stringify(migrTok.slice().sort())], UXLINKevaluable: [integrity.evaluableDays.UXLINK, 0], BTClast: [isoDay(BTC.last), '2026-11-30'], liqBases: [integrity.liquidity.basesPresent, 105], liqMonths: [lrMonths, 4316], bornAddrMNeg: [integ.bornAddrMNeg, 0],
};
integrity.checks = Object.fromEntries(Object.entries(checks).map(([k, [a, b]]) => [k, { got: a, plan: b, ok: a === b }]));
integrity.all_ok = Object.values(integrity.checks).every((x) => x.ok);
log('integrity all_ok', integrity.all_ok, JSON.stringify(Object.entries(integrity.checks).filter(([, x]) => !x.ok)));
meta.integrity = integrity;
meta.lookahead = lookahead;
meta.universe = BASES;
meta.halves = { K1: K1.slice().sort(cmpStr), K2: K2L.slice().sort(cmpStr), K1_shuffled_order: K1 };
meta.instruments = Object.fromEntries(TK.map((t) => [t.base, { spot: t.P.spot ? { symbol: t.P.spot.sym, segments: t.P.spot.segs.map(({ first, last, rows, end }) => ({ first, last, rows, end })) } : null, perp: t.P.perp ? { symbol: t.P.perp.sym, segments: t.P.perp.segs.map(({ first, last, rows, end }) => ({ first, last, rows, end })) } : null, a_Y: isoDay(t.aY), first_log_day: isoDay(t.firstDay), born: t.born, self_issuer: t.selfIssuer, evaluable_days: t.nEval }]));
amb('Hub counting and MKT: ZERO (and, for a self-issuer, its contract) is never a hub and never a market counterparty; mints are non-market.');
amb('Day fields in CSV/JSON outputs (day, d, e, entry_day, exit_day) are UTC day indices (ms / 86,400,000), not ISO dates; ISO dates are added in JSON where useful.');
amb('agg_pct / exf_pct / "% of CS" outputs are 100 * Number(Q) / Number(CS) (percent), rounded to 8 decimals.');
amb('acc_B.csv.gz holds ACC records on evaluable days only (the watchlist day 2026-11-30 is in watch_B.json); entity id = lexicographically smallest address of the connected component.');
amb('Max BUY over the window (ACC rule 5): days of W with no row of x have BUY = 0 and are included; comparison done exactly as 2*max <= sum of positive BUY (BigInt).');
amb('Thresholds 0.5*M*p and 0.05*p evaluated left to right in float64; share tests as Number(Q)/Number(CS) >= threshold.');

// ---------------------------------------------------------------- events (section 5)
function eventsFromSig(sigArr, tk) {
  // returns {sigDays, episodes, events:[d], cooldown}
  let sigDays = 0, episodes = 0, cooldown = 0; const events = []; let prevSig = -1e9, lastEvent = -1e9;
  for (let dd = 0; dd < ND; dd++) {
    if (!sigArr[dd] || !tk.evalMask[dd]) continue; const d = DAY0 + dd; sigDays++;
    if (d - prevSig > 30) { episodes++; if (lastEvent >= d - 89 && lastEvent <= d - 1) cooldown++; else { events.push(d); lastEvent = d; } }
    prevSig = d;
  }
  return { sigDays, episodes, events, cooldown };
}
const VSTATE = ALLV.map((V, gi) => {
  const per = TK.map((tk) => eventsFromSig(tk.sig[gi], tk));
  const evs = [];
  per.forEach((x, ti) => { for (const d of x.events) evs.push({ ti, base: TK[ti].base, d }); });
  evs.sort((a, b) => (a.d - b.d) || cmpStr(a.base, b.base));
  if (evs.length >= 1000000) throw new Error('>= 1,000,000 events');
  evs.forEach((e, q) => { e.q = q; e.e = e.d + 1; });
  return { V, gi, per, evs };
});
// split T*
let TSTAR, splitInfo;
{
  const set = new Map();
  for (let v = 0; v < 16; v++) for (const e of VSTATE[v].evs) if (e.e <= 20698) set.set(`${e.base}|${e.d}`, e.e);
  const entries = [...set.values()].sort(cmpNum); const n = entries.length;
  const qs = []; for (let y = 2022; y <= 2027; y++) for (const m of [0, 3, 6, 9]) { const dq = Date.UTC(y, m, 1) / D; if (dq < dayOfIso('2022-04-01') || dq > 20787) continue; const c = entries.filter((x) => x < dq).length; qs.push({ Q: isoDay(dq), day: dq, before: c, share: n ? r8(c / n) : null }); }
  let first = null; for (const q of qs) if (n && q.before / n >= 0.5) { first = q.day; break; }
  let T = n ? first : dayOfIso('2024-07-01');
  if (T === null) T = dayOfIso('2025-01-01');
  const lo = dayOfIso('2023-07-01'), hi = dayOfIso('2025-01-01');
  const Traw = T; T = Math.min(hi, Math.max(lo, T));
  TSTAR = T; splitInfo = { T_star: isoDay(T), T_star_day: T, unclamped: Traw === null ? null : isoDay(Traw), union_events_entry_le_20698: n, quarters: qs };
}
meta.split = splitInfo;
log('T* =', isoDay(TSTAR), 'union events', splitInfo.union_events_entry_le_20698);
const periodOf = (e) => (e < TSTAR ? 'R' : 'H');

// ---------------------------------------------------------------- controls, outcomes, stats per variant
const pctOf = (tk, d) => { if (!tk.liq) return null; const x = tk.liq[ymOfDay(d)]; return x && x.pct !== undefined && x.pct !== null ? x.pct : null; };
const sigFalseRange = (tk, gi, d0, d1) => { for (let d = d0; d <= d1; d++) { const dd = d - DAY0; if (dd < 0 || dd >= ND) continue; if (tk.sig[gi][dd] && tk.evalMask[dd]) return false; } return true; };
const ocAt = (tk, d) => { const ins = tk.instDay[d - DAY0]; return outcome(ins.ser, ins.i + 1); };
const OUTKEYS = ['x30', 'x90', 'x180', 'net30', 'net90', 'net180', 'hit2_180', 'death180', 'stressed90'];
const ocVal = (oc, k) => { switch (k) { case 'x30': return oc.x[30]; case 'x90': return oc.x[90]; case 'x180': return oc.x[180]; case 'net30': return oc.net[30]; case 'net90': return oc.net[90]; case 'net180': return oc.net[180]; case 'hit2_180': return oc.hit2_180; case 'death180': return oc.death180; case 'stressed90': return oc.stressed90; } return null; };

function clusterV(items, keyFn, cmpKey, m, n) {
  const mp = new Map();
  for (const it of items) { const k = keyFn(it); let c = mp.get(k); if (!c) { c = { k, S: 0, n: 0 }; mp.set(k, c); } c.S += it.d; c.n++; }
  const arr = [...mp.values()].sort((a, b) => cmpKey(a.k, b.k));
  let s1 = 0, s2 = 0, s3 = 0; for (const c of arr) { s1 += c.S * c.S; s2 += c.S * c.n; s3 += c.n * c.n; }
  const G = arr.length;
  const V = G > 1 ? G / (G - 1) * (s1 - 2 * m * s2 + m * m * s3) / (n * n) : NaN;
  return { V, G };
}
const cmpTM = (a, b) => { const [sa, ma] = a.split('|'); const [sb, mb] = b.split('|'); return sa !== sb ? cmpStr(sa, sb) : Number(ma) - Number(mb); };
function stats(items) {
  const n = items.length; const o = { n, G_tok: 0, G_mon: 0, m: null, t: null, p: 1, flagged: false };
  if (!n) { o.flagged = true; return o; }
  let sd = 0; for (const it of items) sd += it.d; const m = sd / n; o.m = m;
  const vt = clusterV(items, (it) => it.tok, cmpStr, m, n), vm = clusterV(items, (it) => it.mon, cmpNum, m, n), vtm = clusterV(items, (it) => `${it.tok}|${it.mon}`, cmpTM, m, n);
  o.G_tok = vt.G; o.G_mon = vm.G;
  const V = Math.max(vt.V, vm.V, vt.V + vm.V - vtm.V);
  if (n < 30 || vt.G < 10 || vm.G < 10 || !(V > 0)) { o.flagged = true; return o; }
  const t = m / Math.sqrt(V); const df = Math.min(vt.G, vm.G) - 1; o.t = t; o.df = df; o.p = pOneSided(t, df); return o;
}
const rs = (o) => ({ n: o.n, G_tok: o.G_tok, G_mon: o.G_mon, m: r8(o.m), t: r4(o.t), p: r8(o.p), flagged: o.flagged });
function bootstrapCI(items, u) {
  const toks = [...new Set(items.map((x) => x.tok))].sort(cmpStr); const G = toks.length; if (!G) return null;
  const by = new Map(toks.map((t) => [t, { s: 0, n: 0 }])); for (const it of items) { const a = by.get(it.tok); a.s += it.d; a.n++; }
  const arr = toks.map((t) => by.get(t)); const rng = mulberry32(1900000000 + u); const ms = [];
  for (let b = 0; b < 1000; b++) { let s = 0, n = 0; for (let g = 0; g < G; g++) { const a = arr[Math.floor(rng() * G)]; s += a.s; n += a.n; } ms.push(s / n); }
  ms.sort(cmpNum); return [ms[25], ms[974]];
}
amb('Bootstrap replicate statistic = sum of drawn tokens\' delta sums / number of drawn events (pooled mean over the resampled token clusters).');
amb('Month cluster key = 12*UTCyear + UTC month (1..12) of the event day d.');
const orOf = (p1, p0) => { if (p1 === null || p0 === null) return null; const num = p1 * (1 - p0), den = p0 * (1 - p1); if (num === 0 || den === 0) return null; return num / den; };

const RES = [];
const csvEvents = ['kind,id,role,q,base,d,e,instrument,P0,x30,x90,x180,net30,net90,net180,hit2_180,death180,stressed90,period,half'];
const fmt = (x) => (x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)) ? '' : String(x));
for (const VS of VSTATE) {
  const { V, gi, evs } = VS; const u = V.u;
  const recs = [];
  for (const ev of evs) {
    const tk = TK[ev.ti]; const d = ev.d; const q = ev.q;
    const oc = ocAt(tk, d);
    // control (b)
    let ctlB = []; let unmatchedB = false; const pY = pctOf(tk, d);
    if (pY === null) unmatchedB = true; else {
      const cands = [];
      for (const z of TK) { if (z.ti === tk.ti) continue; const dd = d - DAY0; if (!z.evalMask[dd]) continue; if (!sigFalseRange(z, gi, d - 30, d)) continue; const pz = pctOf(z, d); if (pz === null) continue; cands.push({ z, pz }); }
      shuffle(cands, mulberry32(1000000000 + 1000000 * u + q));
      const keyed = cands.map((c, j) => ({ c, j, dist: Math.abs(c.pz - pY) })); keyed.sort((a, b) => (a.dist - b.dist) || (a.j - b.j));
      ctlB = keyed.slice(0, 5).map((x) => ({ tk: x.c.z, d, oc: ocAt(x.c.z, d) }));
      if (!ctlB.length) unmatchedB = true;
    }
    // control (a)
    const candA = [];
    for (let dp = d - 180; dp <= d + 180; dp++) { const ad = Math.abs(dp - d); if (ad < 60) continue; const dd = dp - DAY0; if (dd < 0 || dd >= ND || !tk.evalMask[dd]) continue; if (!sigFalseRange(tk, gi, dp - 30, dp)) continue; candA.push(dp); }
    shuffle(candA, mulberry32(1500000000 + 1000000 * u + q));
    const ctlA = candA.slice(0, 5).map((dp) => ({ tk, d: dp, oc: ocAt(tk, dp) }));
    const ins = tk.instDay[d - DAY0];
    const W = WS[V.w]; let pc = 'unknown'; { const insW = instOf(tk.P, d - W); if (insW) pc = tk.cDay[d - DAY0] / insW.ser.c[insW.i] <= 1.10 ? 'flat_down' : 'up'; }
    recs.push({ ev, tk, oc, ctlB, ctlA, unmatchedB, unmatchedA: !ctlA.length, period: periodOf(ev.e), half: tk.half, inst: ins.ser.kind, pc, segEnd: oc.segEnd });
  }
  // csv lines
  const line = (role, q, tk, d, oc) => `${V.kind},${V.id},${role},${q},${tk.base},${d},${d + 1},${oc.inst},${oc.P0},${OUTKEYS.map((k) => fmt(ocVal(oc, k))).join(',')},${periodOf(d + 1)},${tk.half}`;
  for (const R0 of recs) { csvEvents.push(line('event', R0.ev.q, R0.tk, R0.ev.d, R0.oc)); for (const c of R0.ctlA) csvEvents.push(line('ctl_a', R0.ev.q, c.tk, c.d, c.oc)); for (const c of R0.ctlB) csvEvents.push(line('ctl_b', R0.ev.q, c.tk, c.d, c.oc)); }
  // items
  const itemsFor = (key, ctype) => {
    const items = [];
    for (const R0 of recs) {
      const y = ocVal(R0.oc, key); if (y === null) continue;
      const cs = (ctype === 'b' ? R0.ctlB : R0.ctlA).map((c) => ocVal(c.oc, key)).filter((x) => x !== null); if (!cs.length) continue;
      let s = 0; for (const x of cs) s += x; const cm = s / cs.length;
      items.push({ q: R0.ev.q, Y: y, cm, d: y - cm, tok: R0.tk.base, mon: monthKey(R0.ev.d), period: R0.period, half: R0.half, year: yearOfDay(R0.ev.d), lq: R0.tk.liqQuartile, born: R0.tk.born, inst: R0.inst, pc: R0.pc, delisted: !!R0.tk.delisted }); // comparator fix r1: plan 7.4 delisted-at-end = universe delisted flag (plan 1.2: 39 tokens)
    }
    return items;
  };
  const primB = itemsFor('x90', 'b'), primA = itemsFor('x90', 'a');
  const stB = stats(primB), stA = stats(primA);
  const subsets = {};
  const subDefs = { R: (x) => x.period === 'R', H: (x) => x.period === 'H', K1: (x) => x.half === 'K1', K2: (x) => x.half === 'K2' };
  const subsetsRaw = {};
  for (const [nm, fn] of Object.entries(subDefs)) { subsetsRaw[nm] = { b: stats(primB.filter(fn)), a: stats(primA.filter(fn)) }; subsets[nm] = { b: rs(subsetsRaw[nm].b), a: rs(subsetsRaw[nm].a) }; }
  const desc = {};
  const grp = (keyF) => { const o = {}; const keys = [...new Set(primB.map(keyF).concat(primA.map(keyF)))].sort((a, b) => (typeof a === 'number' ? a - b : cmpStr(String(a), String(b)))); for (const k of keys) o[k] = { b: rs(stats(primB.filter((x) => keyF(x) === k))), a: rs(stats(primA.filter((x) => keyF(x) === k))) }; return o; };
  desc.byYear = grp((x) => x.year); desc.byLiqQuartile = grp((x) => x.lq); desc.bornVsOlder = grp((x) => (x.born ? 'born' : 'older')); desc.instrument = grp((x) => x.inst); desc.priceContext = grp((x) => x.pc); desc.delistedAtEnd = grp((x) => (x.delisted ? 'delisted' : 'not_delisted'));
  const other = {};
  for (const k of OUTKEYS) { if (k === 'x90') continue; other[k] = { b: rs(stats(itemsFor(k, 'b'))), a: rs(stats(itemsFor(k, 'a'))) }; }
  const rates = {};
  for (const k of ['hit2_180', 'death180']) {
    rates[k] = {};
    for (const ct of ['b', 'a']) { const it = itemsFor(k, ct); const ps = it.length ? meanOf(it.map((x) => x.Y)) : null; const pcl = it.length ? meanOf(it.map((x) => x.cm)) : null; rates[k][ct] = { n: it.length, event_rate: r8(ps), control_rate: r8(pcl), OR: r8(orOf(ps, pcl)) }; }
  }
  // rule 5 (H without top-3 tokens)
  let not3 = null;
  {
    const h = primB.filter((x) => x.period === 'H'); const byTok = new Map(); for (const x of h) byTok.set(x.tok, (byTok.get(x.tok) || 0) + x.d);
    const toks = [...byTok.entries()].sort((a, b) => (b[1] - a[1]) || cmpStr(a[0], b[0]));
    const drop = new Set(toks.slice(0, 3).map((x) => x[0])); const rest = h.filter((x) => !drop.has(x.tok));
    let s = 0; for (const x of rest) s += x.d;
    not3 = { H_tokens: toks.length, dropped: [...drop], n_rest: rest.length, m_rest: rest.length ? s / rest.length : null };
  }
  // base rates (7.5)
  const per = VS.per;
  const W = WS[V.w]; const wt = V.w * 2 + V.ta;
  const neAt = [], aggAt = [], exfAt = [], nqUsd = [], nqPct = [];
  for (const R0 of recs) {
    const dd = R0.ev.d - DAY0; const tk = R0.tk;
    neAt.push(V.strict ? tk.NEs[wt][dd] : tk.NE[wt][dd]); aggAt.push(100 * tk.aggSh[V.w][dd]); exfAt.push(100 * tk.exfSh[V.w][dd]);
    if (!V.strict) { const list = tk.accByDay[wt].get(dd) || []; for (const a of list) { const nqn = Number(a.NQ); nqUsd.push((nqn / tk.TEN) * tk.cDay[dd]); nqPct.push(100 * nqn / Number(tk.CS[dd])); } }
  }
  const usableB = { R: primB.filter((x) => x.period === 'R').length, H: primB.filter((x) => x.period === 'H').length, K1: primB.filter((x) => x.half === 'K1').length, K2: primB.filter((x) => x.half === 'K2').length };
  const usableA = { R: primA.filter((x) => x.period === 'R').length, H: primA.filter((x) => x.period === 'H').length, K1: primA.filter((x) => x.half === 'K1').length, K2: primA.filter((x) => x.half === 'K2').length };
  const evByYear = {}; for (const e of evs) { const y = yearOfDay(e.d); evByYear[y] = (evByYear[y] || 0) + 1; }
  const baseRates = {
    sig_days: per.reduce((s, x) => s + x.sigDays, 0), episodes: per.reduce((s, x) => s + x.episodes, 0), events: evs.length, cooldown_skipped: per.reduce((s, x) => s + x.cooldown, 0),
    unmatched_b: recs.filter((r) => r.unmatchedB).length, unmatched_a: recs.filter((r) => r.unmatchedA).length, usable_b: primB.length, usable_a: primA.length, usable_b_by: usableB, usable_a_by: usableA,
    events_by_period: { R: recs.filter((r) => r.period === 'R').length, H: recs.filter((r) => r.period === 'H').length }, events_by_year: evByYear,
    tokens_with_events: new Set(evs.map((e) => e.base)).size, usable_b_tokens: new Set(primB.map((x) => x.tok)).size,
    median_NE: r8(median(neAt)), median_AGG_pct: r8(median(aggAt)), median_EXF_pct: r8(median(exfAt)), median_whale_NQ_usd: r8(median(nqUsd)), median_whale_NQ_pct: r8(median(nqPct)),
  };
  RES.push({ V, gi, u, recs, primB, primA, stB, stA, ciB: bootstrapCI(primB, u), subsets, subsetsRaw, desc, other, rates, not3, baseRates });
  log(`stats ${V.kind} ${V.id}: events=${evs.length} usable_b=${primB.length} m_b=${stB.m === null ? null : stB.m.toFixed(4)} p=${stB.p.toFixed(4)} m_a=${stA.m === null ? null : stA.m.toFixed(4)}`);
}
amb('Control (b) "stable sort by |pct_Z - pct_Y|": ties keep the shuffled order (stable sort on the shuffled candidate list).');
amb('Control (a) candidates: all days d\' with 60 <= |d\' - d| <= 180 on both sides of d, ascending, then shuffled.');
amb('Price context uses the instrument-of-day rule (1.3) at d - W and that instrument\'s close; no instrument at d - W -> unknown.');
amb('Subset "delisted-at-end": universe.tokens[].delisted of the event token (plan 1.2: the 39 tokens whose price files end before 2026-11-30; comparator round 1: changed from the entry segment end type).');
amb('Rates (Hit2_180, Death180): event rate and control rate over events usable for that outcome and control type (event complete and >= 1 complete control); computed separately for (b) and (a).');

// BH over 16 tests
const testRes = RES.filter((r) => r.V.kind === 'test');
const ord = testRes.slice().sort((a, b) => (a.stB.p - b.stB.p) || (a.V.v - b.V.v));
let kStar = 0; ord.forEach((x, i) => { if (x.stB.p <= 0.05 * (i + 1) / 16) kStar = i + 1; });
const bhSet = new Set(ord.slice(0, kStar).map((x) => x.V.v));

// ---------------------------------------------------------------- null (section 8)
const NULLRES = [];
for (const r of testRes) {
  const V = r.V; const gi = r.gi;
  const elig = TK.map((tk) => { const M = DLAST_EVAL - tk.aY + 1; return M >= 360 ? M : 0; });
  // real T
  let sR = 0, nR = 0;
  for (const ev of VSTATE[gi].evs) { if (!elig[ev.ti]) continue; const x = TK[ev.ti].x90[ev.d - DAY0]; if (!Number.isNaN(x)) { sR += x; nR++; } }
  const Treal = nR ? sR / nR : null;
  const Tr = [];
  for (let rep = 1; rep <= 100; rep++) {
    const rng = mulberry32(1800000000 + 1000 * V.u + rep);
    const evsR = [];
    for (const tk of TK) {
      const M = elig[tk.ti]; if (!M) continue;
      const s = 90 + Math.floor(rng() * (M - 179));
      const sh = new Uint8Array(ND); const sg = tk.sig[gi];
      for (let d = tk.aY; d <= DLAST_EVAL; d++) { const src = tk.aY + (((d - tk.aY - s) % M) + M) % M; const sdd = src - DAY0; if (sg[sdd] && tk.evalMask[sdd] && tk.evalMask[d - DAY0]) sh[d - DAY0] = 1; }
      const ex = eventsFromSig(sh, tk); for (const d of ex.events) evsR.push({ ti: tk.ti, base: tk.base, d });
    }
    evsR.sort((a, b) => (a.d - b.d) || cmpStr(a.base, b.base));
    let s = 0, n = 0; for (const e of evsR) { const x = TK[e.ti].x90[e.d - DAY0]; if (!Number.isNaN(x)) { s += x; n++; } }
    Tr.push({ r: rep, T: n ? s / n : null, events: evsR.length, complete: n });
  }
  const vals = Tr.map((x) => x.T).filter((x) => x !== null).sort(cmpNum);
  const ge = Treal === null ? null : Tr.filter((x) => x.T !== null && x.T >= Treal).length;
  const pnull = Treal === null ? 1 : (1 + ge) / 101;
  NULLRES.push({ v: V.v, id: V.id, T_real: r8(Treal), n_real: nR, p_null: r8(pnull), _p: pnull, min: r8(vals[0]), median: vals.length === 100 ? r8((vals[49] + vals[50]) / 2) : null, q95: vals.length === 100 ? r8(vals[94]) : null, max: r8(vals[vals.length - 1]), mean_events: r8(meanOf(Tr.map((x) => x.events))), replicates: Tr.map((x) => ({ r: x.r, T: r8(x.T), events: x.events, complete: x.complete })) });
  log(`null ${V.id}: T_real=${Treal} p_null=${pnull}`);
}
amb('Null: a replicate with no complete event has T = null and counts as not >= T_real; if T_real is null p_null = 1. Shifted signals are kept only where the source day was a SIG on an evaluable day and the target day is evaluable.');

// ---------------------------------------------------------------- portfolio (section 9)
const CELLS = [{ id: 'R', sd: 19083, ed: TSTAR - 1, half: null }, { id: 'H', sd: TSTAR, ed: DAYN, half: null }, { id: 'K1', sd: 19083, ed: DAYN, half: 'K1' }, { id: 'K2', sd: 19083, ed: DAYN, half: 'K2' }];
const inCell = (cell, tk) => cell.half === null || tk.half === cell.half;
const isFirstOfMonth = (d) => new Date(d * D).getUTCDate() === 1;
function segLastDay(ser, row) { return ser.day[ser.segs[ser.segOf[row]].e]; }
function metricsOf(eq, cell, extra) {
  const N = cell.ed - cell.sd + 1; const Eend = eq[eq.length - 1];
  const cagr = Eend > 0 ? Math.pow(Eend, 365.25 / N) - 1 : -1;
  let peak = 1, dd = 0; for (const x of eq) { if (x > peak) peak = x; const v = x / peak - 1; if (v < dd) dd = v; }
  const years = {}; let prev = 1;
  for (let i = 0; i < eq.length; i++) { const d = cell.sd + i; const y = yearOfDay(d); const last = i === eq.length - 1 || yearOfDay(d + 1) !== y; if (last) { years[y] = r8(eq[i] / prev - 1); prev = eq[i]; } }
  return { cagr, maxdd: dd, end_equity: Eend, years, ...extra };
}
function runVariantPortfolio(evs, cell, stressed) {
  const cand = new Map();
  for (const ev of evs) { const tk = TK[ev.ti]; if (!inCell(cell, tk)) continue; const t = ev.e; if (t < cell.sd || t > cell.ed) continue; if (!cand.has(t)) cand.set(t, []); const pct = pctOf(tk, ev.d); cand.get(t).push({ ev, tk, pri: pct === null ? -1 : pct }); }
  for (const l of cand.values()) l.sort((a, b) => (b.pri - a.pri) || cmpStr(a.tk.base, b.tk.base));
  let cash = 1, prevEq = 1; const pos = []; const closed = []; const eq = []; const share = []; let openSum = 0;
  const finish = (p, t, px, reason, proceeds) => { cash += proceeds; p.exitDay = t; p.exitPx = px; p.reason = reason; p.proceeds = proceeds; closed.push(p); };
  for (let t = cell.sd; t <= cell.ed; t++) {
    // (1) exits at open
    for (let j = pos.length - 1; j >= 0; j--) { const p = pos[j]; if (p.exitRow >= 0 && p.ser.day[p.exitRow] === t) { const px = p.ser.o[p.exitRow]; finish(p, t, px, 'hold', p.qty * px * (1 - COST)); pos.splice(j, 1); } }
    // (2) buys
    const list = cand.get(t);
    if (list) {
      const Tpos = prevEq / 10;
      for (const c of list) {
        if (pos.length >= 10) break; if (pos.some((p) => p.tk.ti === c.tk.ti)) continue;
        const S = Math.min(Tpos, cash); if (S < Tpos / 2) break;
        const ins = c.tk.instDay[c.ev.d - DAY0]; const ser = ins.ser; const er = ins.i + 1; const open = ser.o[er];
        const qty = S * (1 - COST) / open; cash -= S;
        const segE = ser.segs[ser.segOf[er]].e; let exitRow = -1; for (let k = er; k <= segE; k++) if (ser.day[k] >= t + 90) { exitRow = k; break; }
        pos.push({ id: null, tk: c.tk, ser, er, entryDay: t, entryPx: open, qty, S, exitRow, segE, funding: 0, lastClose: open });
      }
    }
    // (3) funding, update last close; (4) segment ends
    for (let j = pos.length - 1; j >= 0; j--) {
      const p = pos[j]; const i = p.ser.rowOfDay[t];
      if (i >= 0 && i >= p.er && i <= p.segE) { p.lastClose = p.ser.c[i]; if (p.ser.kind === 'perp') { const fp = p.qty * p.ser.c[i] * p.ser.f[i]; cash -= fp; p.funding += fp; } }
      if (p.exitRow < 0 && p.ser.day[p.segE] === t && p.ser.segs[p.ser.segOf[p.er]].end !== 'end_of_data') {
        const end = p.ser.segs[p.ser.segOf[p.er]].end; const cb = p.ser.c[p.segE];
        const zero = stressed && (end === 'delisted' || end === 'cut');
        finish(p, t, zero ? 0 : cb, end, zero ? 0 : p.qty * cb * (1 - COST)); pos.splice(j, 1);
      }
    }
    // (5) mark
    let inv = 0; for (const p of pos) inv += p.qty * p.lastClose;
    const e = cash + inv; eq.push(e); share.push(e > 0 ? inv / e : 0); openSum += pos.length; prevEq = e;
  }
  for (const p of pos) { p.exitDay = cell.ed; p.exitPx = p.lastClose; p.reason = 'period_end'; p.proceeds = p.qty * p.lastClose * (1 - COST); closed.push(p); }
  closed.sort((a, b) => (a.entryDay - b.entryDay) || cmpStr(a.tk.base, b.tk.base));
  for (const p of closed) { p.pnl = p.proceeds - p.S - p.funding; p.ret = p.pnl / p.S; const zeroed = p.reason === 'delisted' || p.reason === 'cut'; p.pnlStressed = zeroed ? -p.S - p.funding : p.pnl; }
  return { eq, share, closed, meanOpen: openSum / eq.length };
}
amb('Portfolio: at a segment end before the 90-day exit the position (after paying that day\'s perp funding) is sold at close_b on day(b); positions open at the cell end are marked at the last close in equity, and listed with reason period_end and an exit cost in position statistics.');
amb('positions_B pnl_stressed = pnl of the same main-run position with delisted/cut proceeds set to 0; the stressed CAGR is a separate simulation with the same rules.');
function runEW(cell) {
  const toks = TK.filter((tk) => inCell(cell, tk));
  let cash = 1; let hold = []; const eq = [];
  for (let t = cell.sd; t <= cell.ed; t++) {
    if (t === cell.sd || isFirstOfMonth(t)) {
      const elig = []; for (const tk of toks) { if (tk.aY > t) continue; const ins = instOf(tk.P, t); if (ins) elig.push({ tk, ins }); }
      const valAtOpen = (h) => { const i = h.ser.rowOfDay[t]; return (i >= 0 && i <= h.segE && i >= h.s0) ? h.ser.o[i] : h.lastClose; };
      let V = cash; const cur = new Map(); for (const h of hold) { const v = h.qty * valAtOpen(h); V += v; const key = `${h.tk.base}|${h.ser.kind}`; cur.set(key, (cur.get(key) || 0) + v); }
      if (V > 0) {
        const n = elig.length; const tgt = new Map(elig.map((x) => [`${x.tk.base}|${x.ins.ser.kind}`, 1 / n]));
        let TO = 0; const keys = new Set([...cur.keys(), ...tgt.keys()]); for (const k of [...keys].sort(cmpStr)) TO += Math.abs((tgt.get(k) || 0) - (cur.get(k) || 0) / V);
        const V2 = V * (1 - COST * TO);
        hold = [];
        if (n) { cash = 0; for (const x of elig) { const ser = x.ins.ser, i = x.ins.i; hold.push({ tk: x.tk, ser, s0: ser.segs[ser.segOf[i]].s, segE: ser.segs[ser.segOf[i]].e, qty: (V2 / n) / ser.o[i], lastClose: ser.o[i] }); } } else cash = V2;
      }
    }
    for (let j = hold.length - 1; j >= 0; j--) {
      const h = hold[j]; const i = h.ser.rowOfDay[t];
      if (i >= 0 && i >= h.s0 && i <= h.segE) { h.lastClose = h.ser.c[i]; if (h.ser.kind === 'perp') cash -= h.qty * h.ser.c[i] * h.ser.f[i]; }
      if (h.ser.day[h.segE] === t && h.ser.segs[h.ser.segOf[h.segE]].end !== 'end_of_data') { cash += h.qty * h.ser.c[h.segE] * (1 - COST); hold.splice(j, 1); }
    }
    let inv = 0; for (const h of hold) inv += h.qty * h.lastClose; eq.push(cash + inv);
  }
  return eq;
}
amb('EW benchmark: holdings keyed by (token, instrument); turnover over the union of keys (an instrument switch counts as sell + buy); a holding without a row on a rebalance day is valued (and sold) at its last close.');
function runBTC(cell) { const eq = []; const qty = (1 - COST) / BTC.o[cell.sd]; for (let t = cell.sd; t <= cell.ed; t++) eq.push(qty * BTC.c[t]); return eq; }
const PORT = { cells: {}, variants: [] };
const ewEq = {};
for (const cell of CELLS) {
  const ew = runEW(cell); ewEq[cell.id] = ew; const bt = runBTC(cell);
  PORT.cells[cell.id] = { start: isoDay(cell.sd), end: isoDay(cell.ed), EW: roundM(metricsOf(ew, cell, {})), BTC: roundM(metricsOf(bt, cell, {})) };
}
function roundM(m) { const o = {}; for (const [k, v] of Object.entries(m)) o[k] = typeof v === 'number' ? r8(v) : v; return o; }
const posLines = ['id,cell,base,entry_day,entry_px,qty,exit_day,exit_px,reason,net_ret,pnl,pnl_stressed'];
const PORTRAW = {};
for (const r of testRes) {
  const V = r.V; const evs = VSTATE[r.gi].evs; const out = { v: V.v, id: V.id, cells: {} }; PORTRAW[V.v] = {};
  for (const cell of CELLS) {
    const main = runVariantPortfolio(evs, cell, false); const str = runVariantPortfolio(evs, cell, true);
    const ew = ewEq[cell.id]; const ex = [1]; for (let i = 1; i < ew.length; i++) ex.push(ex[i - 1] * (1 + main.share[i - 1] * (ew[i] / ew[i - 1] - 1)));
    const cl = main.closed; const rets = cl.map((p) => p.ret); const pnls = cl.map((p) => p.pnl);
    const tot = pnls.reduce((s, x) => s + x, 0); const top5 = pnls.slice().sort((a, b) => b - a).slice(0, 5).reduce((s, x) => s + x, 0);
    const byReason = {}; for (const p of cl) { const b = byReason[p.reason] || (byReason[p.reason] = { n: 0, sumRet: 0 }); b.n++; b.sumRet += p.ret; }
    for (const k of Object.keys(byReason)) { byReason[k] = { n: byReason[k].n, mean_ret: r8(byReason[k].sumRet / byReason[k].n) }; }
    const mMain = metricsOf(main.eq, cell, {}); const mStr = metricsOf(str.eq, cell, {}); const mEx = metricsOf(ex, cell, {});
    PORTRAW[V.v][cell.id] = { cagr: mMain.cagr, maxdd: mMain.maxdd, cagrS: mStr.cagr, cagrEx: mEx.cagr, n: cl.length };
    out.cells[cell.id] = {
      main: roundM(mMain), stressed: roundM(mStr), EW_x: roundM(mEx),
      positions_opened: cl.length, mean_open_positions: r8(main.meanOpen), mean_invested_share: r8(meanOf(main.share)), pct_winning: cl.length ? r8(cl.filter((p) => p.ret > 0).length / cl.length) : null,
      mean_ret: r8(meanOf(rets)), median_ret: r8(median(rets)), max_ret: cl.length ? r8(Math.max(...rets)) : null, top5_share: tot > 0 ? r8(top5 / tot) : null, total_pnl: r8(tot), top5_pnl: r8(top5), exits_by_reason: byReason,
    };
    cl.forEach((p, j) => { posLines.push(`${V.id},${cell.id},${p.tk.base},${p.entryDay},${p.entryPx},${p.qty},${p.exitDay},${p.exitPx},${p.reason},${p.ret},${p.pnl},${p.pnlStressed}`); });
  }
  PORT.variants.push(out);
}
log('portfolio done');

// ---------------------------------------------------------------- PASS (section 10)
const nullBy = new Map(NULLRES.map((x) => [x.v, x]));
const RESULTS = { plan: PLAN, builder: 'B', T_star: isoDay(TSTAR), BH: { q: 0.05, m: 16, k_star: kStar, set: ord.slice(0, kStar).map((x) => x.V.id) }, tests: [], references: [], strict_market: [], pass: [], korysno: [], lenient: [] };
const fmtRes = (r) => ({
  v: r.V.v, id: r.V.id, u: r.u, n: r.stB.n, G_tok: r.stB.G_tok, G_mon: r.stB.G_mon, m_b: r8(r.stB.m), t: r4(r.stB.t), p: r8(r.stB.p), df: r.stB.df ?? null, flagged: r.stB.flagged, ci: r.ciB ? r.ciB.map(r8) : null, bh: r.V.kind === 'test' ? bhSet.has(r.V.v) : null,
  m_a: r8(r.stA.m), t_a: r4(r.stA.t), p_a: r8(r.stA.p), n_a: r.stA.n, subsets: r.subsets, descriptive_subsets: r.desc, rates: r.rates, other_outcomes: r.other, not_three_coins: { ...r.not3, m_rest: r8(r.not3.m_rest) }, base_rates: r.baseRates,
});
for (const r of testRes) {
  const v = r.V.v; const o = fmtRes(r); const reasons = [];
  const sb = r.subsetsRaw;
  const mH = (x) => x.m !== null && x.m > 0;
  if (!(r.stB.m !== null && r.stB.m > 0 && bhSet.has(v))) reasons.push(`1: pooled m_b=${r8(r.stB.m)} p=${r8(r.stB.p)} bh=${bhSet.has(v)}`);
  for (const k of ['R', 'H', 'K1', 'K2']) { const s = sb[k].b; if (!(s.n >= 15 && s.m !== null && s.m > 0)) reasons.push(`2: ${k} n=${s.n} m_b=${s.m}`); }
  const aH = sb.H.a; if (!(r.stA.m !== null && r.stA.m > 0 && aH.n >= 15 && aH.m !== null && aH.m > 0)) reasons.push(`3: m_a=${r8(r.stA.m)} H n=${aH.n} m_a_H=${aH.m}`);
  const nl = nullBy.get(v); if (!(nl._p <= 0.05)) reasons.push(`4: p_null=${nl.p_null}`);
  if (r.not3.H_tokens < 4 || !(r.not3.m_rest !== null && r.not3.m_rest > 0)) reasons.push(`5: H tokens=${r.not3.H_tokens} m_rest=${r8(r.not3.m_rest)}`);
  const P = PORTRAW[v]; const ew = (c) => PORT.cells[c].EW.cagr;
  for (const c of ['R', 'H', 'K1', 'K2']) if (!(P[c].cagr > metricsOf(ewEq[c], CELLS.find((x) => x.id === c), {}).cagr)) reasons.push(`6: ${c} CAGR=${r8(P[c].cagr)} <= EW ${ew(c)}`);
  const ewH = metricsOf(ewEq.H, CELLS[1], {});
  if (!(P.H.cagr > 0)) reasons.push(`6: H CAGR=${r8(P.H.cagr)} <= 0`);
  if (!(P.H.cagrS > ewH.cagr)) reasons.push(`6: H stressed CAGR=${r8(P.H.cagrS)} <= EW ${r8(ewH.cagr)}`);
  if (!(P.H.cagr > P.H.cagrEx)) reasons.push(`6: H CAGR=${r8(P.H.cagr)} <= EW_x ${r8(P.H.cagrEx)}`);
  const ntok = new Set(r.primB.map((x) => x.tok)).size; if (!(r.primB.length >= 30 && ntok >= 10)) reasons.push(`7: usable=${r.primB.length} tokens=${ntok}`);
  o.pass = reasons.length === 0; o.fail_reasons = reasons;
  const len = r.stB.m !== null && r.stB.m > 0 && r.stB.p < 0.05 && sb.R.b.m !== null && sb.R.b.m > 0 && sb.H.b.m !== null && sb.H.b.m > 0 && nl._p <= 0.10;
  o.lenient = len;
  if (o.pass) { RESULTS.pass.push(o.id); const btH = metricsOf(runBTC(CELLS[1]), CELLS[1], {}); if (P.H.cagr > btH.cagr && P.H.maxdd >= ewH.maxdd) RESULTS.korysno.push(o.id); }
  if (len) RESULTS.lenient.push(o.id);
  RESULTS.tests.push(o);
}
for (const r of RES.filter((x) => x.V.kind === 'ref')) RESULTS.references.push(fmtRes(r));
for (const r of RES.filter((x) => x.V.kind === 'strict')) RESULTS.strict_market.push(fmtRes(r));
// whole-universe base rates (7.5)
{
  const wc = []; const neShare = {};
  for (const tk of TK) for (let dd = 0; dd < ND; dd++) if (tk.evalMask[dd]) wc.push(tk.whaleCnt[dd]);
  for (let wt = 0; wt < 4; wt++) { const key = `W${WS[wt >> 1]}_${TIERS[wt & 1].id}`; const c = { 1: 0, 2: 0, 3: 0, 5: 0 }; let n = 0; for (const tk of TK) for (let dd = 0; dd < ND; dd++) if (tk.evalMask[dd]) { n++; for (const k of [1, 2, 3, 5]) if (tk.NE[wt][dd] >= k) c[k]++; } neShare[key] = { token_days: n, NE_ge1: r8(c[1] / n), NE_ge2: r8(c[2] / n), NE_ge3: r8(c[3] / n), NE_ge5: r8(c[5] / n) }; }
  RESULTS.base_rates_all_token_days = { evaluable_token_days: wc.length, whales_per_token_day_median: median(wc), whales_per_token_day_p90: quantNR(wc, 0.9), NE_shares: neShare };
}
amb('7.5 90th percentile = nearest rank (value at 0-based index ceil(0.9 n) - 1).');
amb('7.5 WHALE addresses per token-day: over all addresses eligible at d (rules 1-8 pass, not HUB), including addresses outside U that are WHALE only by the USD term (comparator round 1: previously U only).');

// ---------------------------------------------------------------- watchlist (section 11)
const WATCH = { as_of: '2026-11-30', note: 'Це не рекомендація купувати. Якщо жоден варіант не пройшов, список лише показує монети, які зараз підходять під шаблон, що НЕ обіграв контролі; якщо пройшов - це кандидат для окремого планового паперового тесту, не для реальних грошей.', tokens: [] };
{
  const byTok = new Map();
  const VW = [...TESTS, ...REFS];
  for (const V of VW) {
    const gi = ALLV.indexOf(V);
    for (const tk of TK) {
      const sg = tk.sig[gi]; const days = []; for (let dd = 0; dd < ND; dd++) if (sg[dd] && (tk.evalMask[dd] || (dd === ND - 1 && tk.watchOK))) days.push(DAY0 + dd);
      if (!days.length) continue;
      let epStart = days[0], last = days[0]; const eps = [];
      for (let j = 1; j < days.length; j++) { if (days[j] - last > 30) { eps.push([epStart, last]); epStart = days[j]; } last = days[j]; }
      eps.push([epStart, last]);
      const ep = eps[eps.length - 1];
      if (!(ep[1] >= 20757 && ep[1] <= DAYN)) continue;
      if (!byTok.has(tk.base)) byTok.set(tk.base, { tk, variants: [] });
      byTok.get(tk.base).variants.push({ id: V.id, kind: V.kind, episode_start: isoDay(ep[0]), last_sig_day: isoDay(ep[1]), sig_on_20261130: sg[ND - 1] === 1 && tk.watchOK === 1 });
    }
  }
  for (const [b, x] of [...byTok.entries()].sort((a, c) => cmpStr(a[0], c[0]))) {
    const tk = x.tk; const dd = ND - 1; const ok = tk.watchOK === 1; const CSn = Number(tk.CS[dd]);
    const acc = {};
    if (ok) for (let wt = 0; wt < 4; wt++) { const key = `W${WS[wt >> 1]}_${TIERS[wt & 1].id}`; const list = tk.accByDay[wt].get(dd) || []; acc[key] = { NE: tk.NE[wt][dd], whales: list.map((a) => { const addr = tk.uAddrs[a.k]; const nq = Number(a.NQ); return { address: addr, entity: a.ent, NQ_tokens: r8(nq / tk.TEN), NQ_usd: r8((nq / tk.TEN) * tk.cDay[dd]), NQ_pct: r8(100 * nq / CSn), BM_pct: r8(100 * Number(a.BM) / CSn), buy_days: a.bd, L_pct: r8(100 * Number(a.L) / CSn), etherscan: `https://etherscan.io/token/${tk.contract}?a=${addr}` }; }) }; }
    WATCH.tokens.push({ base: b, contract: tk.contract, evaluated_20261130: ok, c_20261130: ok ? tk.cDay[dd] : null, liquidity_pct: pctOf(tk, DAYN), AGG_pct: ok ? { W30: r8(100 * tk.aggSh[0][dd]), W60: r8(100 * tk.aggSh[1][dd]) } : null, EXF_pct: ok ? { W30: r8(100 * tk.exfSh[0][dd]), W60: r8(100 * tk.exfSh[1][dd]) } : null, variants: x.variants, accumulating_on_20261130: acc });
  }
}
amb('Watchlist: NE / accumulating addresses are reported for the state at 2026-11-30 per (W, tier); a token is listed if any test or reference variant has an episode whose last SIG day is in [2026-10-31, 2026-11-30] (SIG on 2026-11-30 included).');

// ---------------------------------------------------------------- outputs
meta.run_time = { started: new Date(T_START).toISOString(), seconds: Math.round((Date.now() - T_START) / 1000) };
meta.ambiguities = ambiguities;
const eventsJson = {
  meta,
  variants: RES.map((r) => ({ kind: r.V.kind, v: r.V.v, id: r.V.id, u: r.u, base_rates: r.baseRates, events: r.recs.map((R0) => { const dd = R0.ev.d - DAY0; const wt = r.V.w * 2 + r.V.ta; return { q: R0.ev.q, base: R0.tk.base, d: R0.ev.d, d_iso: isoDay(R0.ev.d), e: R0.ev.e, instrument: R0.inst, P0: R0.oc.P0, NE: r.V.strict ? R0.tk.NEs[wt][dd] : R0.tk.NE[wt][dd], AGG: r8(100 * R0.tk.aggSh[r.V.w][dd]), EXF: r8(100 * R0.tk.exfSh[r.V.w][dd]), period: R0.period, half: R0.half, price_context: R0.pc }; }) })),
};
fs.writeFileSync(path.join(ANA, 'events_B.json'), JSON.stringify(eventsJson));
fs.writeFileSync(path.join(ANA, 'results_B.json'), JSON.stringify(RESULTS, null, 1));
fs.writeFileSync(path.join(ANA, 'null_B.json'), JSON.stringify({ plan: PLAN, builder: 'B', variants: NULLRES.map(({ _p, ...x }) => x) }));
fs.writeFileSync(path.join(ANA, 'portfolio_B.json'), JSON.stringify(PORT, null, 1));
fs.writeFileSync(path.join(ANA, 'watch_B.json'), JSON.stringify(WATCH, null, 1));
fs.writeFileSync(path.join(OUTB, 'events_B.csv.gz'), zlib.gzipSync(csvEvents.join('\n') + '\n'));
fs.writeFileSync(path.join(OUTB, 'positions_B.csv.gz'), zlib.gzipSync(posLines.join('\n') + '\n'));
{
  const sl = [];
  for (const V of ALLV) { const gi = ALLV.indexOf(V); for (const tk of TK) for (let dd = 0; dd < ND; dd++) if (tk.sig[gi][dd] && tk.evalMask[dd]) { const wt = V.w * 2 + V.ta; sl.push({ k: V.kind, id: V.id, b: tk.base, d: DAY0 + dd, s: `${V.kind},${V.id},${tk.base},${DAY0 + dd},${V.strict ? tk.NEs[wt][dd] : tk.NE[wt][dd]},${r8(100 * tk.aggSh[V.w][dd])},${r8(100 * tk.exfSh[V.w][dd])},${tk.cDay[dd]}` }); } }
  sl.sort((a, b) => cmpStr(a.k, b.k) || cmpStr(a.id, b.id) || cmpStr(a.b, b.b) || (a.d - b.d));
  fs.writeFileSync(path.join(OUTB, 'signals_B.csv.gz'), zlib.gzipSync('kind,id,base,day,NE,agg_pct,exf_pct,c\n' + sl.map((x) => x.s).join('\n') + '\n'));
}
{
  const gz = zlib.createGzip(); const ws = fs.createWriteStream(path.join(OUTB, 'acc_B.csv.gz')); gz.pipe(ws);
  gz.write('W,tier,base,day,address,entity,NQ_raw,BM_raw,buy_days,L_raw,cs_raw\n');
  for (let wt = 0; wt < 4; wt++) { let chunk = []; for (const l of accLines[wt]) { chunk.push(l); if (chunk.length >= 50000) { gz.write(chunk.join('\n') + '\n'); chunk = []; } } if (chunk.length) gz.write(chunk.join('\n') + '\n'); }
  gz.end();
  ws.on('finish', () => log('acc_B written; done. PASS:', JSON.stringify(RESULTS.pass), 'BH k*', kStar, 'T*', isoDay(TSTAR)));
}
