#!/usr/bin/env node
'use strict';
// wb_B.js - blind builder B for PREREGISTRATION_WHALE_ACCUM_2.md (written from the plan text, v1 plan and v1 wa_B.js lineage only).
// Usage (from research/csi/tradingview):
//   node --max-old-space-size=40000 analysis/whale_accum2/wb_B.js --stage=U|main
// Plain Node v24, no npm packages, no network. Deterministic (only the plan's seeds). Never places orders.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const T_START = Date.now();
const PLAN = 'PREREGISTRATION_WHALE_ACCUM_2.md';
const argv = process.argv.slice(2);
const STAGE = (argv.find((a) => a.startsWith('--stage=')) || '--stage=main').split('=')[1];
const ROOT = path.resolve(__dirname, '..', '..');
const BIG = path.join(ROOT, 'exports', 'big');
const ANA = path.join(ROOT, 'analysis', 'whale_accum2');
const WA = path.join(BIG, 'whale_accum');
const WA2 = path.join(BIG, 'whale_accum2');
const AB = path.join(BIG, 'alt_base');
const OUTB = path.join(WA2, 'out');
fs.mkdirSync(OUTB, { recursive: true });
const TESTOUT = (argv.find((a) => a.startsWith('--test-out=')) || '').slice(11) || null; // provisional / test runs write here instead
const ANA_O = TESTOUT || ANA, OUT_O = TESTOUT || OUTB;
if (TESTOUT) fs.mkdirSync(TESTOUT, { recursive: true });
const LOGF = path.join(OUT_O, `wb_B_${STAGE}.log`);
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
const K2C = (1 - COST) * (1 - COST);
const ZERO = '0x0000000000000000000000000000000000000000';
const DEAD = '0x000000000000000000000000000000000000dead';
const ONE = '0x0000000000000000000000000000000000000001';
const BORN_TS = 1641081600;
const INF = 0x3fffffff;
const WS = [30, 60];
const TIERS = [{ id: 'S', p: 0.001, U: 100000 }, { id: 'L', p: 0.0025, U: 250000 }];
const KDAYS = { 30: 4, 60: 6 };
const HOLD = 30;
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
function readJsonHashed(abs, key) {
  const buf = fs.readFileSync(abs);
  meta.inputs[key] = { path: path.relative(ROOT, abs).replace(/\\/g, '/'), bytes: buf.length, sha256: sha(buf) };
  return JSON.parse(buf.toString('utf8'));
}
function hashFile(abs, key) { const buf = fs.readFileSync(abs); meta.inputs[key] = { path: path.relative(ROOT, abs).replace(/\\/g, '/'), bytes: buf.length, sha256: sha(buf) }; return buf; }
const universe = readJsonHashed(path.join(WA, 'universe.json'), 'universe');
const summary = readJsonHashed(path.join(WA2, 'inputs', 'summary.json'), 'summary');
const knownJ = readJsonHashed(path.join(WA2, 'labels', 'known_addresses.json'), 'known_addresses_v2');
const lpPools = readJsonHashed(path.join(WA2, 'labels', 'lp_pools.json'), 'lp_pools_v2');
const liqRank = readJsonHashed(path.join(WA, 'liquidity_rank.json'), 'liquidity_rank');
const manifest = readJsonHashed(path.join(AB, 'manifest.json'), 'alt_base_manifest');
const flagsBuf = hashFile(path.join(WA2, 'labels', 'address_flags.csv.gz'), 'address_flags_v2');

// token universe T2
const uniByContract = new Map(universe.tokens.filter((t) => t.contract).map((t) => [t.contract.toLowerCase(), t]));
const TOK = summary.tokens.map((s) => ({ base: s.base, contract: s.contract.toLowerCase(), file: s.file, sum: s, u: uniByContract.get(s.contract.toLowerCase()) })).sort((a, b) => cmpStr(a.base, b.base));
for (const t of TOK) if (!t.u || t.u.base !== t.base || !t.u.include) throw new Error('universe join failed ' + t.base);
const BASES = TOK.map((t) => t.base);
let NT = BASES.length;
if (NT !== 255) log('WARNING: T2 size', NT);
const NEW_LIST = 'ACX AGIX ALICE ALT AMP ANKR API3 APR ARKM ATA AXS BADGER BAL BAND BARD BASED BAT BEAMX BIGTIME BILL BIO BLUR BREV BSB CELR CFG CHR CHZ CLV COTI COW CTSI DEGO DENT DODO DUSK EDEN EDGE ELF ERA ESP EUL FF FIS FRONT G GWEI H HEMI HFT HOT HYPER ICNT ID IDEX IMX INJ INX IOTX JASMY KEEP KERNEL KNC KP3R LINEA LIT LPT LQTY LUMIA MAGIC MANA MAV MC MKR MOCA MORPHO MOVE NEIRO NEWT NIL NKN NOM OBOL OMG OPEN OPN ORDER PEOPLE PERL PHA PIXEL POWER POWR PROM PROMPT PROVE PTB PYR Q RAD RAMP RAVE RE RED REN RESOLV REZ RIVER RLC ROBO RSR SAHARA SENT SIGN SKY SNX SOPH SPELL SPK SSV STG STO STORJ STRK SUPER SWELL SXT SYRUP TLM TOWNS TRB TRIA TURBO TURTLE UNFI USUAL VIRTUAL WAXP WLD XAN YB YFII YGG ZAMA ZBT ZETA ZKC ZKP ZRO ZRX'.split(' ');
const OLD_LIST = 'A2Z ACH ADX AERGO AEVO AGLD ALCX ANIME ARPA ATH AUCTION AUDIO AVA AZTEC BANANA BDXN BEL BICO BIFI BNT COMP CREAM CVC CVP CVX CYBER DEXE DF DIA DNT ENSO F FARM FHE FLUID FORTH FRAX FTT GHST GLM GNO GTC HEI HIFI ILV IN IQ JCT KITE LA LOKA LRC LSK MASK MAVIA MDT METIS MFT MLN NAORIS NEXO NMR OCEAN OGN OL ON OOKI ORBS ORN OXT PDA PERP PIEVERSE PLUME POLS POND PORTAL PUFFER PUNDIX QKC RARE REP REQ RPL SAFE SHELL SKATE SKL SNT SUSHI SYN T TAIKO TOKEN TORN TREE TRIBE UB UMA UXLINK VGX WNXM WOO XCN YFI'.split(' ');
const NEWSET = new Set(NEW_LIST), OLDSET = new Set(OLD_LIST);
{
  const okSplit = NEW_LIST.length === 150 && OLD_LIST.length === 105 && BASES.every((b) => NEWSET.has(b) !== OLDSET.has(b));
  if (!okSplit) throw new Error('OLD/NEW split does not partition T2');
}
const oldnewOf = (b) => (NEWSET.has(b) ? 'NEW' : 'OLD');

// halves (1.6)
const halfShuf = BASES.slice(); shuffle(halfShuf, mulberry32(20261205));
const K1 = halfShuf.slice(0, 128), K2L = halfShuf.slice(128);
const halfOf = new Map(); K1.forEach((b) => halfOf.set(b, 'K1')); K2L.forEach((b) => halfOf.set(b, 'K2'));
const TOK_ALL = TOK.slice();
const ONLY = (argv.find((a) => a.startsWith('--only=')) || '').slice(7); // test runs only (never for the preregistered run)
if (ONLY) { const keep = new Set(ONLY.split(',')); for (let i = TOK.length - 1; i >= 0; i--) if (!keep.has(TOK[i].base)) TOK.splice(i, 1); NT = TOK.length; if (!TESTOUT) throw new Error('--only requires --test-out'); }

// labels (2.1 with v2 labels)
const known = new Map(Object.entries(knownJ.addresses).map(([a, v]) => [a.toLowerCase(), v.category]));
const KNOWN_EXCL_CATS = new Set(['fund', 'public figure / politically connected']);
const KNOWN_MKT_CATS = new Set(['exchange', 'dex', 'market maker']);
const POOL = new Set(); for (const arr of Object.values(lpPools)) for (const p of arr) POOL.add(p.pool.toLowerCase());
const SINK = new Set(), MULTI = new Set();
{
  const lines = zlib.gunzipSync(flagsBuf).toString('latin1').split('\n');
  const h = lines[0].trim().split(','); const iA = h.indexOf('address'), iS = h.indexOf('candidate_exchange_sink'), iM = h.indexOf('top_receiver_tokens');
  if (iA < 0 || iS < 0 || iM < 0) throw new Error('address_flags header');
  for (let i = 1; i < lines.length; i++) { const L = lines[i]; if (!L) continue; const f = L.split(','); if (Number(f[iS]) === 1) SINK.add(f[iA].trim().toLowerCase()); if (Number(f[iM]) >= 10) MULTI.add(f[iA].trim().toLowerCase()); }
}
const isKnownExch = (a) => known.get(a) === 'exchange';
const isKnownDex = (a) => known.get(a) === 'dex';

// code kinds: union of v1 code_cache_wa.json, v2 code_cache.json, code_cache_wb.json (later overrides earlier)
const codeKind = new Map();
const CODE_FILES = [[path.join(WA, 'labels', 'code_cache_wa.json'), 'code_cache_wa_v1'], [path.join(WA2, 'labels', 'code_cache.json'), 'code_cache_v2'], [path.join(WA2, 'code_cache_wb.json'), 'code_cache_wb']];
let codeWbPresent = false;
for (const [p, key] of CODE_FILES) {
  if (!fs.existsSync(p)) { meta.inputs[key] = { path: path.relative(ROOT, p).replace(/\\/g, '/'), missing: true }; continue; }
  if (key === 'code_cache_wb') codeWbPresent = true;
  const j = readJsonHashed(p, key);
  for (const [a, v] of Object.entries(j)) codeKind.set(a.toLowerCase(), v.k);
}
const codeOkAddr = (a) => { const k = codeKind.get(a); return k === 'eoa' || k === 'eoa_7702_delegated'; };
log('labels: known', known.size, 'pools', POOL.size, 'sink', SINK.size, 'multi', MULTI.size, 'codeKinds', codeKind.size, 'code_cache_wb', codeWbPresent ? 'present' : 'MISSING');
amb('Code kind (2.1 rule 8): the three files are merged in the order v1 code_cache_wa.json, v2 code_cache.json, code_cache_wb.json, a later file replacing the entry of an earlier one; the v1 code_cache.json (exports/big/whale_accum/labels) is not one of the three files of section 1 and is not used.');

function perTokenLabels(tok) {
  const p = path.join(WA2, 'labels', 'per_token', tok.file + '.json.gz');
  const buf = fs.readFileSync(p);
  const j = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
  const FWD = new Set([...(j.forwardersToKnownExchange || []), ...(j.forwardersToCandidateSink || [])].map((a) => a.toLowerCase()));
  const MINTR = new Set((j.mintRecipients || []).filter((x) => x.shareOfMinted >= 0.001).map((x) => x.address.toLowerCase()));
  return { FWD, MINTR, hash: sha(buf) };
}

// ---------------------------------------------------------------- prices (as v1 / alt-base 1.2-1.3)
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
function instOf(P, d) { let i = okRow(P.spot, d); if (i >= 0) return { ser: P.spot, i }; i = okRow(P.perp, d); if (i >= 0) return { ser: P.perp, i }; return null; }
function instWatch(P, d) { if (P.spot && P.spot.rowOfDay[d] >= 0) return { ser: P.spot, i: P.spot.rowOfDay[d] }; if (P.perp && P.perp.rowOfDay[d] >= 0) return { ser: P.perp, i: P.perp.rowOfDay[d] }; return null; }
function loadPrices(tok) { return { spot: tok.u.spot ? loadSeries('spot', tok.u.spot.symbol) : null, perp: tok.u.perp && tok.u.perp.length ? loadSeries('perp', tok.u.perp[0].symbol) : null }; }

let BTC = null;
function loadBTC() {
  const { buf, h, rows } = parsePriceCsv(path.join(AB, 'spot1d', 'BTCUSDT.csv.gz'));
  const ix = (k) => h.indexOf(k);
  const o = new Float64Array(DAYN + 3).fill(NaN), c = new Float64Array(DAYN + 3).fill(NaN);
  let last = 0, n = 0;
  for (const r of rows) { const d = dayOfMs(Number(r[ix('ms')])); if (d <= DAYN + 2) { o[d] = Number(r[ix('open')]); c[d] = Number(r[ix('close')]); } last = d; n++; }
  return { o, c, last, n, hash: sha(buf) };
}

// outcomes from an entry row (v1 section 6), cached per series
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
    const net = K2C * R - 1 - FS;
    const netB = K2C * BTC.c[ser.day[exit]] / BTC.o[e] - 1;
    res.net[H] = net; res.x[H] = net - netB; res.exitRow[H] = exit; res.delistExit[H] = delistExit; res['FS' + H] = FS;
    if (H === 180) { let mx = -Infinity, mn = Infinity; for (let k = er; k <= exit; k++) { if (ser.c[k] > mx) mx = ser.c[k]; if (ser.c[k] < mn) mn = ser.c[k]; } res.hit2_180 = mx >= 2 * P0 ? 1 : 0; res.death180 = ((seg.end === 'delisted' && dayB < xH) || mn <= 0.2 * P0) ? 1 : 0; }
  }
  if (res.x[180] === null) { res.hit2_180 = null; res.death180 = null; }
  res.stressed90 = res.net[90] === null ? null : (res.delistExit[90] ? -1 - res.FS90 : res.net[90]);
  ser.oc.set(er, res);
  return res;
}
amb('stressed90 in events_B.csv.gz is the stressed net return in USD (not excess vs BTC): -1 - FS when the 90-day exit is the delisting exit, else net90 (as v1 builder B).');

// ---------------------------------------------------------------- log parsing
const DIG = /^[0-9]+$/;
function parseLogs(tok) {
  const gz = fs.readFileSync(path.join(WA, 'logs', tok.file + '.csv.gz'));
  const buf = zlib.gunzipSync(gz);
  const len = buf.length;
  let nl = 0; for (let p = buf.indexOf(10); p >= 0; p = buf.indexOf(10, p + 1)) nl++;
  const hdrEnd = buf.indexOf(10);
  const header = buf.latin1Slice(0, hdrEnd).trim();
  if (header !== 'block,ts,logIndex,tx,from,to,amount') throw new Error('bad header ' + tok.file);
  const cap = nl + 1;
  const day = new Int32Array(cap), from = new Int32Array(cap), to = new Int32Array(cap); const amt = new Array(cap);
  const addrs = []; const idMap = new Map();
  const intern = (s) => { let id = idMap.get(s); if (id === undefined) { id = addrs.length; addrs.push(s); idMap.set(s, id); } return id; };
  const st = { rawRows: 0, byYear: {}, ascViol: 0, dup: 0, decTs: 0, nonInt: 0, zeroAmt: 0, self: 0, zeroAndSelf: 0, used: 0, firstTs: null, firstFrom: null, lastTs: null, outsideWindow: 0 };
  const YB = [[2022, 18993], [2023, 19358], [2024, 19723], [2025, 20089], [2026, 20454], [2027, 20819]];
  let pb = -1, pl = -1, pts = -1, n = 0; let p = hdrEnd + 1;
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
    if (ts < pts) st.decTs++;
    pb = block; pl = li; pts = ts;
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

// supply pass (v1 1.5 / 3)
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

// ---------------------------------------------------------------- per-token core (parse, supply, hubs, rules 1-7, U2_Y)
const integ = { files: 0, rows: 0, byYear: {}, ascViol: 0, dup: 0, decTs: 0, nonInt: 0, zeroAmt: 0, self: 0, zeroAndSelf: 0, rowsUsed: 0, outsideWindow: 0, rowsOld: 0, rowsNew: 0, born: [], bornNew: 0, bornFirstRowMint: 0, bornFirstRowNotMint: [], bornAddrMNeg: 0, bornAddrMNegByToken: {}, selfIssuers: [], failDaysZeroOnlyByToken: {}, failDaysFinalByToken: {}, failDaysFinalTotal: 0, firstDay: {} };
const lookahead = { byRule: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }, uniqueAddrByLowestRuleOverTokens: {} };
const laUnique = new Map();
const U2_ALL = new Set(); const U2_perToken = {}; const HB_ALL = new Set();
const logHashes = [];
const coreMeta = {}; // base -> {selfIssuer, born, firstDay}

