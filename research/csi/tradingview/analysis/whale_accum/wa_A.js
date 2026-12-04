'use strict';
// Builder A for PREREGISTRATION_WHALE_ACCUM.md (several large wallets accumulate an ERC-20 alt over weeks -> does it rise later).
// Usage: node --max-old-space-size=12288 analysis/whale_accum/wa_A.js --stage=U|main exports/big analysis/whale_accum
// Plain Node v24, no packages, no network. Deterministic (only the seeds of the plan). Reads local files only.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const T_START = Date.now();
const ARGS = process.argv.slice(2);
const STAGE = (ARGS.find(a => a.startsWith('--stage=')) || '--stage=main').slice(8);
const POS = ARGS.filter(a => !a.startsWith('--'));
const BIG = path.resolve(POS[0] || 'exports/big');
const OUTD = path.resolve(POS[1] || 'analysis/whale_accum');
const WA = path.join(BIG, 'whale_accum'), AB = path.join(BIG, 'alt_base'), OUTBIG = path.join(WA, 'out');
fs.mkdirSync(OUTBIG, { recursive: true });
const X = 'A';
const AMB = [];
const log = (...a) => console.log(((Date.now() - T_START) / 1000).toFixed(1) + 's', ...a);
const die = (m) => { console.error('ABORT: ' + m); process.exit(1); };

// ------------------------------------------------------------------ constants
const D = 86400000, DAY0 = 18993, DAYN = 20787, ND = DAYN - DAY0 + 1, LASTEVAL = 20786; // 2022-01-01 .. 2026-11-30
const MS_END = DAYN * D; // 2026-11-30
const FEE = 0.0015, K2F = (1 - FEE) * (1 - FEE);
const INF = 1e9;
const ZERO = '0x0000000000000000000000000000000000000000', DEAD = '0x000000000000000000000000000000000000dead', ONE = '0x0000000000000000000000000000000000000001';
const WS = [30, 60], KD = [4, 6], TIERS = [{ id: 'S', p: 0.001, U: 100000 }, { id: 'L', p: 0.0025, U: 250000 }];
const BORN_TS = 1641081600;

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

// ------------------------------------------------------------------ inputs (hashes)
const HASHES = { json: {}, other: {} };
function readJsonH(rel) {
  const f = path.join(BIG, rel); const b = fs.readFileSync(f);
  HASHES.json['exports/big/' + rel.replace(/\\/g, '/')] = { bytes: b.length, sha256: sha(b) };
  return JSON.parse(b.toString('utf8'));
}
const universe = readJsonH('whale_accum/universe.json');
const coverage = readJsonH('whale_accum/coverage.json');
const known = readJsonH('whale_accum/labels/known_addresses.json');
const lpPools = readJsonH('whale_accum/labels/lp_pools.json');
const liq = readJsonH('whale_accum/liquidity_rank.json');
const manifest = readJsonH('alt_base/manifest.json');

// token universe T
const uniByBase = new Map(universe.tokens.map(t => [t.base, t]));
const TOK = coverage.tokens.filter(t => t.status === 'done').map(c => {
  const u = uniByBase.get(c.base); if (!u) die('no universe entry for ' + c.base);
  return { base: c.base, contract: c.contract.toLowerCase(), file: c.file, u };
}).sort((a, b) => cmpStr(a.base, b.base));
if (TOK.length !== 105) die('T size ' + TOK.length);
const LIMIT = Number((ARGS.find(a => a.startsWith('--limit=')) || '--limit=0').slice(8)); // debug smoke test only
if (LIMIT > 0) TOK.splice(LIMIT);
const BASES = TOK.map(t => t.base);
log('T', TOK.length);

// global address sets
const KNOWN_EXCL = new Set(), KNOWN_MKT = new Set(), KNOWN_EX = new Set();
for (const [a0, v] of Object.entries(known.addresses)) {
  const a = a0.toLowerCase();
  if (v.category !== 'fund' && v.category !== 'public figure / politically connected') KNOWN_EXCL.add(a);
  if (v.category === 'exchange' || v.category === 'dex' || v.category === 'market maker') KNOWN_MKT.add(a);
  if (v.category === 'exchange') KNOWN_EX.add(a);
}
const POOLS = new Set(); for (const arr of Object.values(lpPools)) for (const p of arr) POOLS.add(p.pool.toLowerCase());
const SINK = new Set(), MULTI = new Set();
{
  const f = path.join(WA, 'labels', 'address_flags.csv.gz'); const b = fs.readFileSync(f);
  HASHES.other['exports/big/whale_accum/labels/address_flags.csv.gz'] = { bytes: b.length, sha256: sha(b) };
  const txt = zlib.gunzipSync(b).toString('latin1'); const lines = txt.split('\n'); const hdr = lines[0].trim().split(',');
  const iS = hdr.indexOf('candidate_exchange_sink'), iM = hdr.indexOf('top_receiver_tokens');
  if (iS < 0 || iM < 0) die('address_flags columns');
  for (let i = 1; i < lines.length; i++) { const ln = lines[i]; if (!ln) continue; const p = ln.split(','); const a = p[0].toLowerCase(); if (p[iS] === '1') SINK.add(a); if (Number(p[iM]) >= 10) MULTI.add(a); }
}
log('labels: knownExcl', KNOWN_EXCL.size, 'pools', POOLS.size, 'sink', SINK.size, 'multi', MULTI.size);

// per-token label files
function perTokenLabels(tk) {
  const rel = 'whale_accum/labels/per_token/' + tk.base + '__' + tk.contract + '.json.gz';
  const b = fs.readFileSync(path.join(BIG, rel));
  return { j: JSON.parse(zlib.gunzipSync(b).toString('utf8')), name: path.basename(rel), sha: sha(b) };
}

// code kinds (stage main only)
let CODE = null;
function loadCode() {
  const c1 = readJsonH('whale_accum/labels/code_cache.json');
  const f2 = path.join(WA, 'labels', 'code_cache_wa.json');
  if (!fs.existsSync(f2)) die('code_cache_wa.json missing: run stage 0b (wa_code.js) first');
  const c2 = readJsonH('whale_accum/labels/code_cache_wa.json');
  CODE = new Map();
  for (const [a, v] of Object.entries(c2)) CODE.set(a.toLowerCase(), v.k);
  // union: "contract" in either file excludes; code_cache.json value is applied over code_cache_wa.json when both exist
  for (const [a, v] of Object.entries(c1)) { const k = a.toLowerCase(); const prev = CODE.get(k); if (prev === 'contract') continue; CODE.set(k, v.k); }
  for (const [a, v] of Object.entries(c2)) if (v.k === 'contract') CODE.set(a.toLowerCase(), 'contract');
}

// ------------------------------------------------------------------ log parsing
const YEAR_TS = [1672531200, 1704067200, 1735689600, 1767225600]; // 2023..2026 starts
function parseLogs(tk) {
  const file = path.join(WA, tk.file);
  const gz = fs.readFileSync(file); const fileSha = sha(gz);
  const buf = zlib.gunzipSync(gz); const L = buf.length;
  let p = buf.indexOf(10) + 1;
  if (buf.latin1Slice(0, p - 1).trim() !== 'block,ts,logIndex,tx,from,to,amount') die('header ' + tk.base);
  const idOf = new Map(); const addrs = [];
  const getId = (s) => { let id = idOf.get(s); if (id === undefined) { id = addrs.length; addrs.push(s); idOf.set(s, id); } return id; };
  let cap = 1 << 16; let day = new Int32Array(cap), fA = new Int32Array(cap), tA = new Int32Array(cap); const amt = [];
  let n = 0, nu = 0, viol = 0, dup = 0, nonInt = 0, zero = 0, self = 0, zeroSelf = 0, badCase = 0; const byYear = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 };
  let pb = -1, pl = -1, firstTs = null, firstFrom = null, outOfWindow = 0;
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
    pb = blk; pl = li;
    if (firstTs === null) { firstTs = ts; firstFrom = from; }
    let y = 2022; for (let k = 0; k < 4; k++) if (ts >= YEAR_TS[k]) y = 2023 + k; byYear[y]++;
    if (from !== from.toLowerCase() || to !== to.toLowerCase()) { badCase++; from = from.toLowerCase(); to = to.toLowerCase(); }
    if (!isInt || len === 0) { nonInt++; continue; }
    const isZero = allZero; const isSelf = from === to;
    if (isZero) zero++; if (isSelf) self++; if (isZero && isSelf) zeroSelf++;
    if (isZero || isSelf) continue;
    const d = Math.floor(ts / 86400) - DAY0; if (d < 0 || d >= ND) { outOfWindow++; continue; }
    if (nu === cap) { cap *= 2; const a1 = new Int32Array(cap); a1.set(day); day = a1; const a2 = new Int32Array(cap); a2.set(fA); fA = a2; const a3 = new Int32Array(cap); a3.set(tA); tA = a3; }
    day[nu] = d; fA[nu] = getId(from); tA[nu] = getId(to);
    amt.push(len <= 15 ? BigInt(v) : BigInt(buf.latin1Slice(s, p)));
    nu++;
  }
  for (let i = 1; i < nu; i++) if (day[i] < day[i - 1]) die('day order ' + tk.base);
  return { fileSha, name: path.basename(file), n, nu, day: day.subarray(0, nu), f: fA.subarray(0, nu), t: tA.subarray(0, nu), amt, addrs, idOf,
    integ: { rows: n, byYear, orderViol: viol, dup, nonInt, zero, self, zeroSelf, used: nu, badCase, outOfWindow },
    firstTs, firstFrom, firstDay: Math.floor(firstTs / 86400) };
}

