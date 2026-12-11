#!/usr/bin/env node
// Counts for writing PREREGISTRATION_WHALE_ACCUM_2.md (before any v2 calculation).
// NO prices, NO returns, NO outcomes are read or computed here. Price files are only tested for existence.
// Part 1 (integrity, all 255 complete tokens): file SHA-256 + combined hash, rows, rows by year, zero amounts,
//   self-transfers, order / duplicate checks, born tokens, first-row-is-mint, universe facts.
// Part 2 (feasibility, state counts only): how many v1 accumulator records (exports/big/whale_accum/out/acc_A.csv.gz,
//   no price columns) survive the new strict-whale rules (approximation, see the plan section 1.2), and how many
//   approximate strict signal events that leaves per test variant. The v1 signals file is read only for
//   (kind, id, base, day); its other columns are dropped unread.
// Usage: node --max-old-space-size=24000 analysis/whale_accum2/prereg2_counts.js
'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..', '..');
const BIG = path.join(ROOT, 'exports', 'big');
const WA = path.join(BIG, 'whale_accum'), W2 = path.join(BIG, 'whale_accum2');
const LBL = path.join(W2, 'labels'), INP = path.join(W2, 'inputs');
const OUTF = path.join(W2, 'prereg2_counts.json');
const log = (s) => console.log(`${new Date().toISOString()} ${s}`);
const rj = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const ZERO = '0x0000000000000000000000000000000000000000';
const DAY0 = 18993, DAYN = 20787;
const YB = [[2022, 18993], [2023, 19358], [2024, 19723], [2025, 20089], [2026, 20454]];
const V1 = new Set('A2Z ACH ADX AERGO AEVO AGLD ALCX ANIME ARPA ATH AUCTION AUDIO AVA AZTEC BANANA BDXN BEL BICO BIFI BNT COMP CREAM CVC CVP CVX CYBER DEXE DF DIA DNT ENSO F FARM FHE FLUID FORTH FRAX FTT GHST GLM GNO GTC HEI HIFI ILV IN IQ JCT KITE LA LOKA LRC LSK MASK MAVIA MDT METIS MFT MLN NAORIS NEXO NMR OCEAN OGN OL ON OOKI ORBS ORN OXT PDA PERP PIEVERSE PLUME POLS POND PORTAL PUFFER PUNDIX QKC RARE REP REQ RPL SAFE SHELL SKATE SKL SNT SUSHI SYN T TAIKO TOKEN TORN TREE TRIBE UB UMA UXLINK VGX WNXM WOO XCN YFI'.split(' '));

const summ = rj(path.join(INP, 'summary.json'));
const TOK = summ.tokens.slice().sort((a, b) => (a.base < b.base ? -1 : a.base > b.base ? 1 : 0));
const uni = rj(path.join(WA, 'universe.json')); const UB = new Map(uni.tokens.map((t) => [t.base, t]));
const out = { plan: 'PREREGISTRATION_WHALE_ACCUM_2.md', note: 'no prices, returns or outcomes computed', integrity: {}, universe: {}, feasibility: {} };

// ---------------- labels v2 ----------------
const known = rj(path.join(LBL, 'known_addresses.json')).addresses;
const KN = new Map(Object.entries(known).map(([a, v]) => [a.toLowerCase(), v.category]));
const POOL = new Set(); for (const arr of Object.values(rj(path.join(LBL, 'lp_pools.json')))) for (const p of arr) POOL.add(p.pool.toLowerCase());
const SINK = new Set(), MULTI = new Set();
{
  const fl = zlib.gunzipSync(fs.readFileSync(path.join(LBL, 'address_flags.csv.gz'))).toString('latin1').split('\n');
  const h = fl[0].split(','); const iS = h.indexOf('candidate_exchange_sink'), iT = h.indexOf('top_receiver_tokens');
  for (let i = 1; i < fl.length; i++) { const p = fl[i].split(','); if (p[iS] === '1') SINK.add(p[0]); if (+p[iT] >= 10) MULTI.add(p[0]); }
}
const CODE = new Map();
for (const f of [path.join(WA, 'labels', 'code_cache_wa.json'), path.join(LBL, 'code_cache.json')]) for (const [a, v] of Object.entries(rj(f))) CODE.set(a.toLowerCase(), v.k);
function perTok(t) {
  const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(LBL, 'per_token', `${t.file}.json.gz`))).toString('utf8'));
  return { FWD: new Set([...(o.forwardersToKnownExchange || []), ...(o.forwardersToCandidateSink || [])]),
    MINTR: new Set((o.mintRecipients || []).filter((m) => m.shareOfMinted >= 0.001).map((m) => m.address.toLowerCase())) };
}