function tokenCore(tok, opts) {
  const base = tok.base; const contract = tok.contract;
  const R = parseLogs(tok);
  const s = R.st;
  if (opts.integrity) {
    logHashes.push([base, tok.file + '.csv.gz', R.gzHash]);
    integ.files++; integ.rows += s.rawRows; for (const [y, c] of Object.entries(s.byYear)) integ.byYear[y] = (integ.byYear[y] || 0) + c;
    integ.ascViol += s.ascViol; integ.dup += s.dup; integ.decTs += s.decTs; integ.nonInt += s.nonInt; integ.zeroAmt += s.zeroAmt; integ.self += s.self; integ.zeroAndSelf += s.zeroAndSelf; integ.rowsUsed += s.used; integ.outsideWindow += s.outsideWindow;
    if (NEWSET.has(base)) integ.rowsNew += s.rawRows; else integ.rowsOld += s.rawRows;
  }
  const firstDay = Math.floor(s.firstTs / 86400);
  const born = s.firstTs >= BORN_TS;
  if (opts.integrity) { integ.firstDay[base] = firstDay; if (born) { integ.born.push(base); if (NEWSET.has(base)) integ.bornNew++; if (s.firstFrom === ZERO) integ.bornFirstRowMint++; else integ.bornFirstRowNotMint.push(base); } }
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
  let selfIssuer = false;
  if (failZeroOnly > 0) { selfIssuer = true; isSrc = mkSrc(true); sp = passSupply(R, isSrc, [deadId, oneId]); sa = supplyArrays(sp); }
  if (opts.integrity) {
    integ.failDaysZeroOnlyByToken[base] = failZeroOnly;
    if (selfIssuer) integ.selfIssuers.push(base);
    if (born) { integ.bornAddrMNeg += sp.mNeg; if (sp.mNeg) integ.bornAddrMNegByToken[base] = sp.mNeg; }
    integ.failDaysFinalByToken[base] = sa.fail; integ.failDaysFinalTotal += sa.fail;
  }
  coreMeta[base] = { selfIssuer, born, firstDay };
  const CS = new Array(ND); for (let dd = 0; dd < ND; dd++) CS[dd] = sa.S[dd] - sp.Lw[0][dd] - sp.Lw[1][dd];
  const CSnum = new Float64Array(ND); for (let dd = 0; dd < ND; dd++) CSnum[dd] = Number(CS[dd]);
  // per-token hubs (2.2): mint sources are never hubs
  const cnt = new Int32Array(nA); const hubFrom = new Int32Array(nA).fill(INF);
  for (let r = 0; r < R.n; r++) { const f = R.from[r], t = R.to[r]; if (++cnt[f] === 1000) hubFrom[f] = R.day[r]; if (++cnt[t] === 1000) hubFrom[t] = R.day[r]; }
  for (let i = 0; i < nA; i++) if (isSrc[i]) hubFrom[i] = INF;
  // exclusion rules 1-7 (v2 labels)
  const PL = perTokenLabels(tok);
  const exclRule = new Uint8Array(nA);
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
  // stage 0a U2_Y (exact run method)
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
  const Uids = [];
  for (let x = 0; x < nA; x++) {
    if (!qual[x]) continue;
    const rule = exclRule[x];
    if (rule) {
      if (opts.integrity) { lookahead.byRule[rule]++; const a = R.addrs[x]; const prev = laUnique.get(a); if (prev === undefined || rule < prev) laUnique.set(a, rule); }
      continue;
    }
    Uids.push(x);
  }
  Uids.sort((a, b) => cmpStr(R.addrs[a], R.addrs[b]));
  if (opts.integrity) {
    U2_perToken[base] = Uids.length; for (const x of Uids) U2_ALL.add(R.addrs[x]);
    for (let i = 0; i < nA; i++) if (hubFrom[i] < INF) HB_ALL.add(R.addrs[i]);
  }
  return { base, contract, R, born, firstDay, selfIssuer, isSrc, CS, CSnum, S: sa.S, SL: sa.SL, hubFrom, exclRule, PL, Uids, zeroId, cId };
}
amb('HB (2.9) and per-token hubs never include a mint source (ZERO; a self-issuer\'s own contract in its own token), as v1 1.5/2.2; rows with amount 0 or from = to are ignored everywhere.');

// first-funder scan (2.8): for each receiver, the first valid row (file order) with to = x
function firstFunders(core) {
  const { R } = core; const nA = R.addrs.length;
  const ffRow = new Int32Array(nA).fill(-1);
  for (let r = 0; r < R.n; r++) { const t = R.to[r]; if (ffRow[t] < 0) ffRow[t] = r; }
  return ffRow;
}

// ================================================================= STAGE U
if (STAGE === 'U') {
  const tokIsSrc = {};
  const U2funders = new Map(); // funder -> Set of x
  const cores = [];
  for (const tok of TOK) {
    const c = tokenCore(tok, { integrity: true });
    log(`U ${c.base} rows=${c.R.st.rawRows} addrs=${c.R.addrs.length} U2=${c.Uids.length}${c.selfIssuer ? ' SELF-ISSUER' : ''}`);
  }
  const U2list = [...U2_ALL].sort(cmpStr);
  // FUN: second pass for first funders of U2 addresses
  for (const tok of TOK) {
    const c = tokenCore(tok, { integrity: false });
    const ffRow = firstFunders(c);
    const { R } = c;
    for (let x = 0; x < R.addrs.length; x++) {
      const r = ffRow[x]; if (r < 0) continue;
      const xa = R.addrs[x]; if (!U2_ALL.has(xa)) continue;
      const f = R.from[r];
      if (c.isSrc[f]) continue; // ZERO or the self-issuer's own contract (mint source of Z)
      if (R.addrs[f] === ZERO) continue;
      if (c.exclRule[f]) continue;
      const fa = R.addrs[f];
      let set = U2funders.get(fa); if (!set) { set = new Set(); U2funders.set(fa, set); } set.add(xa);
    }
    log(`FUN pass ${c.base}`);
  }
  const FUNlist = [...U2funders.entries()].filter(([, s]) => s.size >= 2).map(([f]) => f).sort(cmpStr);
  const HBlist = [...HB_ALL].sort(cmpStr);
  const hashList = (l) => ({ count: l.length, sha256: sha(Buffer.from(l.join('\n'), 'utf8')) });
  const inExisting = (a) => codeKind.has(a);
  const query = new Set(); for (const l of [U2list, HBlist, FUNlist]) for (const a of l) if (!inExisting(a)) query.add(a);
  for (const [a, r] of laUnique) lookahead.uniqueAddrByLowestRuleOverTokens[r] = (lookahead.uniqueAddrByLowestRuleOverTokens[r] || 0) + 1;
  const out = { builder: 'B', U2: hashList(U2list), HB: hashList(HBlist), FUN: hashList(FUNlist), perToken: U2_perToken, stage0b_query_not_in_code_files: query.size, code_cache_wb_present_at_stage_U: codeWbPresent, lookahead, run_seconds: Math.round((Date.now() - T_START) / 1000) };
  fs.writeFileSync(path.join(ANA, 'U2_B.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(OUTB, 'U2_B_U2.txt'), U2list.join('\n'));
  fs.writeFileSync(path.join(OUTB, 'U2_B_HB.txt'), HBlist.join('\n'));
  fs.writeFileSync(path.join(OUTB, 'U2_B_FUN.txt'), FUNlist.join('\n'));
  log('U2', U2list.length, out.U2.sha256, 'HB', HBlist.length, out.HB.sha256, 'FUN', FUNlist.length, out.FUN.sha256, 'query', query.size);
  process.exit(0);
}

// ================================================================= MAIN
if (!codeWbPresent) {
  if (!argv.includes('--allow-missing-0b')) { log('code_cache_wb.json (stage 0b) missing; refusing to run main (use --allow-missing-0b for a provisional run)'); process.exit(2); }
  meta.PROVISIONAL = 'stage 0b output code_cache_wb.json missing: addresses without a code kind are excluded by rule 8. NOT the preregistered run.';
}
BTC = loadBTC();
class Grow { constructor(T, n) { this.T = T; this.a = new T(n || (1 << 16)); this.n = 0; } push(v) { if (this.n === this.a.length) { const b = new this.T(this.a.length * 2); b.set(this.a); this.a = b; } this.a[this.n++] = v; } }

// U2 list from stage U
const U2_FILE = path.join(OUTB, 'U2_B_U2.txt');
const U2SET = new Set(fs.readFileSync(U2_FILE, 'utf8').split('\n').filter(Boolean));
// E = addresses with an allowed code kind (rule 8 pass); every whale, large holder, node or private funder is in E
const Eaddr = [...codeKind.entries()].filter(([a, k]) => (k === 'eoa' || k === 'eoa_7702_delegated') && a !== ZERO).map(([a]) => a).sort(cmpStr);
const NEg = Eaddr.length;
const Egid = new Map(Eaddr.map((a, i) => [a, i]));
const isU2E = new Uint8Array(NEg); for (let i = 0; i < NEg; i++) if (U2SET.has(Eaddr[i])) isU2E[i] = 1;
log('E addresses', NEg, 'U2 (stage U)', U2SET.size);
const pairKey = (a, b) => (a < b ? a * 2097152 + b : b * 2097152 + a);
if (NEg >= 2097152) throw new Error('too many E addresses for pair key');

// ---------------------------------------------------------------- MAIN PASS 1 (cross-token: GT, GC, SIN/SOX, first funders, L1 rows)
const ub = new Int32Array(NEg).fill(INF); // running upper bound of GHUB day
const gtG = new Grow(Int32Array), gtD = new Grow(Int32Array), gtC = new Grow(Int32Array);
const gcG = new Grow(Int32Array), gcY = new Grow(Int32Array), gcD = new Grow(Int32Array);
const yIntern = new Map();
const ssG = new Grow(Int32Array), ssT = new Grow(Int32Array), ssD = new Grow(Int32Array), ssI = new Grow(Float64Array), ssO = new Grow(Float64Array);
const ffRecs = []; // {x gid, ti, f addr, fgid, t0, privStatic}
const link12 = new Map(); // pairKey -> earliest day (L1 rows, L1 first funding, L2)
const setLink = (k, d) => { const p = link12.get(k); if (p === undefined || d < p) link12.set(k, d); };
let l1RowPairs = 0;
const tokCoreInfo = []; // per ti: {firstDay, born, selfIssuer}
for (let ti = 0; ti < NT; ti++) {
  const tok = TOK[ti];
  const core = tokenCore(tok, { integrity: true });
  const { R, CS, CSnum, hubFrom, exclRule, isSrc, PL } = core;
  tokCoreInfo.push({ firstDay: core.firstDay, born: core.born, selfIssuer: core.selfIssuer });
  const nA = R.addrs.length;
  const g = new Int32Array(nA).fill(-1); for (let i = 0; i < nA; i++) { const v = Egid.get(R.addrs[i]); if (v !== undefined) g[i] = v; }
  const exc = new Uint8Array(nA); for (let i = 0; i < nA; i++) { if (isSrc[i]) continue; const a = R.addrs[i]; if (isKnownExch(a) || SINK.has(a) || PL.FWD.has(a)) exc[i] = 1; }
  const locCnt = new Int32Array(nA), gtLast = new Int32Array(nA).fill(-1), gtPend = new Int32Array(nA);
  const gcSets = new Map();
  const ssLast = new Int32Array(nA).fill(-1), ssSin = new Float64Array(nA), ssSox = new Float64Array(nA);
  const zeroId = core.zeroId;
  const flushGT = (x) => { gtG.push(g[x]); gtD.push(gtLast[x]); gtC.push(gtPend[x]); };
  const flushSS = (x) => { ssG.push(g[x]); ssT.push(ti); ssD.push(ssLast[x]); ssI.push(ssSin[x]); ssO.push(ssSox[x]); };
  const sideGT = (x, y, d) => {
    const gid = g[x]; if (gid < 0 || d > ub[gid]) return;
    if (gtLast[x] !== d) { if (gtLast[x] >= 0) flushGT(x); gtLast[x] = d; gtPend[x] = 0; }
    gtPend[x]++; locCnt[x]++;
    if (locCnt[x] > 1000 && d < ub[gid]) ub[gid] = d;
    if (y !== zeroId) {
      let s = gcSets.get(x); if (!s) { s = new Set(); gcSets.set(x, s); }
      if (s.size < 101 && !s.has(y)) {
        s.add(y); const ya = R.addrs[y]; let yi = yIntern.get(ya); if (yi === undefined) { yi = yIntern.size; yIntern.set(ya, yi); }
        gcG.push(gid); gcY.push(yi); gcD.push(d);
        if (s.size === 101 && d < ub[gid]) ub[gid] = d;
      }
    }
  };
  for (let r = 0; r < R.n; r++) {
    const d = R.day[r], dd = d - DAY0, f = R.from[r], t = R.to[r], a = R.amt[r];
    sideGT(f, t, d); sideGT(t, f, d);
    if (CS[dd] > 0n) {
      const s = Number(a) / CSnum[dd];
      const gt = g[t];
      if (gt >= 0 && d <= ub[gt]) { if (ssLast[t] !== d) { if (ssLast[t] >= 0) flushSS(t); ssLast[t] = d; } ssSin[t] += s; }
      const gf = g[f];
      if (gf >= 0 && exc[t] && d <= ub[gf]) { if (ssLast[f] !== d) { if (ssLast[f] >= 0) flushSS(f); ssLast[f] = d; } ssSox[f] += s; }
      if (gf >= 0 && gt >= 0 && isU2E[gf] && isU2E[gt] && s >= 0.0002) { setLink(pairKey(gf, gt), d); l1RowPairs++; }
    }
  }
  for (let x = 0; x < nA; x++) { if (gtLast[x] >= 0) flushGT(x); if (ssLast[x] >= 0) flushSS(x); }
  // first funders of U2 ∩ E receivers
  const ffRow = firstFunders(core);
  for (let x = 0; x < nA; x++) {
    const gx = g[x]; if (gx < 0 || !isU2E[gx]) continue; const r = ffRow[x]; if (r < 0) continue;
    const f = R.from[r]; const t0 = R.day[r];
    const privStatic = !isSrc[f] && exclRule[f] === 0 && hubFrom[f] > t0;
    const fgid = g[f];
    ffRecs.push({ x: gx, ti, f: R.addrs[f], fgid, t0, privStatic });
    if (fgid >= 0 && isU2E[fgid] && fgid !== gx) setLink(pairKey(fgid, gx), t0);
  }
  log(`pass1 ${tok.base} rows=${R.st.rawRows} gt=${gtG.n} gc=${gcG.n} ss=${ssG.n} ff=${ffRecs.length} links=${link12.size} heap=${Math.round(process.memoryUsage().heapUsed / 1e6)}MB`);
}
amb('L1 (4.4): a direct row counts when both ends are stage-0a U2 addresses with an allowed code kind (only such addresses can be nodes); its share uses CS of the row\'s own token on the row\'s day; the first-funding part of L1 counts any amount and any token, earliest first-funding day.');
// U2 check vs stage U
const U2list = [...U2_ALL].sort(cmpStr);
const U2check = { count: U2list.length, sha256: sha(Buffer.from(U2list.join('\n'), 'utf8')) };
{ const prev = JSON.parse(fs.readFileSync(path.join(ANA, 'U2_B.json'), 'utf8')); U2check.matches_U2_B_json = prev.U2.count === U2check.count && prev.U2.sha256 === U2check.sha256; if (!U2check.matches_U2_B_json && !ONLY) throw new Error('U2 differs from stage U'); }

// ---------------------------------------------------------------- post pass 1: GHUB day, GT/GC series, PT_all step function, private funders, L2
function groupBy(G, n) { // counting sort indices by gid, preserving insertion order
  const cnt = new Int32Array(NEg + 1); for (let i = 0; i < n; i++) cnt[G[i] + 1]++;
  for (let i = 0; i < NEg; i++) cnt[i + 1] += cnt[i];
  const pos = cnt.slice(0, NEg); const ord = new Int32Array(n); for (let i = 0; i < n; i++) ord[pos[G[i]]++] = i;
  return { start: cnt, ord };
}
const gh = new Int32Array(NEg).fill(INF);
const gtSer = new Array(NEg).fill(null), gcSer = new Array(NEg).fill(null);
{
  const { start, ord } = groupBy(gtG.a, gtG.n);
  for (let gid = 0; gid < NEg; gid++) {
    const s = start[gid], e = start[gid + 1]; if (s === e) continue;
    const idx = Array.from(ord.subarray(s, e)); idx.sort((p, q) => gtD.a[p] - gtD.a[q]);
    const days = [], cum = []; let c = 0; let cross = INF;
    for (const i of idx) { const d = gtD.a[i]; c += gtC.a[i]; if (days.length && days[days.length - 1] === d) cum[cum.length - 1] = c; else { days.push(d); cum.push(c); } }
    for (let j = 0; j < days.length; j++) if (cum[j] > 1000) { cross = days[j]; break; }
    gtSer[gid] = { days: Int32Array.from(days), cum: Int32Array.from(cum) };
    if (cross < gh[gid]) gh[gid] = cross;
  }
}
{
  const { start, ord } = groupBy(gcG.a, gcG.n);
  for (let gid = 0; gid < NEg; gid++) {
    const s = start[gid], e = start[gid + 1]; if (s === e) continue;
    const mn = new Map(); for (let j = s; j < e; j++) { const i = ord[j]; const y = gcY.a[i], d = gcD.a[i]; const p = mn.get(y); if (p === undefined || d < p) mn.set(y, d); }
    const ds = [...mn.values()].sort(cmpNum);
    const days = [], cum = []; for (let j = 0; j < ds.length; j++) { if (days.length && days[days.length - 1] === ds[j]) cum[cum.length - 1] = j + 1; else { days.push(ds[j]); cum.push(j + 1); } }
    gcSer[gid] = { days: Int32Array.from(days), cum: Int32Array.from(cum) };
    if (ds.length >= 101 && ds[100] < gh[gid]) gh[gid] = ds[100];
  }
}
{ let bad = 0; for (let i = 0; i < NEg; i++) if (gh[i] > ub[i]) bad++; if (bad) throw new Error('GHUB day above its running bound for ' + bad); }
const serAt = (ser, d) => { if (!ser) return 0; let lo = 0, hi = ser.days.length - 1, ans = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (ser.days[m] <= d) { ans = m; lo = m + 1; } else hi = m - 1; } return ans < 0 ? 0 : ser.cum[ans]; };
const GTat = (gid, d) => serAt(gtSer[gid], d), GCat = (gid, d) => serAt(gcSer[gid], d);
amb('GC (2.3) is computed exactly while it is <= 100: per token only the first 101 distinct counterparties of an address are kept (file order), which gives the exact cross-token count up to 100 and the exact day it first exceeds 100; GT/GC/SIN/SOX entries after a proven GHUB day are not kept (they cannot change any decision).');
// PT_all step function
const ptSer = new Array(NEg).fill(null);
{
  const { start, ord } = groupBy(ssG.a, ssG.n);
  for (let gid = 0; gid < NEg; gid++) {
    const s = start[gid], e = start[gid + 1]; if (s === e) continue;
    // entries are in token order, then day order within a token
    const toks = []; let cur = null;
    for (let j = s; j < e; j++) { const i = ord[j]; const t = ssT.a[i]; if (!cur || cur.t !== t) { cur = { t, d: [], si: [], so: [] }; toks.push(cur); } cur.d.push(ssD.a[i]); cur.si.push(ssI.a[i]); cur.so.push(ssO.a[i]); }
    const daySet = new Set(); for (const tk of toks) for (const d of tk.d) daySet.add(d);
    const days = [...daySet].sort(cmpNum);
    const ptr = toks.map(() => -1);
    const fail = new Uint8Array(days.length), SINa = new Float64Array(days.length), SOXa = new Float64Array(days.length);
    days.forEach((d, j) => {
      let SIN = 0, SOX = 0;
      for (let q = 0; q < toks.length; q++) { const tk = toks[q]; while (ptr[q] + 1 < tk.d.length && tk.d[ptr[q] + 1] <= d) ptr[q]++; if (ptr[q] >= 0) { SIN += tk.si[ptr[q]]; SOX += tk.so[ptr[q]]; } }
      SINa[j] = SIN; SOXa[j] = SOX; fail[j] = (SIN > 0 && SOX >= 0.5 * SIN) ? 1 : 0;
    });
    ptSer[gid] = { days: Int32Array.from(days), fail, SIN: SINa, SOX: SOXa };
  }
}
const ptIdx = (gid, d) => { const p = ptSer[gid]; if (!p) return -1; let lo = 0, hi = p.days.length - 1, ans = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (p.days[m] <= d) { ans = m; lo = m + 1; } else hi = m - 1; } return ans; };
amb('PT_all (2.5): per token the shares are summed in file order (cumulative per address per day); at day d the per-token cumulative values are summed over tokens in ascending base order starting from 0; tokens without rows of the address add nothing.');
// private funders (2.8) and L2
let nPrivate = 0;
{
  const byF = new Map();
  for (const rec of ffRecs) {
    rec.private = rec.privStatic && rec.fgid >= 0 && !(gh[rec.fgid] <= rec.t0);
    if (!rec.private) continue; nPrivate++;
    let m = byF.get(rec.f); if (!m) { m = new Map(); byF.set(rec.f, m); }
    const p = m.get(rec.x); if (p === undefined || rec.t0 < p) m.set(rec.x, rec.t0);
  }
  for (const m of byF.values()) {
    const arr = [...m.entries()]; if (arr.length < 2) continue;
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) setLink(pairKey(arr[i][0], arr[j][0]), Math.max(arr[i][1], arr[j][1]));
  }
}
log(`post pass1: GHUB set ${gh.filter((x) => x < INF).length}, private FF ${nPrivate}/${ffRecs.length}, link12 pairs ${link12.size}, L1 qualifying rows ${l1RowPairs}`);
const link12Day = (ga, gb) => { const v = link12.get(pairKey(ga, gb)); return v === undefined ? INF : v; };
// free pass-1 buffers
gtG.a = gtD.a = gtC.a = gcG.a = gcY.a = gcD.a = ssG.a = ssT.a = ssD.a = ssI.a = ssO.a = null; yIntern.clear();