// ------------------------------------------------------------------ flags per token
function buildFlags(tk, P, lab, withCode) {
  const n = P.addrs.length; const excl = new Uint8Array(n), mktS = new Uint8Array(n), isEX = new Uint8Array(n);
  const fwd = new Set([...lab.forwardersToKnownExchange, ...lab.forwardersToCandidateSink].map(a => a.toLowerCase()));
  const mintr = new Set(lab.mintRecipients.filter(r => r.shareOfMinted >= 0.001).map(r => r.address.toLowerCase()));
  for (let i = 0; i < n; i++) {
    const a = P.addrs[i]; let r = 0;
    if (a === ZERO || a === DEAD || a === ONE || a === tk.contract) r = 1;
    else if (KNOWN_EXCL.has(a)) r = 2; else if (POOLS.has(a)) r = 3; else if (SINK.has(a)) r = 4; else if (fwd.has(a)) r = 5;
    else if (mintr.has(a)) r = 6; else if (MULTI.has(a)) r = 7;
    else if (withCode) { const k = CODE.get(a); if (k !== 'eoa' && k !== 'eoa_7702_delegated') r = 8; }
    excl[i] = r;
    if (KNOWN_MKT.has(a) || SINK.has(a) || fwd.has(a) || POOLS.has(a)) mktS[i] = 1;
    if (KNOWN_EX.has(a) || SINK.has(a) || fwd.has(a)) isEX[i] = 1;
  }
  return { excl, mktS, isEX };
}

// ------------------------------------------------------------------ the pass (section 3; 2.2; 2.3)
function runPass(P, FL, mintSrc, wantTR) {
  const nA = P.addrs.length, N = P.nu;
  const F = new Array(nA).fill(0n), m = new Array(nA).fill(0n);
  const cnt = new Int32Array(nA), hubDay = new Int32Array(nA).fill(INF), touched = new Int32Array(nA).fill(-1);
  const fwdNet = new Array(ND), Mtot = new Array(ND), Ldead = new Array(ND), L1 = new Array(ND), FEX = new Array(ND);
  const idDead = P.idOf.has(DEAD) ? P.idOf.get(DEAD) : -1, idOne = P.idOf.has(ONE) ? P.idOf.get(ONE) : -1;
  let net = 0n, M = 0n, fex = 0n;
  const recA = [], recD = [], recL = [], recH = [];
  const TRrec = wantTR ? new Map() : null; // id -> {d:[], F:[], L:[], bd:[], bv:[], bs:[]}
  const bMain = wantTR ? new Map() : null, bStr = wantTR ? new Map() : null;
  const excl = FL.excl, mktS = FL.mktS, isEX = FL.isEX;
  const mintS = new Uint8Array(nA); for (const id of mintSrc) mintS[id] = 1;
  let i = 0; let tl = [];
  for (let d = 0; d < ND; d++) {
    while (i < N && P.day[i] === d) {
      const f = P.f[i], t = P.t[i], a = P.amt[i]; i++;
      const fm = mintS[f], tm = mintS[t];
      if (fm && tm) continue;
      if (fm) net += a; if (tm) net -= a;
      if (!fm) { const nf = F[f] - a; F[f] = nf; if (nf < m[f]) { M += nf - m[f]; m[f] = nf; } if (++cnt[f] === 1000) hubDay[f] = d; if (touched[f] !== d) { touched[f] = d; tl.push(f); } if (isEX[f]) fex -= a; }
      if (!tm) { F[t] += a; if (++cnt[t] === 1000) hubDay[t] = d; if (touched[t] !== d) { touched[t] = d; tl.push(t); } if (isEX[t]) fex += a; }
      if (wantTR) {
        if (!tm && excl[t] === 0 && !fm) {
          const st = mktS[f] === 1, mk = st || hubDay[f] <= d - 1;
          if (mk) bMain.set(t, (bMain.get(t) || 0n) + a); if (st) bStr.set(t, (bStr.get(t) || 0n) + a);
        }
        if (!fm && excl[f] === 0 && !tm) {
          const st = mktS[t] === 1, mk = st || hubDay[t] <= d - 1;
          if (mk) bMain.set(f, (bMain.get(f) || 0n) - a); if (st) bStr.set(f, (bStr.get(f) || 0n) - a);
        }
      }
    }
    fwdNet[d] = net; Mtot[d] = M; FEX[d] = fex;
    Ldead[d] = idDead >= 0 ? F[idDead] - m[idDead] : 0n; L1[d] = idOne >= 0 ? F[idOne] - m[idOne] : 0n;
    for (const x of tl) {
      const Lx = F[x] - m[x]; recA.push(x); recD.push(d); recL.push(Number(Lx)); recH.push(hubDay[x] <= d ? 1 : 0);
      if (wantTR && excl[x] === 0) {
        let r = TRrec.get(x); if (!r) { r = { d: [], F: [], L: [], bd: [], bv: [], bs: [] }; TRrec.set(x, r); }
        r.d.push(d); r.F.push(F[x]); r.L.push(Lx);
        const bv = bMain.get(x) || 0n, bs = bStr.get(x) || 0n;
        if (bv !== 0n || bs !== 0n) { r.bd.push(d); r.bv.push(bv); r.bs.push(bs); }
      }
    }
    tl = []; if (wantTR) { bMain.clear(); bStr.clear(); }
  }
  let negM = 0; for (let x = 0; x < nA; x++) if (!mintS[x] && m[x] < 0n) negM++;
  return { F, m, hubDay, fwdNet, Mtot, Ldead, L1, FEX, totalNet: net, recA: Int32Array.from(recA), recD: Int32Array.from(recD), recL: Float64Array.from(recL), recH: Uint8Array.from(recH), TRrec, negM };
}

function supplyOf(tk, P, R, born) {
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

// one token: parse, flags, pass (self-issuer rule), supply, U
function processToken(tk, withCode) {
  const P = parseLogs(tk);
  const labF = perTokenLabels(tk); const lab = labF.j;
  const FL = buildFlags(tk, P, lab, withCode);
  const born = P.firstTs >= BORN_TS;
  const zeroId = P.idOf.has(ZERO) ? [P.idOf.get(ZERO)] : [];
  let R = runPass(P, FL, zeroId, withCode); let sup = supplyOf(tk, P, R, born);
  const badZeroOnly = sup.bad; let selfIssuer = false;
  if (sup.bad > 0) {
    selfIssuer = true; const cid = P.idOf.get(tk.contract);
    if (cid === undefined) die('self-issuer without contract rows ' + tk.base);
    FL.mktS[cid] = 0; FL.isEX[cid] = 0;
    R = runPass(P, FL, zeroId.concat([cid]), withCode); sup = supplyOf(tk, P, R, born);
  }
  // U (2.4): runs between an address's row days
  const CSn = new Float64Array(ND); for (let d = 0; d < ND; d++) CSn[d] = Number(sup.CS[d]);
  const posCS = new Float64Array(ND); for (let d = 0; d < ND; d++) posCS[d] = sup.CS[d] > 0n ? CSn[d] : Infinity;
  // sparse table for range min
  const LOG = []; LOG.push(posCS); for (let k = 1; (1 << k) <= ND; k++) { const prev = LOG[k - 1], cur = new Float64Array(ND - (1 << k) + 1); for (let j = 0; j < cur.length; j++) cur[j] = Math.min(prev[j], prev[j + (1 << (k - 1))]); LOG.push(cur); }
  const rmin = (a, b) => { const k = 31 - Math.clz32(b - a + 1); return Math.min(LOG[k][a], LOG[k][b - (1 << k) + 1]); };
  const nRec = R.recA.length; const nextDay = new Int32Array(P.addrs.length).fill(ND);
  const qual = new Uint8Array(P.addrs.length);
  for (let k = nRec - 1; k >= 0; k--) {
    const x = R.recA[k], d1 = R.recD[k], d2 = nextDay[x] - 1; nextDay[x] = d1;
    if (qual[x] || R.recH[k]) continue;
    const mn = rmin(d1, d2); if (mn === Infinity) continue;
    if (R.recL[k] / mn >= 0.001) qual[x] = 1;
  }
  const U = [], look = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }, lookAddr = [];
  const mintIds = new Set(zeroId); if (selfIssuer) mintIds.add(P.idOf.get(tk.contract));
  for (let x = 0; x < P.addrs.length; x++) {
    if (!qual[x] || mintIds.has(x)) continue;
    const r = FL.excl[x];
    if (r === 0 || r === 8) U.push(x); else { look[r]++; lookAddr.push([P.addrs[x], r]); }
  }
  return { P, FL, R, sup, born, selfIssuer, badZeroOnly, U, look, lookAddr, CSn, labSha: [labF.name, labF.sha], lab };
}

// ------------------------------------------------------------------ STAGE U
if (STAGE === 'U') {
  const perToken = {}; const all = new Set(); const logHashes = []; const integ = { tokens: [] };
  const lookTot = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  for (const tk of TOK) {
    const r = processToken(tk, false);
    perToken[tk.base] = r.U.length; for (const x of r.U) all.add(r.P.addrs[x]);
    for (const k of Object.keys(lookTot)) lookTot[k] += r.look[k];
    logHashes.push([r.P.name, r.P.fileSha]);
    integ.tokens.push({ base: tk.base, rows: r.P.n, used: r.P.nu, selfIssuer: r.selfIssuer, badZeroOnly: r.badZeroOnly, badAfter: r.sup.bad, U: r.U.length });
    log(tk.base, 'rows', r.P.n, 'U', r.U.length, r.selfIssuer ? 'SELF-ISSUER' : '', 'bad', r.badZeroOnly, r.sup.bad);
  }
  const Ul = [...all].sort();
  const comb = sha(Buffer.from(logHashes.map(([f, h]) => f + ':' + h + '\n').join(''), 'utf8'));
  const out = { count: Ul.length, sha256: sha(Buffer.from(Ul.join('\n'), 'utf8')), perToken, logs_combined_sha256: comb, logs_combined_matches_plan: comb === '3f077ed6f427df0db3efb259838a3ba52834da8b7345a5edc28041c87f0b21c1', lookahead_token_address_pairs_by_rule: lookTot, run_seconds: Math.round((Date.now() - T_START) / 1000) };
  fs.writeFileSync(path.join(OUTD, 'U_' + X + '.json'), JSON.stringify(out, null, 1));
  fs.writeFileSync(path.join(OUTBIG, 'U_' + X + '.txt'), Ul.join('\n') + '\n');
  log('U', Ul.length, 'sha', out.sha256, 'logs hash ok', out.logs_combined_matches_plan);
  process.exit(0);
}

