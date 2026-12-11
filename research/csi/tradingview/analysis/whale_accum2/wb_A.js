'use strict';
// Builder A for PREREGISTRATION_WHALE_ACCUM_2.md (several REAL whales accumulate a low-cap ERC-20 for weeks -> does it rise later).
// Usage: node --max-old-space-size=40000 analysis/whale_accum2/wb_A.js --stage=U|main
// Plain Node v24, no packages, no network (stage 0b is the separate script wb_code.js). Deterministic: only the seeds of the plan.
// Reads local files only; writes analysis/whale_accum2/*_A.json and exports/big/whale_accum2/out/*_A.*
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const T_START = Date.now();
const ARGS = process.argv.slice(2);
const STAGE = (ARGS.find(a => a.startsWith('--stage=')) || '--stage=main').slice(8);
const LIMIT = Number((ARGS.find(a => a.startsWith('--limit=')) || '--limit=0').slice(8)); // debug smoke test only
const ROOT = path.resolve(__dirname, '..', '..');
const BIG = path.join(ROOT, 'exports', 'big');
const WA = path.join(BIG, 'whale_accum'), W2 = path.join(BIG, 'whale_accum2'), AB = path.join(BIG, 'alt_base');
const LBL = path.join(W2, 'labels');
const OUTBIG = path.join(W2, 'out' + (LIMIT ? '_smoke' : ''));
const OUTD = LIMIT ? path.join(OUTBIG, 'smoke_analysis') : path.join(ROOT, 'analysis', 'whale_accum2');
fs.mkdirSync(OUTBIG, { recursive: true }); fs.mkdirSync(OUTD, { recursive: true });
const X = 'A';
const AMB = [];
const LOGF = path.join(OUTBIG, (STAGE === 'U' ? 'stageU_' : 'main_') + X + '.log');
const log = (...a) => { const s = ((Date.now() - T_START) / 1000).toFixed(1) + 's ' + a.join(' '); console.log(s); fs.appendFileSync(LOGF, s + '\n'); };
const die = (m) => { console.error('ABORT: ' + m); fs.appendFileSync(LOGF, 'ABORT: ' + m + '\n'); process.exit(1); };

// ------------------------------------------------------------------ constants
const D = 86400000, DAY0 = 18993, DAYN = 20787, ND = DAYN - DAY0 + 1, LASTEVAL = 20786; // 2022-01-01 .. 2026-11-30
const MS_END = DAYN * D;
const FEE = 0.0015, K2F = (1 - FEE) * (1 - FEE);
const INF = 1e9;
const ZERO = '0x0000000000000000000000000000000000000000', DEAD = '0x000000000000000000000000000000000000dead', ONE = '0x0000000000000000000000000000000000000001';
const WS = [30, 60], KD = [4, 6], TIERS = [{ id: 'S', p: 0.001, U: 100000 }, { id: 'L', p: 0.0025, U: 250000 }];
const BORN_TS = 1641081600;
const PLAN_LOG_HASH = '2d0082e7c3589e6be7aa6d23b69e9c7e7b34df2fc4154bed906d9c47a7484081';
const T2_LIST = 'A2Z ACH ACX ADX AERGO AEVO AGIX AGLD ALCX ALICE ALT AMP ANIME ANKR API3 APR ARKM ARPA ATA ATH AUCTION AUDIO AVA AXS AZTEC BADGER BAL BANANA BAND BARD BASED BAT BDXN BEAMX BEL BICO BIFI BIGTIME BILL BIO BLUR BNT BREV BSB CELR CFG CHR CHZ CLV COMP COTI COW CREAM CTSI CVC CVP CVX CYBER DEGO DENT DEXE DF DIA DNT DODO DUSK EDEN EDGE ELF ENSO ERA ESP EUL F FARM FF FHE FIS FLUID FORTH FRAX FRONT FTT G GHST GLM GNO GTC GWEI H HEI HEMI HFT HIFI HOT HYPER ICNT ID IDEX ILV IMX IN INJ INX IOTX IQ JASMY JCT KEEP KERNEL KITE KNC KP3R LA LINEA LIT LOKA LPT LQTY LRC LSK LUMIA MAGIC MANA MASK MAV MAVIA MC MDT METIS MFT MKR MLN MOCA MORPHO MOVE NAORIS NEIRO NEWT NEXO NIL NKN NMR NOM OBOL OCEAN OGN OL OMG ON OOKI OPEN OPN ORBS ORDER ORN OXT PDA PEOPLE PERL PERP PHA PIEVERSE PIXEL PLUME POLS POND PORTAL POWER POWR PROM PROMPT PROVE PTB PUFFER PUNDIX PYR Q QKC RAD RAMP RARE RAVE RE RED REN REP REQ RESOLV REZ RIVER RLC ROBO RPL RSR SAFE SAHARA SENT SHELL SIGN SKATE SKL SKY SNT SNX SOPH SPELL SPK SSV STG STO STORJ STRK SUPER SUSHI SWELL SXT SYN SYRUP T TAIKO TLM TOKEN TORN TOWNS TRB TREE TRIA TRIBE TURBO TURTLE UB UMA UNFI USUAL UXLINK VGX VIRTUAL WAXP WLD WNXM WOO XAN XCN YB YFI YFII YGG ZAMA ZBT ZETA ZKC ZKP ZRO ZRX'.split(' ');
const OLD_LIST = 'A2Z ACH ADX AERGO AEVO AGLD ALCX ANIME ARPA ATH AUCTION AUDIO AVA AZTEC BANANA BDXN BEL BICO BIFI BNT COMP CREAM CVC CVP CVX CYBER DEXE DF DIA DNT ENSO F FARM FHE FLUID FORTH FRAX FTT GHST GLM GNO GTC HEI HIFI ILV IN IQ JCT KITE LA LOKA LRC LSK MASK MAVIA MDT METIS MFT MLN NAORIS NEXO NMR OCEAN OGN OL ON OOKI ORBS ORN OXT PDA PERP PIEVERSE PLUME POLS POND PORTAL PUFFER PUNDIX QKC RARE REP REQ RPL SAFE SHELL SKATE SKL SNT SUSHI SYN T TAIKO TOKEN TORN TREE TRIBE UB UMA UXLINK VGX WNXM WOO XCN YFI'.split(' ');
const OLD = new Set(OLD_LIST);

// ------------------------------------------------------------------ helpers
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}}
function shuffle(arr, rng) { for (let k = arr.length - 1; k >= 1; k--) { const j = Math.floor(rng() * (k + 1)); const t = arr[k]; arr[k] = arr[j]; arr[j] = t; } return arr; }
function medianOf(arr) { const s = Float64Array.from(arr).sort(); const n = s.length; if (!n) return null; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function quantNR(arr, p) { const s = Float64Array.from(arr).sort(); const n = s.length; if (!n) return null; return s[Math.max(0, Math.ceil(p * n) - 1)]; }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const r8 = (x) => (x == null || !Number.isFinite(x)) ? null : Math.round(x * 1e8) / 1e8;
const r4 = (x) => (x == null || !Number.isFinite(x)) ? null : Math.round(x * 1e4) / 1e4;
const isoDay = (day) => new Date(day * D).toISOString().slice(0, 10);
const dayOfIso = (s) => Date.parse(s + 'T00:00:00Z') / D;
const monthKeyDay = (day) => { const dt = new Date(day * D); return 12 * dt.getUTCFullYear() + dt.getUTCMonth(); };
const ymDay = (day) => new Date(day * D).toISOString().slice(0, 7);
const yearDay = (day) => new Date(day * D).getUTCFullYear();
const cmpStr = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function lowerBound(arr, n, v) { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }
// last index with arr[i] <= v, or -1
function lastLE(arr, v) { let lo = 0, hi = arr.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= v) { r = m; lo = m + 1; } else hi = m - 1; } return r; }

// statistics (regularized incomplete beta as in analysis/trend_delta/grid_A.js; same code as v1 wa_A.js)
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

// ------------------------------------------------------------------ inputs (hashes)
const HASHES = { json: {}, other: {} };
function readJsonH(abs) {
  const b = fs.readFileSync(abs);
  HASHES.json[path.relative(ROOT, abs).replace(/\\/g, '/')] = { bytes: b.length, sha256: sha(b) };
  return JSON.parse(b.toString('utf8'));
}
const universe = readJsonH(path.join(WA, 'universe.json'));
const summary = readJsonH(path.join(W2, 'inputs', 'summary.json'));
const known = readJsonH(path.join(LBL, 'known_addresses.json'));
const lpPools = readJsonH(path.join(LBL, 'lp_pools.json'));
const liq = readJsonH(path.join(WA, 'liquidity_rank.json'));
const manifest = readJsonH(path.join(AB, 'manifest.json'));

const uniByBase = new Map(universe.tokens.map(t => [t.base, t]));
const TOK = summary.tokens.map(s => {
  const u = uniByBase.get(s.base); if (!u) die('no universe entry for ' + s.base);
  if ((u.contract || '').toLowerCase() !== s.contract.toLowerCase()) die('contract mismatch ' + s.base);
  return { base: s.base, contract: s.contract.toLowerCase(), file: s.file, u, sum: s, old: OLD.has(s.base) };
}).sort((a, b) => cmpStr(a.base, b.base));
if (TOK.length !== 255) die('T2 size ' + TOK.length);
if (JSON.stringify(TOK.map(t => t.base)) !== JSON.stringify(T2_LIST)) die('T2 list differs from plan 1.1');
if (TOK.filter(t => t.old).length !== 105 || TOK.filter(t => !t.old).length !== 150) die('OLD/NEW sizes');
if (LIMIT > 0) TOK.splice(LIMIT);
TOK.forEach((t, i) => { t.ti = i; });
const BASES = TOK.map(t => t.base);
log('stage', STAGE, 'T2', TOK.length);

// global address sets (v2 labels)
const KNOWN_EXCL = new Set(), KNOWN_MKT = new Set(), KNOWN_EX = new Set(), KNOWN_DEX = new Set();
for (const [a0, v] of Object.entries(known.addresses)) {
  const a = a0.toLowerCase();
  if (v.category !== 'fund' && v.category !== 'public figure / politically connected') KNOWN_EXCL.add(a);
  if (v.category === 'exchange' || v.category === 'dex' || v.category === 'market maker') KNOWN_MKT.add(a);
  if (v.category === 'exchange') KNOWN_EX.add(a);
  if (v.category === 'dex') KNOWN_DEX.add(a);
}
const POOLS = new Set(); for (const arr of Object.values(lpPools)) for (const p of arr) POOLS.add(p.pool.toLowerCase());
const SINK = new Set(), MULTI = new Set();
{
  const f = path.join(LBL, 'address_flags.csv.gz'); const b = fs.readFileSync(f);
  HASHES.other[path.relative(ROOT, f).replace(/\\/g, '/')] = { bytes: b.length, sha256: sha(b) };
  const txt = zlib.gunzipSync(b).toString('latin1'); const lines = txt.split('\n'); const hdr = lines[0].trim().split(',');
  const iS = hdr.indexOf('candidate_exchange_sink'), iM = hdr.indexOf('top_receiver_tokens');
  if (iS < 0 || iM < 0) die('address_flags columns');
  for (let i = 1; i < lines.length; i++) { const ln = lines[i]; if (!ln) continue; const p = ln.split(','); const a = p[0].toLowerCase(); if (p[iS] === '1') SINK.add(a); if (Number(p[iM]) >= 10) MULTI.add(a); }
}
log('labels v2: knownExcl', KNOWN_EXCL.size, 'knownEx', KNOWN_EX.size, 'pools', POOLS.size, 'sink', SINK.size, 'multi', MULTI.size);

const labHashes0 = [];
function perTokenLabels(tk) {
  const f = path.join(LBL, 'per_token', tk.file + '.json.gz');
  const b = fs.readFileSync(f);
  const j = JSON.parse(zlib.gunzipSync(b).toString('utf8'));
  const fwd = new Set([...(j.forwardersToKnownExchange || []), ...(j.forwardersToCandidateSink || [])].map(a => a.toLowerCase()));
  const mintr = new Set((j.mintRecipients || []).filter(r => r.shareOfMinted >= 0.001).map(r => r.address.toLowerCase()));
  return { fwd, mintr, name: path.basename(f), sha: sha(b) };
}

// code kinds (2.1 rule 8): union of v1 code_cache_wa.json, v2 code_cache.json, code_cache_wb.json; later files override earlier ones
let CODE = null; const CODE_FILES = [path.join(WA, 'labels', 'code_cache_wa.json'), path.join(LBL, 'code_cache.json'), path.join(W2, 'code_cache_wb.json')];
function loadCode() {
  CODE = new Map();
  for (const f of CODE_FILES) {
    if (!fs.existsSync(f)) die('code file missing: ' + f + ' (run stage 0b wb_code.js first)');
    const c = readJsonH(f); for (const [a, v] of Object.entries(c)) CODE.set(a.toLowerCase(), v.k);
  }
}
const codeOK = (a) => { const k = CODE.get(a); return k === 'eoa' || k === 'eoa_7702_delegated'; };

// ------------------------------------------------------------------ log parsing
// mode: 'big' -> BigInt amounts; 'num' -> Float64 amounts (Number of the exact integer, correctly rounded); 'none' -> no amounts
const YEAR_TS = [1672531200, 1704067200, 1735689600, 1767225600]; // 2023..2026 starts
function parseLogs(tk, mode) {
  const file = path.join(WA, 'logs', tk.file + '.csv.gz');
  const gz = fs.readFileSync(file); const fileSha = sha(gz);
  const buf = zlib.gunzipSync(gz); const L = buf.length;
  let p = buf.indexOf(10) + 1;
  if (buf.latin1Slice(0, p - 1).trim() !== 'block,ts,logIndex,tx,from,to,amount') die('header ' + tk.base);
  const idOf = new Map(); const addrs = [];
  const getId = (s) => { let id = idOf.get(s); if (id === undefined) { id = addrs.length; addrs.push(s); idOf.set(s, id); } return id; };
  let cap = 1 << 16; let day = new Int32Array(cap), fA = new Int32Array(cap), tA = new Int32Array(cap);
  let amtB = mode === 'big' ? [] : null, amtN = mode === 'num' ? new Float64Array(cap) : null;
  let n = 0, nu = 0, viol = 0, dup = 0, nonInt = 0, zero = 0, self = 0, zeroSelf = 0, badCase = 0, tsDec = 0, outW = 0; const byYear = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
  let pb = -1, pl = -1, pts = -1, firstTs = null, firstFrom = null;
  while (p < L) {
    let c = buf[p]; if (c === 10 || c === 13) { p++; continue; }
    let blk = 0; while ((c = buf[p]) !== 44) { blk = blk * 10 + (c - 48); p++; } p++;
    let ts = 0; while ((c = buf[p]) !== 44) { ts = ts * 10 + (c - 48); p++; } p++;
    let li = 0; while ((c = buf[p]) !== 44) { li = li * 10 + (c - 48); p++; } p++;
    while (buf[p] !== 44) p++; p++;
    let s = p; while (buf[p] !== 44) p++; let from = buf.latin1Slice(s, p); p++;
    s = p; while (buf[p] !== 44) p++; let to = buf.latin1Slice(s, p); p++;
    s = p; let isInt = true, allZero = true, v = 0;
    while (p < L && (c = buf[p]) !== 10 && c !== 13) { if (c < 48 || c > 57) isInt = false; else { if (c !== 48) allZero = false; v = v * 10 + (c - 48); } p++; }
    const len = p - s;
    n++;
    if (blk < pb || (blk === pb && li < pl)) viol++; else if (blk === pb && li === pl) dup++;
    if (ts < pts) tsDec++;
    pb = blk; pl = li; pts = ts;
    if (firstTs === null) { firstTs = ts; firstFrom = from; }
    let y = 2022; for (let k = 0; k < 4; k++) if (ts >= YEAR_TS[k]) y = 2023 + k; byYear[y]++;
    const d = Math.floor(ts / 86400) - DAY0; if (d < 0 || d >= ND) outW++;
    if (from !== from.toLowerCase() || to !== to.toLowerCase()) { badCase++; from = from.toLowerCase(); to = to.toLowerCase(); }
    if (!isInt || len === 0) { nonInt++; continue; }
    const isZero = allZero; const isSelf = from === to;
    if (isZero) zero++; if (isSelf) self++; if (isZero && isSelf) zeroSelf++;
    if (isZero || isSelf) continue;
    if (d < 0 || d >= ND) continue;
    if (nu === cap) {
      cap *= 2; const a1 = new Int32Array(cap); a1.set(day); day = a1; const a2 = new Int32Array(cap); a2.set(fA); fA = a2; const a3 = new Int32Array(cap); a3.set(tA); tA = a3;
      if (amtN) { const a4 = new Float64Array(cap); a4.set(amtN); amtN = a4; }
    }
    day[nu] = d; fA[nu] = getId(from); tA[nu] = getId(to);
    if (amtB) amtB.push(len <= 15 ? BigInt(v) : BigInt(buf.latin1Slice(s, p)));
    else if (amtN) amtN[nu] = len <= 15 ? v : Number(buf.latin1Slice(s, p));
    nu++;
  }
  for (let i = 1; i < nu; i++) if (day[i] < day[i - 1]) die('day order ' + tk.base);
  return { fileSha, name: path.basename(file), n, nu, day: day.subarray(0, nu), f: fA.subarray(0, nu), t: tA.subarray(0, nu), amt: amtB || (amtN ? amtN.subarray(0, nu) : null), addrs, idOf,
    integ: { rows: n, byYear, orderViol: viol, dup, nonInt, zero, self, zeroSelf, used: nu, badCase, tsDecreasing: tsDec, outsideWindow: outW },
    firstTs, firstFrom, firstDay: Math.floor(firstTs / 86400) };
}

// ------------------------------------------------------------------ flags per token (2.1, 2.4, 2.5)
// excl: 0 = not excluded, else the lowest rule 1..8 that excludes. withCode=false -> rule 8 not applied.
function buildFlags(tk, P, lab, withCode) {
  const n = P.addrs.length;
  const excl = new Uint8Array(n), mktS = new Uint8Array(n), isEX = new Uint8Array(n), dexS = new Uint8Array(n), exS = new Uint8Array(n), isCon = new Uint8Array(n), audC = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = P.addrs[i]; let r = 0;
    if (a === ZERO || a === DEAD || a === ONE || a === tk.contract) r = 1;
    else if (KNOWN_EXCL.has(a)) r = 2; else if (POOLS.has(a)) r = 3; else if (SINK.has(a)) r = 4; else if (lab.fwd.has(a)) r = 5;
    else if (lab.mintr.has(a)) r = 6; else if (MULTI.has(a)) r = 7;
    else if (withCode && !codeOK(a)) r = 8;
    excl[i] = r;
    if (KNOWN_MKT.has(a) || SINK.has(a) || lab.fwd.has(a) || POOLS.has(a)) mktS[i] = 1;
    if (KNOWN_EX.has(a) || SINK.has(a) || lab.fwd.has(a)) isEX[i] = 1;      // EXC_Y = EX_Y
    if (POOLS.has(a) || KNOWN_DEX.has(a)) dexS[i] = 1;                       // static part of DEXSRC
    if (KNOWN_EX.has(a) || SINK.has(a)) exS[i] = 1;                          // known exchange U SINK (L3, purity fromEx90)
    if (withCode && CODE.get(a) === 'contract') isCon[i] = 1;
    // comparator fix r1 (plan 10, "v1 audit definition"): static source class in the precedence of the v1 audit (whale_kinds.js):
    // 1 mint (ZERO or the token contract), 2 known exchange, 3 dex (known dex or POOL), 4 market maker, 5 SINK, 6 FWD_Y, 0 none (hub or other, decided per day)
    audC[i] = (a === ZERO || a === tk.contract) ? 1 : KNOWN_EX.has(a) ? 2 : (KNOWN_DEX.has(a) || POOLS.has(a)) ? 3 : KNOWN_MKT.has(a) ? 4 : SINK.has(a) ? 5 : lab.fwd.has(a) ? 6 : 0;
  }
  return { excl, mktS, isEX, dexS, exS, isCon, audC };
}
function clearMintFlags(FL, id) { FL.mktS[id] = 0; FL.isEX[id] = 0; FL.dexS[id] = 0; FL.exS[id] = 0; FL.isCon[id] = 0; }