// ---------------------------------------------------------------- variants
// families P, D, C, E (16 each; P can pass), references M1 (8), LOOSE (16), NOHOLD (16), SM = strict market (16)
const FAMS = ['P', 'D', 'C', 'E'];
const vid = (w, ta, M, X) => `W${WS[w]}_${TIERS[ta].id}_M${M}_X${X}`;
const ALLV = [];
const FAMU = { P: 0, D: 20, C: 40, E: 60, LOOSE: 120, NOHOLD: 140, SM: 200 };
for (const fam of ['P', 'D', 'C', 'E', 'LOOSE', 'NOHOLD', 'SM']) for (let w = 0; w < 2; w++) for (let ta = 0; ta < 2; ta++) for (let mu = 0; mu < 2; mu++) for (let xi = 0; xi < 2; xi++) {
  const v = ((w * 2 + ta) * 2 + mu) * 2 + xi; ALLV.push({ fam, v, u: FAMU[fam] + v, w, ta, M: mu ? 3 : 2, X: xi, id: `${fam}_${vid(w, ta, mu ? 3 : 2, xi)}` });
}
for (let w = 0; w < 2; w++) for (let ta = 0; ta < 2; ta++) for (let xi = 0; xi < 2; xi++) { const rho = (w * 2 + ta) * 2 + xi; ALLV.push({ fam: 'M1', v: rho, u: 100 + rho, w, ta, M: 1, X: xi, id: `P_${vid(w, ta, 1, xi)}` }); }
ALLV.forEach((V, gi) => { V.gi = gi; V.confirmed = !(V.fam === 'LOOSE' || V.fam === 'NOHOLD'); });
const NV = ALLV.length;
amb('Reference ids: M1 = P_W.._.._M1_X. (as plan 4.7); LOOSE_, NOHOLD_ and SM_ (strict market) prefixes for the other references; family column values P, D, C, E, M1, LOOSE, NOHOLD, SM.');

// ---------------------------------------------------------------- MAIN PASS 2 (per token)
const TK = [];
const accOut = zlib.createGzip(); const accWS = fs.createWriteStream(path.join(OUT_O, 'acc_B.csv.gz')); accOut.pipe(accWS);
accOut.write('W,tier,base,d,address,family,NQ_raw,BM_raw,buy_days,L_raw,cs_raw,GT,GC,conf,conf_fail,owner_P,owner_D,owner_C\n');
const priceInteg = { both: 0, spotOnly: 0, perpOnly: 0, none: 0, perpMultNot1: 0, multiPerp: 0, contractAfterBinance30d: [], lt548: [], fundingNaN: 0, spotSegments: 0, perpSegments: 0 };
const gstats = { accRecords: [0, 0, 0, 0], confRecords: [0, 0, 0, 0], confFail: [0, 1, 2, 3].map(() => ({ 1: 0, 2: 0, 3: 0, 4: 0 })), looseRecords: [0, 0, 0, 0], removedVsLoose: [0, 1, 2, 3].map(() => ({ GHUB: 0, PT_Y: 0, PT_all: 0, CAP: 0 })), removedAddrVsLoose: [0, 1, 2, 3].map(() => ({ GHUB: new Set(), PT_Y: new Set(), PT_all: new Set(), CAP: new Set() })), removedAddrOnlyVsLoose: [0, 1, 2, 3].map(() => ({ GHUB: new Set(), PT_Y: new Set(), PT_all: new Set(), CAP: new Set() })), familyRecords: [0, 1, 2, 3].map(() => ({ DEX: 0, CEX: 0 })), confFamily: [0, 1, 2, 3].map(() => ({ DEX: 0, CEX: 0 })), smAcc: [0, 0, 0, 0], smConf: [0, 0, 0, 0] };
const PURITY = new Map(); // `${gi}|${base}|${c}` -> purity record
const SEC = { OK: 0, HUB: 1, GHUB: 2, PTY: 3, PTALL: 4, CAP: 5 };
const SECNAME = { 2: 'GHUB', 3: 'PT_Y', 4: 'PT_all', 5: 'CAP' };