// ================================================================== STAGE MAIN
loadCode();
log('code kinds', CODE.size);

// ------------------------------------------------------------------ prices (alt-base 1.2 / 1.3 rules)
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
  if (BRIDGES.has(sym)) die('bridge symbol in T ' + sym);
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

// halves (1.6)
const halfOf = new Map(); { const arr = [...BASES]; shuffle(arr, mulberry32(20261205)); arr.forEach((b, i) => halfOf.set(b, i < 53 ? 'K1' : 'K2')); }
if (LIMIT > 0) halfOf.clear(), (() => { const arr = TOK.map(t => t.base); arr.forEach((b, i) => halfOf.set(b, i % 2 ? 'K2' : 'K1')); })();
const pctOf = (base, day) => { const bb = liq.byBase[base]; if (!bb) return null; const e = bb[ymDay(day)]; return (e && typeof e.pct === 'number') ? e.pct : null; };

AMB.push('2.2/2.3: mint sources (ZERO, and the token contract for a self-issuer) are not tracked, so they are never hubs and never MKT counterparties (mints are non-market as written in 2.3); hub counts of all other addresses include rows with a mint source as counterparty.');
AMB.push('2.1 rule 8: code kinds from code_cache.json and code_cache_wa.json; an address marked contract in either file is a contract; otherwise code_cache.json is used, then code_cache_wa.json; missing or unknown -> excluded.');
AMB.push('2.4 stage 0b: in this run builder A wrote and ran wa_code.js itself (U_A list, 17,073 addresses queried, 0 unknown); the plan step "reviewed by B before it runs" and the A/B U agreement before 0b could not be done inside this single-builder run - deviation recorded, the U hash is in U_A.json for later comparison.');
AMB.push('7.5 WHALE count per token-day: over all addresses eligible at d (rules 1-8 pass, not HUB), including addresses outside U that are whales only by the USD term; evaluable days only.');
AMB.push('11 watch day 2026-11-30: evaluated if d >= a_Y, CS_d > 0, SL_d <= S_d and the token has a kept spot row that day (else a kept perp row); c = the close of that row.');
AMB.push('4.2 price context: c_{d-W} = close of the instrument of day d-W (the instrument rule of 1.3 applied at d-W); none -> unknown.');
AMB.push('3 BUY: a row from a mint source is never a market buy; a row between two eligible candidate wallets is non-market for both unless the counterparty is in MKT at t (e.g. a hub at t-1).');
// ------------------------------------------------------------------ variants
const TESTS = [], REFS = [], STRICTS = [];
for (let v = 0; v < 16; v++) { const xi = v & 1, mu = (v >> 1) & 1, tau = (v >> 2) & 1, w = (v >> 3) & 1; TESTS.push({ kind: 'test', idx: v, u: v, w, tau, M: [2, 3][mu], xi, strict: false, id: `W${WS[w]}_${TIERS[tau].id}_M${[2, 3][mu]}_X${xi}` }); }
for (let r = 0; r < 16; r++) { const big = r >= 8, q = r & 7; const xi = q & 1, tau = (q >> 1) & 1, w = (q >> 2) & 1; const M = big ? 5 : 1; REFS.push({ kind: 'ref', idx: r, u: 100 + r, w, tau, M, xi, strict: false, id: `W${WS[w]}_${TIERS[tau].id}_M${M}_X${xi}` }); }
for (let v = 0; v < 16; v++) { const t = TESTS[v]; STRICTS.push({ ...t, kind: 'strict', u: 200 + v, strict: true }); }
const ALLV = TESTS.concat(REFS, STRICTS);

// ------------------------------------------------------------------ per token main processing
const TD = []; // per token results
const logHashes = [], labHashes = [];
const integ = { per_token: [], born_m_negative_addresses: 0 };
const lookTot = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 }; const lookAddrMin = new Map(); const lookAddrSet = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set(), 5: new Set(), 6: new Set(), 7: new Set() };
const Uall = new Set(); const UperToken = {};
const accCsv = []; const sigCsv = [];
const whaleCounts = []; const neShare = WS.flatMap(() => TIERS.map(() => ({ days: 0, ge1: 0, ge2: 0, ge3: 0, ge5: 0 })));
const instInteg = [];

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