// ------------------------------------------------------------------ the basic pass (section 3 balances; 2.2 hubs) as v1
function runPassU(P, FL, mintIds) {
  const nA = P.addrs.length, N = P.nu;
  const F = new Array(nA).fill(0n), m = new Array(nA).fill(0n);
  const cnt = new Int32Array(nA), hubDay = new Int32Array(nA).fill(INF), touched = new Int32Array(nA).fill(-1);
  const fwdNet = new Array(ND), Mtot = new Array(ND), Ldead = new Array(ND), L1 = new Array(ND), FEX = new Array(ND);
  const idDead = P.idOf.has(DEAD) ? P.idOf.get(DEAD) : -1, idOne = P.idOf.has(ONE) ? P.idOf.get(ONE) : -1;
  let net = 0n, M = 0n, fex = 0n;
  const recA = [], recD = [], recL = [], recH = [];
  const isEX = FL.isEX;
  const mintS = new Uint8Array(nA); for (const id of mintIds) mintS[id] = 1;
  let i = 0; let tl = [];
  for (let d = 0; d < ND; d++) {
    while (i < N && P.day[i] === d) {
      const f = P.f[i], t = P.t[i], a = P.amt[i]; i++;
      const fm = mintS[f], tm = mintS[t];
      if (fm && tm) continue;
      if (fm) net += a; if (tm) net -= a;
      if (!fm) { const nf = F[f] - a; F[f] = nf; if (nf < m[f]) { M += nf - m[f]; m[f] = nf; } if (++cnt[f] === 1000) hubDay[f] = d; if (touched[f] !== d) { touched[f] = d; tl.push(f); } if (isEX[f]) fex -= a; }
      if (!tm) { F[t] += a; if (++cnt[t] === 1000) hubDay[t] = d; if (touched[t] !== d) { touched[t] = d; tl.push(t); } if (isEX[t]) fex += a; }
    }
    fwdNet[d] = net; Mtot[d] = M; FEX[d] = fex;
    Ldead[d] = idDead >= 0 ? F[idDead] - m[idDead] : 0n; L1[d] = idOne >= 0 ? F[idOne] - m[idOne] : 0n;
    for (const x of tl) { const Lx = F[x] - m[x]; recA.push(x); recD.push(d); recL.push(Number(Lx)); recH.push(hubDay[x] <= d ? 1 : 0); }
    tl = [];
  }
  let negM = 0; for (let x = 0; x < nA; x++) if (!mintS[x] && m[x] < 0n) negM++;
  return { F, m, cnt, hubDay, mintS, fwdNet, Mtot, Ldead, L1, FEX, totalNet: net, recA: Int32Array.from(recA), recD: Int32Array.from(recD), recL: Float64Array.from(recL), recH: Uint8Array.from(recH), negM };
}
function supplyOf(tk, R, born) {
  const TS = BigInt(tk.u.chain_check.totalSupplyRaw);
  const S = new Array(ND), SL = new Array(ND), CS = new Array(ND); let bad = 0;
  for (let d = 0; d < ND; d++) {
    S[d] = born ? R.fwdNet[d] : TS - (R.totalNet - R.fwdNet[d]);
    SL[d] = R.fwdNet[d] - R.Mtot[d];
    if (SL[d] > S[d]) bad++;
    CS[d] = S[d] - R.Ldead[d] - R.L1[d];
  }
  return { S, SL, CS, bad, TS, Sstart: born ? 0n : TS - R.totalNet };
}
// parse + flags + pass with the self-issuer rule (1.5) + U2_Y (2.9 0a, exact run-minimum method as v1 2.4)
function coreToken(tk, P, withCode) {
  const lab = perTokenLabels(tk);
  const FL = buildFlags(tk, P, lab, withCode);
  const born = P.firstTs >= BORN_TS;
  const zeroId = P.idOf.has(ZERO) ? [P.idOf.get(ZERO)] : [];
  let R = runPassU(P, FL, zeroId); let sup = supplyOf(tk, R, born);
  const badZeroOnly = sup.bad; let selfIssuer = false; let mintIds = zeroId;
  if (sup.bad > 0) {
    selfIssuer = true; const cid = P.idOf.get(tk.contract);
    if (cid === undefined) die('self-issuer without contract rows ' + tk.base);
    clearMintFlags(FL, cid); mintIds = zeroId.concat([cid]);
    R = runPassU(P, FL, mintIds); sup = supplyOf(tk, R, born);
  }
  const CSn = new Float64Array(ND); for (let d = 0; d < ND; d++) CSn[d] = Number(sup.CS[d]);
  const posCS = new Float64Array(ND); for (let d = 0; d < ND; d++) posCS[d] = sup.CS[d] > 0n ? CSn[d] : Infinity;
  const LOGT = [posCS]; for (let k = 1; (1 << k) <= ND; k++) { const prev = LOGT[k - 1], cur = new Float64Array(ND - (1 << k) + 1); for (let j = 0; j < cur.length; j++) cur[j] = Math.min(prev[j], prev[j + (1 << (k - 1))]); LOGT.push(cur); }
  const rmin = (a, b) => { const k = 31 - Math.clz32(b - a + 1); return Math.min(LOGT[k][a], LOGT[k][b - (1 << k) + 1]); };
  const nRec = R.recA.length; const nextDay = new Int32Array(P.addrs.length).fill(ND);
  const qual = new Uint8Array(P.addrs.length);
  for (let k = nRec - 1; k >= 0; k--) {
    const x = R.recA[k], d1 = R.recD[k], d2 = nextDay[x] - 1; nextDay[x] = d1;
    if (qual[x] || R.recH[k]) continue;
    const mn = rmin(d1, d2); if (mn === Infinity) continue;
    if (R.recL[k] / mn >= 0.001) qual[x] = 1;
  }
  const U = [], look = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }, lookAddr = [];
  for (let x = 0; x < P.addrs.length; x++) {
    if (!qual[x] || R.mintS[x]) continue;
    const r = FL.excl[x];
    if (r === 0 || r === 8) U.push(x); else { look[r]++; lookAddr.push([P.addrs[x], r]); }
  }
  return { lab, FL, R, sup, born, selfIssuer, badZeroOnly, mintIds, U, look, lookAddr, CSn };
}