for (let ti = 0; ti < NT; ti++) {
  const tok = TOK[ti];
  const core = tokenCore(tok, { integrity: false });
  const { base, R, CS, CSnum, S, SL, hubFrom, isSrc, Uids, PL, exclRule } = core;
  const dec = tok.u.chain_check.decimals; const TEN = 10 ** dec;
  const P = loadPrices(tok);
  if (tok.u.perp && tok.u.perp.length > 1) priceInteg.multiPerp++;
  if (tok.u.perp) for (const pp of tok.u.perp) if (pp.mult !== 1) priceInteg.perpMultNot1++;
  if (priceInteg.perpMultNot1) throw new Error('perp mult != 1 in T2 (' + base + ')');
  if (P.spot && P.perp) priceInteg.both++; else if (P.spot) priceInteg.spotOnly++; else if (P.perp) priceInteg.perpOnly++; else priceInteg.none++;
  if (P.spot) { priceHashes.spot.push([base, P.spot.fname, P.spot.hash]); priceInteg.spotSegments += P.spot.segs.length; priceInteg.fundingNaN += P.spot.fundingNaN; }
  if (P.perp) { priceHashes.perp.push([base, P.perp.fname, P.perp.hash]); priceInteg.perpSegments += P.perp.segs.length; priceInteg.fundingNaN += P.perp.fundingNaN; }
  const rawFirst = Math.min(P.spot ? P.spot.rawFirstDay : INF, P.perp ? P.perp.rawFirstDay : INF);
  if (core.firstDay - Math.max(rawFirst, DAY0) > 30) priceInteg.contractAfterBinance30d.push(base);
  if (DAYN - Math.max(DAY0, core.firstDay) + 1 < 548) priceInteg.lt548.push(base);
  const aY = Math.max(DAY0, core.firstDay) + 90;
  const nA = R.addrs.length;
  const g = new Int32Array(nA).fill(-1); for (let i = 0; i < nA; i++) { const v = Egid.get(R.addrs[i]); if (v !== undefined) g[i] = v; }
  // static per-counterparty classes
  const mktStatic = new Uint8Array(nA), dexStatic = new Uint8Array(nA), exc = new Uint8Array(nA), cexSinkP = new Uint8Array(nA), codeContract = new Uint8Array(nA), exSinkL3 = new Uint8Array(nA), auditCls = new Uint8Array(nA);
  for (let i = 0; i < nA; i++) {
    if (isSrc[i]) continue; const a = R.addrs[i]; const cat = known.get(a);
    const kmkt = cat !== undefined && KNOWN_MKT_CATS.has(cat);
    if (kmkt || SINK.has(a) || PL.FWD.has(a) || POOL.has(a)) mktStatic[i] = 1;
    if (POOL.has(a) || cat === 'dex') dexStatic[i] = 1;
    if (cat === 'exchange' || SINK.has(a) || PL.FWD.has(a)) exc[i] = 1;
    if (cat === 'exchange' || SINK.has(a)) exSinkL3[i] = 1;
    // v1 audit class precedence (purity 10): mint, cex, dex, mm, sink, fwd, hub (dynamic), other
    if (a === ZERO || a === tok.contract) auditCls[i] = 1; else if (cat === 'exchange') auditCls[i] = 2; else if (cat === 'dex' || POOL.has(a)) auditCls[i] = 3; else if (cat === 'market maker') auditCls[i] = 4; else if (SINK.has(a)) auditCls[i] = 5; else if (PL.FWD.has(a)) auditCls[i] = 6;
    if (auditCls[i] === 2 || auditCls[i] === 5) cexSinkP[i] = 1;
    if (codeKind.get(a) === 'contract') codeContract[i] = 1;
  }
  // tracked addresses: U (= U2_Y with allowed code kind; full arrays) and O (other rule-1..8-passing addresses; light arrays)
  const uIdx = new Int32Array(nA).fill(-1), oIdx = new Int32Array(nA).fill(-1);
  const Uk = []; for (const x of Uids) if (g[x] >= 0) { uIdx[x] = Uk.length; Uk.push(x); }
  const Ok = []; for (let i = 0; i < nA; i++) if (uIdx[i] < 0 && !isSrc[i] && exclRule[i] === 0 && g[i] >= 0) { oIdx[i] = Ok.length; Ok.push(i); }
  const nU = Uk.length, nO = Ok.length;
  const mk = () => Array.from({ length: nU }, () => []);
  const eDay = mk(), eF = mk(), eM = mk(), eB = mk(), eBS = mk(), eGD = mk(), eGC = mk(), eIN = mk(), eOX = mk(), eIT = mk(), eICS = mk(), eIDH = mk(), eGDS = mk(), eGCS = mk(); // comparator fix r1: eGDS / eGCS = GD / GC with the strict market (no hub term)
  const cxD = mk(), cxS = mk(), cxA = mk(); // CEXSRC inflows per sender (sharedHotWallet)
  const Fu = new Array(nU).fill(0n), Mu = new Array(nU).fill(0n), INu = new Array(nU).fill(0n), OXu = new Array(nU).fill(0n);
  const ffU = new Array(nU).fill(null);
  const oDay = Array.from({ length: nO }, () => []), oF = Array.from({ length: nO }, () => []), oM = Array.from({ length: nO }, () => []), oIN = Array.from({ length: nO }, () => []), oOX = Array.from({ length: nO }, () => []);
  const Fo = new Array(nO).fill(0n), Mo = new Array(nO).fill(0n), INo = new Array(nO).fill(0n), OXo = new Array(nO).fill(0n);
  const Gd = new Array(ND); let G = 0n; let cur = 0;
  const looseLinks = new Map();
  const newDayU = (k, d) => { const L = eDay[k].length; if (L === 0 || eDay[k][L - 1] !== d) { eDay[k].push(d); eF[k].push(Fu[k]); eM[k].push(Mu[k]); eB[k].push(0n); eBS[k].push(0n); eGD[k].push(0n); eGC[k].push(0n); eIN[k].push(INu[k]); eOX[k].push(OXu[k]); eIT[k].push(0n); eICS[k].push(0n); eIDH[k].push(0n); eGDS[k].push(0n); eGCS[k].push(0n); return L; } return L - 1; };
  const newDayO = (o, d) => { const L = oDay[o].length; if (L === 0 || oDay[o][L - 1] !== d) { oDay[o].push(d); oF[o].push(Fo[o]); oM[o].push(Mo[o]); oIN[o].push(INo[o]); oOX[o].push(OXo[o]); return L; } return L - 1; };
  for (let r = 0; r < R.n; r++) {
    const d = R.day[r], dd = d - DAY0; while (cur < dd) { Gd[cur] = G; cur++; }
    const a = R.amt[r], f = R.from[r], t = R.to[r];
    const kf = uIdx[f], kt = uIdx[t];
    if (kf >= 0) {
      const j = newDayU(kf, d);
      const nf = Fu[kf] - a; Fu[kf] = nf; if (nf < Mu[kf]) Mu[kf] = nf; eF[kf][j] = nf; eM[kf][j] = Mu[kf];
      if (!isSrc[t]) { if (mktStatic[t]) { eB[kf][j] -= a; eBS[kf][j] -= a; } else if (hubFrom[t] <= d - 1) eB[kf][j] -= a; }
      if (exc[t]) { OXu[kf] += a; eOX[kf][j] = OXu[kf]; }
    }
    if (kt >= 0) {
      const j = newDayU(kt, d);
      const nt = Fu[kt] + a; Fu[kt] = nt; eF[kt][j] = nt; eM[kt][j] = Mu[kt];
      INu[kt] += a; eIN[kt][j] = INu[kt]; eIT[kt][j] += a;
      if (ffU[kt] === null) ffU[kt] = { f, t0: d, a };
      if (!isSrc[f]) {
        const hubPrev = hubFrom[f] <= d - 1;
        if (mktStatic[f]) { eB[kt][j] += a; eBS[kt][j] += a; if (dexStatic[f]) eGDS[kt][j] += a; else eGCS[kt][j] += a; } else if (hubPrev) eB[kt][j] += a;
        if (mktStatic[f] || hubPrev) {
          if (dexStatic[f] || (hubPrev && codeContract[f])) eGD[kt][j] += a;
          else { eGC[kt][j] += a; cxD[kt].push(d); cxS[kt].push(f); cxA[kt].push(a); }
        }
      }
      if (cexSinkP[f]) eICS[kt][j] += a;
      if (auditCls[f] === 3 || (auditCls[f] === 0 && hubFrom[f] <= d - 1)) eIDH[kt][j] += a;
    }
    const of = oIdx[f], ot = oIdx[t];
    if (of >= 0) { const j = newDayO(of, d); const nf = Fo[of] - a; Fo[of] = nf; if (nf < Mo[of]) Mo[of] = nf; oF[of][j] = nf; oM[of][j] = Mo[of]; if (exc[t]) { OXo[of] += a; oOX[of][j] = OXo[of]; } }
    if (ot >= 0) { const j = newDayO(ot, d); Fo[ot] += a; oF[ot][j] = Fo[ot]; oM[ot][j] = Mo[ot]; INo[ot] += a; oIN[ot][j] = INo[ot]; }
    if (exc[f]) G -= a; if (exc[t]) G += a;
    if (kf >= 0 && kt >= 0 && CS[dd] > 0n && Number(a) / CSnum[dd] >= 0.0002) { const key = kf < kt ? kf * 1048576 + kt : kt * 1048576 + kf; if (!looseLinks.has(key)) looseLinks.set(key, d); }
  }
  while (cur < ND) { Gd[cur] = G; cur++; }
  // per-U derived arrays
  const Lnum = [], Pb = [], PbS = [], PGD = [], PGC = [], PIT = [], PICS = [], PIDH = [], PGDS = [], PGCS = [], idxOf = [], SEc = [];
  const buildIdx = (days) => { const ix = new Int32Array(ND); let j = -1; for (let dd = 0; dd < ND; dd++) { while (j + 1 < days.length && days[j + 1] <= DAY0 + dd) j++; ix[dd] = j; } return ix; };
  const seCodes = (x, gid, ix, Fa, Ma, INa, OXa) => {
    const sc = new Uint8Array(ND); const p = ptSer[gid]; let pp = -1;
    for (let dd = 0; dd < ND; dd++) {
      const d = DAY0 + dd;
      if (p) while (pp + 1 < p.days.length && p.days[pp + 1] <= d) pp++;
      if (hubFrom[x] <= d) { sc[dd] = SEC.HUB; continue; }
      if (gh[gid] <= d) { sc[dd] = SEC.GHUB; continue; }
      const i = ix[dd];
      if (i >= 0) { const IN = INa[i]; if (IN > 0n && 2n * OXa[i] >= IN) { sc[dd] = SEC.PTY; continue; } }
      if (p && pp >= 0 && p.fail[pp]) { sc[dd] = SEC.PTALL; continue; }
      const L = i >= 0 ? Fa[i] - Ma[i] : 0n;
      if (Number(L) / CSnum[dd] > 0.05) { sc[dd] = SEC.CAP; continue; }
      sc[dd] = SEC.OK;
    }
    return sc;
  };
  for (let k = 0; k < nU; k++) {
    const n = eDay[k].length; const ln = new Float64Array(n);
    const pb = new Array(n), ps = new Array(n), pgd = new Array(n), pgc = new Array(n), pit = new Array(n), pics = new Array(n), pidh = new Array(n), pgds = new Array(n), pgcs = new Array(n);
    let s1 = 0n, s2 = 0n, s3 = 0n, s4 = 0n, s5 = 0n, s6 = 0n, s7 = 0n, s8 = 0n, s9 = 0n;
    for (let i = 0; i < n; i++) { ln[i] = Number(eF[k][i] - eM[k][i]); s1 += eB[k][i]; s2 += eBS[k][i]; s3 += eGD[k][i]; s4 += eGC[k][i]; s5 += eIT[k][i]; s6 += eICS[k][i]; s7 += eIDH[k][i]; s8 += eGDS[k][i]; s9 += eGCS[k][i]; pgds[i] = s8; pgcs[i] = s9; pb[i] = s1; ps[i] = s2; pgd[i] = s3; pgc[i] = s4; pit[i] = s5; pics[i] = s6; pidh[i] = s7; }
    Lnum.push(ln); Pb.push(pb); PbS.push(ps); PGD.push(pgd); PGC.push(pgc); PIT.push(pit); PICS.push(pics); PIDH.push(pidh); PGDS.push(pgds); PGCS.push(pgcs);
    const ix = buildIdx(eDay[k]); idxOf.push(ix);
    SEc.push(seCodes(Uk[k], g[Uk[k]], ix, eF[k], eM[k], eIN[k], eOX[k]));
  }
  // O addresses: only those that can be WHALE* by the USD term (7.5 count)
  let maxClose = 0; for (const ser of [P.spot, P.perp]) if (ser) for (let i = 0; i < ser.n; i++) if (ser.c[i] > maxClose) maxClose = ser.c[i];
  const oSel = [], oIx = [], oSE = [], oL = [];
  for (let o = 0; o < nO; o++) {
    let mx = 0; const ln = new Float64Array(oDay[o].length); for (let i = 0; i < oDay[o].length; i++) { ln[i] = Number(oF[o][i] - oM[o][i]); if (ln[i] > mx) mx = ln[i]; }
    if (!((mx / TEN) * maxClose >= 250000)) continue;
    const ix = buildIdx(oDay[o]); oSel.push(o); oIx.push(ix); oL.push(ln); oSE.push(seCodes(Ok[o], g[Ok[o]], ix, oF[o], oM[o], oIN[o], oOX[o]));
  }
  // L3 keys (4.4): first funder in Y is a known exchange or sink, first amount >= 0.02% of CS at t0
  const l3key = new Array(nU).fill(null);
  for (let k = 0; k < nU; k++) { const ff = ffU[k]; if (!ff) continue; const t0dd = ff.t0 - DAY0; if (exSinkL3[ff.f] && CS[t0dd] > 0n && Number(ff.a) / CSnum[t0dd] >= 0.0002) l3key[k] = { f: ff.f, t0: ff.t0 }; }
  const Faddr = (k) => R.addrs[Uk[k]];
  const FatK = (k, dd) => { const i = idxOf[k][dd]; return i >= 0 ? eF[k][i] : 0n; };
  const OXatK = (k, dd) => { const i = idxOf[k][dd]; return i >= 0 ? eOX[k][i] : 0n; };
  // owners: union-find over nodes; linkFn(ka, kb) -> boolean
  const ownersOf = (nodes, cLink, d, W, useL3) => {
    const n = nodes.length; const par = nodes.map((_, j) => j);
    const find = (j) => { while (par[j] !== j) { par[j] = par[par[j]]; j = par[j]; } return j; };
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const ka = nodes[a], kb = nodes[b];
      let e = link12Day(g[Uk[ka]], g[Uk[kb]]) <= cLink;
      if (!e && useL3) { const A = l3key[ka], B = l3key[kb]; if (A && B && A.f === B.f && A.t0 === B.t0 && A.t0 >= d - W + 1 && A.t0 <= d) e = true; }
      if (e) { const ra = find(a), rb = find(b); if (ra !== rb) { if (ra < rb) par[rb] = ra; else par[ra] = rb; } }
    }
    const minA = new Map(); for (let j = 0; j < n; j++) { const r0 = find(j); const ad = Faddr(nodes[j]); const p = minA.get(r0); if (p === undefined || ad < p) minA.set(r0, ad); }
    return { count: minA.size, owner: nodes.map((_, j) => minA.get(find(j))) };
  };
  const looseOwners = (nodes, d) => {
    const n = nodes.length; const par = nodes.map((_, j) => j);
    const find = (j) => { while (par[j] !== j) { par[j] = par[par[j]]; j = par[j]; } return j; };
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const ka = nodes[a], kb = nodes[b]; const key = ka < kb ? ka * 1048576 + kb : kb * 1048576 + ka; const ld = looseLinks.get(key); if (ld !== undefined && ld <= d) { const ra = find(a), rb = find(b); if (ra !== rb) { if (ra < rb) par[rb] = ra; else par[ra] = rb; } } }
    const minA = new Map(); for (let j = 0; j < n; j++) { const r0 = find(j); const ad = Faddr(nodes[j]); const p = minA.get(r0); if (p === undefined || ad < p) minA.set(r0, ad); }
    return { count: minA.size, owner: nodes.map((_, j) => minA.get(find(j))) };
  };
  // ---- day loop
  const evalMask = new Uint8Array(ND); let watchOK = 0;
  const cDay = new Float64Array(ND).fill(NaN); const instDay = new Array(ND).fill(null);
  const I16 = () => [0, 1, 2, 3].map(() => new Int16Array(ND));
  const NO = { P: I16(), D: I16(), C: I16(), NH: I16(), SM: I16(), L: I16(), pP: I16(), pD: I16(), pC: I16() };
  const WL = { P: I16(), D: I16(), C: I16(), NH: I16(), SM: I16(), L: I16() };
  const aggS = [0, 1].map(() => new Float64Array(ND).fill(NaN)), aggL = [0, 1].map(() => new Float64Array(ND).fill(NaN)), exfSh = [0, 1].map(() => new Float64Array(ND).fill(NaN));
  const whaleCnt = new Int32Array(ND).fill(-1);
  const nodesP = [0, 1, 2, 3].map(() => new Map()), nodesL = [0, 1, 2, 3].map(() => new Map()), nodesPend = [0, 1, 2, 3].map(() => new Map()), accAll = [0, 1, 2, 3].map(() => new Map()), nodesSM = [0, 1, 2, 3].map(() => new Map());
  const accLines = [];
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
    const ag = [0n, 0n], agL = [0n, 0n];
    const recA = [[], [], [], []], recS = [[], [], [], []], recL = [[], [], [], []];
    let wc = 0;
    for (let k = 0; k < nU; k++) {
      const ix = idxOf[k]; const i = ix[dd]; const sc = SEc[k];
      const se = sc[dd] === SEC.OK, el = sc[dd] !== SEC.HUB;
      const Ln = i >= 0 ? Lnum[k][i] : 0;
      const shareL = Ln / CSn >= 0.0025;
      const big = shareL || (Ln / TEN) * c >= 250000;
      const whaleS = se && big, whaleL = el && big;
      if (whaleS && isEval) wc++;
      const Fd = i >= 0 ? eF[k][i] : 0n;
      for (let w = 0; w < 2; w++) {
        const W = WS[w]; const ddW = dd - W; const iW = ix[ddW];
        const LnW = iW >= 0 ? Lnum[k][iW] : 0;
        const shW = CS[ddW] > 0n && LnW / CSnum[ddW] >= 0.0025;
        const FW = iW >= 0 ? eF[k][iW] : 0n;
        if ((se && shareL) || (sc[ddW] === SEC.OK && shW)) ag[w] += Fd - FW;
        if (el && (shareL || shW)) agL[w] += Fd - FW;
        if (!whaleL) continue; // whaleS implies whaleL
        const NQ = Fd - FW; const NQn = Number(NQ);
        for (let ta = 0; ta < 2; ta++) {
          const { p, U } = TIERS[ta];
          if (!(NQn / CSn >= p && (NQn / TEN) * c >= U)) continue;
          let bdN = -1, BMN = 0n;
          for (let sMode = 0; sMode < 2; sMode++) {
            if (sMode === 1 && !whaleS) continue;
            const Pp = sMode ? PbS[k] : Pb[k]; const Eb = sMode ? eBS[k] : eB[k];
            const BM = (i >= 0 ? Pp[i] : 0n) - (iW >= 0 ? Pp[iW] : 0n);
            if (!(Number(BM) / CSn >= p)) continue;
            const thr = 0.05 * p; let bdays = 0, mx = 0n, sumPos = 0n; let touched = 0;
            for (let j = iW + 1; j <= i; j++) { const b = Eb[j]; touched++; if (Number(b) / CSn >= thr) bdays++; if (b > mx) mx = b; if (b > 0n) sumPos += b; }
            if (touched >= W) { mx = Eb[iW + 1]; for (let j = iW + 1; j <= i; j++) if (Eb[j] > mx) mx = Eb[j]; }
            if (bdays < KDAYS[W]) continue;
            if (!(2n * mx <= sumPos)) continue;
            if (sMode === 0) { bdN = bdays; BMN = BM; } else { const gds = (i >= 0 ? PGDS[k][i] : 0n) - (iW >= 0 ? PGDS[k][iW] : 0n), gcs = (i >= 0 ? PGCS[k][i] : 0n) - (iW >= 0 ? PGCS[k][iW] : 0n); recS[w * 2 + ta].push({ k, NQ, FW, fam: gds >= gcs ? 'DEX' : 'CEX' }); }
          }
          if (bdN < 0) continue;
          const GDW = (i >= 0 ? PGD[k][i] : 0n) - (iW >= 0 ? PGD[k][iW] : 0n), GCW = (i >= 0 ? PGC[k][i] : 0n) - (iW >= 0 ? PGC[k][iW] : 0n);
          const fam = GDW >= GCW ? 'DEX' : 'CEX';
          const rec = { k, NQ, FW, BM: BMN, bd: bdN, L: i >= 0 ? eF[k][i] - eM[k][i] : 0n, fam, sc: sc[dd] };
          if (whaleL) recL[w * 2 + ta].push(rec);
          if (whaleS) recA[w * 2 + ta].push(rec);
        }
      }
    }
    if (isEval) {
      for (let q = 0; q < oSel.length; q++) { const i = oIx[q][dd]; if (oSE[q][dd] !== SEC.OK || i < 0) continue; const Lo = oL[q][i]; if (Lo / CSn >= 0.0025 || (Lo / TEN) * c >= 250000) wc++; }
      whaleCnt[dd] = wc;
    }
    for (let w = 0; w < 2; w++) { aggS[w][dd] = Number(ag[w]) / CSn; aggL[w][dd] = Number(agL[w]) / CSn; exfSh[w][dd] = Number(Gd[dd] - Gd[dd - WS[w]]) / CSn; }
    // confirmation (4.3) and owners (4.4)
    const conf = (rec, sm) => {
      const { k, NQ, FW } = rec; const cc = d + HOLD;
      const cEnd = Math.min(cc, DAYN); const ix = idxOf[k];
      let c2 = true; if (d + 1 <= cEnd) for (let j = ix[d + 1 - DAY0]; j <= ix[cEnd - DAY0]; j++) { const Ft = j >= 0 ? eF[k][j] : 0n; if (!(5n * (Ft - FW) >= 4n * NQ)) { c2 = false; break; } }
      const c3 = 5n * (OXatK(k, cEnd - DAY0) - OXatK(k, dd)) <= NQ;
      const c4 = SEc[k][cEnd - DAY0] === SEC.OK;
      if (cc > DAYN) return { conf: 0, fail: 1, pendOk: c2 && c3 && c4 };
      if (!c2) return { conf: 0, fail: 2 }; if (!c3) return { conf: 0, fail: 3 }; if (!c4) return { conf: 0, fail: 4 };
      return { conf: 1, fail: 0 };
    };
    for (let wt = 0; wt < 4; wt++) {
      const W = WS[wt >> 1];
      const A = recA[wt];
      for (const r of A) Object.assign(r, conf(r, false));
      const confNodes = A.filter((r) => r.conf);
      const famNodes = { P: confNodes, D: confNodes.filter((r) => r.fam === 'DEX'), C: confNodes.filter((r) => r.fam === 'CEX') };
      const cLink = d + HOLD;
      for (const F of ['P', 'D', 'C']) {
        const nodes = famNodes[F]; if (!nodes.length) continue;
        const o = ownersOf(nodes.map((r) => r.k), cLink, d, W, true);
        NO[F][wt][dd] = o.count; WL[F][wt][dd] = nodes.length;
        nodes.forEach((r, j) => { r['owner' + F] = o.owner[j]; });
      }
      if (confNodes.length) nodesP[wt].set(dd, confNodes);
      if (A.length) { const o = ownersOf(A.map((r) => r.k), d, d, W, true); NO.NH[wt][dd] = o.count; WL.NH[wt][dd] = A.length; accAll[wt].set(dd, A); }
      // pending confirmation (watchlist, d + 30 after the data end)
      if (d + HOLD > DAYN && A.length) {
        const pn = A.filter((r) => r.pendOk);
        const pf = { P: pn, D: pn.filter((r) => r.fam === 'DEX'), C: pn.filter((r) => r.fam === 'CEX') };
        for (const F of ['P', 'D', 'C']) { if (!pf[F].length) continue; const o = ownersOf(pf[F].map((r) => r.k), DAYN, d, W, true); NO['p' + F][wt][dd] = o.count; pf[F].forEach((r, j) => { r['pendOwner' + F] = o.owner[j]; }); }
        if (pn.length) nodesPend[wt].set(dd, pn);
      }
      // strict market reference (family P only)
      const Sx = recS[wt];
      if (Sx.length) { for (const r of Sx) Object.assign(r, conf(r, true)); const sn = Sx.filter((r) => r.conf); gstats.smAcc[wt] += isEval ? Sx.length : 0; gstats.smConf[wt] += isEval ? sn.length : 0; if (sn.length) { const o = ownersOf(sn.map((r) => r.k), cLink, d, W, true); NO.SM[wt][dd] = o.count; WL.SM[wt][dd] = sn.length; nodesSM[wt].set(dd, sn); } }
      // LOOSE (v1 rules)
      const Lx = recL[wt];
      if (Lx.length) { const o = looseOwners(Lx.map((r) => r.k), d); NO.L[wt][dd] = o.count; WL.L[wt][dd] = Lx.length; const lst = Lx.map((r, j) => ({ ...r, ent: o.owner[j] })); nodesL[wt].set(dd, lst); }
      // stats and acc lines (evaluable days only)
      if (isEval) {
        gstats.accRecords[wt] += A.length; gstats.looseRecords[wt] += Lx.length;
        for (const r of A) { gstats.familyRecords[wt][r.fam]++; if (r.conf) { gstats.confRecords[wt]++; gstats.confFamily[wt][r.fam]++; } else gstats.confFail[wt][r.fail]++; }
        for (const r of Lx) { if (r.sc !== SEC.OK) { gstats.removedVsLoose[wt][SECNAME[r.sc]]++; gstats.removedAddrVsLoose[wt][SECNAME[r.sc]].add(base + '|' + Faddr(r.k)); gstats.removedAddrOnlyVsLoose[wt][SECNAME[r.sc]].add(Faddr(r.k)); } }
        const Tid = TIERS[wt & 1].id;
        for (const r of A) {
          const gid = g[Uk[r.k]];
          accLines.push(`${W},${Tid},${base},${d},${Faddr(r.k)},${r.fam},${r.NQ},${r.BM},${r.bd},${r.L},${CS[dd]},${GTat(gid, d)},${GCat(gid, d)},${r.conf},${r.fail ? r.fail : ''},${r.conf ? r.ownerP : ''},${r.conf && r.fam === 'DEX' ? r.ownerD : ''},${r.conf && r.fam === 'CEX' ? r.ownerC : ''}`);
        }
      }
    }
  }
  if (accLines.length) accOut.write(accLines.join('\n') + '\n');
  // ---- UND and SIG arrays
  const okDay = (dd) => evalMask[dd] || (dd === ND - 1 && watchOK);
  const priceCtx = (dd, W) => { const insW = instOf(P, DAY0 + dd - W); if (!insW) return 'unknown'; return cDay[dd] / insW.ser.c[insW.i] <= 1.10 ? 'flat_down' : 'up'; };
  const und = new Array(NV), sig = new Array(NV), pend = new Array(NV);
  for (const V of ALLV) {
    const wt = V.w * 2 + V.ta; const p = TIERS[V.ta].p; const thrA = 0.5 * V.M * p, thrX = -0.5 * V.M * p;
    const noArr = V.fam === 'P' || V.fam === 'E' || V.fam === 'M1' ? NO.P[wt] : V.fam === 'D' ? NO.D[wt] : V.fam === 'C' ? NO.C[wt] : V.fam === 'NOHOLD' ? NO.NH[wt] : V.fam === 'SM' ? NO.SM[wt] : NO.L[wt];
    const ag = V.fam === 'LOOSE' ? aggL[V.w] : aggS[V.w];
    const u = new Uint8Array(ND);
    for (let dd = 0; dd < ND; dd++) {
      if (!okDay(dd)) continue;
      if (noArr[dd] >= V.M && ag[dd] >= thrA && (!V.X || exfSh[V.w][dd] <= thrX)) u[dd] = 1;
      if (u[dd] && V.fam === 'E' && priceCtx(dd, WS[V.w]) !== 'flat_down') u[dd] = 0;
    }
    und[V.gi] = u;
    const s = new Uint8Array(ND);
    if (V.confirmed) { for (let dd = HOLD; dd < ND; dd++) if (okDay(dd) && u[dd - HOLD] && evalMask[dd - HOLD]) s[dd] = 1; } else for (let dd = 0; dd < ND; dd++) s[dd] = u[dd];
    sig[V.gi] = s;
    if (['P', 'D', 'C', 'E', 'M1'].includes(V.fam)) {
      const pa = V.fam === 'D' ? NO.pD[wt] : V.fam === 'C' ? NO.pC[wt] : NO.pP[wt]; const pl = [];
      for (let dd = DAYN - HOLD + 1 - DAY0; dd < ND; dd++) {
        if (!okDay(dd)) continue;
        if (pa[dd] >= V.M && aggS[V.w][dd] >= thrA && (!V.X || exfSh[V.w][dd] <= thrX) && (V.fam !== 'E' || priceCtx(dd, WS[V.w]) === 'flat_down')) pl.push(dd);
      }
      pend[V.gi] = pl;
    }
  }
  // x90 for every evaluable day (null)
  const x90 = new Float64Array(ND).fill(NaN);
  for (let dd = 0; dd < ND; dd++) if (evalMask[dd]) { const ins = instDay[dd]; const oc = outcome(ins.ser, ins.i + 1); if (oc.x[90] !== null) x90[dd] = oc.x[90]; }
  // ---- events of this token (sections 5) and per-event info + purity (10)
  const evOf = new Array(NV);
  const evInfo = new Map(); // `${gi}|${c}` -> info
  const purityOf = (nodes, d, cc, W, ownerKey, isLoose) => {
    let tot = 0n; for (const r of nodes) tot += r.NQ;
    const totN = Number(tot); const sh = (x) => (totN > 0 ? Number(x) / totN : null);
    let fe = 0n, fr = 0n, rt = 0n, rta = 0n, dx = 0n, dexFam = 0n, lh = 0n; let maxL = 0;
    const d0 = d - W + 1; const dd = d - DAY0; const CSn = CSnum[dd];
    const ownerCount = new Map();
    for (const r of nodes) {
      const k = r.k; const ix = idxOf[k]; const i = ix[dd], i0 = ix[d0 - 1 - DAY0];
      const inAll = (i >= 0 ? PIT[k][i] : 0n) - (i0 >= 0 ? PIT[k][i0] : 0n);
      const inCS = (i >= 0 ? PICS[k][i] : 0n) - (i0 >= 0 ? PICS[k][i0] : 0n);
      const inDH = (i >= 0 ? PIDH[k][i] : 0n) - (i0 >= 0 ? PIDH[k][i0] : 0n);
      const fromEx = inAll > 0n && 10n * inCS >= 9n * inAll;
      if (fromEx) { fe += r.NQ; if (ffU[k] && ffU[k].t0 >= d0) fr += r.NQ; }
      const ox = (a, b) => OXatK(k, Math.min(b, DAYN) - DAY0) - OXatK(k, a - DAY0);
      if (5n * ox(d, d + 90) >= 4n * r.NQ) rt += r.NQ;
      if (5n * ox(cc, cc + 90) >= 4n * r.NQ) rta += r.NQ;
      if (inAll > 0n && 2n * inDH >= inAll) dx += r.NQ;
      if (r.fam === 'DEX') dexFam += r.NQ;
      if (hubFrom[Uk[k]] <= DAYN || gh[g[Uk[k]]] <= DAYN) lh += r.NQ;
      const lsh = Number(r.L) / CSn; if (lsh > maxL) maxL = lsh;
      const ow = r[ownerKey]; ownerCount.set(ow, (ownerCount.get(ow) || 0) + 1);
    }
    // sharedHotWallet: largest CEXSRC sender per owner in the window (ties by address), and the days received from it
    const perOwner = new Map();
    for (const r of nodes) {
      const k = r.k; const ow = r[ownerKey]; let m = perOwner.get(ow); if (!m) { m = new Map(); perOwner.set(ow, m); }
      const D_ = cxD[k], S_ = cxS[k], A_ = cxA[k];
      for (let j = 0; j < D_.length; j++) { if (D_[j] < d0 || D_[j] > d) continue; const sa = R.addrs[S_[j]]; let e = m.get(sa); if (!e) { e = { sum: 0n, days: new Set() }; m.set(sa, e); } e.sum += A_[j]; e.days.add(D_[j]); }
    }
    const tops = [];
    for (const [ow, m] of [...perOwner.entries()].sort((a, b) => cmpStr(a[0], b[0]))) { let best = null; for (const [sa, e] of m) if (!best || e.sum > best.e.sum || (e.sum === best.e.sum && sa < best.sa)) best = { sa, e }; if (best) tops.push({ ow, ...best }); }
    let shw = 0; for (let a = 0; a < tops.length && !shw; a++) for (let b = a + 1; b < tops.length && !shw; b++) if (tops[a].sa === tops[b].sa) { for (const x of tops[a].e.days) if (tops[b].e.days.has(x)) { shw = 1; break; } }
    const owners = ownerCount.size; let wmax = 0; for (const v of ownerCount.values()) if (v > wmax) wmax = v;
    return { fromEx90: sh(fe), freshCex: sh(fr), returned90: sh(rt), returned90_afterEntry: sh(rta), dexBuyer: sh(dx), dexFamilyShare: sh(dexFam), laterHub: sh(lh), owners, wallets: nodes.length, walletsPerOwnerMax: wmax, walletsPerOwnerMean: owners ? nodes.length / owners : null, maxLshare: maxL, sharedHotWallet: shw, loose: !!isLoose };
  };
  for (const V of ALLV) {
    const s = sig[V.gi];
    let sigDays = 0, episodes = 0, cooldown = 0; const events = []; let prevSig = -1e9, lastEvent = -1e9;
    for (let dd = 0; dd < ND; dd++) {
      if (!s[dd] || !evalMask[dd]) continue; const d = DAY0 + dd; sigDays++;
      if (d - prevSig > 30) { episodes++; if (lastEvent >= d - 89 && lastEvent <= d - 1) cooldown++; else { events.push(d); lastEvent = d; } }
      prevSig = d;
    }
    evOf[V.gi] = { sigDays, episodes, events, cooldown };
    const wt = V.w * 2 + V.ta; const W = WS[V.w];
    for (const cc of events) {
      const dU = V.confirmed ? cc - HOLD : cc; const ddU = dU - DAY0;
      const famKey = V.fam === 'D' ? 'D' : V.fam === 'C' ? 'C' : V.fam === 'NOHOLD' ? 'NH' : V.fam === 'SM' ? 'SM' : V.fam === 'LOOSE' ? 'L' : 'P';
      let nodes = null;
      if (famKey === 'P') nodes = nodesP[wt].get(ddU) || [];
      else if (famKey === 'D') nodes = (nodesP[wt].get(ddU) || []).filter((r) => r.fam === 'DEX');
      else if (famKey === 'C') nodes = (nodesP[wt].get(ddU) || []).filter((r) => r.fam === 'CEX');
      else if (famKey === 'L') nodes = nodesL[wt].get(ddU) || [];
      else if (famKey === 'NH') nodes = accAll[wt].get(ddU) || [];
      else if (famKey === 'SM') nodes = nodesSM[wt].get(ddU) || []; // comparator fix r1
      let nqUsd = [], nqPct = [], dexNQ = 0n, totNQ = 0n;
      if (nodes) for (const r of nodes) { const nqn = Number(r.NQ); nqUsd.push((nqn / TEN) * cDay[ddU]); nqPct.push(100 * nqn / CSnum[ddU]); totNQ += r.NQ; if (r.fam === 'DEX') dexNQ += r.NQ; }
      const info = { d_und: dU, NO: NO[famKey][wt][ddU], wallets: WL[famKey][wt][ddU], AGG: 100 * (V.fam === 'LOOSE' ? aggL : aggS)[V.w][ddU], EXF: 100 * exfSh[V.w][ddU], price_context: priceCtx(ddU, W), dexShare: totNQ > 0n ? Number(dexNQ) / Number(totNQ) : null, nqUsd, nqPct };
      evInfo.set(`${V.gi}|${cc}`, info);
      if (['P', 'D', 'C', 'E', 'LOOSE'].includes(V.fam)) {
        const ownerKey = famKey === 'L' ? 'ent' : 'owner' + famKey;
        PURITY.set(`${V.gi}|${base}|${cc}`, purityOf(nodes, dU, V.fam === 'LOOSE' ? cc : cc, W, ownerKey, V.fam === 'LOOSE'));
      }
    }
  }
  // ---- watchlist material (state at 2026-11-30)
  const watch = {};
  const iw20787 = instWatch(P, DAYN); const cW20787 = iw20787 ? iw20787.ser.c[iw20787.i] : null; // close of 2026-11-30 (spot row if present, else perp), null if no row
  const nodeDesc = (r, ownerKey, d) => {
    const x = Uk[r.k]; const gid = g[x]; const addr = R.addrs[x]; const dd = d - DAY0; const nq = Number(r.NQ); const CSn = CSnum[dd];
    const i = idxOf[r.k][dd]; const IN = i >= 0 ? eIN[r.k][i] : 0n, OX = i >= 0 ? eOX[r.k][i] : 0n;
    const pi = ptIdx(gid, d); const pp = ptSer[gid];
    const ff = ffU[r.k];
    return { address: addr, family: r.fam, owner: r[ownerKey] || null, NQ_tokens: r8(nq / TEN), NQ_usd: cW20787 === null ? null : r8((nq / TEN) * cW20787) /* comparator fix r1: USD at the close of 2026-11-30 */, NQ_pct: r8(100 * nq / CSn), BM_pct: r8(100 * Number(r.BM) / CSn), buy_days: r.bd, L_pct: r8(100 * Number(r.L) / CSn), GT: GTat(gid, d), GC: GCat(gid, d), PT_Y_ratio: IN > 0n ? r8(Number(OX) / Number(IN)) : null, PT_Y_fail: IN > 0n && 2n * OX >= IN, PT_all_ratio: pp && pi >= 0 && pp.SIN[pi] > 0 ? r8(pp.SOX[pi] / pp.SIN[pi]) : null, PT_all_fail: !!(pp && pi >= 0 && pp.fail[pi]), first_funder: ff ? R.addrs[ff.f] : null, first_funder_day: ff ? isoDay(ff.t0) : null, etherscan: `https://etherscan.io/token/${tok.contract}?a=${addr}` };
  };
  for (const V of ALLV) {
    if (!['P', 'D', 'C', 'E', 'M1'].includes(V.fam)) continue;
    const s = sig[V.gi]; const days = []; for (let dd = 0; dd < ND; dd++) if (s[dd] && okDay(dd)) days.push(DAY0 + dd);
    const wt = V.w * 2 + V.ta; const famKey = V.fam === 'D' ? 'D' : V.fam === 'C' ? 'C' : 'P';
    const famFilter = (r) => (famKey === 'P' ? true : famKey === 'D' ? r.fam === 'DEX' : r.fam === 'CEX');
    let item = null;
    if (days.length) {
      let epStart = days[0], last = days[0]; const eps = [];
      for (let j = 1; j < days.length; j++) { if (days[j] - last > 30) { eps.push([epStart, last]); epStart = days[j]; } last = days[j]; }
      eps.push([epStart, last]); const ep = eps[eps.length - 1];
      if (ep[1] >= 20757 && ep[1] <= DAYN) {
        const dU = ep[1] - HOLD; const nodes = (nodesP[wt].get(dU - DAY0) || []).filter(famFilter);
        item = { id: V.id, family: V.fam, status: 'confirmed', episode_start: isoDay(ep[0]), last_sig_day: isoDay(ep[1]), sig_on_20261130: s[ND - 1] === 1 && watchOK === 1, underlying_day: isoDay(dU), NO: NO[famKey][wt][dU - DAY0], AGG_pct: r8(100 * aggS[V.w][dU - DAY0]), EXF_pct: r8(100 * exfSh[V.w][dU - DAY0]), addresses: nodes.map((r) => nodeDesc(r, 'owner' + famKey, dU)) };
      }
    }
    const pl = pend[V.gi];
    let pitem = null;
    if (pl && pl.length) {
      const ddL = pl[pl.length - 1]; const nodes = (nodesPend[wt].get(ddL) || []).filter(famFilter);
      pitem = { id: V.id, family: V.fam, status: 'pending_confirmation_not_a_signal', und_days: pl.map((x) => isoDay(DAY0 + x)), latest_und_day: isoDay(DAY0 + ddL), confirmation_day: isoDay(DAY0 + ddL + HOLD), NO_so_far: NO['p' + famKey][wt][ddL], AGG_pct: r8(100 * aggS[V.w][ddL]), EXF_pct: r8(100 * exfSh[V.w][ddL]), addresses: nodes.map((r) => ({ ...nodeDesc(r, 'pendOwner' + famKey, DAY0 + ddL), hold_ok_so_far: true })) };
    }
    if (item || pitem) { if (!watch.variants) watch.variants = []; if (item) watch.variants.push(item); if (pitem) watch.variants.push(pitem); }
  }
  let nEval = 0; for (let dd = 0; dd < ND; dd++) nEval += evalMask[dd];
  // compact per-day NO for base rates (evaluable days)
  const noShare = {}; for (let wt = 0; wt < 4; wt++) { const c = { 1: 0, 2: 0, 3: 0 }; let n = 0; for (let dd = 0; dd < ND; dd++) if (evalMask[dd]) { n++; for (const q of [1, 2, 3]) if (NO.P[wt][dd] >= q) c[q]++; } noShare[wt] = { n, c }; }
  const wcl = []; for (let dd = 0; dd < ND; dd++) if (evalMask[dd]) wcl.push(whaleCnt[dd]);
  TK.push({ ti, base, contract: tok.contract, tok, dec, TEN, aY, born: core.born, firstDay: core.firstDay, selfIssuer: core.selfIssuer, P, evalMask, watchOK, cDay, instDay, sig, evOf, evInfo, x90, nEval, liq: liqRank.byBase[base] || null, liqQuartile: tok.u.liqQuartile, delisted: !!tok.u.delisted, half: halfOf.get(base), oldnew: oldnewOf(base), watch, noShare, whaleCounts: Int32Array.from(wcl), NOarr: { P: NO.P, D: NO.D, C: NO.C, NH: NO.NH, SM: NO.SM, L: NO.L }, aggS, aggL, exfSh });
  log(`main ${base} rows=${R.st.rawRows} U=${nU} O=${nO}/${oSel.length} eval=${nEval} P0ev=${evOf[0].events.length} heap=${Math.round(process.memoryUsage().heapUsed / 1e6)}MB`);
}
accOut.end();
amb('acc_B.csv.gz lists ACC* records (normal MKT) on evaluable days only (the watch day 2026-11-30 appears only in watch_B.json); GT/GC are the values at d; family DEX/CEX by 4.2; conf_fail = first failing 4.3 condition (1 = c after 2026-11-30, 2 = retention, 3 = exchange outflow during the hold, 4 = not strictly eligible at c); owner ids = smallest address of the node\'s component in the P / D / C graph, only for confirmed nodes of that family.');
amb('Hold confirmation condition 2 uses end-of-day F_x(t) for every t in [d+1, c]; condition 3 uses OX_Y at the end of c minus at the end of d.');
amb('LH strict (4.5): first term SE(x,d) and L_x(d)/CS_d >= 0.0025, second term SE(x,d-W) and L_x(d-W)/CS_{d-W} >= 0.0025 (CS_{d-W} > 0); an address can be in LH while a hub or GHUB at d. LOOSE LH as v1 (eligible at d).');
amb('NOHOLD owners: the ACC* nodes of both source families, linking with c = d (L1/L2 through d) and L3 as 4.4; signal on the evaluable day d itself.');
amb('Strict-market reference: ACC* with the hub term removed from MKT (conditions 3-5 of v1 ACC use the static market set), then the same hold confirmation and linking as P; Part-1 statistics only.');
amb('Watchlist pending (12 ii): UND on d in [2026-10-31, 2026-11-30] computed with ACC* nodes that have not failed 4.3 conditions 2-4 so far (retention through 2026-11-30, exchange outflow d..2026-11-30, SE on 2026-11-30), owners linked with data through 2026-11-30; confirmed (12 i) lists the confirmed nodes at the underlying day of the last SIG* day of the episode.');
amb('Purity source classes follow the v1 audit (whale_kinds.js) precedence: mint (ZERO or the token contract), known exchange, dex (known dex or POOL), market maker, SINK, FWD_Y, hub (HUB_Y(y, t-1), any code kind), other; fromEx90 counts classes exchange+SINK, dexBuyer counts dex+hub; gross inflow includes mints.');
amb('Purity windows: inflow window = days d-W+1..d; returned90 = OX_Y(min(d+90, 2026-11-30)) - OX_Y(d), returned90_afterEntry = OX_Y(min(c+90, 2026-11-30)) - OX_Y(c); thresholds exact in BigInt (10*inCEXSINK >= 9*inAll; 5*out >= 4*NQ; 2*inDEXHUB >= inAll); dexBuyer per-token hub = HUB_Y(y, t-1) as in MKT; laterHub = HUB in the event token or GHUB on any day <= 2026-11-30; sharedHotWallet uses the owner-level sum over the owner\'s wallets (largest CEXSRC sender, ties by smallest address) and requires a common receipt day of the two owners from that sender.');
amb('Purity of LOOSE events uses the v1-rule ACC addresses and v1 entities at the event day d (c = d) and their 4.2 source family for the DEX/CEX split.');