for (let ti = 0; ti < TOK.length; ti++) {
  const tk = TOK[ti];
  const r = processToken(tk, true);
  const { P, FL, R, sup } = r;
  logHashes.push([P.name, P.fileSha]); labHashes.push(r.labSha);
  for (const k of Object.keys(lookTot)) lookTot[k] += r.look[k];
  for (const [a, k] of r.lookAddr) { const pv = lookAddrMin.get(a); if (pv === undefined || k < pv) lookAddrMin.set(a, k); } // comparator fix r1: each address once, by its lowest rule over tokens
  // U: stage-0a list = U (rules 1-7) ; here U includes rule-8-excluded addresses, as in stage U
  UperToken[tk.base] = r.U.length; for (const x of r.U) Uall.add(P.addrs[x]);
  const dec = tk.u.chain_check.decimals; const DEC = 10 ** dec;
  const firstI = P.firstDay - DAY0; const aY = Math.max(DAY0, P.firstDay) + 90; const aI = aY - DAY0;
  // prices
  const spot = tk.u.spot && tk.u.spot.symbol ? loadInst('spot', tk.u.spot.symbol) : null;
  const perp = tk.u.perp && tk.u.perp.length ? loadInst('perp', tk.u.perp[0].symbol) : null;
  const insts = [spot, perp];
  const inst = new Int8Array(ND); // 0 none 1 spot 2 perp (instrument of day d)
  const okI = (I, w) => I && w + 1 < ND && I.rowAt[w] >= 0 && I.rowAt[w + 1] >= 0 && I.segOf[I.rowAt[w]] === I.segOf[I.rowAt[w + 1]];
  for (let w = 0; w < ND - 1; w++) inst[w] = okI(spot, w) ? 1 : okI(perp, w) ? 2 : 0;
  const closeAt = (w) => { const I = insts[inst[w] - 1]; return I.c[I.rowAt[w]]; };
  // watch-day instrument (relaxed)
  const wInst = spot && spot.rowAt[ND - 1] >= 0 ? 1 : (perp && perp.rowAt[ND - 1] >= 0 ? 2 : 0);
  const cWatch = wInst ? insts[wInst - 1].c[insts[wInst - 1].rowAt[ND - 1]] : NaN;
  // evaluable days
  const evalD = new Uint8Array(ND); let nEval = 0;
  for (let w = Math.max(0, aI); w <= LASTEVAL - DAY0; w++) if (inst[w] && sup.CS[w] > 0n && !(sup.SL[w] > sup.S[w])) { evalD[w] = 1; nEval++; }
  const watchOK = aI <= ND - 1 && wInst > 0 && sup.CS[ND - 1] > 0n && !(sup.SL[ND - 1] > sup.S[ND - 1]);
  // outcomes per tradable day
  const OUT = { P0: new Float64Array(ND).fill(NaN), x30: new Float64Array(ND).fill(NaN), x90: new Float64Array(ND).fill(NaN), x180: new Float64Array(ND).fill(NaN), net30: new Float64Array(ND).fill(NaN), net90: new Float64Array(ND).fill(NaN), net180: new Float64Array(ND).fill(NaN), hit2_180: new Float64Array(ND).fill(NaN), death180: new Float64Array(ND).fill(NaN), stressed90: new Float64Array(ND).fill(NaN) };
  for (let w = 0; w < ND - 1; w++) {
    if (!inst[w]) continue; const I = insts[inst[w] - 1]; const g = I.rowAt[w + 1]; const o = outcomeAt(I, g);
    OUT.P0[w] = o.P0; OUT.x30[w] = o.x[0]; OUT.x90[w] = o.x[1]; OUT.x180[w] = o.x[2]; OUT.net30[w] = o.net[0]; OUT.net90[w] = o.net[1]; OUT.net180[w] = o.net[2]; OUT.hit2_180[w] = o.hit2; OUT.death180[w] = o.death; OUT.stressed90[w] = o.str90;
  }
  // candidates: U (rules 1-7) and code-allowed (rule 8 passes) => ucand; other TR addresses for the WHALE count
  const uSet = new Set(r.U);
  const ucand = r.U.filter(x => FL.excl[x] === 0).sort((a, b) => cmpStr(P.addrs[a], P.addrs[b]));
  const nC = ucand.length; const cIdx = new Map(ucand.map((x, j) => [x, j]));
  const Fd = [], Ld = [], Ln = [], hubC = new Int32Array(nC), BD = [], BV = [], BS = [], CV = [], CSs = [];
  for (let j = 0; j < nC; j++) {
    const x = ucand[j]; const rec = R.TRrec.get(x); hubC[j] = R.hubDay[x];
    const f = new Array(ND), l = new Array(ND), ln = new Float64Array(ND); let k = 0, cf = 0n, cl = 0n;
    for (let w = 0; w < ND; w++) { while (rec && k < rec.d.length && rec.d[k] === w) { cf = rec.F[k]; cl = rec.L[k]; k++; } f[w] = cf; l[w] = cl; ln[w] = Number(cl); }
    Fd.push(f); Ld.push(l); Ln.push(ln);
    const bd = rec ? Int32Array.from(rec.bd) : new Int32Array(0); const bv = rec ? rec.bv : [], bs = rec ? rec.bs : [];
    const cv = new Array(bd.length + 1), cs = new Array(bd.length + 1); cv[0] = 0n; cs[0] = 0n;
    for (let q = 0; q < bd.length; q++) { cv[q + 1] = cv[q] + bv[q]; cs[q + 1] = cs[q] + bs[q]; }
    BD.push(bd); BV.push(bv); BS.push(bs); CV.push(cv); CSs.push(cs);
  }
  const others = []; for (const [x, rec] of R.TRrec) if (!cIdx.has(x)) others.push({ x, d: rec.d, Ln: rec.L.map(Number), hub: R.hubDay[x], ptr: 0, cur: 0 });
  // link pairs among ucand (4, linking)
  const link = new Map();
  { const isC = new Uint8Array(P.addrs.length); for (const x of ucand) isC[x] = 1;
    for (let i = 0; i < P.nu; i++) { const f = P.f[i], t = P.t[i]; if (!isC[f] || !isC[t]) continue; const d = P.day[i]; if (!(sup.CS[d] > 0n)) continue;
      if (Number(P.amt[i]) / r.CSn[d] >= 0.0002) { const a = cIdx.get(f), b = cIdx.get(t); const key = Math.min(a, b) * 100000 + Math.max(a, b); if (!link.has(key)) link.set(key, d); } } }
  // signal arrays
  const SIG = ALLV.map(() => new Uint8Array(ND));
  const dayInfo = new Map(); // w -> {NE[g][s], agg[w], exf[w], c}
  const accRecs = []; // {g, d, x, ent, NQ, BM, bdays, L}
  const watchAcc = [];
  const csnA = r.CSn;
  for (let w = Math.max(0, aI); w < ND; w++) {
    const isWatch = w === ND - 1;
    if (isWatch ? !watchOK : !evalD[w]) continue;
    const c = isWatch ? cWatch : closeAt(w); const csn = csnA[w];
    const AGG = [0n, 0n], EXF = [R.FEX[w] - R.FEX[w - 30], R.FEX[w] - R.FEX[w - 60]];
    const ACC = [[[], []], [[], []], [[], []], [[], []]]; // g=(w,tau) x strict
    let nWhale = 0;
    for (let j = 0; j < nC; j++) {
      if (hubC[j] <= w) continue; // not eligible
      const lnx = Ln[j][w]; const isWhale = lnx / csn >= 0.0025 || (lnx / DEC) * c >= 250000;
      if (isWhale) nWhale++;
      for (let wi = 0; wi < 2; wi++) {
        const W = WS[wi], dW = w - W;
        if (lnx / csn >= 0.0025 || (dW >= firstI && sup.CS[dW] > 0n && Ln[j][dW] / csnA[dW] >= 0.0025)) AGG[wi] += Fd[j][w] - Fd[j][dW];
        if (!isWhale) continue;
        const bd = BD[j]; const lo = lowerBound(bd, bd.length, dW + 1), hi = lowerBound(bd, bd.length, w + 1);
        if (hi - lo < KD[wi]) continue;
        const NQ = Fd[j][w] - Fd[j][dW]; const NQn = Number(NQ); const usd = (NQn / DEC) * c;
        for (let ta = 0; ta < 2; ta++) {
          const { p, U: Uusd } = TIERS[ta]; if (!(NQn / csn >= p && usd >= Uusd)) continue;
          for (let s = 0; s < 2; s++) {
            const arr = s ? BS[j] : BV[j], cum = s ? CSs[j] : CV[j];
            const BM = cum[hi] - cum[lo]; if (!(Number(BM) / csn >= p)) continue;
            let cntD = 0, mx = 0n, sp = 0n; const thr = 0.05 * p;
            for (let q = lo; q < hi; q++) { const b = arr[q]; if (Number(b) / csn >= thr) cntD++; if (b > mx) mx = b; if (b > 0n) sp += b; }
            if (cntD >= KD[wi] && 2n * mx <= sp) ACC[wi * 2 + ta][s].push({ j, NQ, BM, cntD });
          }
        }
      }
    }
    if (!isWatch) {
      for (const o of others) { while (o.ptr < o.d.length && o.d[o.ptr] <= w) { o.cur = o.Ln[o.ptr]; o.ptr++; } if (o.hub <= w) continue; if ((o.cur / DEC) * c >= 250000 || o.cur / csn >= 0.0025) nWhale++; }
      whaleCounts.push(nWhale);
    }
    // entities (union-find over linked pairs)
    const NE = [[0, 0], [0, 0], [0, 0], [0, 0]]; const ENT = [[null, null], [null, null], [null, null], [null, null]];
    for (let g = 0; g < 4; g++) for (let s = 0; s < 2; s++) {
      const L = ACC[g][s]; const n = L.length; if (!n) continue;
      const par = Array.from({ length: n }, (_, i) => i); const fnd = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const ja = L[a].j, jb = L[b].j; const key = Math.min(ja, jb) * 100000 + Math.max(ja, jb); const ld = link.get(key); if (ld !== undefined && ld <= w) { const ra = fnd(a), rb = fnd(b); if (ra !== rb) par[Math.max(ra, rb)] = Math.min(ra, rb); } }
      // L is in ucand (address) order, so the root (smallest index) is the smallest address of the component
      const roots = new Set(); const ent = new Array(n); for (let a = 0; a < n; a++) { const rt = fnd(a); roots.add(rt); ent[a] = P.addrs[ucand[L[rt].j]]; }
      NE[g][s] = roots.size; ENT[g][s] = ent;
    }
    if (!isWatch) for (let g = 0; g < 4; g++) { const o = neShare[g]; o.days++; const ne = NE[g][0]; if (ne >= 1) o.ge1++; if (ne >= 2) o.ge2++; if (ne >= 3) o.ge3++; if (ne >= 5) o.ge5++; }
    // signals
    let anySig = false;
    for (let vi = 0; vi < ALLV.length; vi++) {
      const V = ALLV[vi]; const g = V.w * 2 + V.tau; const p = TIERS[V.tau].p; const ne = NE[g][V.strict ? 1 : 0];
      if (ne >= V.M && Number(AGG[V.w]) / csn >= 0.5 * V.M * p && (!V.xi || Number(EXF[V.w]) / csn <= -0.5 * V.M * p)) { SIG[vi][w] = 1; anySig = true; }
    }
    const info = { NE, agg: AGG.map(a => Number(a) / csn * 100), exf: EXF.map(a => Number(a) / csn * 100), c, cs: sup.CS[w] };
    if (anySig || isWatch) dayInfo.set(w, info);
    // ACC records (main MKT)
    for (let g = 0; g < 4; g++) { const L = ACC[g][0]; for (let a = 0; a < L.length; a++) { const it = L[a]; const rec = { g, d: w, addr: P.addrs[ucand[it.j]], ent: ENT[g][0][a], NQ: it.NQ, BM: it.BM, bdays: it.cntD, L: Ld[it.j][w], cs: sup.CS[w] }; if (isWatch) watchAcc.push(rec); else accRecs.push(rec); } }
  }
  for (const rr of accRecs) accCsv.push([WS[rr.g >> 1], TIERS[rr.g & 1].id, tk.base, rr.d + DAY0, rr.addr, rr.ent, rr.NQ.toString(), rr.BM.toString(), rr.bdays, rr.L.toString(), rr.cs.toString()]);
  for (let vi = 0; vi < ALLV.length; vi++) { const V = ALLV[vi]; const g = V.w * 2 + V.tau; for (let w = 0; w < ND - 1; w++) if (SIG[vi][w]) { const inf = dayInfo.get(w); sigCsv.push([V.kind, V.id, tk.base, w + DAY0, inf.NE[g][V.strict ? 1 : 0], r8(inf.agg[V.w]), r8(inf.exf[V.w]), inf.c]); } }
  // integrity per token
  const firstBin = Math.min(spot ? spot.rawFirstDay : Infinity, perp ? perp.rawFirstDay : Infinity), lastBin = Math.max(spot ? spot.rawLastDay : -Infinity, perp ? perp.rawLastDay : -Infinity);
  integ.per_token.push({ base: tk.base, rows: P.n, used: P.nu, byYear: P.integ.byYear, orderViol: P.integ.orderViol, dup: P.integ.dup, nonInt: P.integ.nonInt, zero: P.integ.zero, self: P.integ.self, zeroSelf: P.integ.zeroSelf, badCase: P.integ.badCase, outOfWindow: P.integ.outOfWindow,
    first: new Date(P.firstTs * 1000).toISOString(), firstIsMint: P.firstFrom === ZERO, born: r.born, selfIssuer: r.selfIssuer, supplyBadDaysZeroOnly: r.badZeroOnly, supplyBadDaysFinal: sup.bad, mNegAddresses: R.negM,
    supplyRatio: r.born ? Number(R.totalNet) / Number(sup.TS) : null, Sstart: r.born ? null : sup.Sstart.toString(), SstartOverTS: r.born ? null : Number(sup.Sstart) / Number(sup.TS),
    spot: spot ? spot.sym : null, perp: perp ? perp.sym : null, perpMult: tk.u.perp && tk.u.perp.length ? tk.u.perp[0].mult : null, nPerp: tk.u.perp ? tk.u.perp.length : 0, spotRawGaps: spot ? spot.rawGaps : null, perpNonConsec: perp ? perp.nonConsec : null,
    firstBinance: isoDay(firstBin), lastBinance: isoDay(lastBin), contractLagDays: P.firstDay - firstBin, evaluableDays: nEval, a_Y: isoDay(aY), U: r.U.length, ucand: nC, otherTR: others.length, linkPairs: link.size });
  if (r.born) integ.born_m_negative_addresses += R.negM;
  instInteg.push({ base: tk.base, spot: spot ? { sym: spot.sym, segments: spot.segs.map(s => ({ seg: s.no, first: s.first, last: s.last, rows: s.r1 - s.r0 + 1, end: s.end })) } : null, perp: perp ? { sym: perp.sym, segments: perp.segs.map(s => ({ seg: s.no, first: s.first, last: s.last, rows: s.r1 - s.r0 + 1, end: s.end })) } : null });
  TD.push({ ti, base: tk.base, contract: tk.contract, u: tk.u, born: r.born, firstDay: P.firstDay, aY, aI, M_Y: LASTEVAL - aY + 1, dec, evalD, inst, insts, spot, perp, OUT, SIG, dayInfo, accRecs, watchAcc, watchOK, cWatch, wInst,
    closeAt, half: halfOf.get(tk.base), liqQ: tk.u.liqQuartile, delisted: !!tk.u.delisted, CSn: r.CSn });
  log(tk.base, 'rows', P.n, 'U', r.U.length, 'cand', nC, 'others', others.length, 'eval', nEval, 'acc', accRecs.length, r.selfIssuer ? 'SELF' : '', 'heap', Math.round(process.memoryUsage().heapUsed / 1e6) + 'MB');
}