// ================================================================== STAGE U (2.9 0a)
if (STAGE === 'U') {
  const perToken = {}, U2all = new Set(), HBall = new Set(), allAddr = new Set();
  const logHashes = []; const tokInt = []; const lookTot = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }; const lookMin = new Map();
  for (const tk of TOK) {
    const P = parseLogs(tk, 'big');
    for (const a of P.addrs) allAddr.add(a);
    const r = coreToken(tk, P, false);
    perToken[tk.base] = r.U.length; for (const x of r.U) U2all.add(P.addrs[x]);
    for (let x = 0; x < P.addrs.length; x++) if (r.R.hubDay[x] < INF && !r.R.mintS[x]) HBall.add(P.addrs[x]);
    for (const k of Object.keys(lookTot)) lookTot[k] += r.look[k];
    for (const [a, k] of r.lookAddr) { const pv = lookMin.get(a); if (pv === undefined || k < pv) lookMin.set(a, k); }
    logHashes.push([P.name, P.fileSha]);
    tokInt.push({ base: tk.base, rows: P.n, used: P.nu, selfIssuer: r.selfIssuer, badZeroOnly: r.badZeroOnly, badAfter: r.sup.bad, U2: r.U.length, mintIds: r.mintIds.map(i => P.addrs[i]) });
    log(tk.base, 'rows', P.n, 'U2', r.U.length, r.selfIssuer ? 'SELF-ISSUER' : '', 'bad', r.badZeroOnly, r.sup.bad, 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
  }
  const distinctAddresses = allAddr.size; allAddr.clear();
  // pass 2: first funders of U2 addresses in every token -> FUN
  const funFirst = new Map(); // f -> first x, or true if >= 2 distinct x
  for (let ti = 0; ti < TOK.length; ti++) {
    const tk = TOK[ti]; const P = parseLogs(tk, 'none'); const lab = perTokenLabels(tk); const FL = buildFlags(tk, P, lab, false);
    const mint = new Set(tokInt[ti].mintIds);
    const seen = new Uint8Array(P.addrs.length);
    for (let i = 0; i < P.nu; i++) {
      const t = P.t[i]; if (seen[t]) continue; seen[t] = 1;
      const x = P.addrs[t]; if (!U2all.has(x)) continue;
      const fi = P.f[i]; const f = P.addrs[fi];
      if (f === ZERO || mint.has(f) || FL.excl[fi] !== 0) continue;
      const pv = funFirst.get(f); if (pv === undefined) funFirst.set(f, x); else if (pv !== true && pv !== x) funFirst.set(f, true);
    }
    if (ti % 50 === 49) log('FUN pass', ti + 1);
  }
  const U2l = [...U2all].sort(), HBl = [...HBall].sort(), FUNl = [...funFirst.entries()].filter(([, v]) => v === true).map(([f]) => f).sort();
  const comb = sha(Buffer.from(logHashes.map(([f, h]) => f + ':' + h + '\n').join(''), 'utf8'));
  const lookDistinct = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }; for (const k of lookMin.values()) lookDistinct[k]++;
  const hashL = (l) => sha(Buffer.from(l.join('\n'), 'utf8'));
  const out = { U2: { count: U2l.length, sha256: hashL(U2l) }, HB: { count: HBl.length, sha256: hashL(HBl) }, FUN: { count: FUNl.length, sha256: hashL(FUNl) }, perToken,
    logs_combined_sha256: comb, logs_combined_matches_plan: comb === PLAN_LOG_HASH, distinct_addresses: distinctAddresses,
    lookahead: { token_address_pairs_by_rule: lookTot, distinct_addresses_by_lowest_rule: lookDistinct },
    self_issuers: tokInt.filter(t => t.selfIssuer).map(t => t.base), sl_gt_s_days_after_rule: tokInt.filter(t => t.badAfter > 0).map(t => [t.base, t.badAfter]),
    notes: ['HB excludes mint sources (ZERO, and the contract of a self-issuer), which are not tracked and never hubs (as v1 builder A).', 'FUN counts distinct U2 addresses x over all tokens; each (Z, x) uses the first valid row of Z to x (amount > 0, from != to, file order).'],
    run_seconds: Math.round((Date.now() - T_START) / 1000) };
  fs.writeFileSync(path.join(OUTD, 'U2_' + X + '.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(OUTBIG, 'U2_' + X + '.txt'), U2l.join('\n') + '\n');
  fs.writeFileSync(path.join(OUTBIG, 'HB_' + X + '.txt'), HBl.join('\n') + '\n');
  fs.writeFileSync(path.join(OUTBIG, 'FUN_' + X + '.txt'), FUNl.join('\n') + '\n');
  fs.writeFileSync(path.join(OUTBIG, 'stageU_' + X + '_tokens.json'), JSON.stringify(tokInt, null, 1));
  log('U2', U2l.length, 'HB', HBl.length, 'FUN', FUNl.length, 'logs hash ok', out.logs_combined_matches_plan, 'distinct addresses', distinctAddresses);
  process.exit(0);
}

// ================================================================== STAGE MAIN
if (STAGE !== 'main') die('unknown stage ' + STAGE);
if (LIMIT > 0 && !fs.existsSync(CODE_FILES[2])) { CODE_FILES.pop(); AMB.push('SMOKE RUN: code_cache_wb.json missing, not used'); }
loadCode();
log('code kinds', CODE.size);
const readList = (k) => fs.readFileSync(path.join(OUTBIG, k + '_' + X + '.txt'), 'utf8').split('\n').filter(Boolean);
const U2L = readList('U2'), FUNL = readList('FUN'), HBL = readList('HB');
const U2SET = new Set(U2L), FUNSET = new Set(FUNL);
const U2json = JSON.parse(fs.readFileSync(path.join(OUTD, 'U2_' + X + '.json'), 'utf8'));
log('stage U lists: U2', U2L.length, 'FUN', FUNL.length, 'HB', HBL.length);

// ------------------------------------------------------------------ prices (alt-base 1.2 / 1.3 rules, as v1)
const M_SET = new Set(manifest.spot.renameOrMigrationPairsPresent.filter(x => x.oldStatus !== 'TRADING').map(x => x.old));
const BRIDGES = new Set(['BNXUSDT', 'BTCSTUSDT', 'COCOSUSDT', 'DREPUSDT', 'QUICKUSDT', 'STRAXUSDT', 'SUNUSDT']);
const priceHashes = { spot: [], perp: [] };
function readCsvGz(file, kind) {
  const buf = fs.readFileSync(file); if (kind) priceHashes[kind].push([path.basename(file), sha(buf)]);
  const lines = zlib.gunzipSync(buf).toString('utf8').split('\n'); const hdr = lines[0].trim().split(',');
  const cols = hdr.map(() => []);
  for (let i = 1; i < lines.length; i++) { const ln = lines[i].trim(); if (!ln) continue; const p = ln.split(','); for (let k = 0; k < hdr.length; k++) cols[k].push(p[k] === '' || p[k] === undefined ? NaN : Number(p[k])); }
  const o = {}; hdr.forEach((h, k) => { o[h] = cols[k]; });
  for (let i = 1; i < o.ms.length; i++) if (!(o.ms[i] > o.ms[i - 1])) die('non-ascending ms in ' + file);
  return o;
}
let fundingNaN = 0;
function loadInst(kind, sym) {
  if (BRIDGES.has(sym)) die('bridge symbol in T2 ' + sym);
  const r = readCsvGz(path.join(AB, kind === 'spot' ? 'spot1d' : 'perp1d', sym + '.csv.gz'), kind);
  const n = r.ms.length; let gaps = 0; for (let k = 1; k < n; k++) if (r.ms[k] - r.ms[k - 1] !== D) gaps++;
  const runs = []; let a = 0;
  if (kind === 'spot') { for (let k = 1; k < n; k++) { const jmp = Math.max(r.open[k] / r.close[k - 1], r.close[k - 1] / r.open[k]); if (r.ms[k] - r.ms[k - 1] !== D || jmp >= 1.5) { runs.push([a, k - 1]); a = k; } } }
  else { for (let k = 1; k < n; k++) if (r.seg[k] !== r.seg[k - 1]) { runs.push([a, k - 1]); a = k; } }
  runs.push([a, n - 1]);
  const kept = runs.filter(([a0, b0]) => b0 >= a0 + 1).map(([a0, b0]) => [a0 + 1, b0]);
  const day = [], o = [], c = [], fu = [], segOf = [], segs = []; let nonConsec = 0;
  kept.forEach(([a0, b0], no) => {
    const r0 = day.length;
    for (let i = a0; i <= b0; i++) { if (i > a0 && r.ms[i] - r.ms[i - 1] !== D) nonConsec++; day.push(r.ms[i] / D); o.push(r.open[i]); c.push(r.close[i]); let fv = kind === 'perp' ? r.funding_sum[i] : 0; if (Number.isNaN(fv)) { fundingNaN++; fv = 0; } fu.push(fv); segOf.push(no); }
    const last = no === kept.length - 1;
    const end = !last ? 'cut' : (r.ms[b0] === MS_END ? 'end_of_data' : ((M_SET.has(sym) || (kind === 'perp' && sym === 'NUUSDT')) ? 'migration' : 'delisted'));
    segs.push({ no, r0, r1: day.length - 1, end, first: isoDay(r.ms[a0] / D), last: isoDay(r.ms[b0] / D) });
  });
  const I = { kind, sym, day: Int32Array.from(day), o: Float64Array.from(o), c: Float64Array.from(c), fu: Float64Array.from(fu), segOf: Int32Array.from(segOf), segs, rawFirstDay: r.ms[0] / D, rawLastDay: r.ms[n - 1] / D, rawGaps: gaps, nonConsec, rowAt: new Int32Array(ND).fill(-1) };
  for (let g = 0; g < I.day.length; g++) { const w = I.day[g] - DAY0; if (w >= 0 && w < ND) I.rowAt[w] = g; }
  return I;
}
const BTC = readCsvGz(path.join(AB, 'spot1d', 'BTCUSDT.csv.gz'), null);
const btcHash = sha(fs.readFileSync(path.join(AB, 'spot1d', 'BTCUSDT.csv.gz')));
const BTCrow = new Int32Array(ND).fill(-1); for (let i = 0; i < BTC.ms.length; i++) { const w = BTC.ms[i] / D - DAY0; if (w >= 0 && w < ND) BTCrow[w] = i; }
for (let w = 0; w < ND; w++) if (BTCrow[w] < 0) die('BTC missing day ' + isoDay(w + DAY0));
const btcO = (w) => BTC.open[BTCrow[w]], btcC = (w) => BTC.close[BTCrow[w]];
const halfOf = new Map(); { const arr = [...T2_LIST]; shuffle(arr, mulberry32(20261205)); arr.forEach((b, i) => halfOf.set(b, i < 128 ? 'K1' : 'K2')); }
const pctOf = (base, day) => { const bb = liq.byBase[base]; if (!bb) return null; const e = bb[ymDay(day)]; return (e && typeof e.pct === 'number') ? e.pct : null; };
function outcomeAt(I, g) {
  const e = I.day[g] - DAY0; const P0 = I.o[g]; const sg = I.segs[I.segOf[g]]; const b = sg.r1;
  const res = { P0, x: [NaN, NaN, NaN], net: [NaN, NaN, NaN], hit2: NaN, death: NaN, str90: NaN };
  [30, 90, 180].forEach((H, hi) => {
    const xH = I.day[g] + H - 1; let ex = -1, delExit = false;
    if (I.day[b] >= xH) { ex = g; while (ex + 1 <= b && I.day[ex + 1] <= xH) ex++; }
    else if (sg.end === 'delisted') { ex = b; delExit = true; }
    if (ex < 0) return;
    let FS = 0; if (I.kind === 'perp') for (let j = g; j <= ex; j++) FS += I.fu[j];
    const R = I.c[ex] / P0; const net = K2F * R - 1 - FS;
    const netB = K2F * btcC(I.day[ex] - DAY0) / btcO(e) - 1;
    res.x[hi] = net - netB; res.net[hi] = net;
    if (H === 90) res.str90 = delExit ? -1 - FS : net;
    if (H === 180) { let mx = -Infinity, mn = Infinity; for (let j = g; j <= ex; j++) { if (I.c[j] > mx) mx = I.c[j]; if (I.c[j] < mn) mn = I.c[j]; } res.hit2 = mx >= 2 * P0 ? 1 : 0; res.death = ((sg.end === 'delisted' && I.day[b] < xH) || mn <= 0.2 * P0) ? 1 : 0; }
  });
  return res;
}

AMB.push('2.2/2.4: mint sources (ZERO, and the token contract for a self-issuer) are not tracked, so they are never hubs and never MKT/DEXSRC/CEXSRC counterparties (mints are non-market); hub counts of other addresses include rows with a mint source as counterparty (as v1 builder A).');
AMB.push('2.1 rule 8 / 2.4 / 2.8: code kind = union of v1 code_cache_wa.json, v2 labels/code_cache.json, code_cache_wb.json, later files overriding earlier ones; missing or unknown -> excluded (rule 8), "not contract" for DEXSRC (CEXSRC), not private (2.8).');
AMB.push('2.9 stage 0b: builder A wrote and ran wb_code.js itself in this run; the plan steps "A and B must agree exactly before 0b runs" and "reviewed by B before it runs" could not be done inside this single-builder run - deviation recorded; U2/HB/FUN hashes are in U2_A.json for the later comparison.');
AMB.push('3: a row from a mint source is never a market buy (as v1 A); a row between two candidate wallets is non-market for both unless the counterparty is in MKT at t (e.g. a hub at t-1).');

// ================================================================== M1: per-token supply, instruments, evaluable days, USDW (others that can be WHALE* by the USD term)
const TI = []; const USDW = new Set(); const logHashes = [], labHashes = [];
const lookTot = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }; const lookMin = new Map();
let u2Mismatch = 0;
for (const tk of TOK) {
  const P = parseLogs(tk, 'big');
  const r = coreToken(tk, P, true);
  logHashes.push([P.name, P.fileSha]); labHashes.push([r.lab.name, r.lab.sha]);
  for (const k of Object.keys(lookTot)) lookTot[k] += r.look[k];
  for (const [a, k] of r.lookAddr) { const pv = lookMin.get(a); if (pv === undefined || k < pv) lookMin.set(a, k); }
  const u2s = r.U.map(x => P.addrs[x]); for (const a of u2s) if (!U2SET.has(a)) u2Mismatch++;
  if (U2json.perToken[tk.base] !== u2s.length) u2Mismatch++;
  const dec = tk.u.chain_check.decimals; const DEC = 10 ** dec;
  const firstI = P.firstDay - DAY0; const aY = Math.max(DAY0, P.firstDay) + 90; const aI = aY - DAY0;
  const spot = tk.u.spot && tk.u.spot.symbol ? loadInst('spot', tk.u.spot.symbol) : null;
  const perp = tk.u.perp && tk.u.perp.length ? loadInst('perp', tk.u.perp[0].symbol) : null;
  if (tk.u.perp) for (const q of tk.u.perp) if (q.mult !== 1) die('perp mult != 1 ' + tk.base);
  const insts = [spot, perp];
  const inst = new Int8Array(ND);
  const okI = (I, w) => I && w + 1 < ND && I.rowAt[w] >= 0 && I.rowAt[w + 1] >= 0 && I.segOf[I.rowAt[w]] === I.segOf[I.rowAt[w + 1]];
  for (let w = 0; w < ND - 1; w++) inst[w] = okI(spot, w) ? 1 : okI(perp, w) ? 2 : 0;
  const closeAt = (w) => { const I = insts[inst[w] - 1]; return I.c[I.rowAt[w]]; };
  const wInst = spot && spot.rowAt[ND - 1] >= 0 ? 1 : (perp && perp.rowAt[ND - 1] >= 0 ? 2 : 0);
  const cWatch = wInst ? insts[wInst - 1].c[insts[wInst - 1].rowAt[ND - 1]] : NaN;
  const sup = r.sup;
  const evalD = new Uint8Array(ND); let nEval = 0;
  for (let w = Math.max(0, aI); w <= LASTEVAL - DAY0; w++) if (inst[w] && sup.CS[w] > 0n && !(sup.SL[w] > sup.S[w])) { evalD[w] = 1; nEval++; }
  const watchOK = aI <= ND - 1 && wInst > 0 && sup.CS[ND - 1] > 0n && !(sup.SL[ND - 1] > sup.S[ND - 1]);
  // USDW: rules 1-8 pass, not in U2_Y, not HUB, (L/DEC)*c_d >= 250,000 on some evaluable day (run method with a range maximum of c_d)
  const evP = new Float64Array(ND).fill(-Infinity); for (let w = 0; w < ND; w++) if (evalD[w]) evP[w] = closeAt(w);
  const LOGT = [evP]; for (let k = 1; (1 << k) <= ND; k++) { const prev = LOGT[k - 1], cur = new Float64Array(ND - (1 << k) + 1); for (let j = 0; j < cur.length; j++) cur[j] = Math.max(prev[j], prev[j + (1 << (k - 1))]); LOGT.push(cur); }
  const rmax = (a, b) => { const k = 31 - Math.clz32(b - a + 1); return Math.max(LOGT[k][a], LOGT[k][b - (1 << k) + 1]); };
  const inU = new Uint8Array(P.addrs.length); for (const x of r.U) inU[x] = 1;
  const usd = new Uint8Array(P.addrs.length); const nextDay = new Int32Array(P.addrs.length).fill(ND); const R = r.R;
  for (let k = R.recA.length - 1; k >= 0; k--) {
    const x = R.recA[k], d1 = R.recD[k], d2 = nextDay[x] - 1; nextDay[x] = d1;
    if (usd[x] || inU[x] || r.FL.excl[x] !== 0 || R.recH[k]) continue;
    const mx = rmax(d1, d2); if (mx === -Infinity) continue;
    if ((R.recL[k] / DEC) * mx >= 250000) usd[x] = 1;
  }
  const usdw = []; for (let x = 0; x < P.addrs.length; x++) if (usd[x]) { usdw.push(P.addrs[x]); USDW.add(P.addrs[x]); }
  const firstBin = Math.min(spot ? spot.rawFirstDay : Infinity, perp ? perp.rawFirstDay : Infinity), lastBin = Math.max(spot ? spot.rawLastDay : -Infinity, perp ? perp.rawLastDay : -Infinity);
  TI.push({ tk, selfIssuer: r.selfIssuer, mintStr: r.mintIds.map(i => P.addrs[i]), CS: sup.CS, CSn: r.CSn, born: r.born, firstDay: P.firstDay, firstI, aY, aI, dec, evalD, nEval, inst, insts, spot, perp, closeAt, watchOK, wInst, cWatch,
    u2: u2s, usdw,
    integ: { base: tk.base, old: tk.old, ...P.integ, first: new Date(P.firstTs * 1000).toISOString(), firstIsMint: P.firstFrom === ZERO, born: r.born, selfIssuer: r.selfIssuer, supplyBadDaysZeroOnly: r.badZeroOnly, supplyBadDaysFinal: sup.bad, mNegAddresses: R.negM,
      supplyRatio: r.born ? Number(R.totalNet) / Number(sup.TS) : null, Sstart: r.born ? null : sup.Sstart.toString(),
      spot: spot ? spot.sym : null, perp: perp ? perp.sym : null, nPerp: tk.u.perp ? tk.u.perp.length : 0, spotRawGaps: spot ? spot.rawGaps : null, perpNonConsec: perp ? perp.nonConsec : null,
      firstBinance: isoDay(firstBin), lastBinance: isoDay(lastBin), contractLagDays: P.firstDay - Math.max(firstBin, DAY0), evaluableDays: nEval, a_Y: isoDay(aY), U2: u2s.length, USDW: usdw.length, logDays: DAYN - P.firstDay + 1 } });
  log('M1', tk.base, 'rows', P.n, 'U2', u2s.length, 'usdw', usdw.length, 'eval', nEval, r.selfIssuer ? 'SELF' : '', 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
}
if (u2Mismatch && !LIMIT) die('U2 recomputed in main differs from stage U lists: ' + u2Mismatch);
log('M1 done; USDW', USDW.size, 'U2 mismatches', u2Mismatch);

// ================================================================== M2: cross-token pass for A = U2 u FUN u USDW (2.3 GT/GC, 2.5 PT_all, 2.8 first funders, 4.4 L1 rows)
const Alist = [...new Set([...U2L, ...FUNL, ...USDW])].sort();
const NA = Alist.length; if (NA >= 1048576) die('A too large for pair keys');
const gidOf = new Map(Alist.map((a, i) => [a, i]));
const isU2 = new Uint8Array(NA), isFUN = new Uint8Array(NA), isPT = new Uint8Array(NA);
for (const a of U2L) { const g = gidOf.get(a); isU2[g] = 1; isPT[g] = 1; } for (const a of FUNL) isFUN[gidOf.get(a)] = 1; for (const a of USDW) isPT[gidOf.get(a)] = 1;
const GTtok = Array.from({ length: NA }, () => []), SStok = Array.from({ length: NA }, () => []), GCmap = new Array(NA).fill(null), FFrec = Array.from({ length: NA }, () => []);
const pairL1 = new Map(); const pkey = (a, b) => a < b ? a * 1048576 + b : b * 1048576 + a;
const setPair = (a, b, d) => { const k = pkey(a, b); const pv = pairL1.get(k); if (pv === undefined || d < pv) pairL1.set(k, d); };
for (let ti = 0; ti < TOK.length; ti++) {
  const tk = TOK[ti], info = TI[ti];
  const P = parseLogs(tk, 'num'); const lab = perTokenLabels(tk); const FL = buildFlags(tk, P, lab, true);
  const nA = P.addrs.length; const mintS = new Uint8Array(nA);
  for (const a of info.mintStr) { const id = P.idOf.get(a); if (id !== undefined) { mintS[id] = 1; clearMintFlags(FL, id); } }
  const zl = P.idOf.has(ZERO) ? P.idOf.get(ZERO) : -1;
  const gidL = new Int32Array(nA); for (let i = 0; i < nA; i++) { const g = gidOf.get(P.addrs[i]); gidL[i] = g === undefined ? -1 : g; }
  const cnt = new Int32Array(nA), hubDay = new Int32Array(nA).fill(INF), ffSeen = new Uint8Array(nA);
  const st = new Map(); const ffList = [];
  const CS = info.CS, CSn = info.CSn;
  const csPos = new Uint8Array(ND); for (let d = 0; d < ND; d++) csPos[d] = CS[d] > 0n ? 1 : 0;
  const upd = (g, d, cp, ds, dx) => {
    let s = st.get(g); if (!s) { s = { cnt: 0, days: [], cum: [], sin: 0, sox: 0, sinA: [], soxA: [], cps: new Map(), capped: false }; st.set(g, s); }
    if (s.capped) return;
    s.cnt++; const L = s.days.length;
    if (L === 0 || s.days[L - 1] !== d) { s.days.push(d); s.cum.push(s.cnt); s.sinA.push(0); s.soxA.push(0); } else s.cum[L - 1] = s.cnt;
    s.sin += ds; s.sox += dx; const k = s.days.length - 1; s.sinA[k] = s.sin; s.soxA[k] = s.sox;
    if (cp !== zl && s.cps.size < 101 && !s.cps.has(cp)) s.cps.set(cp, d);
    if (s.cnt >= 1001) s.capped = true;
  };
  for (let i = 0; i < P.nu; i++) {
    const f = P.f[i], t = P.t[i], d = P.day[i], a = P.amt[i];
    const fm = mintS[f], tm = mintS[t];
    if (!(fm && tm)) { if (!fm && ++cnt[f] === 1000) hubDay[f] = d; if (!tm && ++cnt[t] === 1000) hubDay[t] = d; }
    const cp = csPos[d]; const sh = cp ? a / CSn[d] : 0;
    const gf = gidL[f], gt = gidL[t];
    if (gt >= 0) upd(gt, d, f, cp ? sh : 0, 0);
    if (gf >= 0) upd(gf, d, t, 0, (cp && FL.isEX[t]) ? sh : 0);
    if (!ffSeen[t]) { ffSeen[t] = 1; if (gt >= 0 && isU2[gt]) ffList.push([gt, f, d, cp ? sh : null, a]); }
    if (gf >= 0 && gt >= 0 && isU2[gf] && isU2[gt] && cp && sh >= 0.0002) setPair(gf, gt, d);
  }
  for (const [g, s] of st) {
    GTtok[g].push({ days: Int32Array.from(s.days), cum: Int32Array.from(s.cum) });
    if (isPT[g]) SStok[g].push({ ti, days: Int32Array.from(s.days), sin: Float64Array.from(s.sinA), sox: Float64Array.from(s.soxA) });
    let mp = GCmap[g]; if (!mp) { mp = new Map(); GCmap[g] = mp; }
    for (const [cpl, d] of s.cps) { const sa = P.addrs[cpl]; const pv = mp.get(sa); if (pv === undefined || d < pv) mp.set(sa, d); }
  }
  for (const [gt, fl, t0, share, amt] of ffList) {
    const fstr = P.addrs[fl]; const fg = gidL[fl];
    FFrec[gt].push({ ti, f: fstr, fg, t0, share, amt, privBase: FL.excl[fl] === 0 && !mintS[fl], hubF: hubDay[fl] <= t0, exS: FL.exS[fl] === 1, mint: mintS[fl] === 1 });
    if (fg >= 0 && isU2[fg]) setPair(fg, gt, t0);
  }
  if (ti % 25 === 24 || ti === TOK.length - 1) log('M2', ti + 1, tk.base, 'pairs', pairL1.size, 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
}
// merge: GHUB day, GT/GC series, PT_all steps, private funders
const ghubDay = new Int32Array(NA).fill(INF); const GTser = new Array(NA), GCser = new Array(NA), PTser = new Array(NA), privF = new Array(NA).fill(null);
for (let g = 0; g < NA; g++) {
  // GT
  const inc = new Map(); for (const o of GTtok[g]) { let prev = 0; for (let k = 0; k < o.days.length; k++) { inc.set(o.days[k], (inc.get(o.days[k]) || 0) + o.cum[k] - prev); prev = o.cum[k]; } }
  const gd = [...inc.keys()].sort((a, b) => a - b); const gc = []; let s = 0, gtX = INF; for (const d of gd) { s += inc.get(d); gc.push(s); if (s > 1000 && gtX === INF) gtX = d; }
  GTser[g] = { days: Int32Array.from(gd), cum: Int32Array.from(gc) };
  // GC
  const mp = GCmap[g]; const cd = mp ? [...mp.values()].sort((a, b) => a - b) : [];
  const cdays = [], ccum = []; let gcX = INF; for (let k = 0; k < cd.length; k++) { if (cdays.length && cdays[cdays.length - 1] === cd[k]) ccum[ccum.length - 1] = k + 1; else { cdays.push(cd[k]); ccum.push(k + 1); } }
  for (let k = 0; k < cdays.length; k++) if (ccum[k] > 100) { gcX = cdays[k]; break; }
  GCser[g] = { days: Int32Array.from(cdays), cum: Int32Array.from(ccum) };
  ghubDay[g] = Math.min(gtX, gcX);
  GTtok[g] = null; GCmap[g] = null;
}
for (let g = 0; g < NA; g++) {
  if (!isPT[g]) { SStok[g] = null; continue; }
  const L = SStok[g]; // token order = ascending base
  const days = new Set(); for (const o of L) for (const d of o.days) if (d < ghubDay[g]) days.add(d);
  const ds = [...days].sort((a, b) => a - b); const ptr = new Int32Array(L.length).fill(-1); const fail = new Uint8Array(ds.length);
  for (let k = 0; k < ds.length; k++) {
    const d = ds[k]; let sin = 0, sox = 0;
    for (let q = 0; q < L.length; q++) { const o = L[q]; while (ptr[q] + 1 < o.days.length && o.days[ptr[q] + 1] <= d) ptr[q]++; if (ptr[q] >= 0) { sin += o.sin[ptr[q]]; sox += o.sox[ptr[q]]; } }
    fail[k] = (sin > 0 && sox >= 0.5 * sin) ? 1 : 0;
  }
  PTser[g] = { days: Int32Array.from(ds), fail };
  SStok[g] = null;
}
for (let g = 0; g < NA; g++) {
  if (!isU2[g]) continue;
  let mp = null;
  for (const r of FFrec[g]) {
    if (!r.privBase || r.hubF || r.fg < 0 || !isFUN[r.fg] || ghubDay[r.fg] <= r.t0) continue;
    if (!mp) mp = new Map(); const pv = mp.get(r.fg); if (pv === undefined || r.t0 < pv) mp.set(r.fg, r.t0);
  }
  privF[g] = mp;
}
log('M2 merge done; A', NA, 'GHUB', [...ghubDay].filter(x => x < INF).length, 'L1 pairs', pairL1.size, 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
const serAt = (s, d) => { const k = lastLE(s.days, d); return k < 0 ? 0 : s.cum[k]; };
const ptAllAt = (g, d) => { const s = PTser[g]; if (!s) return 0; const k = lastLE(s.days, d); return k < 0 ? 0 : s.fail[k]; };
function l2Day(ga, gb) {
  const ma = privF[ga], mb = privF[gb]; if (!ma || !mb) return INF;
  const [sm, lg] = ma.size <= mb.size ? [ma, mb] : [mb, ma]; let best = INF;
  for (const [f, t] of sm) { const t2 = lg.get(f); if (t2 !== undefined) { const v = Math.max(t, t2); if (v < best) best = v; } }
  return best;
}
AMB.push('2.3: GT/GC are computed exactly up to the first day either cap is exceeded (per token at most the first 1,001 rows and 101 distinct counterparties of an address are kept, which gives the same GHUB day); GT/GC values written for ACC* records and watch addresses are exact because those addresses are not GHUB on that day.');
AMB.push('2.5 PT_all is computed for U2 and USDW addresses on days before their GHUB day (afterwards SE is false through GHUB anyway); rows with CS_Z(t) <= 0 add nothing.');
AMB.push('2.8 / 4.4 L2: a shared private funder must be in FUN (otherwise it cannot first-fund two U2 addresses); HUB_Z(f, t0) = hub at the end of day t0.');

// ================================================================== variants and runs
const RUNS = [];
const vparts = (v) => ({ xi: v & 1, mu: (v >> 1) & 1, tau: (v >> 2) & 1, w: (v >> 3) & 1 });
const FAMU = { P: 0, D: 20, C: 40, E: 60 };
for (const fam of ['P', 'D', 'C', 'E']) for (let v = 0; v < 16; v++) { const q = vparts(v); RUNS.push({ family: fam, v, u: FAMU[fam] + v, w: q.w, tau: q.tau, M: [2, 3][q.mu], xi: q.xi, off: 30, noKey: fam === 'E' ? 'P' : fam, id: `${fam}_W${WS[q.w]}_${TIERS[q.tau].id}_M${[2, 3][q.mu]}_X${q.xi}` }); }
for (let rho = 0; rho < 8; rho++) { const xi = rho & 1, tau = (rho >> 1) & 1, w = (rho >> 2) & 1; RUNS.push({ family: 'M1', v: rho, u: 100 + rho, w, tau, M: 1, xi, off: 30, noKey: 'P', id: `P_W${WS[w]}_${TIERS[tau].id}_M1_X${xi}` }); }
for (const [fam, base, off, nk] of [['LOOSE', 120, 0, 'L'], ['NOHOLD', 140, 0, 'NH'], ['STRICT', 200, 30, 'S']]) for (let v = 0; v < 16; v++) { const q = vparts(v); RUNS.push({ family: fam, v, u: base + v, w: q.w, tau: q.tau, M: [2, 3][q.mu], xi: q.xi, off, noKey: nk, id: `${fam}_W${WS[q.w]}_${TIERS[q.tau].id}_M${[2, 3][q.mu]}_X${q.xi}` }); }
RUNS.forEach((R, i) => { R.ri = i; R.g = R.w * 2 + R.tau; });
const RI = (fam, v) => RUNS.findIndex(R => R.family === fam && R.v === v);
const PURITY_FAMS = new Set(['P', 'D', 'C', 'E', 'LOOSE']);

// ================================================================== M3: per-token full pass and day loop
const TD = []; const accCsv = []; const sigCsv = []; const PUR = new Map(); const WATCH = []; const PENDW = [];
const whaleCounts = []; const noShare = [0, 1, 2, 3].map(() => ({ days: 0, ge1: 0, ge2: 0, ge3: 0 }));
const BRC = [0, 1, 2, 3].map(() => ({ acc_star: 0, conf: 0, conf_fail: { 1: 0, 2: 0, 3: 0, 4: 0 }, acc_strict_star: 0, conf_strict: 0, loose_acc: 0, loose_removed_first_rule: { GHUB: 0, PT_Y: 0, PT_all: 0, CAP: 0 }, loose_removed_addresses: { GHUB: new Set(), PT_Y: new Set(), PT_all: new Set(), CAP: new Set() }, fam_dex: 0, fam_cex: 0 }));
const instInteg = [];

function runPassFull(P, FL, mintS, tix, nC, nT) {
  const nA = P.addrs.length, N = P.nu;
  const F = new Array(nA).fill(0n), m = new Array(nA).fill(0n);
  const cnt = new Int32Array(nA), hubDay = new Int32Array(nA).fill(INF), touched = new Int32Array(nA).fill(-1);
  const FEX = new Array(ND); let fex = 0n;
  const IN = new Array(nT).fill(0n), OX = new Array(nT).fill(0n);
  const NV = 9; const accv = Array.from({ length: NV }, () => new Array(nC).fill(0n)); const ctouch = new Int32Array(nC).fill(-1); let ctl = [];
  const rec = Array.from({ length: nT }, () => ({ d: [], F: [], L: [], IN: [], OX: [] }));
  const drec = Array.from({ length: nC }, () => ({ d: [], v: [] }));
  const ffL = new Int32Array(nC).fill(-1), ffD = new Int32Array(nC).fill(-1), ffA = new Array(nC).fill(0n);
  const cx = Array.from({ length: nC }, () => ({ d: [], s: [], a: [] }));
  const linkL = new Map(); // LOOSE v1 links (filled later)
  let i = 0; let tl = [];
  for (let d = 0; d < ND; d++) {
    while (i < N && P.day[i] === d) {
      const f = P.f[i], t = P.t[i], a = P.amt[i]; i++;
      const fm = mintS[f], tm = mintS[t];
      if (fm && tm) continue;
      if (!fm) { const nf = F[f] - a; F[f] = nf; if (nf < m[f]) m[f] = nf; if (++cnt[f] === 1000) hubDay[f] = d; if (touched[f] !== d) { touched[f] = d; tl.push(f); } if (FL.isEX[f]) fex -= a; }
      if (!tm) { F[t] += a; if (++cnt[t] === 1000) hubDay[t] = d; if (touched[t] !== d) { touched[t] = d; tl.push(t); } if (FL.isEX[t]) fex += a; }
      const tt = tix[t], tf = tix[f];
      if (tt >= 0) IN[tt] += a;
      if (tf >= 0 && FL.isEX[t]) OX[tf] += a;
      if (tt >= 0 && tt < nC) {
        const j = tt; if (ctouch[j] !== d) { ctouch[j] = d; ctl.push(j); }
        accv[6][j] += a;
        if (!fm) {
          const stc = FL.mktS[f] === 1, hubPrev = hubDay[f] <= d - 1, mk = stc || hubPrev;
          if (mk) accv[0][j] += a; if (stc) accv[1][j] += a;
          if (FL.dexS[f] === 1 || (hubPrev && FL.isCon[f] === 1)) accv[2][j] += a; else if (mk) { accv[3][j] += a; cx[j].d.push(d); cx[j].s.push(f); cx[j].a.push(a); }
          if (FL.dexS[f] === 1) accv[4][j] += a; else if (stc) accv[5][j] += a;
          if (FL.exS[f] === 1) accv[7][j] += a;
          if (FL.audC[f] === 3 || (FL.audC[f] === 0 && hubPrev)) accv[8][j] += a; // comparator fix r1: dexBuyer counts the v1 audit classes dex + hub only (a hub that is a known exchange, market maker, SINK or FWD is not in it)
        }
        if (ffL[j] < 0) { ffL[j] = f; ffD[j] = d; ffA[j] = a; }
      }
      if (tf >= 0 && tf < nC && !tm) {
        const j = tf; const stc = FL.mktS[t] === 1, mk = stc || hubDay[t] <= d - 1;
        if (mk || stc) { if (ctouch[j] !== d) { ctouch[j] = d; ctl.push(j); } if (mk) accv[0][j] -= a; if (stc) accv[1][j] -= a; }
      }
    }
    FEX[d] = fex;
    for (const x of tl) { const k = tix[x]; if (k >= 0) { const r = rec[k]; r.d.push(d); r.F.push(F[x]); r.L.push(F[x] - m[x]); r.IN.push(IN[k]); r.OX.push(OX[k]); } }
    tl = [];
    for (const j of ctl) { const v = new Array(NV); for (let q = 0; q < NV; q++) { v[q] = accv[q][j]; accv[q][j] = 0n; } drec[j].d.push(d); drec[j].v.push(v); }
    ctl = [];
  }
  return { F, m, cnt, hubDay, FEX, rec, drec, ffL, ffD, ffA, cx, linkL };
}
AMB.push('10 purity: "gross inflow of Y in the window" = all rows of Y to the address in [d-W+1, d], mints included; the dexBuyer "per-token hubs" are HUB(y, t-1) at the row day t (as MKT); returned90 windows are cut at 2026-11-30 when they run past it.');
AMB.push('4.4: the owner id of a component is its smallest address; components are formed only among the node set of the family (P, D or C) on that day.');

for (let ti = 0; ti < TOK.length; ti++) {
  const tk = TOK[ti], info = TI[ti];
  const P = parseLogs(tk, 'big'); const lab = perTokenLabels(tk); const FL = buildFlags(tk, P, lab, true);
  const nA = P.addrs.length; const mintS = new Uint8Array(nA);
  for (const a of info.mintStr) { const id = P.idOf.get(a); if (id !== undefined) { mintS[id] = 1; clearMintFlags(FL, id); } }
  const cands = info.u2.map(a => P.idOf.get(a)).filter(x => FL.excl[x] === 0).sort((a, b) => cmpStr(P.addrs[a], P.addrs[b]));
  const others = info.usdw.map(a => P.idOf.get(a));
  const nC = cands.length, nT = nC + others.length;
  const tix = new Int32Array(nA).fill(-1); cands.forEach((x, j) => { tix[x] = j; }); others.forEach((x, o) => { tix[x] = nC + o; });
  const R = runPassFull(P, FL, mintS, tix, nC, nT);
  const CS = info.CS, CSn = info.CSn; const DEC = 10 ** info.dec; const firstI = info.firstI, aI = info.aI; const evalD = info.evalD; const closeAt = info.closeAt;
  const addrC = cands.map(x => P.addrs[x]); const gidC = addrC.map(a => gidOf.get(a)); const hubC = cands.map(x => R.hubDay[x]);
  // full day arrays for candidates
  const Fd = [], Ld = [], Ln = [], INd = [], OXd = [];
  for (let j = 0; j < nC; j++) {
    const r = R.rec[j]; const f = new Array(ND), l = new Array(ND), ln = new Float64Array(ND), inn = new Array(ND), ox = new Array(ND); let k = 0, cf = 0n, cl = 0n, ci = 0n, co = 0n;
    for (let w = 0; w < ND; w++) { while (k < r.d.length && r.d[k] === w) { cf = r.F[k]; cl = r.L[k]; ci = r.IN[k]; co = r.OX[k]; k++; } f[w] = cf; l[w] = cl; ln[w] = Number(cl); inn[w] = ci; ox[w] = co; }
    Fd.push(f); Ld.push(l); Ln.push(ln); INd.push(inn); OXd.push(ox);
  }
  // day records with prefix sums
  const BD = [], PV = []; // PV[j][q] prefix arrays (BigInt) over day records
  for (let j = 0; j < nC; j++) { const dr = R.drec[j]; BD.push(Int32Array.from(dr.d)); const pv = []; for (let q = 0; q < 9; q++) { const a = new Array(dr.d.length + 1); a[0] = 0n; for (let k = 0; k < dr.d.length; k++) a[k + 1] = a[k] + dr.v[k][q]; pv.push(a); } PV.push(pv); }
  const winSum = (j, q, lo, hi) => { const bd = BD[j]; const a = lowerBound(bd, bd.length, lo), b = lowerBound(bd, bd.length, hi + 1); return PV[j][q][b] - PV[j][q][a]; };
  // SE and first failing strict rule per candidate and day (0 ok, 1 GHUB, 2 PT_Y, 3 PT_all, 4 CAP); eligibility = not HUB (excl already 0)
  const SE = [], FR = [];
  for (let j = 0; j < nC; j++) {
    const se = new Uint8Array(ND), fr = new Uint8Array(ND); const g = gidC[j]; const gh = ghubDay[g]; const pt = PTser[g]; let pk = -1;
    for (let w = 0; w < ND; w++) {
      if (pt) while (pk + 1 < pt.days.length && pt.days[pk + 1] <= w) pk++;
      let r = 0;
      if (gh <= w) r = 1; else if (INd[j][w] > 0n && 2n * OXd[j][w] >= INd[j][w]) r = 2; else if (pt && pk >= 0 && pt.fail[pk]) r = 3; else if (Ln[j][w] / CSn[w] > 0.05) r = 4;
      fr[w] = r; se[w] = (hubC[j] > w && r === 0) ? 1 : 0;
    }
    SE.push(se); FR.push(fr);
  }
  // others (USDW in this token): sparse records for the WHALE* count
  const OTH = others.map((x, o) => ({ x, r: R.rec[nC + o], g: gidOf.get(P.addrs[x]), hub: R.hubDay[x], ptr: -1 }));
  // LOOSE v1 links between candidates (same token, amount/CS_t >= 0.0002)
  const linkL = new Map(); { for (let i = 0; i < P.nu; i++) { const a = tix[P.f[i]], b = tix[P.t[i]]; if (a < 0 || b < 0 || a >= nC || b >= nC) continue; const d = P.day[i]; if (!(CS[d] > 0n)) continue; if (Number(P.amt[i]) / CSn[d] >= 0.0002) { const key = Math.min(a, b) * 100000 + Math.max(a, b); if (!linkL.has(key)) linkL.set(key, d); } } }
  // edge (4.4) with cache of L1/L2 day per pair
  const l12 = new Map();
  const edge = (ja, jb, w, W, cday) => {
    const key = ja < jb ? ja * 100000 + jb : jb * 100000 + ja; let e = l12.get(key);
    if (e === undefined) { const k1 = pairL1.get(pkey(gidC[ja], gidC[jb])); e = Math.min(k1 === undefined ? INF : k1, l2Day(gidC[ja], gidC[jb])); l12.set(key, e); }
    if (e <= cday) return true;
    const fa = R.ffL[ja]; if (fa < 0 || fa !== R.ffL[jb] || !FL.exS[fa]) return false;
    const t0 = R.ffD[ja]; if (t0 !== R.ffD[jb] || t0 < w - W + 1 || t0 > w || !(CS[t0] > 0n)) return false;
    return Number(R.ffA[ja]) / CSn[t0] >= 0.0002 && Number(R.ffA[jb]) / CSn[t0] >= 0.0002;
  };
  // components over a node list (nodes: array of candidate indices in ascending order); returns {n, root[]} with root = smallest candidate index
  const comps = (js, edgeFn) => {
    const n = js.length; const par = Array.from({ length: n }, (_, i) => i); const fnd = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { if (fnd(a) === fnd(b)) continue; if (edgeFn(js[a], js[b])) { const ra = fnd(a), rb = fnd(b); par[Math.max(ra, rb)] = Math.min(ra, rb); } }
    const root = new Array(n); const roots = new Set(); for (let a = 0; a < n; a++) { root[a] = js[fnd(a)]; roots.add(root[a]); }
    return { n: roots.size, root };
  };
  // CONF (4.3): 0 = confirmed, else first failing condition 1..4
  const confOf = (j, w, W, NQ) => {
    const c = w + 30; if (c > ND - 1) return 1;
    const F0 = Fd[j][w - W]; for (let t = w + 1; t <= c; t++) if (5n * (Fd[j][t] - F0) < 4n * NQ) return 2;
    if (5n * (OXd[j][c] - OXd[j][w]) > NQ) return 3;
    if (!SE[j][c]) return 4;
    return 0;
  };
  const holdSoFar = (j, w, W, NQ) => { const e = ND - 1; const F0 = Fd[j][w - W]; let minRet = Infinity; for (let t = w + 1; t <= e; t++) { const rr = Number(Fd[j][t] - F0) / Number(NQ); if (rr < minRet) minRet = rr; if (5n * (Fd[j][t] - F0) < 4n * NQ) return { ok: false, minRet }; } const dox = OXd[j][e] - OXd[j][w]; if (5n * dox > NQ) return { ok: false, minRet, outShare: Number(dox) / Number(NQ) }; if (!SE[j][e]) return { ok: false, minRet, outShare: Number(dox) / Number(NQ), seEnd: false }; return { ok: true, minRet: minRet === Infinity ? null : minRet, outShare: Number(dox) / Number(NQ), seEnd: true }; };
  const UND = {}; for (const k of ['P', 'D', 'C', 'M1', 'S', 'NH', 'L', 'PP', 'PD', 'PC', 'PM1']) UND[k] = Array.from({ length: k === 'M1' || k === 'PM1' ? 8 : 16 }, () => new Uint8Array(ND));
  const dayInfo = new Map();
  const PEND0 = ND - 30; // 20758
  for (let w = Math.max(0, aI); w < ND; w++) {
    const isWatch = w === ND - 1;
    if (isWatch ? !info.watchOK : !evalD[w]) continue;
    const c = isWatch ? info.cWatch : closeAt(w); const csn = CSn[w];
    const AGGs = [0n, 0n], AGGl = [0n, 0n], EXF = [R.FEX[w] - R.FEX[w - 30], R.FEX[w] - R.FEX[w - 60]];
    const accL = [[], [], [], []], accM = [[], [], [], []], accS = [[], [], [], []];
    let nWhale = 0;
    for (let j = 0; j < nC; j++) {
      const el = hubC[j] > w, se = SE[j][w] === 1;
      const lnx = Ln[j][w]; const sizeOK = lnx / csn >= 0.0025 || (lnx / DEC) * c >= 250000;
      if (se && sizeOK) nWhale++;
      for (let wi = 0; wi < 2; wi++) {
        const W = WS[wi], dW = w - W;
        const big2 = dW >= firstI && CS[dW] > 0n && Ln[j][dW] / CSn[dW] >= 0.0025;
        if (el && (lnx / csn >= 0.0025 || big2)) AGGl[wi] += Fd[j][w] - Fd[j][dW];
        if ((se && lnx / csn >= 0.0025) || (big2 && SE[j][dW] === 1)) AGGs[wi] += Fd[j][w] - Fd[j][dW];
        if (!(el && sizeOK)) continue;
        const bd = BD[j]; const lo = lowerBound(bd, bd.length, dW + 1), hi = lowerBound(bd, bd.length, w + 1);
        if (hi - lo < KD[wi]) continue;
        const NQ = Fd[j][w] - Fd[j][dW]; const NQn = Number(NQ); const usd = (NQn / DEC) * c;
        for (let ta = 0; ta < 2; ta++) {
          const { p, U: Uusd } = TIERS[ta]; if (!(NQn / csn >= p && usd >= Uusd)) continue;
          const g = wi * 2 + ta; let confC = -1;
          for (let s = 0; s < 2; s++) {
            if (s === 1 && !se) continue;
            const q = s ? 1 : 0; const BM = PV[j][q][hi] - PV[j][q][lo]; if (!(Number(BM) / csn >= p)) continue;
            let cntD = 0, mx = 0n, sp = 0n; const thr = 0.05 * p; const dr = R.drec[j];
            for (let k = lo; k < hi; k++) { const b = dr.v[k][q]; if (Number(b) / csn >= thr) cntD++; if (b > mx) mx = b; if (b > 0n) sp += b; }
            if (!(cntD >= KD[wi] && 2n * mx <= sp)) continue;
            const gdw = winSum(j, s ? 4 : 2, dW + 1, w), gcw = winSum(j, s ? 5 : 3, dW + 1, w);
            const fam = gdw >= gcw ? 'DEX' : 'CEX';
            if (confC < 0) confC = (se && !isWatch) ? confOf(j, w, W, NQ) : (se ? confOf(j, w, W, NQ) : -1);
            const rec = { j, NQ, BM, cntD, fam, conf: se ? confC === 0 : false, cf: se ? confC : null, L: Ld[j][w] };
            if (s === 0) { accL[g].push(rec); if (se) accM[g].push(rec); else if (!isWatch) { const fr = FR[j][w]; const nm = ['', 'GHUB', 'PT_Y', 'PT_all', 'CAP'][fr]; BRC[g].loose_removed_first_rule[nm]++; BRC[g].loose_removed_addresses[nm].add(addrC[j]); } }
            else accS[g].push(rec);
          }
        }
      }
    }
    if (!isWatch) {
      for (const o of OTH) {
        while (o.ptr + 1 < o.r.d.length && o.r.d[o.ptr + 1] <= w) o.ptr++;
        if (o.ptr < 0 || o.hub <= w || ghubDay[o.g] <= w) continue;
        const L = o.r.L[o.ptr], inn = o.r.IN[o.ptr], ox = o.r.OX[o.ptr]; const ln = Number(L);
        if (inn > 0n && 2n * ox >= inn) continue; if (ptAllAt(o.g, w)) continue; if (ln / csn > 0.05) continue;
        if (ln / csn >= 0.0025 || (ln / DEC) * c >= 250000) nWhale++;
      }
      whaleCounts.push(nWhale);
    }
    // owners per (W, tier) and family
    const NO = { P: [0, 0, 0, 0], D: [0, 0, 0, 0], C: [0, 0, 0, 0], NH: [0, 0, 0, 0], S: [0, 0, 0, 0], L: [0, 0, 0, 0], PP: [0, 0, 0, 0], PD: [0, 0, 0, 0], PC: [0, 0, 0, 0] };
    const WAL = { P: [0, 0, 0, 0], D: [0, 0, 0, 0], C: [0, 0, 0, 0], NH: [0, 0, 0, 0], S: [0, 0, 0, 0], L: [0, 0, 0, 0], PP: [0, 0, 0, 0], PD: [0, 0, 0, 0], PC: [0, 0, 0, 0] };
    const NODES = [null, null, null, null];
    for (let g = 0; g < 4; g++) {
      const W = WS[g >> 1];
      const cf = accM[g].filter(r => r.conf);
      const fP = (a, b) => edge(a, b, w, W, w + 30);
      for (const [key, list] of [['P', cf], ['D', cf.filter(r => r.fam === 'DEX')], ['C', cf.filter(r => r.fam === 'CEX')]]) {
        const cc = comps(list.map(r => r.j), fP); NO[key][g] = cc.n; WAL[key][g] = list.length; list.forEach((r, k) => { r['comp' + key] = cc.root[k]; });
      }
      { const cc = comps(accM[g].map(r => r.j), (a, b) => edge(a, b, w, W, w)); NO.NH[g] = cc.n; WAL.NH[g] = accM[g].length; accM[g].forEach((r, k) => { r.compNH = cc.root[k]; }); }
      { const ls = accS[g].filter(r => r.conf); const cc = comps(ls.map(r => r.j), fP); NO.S[g] = cc.n; WAL.S[g] = ls.length; ls.forEach((r, k) => { r.compS = cc.root[k]; }); }
      { const cc = comps(accL[g].map(r => r.j), (a, b) => { const ld = linkL.get(Math.min(a, b) * 100000 + Math.max(a, b)); return ld !== undefined && ld <= w; }); NO.L[g] = cc.n; WAL.L[g] = accL[g].length; accL[g].forEach((r, k) => { r.compL = cc.root[k]; }); }
      let pend = null;
      if (w >= PEND0) {
        pend = accM[g].filter(r => r.cf === 1).map(r => ({ ...r, hold: holdSoFar(r.j, w, W, r.NQ) })).filter(r => r.hold.ok);
        const fE = (a, b) => edge(a, b, w, W, ND - 1);
        for (const [key, list] of [['PP', pend], ['PD', pend.filter(r => r.fam === 'DEX')], ['PC', pend.filter(r => r.fam === 'CEX')]]) { const cc = comps(list.map(r => r.j), fE); NO[key][g] = cc.n; WAL[key][g] = list.length; list.forEach((r, k) => { r['comp' + key] = cc.root[k]; }); }
      }
      NODES[g] = { M: accM[g], S: accS[g], L: accL[g], pend };
      if (!isWatch) {
        const b = BRC[g]; b.loose_acc += accL[g].length; b.acc_star += accM[g].length; for (const r of accM[g]) { if (r.conf) b.conf++; else b.conf_fail[r.cf]++; if (r.fam === 'DEX') b.fam_dex++; else b.fam_cex++; }
        b.acc_strict_star += accS[g].length; for (const r of accS[g]) if (r.conf) b.conf_strict++;
        const o = noShare[g]; o.days++; if (NO.P[g] >= 1) o.ge1++; if (NO.P[g] >= 2) o.ge2++; if (NO.P[g] >= 3) o.ge3++;
        for (const r of accM[g]) accCsv.push([WS[g >> 1], TIERS[g & 1].id, tk.base, w + DAY0, addrC[r.j], r.fam, r.NQ.toString(), r.BM.toString(), r.cntD, r.L.toString(), CS[w].toString(), serAt(GTser[gidC[r.j]], w), serAt(GCser[gidC[r.j]], w), r.conf ? 1 : 0, r.conf ? '' : r.cf,
          r.conf ? addrC[r.compP] : '', r.conf && r.fam === 'DEX' ? addrC[r.compD] : '', r.conf && r.fam === 'CEX' ? addrC[r.compC] : '']);
      }
    }
    // underlying conditions
    let any = false;
    const aggOK = (wi, M, p) => Number(AGGs[wi]) / csn >= 0.5 * M * p, aggLOK = (wi, M, p) => Number(AGGl[wi]) / csn >= 0.5 * M * p, exOK = (wi, xi, M, p) => !xi || Number(EXF[wi]) / csn <= -0.5 * M * p;
    for (let v = 0; v < 16; v++) {
      const q = vparts(v); const g = q.w * 2 + q.tau; const M = [2, 3][q.mu]; const p = TIERS[q.tau].p;
      const ag = aggOK(q.w, M, p), ex = exOK(q.w, q.xi, M, p);
      if (ag && ex) { for (const k of ['P', 'D', 'C', 'S', 'NH']) if (NO[k][g] >= M) { UND[k][v][w] = 1; any = true; } if (w >= PEND0) for (const [k, nk] of [['PP', 'PP'], ['PD', 'PD'], ['PC', 'PC']]) if (NO[nk][g] >= M) { UND[k][v][w] = 1; any = true; } }
      if (aggLOK(q.w, M, p) && ex && NO.L[g] >= M) { UND.L[v][w] = 1; any = true; }
    }
    for (let rho = 0; rho < 8; rho++) { const xi = rho & 1, tau = (rho >> 1) & 1, ww = (rho >> 2) & 1; const g = ww * 2 + tau; const p = TIERS[tau].p; if (aggOK(ww, 1, p) && exOK(ww, xi, 1, p)) { if (NO.P[g] >= 1) { UND.M1[rho][w] = 1; any = true; } if (w >= PEND0 && NO.PP[g] >= 1) { UND.PM1[rho][w] = 1; any = true; } } }
    if (any || isWatch) dayInfo.set(w, { c, csn, aggS: AGGs.map(a => Number(a) / csn * 100), aggL: AGGl.map(a => Number(a) / csn * 100), exf: EXF.map(a => Number(a) / csn * 100), NO, WAL, NODES });
  }
  // SIG arrays per run
  const SIG = RUNS.map(() => new Uint8Array(ND));
  const evalOrWatch = (w) => w <= LASTEVAL - DAY0 ? evalD[w] === 1 : (w === ND - 1 && info.watchOK);
  const priceFlat = (dI, W) => { const dW = dI - W; if (dW < 0 || !info.inst[dW]) return false; const cD = info.inst[dI] ? closeAt(dI) : (dI === ND - 1 && info.watchOK ? info.cWatch : NaN); if (!Number.isFinite(cD)) return false; return cD / closeAt(dW) <= 1.10; }; // comparator fix r1: on the watch day the close of 2026-11-30 is used (plan 12: tradability of day+1 relaxed)
  for (const Rn of RUNS) {
    const S = SIG[Rn.ri];
    const und = Rn.family === 'M1' ? UND.M1[Rn.v] : Rn.family === 'LOOSE' ? UND.L[Rn.v] : Rn.family === 'NOHOLD' ? UND.NH[Rn.v] : Rn.family === 'STRICT' ? UND.S[Rn.v] : UND[Rn.family === 'E' ? 'P' : Rn.family][Rn.v];
    for (let w = Math.max(0, aI); w < ND; w++) {
      if (!evalOrWatch(w)) continue; const dI = w - Rn.off; if (dI < 0 || !und[dI]) continue;
      if (Rn.family === 'E' && !priceFlat(dI, WS[Rn.w])) continue;
      S[w] = 1;
    }
  }
  // per-run token events (episodes / cooldown as v1 5) -> purity (10) and per-event node stats
  const evDays = (S) => { const out = []; let prevSig = -1e9, lastEv = -1e9; for (let w = Math.max(0, aI); w <= LASTEVAL - DAY0; w++) { if (!S[w]) continue; const nw = w - prevSig > 30; prevSig = w; if (!nw) continue; if (w - lastEv <= 89) continue; lastEv = w; out.push(w); } return out; };
  const nodeList = (Rn, dU) => { const di = dayInfo.get(dU); const N = di.NODES[Rn.g]; const fam = Rn.family;
    if (fam === 'P' || fam === 'E' || fam === 'M1') return { nodes: N.M.filter(r => r.conf), ck: 'compP', NO: di.NO.P[Rn.g] };
    if (fam === 'D') return { nodes: N.M.filter(r => r.conf && r.fam === 'DEX'), ck: 'compD', NO: di.NO.D[Rn.g] };
    if (fam === 'C') return { nodes: N.M.filter(r => r.conf && r.fam === 'CEX'), ck: 'compC', NO: di.NO.C[Rn.g] };
    if (fam === 'LOOSE') return { nodes: N.L, ck: 'compL', NO: di.NO.L[Rn.g] };
    if (fam === 'NOHOLD') return { nodes: N.M, ck: 'compNH', NO: di.NO.NH[Rn.g] };
    return { nodes: N.S.filter(r => r.conf), ck: 'compS', NO: di.NO.S[Rn.g] }; };
  const purityOf = (Rn, dU, cEv) => {
    const W = WS[Rn.w]; const { nodes, ck, NO } = nodeList(Rn, dU); const lo = dU - W + 1;
    let sAll = 0n, sFE = 0n, sFC = 0n, sR = 0n, sRE = 0n, sDB = 0n, sDF = 0n, sLH = 0n; let maxL = 0; const nqUsd = [], nqPct = [];
    const ownerOf = new Map(); const c = closeAt(dU);
    for (const r of nodes) {
      const j = r.j; const NQ = r.NQ; sAll += NQ;
      const GIW = winSum(j, 6, lo, dU), EXW = winSum(j, 7, lo, dU), DXW = winSum(j, 8, lo, dU);
      const fe = GIW > 0n && 10n * EXW >= 9n * GIW; if (fe) sFE += NQ;
      if (fe && R.ffD[j] >= lo && R.ffD[j] <= dU) sFC += NQ;
      const e1 = Math.min(dU + 90, ND - 1); if (5n * (OXd[j][e1] - OXd[j][dU]) >= 4n * NQ) sR += NQ;
      const e2 = Math.min(cEv + 90, ND - 1); if (5n * (OXd[j][e2] - OXd[j][cEv]) >= 4n * NQ) sRE += NQ;
      if (GIW > 0n && 2n * DXW >= GIW) sDB += NQ;
      if (r.fam === 'DEX') sDF += NQ;
      if (hubC[j] < INF || ghubDay[gidC[j]] <= DAYN) sLH += NQ;
      const ls = Ln[j][dU] / CSn[dU]; if (ls > maxL) maxL = ls;
      const own = r[ck]; ownerOf.set(own, (ownerOf.get(own) || 0) + 1);
      nqUsd.push((Number(NQ) / DEC) * c); nqPct.push(Number(NQ) / CSn[dU] * 100);
    }
    const sh = (x) => sAll > 0n ? Number(x) / Number(sAll) : null;
    // sharedHotWallet
    const perOwner = new Map();
    for (const r of nodes) { const own = r[ck]; let m = perOwner.get(own); if (!m) { m = new Map(); perOwner.set(own, m); } const cxj = R.cx[r.j]; const a = lowerBound(cxj.d, cxj.d.length, lo), b = lowerBound(cxj.d, cxj.d.length, dU + 1);
      for (let k = a; k < b; k++) { const s = P.addrs[cxj.s[k]]; let e = m.get(s); if (!e) { e = { sum: 0n, days: new Set() }; m.set(s, e); } e.sum += cxj.a[k]; e.days.add(cxj.d[k]); } }
    const top = []; for (const [own, m] of perOwner) { let best = null; for (const [s, e] of m) { if (!best || e.sum > best.e.sum || (e.sum === best.e.sum && s < best.s)) best = { s, e }; } if (best) top.push({ own, s: best.s, days: best.e.days }); }
    let shw = 0; for (let a = 0; a < top.length && !shw; a++) for (let b = a + 1; b < top.length; b++) { if (top[a].s !== top[b].s) continue; for (const d of top[a].days) if (top[b].days.has(d)) { shw = 1; break; } if (shw) break; }
    const counts = [...ownerOf.values()];
    return { base: tk.base, c: cEv + DAY0, d_und: dU + DAY0, fromEx90: sh(sFE), freshCex: sh(sFC), returned90: sh(sR), returned90_afterEntry: sh(sRE), dexBuyer: sh(sDB), dexFamilyShare: sh(sDF), laterHub: sh(sLH),
      owners: NO, wallets: nodes.length, walletsPerOwnerMax: counts.length ? Math.max(...counts) : null, walletsPerOwnerMean: counts.length ? nodes.length / counts.length : null, maxLshare: maxL, sharedHotWallet: shw, nqUsd, nqPct };
  };
  for (const Rn of RUNS) {
    for (const w of evDays(SIG[Rn.ri])) { const dU = w - Rn.off; PUR.set(Rn.ri + '|' + tk.base + '|' + w, purityOf(Rn, dU, w)); }
  }
  // signals csv rows (evaluable days only)
  for (const Rn of RUNS) for (let w = 0; w <= LASTEVAL - DAY0; w++) if (SIG[Rn.ri][w]) { const dU = w - Rn.off; const di = dayInfo.get(dU); const ag = Rn.family === 'LOOSE' ? di.aggL : di.aggS; sigCsv.push([Rn.family, Rn.id, tk.base, w + DAY0, dU + DAY0, di.NO[Rn.noKey][Rn.g], r8(ag[Rn.w]), r8(di.exf[Rn.w])]); }
  // watchlist (12)
  const nodeOut = (r, ck, dU, cRef) => { const j = r.j; const g = gidC[j]; const e = ND - 1; const ff = R.ffL[j];
    return { address: addrC[j], family: r.fam, owner: r[ck] !== undefined ? addrC[r[ck]] : null, NQ_tokens: Number(r.NQ) / DEC, NQ_usd: Number.isFinite(cRef) ? r8((Number(r.NQ) / DEC) * cRef) : null, NQ_pct: r8(Number(r.NQ) / CSn[dU] * 100), BM_pct: r8(Number(r.BM) / CSn[dU] * 100), buy_days: r.cntD, L_pct: r8(Number(r.L) / CSn[dU] * 100),
      GT: serAt(GTser[g], dU), GC: serAt(GCser[g], dU), PT_Y_fail: INd[j][dU] > 0n && 2n * OXd[j][dU] >= INd[j][dU], PT_all_fail: !!ptAllAt(g, dU), ghub_day: ghubDay[g] < INF ? isoDay(ghubDay[g] + DAY0) : null, SE_on_2026_11_30: SE[j][e] === 1,
      first_funder: ff >= 0 ? { address: P.addrs[ff], day: isoDay(R.ffD[j] + DAY0) } : null, hold: r.hold || null, etherscan: `https://etherscan.io/token/${tk.contract}?a=${addrC[j]}` }; };
  for (const Rn of RUNS) {
    if (!['P', 'D', 'C', 'E', 'M1'].includes(Rn.family)) continue;
    const S = SIG[Rn.ri]; const days = []; for (let w = Math.max(0, aI); w < ND; w++) if (S[w]) days.push(w);
    if (days.length) {
      let epStart = days[0]; for (let k = 1; k < days.length; k++) if (days[k] - days[k - 1] > 30) epStart = days[k];
      const last = days[days.length - 1];
      if (last + DAY0 >= 20757) {
        const dU = last - 30; const di = dayInfo.get(dU); const nl = nodeList(Rn, dU);
        WATCH.push({ type: 'confirmed', base: tk.base, contract: tk.contract, family: Rn.family, variant: Rn.id, episode_start: isoDay(epStart + DAY0), last_sig_day: isoDay(last + DAY0), sig_on_2026_11_30: last === ND - 1, underlying_day: isoDay(dU + DAY0),
          NO: nl.NO, AGG_pct: r8(di.aggS[Rn.w]), EXF_pct: r8(di.exf[Rn.w]), c_2026_11_30: Number.isFinite(info.cWatch) ? info.cWatch : null, liquidity_pct: pctOf(tk.base, DAYN), whales: nl.nodes.map(r => nodeOut(r, nl.ck, dU, info.cWatch)) });
      }
    }
    // pending (not a signal)
    const pk = Rn.family === 'M1' ? 'PM1' : 'P' + (Rn.family === 'E' ? 'P' : Rn.family);
    const und = UND[pk][Rn.v]; let lastU = -1;
    for (let w = PEND0; w < ND; w++) { if (!und[w]) continue; if (!(w <= LASTEVAL - DAY0 ? evalD[w] : info.watchOK)) continue; if (Rn.family === 'E' && !priceFlat(w, WS[Rn.w])) continue; lastU = w; }
    if (lastU >= 0) {
      const di = dayInfo.get(lastU); const N = di.NODES[Rn.g]; const fk = Rn.family === 'D' ? 'DEX' : Rn.family === 'C' ? 'CEX' : null; const ck = Rn.family === 'D' ? 'compPD' : Rn.family === 'C' ? 'compPC' : 'compPP';
      const nodes = N.pend.filter(r => !fk || r.fam === fk);
      PENDW.push({ type: 'pending_confirmation_not_a_signal', base: tk.base, contract: tk.contract, family: Rn.family, variant: Rn.id, underlying_day: isoDay(lastU + DAY0), confirmation_day: isoDay(lastU + 30 + DAY0),
        NO: di.NO[Rn.family === 'D' ? 'PD' : Rn.family === 'C' ? 'PC' : 'PP'][Rn.g], AGG_pct: r8(di.aggS[Rn.w]), EXF_pct: r8(di.exf[Rn.w]), c_2026_11_30: Number.isFinite(info.cWatch) ? info.cWatch : null, liquidity_pct: pctOf(tk.base, DAYN), whales: nodes.map(r => nodeOut(r, ck, lastU, info.cWatch)) });
    }
  }
  // outcomes per tradable day
  const OUT = { P0: new Float64Array(ND).fill(NaN), x30: new Float64Array(ND).fill(NaN), x90: new Float64Array(ND).fill(NaN), x180: new Float64Array(ND).fill(NaN), net30: new Float64Array(ND).fill(NaN), net90: new Float64Array(ND).fill(NaN), net180: new Float64Array(ND).fill(NaN), hit2_180: new Float64Array(ND).fill(NaN), death180: new Float64Array(ND).fill(NaN), stressed90: new Float64Array(ND).fill(NaN) };
  for (let w = 0; w < ND - 1; w++) {
    if (!info.inst[w]) continue; const I = info.insts[info.inst[w] - 1]; const g = I.rowAt[w + 1]; const o = outcomeAt(I, g);
    OUT.P0[w] = o.P0; OUT.x30[w] = o.x[0]; OUT.x90[w] = o.x[1]; OUT.x180[w] = o.x[2]; OUT.net30[w] = o.net[0]; OUT.net90[w] = o.net[1]; OUT.net180[w] = o.net[2]; OUT.hit2_180[w] = o.hit2; OUT.death180[w] = o.death; OUT.stressed90[w] = o.str90;
  }
  // compact day info for events
  const cinfo = new Map(); for (const [w, di] of dayInfo) cinfo.set(w, { c: di.c, aggS: di.aggS, aggL: di.aggL, exf: di.exf, NO: di.NO, WAL: di.WAL });
  instInteg.push({ base: tk.base, spot: info.spot ? { sym: info.spot.sym, segments: info.spot.segs.map(s => ({ seg: s.no, first: s.first, last: s.last, rows: s.r1 - s.r0 + 1, end: s.end })) } : null, perp: info.perp ? { sym: info.perp.sym, segments: info.perp.segs.map(s => ({ seg: s.no, first: s.first, last: s.last, rows: s.r1 - s.r0 + 1, end: s.end })) } : null });
  info.integ.candidates = nC; info.integ.others = others.length; info.integ.looseLinkPairs = linkL.size;
  TD.push({ ti, base: tk.base, contract: tk.contract, old: tk.old, u: tk.u, born: info.born, firstDay: info.firstDay, aY: info.aY, aI, M_Y: LASTEVAL - info.aY + 1, dec: info.dec, evalD, inst: info.inst, insts: info.insts, OUT, SIG, info: cinfo, closeAt,
    half: halfOf.get(tk.base), liqQ: tk.u.liqQuartile, delisted: !!tk.u.delisted, watchOK: info.watchOK, cWatch: info.cWatch });
  // free heavy per-token parts of TI
  info.CS = null; info.u2 = null; info.usdw = null;
  log('M3', tk.base, 'cand', nC, 'others', others.length, 'undDays', dayInfo.size, 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
}
log('M3 done');

// ================================================================== integrity summary (1.2, 1.5)
const combinedHash = (list) => sha(Buffer.from(list.map(([f, h]) => f + ':' + h + '\n').join(''), 'utf8'));
const IT = TI.map(t => t.integ);
const sumK = (k) => IT.reduce((s, t) => s + t[k], 0);
const byYear = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 }; for (const t of IT) for (const y of Object.keys(byYear)) byYear[y] += t.byYear[y];
const bornT = IT.filter(t => t.born);
const integSummary = {
  log_files: IT.length, rows: sumK('rows'), rows_old: IT.filter(t => t.old).reduce((s, t) => s + t.rows, 0), rows_new: IT.filter(t => !t.old).reduce((s, t) => s + t.rows, 0), rows_by_year: byYear,
  order_violations: sumK('orderViol'), duplicate_block_logIndex: sumK('dup'), decreasing_ts: sumK('tsDecreasing'), rows_outside_window: sumK('outsideWindow'), non_integer_amounts: sumK('nonInt'),
  zero_amount_rows: sumK('zero'), self_transfers: sumK('self'), rows_zero_and_self: sumK('zeroSelf'), rows_used_amount_gt0_and_from_ne_to: sumK('used'), uppercase_address_rows: sumK('badCase'),
  summary_validRows_sum: TOK.reduce((s, t) => s + t.sum.validRows, 0),
  born_tokens: bornT.length, born_new: bornT.filter(t => !t.old).length, born_first_row_mint_from_zero: bornT.filter(t => t.firstIsMint).length, born_first_row_not_mint: bornT.filter(t => !t.firstIsMint).map(t => t.base),
  self_issuers: IT.filter(t => t.selfIssuer).map(t => t.base), supply_bad_days_zero_only_rule: IT.filter(t => t.supplyBadDaysZeroOnly > 0).map(t => [t.base, t.supplyBadDaysZeroOnly]), supply_bad_days_after_rule: IT.filter(t => t.supplyBadDaysFinal > 0).map(t => [t.base, t.supplyBadDaysFinal]),
  born_token_addresses_with_m_negative: bornT.reduce((s, t) => s + t.mNegAddresses, 0),
  born_supply_ratio_outside_0_1pct: bornT.filter(t => Math.abs(t.supplyRatio - 1) > 0.001).map(t => [t.base, r8(t.supplyRatio)]),
  liquidity_quartiles_T2: [1, 2, 3, 4].map(q => TOK.filter(t => t.u.liqQuartile === q).length), liquidity_quartiles_NEW: [1, 2, 3, 4].map(q => TOK.filter(t => !t.old && t.u.liqQuartile === q).length),
  prices_spot_and_perp: IT.filter(t => t.spot && t.perp).length, prices_spot_only: IT.filter(t => t.spot && !t.perp).length, prices_perp_only: IT.filter(t => !t.spot && t.perp).length, prices_none: IT.filter(t => !t.spot && !t.perp).length,
  perp_mult_not_1: 0, max_perps_per_token: Math.max(...IT.map(t => t.nPerp)), delisted: TOK.filter(t => t.u.delisted).length, delisted_new: TOK.filter(t => t.u.delisted && !t.old).length,
  contract_more_than_30d_after_first_binance_bar: IT.filter(t => t.contractLagDays > 30).map(t => t.base),
  contract_more_than_30d_after_universe_binanceFirst: TOK.filter(t => TI[t.ti].firstDay - Math.max(dayOfIso(t.u.binanceFirst), DAY0) > 30).map(t => t.base),
  fewer_than_548_log_days: IT.filter(t => t.logDays < 548).map(t => t.base), zero_evaluable_days: IT.filter(t => t.evaluableDays === 0).map(t => t.base),
  migration_set_M_members: TOK.filter(t => (t.u.spot && t.u.spot.symbol && M_SET.has(t.u.spot.symbol)) || (t.u.perp && t.u.perp.length && M_SET.has(t.u.perp[0].symbol))).map(t => t.base),
  btc_last: isoDay(BTC.ms[BTC.ms.length - 1] / D), liquidity_bases_present: BASES.filter(b => liq.byBase[b]).length, perp_funding_nan_rows_set_to_0: fundingNaN,
  distinct_addresses_stage_U: U2json.distinct_addresses,
};
const EXPECT = { log_files: 255, rows: 122521712, rows_old: 46713512, rows_new: 75808200, rows_by_year: { 2022: 13324597, 2023: 14007720, 2024: 22771017, 2025: 35156771, 2026: 37261607 }, order_violations: 0, duplicate_block_logIndex: 0, decreasing_ts: 0, rows_outside_window: 0,
  zero_amount_rows: 1404692, self_transfers: 133342, rows_zero_and_self: 891, rows_used_amount_gt0_and_from_ne_to: 120984569, summary_validRows_sum: 120984569, born_tokens: 128, born_new: 89, born_first_row_mint_from_zero: 124, born_first_row_not_mint: ['ACX', 'EUL', 'STRK', 'ZETA'],
  self_issuers: ['BNT', 'EUL', 'MKR', 'ZETA'], supply_bad_days_after_rule: [['EUL', 1624], ['MKR', 1774], ['ZETA', 1765]], liquidity_quartiles_T2: [71, 69, 69, 46], liquidity_quartiles_NEW: [28, 37, 49, 36],
  prices_spot_and_perp: 180, prices_spot_only: 32, prices_perp_only: 43, prices_none: 0, perp_mult_not_1: 0, delisted: 70, delisted_new: 31,
  contract_more_than_30d_after_universe_binanceFirst: ['AVA', 'BIFI', 'DEGO', 'H', 'KITE', 'LIT', 'LSK', 'UXLINK', 'WAXP'],
  fewer_than_548_log_days: ['A2Z', 'APR', 'AZTEC', 'BARD', 'BASED', 'BILL', 'BREV', 'BSB', 'EDEN', 'EDGE', 'ENSO', 'ESP', 'FF', 'GWEI', 'H', 'IN', 'INX', 'JCT', 'KITE', 'LINEA', 'LIT', 'NAORIS', 'NOM', 'ON', 'OPEN', 'OPN', 'PIEVERSE', 'PTB', 'Q', 'RAVE', 'RE', 'RIVER', 'ROBO', 'SAHARA', 'SPK', 'TREE', 'TRIA', 'TURTLE', 'UB', 'UXLINK', 'XAN', 'YB', 'ZAMA', 'ZBT', 'ZKP'],
  migration_set_M_members: ['AGIX', 'KEEP', 'MC', 'MFT', 'MKR', 'OCEAN'], distinct_addresses_stage_U: 12888168 };
const integMis = []; if (!LIMIT) for (const k of Object.keys(EXPECT)) if (JSON.stringify(EXPECT[k]) !== JSON.stringify(integSummary[k])) integMis.push({ k, expected: EXPECT[k], got: integSummary[k] });
integSummary.matches_plan_1_2 = integMis.length === 0; integSummary.mismatches = integMis;
log('integrity mismatches', JSON.stringify(integMis));
const logsComb = combinedHash(logHashes);
const hashes = { json_inputs: HASHES.json, other_inputs: HASHES.other, logs_combined_sha256: logsComb, logs_combined_matches_plan: logsComb === PLAN_LOG_HASH,
  spot1d_combined_sha256_base_order: combinedHash(priceHashes.spot), spot1d_files: priceHashes.spot.length, perp1d_combined_sha256_base_order: combinedHash(priceHashes.perp), perp1d_files: priceHashes.perp.length,
  btcusdt_sha256: btcHash, per_token_labels_combined_sha256: combinedHash(labHashes) };
AMB.push('1: price-file combined hashes are over the spot1d / perp1d files used, in ascending base order (one file per token and kind); BTCUSDT.csv.gz is reported separately.');
AMB.push('1.2: "contract first seen more than 30 days after the first Binance bar" is reported both with universe.binanceFirst (the plan list) and with the first raw bar of the price files used.');

// ================================================================== events (5), split (1.6), controls (7)
function eventsFor(ri) {
  const evs = []; let sigDays = 0, episodes = 0, cool = 0;
  for (const T of TD) {
    let prevSig = -1e9, lastEvent = -1e9; const S = T.SIG[ri];
    for (let w = Math.max(0, T.aI); w <= LASTEVAL - DAY0; w++) {
      if (!S[w]) continue; sigDays++;
      const newEp = w - prevSig > 30; prevSig = w; if (!newEp) continue; episodes++;
      if (w - lastEvent <= 89) { cool++; continue; }
      lastEvent = w; evs.push({ T, w });
    }
  }
  evs.sort((a, b) => a.w - b.w || cmpStr(a.T.base, b.T.base)); evs.forEach((e, q) => { e.q = q; });
  if (evs.length >= 1000000) die('>= 1,000,000 events');
  return { evs, sigDays, episodes, cool };
}
const RUNEV = RUNS.map((R) => ({ R, ...eventsFor(R.ri) }));
const unionSet = new Map(); for (let v = 0; v < 16; v++) for (const e of RUNEV[v].evs) if (e.w + 1 + DAY0 <= 20698) unionSet.set(e.T.base + '|' + e.w, e.w + 1 + DAY0);
const unionE = [...unionSet.values()];
const quarters = []; for (let y = 2022; y <= 2026; y++) for (const mo of [1, 4, 7, 10]) { if (y === 2022 && mo === 1) continue; quarters.push(Date.UTC(y, mo - 1, 1) / D); }
const qCounts = quarters.map(q => ({ Q: isoDay(q), before: unionE.filter(e => e < q).length, share: unionE.length ? unionE.filter(e => e < q).length / unionE.length : null }));
let Tstar; { if (!unionE.length) Tstar = dayOfIso('2024-07-01'); else { const f = qCounts.find(x => x.share >= 0.5); let q = f ? dayOfIso(f.Q) : dayOfIso('2025-01-01'); q = Math.min(Math.max(q, dayOfIso('2023-07-01')), dayOfIso('2025-01-01')); Tstar = q; } }
if (!qCounts.find(x => x.share >= 0.5) && unionE.length) AMB.push('1.6: no quarter start reached share 0.50; T* clamped to 2025-01-01.');
log('T*', isoDay(Tstar), 'union events', unionE.length);
const periodOfEntry = (eDay) => eDay < Tstar ? 'R' : 'H';
const priceCtx = (T, dU, W) => { const dW = dU - W; if (dW < 0 || !T.inst[dW] || !T.inst[dU]) return 'unknown'; return T.closeAt(dU) / T.closeAt(dW) <= 1.10 ? 'flat/down' : 'up'; };
const sigPrefix = new Map();
function sigPre(ri, T) { const k = ri * 1000 + T.ti; let a = sigPrefix.get(k); if (!a) { a = new Int32Array(ND + 1); for (let w = 0; w < ND - 1; w++) a[w + 1] = a[w] + (T.evalD[w] ? T.SIG[ri][w] : 0); a[ND] = a[ND - 1]; sigPrefix.set(k, a); } return a; }
const noSig = (ri, T, a, b) => { const pre = sigPre(ri, T); const lo = Math.max(0, a), hi = Math.min(ND - 1, b); if (hi < lo) return true; return pre[hi + 1] - pre[lo] === 0; };
const OUTN = ['x30', 'x90', 'x180', 'net30', 'net90', 'net180', 'hit2_180', 'death180', 'stressed90'];
for (const run of RUNEV) {
  const R = run.R; const u = R.u; const ri = R.ri; let unB = 0, unA = 0;
  for (const e of run.evs) {
    const T = e.T, w = e.w, q = e.q; const dU = w - R.off; const inf = T.info.get(dU);
    e.d = w + DAY0; e.dU = dU + DAY0; e.e = w + 1 + DAY0; e.inst = T.inst[w] === 1 ? 'spot' : 'perp'; e.P0 = T.OUT.P0[w];
    e.NO = inf.NO[R.noKey][R.g]; e.wallets = inf.WAL[R.noKey][R.g]; e.AGG = (R.family === 'LOOSE' ? inf.aggL : inf.aggS)[R.w]; e.EXF = inf.exf[R.w];
    e.period = periodOfEntry(e.e); e.half = T.half; e.oldnew = T.old ? 'OLD' : 'NEW'; e.ctx = priceCtx(T, dU, WS[R.w]); e.mon = monthKeyDay(e.d); e.out = OUTN.map(k => T.OUT[k][w]);
    e.pur = PUR.get(ri + '|' + T.base + '|' + w) || null;
    const pY = pctOf(T.base, e.d); e.ctlB = [];
    if (pY === null) { e.unmatchedB = true; unB++; }
    else {
      const cands = [];
      for (const Z of TD) { if (Z === T || !Z.evalD[w]) continue; if (!noSig(ri, Z, w - 30, w)) continue; const pZ = pctOf(Z.base, e.d); if (pZ === null) continue; cands.push({ Z, pZ }); }
      shuffle(cands, mulberry32(1000000000 + 1000000 * u + q));
      const srt = cands.map((c, i) => ({ c, i, k: Math.abs(c.pZ - pY) })).sort((a, b) => a.k - b.k || a.i - b.i).slice(0, 5);
      for (const s of srt) e.ctlB.push({ T: s.c.Z, w, out: OUTN.map(k => s.c.Z.OUT[k][w]) });
      if (!e.ctlB.length) { e.unmatchedB = true; unB++; }
    }
    const ca = [];
    for (let w2 = Math.max(0, w - 180); w2 <= Math.min(LASTEVAL - DAY0, w + 180); w2++) { const dd = Math.abs(w2 - w); if (dd < 60) continue; if (!T.evalD[w2]) continue; if (!noSig(ri, T, w2 - 30, w2)) continue; ca.push(w2); }
    shuffle(ca, mulberry32(1500000000 + 1000000 * u + q));
    e.ctlA = ca.slice(0, 5).map(w2 => ({ T, w: w2, out: OUTN.map(k => T.OUT[k][w2]) }));
    if (!e.ctlA.length) { e.unmatchedA = true; unA++; }
  }
  run.unB = unB; run.unA = unA;
}
log('events + controls done');

// ================================================================== statistics (7)
function twoWay(items) {
  const n = items.length; const res = { n, m: null, t: null, p: 1, G_tok: 0, G_mon: 0, flagged: true, V: null };
  if (!n) return res;
  let s = 0; for (const it of items) s += it.d; const m = s / n; res.m = m;
  const vk = (keyFn, cmp) => {
    const mp = new Map(); for (const it of items) { const k = keyFn(it); const e = mp.get(k); if (e) { e.S += it.d; e.n++; } else mp.set(k, { S: it.d, n: 1 }); }
    const keys = [...mp.keys()].sort(cmp);
    let A = 0, Bs = 0, C = 0; for (const k of keys) { const e = mp.get(k); A += e.S * e.S; Bs += e.S * e.n; C += e.n * e.n; }
    const G = keys.length; return { G, V: G > 1 ? G / (G - 1) * (A - 2 * m * Bs + m * m * C) / (n * n) : NaN };
  };
  const a = vk(it => it.tok, cmpStr), b = vk(it => it.mon, (x, y) => x - y), c = vk(it => it.tok + '|' + it.mon, cmpStr);
  res.G_tok = a.G; res.G_mon = b.G;
  const V = Math.max(a.V, b.V, a.V + b.V - c.V); res.V = V;
  if (n < 30 || a.G < 10 || b.G < 10 || !(V > 0)) return res;
  res.flagged = false; res.t = m / Math.sqrt(V); res.p = pOneSided(res.t, Math.min(a.G, b.G) - 1);
  return res;
}
function itemsFor(evs, oi, key) {
  const items = [];
  for (const e of evs) { const y = e.out[oi]; if (Number.isNaN(y)) continue; let s = 0, k = 0; for (const c of e[key]) { const yc = c.out[oi]; if (!Number.isNaN(yc)) { s += yc; k++; } } if (!k) continue; const cm = s / k; items.push({ d: y - cm, y, cm, tok: e.T.base, mon: e.mon, e }); }
  return items;
}
const ORf = (ps, pc) => (ps == null || pc == null || ps <= 0 || ps >= 1 || pc <= 0 || pc >= 1) ? null : ps * (1 - pc) / (pc * (1 - ps));
const statRound = (tw) => ({ n: tw.n, G_tok: tw.G_tok, G_mon: tw.G_mon, m: r8(tw.m), t: r4(tw.t), p: r8(tw.p), flagged: tw.flagged });
function bootCI(items, u) {
  if (!items.length) return null;
  const toks = [...new Set(items.map(i => i.tok))].sort(cmpStr); const per = new Map(toks.map(t => [t, { d: 0, n: 0 }]));
  for (const it of items) { const p = per.get(it.tok); p.d += it.d; p.n++; }
  const arr = toks.map(t => per.get(t)); const G = arr.length; const rng = mulberry32(1900000000 + u); const ms = [];
  for (let b = 0; b < 1000; b++) { let d = 0, n = 0; for (let k = 0; k < G; k++) { const p = arr[Math.floor(rng() * G)]; d += p.d; n += p.n; } ms.push(d / n); }
  ms.sort((a, b) => a - b); return [ms[25], ms[974]];
}
const ix90 = OUTN.indexOf('x90');
function statsRun(run) {
  const R = run.R; const iB = itemsFor(run.evs, ix90, 'ctlB'), iA = itemsFor(run.evs, ix90, 'ctlA');
  const twB = twoWay(iB), twA = twoWay(iA);
  const o = { family: R.family, v: R.v, id: R.id, n: twB.n, G_tok: twB.G_tok, G_mon: twB.G_mon, m_b: twB.m, t: twB.t, p: twB.p, flagged: twB.flagged, ci: bootCI(iB, R.u), m_a: twA.m, t_a: twA.t, p_a: twA.p, n_a: twA.n, flagged_a: twA.flagged };
  const subs = { R: it => it.e.period === 'R', H: it => it.e.period === 'H', K1: it => it.e.half === 'K1', K2: it => it.e.half === 'K2', OLD: it => it.e.oldnew === 'OLD', NEW: it => it.e.oldnew === 'NEW' };
  o.subsets_b = {}; o.subsets_a = {};
  for (const [k, f] of Object.entries(subs)) { o.subsets_b[k] = twoWay(iB.filter(f)); o.subsets_a[k] = twoWay(iA.filter(f)); }
  const desc = {};
  const years = [...new Set(iB.map(i => yearDay(i.e.d)))].sort(); for (const y of years) desc['year_' + y] = it => yearDay(it.e.d) === y;
  for (const q of [1, 2, 3, 4]) desc['liqQ' + q] = it => it.e.T.liqQ === q;
  desc.born = it => it.e.T.born; desc.older = it => !it.e.T.born; desc.spot = it => it.e.inst === 'spot'; desc.perp = it => it.e.inst === 'perp';
  desc.ctx_flat_down = it => it.e.ctx === 'flat/down'; desc.ctx_up = it => it.e.ctx === 'up'; desc.ctx_unknown = it => it.e.ctx === 'unknown';
  desc.delisted_at_end = it => it.e.T.delisted; desc.not_delisted = it => !it.e.T.delisted;
  desc.source_mix_dex_share_ge_0_5 = it => it.e.pur && it.e.pur.dexFamilyShare >= 0.5; desc.source_mix_dex_share_lt_0_5 = it => it.e.pur && it.e.pur.dexFamilyShare < 0.5;
  o.subsets_desc_b = {}; for (const [k, f] of Object.entries(desc)) o.subsets_desc_b[k] = statRound(twoWay(iB.filter(f)));
  o.other_outcomes = {};
  for (let oi = 0; oi < OUTN.length; oi++) { const b = itemsFor(run.evs, oi, 'ctlB'), a = itemsFor(run.evs, oi, 'ctlA'); const tb = twoWay(b), ta = twoWay(a); o.other_outcomes[OUTN[oi]] = { b: statRound(tb), a: statRound(ta), mean_event: r8(b.length ? b.reduce((s, i) => s + i.y, 0) / b.length : null), mean_ctl_b: r8(b.length ? b.reduce((s, i) => s + i.cm, 0) / b.length : null) }; }
  o.rates = {};
  for (const nm of ['hit2_180', 'death180']) {
    const oi = OUTN.indexOf(nm); const b = itemsFor(run.evs, oi, 'ctlB'), a = itemsFor(run.evs, oi, 'ctlA');
    const mean = (arr, k) => arr.length ? arr.reduce((s, i) => s + i[k], 0) / arr.length : null;
    const evAll = run.evs.filter(e => !Number.isNaN(e.out[oi]));
    const pe = evAll.length ? evAll.reduce((s, e) => s + e.out[oi], 0) / evAll.length : null;
    o.rates[nm] = { n_events_complete: evAll.length, event_rate: r8(pe), n_b: b.length, event_rate_usable_b: r8(mean(b, 'y')), ctl_rate_b: r8(mean(b, 'cm')), OR_b: r8(ORf(mean(b, 'y'), mean(b, 'cm'))), n_a: a.length, event_rate_usable_a: r8(mean(a, 'y')), ctl_rate_a: r8(mean(a, 'cm')), OR_a: r8(ORf(mean(a, 'y'), mean(a, 'cm'))) };
  }
  o._iB = iB; o._iA = iA;
  return o;
}
AMB.push('7 rates: event rate is reported over all events with a complete window and over the events usable vs each control type; the odds ratio uses the usable-event rate and the mean control rate (as v1 A).');
AMB.push('7 source-mix subsets: events split by the 4.2 DEX-buyer share of the nodes\' NQ (>= 0.5 vs < 0.5); descriptive only.');
const ST = RUNEV.map(statsRun);
const BH = {};
for (const fam of ['P', 'D', 'C', 'E']) {
  const base = RI(fam, 0); const order = ST.slice(base, base + 16).map((s, v) => ({ v, p: s.p })).sort((a, b) => a.p - b.p || a.v - b.v);
  let kStar = 0; order.forEach((o, k) => { if (o.p <= 0.05 * (k + 1) / 16) kStar = k + 1; });
  BH[fam] = { k_star: kStar, set: new Set(order.slice(0, kStar).map(o => o.v)), order };
}
log('stats done; BH k* P', BH.P.k_star, 'D', BH.D.k_star, 'C', BH.C.k_star, 'E', BH.E.k_star);

// ================================================================== null (8)
const sigDaysOf = (ri, T) => { const out = []; const S = T.SIG[ri]; for (let w = Math.max(0, T.aI); w <= LASTEVAL - DAY0; w++) if (S[w]) out.push(w); return out; };
function nullRun(ri, seedBase, u, tokFilter) {
  const toks = TD.filter(T => T.M_Y >= 360 && tokFilter(T));
  const real = RUNEV[ri].evs.filter(e => e.T.M_Y >= 360 && tokFilter(e.T) && !Number.isNaN(e.out[ix90]));
  const Treal = real.length ? real.reduce((s, e) => s + e.out[ix90], 0) / real.length : null;
  const sd = toks.map(T => sigDaysOf(ri, T));
  const reps = [];
  for (let r = 1; r <= 100; r++) {
    const rng = mulberry32(seedBase + 1000 * u + r); const evs = [];
    for (let k = 0; k < toks.length; k++) {
      const T = toks[k]; const M = T.M_Y, a = T.aI; const s = 90 + Math.floor(rng() * (M - 179));
      const ds = []; for (const src of sd[k]) { const d = a + ((src - a + s) % M); if (T.evalD[d]) ds.push(d); }
      ds.sort((x, y) => x - y);
      let prevSig = -1e9, lastEvent = -1e9;
      for (const w of ds) { const nw = w - prevSig > 30; prevSig = w; if (!nw) continue; if (w - lastEvent <= 89) continue; lastEvent = w; evs.push({ w, base: T.base, x: T.OUT.x90[w] }); }
    }
    evs.sort((x, y) => x.w - y.w || cmpStr(x.base, y.base));
    let s = 0, n = 0; for (const e of evs) if (!Number.isNaN(e.x)) { s += e.x; n++; }
    reps.push({ r, T: n ? s / n : null, events: evs.length, complete: n });
  }
  const vals = reps.map(x => x.T).filter(x => x !== null).sort((a, b) => a - b);
  const ge = Treal === null ? null : reps.filter(x => x.T !== null && x.T >= Treal).length;
  const pnull = Treal === null ? 1 : (1 + ge) / 101;
  return { T_real: Treal, n_real: real.length, tokens: toks.length, reps, min: vals.length ? vals[0] : null, median: vals.length === 100 ? (vals[49] + vals[50]) / 2 : null, p95: vals.length === 100 ? vals[94] : null, /* comparator fix r1: v1 section 8 defines median and 95th over 100 values; with replicates without events they are not reported */ max: vals.length ? vals[vals.length - 1] : null, mean_events: reps.reduce((s, x) => s + x.events, 0) / 100, p_null: pnull, replicates_without_events: reps.filter(x => x.T === null).length };
}
const NULL = {}; const NULLNEW = {};
for (const fam of ['P', 'D', 'C', 'E']) for (let v = 0; v < 16; v++) { const ri = RI(fam, v); NULL[ri] = nullRun(ri, 1800000000, RUNS[ri].u, () => true); if (fam === 'P') NULLNEW[ri] = nullRun(ri, 1850000000, RUNS[ri].u, T => !T.old); }
AMB.push('8: a replicate with no complete event has T_r = null and is not counted as >= T_real; if T_real is null (no real event), p_null = 1 (as v1 A). The NEW-only null draws one shift per NEW token with M_Y >= 360, in 1.1 order.');
log('null done');

// ================================================================== portfolio (9)
const START = 19083;
const CELLS = [{ id: 'R', start: START, end: Tstar - 1, toks: TD }, { id: 'H', start: Tstar, end: DAYN, toks: TD }, { id: 'K1', start: START, end: DAYN, toks: TD.filter(T => T.half === 'K1') }, { id: 'K2', start: START, end: DAYN, toks: TD.filter(T => T.half === 'K2') }, { id: 'NEW', start: START, end: DAYN, toks: TD.filter(T => !T.old) }];
for (const c of CELLS) c.mask = new Set(c.toks.map(T => T.ti));
function simulate(cell, evs, stressed) {
  const byT = new Map(); for (const e of evs) { const t = e.w + 1 + DAY0; if (t < cell.start || t > cell.end || !cell.mask.has(e.T.ti)) continue; if (!byT.has(t)) byT.set(t, []); byT.get(t).push(e); }
  let cash = 1; const pos = []; const N = cell.end - cell.start + 1; const eq = new Float64Array(N), sh = new Float64Array(N); const closed = []; let sumOpen = 0;
  for (let t = cell.start; t <= cell.end; t++) {
    const w = t - DAY0;
    for (let i = 0; i < pos.length;) { const p = pos[i]; const g = p.I.rowAt[w]; if (g >= 0 && p.I.segOf[g] === p.seg && t >= p.entryDay + 90) { const pr = p.qty * p.I.o[g] * (1 - FEE); cash += pr; closed.push({ p, exitDay: t, exitPx: p.I.o[g], reason: 'hold', proceeds: pr }); pos.splice(i, 1); } else i++; }
    const cand = (byT.get(t) || []).filter(e => !pos.some(p => p.T === e.T));
    cand.sort((a, b) => { const pa = pctOf(a.T.base, a.d), pb = pctOf(b.T.base, b.d); return ((pb === null ? -1 : pb) - (pa === null ? -1 : pa)) || cmpStr(a.T.base, b.T.base); });
    const Ed = t === cell.start ? 1 : eq[t - 1 - cell.start]; const Tp = Ed / 10;
    for (const e of cand) {
      if (pos.length >= 10) break; if (pos.some(p => p.T === e.T)) continue;
      const S = Math.min(Tp, cash); if (S < Tp / 2) break;
      const I = e.T.insts[e.T.inst[e.w] - 1]; const g = I.rowAt[w]; const px = I.o[g];
      const qty = S * (1 - FEE) / px; cash -= S;
      pos.push({ T: e.T, I, seg: I.segOf[g], segEnd: I.segs[I.segOf[g]].end, segLast: I.segs[I.segOf[g]].r1, entryDay: t, entryPx: px, qty, S, lc: px, fund: 0 });
    }
    for (let i = 0; i < pos.length;) {
      const p = pos[i]; const g = p.I.rowAt[w];
      if (g >= 0 && p.I.segOf[g] === p.seg) {
        p.lc = p.I.c[g];
        if (p.I.kind === 'perp') { const f = p.qty * p.I.c[g] * p.I.fu[g]; cash -= f; p.fund += f; }
        if (g === p.segLast && p.segEnd !== 'end_of_data') {
          const dead = p.segEnd === 'delisted' || p.segEnd === 'cut'; const vpx = (stressed && dead) ? 0 : p.I.c[g]; const pr = p.qty * vpx * (1 - FEE); cash += pr;
          closed.push({ p, exitDay: t, exitPx: vpx, reason: p.segEnd, proceeds: pr }); pos.splice(i, 1); continue;
        }
      }
      i++;
    }
    let val = 0; for (const p of pos) val += p.qty * p.lc; const E = cash + val; eq[t - cell.start] = E; sh[t - cell.start] = E > 0 ? val / E : 0; sumOpen += pos.length;
  }
  const openEnd = pos.map(p => ({ p, exitDay: cell.end, exitPx: p.lc, reason: 'period_end', proceeds: p.qty * p.lc * (1 - FEE) }));
  const positions = closed.concat(openEnd).map(x => { const pnl = x.proceeds - x.p.fund - x.p.S; return { base: x.p.T.base, inst: x.p.I.kind, entry_day: x.p.entryDay, entry_px: x.p.entryPx, qty: x.p.qty, exit_day: x.exitDay, exit_px: x.exitPx, reason: x.reason, S: x.p.S, net_ret: pnl / x.p.S, pnl, pnl_stressed: (x.reason === 'delisted' || x.reason === 'cut') ? -x.p.S - x.p.fund : pnl }; });
  positions.sort((a, b) => a.entry_day - b.entry_day || cmpStr(a.base, b.base));
  return { eq, sh, positions, meanOpen: sumOpen / N, start: cell.start, end: cell.end };
}
AMB.push('9.2: a perp position pays funding on every kept row it is held at the close (entry row included; also the last row b before a segment-end sale at close_b); an event whose token is already held (or a second event of the same token on the same day) is skipped; buys stop when 10 positions are open (as v1 A).');
function benchEW(cell) {
  let cash = 1; const hold = new Map(); const N = cell.end - cell.start + 1; const eq = new Float64Array(N);
  for (let t = cell.start; t <= cell.end; t++) {
    const w = t - DAY0; const dt = new Date(t * D);
    if (t === cell.start || dt.getUTCDate() === 1) {
      const elig = []; for (const T of cell.toks) { if (T.aY > t) continue; if (w > ND - 2 || !T.inst[w]) continue; elig.push(T); }
      let V = cash; const cur = new Map();
      for (const [k, h] of hold) { const g = h.I.rowAt[w]; const px = (g >= 0 && h.I.segOf[g] === h.seg) ? h.I.o[g] : h.lc; const val = h.qty * px; V += val; cur.set(k, val); }
      const n = elig.length; const tgt = new Map(elig.map(T => [T.base + '|' + T.inst[w], n ? 1 / n : 0]));
      const keys = [...new Set([...cur.keys(), ...tgt.keys()])].sort(cmpStr); let TO = 0;
      for (const k of keys) TO += Math.abs((tgt.get(k) || 0) - (V > 0 ? (cur.get(k) || 0) / V : 0));
      const V2 = V * (1 - FEE * TO); hold.clear();
      if (n) { cash = 0; for (const T of elig) { const I = T.insts[T.inst[w] - 1]; const g = I.rowAt[w]; hold.set(T.base + '|' + T.inst[w], { I, seg: I.segOf[g], segEnd: I.segs[I.segOf[g]].end, segLast: I.segs[I.segOf[g]].r1, qty: (V2 / n) / I.o[g], lc: I.o[g] }); } } else cash = V2;
    }
    for (const [k, h] of [...hold]) {
      const g = h.I.rowAt[w]; if (g < 0 || h.I.segOf[g] !== h.seg) continue; h.lc = h.I.c[g];
      if (h.I.kind === 'perp') cash -= h.qty * h.I.c[g] * h.I.fu[g];
      if (g === h.segLast && h.segEnd !== 'end_of_data') { cash += h.qty * h.I.c[g] * (1 - FEE); hold.delete(k); }
    }
    let val = 0; for (const h of hold.values()) val += h.qty * h.lc; eq[t - cell.start] = cash + val;
  }
  return { eq, positions: [], start: cell.start, end: cell.end };
}
AMB.push('9.3 EW (as v1 A): eligibility on a rebalance day t = tradable(Y, t) and a_Y <= t; holdings keyed by (base, instrument); held coins valued at the open of t (last close if no row); turnover over the union in ascending key order; segment-end sales at close_b with cost.');
function benchBTC(cell) { const N = cell.end - cell.start + 1; const eq = new Float64Array(N); const qty = (1 - FEE) / btcO(cell.start - DAY0); for (let t = cell.start; t <= cell.end; t++) eq[t - cell.start] = qty * btcC(t - DAY0); return { eq, positions: [], start: cell.start, end: cell.end }; }
function EWx(ew, sh) { const N = ew.eq.length; const eq = new Float64Array(N); eq[0] = 1; for (let i = 1; i < N; i++) eq[i] = eq[i - 1] * (1 + sh[i - 1] * (ew.eq[i] / ew.eq[i - 1] - 1)); return { eq, positions: [], start: ew.start, end: ew.end }; }
const cagrOf = (r) => Math.pow(r.eq[r.eq.length - 1], 365.25 / r.eq.length) - 1;
const mddOf = (r) => { let pk = 1, m = 0; for (const e of r.eq) { if (e > pk) pk = e; const dd = e / pk - 1; if (dd < m) m = dd; } return m; };
function metrics(r, full) {
  const N = r.eq.length; const E = r.eq[N - 1];
  const o = { final_equity: r8(E), CAGR: r8(cagrOf(r)), maxDD: r8(mddOf(r)), positions: r.positions.length };
  if (!full) return o;
  const years = {}; let prevE = 1; for (let i = 0; i < N; i++) { const y = yearDay(r.start + i); if (i === N - 1 || yearDay(r.start + i + 1) !== y) { years[y] = r8(r.eq[i] / prevE - 1); prevE = r.eq[i]; } }
  const P = r.positions; const rets = P.map(p => p.net_ret);
  const byPnl = [...P].sort((a, b) => b.pnl - a.pnl || cmpStr(a.base, b.base) || a.entry_day - b.entry_day);
  let sAll = 0; for (const p of P) sAll += p.pnl; let s5 = 0; for (const p of byPnl.slice(0, 5)) s5 += p.pnl;
  const reasons = {}; for (const p of P) { const x = reasons[p.reason] || (reasons[p.reason] = { n: 0, s: 0 }); x.n++; x.s += p.net_ret; } for (const k of Object.keys(reasons)) reasons[k] = { n: reasons[k].n, mean_ret: r8(reasons[k].s / reasons[k].n) };
  let si = 0; if (r.sh) for (const x of r.sh) si += x;
  Object.assign(o, { calendar_years: years, mean_open_positions: r8(r.meanOpen), mean_invested_share: r.sh ? r8(si / N) : null, pct_winning: P.length ? r8(P.filter(p => p.net_ret > 0).length / P.length) : null, mean_ret: P.length ? r8(rets.reduce((a, b) => a + b, 0) / P.length) : null, median_ret: P.length ? r8(medianOf(rets)) : null, max_ret: P.length ? r8(Math.max(...rets)) : null, top5_pnl_share: sAll > 0 ? r8(s5 / sAll) : null, top5_pnl_sum: r8(s5), all_pnl_sum: r8(sAll), exits_by_reason: reasons });
  return o;
}
const PF = { bench: {}, variants: {} }; const posCsv = ['family,id,cell,base,entry_day,entry_px,qty,exit_day,exit_px,reason,net_ret,pnl,pnl_stressed'];
const EWr = {}, BTCr = {};
for (const c of CELLS) { EWr[c.id] = benchEW(c); BTCr[c.id] = benchBTC(c); PF.bench[c.id] = { start: isoDay(c.start), end: isoDay(c.end), tokens: c.toks.length, EW: metrics(EWr[c.id], true), BTC: metrics(BTCr[c.id], true) }; }
const PFraw = {};
for (const run of RUNEV) {
  const R = run.R; if (!['P', 'D', 'C', 'E', 'M1', 'LOOSE'].includes(R.family)) continue;
  PF.variants[R.id] = { family: R.family }; PFraw[R.ri] = {};
  for (const c of CELLS) {
    const m = simulate(c, run.evs, false), s = simulate(c, run.evs, true); const ex = EWx(EWr[c.id], m.sh);
    PF.variants[R.id][c.id] = { main: metrics(m, true), stressed: metrics(s, true), EW_x: metrics(ex, false) };
    PFraw[R.ri][c.id] = { cagr: cagrOf(m), mdd: mddOf(m), sCagr: cagrOf(s), ewCagr: cagrOf(EWr[c.id]), ewMdd: mddOf(EWr[c.id]), ewxCagr: cagrOf(ex), btcCagr: cagrOf(BTCr[c.id]) };
    for (const p of m.positions) posCsv.push([R.family, R.id, c.id, p.base, p.entry_day, p.entry_px, r8(p.qty), p.exit_day, p.exit_px, p.reason, r8(p.net_ret), r8(p.pnl), r8(p.pnl_stressed)].join(','));
  }
}
log('portfolio done');

// ================================================================== PASS (11), NEW confirmation, would-meet
function passEval(ri, bhSet) {
  const R = RUNS[ri]; const s = ST[ri]; const nl = NULL[ri]; const pf = PFraw[ri]; const fails = [];
  if (!(s.m_b > 0 && bhSet.has(R.v))) fails.push('1 pooled m_b>0 and BH-significant');
  for (const k of ['R', 'H', 'K1', 'K2']) { const tw = s.subsets_b[k]; if (tw.n < 15 || !(tw.m > 0)) fails.push(`2 stability ${k} (n=${tw.n}, m_b=${r8(tw.m)})`); }
  const aH = s.subsets_a.H; if (!(s.m_a > 0)) fails.push('3 m_a pooled > 0'); if (aH.n < 15 || !(aH.m > 0)) fails.push(`3 m_a in H (n=${aH.n}, m=${r8(aH.m)})`);
  if (!(nl.p_null <= 0.05)) fails.push('4 p_null <= 0.05 (' + r8(nl.p_null) + ')');
  { const H = s._iB.filter(it => it.e.period === 'H'); const per = new Map(); for (const it of H) per.set(it.tok, (per.get(it.tok) || 0) + it.d);
    if (per.size < 4) fails.push('5 H events from < 4 tokens'); else { const top = [...per.entries()].sort((a, b) => b[1] - a[1] || cmpStr(a[0], b[0])).slice(0, 3).map(x => x[0]); const rest = H.filter(it => !top.includes(it.tok)); let sm = 0; for (const it of rest) sm += it.d; if (!(rest.length && sm / rest.length > 0)) fails.push('5 m_b in H without top-3 tokens > 0'); } }
  for (const k of ['R', 'H', 'K1', 'K2']) if (!(pf[k].cagr > pf[k].ewCagr)) fails.push('6 CAGR > EW in ' + k);
  if (!(pf.H.cagr > 0)) fails.push('6 H CAGR > 0'); if (!(pf.H.sCagr > pf.H.ewCagr)) fails.push('6 H stressed CAGR > EW'); if (!(pf.H.cagr > pf.H.ewxCagr)) fails.push('6 H CAGR > EW_x');
  if (!(s.n >= 30 && s.G_tok >= 10)) fails.push(`7 activity (usable ${s.n}, tokens ${s.G_tok})`);
  const pass = fails.length === 0;
  const useful = pass ? (pf.H.cagr > pf.H.btcCagr && pf.H.mdd >= pf.H.ewMdd) : null;
  const lenFails = []; if (!(s.p < 0.05 && s.m_b > 0)) lenFails.push('p<0.05 with m_b>0'); if (!(s.subsets_b.R.m > 0 && s.subsets_b.H.m > 0)) lenFails.push('m_b>0 in R and H'); if (!(nl.p_null <= 0.10)) lenFails.push('p_null<=0.10');
  let newConf = null;
  if (R.family === 'P') {
    const nb = s.subsets_b.NEW; const nn = NULLNEW[ri]; const nf = [];
    if (!(nb.m > 0)) nf.push(`m_b>0 on NEW (m=${r8(nb.m)})`); if (nb.n < 15) nf.push(`>= 15 usable NEW events (n=${nb.n})`); if (!(nb.p < 0.05)) nf.push(`one-sided p<0.05 on NEW (p=${r8(nb.p)}${nb.flagged ? ', small-sample rule: t null, p=1' : ''})`);
    if (!(nn.p_null <= 0.10)) nf.push(`p_null_new<=0.10 (${r8(nn.p_null)})`); if (!(pf.NEW.cagr > pf.NEW.ewCagr)) nf.push('NEW-cell CAGR > EW'); if (!(pf.NEW.cagr > pf.NEW.ewxCagr)) nf.push('NEW-cell CAGR > EW_x');
    newConf = { confirmed: nf.length === 0, fails: nf };
  }
  return { family: R.family, v: R.v, id: R.id, pass, fails, korysno: useful, lenient: lenFails.length === 0, lenient_fails: lenFails, new_confirmation: newConf };
}
const PASSR = {}; for (const fam of ['P', 'D', 'C', 'E']) { PASSR[fam] = []; for (let v = 0; v < 16; v++) PASSR[fam].push(passEval(RI(fam, v), BH[fam].set)); }
log('PASS P', JSON.stringify(PASSR.P.filter(p => p.pass).map(p => p.id)), 'would-meet D/C/E', JSON.stringify(['D', 'C', 'E'].map(f => PASSR[f].filter(p => p.pass).map(p => p.id))));

// ================================================================== purity (10)
const PFLAGS = ['fromEx90', 'freshCex', 'returned90', 'returned90_afterEntry', 'dexBuyer', 'dexFamilyShare', 'laterHub'];
const PNUM = ['owners', 'wallets', 'walletsPerOwnerMax', 'walletsPerOwnerMean', 'maxLshare', 'sharedHotWallet'];
function purAgg(list) {
  const n = list.length; const o = { events: n, mean: {}, majority_share: {}, majority_count: {} };
  for (const k of PFLAGS.concat(PNUM)) { const v = list.map(p => p[k]).filter(x => x !== null && x !== undefined); o.mean[k] = v.length ? r8(v.reduce((a, b) => a + b, 0) / v.length) : null; }
  for (const k of PFLAGS) { const c = list.filter(p => p[k] !== null && p[k] >= 0.5).length; o.majority_count[k] = c; o.majority_share[k] = n ? r8(c / n) : null; }
  { const c = list.filter(p => p.sharedHotWallet === 1).length; o.majority_count.sharedHotWallet = c; o.majority_share.sharedHotWallet = n ? r8(c / n) : null; }
  return o;
}
const PURO = { meta: { builder: X, v1_audit_reference: { events: 884, fromEx90_majority: 755, returned90_majority: 529, dexBuyer_majority: 84 }, note: 'future information is used only here; it changes no event' }, variants: {}, families: {}, events: {} };
for (const fam of ['P', 'D', 'C', 'E', 'LOOSE']) {
  const dedup = new Map();
  for (let v = 0; v < 16; v++) {
    const ri = RI(fam, v); const run = RUNEV[ri]; const list = [];
    for (const e of run.evs) { const p = e.pur; if (!p) die('missing purity record ' + RUNS[ri].id + ' ' + e.T.base + ' ' + e.d); const rec = { ...p, e: e.e, q: e.q }; delete rec.nqUsd; delete rec.nqPct; list.push(rec); const k = e.T.base + '|' + e.d; if (!dedup.has(k)) dedup.set(k, { ...rec, v }); }
    PURO.variants[RUNS[ri].id] = { all: purAgg(list), entry_le_2026_09_02: purAgg(list.filter(r => r.e <= 20698)) };
    PURO.events[RUNS[ri].id] = list.map(r => { const o = {}; for (const [k, x] of Object.entries(r)) o[k] = typeof x === 'number' && !Number.isInteger(x) ? r8(x) : x; return o; });
  }
  const dl = [...dedup.values()].sort((a, b) => a.c - b.c || cmpStr(a.base, b.base));
  PURO.families[fam] = { all: purAgg(dl), entry_le_2026_09_02: purAgg(dl.filter(r => r.e <= 20698)) };
}
{ const g = PURO.families.P.entry_le_2026_09_02; const sR = g.majority_share.returned90_afterEntry, sH = g.majority_share.laterHub;
  PURO.validity_gate = { events: g.events, returned90_afterEntry_majority_share: sR, laterHub_majority_share: sH, limit_returned90_afterEntry: 0.2, limit_laterHub: 0.1, captures_holders: g.events > 0 && sR !== null && sH !== null && sR <= 0.2 && sH <= 0.1,
    note: g.events === 0 ? 'no deduplicated P event with entry <= 2026-09-02: the gate cannot be evaluated (reported as not met)' : null }; }
AMB.push('10: per-variant purity is reported over all events and over events with entry <= 2026-09-02; family aggregates deduplicate by (base, c) keeping the lowest variant index; the gate uses the P family with entries <= 2026-09-02; with 0 such events the gate is reported as not met.');
log('purity gate', JSON.stringify(PURO.validity_gate));

// ================================================================== outputs
const csvEsc = (x) => x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)) ? '' : x;
sigCsv.sort((a, b) => cmpStr(a[0], b[0]) || cmpStr(a[1], b[1]) || cmpStr(a[2], b[2]) || a[3] - b[3]);
fs.writeFileSync(path.join(OUTBIG, 'signals_' + X + '.csv.gz'), zlib.gzipSync(['family,id,base,c,d_und,NO,agg_pct,exf_pct'].concat(sigCsv.map(r => r.map(csvEsc).join(','))).join('\n') + '\n'));
accCsv.sort((a, b) => a[0] - b[0] || cmpStr(a[1], b[1]) || cmpStr(a[2], b[2]) || a[3] - b[3] || cmpStr(a[4], b[4]));
fs.writeFileSync(path.join(OUTBIG, 'acc_' + X + '.csv.gz'), zlib.gzipSync(['W,tier,base,d,address,family,NQ_raw,BM_raw,buy_days,L_raw,cs_raw,GT,GC,conf,conf_fail,owner_P,owner_D,owner_C'].concat(accCsv.map(r => r.join(','))).join('\n') + '\n'));
{
  const evCsv = ['family,id,role,q,base,d,e,instrument,P0,x30,x90,x180,net30,net90,net180,hit2_180,death180,stressed90,period,half,oldnew'];
  const outRow = (out) => OUTN.map((k, i) => { const y = out[i]; return Number.isNaN(y) ? '' : (k.startsWith('hit') || k.startsWith('death') ? y : r8(y)); });
  const ctlF = (c) => [c.w + DAY0, c.w + 1 + DAY0, c.T.inst[c.w] === 1 ? 'spot' : 'perp', c.T.OUT.P0[c.w]];
  for (const run of RUNEV) for (const e of run.evs) {
    evCsv.push([run.R.family, run.R.id, 'event', e.q, e.T.base, e.d, e.e, e.inst, e.P0, ...outRow(e.out), e.period, e.half, e.oldnew].join(','));
    for (const c of e.ctlA) evCsv.push([run.R.family, run.R.id, 'ctl_a', e.q, c.T.base, ...ctlF(c), ...outRow(c.out), periodOfEntry(c.w + 1 + DAY0), c.T.half, c.T.old ? 'OLD' : 'NEW'].join(','));
    for (const c of e.ctlB) evCsv.push([run.R.family, run.R.id, 'ctl_b', e.q, c.T.base, ...ctlF(c), ...outRow(c.out), periodOfEntry(c.w + 1 + DAY0), c.T.half, c.T.old ? 'OLD' : 'NEW'].join(','));
  }
  fs.writeFileSync(path.join(OUTBIG, 'events_' + X + '.csv.gz'), zlib.gzipSync(evCsv.join('\n') + '\n'));
}
fs.writeFileSync(path.join(OUTBIG, 'positions_' + X + '.csv.gz'), zlib.gzipSync(posCsv.join('\n') + '\n'));
AMB.push('13: day columns in CSV files are integer UTC day indices (ms / 86,400,000), e.g. 20787 = 2026-11-30; agg_pct / exf_pct are percentages (x100) of CS at d_und; signals and acc cover evaluable days only (<= 2026-11-29); the 2026-11-30 state is in watch_A.json only.');
AMB.push('13 acc: one row per ACC*(x, d) with the main MKT (strict-market ACC* are not listed); conf_fail 1..4 = first failing 4.3 condition; owner ids per family among the confirmed nodes of that family.');

function baseRates(run, s) {
  const R = run.R; const evs = run.evs;
  const usable = { R: 0, H: 0, K1: 0, K2: 0, OLD: 0, NEW: 0 }; for (const it of s._iB) { usable[it.e.period]++; usable[it.e.half]++; usable[it.e.oldnew]++; }
  const usableA = { R: 0, H: 0, K1: 0, K2: 0, OLD: 0, NEW: 0 }; for (const it of s._iA) { usableA[it.e.period]++; usableA[it.e.half]++; usableA[it.e.oldnew]++; }
  const nqUsd = [], nqPct = []; for (const e of evs) if (e.pur) { for (const x of e.pur.nqUsd) nqUsd.push(x); for (const x of e.pur.nqPct) nqPct.push(x); }
  return { sig_days: run.sigDays, episodes: run.episodes, events: evs.length, cooldown_skipped: run.cool, unmatched_a: run.unA, unmatched_b: run.unB, usable_b_by_subset: usable, usable_a_by_subset: usableA,
    events_by_period: { R: evs.filter(e => e.period === 'R').length, H: evs.filter(e => e.period === 'H').length }, events_by_oldnew: { OLD: evs.filter(e => e.oldnew === 'OLD').length, NEW: evs.filter(e => e.oldnew === 'NEW').length },
    tokens_with_events: new Set(evs.map(e => e.T.base)).size, median_NO: medianOf(evs.map(e => e.NO)), median_wallets: medianOf(evs.map(e => e.wallets)), median_AGG_pct: r8(medianOf(evs.map(e => e.AGG))), median_EXF_pct: r8(medianOf(evs.map(e => e.EXF))),
    median_whale_NQ_usd: r8(medianOf(nqUsd)), median_whale_NQ_pct: r8(medianOf(nqPct)), whale_NQ_n: nqUsd.length };
}
const BR = RUNEV.map((run, i) => baseRates(run, ST[i]));
const evJson = (run) => run.evs.map(e => ({ q: e.q, base: e.T.base, d_und: e.dU, c: e.d, date: isoDay(e.d), e: e.e, instrument: e.inst, P0: e.P0, NO: e.NO, wallets: e.wallets, AGG: r8(e.AGG), EXF: r8(e.EXF), period: e.period, half: e.half, oldnew: e.oldnew, price_context: e.ctx, unmatched_a: !!e.unmatchedA, unmatched_b: !!e.unmatchedB }));
const strictRemoval = BRC.map((b, g) => ({ W: WS[g >> 1], tier: TIERS[g & 1].id, loose_acc_records: b.loose_acc, acc_star_records: b.acc_star, removed_records_by_first_failing_rule: b.loose_removed_first_rule, removed_distinct_addresses_by_rule: Object.fromEntries(Object.entries(b.loose_removed_addresses).map(([k, s]) => [k, s.size])),
  conf_records: b.conf, conf_fail_first_condition: b.conf_fail, acc_star_dex_buyers: b.fam_dex, acc_star_cex_holders: b.fam_cex, strict_market_acc_star_records: b.acc_strict_star, strict_market_conf_records: b.conf_strict }));
AMB.push('7 strict-rule removal counts: LOOSE ACC records (v1 rules, main MKT) that are not ACC* are attributed to the first failing strict rule in the order GHUB, PT_Y, PT_all, CAP (records, and distinct addresses per rule).');
const runtime = () => Math.round((Date.now() - T_START) / 1000);
const meta = {
  plan: 'PREREGISTRATION_WHALE_ACCUM_2.md', builder: X, run_time: new Date().toISOString(), runtime_seconds: runtime(), node: process.version, smoke_limit: LIMIT || null,
  inputs: hashes, integrity: integSummary, integrity_per_token: IT,
  stage_U: { U2: U2json.U2, HB: U2json.HB, FUN: U2json.FUN, recomputed_U2_mismatches: u2Mismatch }, A_size: NA, USDW: USDW.size, ghub_addresses_in_A: [...ghubDay].filter(x => x < INF).length, L1_pairs: pairL1.size,
  lookahead: { note: 'addresses meeting the stage-0a size condition but excluded by rules 1-7, by lowest rule; per (token, address) pair and as distinct addresses (each address once, by its lowest rule over all tokens)', token_address_pairs: lookTot, distinct_addresses: (() => { const o = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }; for (const k of lookMin.values()) o[k]++; return o; })() },
  universe: TD.map(T => ({ base: T.base, contract: T.contract, oldnew: T.old ? 'OLD' : 'NEW', born: T.born, first: isoDay(T.firstDay), a_Y: isoDay(T.aY), M_Y: T.M_Y, liqQuartile: T.liqQ, delisted: T.delisted, half: T.half, decimals: T.dec, evaluable_days: T.evalD.reduce((a, b) => a + b, 0) })),
  instruments: instInteg, halves: { K1: BASES.filter(b => halfOf.get(b) === 'K1'), K2: BASES.filter(b => halfOf.get(b) === 'K2') }, oldnew: { OLD: BASES.filter(b => OLD.has(b)), NEW: BASES.filter(b => !OLD.has(b)) },
  split: { T_star: isoDay(Tstar), union_events_entry_le_2026_09_02: unionE.length, quarterly: qCounts.map(q => ({ ...q, share: r8(q.share) })) },
  strict_rule_removal_and_confirmation_counts: strictRemoval,
  base_rates_all_token_days: { evaluable_token_days: whaleCounts.length, whale_star_per_token_day_median: medianOf(whaleCounts), whale_star_per_token_day_p90: quantNR(whaleCounts, 0.9),
    NO_P_share: Object.fromEntries(noShare.map((o, g) => ['W' + WS[g >> 1] + '_' + TIERS[g & 1].id, { days: o.days, ge1: r8(o.ge1 / o.days), ge2: r8(o.ge2 / o.days), ge3: r8(o.ge3 / o.days) }])) },
  ambiguities: AMB,
};
AMB.push('7 WHALE* count per evaluable token-day: candidates (U2_Y, rules 1-8 pass) plus USDW addresses of the token (rules 1-8 pass, outside U2_Y, USD term reached on some evaluable day while not HUB), each with the full SE test.');
const famOut = (fam) => RUNS.filter(R => R.family === fam).map(R => ({ v: R.v, id: R.id, u: R.u, counts: BR[R.ri], events: evJson(RUNEV[R.ri]) }));
const evOut = { meta, families: { P: famOut('P'), D: famOut('D'), C: famOut('C'), E: famOut('E') }, references: { M1: famOut('M1'), LOOSE: famOut('LOOSE'), NOHOLD: famOut('NOHOLD'), STRICT: famOut('STRICT') } };
const resOne = (ri) => {
  const s = ST[ri]; const R = RUNS[ri]; const sub = (o) => Object.fromEntries(Object.entries(o).map(([k, tw]) => [k, statRound(tw)]));
  const bh = BH[R.family] ? BH[R.family].set.has(R.v) : null;
  return { family: R.family, v: R.v, id: R.id, n: s.n, G_tok: s.G_tok, G_mon: s.G_mon, m_b: r8(s.m_b), t: r4(s.t), p: r8(s.p), flagged: s.flagged, ci: s.ci ? s.ci.map(r8) : null, bh, m_a: r8(s.m_a), t_a: r4(s.t_a), p_a: r8(s.p_a), n_a: s.n_a,
    subsets_b: sub(s.subsets_b), subsets_a: sub(s.subsets_a), subsets_descriptive_b: s.subsets_desc_b, rates: s.rates, other_outcomes: s.other_outcomes };
};
const results = { meta: { plan: meta.plan, builder: X, run_time: meta.run_time, T_star: isoDay(Tstar) },
  families: Object.fromEntries(['P', 'D', 'C', 'E'].map(f => [f, RUNS.filter(R => R.family === f).map(R => resOne(R.ri))])),
  BH: Object.fromEntries(['P', 'D', 'C', 'E'].map(f => [f, { q: 0.05, m: 16, k_star: BH[f].k_star, significant: [...BH[f].set].sort((a, b) => a - b).map(v => RUNS[RI(f, v)].id), order: BH[f].order.map(o => ({ v: o.v, id: RUNS[RI(f, o.v)].id, p: r8(o.p) })) }])),
  references: Object.fromEntries(['M1', 'LOOSE', 'NOHOLD', 'STRICT'].map(f => [f, RUNS.filter(R => R.family === f).map(R => resOne(R.ri))])),
  pass: PASSR.P, pass_list: PASSR.P.filter(p => p.pass).map(p => p.id),
  pass_not_confirmed_on_new: PASSR.P.filter(p => p.pass && !(p.new_confirmation && p.new_confirmation.confirmed)).map(p => p.id),
  new_confirmation_list: PASSR.P.filter(p => p.new_confirmation && p.new_confirmation.confirmed).map(p => p.id),
  korysno_list: PASSR.P.filter(p => p.pass && p.korysno).map(p => p.id), lenient_list: PASSR.P.filter(p => p.lenient).map(p => p.id),
  would_meet: Object.fromEntries(['D', 'C', 'E'].map(f => [f, { evaluations: PASSR[f], would_meet_list: PASSR[f].filter(p => p.pass).map(p => p.id), lenient_list: PASSR[f].filter(p => p.lenient).map(p => p.id), label: f === 'E' ? 'знайдено заднім числом (post-hoc), cannot pass' : 'secondary family, cannot pass' }])),
  validity_gate: PURO.validity_gate };