// ---------------- v1 accumulator records (states only) ----------------
const accRows = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'out', 'acc_A.csv.gz'))).toString().split('\n').slice(1).filter(Boolean).map((l) => l.split(','));
const ACCADDR = new Map(); // base -> Set(addr)
for (const r of accRows) { if (!ACCADDR.has(r[2])) ACCADDR.set(r[2], new Set()); ACCADDR.get(r[2]).add(r[4]); }
const allAcc = new Set(accRows.map((r) => r[4]));
log(`acc records ${accRows.length}, addresses ${allAcc.size}`);

// ---------------- Part 1 + scan for Part 2 ----------------
const comb = crypto.createHash('sha256'); const files = [];
const I = { files: 0, rows: 0, byYear: { 2022: 0, 2023: 0, 2024: 0, 2025: 0, 2026: 0 }, zeroAmount: 0, selfTransfers: 0, zeroAndSelf: 0, usedRows: 0,
  orderViolations: 0, duplicates: 0, tsDecreasing: 0, outsideWindow: 0, born: 0, bornFirstRowMint: 0, newTokens: 0, newRows: 0, v1Rows: 0 };
const flows = new Map(); // base|addr -> array of [day, dF(BigInt), grossIn, outEXC, inDEX, inCEX]
for (const t of TOK) {
  const gz = fs.readFileSync(path.join(WA, 'logs', `${t.file}.csv.gz`));
  const h = crypto.createHash('sha256').update(gz).digest('hex');
  comb.update(`${t.file}.csv.gz:${h}\n`); files.push({ base: t.base, file: `${t.file}.csv.gz`, bytes: gz.length, sha256: h });
  const buf = zlib.gunzipSync(gz);
  const isV1 = V1.has(t.base); const accSet = isV1 ? (ACCADDR.get(t.base) || new Set()) : null;
  const lab = accSet && accSet.size ? perTok(t) : null;
  const cnt = accSet && accSet.size ? new Map() : null; const hubDay = new Map();
  let p = buf.indexOf(10) + 1; let pb = -1, pl = -1, pts = -1, n = 0, first = true;
  while (p < buf.length) {
    let e = buf.indexOf(10, p); if (e < 0) e = buf.length; let l = buf.latin1Slice(p, e); p = e + 1; if (!l) continue; if (l.endsWith('\r')) l = l.slice(0, -1);
    const c = l.split(','); n++;
    const b = +c[0], ts = +c[1], li = +c[2]; const day = Math.floor(ts / 86400);
    if (first) { if (ts >= 1641081600) { I.born++; if (c[4] === ZERO) I.bornFirstRowMint++; } first = false; }
    if (b < pb || (b === pb && li < pl)) I.orderViolations++; else if (b === pb && li === pl) I.duplicates++;
    if (ts < pts) I.tsDecreasing++; pb = b; pl = li; pts = ts;
    if (day < DAY0 || day > DAYN) I.outsideWindow++;
    for (let k = YB.length - 1; k >= 0; k--) if (day >= YB[k][1]) { I.byYear[YB[k][0]]++; break; }
    const z = c[6] === '0', s = c[4] === c[5]; if (z) I.zeroAmount++; if (s) I.selfTransfers++; if (z && s) I.zeroAndSelf++;
    if (z || s) continue; I.usedRows++;
    if (!cnt) continue;
    const f = c[4], to = c[5];
    for (const x of [f, to]) { const k = (cnt.get(x) || 0) + 1; cnt.set(x, k); if (k === 1000) hubDay.set(x, day); }
    const fA = accSet.has(f), tA = accSet.has(to); if (!fA && !tA) continue;
    const a = BigInt(c[6]);
    const isHub = (y) => { const hd = hubDay.get(y); return hd !== undefined && hd <= day - 1; };
    const exc = (y) => (KN.get(y) === 'exchange') || SINK.has(y) || lab.FWD.has(y);
    const famOf = (y) => { // market counterparty family: 'dex' | 'cex' | null (non-market)
      const k = KN.get(y);
      if (POOL.has(y) || k === 'dex') return 'dex';
      if (k === 'exchange' || k === 'market maker' || SINK.has(y) || lab.FWD.has(y)) return 'cex';
      if (isHub(y)) return CODE.get(y) === 'contract' ? 'dex' : 'cex';
      return null;
    };
    if (tA) { const key = t.base + '|' + to; if (!flows.has(key)) flows.set(key, []); const fm = famOf(f); flows.get(key).push([day, a, a, 0n, fm === 'dex' ? a : 0n, fm === 'cex' ? a : 0n]); }
    if (fA) { const key = t.base + '|' + f; if (!flows.has(key)) flows.set(key, []); flows.get(key).push([day, -a, 0n, exc(to) ? a : 0n, 0n, 0n]); }
  }
  I.files++; I.rows += n; if (isV1) I.v1Rows += n; else { I.newTokens++; I.newRows += n; }
  if (n !== t.rows) log(`WARN ${t.base} rows ${n} != summary ${t.rows}`);
  if (I.files % 25 === 0) log(`${I.files}/${TOK.length} files, rows ${I.rows}`);
}
I.combinedSha256 = comb.digest('hex'); I.order = 'ascending base (JS string compare), line `<file>.csv.gz:<sha256hex>\\n`';
out.integrity = I; out.files = files;
log(`integrity ${JSON.stringify(I)}`);