// U agreement with stage 0a
const Ul = [...Uall].sort(); const Uhash = sha(Buffer.from(Ul.join('\n'), 'utf8'));
let Ustage = null; try { Ustage = JSON.parse(fs.readFileSync(path.join(OUTD, 'U_' + X + '.json'), 'utf8')); } catch (e) { }
const Ucheck = { count: Ul.length, sha256: Uhash, matches_stage_U_file: !!Ustage && Ustage.sha256 === Uhash && Ustage.count === Ul.length };
log('U recomputed', Ul.length, Ucheck.matches_stage_U_file);

// ------------------------------------------------------------------ integrity summary (1.2)
const combinedHash = (list) => sha(Buffer.from(list.map(([f, h]) => f + ':' + h + '\n').join(''), 'utf8'));
const IT = integ.per_token;
const sumK = (k) => IT.reduce((s, t) => s + t[k], 0);
const byYear = { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 }; for (const t of IT) for (const y of Object.keys(byYear)) byYear[y] += t.byYear[y];
const bornT = IT.filter(t => t.born), oldT = IT.filter(t => !t.born);
const integSummary = {
  log_files: IT.length, rows: sumK('rows'), rows_by_year: byYear, order_violations: sumK('orderViol'), duplicate_block_logIndex: sumK('dup'), non_integer_amounts: sumK('nonInt'), zero_amount_rows: sumK('zero'), self_transfers: sumK('self'),
  rows_used_amount_gt0_and_from_ne_to: sumK('used'), rows_zero_and_self: sumK('zeroSelf'), uppercase_address_rows: sumK('badCase'), rows_outside_window: sumK('outOfWindow'),
  born_tokens: bornT.length, born_first_row_is_mint: bornT.filter(t => t.firstIsMint).length, older_tokens: oldT.length, older_first_row_on_2022_01_01: oldT.filter(t => t.first.slice(0, 10) === '2022-01-01').length,
  born_supply_ratio_outside_0_1pct: bornT.filter(t => Math.abs(t.supplyRatio - 1) > 0.001).map(t => [t.base, r8(t.supplyRatio)]),
  older_start_supply_not_positive: oldT.filter(t => !(BigInt(t.Sstart) > 0n)).map(t => t.base), older_start_supply_over_today_lt_1e_6: oldT.filter(t => t.SstartOverTS < 1e-6).map(t => [t.base, t.SstartOverTS]),
  self_issuers: IT.filter(t => t.selfIssuer).map(t => t.base), supply_bad_days_zero_only_rule: IT.filter(t => t.supplyBadDaysZeroOnly > 0).map(t => [t.base, t.supplyBadDaysZeroOnly]), supply_bad_days_after_rule: IT.reduce((s, t) => s + t.supplyBadDaysFinal, 0),
  born_token_addresses_with_m_negative: integ.born_m_negative_addresses,
  prices_spot_and_perp: IT.filter(t => t.spot && t.perp).length, prices_spot_only: IT.filter(t => t.spot && !t.perp).length, prices_perp_only: IT.filter(t => !t.spot && t.perp).length, prices_none: IT.filter(t => !t.spot && !t.perp).length,
  perp_mult_all_1: IT.every(t => t.perpMult === null || t.perpMult === 1), max_perps_per_token: Math.max(...IT.map(t => t.nPerp)),
  price_files_end_before_2026_11_30: IT.filter(t => t.lastBinance < '2026-11-30').length, spot_calendar_gaps: IT.filter(t => t.spotRawGaps > 0).map(t => [t.base, t.spotRawGaps]),
  no_price_before_2022_04_01: IT.filter(t => t.firstBinance >= '2022-04-01').length, first_binance_bar_after_2022_04_01: IT.filter(t => t.firstBinance > '2022-04-01').length, first_binance_bar_on_2022_04_01: IT.filter(t => t.firstBinance === '2022-04-01').map(t => t.base), in_migration_set_M: IT.filter(t => (t.spot && M_SET.has(t.spot)) || (t.perp && M_SET.has(t.perp))).map(t => t.base),
  btc_last: isoDay(BTC.ms[BTC.ms.length - 1] / D), liquidity_bases_present: BASES.filter(b => liq.byBase[b]).length, liquidity_base_months: BASES.reduce((s, b) => s + Object.keys(liq.byBase[b] || {}).length, 0),
  contract_more_than_30d_after_first_binance_bar: IT.filter(t => t.born && t.contractLagDays > 30).map(t => t.base), zero_evaluable_days: IT.filter(t => t.evaluableDays === 0).map(t => t.base),
  perp_funding_nan_rows_set_to_0: fundingNaN,
};
const EXPECT = { log_files: 105, rows: 46713512, rows_by_year: { 2022: 6432326, 2023: 5732309, 2024: 8847262, 2025: 13163360, 2026: 12538255 }, order_violations: 0, duplicate_block_logIndex: 0, non_integer_amounts: 0, zero_amount_rows: 397322, self_transfers: 95397,
  rows_used_amount_gt0_and_from_ne_to: 46221219, rows_zero_and_self: 426, born_tokens: 39, born_first_row_is_mint: 39, older_tokens: 66, older_first_row_on_2022_01_01: 66, self_issuers: ['BNT'], supply_bad_days_zero_only_rule: [['BNT', 1665]], supply_bad_days_after_rule: 0,
  prices_spot_and_perp: 61, prices_spot_only: 23, prices_perp_only: 21, prices_none: 0, perp_mult_all_1: true, price_files_end_before_2026_11_30: 39, spot_calendar_gaps: [['CVC', 1], ['FTT', 1]], no_price_before_2022_04_01: 48, in_migration_set_M: ['MFT', 'OCEAN'], btc_last: '2026-11-30',
  liquidity_bases_present: 105, liquidity_base_months: 4316, zero_evaluable_days: ['UXLINK'] };
AMB.push('1.2 integrity: "no Binance price before 2022-04-01" read literally (first raw bar >= 2022-04-01) gives 49; the plan says 48. The difference is BIFI, whose first raw Binance bar is exactly 2022-04-01 (counted 48 if the bar on 2022-04-01 is treated as "a price by 2022-04-01"); both counts are in meta.integrity. Descriptive only, no rule uses it.');
const integMis = []; for (const k of Object.keys(EXPECT)) if (JSON.stringify(EXPECT[k]) !== JSON.stringify(integSummary[k])) integMis.push({ k, expected: EXPECT[k], got: integSummary[k] });
const migExpect = ['AVA', 'BIFI', 'KITE', 'LSK', 'UXLINK']; if (JSON.stringify([...integSummary.contract_more_than_30d_after_first_binance_bar].sort()) !== JSON.stringify(migExpect)) integMis.push({ k: 'contract_more_than_30d_after_first_binance_bar', expected: migExpect, got: integSummary.contract_more_than_30d_after_first_binance_bar });
integSummary.matches_plan_1_2 = integMis.length === 0; integSummary.mismatches = integMis;
log('integrity mismatches', JSON.stringify(integMis));
const logsComb = combinedHash(logHashes);
const spotUsed = priceHashes.spot.slice(); const perpUsed = priceHashes.perp.slice();
const hashes = { json_inputs: HASHES.json, other_inputs: HASHES.other, logs_combined_sha256: logsComb, logs_combined_matches_plan: logsComb === '3f077ed6f427df0db3efb259838a3ba52834da8b7345a5edc28041c87f0b21c1',
  spot1d_combined_sha256_T_base_order: combinedHash(spotUsed), spot1d_files: spotUsed.length, perp1d_combined_sha256_T_base_order: combinedHash(perpUsed), perp1d_files: perpUsed.length,
  spot1d_combined_sha256_T_base_order_plus_BTCUSDT_last: combinedHash(spotUsed.concat([['BTCUSDT.csv.gz', btcHash]])), btcusdt_sha256: btcHash, per_token_labels_combined_sha256: combinedHash(labHashes) };
AMB.push('1: price-file combined hashes are over the files used, in ascending base order of T (same order as the logs); BTCUSDT.csv.gz is reported separately and also appended last in a second spot hash.');

// ------------------------------------------------------------------ events (5)
function eventsFor(vi, sigOf /* (T, w) -> 0/1 */) {
  const V = ALLV[vi]; const evs = []; let sigDays = 0, episodes = 0, cool = 0;
  for (const T of TD) {
    let prevSig = -1e9, lastEvent = -1e9;
    for (let w = Math.max(0, T.aI); w <= LASTEVAL - DAY0; w++) {
      if (!sigOf(T, w)) continue; sigDays++;
      const newEp = w - prevSig > 30; prevSig = w; if (!newEp) continue; episodes++;
      if (w - lastEvent <= 89) { cool++; continue; }
      lastEvent = w; evs.push({ T, w });
    }
  }
  evs.sort((a, b) => a.w - b.w || cmpStr(a.T.base, b.T.base)); evs.forEach((e, q) => e.q = q);
  return { evs, sigDays, episodes, cool };
}
const RUN = ALLV.map((V, vi) => ({ V, ...eventsFor(vi, (T, w) => T.SIG[vi][w]) }));
// split T*
const unionSet = new Map(); for (let v = 0; v < 16; v++) for (const e of RUN[v].evs) if (e.w + 1 + DAY0 <= 20698) unionSet.set(e.T.base + '|' + e.w, e.w + 1 + DAY0);
const unionE = [...unionSet.values()];
const quarters = []; for (let y = 2022; y <= 2026; y++) for (const mo of [1, 4, 7, 10]) { if (y === 2022 && mo === 1) continue; quarters.push(Date.UTC(y, mo - 1, 1) / D); }
const qCounts = quarters.map(q => ({ Q: isoDay(q), before: unionE.filter(e => e < q).length, share: unionE.length ? unionE.filter(e => e < q).length / unionE.length : null }));
let Tstar; { if (!unionE.length) Tstar = dayOfIso('2024-07-01'); else { const f = qCounts.find(x => x.share >= 0.5); let q = f ? dayOfIso(f.Q) : dayOfIso('2025-01-01'); q = Math.min(Math.max(q, dayOfIso('2023-07-01')), dayOfIso('2025-01-01')); Tstar = q; } }
if (!qCounts.find(x => x.share >= 0.5) && unionE.length) AMB.push('1.6: no quarter start reached share 0.50; T* clamped to 2025-01-01.');
log('T*', isoDay(Tstar), 'union events', unionE.length);
const periodOfEntry = (eDay) => eDay < Tstar ? 'R' : 'H';