// ---------------------------------------------------------------- integrity & meta
for (const [a, r] of laUnique) lookahead.uniqueAddrByLowestRuleOverTokens[r] = (lookahead.uniqueAddrByLowestRuleOverTokens[r] || 0) + 1;
lookahead.note = 'byRule = (address, token) pairs meeting the stage-0a size condition (L >= 0.001*CS on some day, not hub) but excluded by rules 1-7, by lowest-numbered rule; uniqueAddr... = distinct addresses by their lowest rule over tokens';
const combined = (list) => sha(Buffer.from(list.map(([, f, h]) => `${f}:${h}\n`).join(''), 'utf8'));
logHashes.sort((a, b) => cmpStr(a[0], b[0])); priceHashes.spot.sort((a, b) => cmpStr(a[0], b[0])); priceHashes.perp.sort((a, b) => cmpStr(a[0], b[0]));
meta.inputs.logs = { files: logHashes.length, combined_sha256: combined(logHashes), expected: '2d0082e7c3589e6be7aa6d23b69e9c7e7b34df2fc4154bed906d9c47a7484081' };
meta.inputs.logs.matches_plan = meta.inputs.logs.combined_sha256 === meta.inputs.logs.expected;
meta.inputs.spot1d = { files: priceHashes.spot.length, combined_sha256: combined(priceHashes.spot), BTCUSDT_sha256: BTC.hash };
meta.inputs.perp1d = { files: priceHashes.perp.length, combined_sha256: combined(priceHashes.perp) };
amb('Price file combined hashes: files of T2 tokens in ascending base order (filename = basename), BTCUSDT reported separately.');
const quart = (list) => { const q = { 1: 0, 2: 0, 3: 0, 4: 0 }; for (const b of list) { const t = TOK_ALL.find((x) => x.base === b); q[t.u.liqQuartile] = (q[t.u.liqQuartile] || 0) + 1; } return q; };
const integrity = {
  logs: integ,
  prices: { ...priceInteg, M_in_T2: BASES.filter((b) => { const t = TOK_ALL.find((x) => x.base === b).u; return (t.spot && M_SET.has(t.spot.symbol)) || (t.perp && t.perp.some((p) => M_SET.has(p.symbol))); }), BTCUSDT_last_day: isoDay(BTC.last) },
  universe: { liqQuartile_T2: quart(BASES), liqQuartile_NEW: quart(NEW_LIST), delisted: BASES.filter((b) => TOK_ALL.find((x) => x.base === b).u.delisted).length, delisted_NEW: NEW_LIST.filter((b) => TOK_ALL.find((x) => x.base === b).u.delisted).length, liquidity_bases_present: BASES.filter((b) => liqRank.byBase[b]).length },
  evaluableDays: Object.fromEntries(TK.map((t) => [t.base, t.nEval])),
  U2: U2check,
};
const E2 = { files: 255, rows: 122521712, rowsOld: 46713512, rowsNew: 75808200, byYear: { 2022: 13324597, 2023: 14007720, 2024: 22771017, 2025: 35156771, 2026: 37261607 }, zeroAmt: 1404692, self: 133342, zeroAndSelf: 891, rowsUsed: 120984569 };
const lt548Plan = 'A2Z APR AZTEC BARD BASED BILL BREV BSB EDEN EDGE ENSO ESP FF GWEI H IN INX JCT KITE LINEA LIT NAORIS NOM ON OPEN OPN PIEVERSE PTB Q RAVE RE RIVER ROBO SAHARA SPK TREE TRIA TURTLE UB UXLINK XAN YB ZAMA ZBT ZKP'.split(' ');
const checks = {
  files: [integ.files, E2.files], rows: [integ.rows, E2.rows], rowsOld: [integ.rowsOld, E2.rowsOld], rowsNew: [integ.rowsNew, E2.rowsNew], byYear: [JSON.stringify(integ.byYear), JSON.stringify(E2.byYear)], ascViol: [integ.ascViol, 0], dup: [integ.dup, 0], decTs: [integ.decTs, 0], outsideWindow: [integ.outsideWindow, 0], nonInt: [integ.nonInt, 0],
  zeroAmt: [integ.zeroAmt, E2.zeroAmt], self: [integ.self, E2.self], zeroAndSelf: [integ.zeroAndSelf, E2.zeroAndSelf], rowsUsed: [integ.rowsUsed, E2.rowsUsed], rowsUsedEqSummaryValid: [integ.rowsUsed, TOK_ALL.reduce((s, t) => s + t.sum.validRows, 0)],
  born: [integ.born.length, 128], bornNew: [integ.bornNew, 89], bornFirstRowMint: [integ.bornFirstRowMint, 124], bornFirstRowNotMint: [JSON.stringify(integ.bornFirstRowNotMint.slice().sort()), JSON.stringify(['ACX', 'EUL', 'STRK', 'ZETA'])],
  selfIssuers: [JSON.stringify(integ.selfIssuers.slice().sort()), JSON.stringify(['BNT', 'EUL', 'MKR', 'ZETA'])],
  slGtSFinal: [JSON.stringify(Object.fromEntries(Object.entries(integ.failDaysFinalByToken).filter(([, v]) => v > 0).sort((a, b) => cmpStr(a[0], b[0])))), JSON.stringify({ EUL: 1624, MKR: 1774, ZETA: 1765 })],
  summarySLgtS: [JSON.stringify(Object.fromEntries(TOK.map((t) => [t.base, t.sum.daysSLgtS_final]).filter(([, v]) => v > 0))), JSON.stringify(Object.fromEntries(Object.entries(integ.failDaysFinalByToken).filter(([, v]) => v > 0).sort((a, b) => cmpStr(a[0], b[0]))))],
  liqT2: [JSON.stringify(integrity.universe.liqQuartile_T2), JSON.stringify({ 1: 71, 2: 69, 3: 69, 4: 46 })], liqNEW: [JSON.stringify(integrity.universe.liqQuartile_NEW), JSON.stringify({ 1: 28, 2: 37, 3: 49, 4: 36 })],
  priceBoth: [priceInteg.both, 180], spotOnly: [priceInteg.spotOnly, 32], perpOnly: [priceInteg.perpOnly, 43], none: [priceInteg.none, 0], perpMultNot1: [priceInteg.perpMultNot1, 0],
  delisted: [integrity.universe.delisted, 70], delistedNew: [integrity.universe.delisted_NEW, 31],
  contractAfterBinance30d: [JSON.stringify(priceInteg.contractAfterBinance30d.slice().sort()), JSON.stringify(['AVA', 'BIFI', 'DEGO', 'H', 'KITE', 'LIT', 'LSK', 'UXLINK', 'WAXP'])],
  lt548: [JSON.stringify(priceInteg.lt548.slice().sort()), JSON.stringify(lt548Plan.slice().sort())],
  M_in_T2: [JSON.stringify(integrity.prices.M_in_T2), JSON.stringify(['AGIX', 'KEEP', 'MC', 'MFT', 'MKR', 'OCEAN'])],
  liqBases: [integrity.universe.liquidity_bases_present, 255], BTClast: [isoDay(BTC.last), '2026-11-30'], bornAddrMNeg: [integ.bornAddrMNeg, 0], logHash: [meta.inputs.logs.combined_sha256, meta.inputs.logs.expected],
};
integrity.checks = Object.fromEntries(Object.entries(checks).map(([k, [a, b]]) => [k, { got: a, plan: b, ok: a === b }]));
integrity.all_ok = Object.values(integrity.checks).every((x) => x.ok);
log('integrity all_ok', integrity.all_ok, JSON.stringify(Object.entries(integrity.checks).filter(([, x]) => !x.ok)));
amb('Integrity "fewer than 18 months (548 days) of logs in the window": 20787 - max(18993, first log day) + 1 < 548. "Contract first seen > 30 days after the first Binance bar (or after 2022-01-01, whichever is later)": first log day - max(first raw Binance bar of any instrument, 18993) > 30, all tokens.');
meta.integrity = integrity;
meta.lookahead = lookahead;
meta.universe = { T2: BASES, OLD: OLD_LIST, NEW: NEW_LIST };
meta.halves = { K1: K1.slice().sort(cmpStr), K2: K2L.slice().sort(cmpStr), K1_shuffled_order: K1 };
meta.instruments = Object.fromEntries(TK.map((t) => [t.base, { spot: t.P.spot ? { symbol: t.P.spot.sym, segments: t.P.spot.segs.map(({ first, last, rows, end }) => ({ first, last, rows, end })) } : null, perp: t.P.perp ? { symbol: t.P.perp.sym, segments: t.P.perp.segs.map(({ first, last, rows, end }) => ({ first, last, rows, end })) } : null, a_Y: isoDay(t.aY), first_log_day: isoDay(t.firstDay), born: t.born, self_issuer: t.selfIssuer, evaluable_days: t.nEval, oldnew: t.oldnew, half: t.half }]));
meta.pass1 = { E_addresses: NEg, U2_E: isU2E.reduce((s, x) => s + x, 0), GHUB_addresses: gh.filter((x) => x < INF).length, first_funder_records: ffRecs.length, private_first_funder_records: nPrivate, link12_pairs: link12.size };
amb('Day fields in CSV/JSON outputs (d, c, e, entry_day, exit_day) are UTC day indices (ms / 86,400,000); ISO dates are added in JSON where useful. Percent outputs (agg_pct, exf_pct, AGG, EXF, *_pct) are 100 * share.');
amb('Max BUY over the window (ACC rule 5): days of W with no row of x have BUY = 0 and are included; exact BigInt 2*max <= sum of positive BUY (as v1 builder B).');
amb('Thresholds 0.5*M*p and 0.05*p evaluated left to right in float64; share tests as Number(Q)/Number(CS) >= threshold.');