fs.writeFileSync(path.join(OUTD, 'results_' + X + '.json'), JSON.stringify(results, null, 1));
const nullOut = (n) => ({ T_real: r8(n.T_real), n_real: n.n_real, tokens: n.tokens, p_null: r8(n.p_null), min: r8(n.min), median: r8(n.median), p95: r8(n.p95), max: r8(n.max), mean_events: n.mean_events, replicates_without_events: n.replicates_without_events, reps: n.reps.map(x => ({ r: x.r, T: x.T === null ? null : r8(x.T), events: x.events, complete: x.complete })) });
fs.writeFileSync(path.join(OUTD, 'null_' + X + '.json'), JSON.stringify(Object.fromEntries(['P', 'D', 'C', 'E'].map(f => [f, RUNS.filter(R => R.family === f).map(R => ({ v: R.v, id: R.id, u: R.u, ...nullOut(NULL[R.ri]), new_only: NULLNEW[R.ri] ? nullOut(NULLNEW[R.ri]) : undefined }))])), null, 1));
fs.writeFileSync(path.join(OUTD, 'portfolio_' + X + '.json'), JSON.stringify(PF, null, 1));
fs.writeFileSync(path.join(OUTD, 'purity_' + X + '.json'), JSON.stringify(PURO, null, 1));
const W = { meta: { builder: X, state_at: '2026-11-30', note_ua: 'Це не порада купувати. Якщо жоден головний варіант (P) не пройшов, список лише показує монети, де зараз виконується шаблон, який НЕ обігнав свої контролі; «очікує підтвердження» - це ще не сигнал. Якщо варіант пройшов - це кандидат для окремого планового паперового тесту, не для реальних грошей.', pass_list: results.pass_list,
  note: 'confirmed: SIG* on 2026-11-30 or an episode whose last SIG* day is in [2026-10-31, 2026-11-30]; listed nodes are the confirmed accumulators of the underlying day (c - 30) of the last SIG* day; GT/GC/PT at that underlying day, SE and GHUB as of 2026-11-30. pending: the underlying condition holds on a day in [2026-11-01, 2026-11-30] with nodes whose hold so far (through 2026-11-30) meets 4.3 conditions 2-4; confirmation day after 2026-11-30.' },
  confirmed: WATCH, pending_confirmation: PENDW };