// enrich events, controls
const priceCtx = (T, w, W) => { const dW = w - W; if (dW < 0 || !T.inst[dW]) return 'unknown'; return T.closeAt(w) / T.closeAt(dW) <= 1.10 ? 'flat/down' : 'up'; };
const sigPrefix = new Map(); // vi|ti -> Int32Array prefix
function sigPre(vi, T) { const k = vi * 1000 + T.ti; let a = sigPrefix.get(k); if (!a) { a = new Int32Array(ND + 1); for (let w = 0; w < ND - 1; w++) a[w + 1] = a[w] + (T.evalD[w] ? T.SIG[vi][w] : 0); a[ND] = a[ND - 1]; sigPrefix.set(k, a); } return a; }
const noSig = (vi, T, a, b) => { const pre = sigPre(vi, T); const lo = Math.max(0, a), hi = Math.min(ND - 1, b); if (hi < lo) return true; return pre[hi + 1] - pre[lo] === 0; };
const OUTN = ['x30', 'x90', 'x180', 'net30', 'net90', 'net180', 'hit2_180', 'death180', 'stressed90'];
for (let vi = 0; vi < ALLV.length; vi++) {
  const run = RUN[vi]; const V = run.V; const u = V.u; const g = V.w * 2 + V.tau;
  let unB = 0, unA = 0;
  for (const e of run.evs) {
    const T = e.T, w = e.w, q = e.q; const inf = T.dayInfo.get(w);
    e.d = w + DAY0; e.e = w + 1 + DAY0; e.inst = T.inst[w] === 1 ? 'spot' : 'perp'; e.P0 = T.OUT.P0[w]; e.NE = inf.NE[g][V.strict ? 1 : 0]; e.AGG = inf.agg[V.w]; e.EXF = inf.exf[V.w];
    e.period = periodOfEntry(e.e); e.half = T.half; e.ctx = priceCtx(T, w, WS[V.w]); e.mon = monthKeyDay(e.d); e.out = OUTN.map(k => T.OUT[k][w]);
    // control (b)
    const pY = pctOf(T.base, e.d); e.ctlB = [];
    if (pY === null) { e.unmatchedB = true; unB++; }
    else {
      const cands = [];
      for (const Z of TD) { if (Z === T || !Z.evalD[w]) continue; if (!noSig(vi, Z, w - 30, w)) continue; const pZ = pctOf(Z.base, e.d); if (pZ === null) continue; cands.push({ Z, pZ }); }
      shuffle(cands, mulberry32(1000000000 + 1000000 * u + q));
      const srt = cands.map((c, i) => ({ c, i, k: Math.abs(c.pZ - pY) })).sort((a, b) => a.k - b.k || a.i - b.i).slice(0, 5);
      for (const s of srt) e.ctlB.push({ T: s.c.Z, w, out: OUTN.map(k => s.c.Z.OUT[k][w]) });
      if (!e.ctlB.length) { e.unmatchedB = true; unB++; }
    }
    // control (a)
    const ca = [];
    for (let w2 = Math.max(0, w - 180); w2 <= Math.min(LASTEVAL - DAY0, w + 180); w2++) { const dd = Math.abs(w2 - w); if (dd < 60) continue; if (!T.evalD[w2]) continue; if (!noSig(vi, T, w2 - 30, w2)) continue; ca.push(w2); }
    shuffle(ca, mulberry32(1500000000 + 1000000 * u + q));
    e.ctlA = ca.slice(0, 5).map(w2 => ({ T, w: w2, out: OUTN.map(k => T.OUT[k][w2]) }));
    if (!e.ctlA.length) { e.unmatchedA = true; unA++; }
  }
  run.unB = unB; run.unA = unA;
  if (run.evs.length >= 1000000) die('>= 1,000,000 events');
}
log('events + controls done');