// ---------------------------------------------------------------- events, T*
const VSTATE = ALLV.map((V) => {
  const evs = [];
  for (const tk of TK) for (const c of tk.evOf[V.gi].events) evs.push({ ti: tk.ti, base: tk.base, c });
  evs.sort((a, b) => (a.c - b.c) || cmpStr(a.base, b.base));
  if (evs.length >= 1000000) throw new Error('>= 1,000,000 events');
  evs.forEach((e, q) => { e.q = q; e.e = e.c + 1; });
  return { V, evs };
});
let TSTAR, splitInfo;
{
  const set = new Map();
  for (const VS of VSTATE) { if (VS.V.fam !== 'P') continue; for (const e of VS.evs) if (e.e <= 20698) set.set(`${e.base}|${e.c}`, e.e); }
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
log('T* =', isoDay(TSTAR), 'union P events', splitInfo.union_events_entry_le_20698);
const periodOf = (e) => (e < TSTAR ? 'R' : 'H');

// ---------------------------------------------------------------- controls, outcomes, stats per variant
const pctOf = (tk, d) => { if (!tk.liq) return null; const x = tk.liq[ymOfDay(d)]; return x && x.pct !== undefined && x.pct !== null ? x.pct : null; };
const sigFalseRange = (tk, gi, d0, d1) => { const s = tk.sig[gi]; for (let d = d0; d <= d1; d++) { const dd = d - DAY0; if (dd < 0 || dd >= ND) continue; if (s[dd] && tk.evalMask[dd]) return false; } return true; };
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
  const n = items.length; const o = { n, G_tok: new Set(items.map((x) => x.tok)).size, G_mon: new Set(items.map((x) => x.mon)).size, m: null, t: null, p: 1, flagged: false };
  if (!n) { o.flagged = true; return o; }
  let sd = 0; for (const it of items) sd += it.d; const m = sd / n; o.m = m;
  const vt = clusterV(items, (it) => it.tok, cmpStr, m, n), vm = clusterV(items, (it) => it.mon, cmpNum, m, n), vtm = clusterV(items, (it) => `${it.tok}|${it.mon}`, cmpTM, m, n);
  const V = Math.max(vt.V, vm.V, vt.V + vm.V - vtm.V);
  if (n < 30 || vt.G < 10 || vm.G < 10 || !(V > 0)) { o.flagged = true; return o; }
  const t = m / Math.sqrt(V); const df = Math.min(vt.G, vm.G) - 1; o.t = t; o.df = df; o.p = pOneSided(t, df); return o;
}
const rs = (o) => ({ n: o.n, G_tok: o.G_tok, G_mon: o.G_mon, m: r8(o.m), t: r4(o.t), p: r8(o.p), flagged: o.flagged });
function bootstrapCI(items, u) {
  const toks = [...new Set(items.map((x) => x.tok))].sort(cmpStr); const G = toks.length; if (!G) return null;
  const by = new Map(toks.map((t) => [t, { s: 0, n: 0 }])); for (const it of items) { const a = by.get(it.tok); a.s += it.d; a.n++; }
  const arr = toks.map((t) => by.get(t)); const rng = mulberry32(1900000000 + u); const ms = [];
  for (let b = 0; b < 1000; b++) { let s = 0, n = 0; for (let g2 = 0; g2 < G; g2++) { const a = arr[Math.floor(rng() * G)]; s += a.s; n += a.n; } ms.push(s / n); }
  ms.sort(cmpNum); return [ms[25], ms[974]];
}
amb('Bootstrap replicate statistic = sum of drawn tokens\' delta sums / number of drawn events (pooled mean over the resampled token clusters).');
amb('Month cluster key = 12*UTCyear + UTC month (1..12) of the event day c (the signal day; for LOOSE/NOHOLD c = d).');
const orOf = (p1, p0) => { if (p1 === null || p0 === null) return null; const num = p1 * (1 - p0), den = p0 * (1 - p1); if (num === 0 || den === 0) return null; return num / den; };
const RES = [];
const csvEvents = ['family,id,role,q,base,d,e,instrument,P0,x30,x90,x180,net30,net90,net180,hit2_180,death180,stressed90,period,half,oldnew'];
const fmt = (x) => (x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)) ? '' : String(x));
const srcMix = (s) => (s === null ? 'unknown' : s >= 0.5 ? 'dex_majority' : 'cex_majority');
amb('Descriptive subset "source mix": share of NQ (at the underlying day) from DEX-buyer nodes (4.2), >= 0.5 -> dex_majority, else cex_majority.');
for (const VS of VSTATE) {
  const { V, evs } = VS; const gi = V.gi; const u = V.u;
  const recs = [];
  for (const ev of evs) {
    const tk = TK[ev.ti]; const c = ev.c; const q = ev.q;
    const oc = ocAt(tk, c);
    let ctlB = []; let unmatchedB = false; const pY = pctOf(tk, c);
    if (pY === null) unmatchedB = true; else {
      const cands = [];
      for (const z of TK) { if (z.ti === tk.ti) continue; const dd = c - DAY0; if (!z.evalMask[dd]) continue; if (!sigFalseRange(z, gi, c - 30, c)) continue; const pz = pctOf(z, c); if (pz === null) continue; cands.push({ z, pz }); }
      shuffle(cands, mulberry32(1000000000 + 1000000 * u + q));
      const keyed = cands.map((cd, j) => ({ cd, j, dist: Math.abs(cd.pz - pY) })); keyed.sort((a, b) => (a.dist - b.dist) || (a.j - b.j));
      ctlB = keyed.slice(0, 5).map((x) => ({ tk: x.cd.z, d: c, oc: ocAt(x.cd.z, c) }));
      if (!ctlB.length) unmatchedB = true;
    }
    const candA = [];
    for (let dp = c - 180; dp <= c + 180; dp++) { const ad = Math.abs(dp - c); if (ad < 60) continue; const dd = dp - DAY0; if (dd < 0 || dd >= ND || !tk.evalMask[dd]) continue; if (!sigFalseRange(tk, gi, dp - 30, dp)) continue; candA.push(dp); }
    shuffle(candA, mulberry32(1500000000 + 1000000 * u + q));
    const ctlA = candA.slice(0, 5).map((dp) => ({ tk, d: dp, oc: ocAt(tk, dp) }));
    const ins = tk.instDay[c - DAY0];
    const info = tk.evInfo.get(`${gi}|${c}`);
    recs.push({ ev, tk, oc, ctlB, ctlA, unmatchedB, unmatchedA: !ctlA.length, period: periodOf(ev.e), half: tk.half, oldnew: tk.oldnew, inst: ins.ser.kind, info, segEnd: oc.segEnd });
  }
  const line = (role, q, tk, d, oc) => `${V.fam},${V.id},${role},${q},${tk.base},${d},${d + 1},${oc.inst},${oc.P0},${OUTKEYS.map((k) => fmt(ocVal(oc, k))).join(',')},${periodOf(d + 1)},${tk.half},${tk.oldnew}`;
  for (const R0 of recs) { csvEvents.push(line('event', R0.ev.q, R0.tk, R0.ev.c, R0.oc)); for (const c of R0.ctlA) csvEvents.push(line('ctl_a', R0.ev.q, c.tk, c.d, c.oc)); for (const c of R0.ctlB) csvEvents.push(line('ctl_b', R0.ev.q, c.tk, c.d, c.oc)); }
  const itemsFor = (key, ctype) => {
    const items = [];
    for (const R0 of recs) {
      const y = ocVal(R0.oc, key); if (y === null) continue;
      const cs = (ctype === 'b' ? R0.ctlB : R0.ctlA).map((c) => ocVal(c.oc, key)).filter((x) => x !== null); if (!cs.length) continue;
      let s = 0; for (const x of cs) s += x; const cm = s / cs.length;
      items.push({ q: R0.ev.q, Y: y, cm, d: y - cm, tok: R0.tk.base, mon: monthKey(R0.ev.c), period: R0.period, half: R0.half, oldnew: R0.oldnew, year: yearOfDay(R0.ev.c), lq: R0.tk.liqQuartile, born: R0.tk.born, inst: R0.inst, pc: R0.info.price_context, delisted: R0.tk.delisted, mix: srcMix(R0.info.dexShare) });
    }
    return items;
  };
  const primB = itemsFor('x90', 'b'), primA = itemsFor('x90', 'a');
  const stB = stats(primB), stA = stats(primA);
  const subDefs = { R: (x) => x.period === 'R', H: (x) => x.period === 'H', K1: (x) => x.half === 'K1', K2: (x) => x.half === 'K2', OLD: (x) => x.oldnew === 'OLD', NEW: (x) => x.oldnew === 'NEW' };
  const subsets = {}, subsetsRaw = {};
  for (const [nm, fn] of Object.entries(subDefs)) { subsetsRaw[nm] = { b: stats(primB.filter(fn)), a: stats(primA.filter(fn)) }; subsets[nm] = { b: rs(subsetsRaw[nm].b), a: rs(subsetsRaw[nm].a) }; }
  const grp = (keyF) => { const o = {}; const keys = [...new Set(primB.map(keyF).concat(primA.map(keyF)))].sort((a, b) => (typeof a === 'number' ? a - b : cmpStr(String(a), String(b)))); for (const k of keys) o[k] = { b: rs(stats(primB.filter((x) => keyF(x) === k))), a: rs(stats(primA.filter((x) => keyF(x) === k))) }; return o; };
  const desc = { byYear: grp((x) => x.year), byLiqQuartile: grp((x) => x.lq), bornVsOlder: grp((x) => (x.born ? 'born' : 'older')), instrument: grp((x) => x.inst), priceContext: grp((x) => x.pc), delistedAtEnd: grp((x) => (x.delisted ? 'delisted' : 'not_delisted')), sourceMix: grp((x) => x.mix) };
  const other = {}; for (const k of OUTKEYS) { if (k === 'x90') continue; other[k] = { b: rs(stats(itemsFor(k, 'b'))), a: rs(stats(itemsFor(k, 'a'))) }; }
  const rates = {};
  for (const k of ['hit2_180', 'death180']) { rates[k] = {}; for (const ct of ['b', 'a']) { const it = itemsFor(k, ct); const ps = it.length ? meanOf(it.map((x) => x.Y)) : null; const pcl = it.length ? meanOf(it.map((x) => x.cm)) : null; rates[k][ct] = { n: it.length, event_rate: r8(ps), control_rate: r8(pcl), OR: r8(orOf(ps, pcl)) }; } }
  let not3;
  { const h = primB.filter((x) => x.period === 'H'); const byTok = new Map(); for (const x of h) byTok.set(x.tok, (byTok.get(x.tok) || 0) + x.d); const toks = [...byTok.entries()].sort((a, b) => (b[1] - a[1]) || cmpStr(a[0], b[0])); const drop = new Set(toks.slice(0, 3).map((x) => x[0])); const rest = h.filter((x) => !drop.has(x.tok)); let s = 0; for (const x of rest) s += x.d; not3 = { H_tokens: toks.length, dropped: [...drop], n_rest: rest.length, m_rest: rest.length ? s / rest.length : null }; }
  const per = TK.map((tk) => tk.evOf[gi]);
  const noAt = [], aggAt = [], exfAt = [], nqUsd = [], nqPct = [];
  for (const R0 of recs) { const I = R0.info; noAt.push(I.NO); aggAt.push(I.AGG); exfAt.push(I.EXF); for (const x of I.nqUsd) nqUsd.push(x); for (const x of I.nqPct) nqPct.push(x); }
  const cntBy = (arr, fn) => arr.filter(fn).length;
  const evByYear = {}; for (const e of evs) { const y = yearOfDay(e.c); evByYear[y] = (evByYear[y] || 0) + 1; }
  const baseRates = {
    sig_days: per.reduce((s, x) => s + x.sigDays, 0), episodes: per.reduce((s, x) => s + x.episodes, 0), events: evs.length, cooldown_skipped: per.reduce((s, x) => s + x.cooldown, 0),
    unmatched_b: recs.filter((r) => r.unmatchedB).length, unmatched_a: recs.filter((r) => r.unmatchedA).length, usable_b: primB.length, usable_a: primA.length,
    usable_b_by: Object.fromEntries(Object.entries(subDefs).map(([k, fn]) => [k, cntBy(primB, fn)])), usable_a_by: Object.fromEntries(Object.entries(subDefs).map(([k, fn]) => [k, cntBy(primA, fn)])),
    events_by_period: { R: recs.filter((r) => r.period === 'R').length, H: recs.filter((r) => r.period === 'H').length }, events_by_oldnew: { OLD: recs.filter((r) => r.oldnew === 'OLD').length, NEW: recs.filter((r) => r.oldnew === 'NEW').length }, events_by_year: evByYear,
    tokens_with_events: new Set(evs.map((e) => e.base)).size, usable_b_tokens: new Set(primB.map((x) => x.tok)).size,
    median_NO: r8(median(noAt)), median_AGG_pct: r8(median(aggAt)), median_EXF_pct: r8(median(exfAt)), median_whale_NQ_usd: r8(median(nqUsd)), median_whale_NQ_pct: r8(median(nqPct)),
  };
  RES.push({ V, gi, u, recs, primB, primA, stB, stA, ciB: bootstrapCI(primB, u), subsets, subsetsRaw, desc, other, rates, not3, baseRates });
  log(`stats ${V.id}: events=${evs.length} usable_b=${primB.length} m_b=${stB.m === null ? null : stB.m.toFixed(4)} p=${stB.p.toFixed(4)} m_a=${stA.m === null ? null : stA.m.toFixed(4)}`);
}
amb('Control (b) "stable sort by |pct_Z - pct_Y|": ties keep the shuffled order. Control (a) candidates: all days c\' with 60 <= |c\' - c| <= 180 on both sides, ascending, then shuffled.');
amb('Subset "delisted vs not": universe.tokens[].delisted of the event token (70 tokens). Rates (Hit2_180, Death180): over events usable for that outcome and control type.');
const resByGi = new Map(RES.map((r) => [r.gi, r]));
// BH per family
const BH = {};
for (const fam of FAMS) {
  const rr = RES.filter((r) => r.V.fam === fam);
  const ord = rr.slice().sort((a, b) => (a.stB.p - b.stB.p) || (a.V.v - b.V.v));
  let kStar = 0; ord.forEach((x, i) => { if (x.stB.p <= 0.05 * (i + 1) / 16) kStar = i + 1; });
  BH[fam] = { q: 0.05, m: 16, k_star: kStar, set: ord.slice(0, kStar).map((x) => x.V.id), _set: new Set(ord.slice(0, kStar).map((x) => x.V.v)) };
}