// universe facts (no prices: only symbol presence and file existence)
{
  const U = { tokens: TOK.length, v1: 0, new: 0, byQuartile: {}, newByQuartile: {}, spotAndPerp: 0, spotOnly: 0, perpOnly: 0, none: 0, perpMultNot1: 0, delisted: 0, newDelisted: 0,
    contractLate30: [], selfIssuers: [], slGtSAfterRule: [], born: 0, newBorn: 0, under18m: [] };
  for (const t of TOK) {
    const u = UB.get(t.base); const nv = !V1.has(t.base); if (nv) U.new++; else U.v1++;
    U.byQuartile[u.liqQuartile] = (U.byQuartile[u.liqQuartile] || 0) + 1; if (nv) U.newByQuartile[u.liqQuartile] = (U.newByQuartile[u.liqQuartile] || 0) + 1;
    const sp = u.spot && u.spot.symbol && fs.existsSync(path.join(BIG, 'alt_base', 'spot1d', `${u.spot.symbol}.csv.gz`));
    const pp = u.perp && u.perp[0] && fs.existsSync(path.join(BIG, 'alt_base', 'perp1d', `${u.perp[0].symbol}.csv.gz`));
    if (sp && pp) U.spotAndPerp++; else if (sp) U.spotOnly++; else if (pp) U.perpOnly++; else U.none++;
    for (const q of (u.perp || [])) if (q.mult !== 1) U.perpMultNot1++;
    if (u.delisted) { U.delisted++; if (nv) U.newDelisted++; }
    if (t.born) { U.born++; if (nv) U.newBorn++; }
    const bf = Math.floor(Date.parse(u.binanceFirst + 'T00:00:00Z') / 86400000);
    if (t.firstDay - Math.max(bf, DAY0) > 30) U.contractLate30.push(t.base);
    if (t.selfIssuer) U.selfIssuers.push(t.base); if (t.daysSLgtS_final > 0) U.slGtSAfterRule.push(`${t.base}:${t.daysSLgtS_final}`);
    if (DAYN - t.firstDay + 1 < 548) U.under18m.push(t.base);
  }
  out.universe = U; log(`universe ${JSON.stringify(U)}`);
}