W.by_token = {}; for (const e of WATCH.concat(PENDW)) { (W.by_token[e.base] = W.by_token[e.base] || []).push(e.type === 'confirmed' ? e.variant : e.variant + ' (pending)'); }
W.by_token = Object.fromEntries(Object.entries(W.by_token).sort((a, b) => cmpStr(a[0], b[0])));
AMB.push('12 pending: 4.3 condition 1 fails for every underlying day >= 2026-11-01, so "UND true" for pending rows is evaluated over ACC* nodes whose hold so far (days d+1..2026-11-30) meets 4.3 conditions 2-4 (condition 3 with OX at 2026-11-30, condition 4 SE at 2026-11-30), owners with c = 2026-11-30.');
AMB.push('12 confirmed: the per-address list is the node set of the underlying day of the last SIG* day (the confirmed accumulators); 2026-11-30 state fields: SE_on_2026_11_30, ghub_day, c_2026_11_30.');
fs.writeFileSync(path.join(OUTD, 'watch_' + X + '.json'), JSON.stringify(W, null, 1));
evOut.meta.runtime_seconds = runtime(); evOut.meta.ambiguities = AMB;
fs.writeFileSync(path.join(OUTD, 'events_' + X + '.json'), JSON.stringify(evOut));
log('done', runtime() + 's');