// ---------------------------------------------------------------- null (section 8)
function eventsFromDays(days) { const ev = []; let prev = -1e9, lastEv = -1e9; for (const d of days) { if (d - prev > 30) { if (!(lastEv >= d - 89 && lastEv <= d - 1)) { ev.push(d); lastEv = d; } } prev = d; } return ev; }
const sigDaysOf = TK.map((tk) => ALLV.map((V) => { const s = tk.sig[V.gi]; const out = []; for (let dd = 0; dd < ND; dd++) if (s[dd] && tk.evalMask[dd]) out.push(DAY0 + dd); return out; }));
function runNull(V, onlyNew, seedBase) {
  const gi = V.gi;
  const elig = TK.map((tk) => { if (onlyNew && tk.oldnew !== 'NEW') return 0; const M = DLAST_EVAL - tk.aY + 1; return M >= 360 ? M : 0; });
  let sR = 0, nR = 0;
  for (const ev of VSTATE[gi].evs) { if (!elig[ev.ti]) continue; const x = TK[ev.ti].x90[ev.c - DAY0]; if (!Number.isNaN(x)) { sR += x; nR++; } }
  const Treal = nR ? sR / nR : null;
  const Tr = [];
  for (let rep = 1; rep <= 100; rep++) {
    const rng = mulberry32(seedBase + 1000 * V.u + rep);
    const evsR = [];
    for (const tk of TK) {
      const M = elig[tk.ti]; if (!M) continue;
      const s = 90 + Math.floor(rng() * (M - 179));
      const tgt = [];
      for (const src of sigDaysOf[tk.ti][gi]) { if (src < tk.aY || src > DLAST_EVAL) continue; const d = tk.aY + ((src - tk.aY + s) % M); if (tk.evalMask[d - DAY0]) tgt.push(d); }
      tgt.sort(cmpNum);
      for (const d of eventsFromDays(tgt)) evsR.push({ ti: tk.ti, base: tk.base, d });
    }
    evsR.sort((a, b) => (a.d - b.d) || cmpStr(a.base, b.base));
    let s = 0, n = 0; for (const e of evsR) { const x = TK[e.ti].x90[e.d - DAY0]; if (!Number.isNaN(x)) { s += x; n++; } }
    Tr.push({ r: rep, T: n ? s / n : null, events: evsR.length, complete: n });
  }
  const vals = Tr.map((x) => x.T).filter((x) => x !== null).sort(cmpNum);
  const ge = Treal === null ? null : Tr.filter((x) => x.T !== null && x.T >= Treal).length;
  const pnull = Treal === null ? 1 : (1 + ge) / 101;
  return { v: V.v, id: V.id, T_real: r8(Treal), n_real: nR, p_null: r8(pnull), _p: pnull, min: r8(vals[0]), median: vals.length === 100 ? r8((vals[49] + vals[50]) / 2) : null, q95: vals.length === 100 ? r8(vals[94]) : null, max: r8(vals[vals.length - 1]), mean_events: r8(meanOf(Tr.map((x) => x.events))), replicates: Tr.map((x) => ({ r: x.r, T: r8(x.T), events: x.events, complete: x.complete })) };
}
amb('Null: the inverse of the plan\'s shift is applied to the sparse SIG* days (target = a_Y + ((src - a_Y + s) mod M_Y)), identical to SIG\'(d) = SIG(a_Y + ((d - a_Y - s) mod M_Y)); targets that are not evaluable vanish; a replicate with no complete event has T = null and does not count as >= T_real; if T_real is null p_null = 1.');
const NULLRES = new Map(), NULLNEW = new Map();
for (const V of ALLV) {
  if (!FAMS.includes(V.fam)) continue;
  NULLRES.set(V.gi, runNull(V, false, 1800000000));
  if (V.fam === 'P') NULLNEW.set(V.gi, runNull(V, true, 1850000000));
}
log('null done');