// ---------------- Part 2: feasibility on v1 accumulator records ----------------
// addr_day for accumulator addresses
const AD = new Map(); // addr -> [[day, cumTransfers, cumCounterparties]]
{
  const shards = new Set([...allAcc].map((a) => parseInt(a.slice(2, 5), 16) % 128));
  for (const s of [...shards].sort((a, b) => a - b)) {
    const txt = zlib.gunzipSync(fs.readFileSync(path.join(INP, 'addr_day', `shard_${String(s).padStart(3, '0')}.csv.gz`))).toString('latin1');
    let p = 0;
    while (p < txt.length) { let e = txt.indexOf('\n', p); if (e < 0) e = txt.length; const a = txt.slice(p, p + 42);
      if (allAcc.has(a)) { const c = txt.slice(p, e).split(','); if (!AD.has(a)) AD.set(a, []); AD.get(a).push([+c[1], +c[2], +c[3]]); } p = e + 1; }
  }
  for (const v of AD.values()) v.sort((x, y) => x[0] - y[0]);
}
const adAt = (a, d) => { const v = AD.get(a); if (!v) return [0, 0]; let lo = 0, hi = v.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (v[m][0] <= d) { r = m; lo = m + 1; } else hi = m - 1; } return r < 0 ? [0, 0] : [v[r][1], v[r][2]]; };
const CSm = new Map(); // base -> Map(day -> CS BigInt)
const csAt = (t, d) => { if (!CSm.has(t.base)) { const m = new Map(); for (const l of zlib.gunzipSync(fs.readFileSync(path.join(INP, 'supply', `${t.file}.csv.gz`))).toString().split('\n').slice(1)) { if (!l) continue; const p = l.split(','); m.set(+p[0], BigInt(p[2])); } CSm.set(t.base, m); } return CSm.get(t.base).get(d); };
// per (base, addr) daily cumulative series
const SER = new Map();
const serOf = (base, a) => {
  const k = base + '|' + a; if (SER.has(k)) return SER.get(k);
  const ev = flows.get(k) || []; const days = [], F = [], Mn = [], IN = [], OX = [], DX = [], CX = [];
  let f = 0n, mn = 0n, gi = 0n, ox = 0n, dx = 0n, cx = 0n;
  for (const r of ev) { if (days.length && days[days.length - 1] !== r[0]) { /* close previous day */ } if (!days.length || days[days.length - 1] !== r[0]) { days.push(r[0]); F.push(0n); Mn.push(0n); IN.push(0n); OX.push(0n); DX.push(0n); CX.push(0n); }
    f += r[1]; if (f < mn) mn = f; gi += r[2]; ox += r[3]; dx += r[4]; cx += r[5]; const j = days.length - 1; F[j] = f; Mn[j] = mn; IN[j] = gi; OX[j] = ox; DX[j] = dx; CX[j] = cx; }
  const s = { days, F, Mn, IN, OX, DX, CX }; SER.set(k, s); return s;
};
const at = (s, d) => { let lo = 0, hi = s.days.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (s.days[m] <= d) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
const val = (s, arr, d) => { const j = at(s, d); return j < 0 ? 0n : s[arr][j]; };
const TB = new Map(TOK.map((t) => [t.base, t]));
const labCache = new Map(); const labOf = (t) => { if (!labCache.has(t.base)) labCache.set(t.base, perTok(t)); return labCache.get(t.base); };
const NT_MAX = 1000, NC_MAX = 100, SHARE_CAP = 0.05, PT_X = 0.5, HOLD = 30, RET = 0.8, OUTH = 0.2;
const C = { records: accRows.length, staticFail: 0, capsFail_d: 0, shareFail_d: 0, ptFail_d: 0, passAt_d: 0, holdTooLate: 0, holdRetFail: 0, holdOutFail: 0, holdRulesFail: 0, confirmed: 0, famDex: 0, famCex: 0 };
const surv = new Map(); // W|tier|base|d -> {all:Set(entity), dex:Set, cex:Set}
for (const r of accRows) {
  const [Ws, tier, base, ds, x, ent, NQs] = r; const W = +Ws, d = +ds; const NQ = BigInt(NQs); const t = TB.get(base); const lab = labOf(t);
  const k = KN.get(x);
  if (x === ZERO || x === t.contract || (k && k !== 'fund' && k !== 'public figure / politically connected') || POOL.has(x) || SINK.has(x) || lab.FWD.has(x) || lab.MINTR.has(x) || MULTI.has(x) || CODE.get(x) === 'contract') { C.staticFail++; continue; }
  const s = serOf(base, x);
  const ok = (dd, Lraw, cs) => { const [nt, nc] = adAt(x, dd); if (nt > NT_MAX || nc > NC_MAX) return 'caps'; if (cs == null || cs <= 0n || Number(Lraw) / Number(cs) > SHARE_CAP) return 'share';
    const gi = val(s, 'IN', dd), ox = val(s, 'OX', dd); if (gi > 0n && Number(ox) >= PT_X * Number(gi)) return 'pt'; return ''; };
  const why = ok(d, BigInt(r[9]), BigInt(r[10]));
  if (why === 'caps') { C.capsFail_d++; continue; } if (why === 'share') { C.shareFail_d++; continue; } if (why === 'pt') { C.ptFail_d++; continue; }
  C.passAt_d++;
  const c = d + HOLD; if (c > DAYN) { C.holdTooLate++; continue; }
  const F0 = val(s, 'F', d - W); let retOk = true;
  for (let tt = d + 1; tt <= c; tt++) { if (Number(val(s, 'F', tt) - F0) < RET * Number(NQ)) { retOk = false; break; } }
  if (!retOk) { C.holdRetFail++; continue; }
  if (Number(val(s, 'OX', c) - val(s, 'OX', d)) > OUTH * Number(NQ)) { C.holdOutFail++; continue; }
  const j = at(s, c); const Lc = j < 0 ? 0n : s.F[j] - s.Mn[j];
  if (ok(c, Lc, csAt(t, c))) { C.holdRulesFail++; continue; }
  C.confirmed++;
  const dx = Number(val(s, 'DX', d) - val(s, 'DX', d - W)), cx = Number(val(s, 'CX', d) - val(s, 'CX', d - W));
  const fam = dx + cx > 0 && dx >= 0.5 * (dx + cx) ? 'dex' : 'cex'; if (fam === 'dex') C.famDex++; else C.famCex++;
  const kk = `${W}|${tier}|${base}|${d}`; if (!surv.has(kk)) surv.set(kk, { all: new Set(), dex: new Set(), cex: new Set() });
  const o = surv.get(kk); o.all.add(ent); o[fam].add(ent);
}
out.feasibility.records = C;
log(`records ${JSON.stringify(C)}`);
// v1 test signal days -> approximate strict events (gap <= 30 episodes, 90-day cooldown, entry c+1 <= 20698)
{
  const sig = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'out', 'signals_A.csv.gz'))).toString().split('\n').slice(1).filter(Boolean)
    .map((l) => l.split(',', 4)).filter((c) => c[0] === 'test');
  const byV = new Map(); for (const c of sig) { if (!byV.has(c[1])) byV.set(c[1], []); byV.get(c[1]).push([c[2], +c[3]]); }
  const res = {};
  for (const [id, list] of [...byV].sort()) {
    const W = +id.slice(1, 3), tier = id[4], M = +id[7];
    const fam = {};
    for (const F of ['all', 'dex', 'cex']) {
      const days = new Map();
      for (const [b, d] of list) { const o = surv.get(`${W}|${tier}|${b}|${d}`); if (o && o[F].size >= M) { if (!days.has(b)) days.set(b, []); days.get(b).push(d + HOLD); } }
      let ev = 0, evFull = 0; const toks = new Set(), toksNew = new Set();
      for (const [b, ds] of days) { ds.sort((a, c) => a - c); let prev = null, lastEv = null;
        for (const c of ds) { const startEp = prev === null || c - prev > 30; prev = c; if (!startEp) continue; if (lastEv !== null && c - lastEv <= 89) continue; lastEv = c; ev++; if (c + 1 <= 20698) { evFull++; toks.add(b); } } }
      fam[F] = { v1SigDays: list.length, strictSigDays: [...days.values()].reduce((s, a) => s + a.length, 0), events: ev, eventsWithFull90: evFull, tokens: toks.size };
    }
    res[id] = fam;
  }
  out.feasibility.v1TestVariants = res;
  log(`variants ${JSON.stringify(res)}`);
}
out.feasibility.params = { NT_MAX, NC_MAX, SHARE_CAP, PT_X, HOLD, RET, OUTH, note: 'v1 tokens only; v1 entity linking (no shared-funder linking); per-token pass-through only (no cross-token); AGG/EXF and evaluability taken from v1 signal days' };
out.run_time = new Date().toISOString();
fs.writeFileSync(OUTF, JSON.stringify(out, null, 1));
log(`written ${OUTF}`);