// ------------------------------------------------------------------ statistics (7)
function twoWay(items) { // items: {d, tok, mon} in event order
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
function subsetStats(items, pred) { return twoWay(items.filter(pred)); }
function statsRun(run) {
  const V = run.V; const iB = itemsFor(run.evs, ix90, 'ctlB'), iA = itemsFor(run.evs, ix90, 'ctlA');
  const twB = twoWay(iB), twA = twoWay(iA);
  const o = { id: V.id, kind: V.kind, idx: V.idx, n: twB.n, G_tok: twB.G_tok, G_mon: twB.G_mon, m_b: twB.m, t: twB.t, p: twB.p, flagged: twB.flagged, ci: bootCI(iB, V.u), m_a: twA.m, t_a: twA.t, p_a: twA.p, n_a: twA.n, flagged_a: twA.flagged };
  const subs = {
    R: it => it.e.period === 'R', H: it => it.e.period === 'H', K1: it => it.e.half === 'K1', K2: it => it.e.half === 'K2',
  };
  o.subsets_b = {}; o.subsets_a = {};
  for (const [k, f] of Object.entries(subs)) { o.subsets_b[k] = twoWay(iB.filter(f)); o.subsets_a[k] = twoWay(iA.filter(f)); }
  const desc = {};
  const years = [...new Set(iB.map(i => yearDay(i.e.d)))].sort(); for (const y of years) desc['year_' + y] = it => yearDay(it.e.d) === y;
  for (const q of [1, 2, 3, 4]) desc['liqQ' + q] = it => it.e.T.liqQ === q;
  desc.born = it => it.e.T.born; desc.older = it => !it.e.T.born; desc.spot = it => it.e.inst === 'spot'; desc.perp = it => it.e.inst === 'perp';
  desc.ctx_flat_down = it => it.e.ctx === 'flat/down'; desc.ctx_up = it => it.e.ctx === 'up'; desc.ctx_unknown = it => it.e.ctx === 'unknown';
  desc.delisted_at_end = it => it.e.T.delisted; desc.not_delisted = it => !it.e.T.delisted;
  o.subsets_desc_b = {}; for (const [k, f] of Object.entries(desc)) o.subsets_desc_b[k] = statRound(twoWay(iB.filter(f)));
  // other outcomes (descriptive)
  o.other_outcomes = {};
  for (let oi = 0; oi < OUTN.length; oi++) { const b = itemsFor(run.evs, oi, 'ctlB'), a = itemsFor(run.evs, oi, 'ctlA'); const tb = twoWay(b), ta = twoWay(a); o.other_outcomes[OUTN[oi]] = { b: statRound(tb), a: statRound(ta), mean_event: r8(b.length ? b.reduce((s, i) => s + i.y, 0) / b.length : null), mean_ctl_b: r8(b.length ? b.reduce((s, i) => s + i.cm, 0) / b.length : null) }; }
  // rates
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
AMB.push('7.4 rates: event rate is reported both over all events with a complete window and over the events usable vs each control type; the odds ratio uses the usable-event rate and the mean control rate.');
AMB.push('7.4 subset "delisted-at-end vs not": universe.tokens[].delisted of the event token (the token is no longer traded on Binance at the end of the data).');
const ST = RUN.map(statsRun);
// BH over 16 tests
const order = ST.slice(0, 16).map((s, v) => ({ v, p: s.p })).sort((a, b) => a.p - b.p || a.v - b.v);
let kStar = 0; order.forEach((o, k) => { if (o.p <= 0.05 * (k + 1) / 16) kStar = k + 1; });
const bhSet = new Set(order.slice(0, kStar).map(o => o.v));
log('stats done; BH k*', kStar);

// ------------------------------------------------------------------ null (8)
const NULL = [];
for (let v = 0; v < 16; v++) {
  const real = RUN[v].evs.filter(e => e.T.M_Y >= 360 && !Number.isNaN(e.out[ix90]));
  const Treal = real.length ? real.reduce((s, e) => s + e.out[ix90], 0) / real.length : null;
  const reps = [];
  for (let r = 1; r <= 100; r++) {
    const rng = mulberry32(1800000000 + 1000 * v + r); const evs = [];
    for (const T of TD) {
      if (T.M_Y < 360) continue; const M = T.M_Y, a = T.aI; const s = 90 + Math.floor(rng() * (M - 179));
      let prevSig = -1e9, lastEvent = -1e9;
      for (let w = a; w <= LASTEVAL - DAY0; w++) {
        if (!T.evalD[w]) continue; const src = a + ((((w - a - s) % M) + M) % M); if (!T.SIG[v][src]) continue;
        const newEp = w - prevSig > 30; prevSig = w; if (!newEp) continue; if (w - lastEvent <= 89) continue; lastEvent = w;
        evs.push({ w, base: T.base, x: T.OUT.x90[w] });
      }
    }
    evs.sort((x, y) => x.w - y.w || cmpStr(x.base, y.base));
    let s = 0, n = 0; for (const e of evs) if (!Number.isNaN(e.x)) { s += e.x; n++; }
    reps.push({ r, T: n ? s / n : null, events: evs.length, complete: n });
  }
  const vals = reps.map(x => x.T).filter(x => x !== null).sort((a, b) => a - b);
  const ge = Treal === null ? null : reps.filter(x => x.T !== null && x.T >= Treal).length;
  const pnull = Treal === null ? 1 : (1 + ge) / 101;
  NULL.push({ v, id: TESTS[v].id, T_real: Treal, n_real: real.length, reps, min: vals[0], median: vals.length >= 100 ? (vals[49] + vals[50]) / 2 : medianOf(vals), p95: vals.length >= 95 ? vals[94] : null, max: vals[vals.length - 1], mean_events: reps.reduce((s, x) => s + x.events, 0) / 100, p_null: pnull, replicates_without_events: reps.filter(x => x.T === null).length });
}
AMB.push('8: a replicate with no complete event has T_r = null and is not counted as >= T_real; if T_real is null (no real event), p_null = 1.');
log('null done');

// ------------------------------------------------------------------ portfolio (9)
const START = 19083;
const CELLS = [{ id: 'R', start: START, end: Tstar - 1, toks: TD }, { id: 'H', start: Tstar, end: DAYN, toks: TD }, { id: 'K1', start: START, end: DAYN, toks: TD.filter(T => T.half === 'K1') }, { id: 'K2', start: START, end: DAYN, toks: TD.filter(T => T.half === 'K2') }];
for (const c of CELLS) c.mask = new Set(c.toks.map(T => T.ti));
function simulate(cell, evs, stressed) {
  const byT = new Map(); for (const e of evs) { const t = e.w + 1 + DAY0; if (t < cell.start || t > cell.end || !cell.mask.has(e.T.ti)) continue; if (!byT.has(t)) byT.set(t, []); byT.get(t).push(e); }
  let cash = 1; const pos = []; const N = cell.end - cell.start + 1; const eq = new Float64Array(N), sh = new Float64Array(N); const closed = []; let sumOpen = 0;
  for (let t = cell.start; t <= cell.end; t++) {
    const w = t - DAY0;
    // (1) exits at the open
    for (let i = 0; i < pos.length;) { const p = pos[i]; const g = p.I.rowAt[w]; if (g >= 0 && p.I.segOf[g] === p.seg && t >= p.entryDay + 90) { const pr = p.qty * p.I.o[g] * (1 - FEE); cash += pr; closed.push({ p, exitDay: t, exitPx: p.I.o[g], reason: 'hold', proceeds: pr }); pos.splice(i, 1); } else i++; }
    // (2) buys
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
    // (3) funding, segment ends at the close; (4) mark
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
AMB.push('9.2: a perp position pays funding on every kept row it is held at the close (entry row included; also the last row b before a segment-end sale at close_b); position net_ret and pnl are after both costs and funding paid.');
AMB.push('9.2: an event whose token is already held (or a second event of the same token on the same day) is skipped; buys stop when 10 positions are open.');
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
AMB.push('9.3 EW: eligibility on a rebalance day t = tradable(Y, t) (instrument of day t exists, which uses row t+1) and a_Y <= t; holdings keyed by (base, instrument); held coins valued at the open of t (last close if no row); turnover over the union in ascending key order; segment-end sales at close_b with cost (main run only).');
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
const PF = { bench: {}, variants: {} }; const posCsv = ['id,cell,base,entry_day,entry_px,qty,exit_day,exit_px,reason,net_ret,pnl,pnl_stressed'];
const EWr = {}, BTCr = {};
for (const c of CELLS) { EWr[c.id] = benchEW(c); BTCr[c.id] = benchBTC(c); PF.bench[c.id] = { start: isoDay(c.start), end: isoDay(c.end), tokens: c.toks.length, EW: metrics(EWr[c.id], true), BTC: metrics(BTCr[c.id], true) }; }
const PFraw = {};
for (let v = 0; v < 16; v++) {
  const id = TESTS[v].id; PF.variants[id] = {}; PFraw[v] = {};
  for (const c of CELLS) {
    const m = simulate(c, RUN[v].evs, false), s = simulate(c, RUN[v].evs, true); const ex = EWx(EWr[c.id], m.sh);
    PF.variants[id][c.id] = { main: metrics(m, true), stressed: metrics(s, true), EW_x: metrics(ex, false) };
    PFraw[v][c.id] = { cagr: cagrOf(m), mdd: mddOf(m), sCagr: cagrOf(s), ewCagr: cagrOf(EWr[c.id]), ewMdd: mddOf(EWr[c.id]), ewxCagr: cagrOf(ex), btcCagr: cagrOf(BTCr[c.id]) };
    for (const p of m.positions) posCsv.push([id, c.id, p.base, p.entry_day, p.entry_px, r8(p.qty), p.exit_day, p.exit_px, p.reason, r8(p.net_ret), r8(p.pnl), r8(p.pnl_stressed)].join(','));
  }
}
log('portfolio done');

// ------------------------------------------------------------------ PASS (10)
const passRes = [];
for (let v = 0; v < 16; v++) {
  const s = ST[v]; const nl = NULL[v]; const pf = PFraw[v]; const fails = [];
  if (!(s.m_b > 0 && bhSet.has(v))) fails.push('1 pooled m_b>0 and BH-significant');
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
  passRes.push({ v, id: TESTS[v].id, pass, fails, korysno: useful, lenient: lenFails.length === 0, lenient_fails: lenFails });
}
log('PASS', passRes.filter(p => p.pass).map(p => p.id));

// ------------------------------------------------------------------ outputs
const runtime = (Date.now() - T_START) / 1000;
const csvEsc = (x) => x === null || x === undefined || (typeof x === 'number' && !Number.isFinite(x)) ? '' : x;
// signals csv
sigCsv.sort((a, b) => cmpStr(a[0], b[0]) || cmpStr(a[1], b[1]) || cmpStr(a[2], b[2]) || a[3] - b[3]);
fs.writeFileSync(path.join(OUTBIG, 'signals_' + X + '.csv.gz'), zlib.gzipSync(['kind,id,base,day,NE,agg_pct,exf_pct,c'].concat(sigCsv.map(r => r.map(csvEsc).join(','))).join('\n') + '\n'));
accCsv.sort((a, b) => a[0] - b[0] || cmpStr(a[1], b[1]) || cmpStr(a[2], b[2]) || a[3] - b[3] || cmpStr(a[4], b[4]));
fs.writeFileSync(path.join(OUTBIG, 'acc_' + X + '.csv.gz'), zlib.gzipSync(['W,tier,base,day,address,entity,NQ_raw,BM_raw,buy_days,L_raw,cs_raw'].concat(accCsv.map(r => r.join(','))).join('\n') + '\n'));
// events csv
const evCsv = ['kind,id,role,q,base,d,e,instrument,P0,x30,x90,x180,net30,net90,net180,hit2_180,death180,stressed90,period,half'];
const outRow = (out) => OUTN.map(k => { const y = out[OUTN.indexOf(k)]; return Number.isNaN(y) ? '' : (k.startsWith('hit') || k.startsWith('death') ? y : r8(y)); });
const ctlFields = (c) => { const w = c.w; const T = c.T; return [w + DAY0, w + 1 + DAY0, T.inst[w] === 1 ? 'spot' : 'perp', T.OUT.P0[w]]; };
for (const run of RUN) for (const e of run.evs) {
  evCsv.push([run.V.kind, run.V.id, 'event', e.q, e.T.base, e.d, e.e, e.inst, e.P0, ...outRow(e.out), e.period, e.half].join(','));
  for (const c of e.ctlA) evCsv.push([run.V.kind, run.V.id, 'ctl_a', e.q, c.T.base, ...ctlFields(c), ...outRow(c.out), periodOfEntry(c.w + 1 + DAY0), c.T.half].join(','));
  for (const c of e.ctlB) evCsv.push([run.V.kind, run.V.id, 'ctl_b', e.q, c.T.base, ...ctlFields(c), ...outRow(c.out), periodOfEntry(c.w + 1 + DAY0), c.T.half].join(','));
}
fs.writeFileSync(path.join(OUTBIG, 'events_' + X + '.csv.gz'), zlib.gzipSync(evCsv.join('\n') + '\n'));
fs.writeFileSync(path.join(OUTBIG, 'positions_' + X + '.csv.gz'), zlib.gzipSync(posCsv.join('\n') + '\n'));
AMB.push('12: day columns in CSV files are integer UTC day indices (ms / 86,400,000), e.g. 20787 = 2026-11-30; agg_pct / exf_pct are percentages (x100) of CS_d; acc_A rows and signals cover evaluable days only (<= 2026-11-29); the 2026-11-30 watch-day evaluation is in watch_A.json only.');
AMB.push('4/12: entity id of an accumulating address = the smallest (lower-case string order) address of its connected component on that day.');

// base rates 7.5
const accIndex = new Map(); for (const T of TD) for (const rr of T.accRecs) { const k = T.ti + '|' + rr.g + '|' + rr.d; if (!accIndex.has(k)) accIndex.set(k, []); accIndex.get(k).push(rr); }
function baseRates(run, s) {
  const V = run.V; const g = V.w * 2 + V.tau; const evs = run.evs;
  const usable = { R: 0, H: 0, K1: 0, K2: 0 }; for (const it of s._iB) { usable[it.e.period]++; usable[it.e.half]++; }
  const usableA = { R: 0, H: 0, K1: 0, K2: 0 }; for (const it of s._iA) { usableA[it.e.period]++; usableA[it.e.half]++; }
  const nqUsd = [], nqPct = [];
  if (!V.strict) for (const e of evs) { const L = accIndex.get(e.T.ti + '|' + g + '|' + e.w) || []; const c = e.T.closeAt(e.w); for (const rr of L) { const n = Number(rr.NQ); nqUsd.push((n / 10 ** e.T.dec) * c); nqPct.push(n / Number(rr.cs) * 100); } }
  return { sig_days: run.sigDays, episodes: run.episodes, events: evs.length, cooldown_skipped: run.cool, unmatched_a: run.unA, unmatched_b: run.unB, usable_b_by_period_half: usable, usable_a_by_period_half: usableA, events_by_period: { R: evs.filter(e => e.period === 'R').length, H: evs.filter(e => e.period === 'H').length },
    tokens_with_events: new Set(evs.map(e => e.T.base)).size, median_NE: medianOf(evs.map(e => e.NE)), median_AGG_pct: r8(medianOf(evs.map(e => e.AGG))), median_EXF_pct: r8(medianOf(evs.map(e => e.EXF))), median_whale_NQ_usd: r8(medianOf(nqUsd)), median_whale_NQ_pct: r8(medianOf(nqPct)), whale_NQ_n: nqUsd.length };
}
AMB.push('7.5 median per-whale NQ: over all (event, accumulating address) pairs of the main-MKT ACC set of the event day (not computed for strict runs).');
const evJson = (run) => run.evs.map(e => ({ q: e.q, base: e.T.base, d: e.d, date: isoDay(e.d), e: e.e, instrument: e.inst, P0: e.P0, NE: e.NE, AGG: r8(e.AGG), EXF: r8(e.EXF), period: e.period, half: e.half, price_context: e.ctx, unmatched_a: !!e.unmatchedA, unmatched_b: !!e.unmatchedB }));
const BR = RUN.map((run, i) => baseRates(run, ST[i]));
const meta = {
  plan: 'PREREGISTRATION_WHALE_ACCUM.md', builder: X, run_time: new Date().toISOString(), runtime_seconds: Math.round(runtime), node: process.version,
  inputs: hashes, integrity: integSummary, integrity_per_token: integ.per_token, U: Ucheck, U_perToken: UperToken,
  lookahead: { note: 'addresses meeting the stage-0a size condition but excluded by rules 1-7, by lowest rule; counted per (token, address) pair and as distinct addresses (each address once, by its lowest rule over all tokens)', token_address_pairs: lookTot, distinct_addresses: (() => { for (const [a, k] of lookAddrMin) lookAddrSet[k].add(a); return Object.fromEntries(Object.entries(lookAddrSet).map(([k, s]) => [k, s.size])); })() },
  universe: TD.map(T => ({ base: T.base, contract: T.contract, born: T.born, first: isoDay(T.firstDay), a_Y: isoDay(T.aY), M_Y: T.M_Y, liqQuartile: T.liqQ, delisted: T.delisted, half: T.half, decimals: T.dec, evaluable_days: T.evalD.reduce((a, b) => a + b, 0) })),
  instruments: instInteg, halves: { K1: BASES.filter(b => halfOf.get(b) === 'K1'), K2: BASES.filter(b => halfOf.get(b) === 'K2') },
  split: { T_star: isoDay(Tstar), union_events_entry_le_2026_09_02: unionE.length, quarterly: qCounts.map(q => ({ ...q, share: r8(q.share) })) },
  base_rates_all_token_days: { evaluable_token_days: whaleCounts.length, whales_per_token_day_median: medianOf(whaleCounts), whales_per_token_day_p90: quantNR(whaleCounts, 0.9),
    ne_share: Object.fromEntries(neShare.map((o, g) => ['W' + WS[g >> 1] + '_' + TIERS[g & 1].id, { days: o.days, ge1: r8(o.ge1 / o.days), ge2: r8(o.ge2 / o.days), ge3: r8(o.ge3 / o.days), ge5: r8(o.ge5 / o.days) }])) },
  ambiguities: AMB,
};
const evOut = { meta, tests: TESTS.map((V, i) => ({ v: i, id: V.id, counts: BR[i], events: evJson(RUN[i]) })), references: REFS.map((V, i) => ({ rho: i, id: V.id, counts: BR[16 + i], events: evJson(RUN[16 + i]) })), strict: STRICTS.map((V, i) => ({ v: i, id: V.id, counts: BR[32 + i], events: evJson(RUN[32 + i]) })) };
fs.writeFileSync(path.join(OUTD, 'events_' + X + '.json'), JSON.stringify(evOut));
// results
const resOne = (s, i) => {
  const sub = (o) => Object.fromEntries(Object.entries(o).map(([k, tw]) => [k, statRound(tw)]));
  return { idx: s.idx, id: s.id, n: s.n, G_tok: s.G_tok, G_mon: s.G_mon, m_b: r8(s.m_b), t: r4(s.t), p: r8(s.p), flagged: s.flagged, ci: s.ci ? s.ci.map(r8) : null, bh: i < 16 ? bhSet.has(i) : null, m_a: r8(s.m_a), t_a: r4(s.t_a), p_a: r8(s.p_a), n_a: s.n_a, subsets_b: sub(s.subsets_b), subsets_a: sub(s.subsets_a), subsets_descriptive_b: s.subsets_desc_b, rates: s.rates, other_outcomes: s.other_outcomes };
};
const results = { meta: { plan: meta.plan, builder: X, run_time: meta.run_time, T_star: isoDay(Tstar) }, tests: ST.slice(0, 16).map((s, i) => resOne(s, i)), BH: { q: 0.05, m: 16, k_star: kStar, significant: [...bhSet].sort((a, b) => a - b).map(v => TESTS[v].id), order: order.map(o => ({ v: o.v, id: TESTS[o.v].id, p: r8(o.p) })) },
  references: ST.slice(16, 32).map((s, i) => resOne(s, 16 + i)), strict_market: ST.slice(32).map((s, i) => resOne(s, 32 + i)),
  pass: passRes, pass_list: passRes.filter(p => p.pass).map(p => p.id), korysno_list: passRes.filter(p => p.pass && p.korysno).map(p => p.id), lenient_list: passRes.filter(p => p.lenient).map(p => p.id) };
fs.writeFileSync(path.join(OUTD, 'results_' + X + '.json'), JSON.stringify(results, null, 1));
fs.writeFileSync(path.join(OUTD, 'null_' + X + '.json'), JSON.stringify(NULL.map(n => ({ v: n.v, id: n.id, T_real: r8(n.T_real), n_real: n.n_real, p_null: r8(n.p_null), min: r8(n.min), median: r8(n.median), p95: r8(n.p95), max: r8(n.max), mean_events: n.mean_events, replicates_without_events: n.replicates_without_events, reps: n.reps.map(x => ({ r: x.r, T: x.T === null ? null : r8(x.T), events: x.events, complete: x.complete })) })), null, 1));
fs.writeFileSync(path.join(OUTD, 'portfolio_' + X + '.json'), JSON.stringify(PF, null, 1));

// watchlist (11)
const W = { meta: { builder: X, state_at: '2026-11-30', note_ua: 'Це не порада купувати. Якщо жоден варіант не пройшов, список лише показує монети, де зараз виконується шаблон, який НЕ обігнав свої контролі; якщо пройшов - це кандидат для окремого планового паперового тесту, не для реальних грошей.', pass_list: results.pass_list }, entries: [] };
const byTok = new Map();
for (const vi of [...Array(32).keys()]) {
  const V = ALLV[vi]; const g = V.w * 2 + V.tau;
  for (const T of TD) {
    // episodes over SIG days incl. the watch day
    const days = []; for (let w = Math.max(0, T.aI); w < ND - 1; w++) if (T.SIG[vi][w]) days.push(w); if (T.watchOK && T.SIG[vi][ND - 1]) days.push(ND - 1);
    if (!days.length) continue;
    let epStart = days[0]; for (let k = 1; k < days.length; k++) if (days[k] - days[k - 1] > 30) epStart = days[k];
    const last = days[days.length - 1]; if (!(last + DAY0 >= 20757)) continue;
    // comparator fix r1: plan 11 "state at the close of 2026-11-30": NE/AGG/EXF and accumulating addresses of day 20787 (not of the last SIG day)
    const inf = T.watchOK ? T.dayInfo.get(ND - 1) : null; const accL = T.watchOK ? T.watchAcc.filter(rr => rr.g === g) : [];
    const c = T.cWatch; const csn = inf ? Number(inf.cs) : NaN;
    const ent = { base: T.base, contract: T.contract, variant: V.id, kind: V.kind, episode_start: isoDay(epStart + DAY0), last_sig_day: isoDay(last + DAY0), sig_on_2026_11_30: last === ND - 1, NE: inf ? inf.NE[g][0] : null, AGG_pct: inf ? r8(inf.agg[V.w]) : null, EXF_pct: inf ? r8(inf.exf[V.w]) : null, c_2026_11_30: Number.isFinite(c) ? c : null, liquidity_pct: pctOf(T.base, DAYN),
      whales: accL.map(rr => ({ address: rr.addr, entity: rr.ent, NQ_tokens: Number(rr.NQ) / 10 ** T.dec, NQ_usd: Number.isFinite(c) ? r8((Number(rr.NQ) / 10 ** T.dec) * c) : null, NQ_pct: r8(Number(rr.NQ) / csn * 100), BM_pct: r8(Number(rr.BM) / csn * 100), buy_days: rr.bdays, L_pct: r8(Number(rr.L) / csn * 100), etherscan: `https://etherscan.io/token/${T.contract}?a=${rr.addr}` })) };
    W.entries.push(ent); if (!byTok.has(T.base)) byTok.set(T.base, []); byTok.get(T.base).push(V.id);
  }
}
W.by_token = Object.fromEntries([...byTok.entries()].sort((a, b) => cmpStr(a[0], b[0])));
AMB.push('11: NE, AGG, EXF and the per-address ACC set are the state on 2026-11-30 (day 20787) for the variant\'s (W, tier), main MKT; USD values at c of 2026-11-30; liquidity pct of month 2026-11 (comparator round 1: changed from the last SIG day).');
fs.writeFileSync(path.join(OUTD, 'watch_' + X + '.json'), JSON.stringify(W, null, 1));
// rewrite events json meta with final ambiguity list and runtime
evOut.meta.runtime_seconds = Math.round((Date.now() - T_START) / 1000); evOut.meta.ambiguities = AMB;
fs.writeFileSync(path.join(OUTD, 'events_' + X + '.json'), JSON.stringify(evOut));
log('done', Math.round((Date.now() - T_START) / 1000) + 's');