// ---------------------------------------------------------------- portfolio (section 9)
const CELLS = [{ id: 'R', sd: 19083, ed: TSTAR - 1, sel: () => true }, { id: 'H', sd: TSTAR, ed: DAYN, sel: () => true }, { id: 'K1', sd: 19083, ed: DAYN, sel: (tk) => tk.half === 'K1' }, { id: 'K2', sd: 19083, ed: DAYN, sel: (tk) => tk.half === 'K2' }, { id: 'NEW', sd: 19083, ed: DAYN, sel: (tk) => tk.oldnew === 'NEW' }];
const isFirstOfMonth = (d) => new Date(d * D).getUTCDate() === 1;
function metricsOf(eq, cell) {
  const N = cell.ed - cell.sd + 1; const Eend = eq[eq.length - 1];
  const cagr = Eend > 0 ? Math.pow(Eend, 365.25 / N) - 1 : -1;
  let peak = 1, dd = 0; for (const x of eq) { if (x > peak) peak = x; const v = x / peak - 1; if (v < dd) dd = v; }
  const years = {}; let prev = 1;
  for (let i = 0; i < eq.length; i++) { const d = cell.sd + i; const y = yearOfDay(d); const last = i === eq.length - 1 || yearOfDay(d + 1) !== y; if (last) { years[y] = r8(eq[i] / prev - 1); prev = eq[i]; } }
  return { cagr, maxdd: dd, end_equity: Eend, years };
}
function runVariantPortfolio(evs, cell, stressed) {
  const cand = new Map();
  for (const ev of evs) { const tk = TK[ev.ti]; if (!cell.sel(tk)) continue; const t = ev.e; if (t < cell.sd || t > cell.ed) continue; if (!cand.has(t)) cand.set(t, []); const pct = pctOf(tk, ev.c); cand.get(t).push({ ev, tk, pri: pct === null ? -1 : pct }); }
  for (const l of cand.values()) l.sort((a, b) => (b.pri - a.pri) || cmpStr(a.tk.base, b.tk.base));
  let cash = 1, prevEq = 1; const pos = []; const closed = []; const eq = []; const share = []; let openSum = 0;
  const finish = (p, t, px, reason, proceeds) => { cash += proceeds; p.exitDay = t; p.exitPx = px; p.reason = reason; p.proceeds = proceeds; closed.push(p); };
  for (let t = cell.sd; t <= cell.ed; t++) {
    for (let j = pos.length - 1; j >= 0; j--) { const p = pos[j]; if (p.exitRow >= 0 && p.ser.day[p.exitRow] === t) { const px = p.ser.o[p.exitRow]; finish(p, t, px, 'hold', p.qty * px * (1 - COST)); pos.splice(j, 1); } }
    const list = cand.get(t);
    if (list) {
      const Tpos = prevEq / 10;
      for (const c of list) {
        if (pos.length >= 10) break; if (pos.some((p) => p.tk.ti === c.tk.ti)) continue;
        const S2 = Math.min(Tpos, cash); if (S2 < Tpos / 2) break;
        const ins = c.tk.instDay[c.ev.c - DAY0]; const ser = ins.ser; const er = ins.i + 1; const open = ser.o[er];
        const qty = S2 * (1 - COST) / open; cash -= S2;
        const segE = ser.segs[ser.segOf[er]].e; let exitRow = -1; for (let k = er; k <= segE; k++) if (ser.day[k] >= t + 90) { exitRow = k; break; }
        pos.push({ tk: c.tk, ser, er, entryDay: t, entryPx: open, qty, S: S2, exitRow, segE, funding: 0, lastClose: open });
      }
    }
    for (let j = pos.length - 1; j >= 0; j--) {
      const p = pos[j]; const i = p.ser.rowOfDay[t];
      if (i >= 0 && i >= p.er && i <= p.segE) { p.lastClose = p.ser.c[i]; if (p.ser.kind === 'perp') { const fp = p.qty * p.ser.c[i] * p.ser.f[i]; cash -= fp; p.funding += fp; } }
      if (p.exitRow < 0 && p.ser.day[p.segE] === t && p.ser.segs[p.ser.segOf[p.er]].end !== 'end_of_data') {
        const end = p.ser.segs[p.ser.segOf[p.er]].end; const cb = p.ser.c[p.segE];
        const zero = stressed && (end === 'delisted' || end === 'cut');
        finish(p, t, zero ? 0 : cb, end, zero ? 0 : p.qty * cb * (1 - COST)); pos.splice(j, 1);
      }
    }
    let inv = 0; for (const p of pos) inv += p.qty * p.lastClose;
    const e = cash + inv; eq.push(e); share.push(e > 0 ? inv / e : 0); openSum += pos.length; prevEq = e;
  }
  for (const p of pos) { p.exitDay = cell.ed; p.exitPx = p.lastClose; p.reason = 'period_end'; p.proceeds = p.qty * p.lastClose * (1 - COST); closed.push(p); }
  closed.sort((a, b) => (a.entryDay - b.entryDay) || cmpStr(a.tk.base, b.tk.base));
  for (const p of closed) { p.pnl = p.proceeds - p.S - p.funding; p.ret = p.pnl / p.S; const zeroed = p.reason === 'delisted' || p.reason === 'cut'; p.pnlStressed = zeroed ? -p.S - p.funding : p.pnl; }
  return { eq, share, closed, meanOpen: openSum / eq.length };
}
amb('Portfolio: at a segment end before the 90-day exit the position (after that day\'s perp funding) is sold at close_b on day(b); positions open at the cell end are marked at the last close in equity and listed with reason period_end (exit cost only in position statistics). Priority pct = liquidity pct of the month of the event day c.');
function runEW(cell) {
  const toks = TK.filter((tk) => cell.sel(tk));
  let cash = 1; let hold = []; const eq = [];
  for (let t = cell.sd; t <= cell.ed; t++) {
    if (t === cell.sd || isFirstOfMonth(t)) {
      const elig = []; for (const tk of toks) { if (tk.aY > t) continue; const ins = instOf(tk.P, t); if (ins) elig.push({ tk, ins }); }
      const valAtOpen = (h) => { const i = h.ser.rowOfDay[t]; return (i >= 0 && i <= h.segE && i >= h.s0) ? h.ser.o[i] : h.lastClose; };
      let V = cash; const curM = new Map(); for (const h of hold) { const v = h.qty * valAtOpen(h); V += v; const key = `${h.tk.base}|${h.ser.kind}`; curM.set(key, (curM.get(key) || 0) + v); }
      if (V > 0) {
        const n = elig.length; const tgt = new Map(elig.map((x) => [`${x.tk.base}|${x.ins.ser.kind}`, 1 / n]));
        let TO = 0; const keys = new Set([...curM.keys(), ...tgt.keys()]); for (const k of [...keys].sort(cmpStr)) TO += Math.abs((tgt.get(k) || 0) - (curM.get(k) || 0) / V);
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
amb('EW benchmark: holdings keyed by (token, instrument); turnover over the union of keys; a holding without a row on a rebalance day is valued (and sold) at its last close (as v1 builder B).');
function runBTC(cell) { const eq = []; const qty = (1 - COST) / BTC.o[cell.sd]; for (let t = cell.sd; t <= cell.ed; t++) eq.push(qty * BTC.c[t]); return eq; }
function roundM(m) { const o = {}; for (const [k, v] of Object.entries(m)) o[k] = typeof v === 'number' ? r8(v) : v; return o; }
const PORT = { cells: {}, variants: [] };
const ewEq = {}, ewM = {}, btcM = {};
for (const cell of CELLS) { const ew = runEW(cell); ewEq[cell.id] = ew; ewM[cell.id] = metricsOf(ew, cell); btcM[cell.id] = metricsOf(runBTC(cell), cell); PORT.cells[cell.id] = { start: isoDay(cell.sd), end: isoDay(cell.ed), EW: roundM(ewM[cell.id]), BTC: roundM(btcM[cell.id]) }; }
const posLines = ['family,id,cell,base,entry_day,entry_px,qty,exit_day,exit_px,reason,net_ret,pnl,pnl_stressed'];
const PORTRAW = new Map();
for (const V of ALLV) {
  if (!(FAMS.includes(V.fam) || V.fam === 'M1' || V.fam === 'LOOSE')) continue;
  const evs = VSTATE[V.gi].evs; const out = { family: V.fam, v: V.v, id: V.id, cells: {} }; const raw = {};
  for (const cell of CELLS) {
    const main = runVariantPortfolio(evs, cell, false); const str = runVariantPortfolio(evs, cell, true);
    const ew = ewEq[cell.id]; const ex = [1]; for (let i = 1; i < ew.length; i++) ex.push(ex[i - 1] * (1 + main.share[i - 1] * (ew[i] / ew[i - 1] - 1)));
    const cl = main.closed; const rets = cl.map((p) => p.ret); const pnls = cl.map((p) => p.pnl);
    const tot = pnls.reduce((s, x) => s + x, 0); const top5 = pnls.slice().sort((a, b) => b - a).slice(0, 5).reduce((s, x) => s + x, 0);
    const byReason = {}; for (const p of cl) { const b = byReason[p.reason] || (byReason[p.reason] = { n: 0, sumRet: 0 }); b.n++; b.sumRet += p.ret; }
    for (const k of Object.keys(byReason)) byReason[k] = { n: byReason[k].n, mean_ret: r8(byReason[k].sumRet / byReason[k].n) };
    const mMain = metricsOf(main.eq, cell), mStr = metricsOf(str.eq, cell), mEx = metricsOf(ex, cell);
    raw[cell.id] = { cagr: mMain.cagr, maxdd: mMain.maxdd, cagrS: mStr.cagr, cagrEx: mEx.cagr, n: cl.length };
    out.cells[cell.id] = { main: roundM(mMain), stressed: roundM(mStr), EW_x: roundM(mEx), positions_opened: cl.length, mean_open_positions: r8(main.meanOpen), mean_invested_share: r8(meanOf(main.share)), pct_winning: cl.length ? r8(cl.filter((p) => p.ret > 0).length / cl.length) : null, mean_ret: r8(meanOf(rets)), median_ret: r8(median(rets)), max_ret: cl.length ? r8(Math.max(...rets)) : null, top5_share: tot > 0 ? r8(top5 / tot) : null, total_pnl: r8(tot), top5_pnl: r8(top5), exits_by_reason: byReason };
    cl.forEach((p) => { posLines.push(`${V.fam},${V.id},${cell.id},${p.tk.base},${p.entryDay},${p.entryPx},${p.qty},${p.exitDay},${p.exitPx},${p.reason},${p.ret},${p.pnl},${p.pnlStressed}`); });
  }
  PORTRAW.set(V.gi, raw); PORT.variants.push(out);
}
log('portfolio done');

// ---------------------------------------------------------------- PASS (section 11), NEW confirmation, would-meet
const fmtRes = (r) => ({
  family: r.V.fam, v: r.V.v, id: r.V.id, u: r.u, n: r.stB.n, G_tok: r.stB.G_tok, G_mon: r.stB.G_mon, m_b: r8(r.stB.m), t: r4(r.stB.t), p: r8(r.stB.p), df: r.stB.df ?? null, flagged: r.stB.flagged, ci: r.ciB ? r.ciB.map(r8) : null, bh: FAMS.includes(r.V.fam) ? BH[r.V.fam]._set.has(r.V.v) : null,
  m_a: r8(r.stA.m), t_a: r4(r.stA.t), p_a: r8(r.stA.p), n_a: r.stA.n, subsets: r.subsets, descriptive_subsets: r.desc, rates: r.rates, other_outcomes: r.other, not_three_coins: { ...r.not3, m_rest: r8(r.not3.m_rest) }, base_rates: r.baseRates,
});
const RESULTS = { plan: PLAN, builder: 'B', T_star: isoDay(TSTAR), BH: Object.fromEntries(FAMS.map((f) => [f, { q: 0.05, m: 16, k_star: BH[f].k_star, set: BH[f].set }])), families: { P: [], D: [], C: [], E: [] }, references: { M1: [], LOOSE: [], NOHOLD: [], SM: [] }, pass: [], pass_not_confirmed_on_new: [], new_confirmation: [], korysno: [], lenient: { P: [], D: [], C: [], E: [] }, would_meet: { D: [], C: [], E: [] } };
const mPos = (x) => x.m !== null && x.m > 0;
for (const r of RES) {
  const o = fmtRes(r);
  if (FAMS.includes(r.V.fam)) {
    const v = r.V.v; const reasons = []; const sb = r.subsetsRaw;
    if (!(mPos(r.stB) && BH[r.V.fam]._set.has(v))) reasons.push(`1: pooled m_b=${r8(r.stB.m)} p=${r8(r.stB.p)} bh=${BH[r.V.fam]._set.has(v)}`);
    for (const k of ['R', 'H', 'K1', 'K2']) { const s = sb[k].b; if (!(s.n >= 15 && mPos(s))) reasons.push(`2: ${k} n=${s.n} m_b=${r8(s.m)}`); }
    const aH = sb.H.a; if (!(mPos(r.stA) && aH.n >= 15 && mPos(aH))) reasons.push(`3: m_a=${r8(r.stA.m)} H n=${aH.n} m_a_H=${r8(aH.m)}`);
    const nl = NULLRES.get(r.gi); if (!(nl._p <= 0.05)) reasons.push(`4: p_null=${nl.p_null}`);
    if (r.not3.H_tokens < 4 || !(r.not3.m_rest !== null && r.not3.m_rest > 0)) reasons.push(`5: H tokens=${r.not3.H_tokens} m_rest=${r8(r.not3.m_rest)}`);
    const Pr = PORTRAW.get(r.gi);
    for (const c of ['R', 'H', 'K1', 'K2']) if (!(Pr[c].cagr > ewM[c].cagr)) reasons.push(`6: ${c} CAGR=${r8(Pr[c].cagr)} <= EW ${r8(ewM[c].cagr)}`);
    if (!(Pr.H.cagr > 0)) reasons.push(`6: H CAGR=${r8(Pr.H.cagr)} <= 0`);
    if (!(Pr.H.cagrS > ewM.H.cagr)) reasons.push(`6: H stressed CAGR=${r8(Pr.H.cagrS)} <= EW ${r8(ewM.H.cagr)}`);
    if (!(Pr.H.cagr > Pr.H.cagrEx)) reasons.push(`6: H CAGR=${r8(Pr.H.cagr)} <= EW_x ${r8(Pr.H.cagrEx)}`);
    const ntok = new Set(r.primB.map((x) => x.tok)).size; if (!(r.primB.length >= 30 && ntok >= 10)) reasons.push(`7: usable=${r.primB.length} tokens=${ntok}`);
    const meets = reasons.length === 0;
    o.fail_reasons = reasons; o.null = { p_null: nl.p_null, T_real: nl.T_real };
    const len = mPos(r.stB) && r.stB.p < 0.05 && mPos(sb.R.b) && mPos(sb.H.b) && nl._p <= 0.10;
    o.lenient = len; if (len) RESULTS.lenient[r.V.fam].push(o.id);
    if (r.V.fam === 'P') {
      o.pass = meets;
      // NEW-token confirmation
      const nb = sb.NEW.b; const nn = NULLNEW.get(r.gi); const nr = [];
      if (!(mPos(nb) && nb.n >= 15)) nr.push(`NEW m_b=${r8(nb.m)} n=${nb.n}`);
      if (!(nb.p < 0.05)) nr.push(`NEW p=${r8(nb.p)}${nb.flagged ? ' (small sample: t null, p=1)' : ''}`);
      if (!(nn._p <= 0.10)) nr.push(`p_null_new=${nn.p_null}`);
      if (!(Pr.NEW.cagr > ewM.NEW.cagr)) nr.push(`NEW CAGR=${r8(Pr.NEW.cagr)} <= EW ${r8(ewM.NEW.cagr)}`);
      if (!(Pr.NEW.cagr > Pr.NEW.cagrEx)) nr.push(`NEW CAGR=${r8(Pr.NEW.cagr)} <= EW_x ${r8(Pr.NEW.cagrEx)}`);
      o.new_confirmation = { confirmed: nr.length === 0, fail_reasons: nr, p_null_new: nn.p_null, T_real_new: nn.T_real };
      if (nr.length === 0) RESULTS.new_confirmation.push(o.id);
      if (meets) {
        if (nr.length === 0) RESULTS.pass.push(o.id); else RESULTS.pass_not_confirmed_on_new.push(o.id);
        if (Pr.H.cagr > btcM.H.cagr && Pr.H.maxdd >= ewM.H.maxdd) RESULTS.korysno.push(o.id);
      }
    } else { o.would_meet_rule = meets; if (meets) RESULTS.would_meet[r.V.fam].push(o.id); if (r.V.fam === 'E') o.label = 'знайдено заднім числом (post-hoc)'; }
    RESULTS.families[r.V.fam].push(o);
  } else RESULTS.references[r.V.fam].push(o);
}
amb('PASS list = P variants meeting rules 1-7 AND the NEW-token confirmation; variants meeting 1-7 without it are listed in pass_not_confirmed_on_new («пройшло, але не підтвердилось на нових монетах»). korysno evaluated for every variant meeting rules 1-7.');
// whole-universe base rates (7.5)
{
  const wcAll = []; for (const tk of TK) for (const x of tk.whaleCounts) wcAll.push(x);
  const noSh = {}; for (let wt = 0; wt < 4; wt++) { const key = `W${WS[wt >> 1]}_${TIERS[wt & 1].id}`; let n = 0; const c = { 1: 0, 2: 0, 3: 0 }; for (const tk of TK) { n += tk.noShare[wt].n; for (const q of [1, 2, 3]) c[q] += tk.noShare[wt].c[q]; } noSh[key] = { token_days: n, NO_P_ge1: r8(c[1] / n), NO_P_ge2: r8(c[2] / n), NO_P_ge3: r8(c[3] / n) }; }
  const perWT = (arr) => Object.fromEntries([0, 1, 2, 3].map((wt) => [`W${WS[wt >> 1]}_${TIERS[wt & 1].id}`, arr[wt]]));
  RESULTS.base_rates_all_token_days = {
    evaluable_token_days: wcAll.length, whale_star_per_token_day_median: median(wcAll), whale_star_per_token_day_p90: quantNR(wcAll, 0.9), NO_P_shares: noSh,
    ACC_star_records: perWT(gstats.accRecords), ACC_star_by_source_family: perWT(gstats.familyRecords), CONF_records: perWT(gstats.confRecords), CONF_by_source_family: perWT(gstats.confFamily), not_confirmed_first_failing_condition: perWT(gstats.confFail),
    LOOSE_ACC_records: perWT(gstats.looseRecords), removed_vs_LOOSE_records_first_failing_strict_rule: perWT(gstats.removedVsLoose), removed_vs_LOOSE_distinct_token_addresses: perWT(gstats.removedAddrVsLoose.map((o) => Object.fromEntries(Object.entries(o).map(([k, s]) => [k, s.size])))), removed_vs_LOOSE_distinct_addresses: perWT(gstats.removedAddrOnlyVsLoose.map((o) => Object.fromEntries(Object.entries(o).map(([k, s]) => [k, s.size])))) /* comparator fix r1 */,
    strict_market_ACC_records: perWT(gstats.smAcc), strict_market_CONF_records: perWT(gstats.smConf),
  };
}
amb('7.5 WHALE* count per evaluable token-day: every address of the token passing rules 1-8 with SE at d and WHALE* size (U2_Y addresses and others that can reach the USD floor). 90th percentile = nearest rank.');
amb('Removal counts vs LOOSE: LOOSE ACC records (evaluable days) that are not ACC* records, classified by the first failing strict rule in the order GHUB, PT_Y, PT_all, CAP (counts of records and of distinct token-address pairs).');

// ---------------------------------------------------------------- purity aggregation (section 10)
const PUR = { reference_v1_audit: { events: 884, fromEx90_majority: 755, returned90_majority: 529, dexBuyer_majority: 84 }, variants: {}, families: {}, events: [] };
const PFIELDS = ['fromEx90', 'freshCex', 'returned90', 'returned90_afterEntry', 'dexBuyer', 'dexFamilyShare', 'laterHub'];
const purAgg = (list) => {
  const o = { events: list.length, mean: {}, majority_share: {}, majority_count: {} };
  for (const f of PFIELDS) { const vals = list.map((x) => x[f]).filter((x) => x !== null); o.mean[f] = r8(meanOf(vals)); const mj = list.filter((x) => x[f] !== null && x[f] >= 0.5).length; o.majority_count[f] = mj; o.majority_share[f] = list.length ? r8(mj / list.length) : null; }
  o.mean.owners = r8(meanOf(list.map((x) => x.owners))); o.mean.wallets = r8(meanOf(list.map((x) => x.wallets))); o.mean.walletsPerOwnerMean = r8(meanOf(list.map((x) => x.walletsPerOwnerMean).filter((x) => x !== null))); o.max_walletsPerOwner = list.length ? Math.max(...list.map((x) => x.walletsPerOwnerMax)) : null; o.mean.maxLshare = r8(meanOf(list.map((x) => x.maxLshare)));
  o.sharedHotWallet_count = list.filter((x) => x.sharedHotWallet).length; o.sharedHotWallet_share = list.length ? r8(o.sharedHotWallet_count / list.length) : null;
  return o;
};
for (const fam of ['P', 'D', 'C', 'E', 'LOOSE']) {
  const dedup = new Map();
  for (const V of ALLV.filter((x) => x.fam === fam)) {
    const list = [];
    for (const ev of VSTATE[V.gi].evs) { const pr = PURITY.get(`${V.gi}|${ev.base}|${ev.c}`); const rec = { family: fam, id: V.id, v: V.v, q: ev.q, base: ev.base, c: ev.c, e: ev.e, ...pr }; list.push(rec); PUR.events.push(Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, typeof x === 'number' && !Number.isInteger(x) ? r8(x) : x]))); const key = `${ev.base}|${ev.c}`; const prev = dedup.get(key); if (!prev || V.v < prev.v) dedup.set(key, rec); }
    PUR.variants[V.id] = purAgg(list);
  }
  const all = [...dedup.values()];
  PUR.families[fam] = { dedup_by_base_c_lowest_variant: purAgg(all), entries_le_20698: purAgg(all.filter((x) => x.e <= 20698)) };
}
{
  const g0 = PUR.families.P.entries_le_20698;
  const r90 = g0.majority_share.returned90_afterEntry, lh = g0.majority_share.laterHub;
  PUR.validity_gate = { events: g0.events, returned90_afterEntry_majority_share: r90, laterHub_majority_share: lh, captures_holders: g0.events > 0 && r90 !== null && lh !== null && g0.majority_count.returned90_afterEntry / g0.events <= 0.20 && g0.majority_count.laterHub / g0.events <= 0.10, rule: 'deduplicated P events with entry <= 2026-09-02: returned90_afterEntry majority share <= 20% and laterHub majority share <= 10%' };
}
amb('Validity gate with zero deduplicated P events (entries <= 2026-09-02): reported as captures_holders = false (nothing to qualify).');

// ---------------------------------------------------------------- watchlist (section 12)
const WATCH = { as_of: '2026-11-30', note: 'Це не рекомендація купувати. Якщо жоден варіант P не пройшов, список лише показує монети, які зараз підходять під шаблон, що НЕ обіграв контролі; якщо пройшов - це кандидат для окремого планового паперового тесту, не для реальних грошей. «Очікує підтвердження» - ще не сигнал.', passed_P_variants: RESULTS.pass, tokens: [] };
for (const tk of TK) {
  if (!tk.watch.variants) continue;
  const dd = ND - 1;
  WATCH.tokens.push({ base: tk.base, contract: tk.contract, oldnew: tk.oldnew, evaluated_20261130: tk.watchOK === 1, c_20261130: tk.watchOK ? tk.cDay[dd] : null, liquidity_pct: pctOf(tk, DAYN), variants: tk.watch.variants });
}

// ---------------------------------------------------------------- outputs
meta.run_time = { started: new Date(T_START).toISOString(), seconds: Math.round((Date.now() - T_START) / 1000) };
meta.ambiguities = ambiguities;
const eventsJson = {
  meta,
  variants: RES.map((r) => ({ family: r.V.fam, v: r.V.v, id: r.V.id, u: r.u, base_rates: r.baseRates, events: r.recs.map((R0) => { const I = R0.info; return { q: R0.ev.q, base: R0.tk.base, d_und: I.d_und, d_und_iso: isoDay(I.d_und), c: R0.ev.c, c_iso: isoDay(R0.ev.c), e: R0.ev.e, instrument: R0.inst, P0: R0.oc.P0, NO: I.NO, wallets: I.wallets, AGG: r8(I.AGG), EXF: r8(I.EXF), period: R0.period, half: R0.half, oldnew: R0.oldnew, price_context: I.price_context === 'flat_down' ? 'flat/down' : I.price_context /* comparator fix r1: label of v1 section 4.2 */, dex_share: r8(I.dexShare) }; }) })),
};
fs.writeFileSync(path.join(ANA_O, 'events_B.json'), JSON.stringify(eventsJson));
fs.writeFileSync(path.join(ANA_O, 'results_B.json'), JSON.stringify(RESULTS, null, 1));
fs.writeFileSync(path.join(ANA_O, 'null_B.json'), JSON.stringify({ plan: PLAN, builder: 'B', variants: [...NULLRES.entries()].map(([gi, x]) => { const { _p, ...y } = x; const V = ALLV[gi]; const o = { family: V.fam, ...y }; if (NULLNEW.has(gi)) { const { _p: _q, ...z } = NULLNEW.get(gi); o.new_only = z; } return o; }) }));
fs.writeFileSync(path.join(ANA_O, 'portfolio_B.json'), JSON.stringify(PORT, null, 1));
fs.writeFileSync(path.join(ANA_O, 'purity_B.json'), JSON.stringify(PUR));
fs.writeFileSync(path.join(ANA_O, 'watch_B.json'), JSON.stringify(WATCH, null, 1));
fs.writeFileSync(path.join(OUT_O, 'events_B.csv.gz'), zlib.gzipSync(csvEvents.join('\n') + '\n'));
fs.writeFileSync(path.join(OUT_O, 'positions_B.csv.gz'), zlib.gzipSync(posLines.join('\n') + '\n'));
{
  const sl = [];
  for (const V of ALLV) for (const tk of TK) { const s = tk.sig[V.gi]; for (let dd = 0; dd < ND; dd++) if (s[dd] && tk.evalMask[dd]) { const c = DAY0 + dd; const dU = V.confirmed ? c - HOLD : c; sl.push({ f: V.fam, id: V.id, b: tk.base, c, s: null, dU, tk, V }); } }
  sl.sort((a, b) => cmpStr(a.f, b.f) || cmpStr(a.id, b.id) || cmpStr(a.b, b.b) || (a.c - b.c));
  const famKeyOf = (V) => (V.fam === 'D' ? 'D' : V.fam === 'C' ? 'C' : V.fam === 'NOHOLD' ? 'NH' : V.fam === 'SM' ? 'SM' : V.fam === 'LOOSE' ? 'L' : 'P');
  const lines = sl.map((x) => { const tk = x.tk, V = x.V; const ddU = x.dU - DAY0; const wt = V.w * 2 + V.ta; const ag = V.fam === 'LOOSE' ? tk.aggL : tk.aggS; return `${x.f},${x.id},${x.b},${x.c},${x.dU},${tk.NOarr[famKeyOf(V)][wt][ddU]},${r8(100 * ag[V.w][ddU])},${r8(100 * tk.exfSh[V.w][ddU])}`; });
  fs.writeFileSync(path.join(OUT_O, 'signals_B.csv.gz'), zlib.gzipSync('family,id,base,c,d_und,NO,agg_pct,exf_pct\n' + lines.join('\n') + '\n'));
}
accWS.on('finish', () => log('done. PASS:', JSON.stringify(RESULTS.pass), 'BH k*', JSON.stringify(Object.fromEntries(FAMS.map((f) => [f, BH[f].k_star]))), 'T*', isoDay(TSTAR)));
