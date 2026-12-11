#!/usr/bin/env node
// v2 causal INPUTS for a strict "real whales" re-test. Local files only (no network). No prices, no returns, no outcomes,
// no signals are computed here.
//
// Reads : exports/big/whale_accum/{universe.json, fetch_state.json, logs/*.csv.gz}
//         labels folder (default exports/big/whale_accum2/labels, written by classify_addresses2.js)
// Writes: exports/big/whale_accum2/inputs/
//   supply/<file>.csv.gz        per token, per UTC day: S_d, CS_d, SL_d (rules of PREREGISTRATION_WHALE_ACCUM.md 1.5)
//   first_funder/<file>.csv.gz  per token, per receiving address: its first inflow of that token (source, day, amount)
//   ex_flows/<file>.csv.gz      per token, per address, per day with an exchange-class transfer: cumulative raw amounts
//                               received from / sent to known exchanges, candidate sinks, forwarders (up to that day)
//   addr_day/shard_XXX.csv.gz   per address, per day with any transfer (all tokens together): cumulative transfers,
//                               distinct counterparties, tokens, exchange-class in/out counts and supply-share sums
//   candidates.csv.gz           per token: addresses whose lower-bound balance reached >= P_CAND of the circulating proxy
//   edges_candidates.csv.gz     every transfer (any token) whose both ends are candidate addresses (for linking)
//   summary.json
// Usage: node --max-old-space-size=40000 build_inputs2.js [--labels=DIR] [--only=BASE,BASE] [--out=DIR] [--p-cand=0.0005]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const BIG = path.join(ROOT, 'exports', 'big');
const WA = path.join(BIG, 'whale_accum');
const OUT2 = path.join(BIG, 'whale_accum2');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const LBL = arg('labels', path.join(OUT2, 'labels'));
const OUTD = arg('out', path.join(OUT2, 'inputs'));
const ONLY = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const P_CAND = +arg('p-cand', 0.0005);
const NSH = 128;
for (const d of ['supply', 'first_funder', 'ex_flows', 'addr_day', 'tmp']) fs.mkdirSync(path.join(OUTD, d), { recursive: true });
const LOGF = path.join(OUTD, 'build_inputs2.log');
const log = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(LOGF, l + '\n'); };

const ZERO = '0x0000000000000000000000000000000000000000';
const DEAD = '0x000000000000000000000000000000000000dead';
const ONE = '0x0000000000000000000000000000000000000001';
const DAY0 = 18993, DAYN = 20787, ND = DAYN - DAY0 + 1; // 2022-01-01 .. 2026-11-30 (UTC day index = floor(ts/86400))
const BORN_TS = 1641081600; // first row on/after 2022-01-02 => token born in window (as in v1 plan 1.2)

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const uni = readJson(path.join(WA, 'universe.json'));
const fst = readJson(path.join(WA, 'fetch_state.json'));
const uniBy = new Map(uni.tokens.filter((t) => t.contract).map((t) => [t.contract, t]));
const TOK = Object.values(fst.tokens).filter((s) => s.status === 'done' && uniBy.get(s.contract) && uniBy.get(s.contract).include && (!ONLY || ONLY.has(s.base)))
  .map((s) => ({ base: s.base, contract: s.contract, file: s.file, rows: s.count, u: uniBy.get(s.contract) }))
  .sort((a, b) => (a.base < b.base ? -1 : a.base > b.base ? 1 : 0));
const TOKEN_CONTRACTS = new Set(uni.tokens.filter((t) => t.contract).map((t) => t.contract));

// ---------- labels ----------
const known = readJson(path.join(LBL, 'known_addresses.json')).addresses;
const KNOWN = new Map(Object.entries(known).filter(([, k]) => k.verified).map(([a, k]) => [a.toLowerCase(), k.category]));
const EXK = new Set([...KNOWN].filter(([, c]) => c === 'exchange').map(([a]) => a));
const POOL = new Set(); for (const arr of Object.values(readJson(path.join(LBL, 'lp_pools.json')))) for (const p of arr) POOL.add(p.pool.toLowerCase());
const SINK = new Set();
{
  const fl = zlib.gunzipSync(fs.readFileSync(path.join(LBL, 'address_flags.csv.gz'))).toString('latin1').split('\n');
  const h = fl[0].split(','); const iS = h.indexOf('candidate_exchange_sink');
  for (let i = 1; i < fl.length; i++) { const p = fl[i].split(','); if (p[iS] === '1') SINK.add(p[0]); }
}
function perTokenLabels(t) {
  const f = path.join(LBL, 'per_token', `${t.file}.json.gz`);
  const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
  return new Set([...(o.forwardersToKnownExchange || []), ...(o.forwardersToCandidateSink || [])]);
}
// infrastructure never used as a linking candidate (static labels; see DATA_NOTES2.md)
const INFRA_CATS = new Set(['exchange', 'dex', 'bridge', 'burn']);
function infraReason(a) {
  if (a === ZERO || a === DEAD || a === ONE) return 'burn_or_zero';
  if (TOKEN_CONTRACTS.has(a)) return 'token_contract';
  const c = KNOWN.get(a); if (c && INFRA_CATS.has(c)) return 'known_' + c;
  if (POOL.has(a)) return 'lp_pool';
  if (SINK.has(a)) return 'candidate_exchange_sink';
  return '';
}

// ---------- address interning ----------
const idMaps = Array.from({ length: 256 }, () => new Map());
const addrOf = [];
function idOf(a) { const m = idMaps[parseInt(a.slice(2, 4), 16)]; let i = m.get(a); if (i === undefined) { i = addrOf.length; addrOf.push(a); m.set(a, i); } return i; }
const shardOf = (a) => parseInt(a.slice(2, 5), 16) % NSH;

// ---------- row iteration ----------
function* rowsOf(t) {
  const buf = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'logs', `${t.file}.csv.gz`)));
  let p = buf.indexOf(10) + 1;
  while (p < buf.length) {
    let e = buf.indexOf(10, p); if (e < 0) e = buf.length;
    const l = buf.latin1Slice(p, e); p = e + 1; if (!l) continue;
    yield l.split(',');
  }
}

// ---------- pass A: supply proxy and lower-bound balance consistency ----------
function supplyPass(t, selfIssuer) {
  const src = new Set([ZERO]); if (selfIssuer) src.add(t.contract);
  const F = new Map(), Mn = new Map();
  const dm = new Array(ND).fill(0n);
  const SLd = new Array(ND).fill(null), Ldead = new Array(ND).fill(null), Lone = new Array(ND).fill(null);
  let SL = 0n, firstTs = null, curDay = null;
  const L = (a) => (F.get(a) || 0n) - (Mn.get(a) || 0n);
  const upd = (a, delta) => { const old = L(a); const f = (F.get(a) || 0n) + delta; F.set(a, f); if (f < (Mn.get(a) || 0n)) Mn.set(a, f); SL += L(a) - old; };
  const close = (d) => { const i = d - DAY0; SLd[i] = SL; Ldead[i] = L(DEAD); Lone[i] = L(ONE); };
  for (const c of rowsOf(t)) {
    const ts = +c[1]; if (firstTs == null) firstTs = ts;
    const day = Math.floor(ts / 86400);
    if (curDay != null && day !== curDay) close(curDay);
    curDay = day;
    const from = c[4], to = c[5], am = c[6];
    if (from === to || am === '0') continue;
    const a = BigInt(am);
    if (src.has(from)) dm[day - DAY0] += a; else upd(from, -a);
    if (src.has(to)) dm[day - DAY0] -= a; else upd(to, a);
  }
  if (curDay != null) close(curDay);
  const firstDay = Math.max(DAY0, Math.floor(firstTs / 86400));
  const born = firstTs >= BORN_TS;
  const S = new Array(ND).fill(null), CS = new Array(ND).fill(null);
  if (born) { let s = 0n; for (let i = 0; i < ND; i++) { s += dm[i]; if (i >= firstDay - DAY0) S[i] = s; } }
  else { const ts0 = BigInt(t.u.chain_check.totalSupplyRaw); let after = 0n; for (let i = ND - 1; i >= 0; i--) { if (i >= firstDay - DAY0) S[i] = ts0 - after; after += dm[i]; } }
  let viol = 0, sl = 0n, ld = 0n, lo = 0n;
  for (let i = firstDay - DAY0; i < ND; i++) {
    if (SLd[i] != null) { sl = SLd[i]; ld = Ldead[i]; lo = Lone[i]; }
    SLd[i] = sl; CS[i] = S[i] - ld - lo;
    if (sl > S[i]) viol++;
  }
  return { S, CS, SL: SLd, viol, firstDay, born, selfIssuer };
}

// ---------- pass B: per token inputs + global records ----------
const REC = 20; // u32 subj, u32 cp, u16 dayOff, u16 tok, u8 flags, 3 pad, f32 share
const shardFiles = Array.from({ length: NSH }, (_, i) => path.join(OUTD, 'tmp', `rec_${String(i).padStart(3, '0')}.bin`));
const ZID = idOf(ZERO);
const candByTok = new Map(); // base -> Map(addr -> first qualifying day)
const summary = { built: null, params: { P_CAND, NSH, DAY0, DAYN }, tokens: [] };

function exCls(a, FWD) { return EXK.has(a) ? 1 : SINK.has(a) ? 2 : FWD.has(a) ? 3 : 0; } // 1 known exchange, 2 candidate sink, 3 forwarder
function funderCls(a, src, FWD) {
  if (src.has(a)) return 'mint';
  const k = KNOWN.get(a); if (k) return k.replace(/[^a-z]+/gi, '_');
  if (POOL.has(a)) return 'lp_pool';
  if (SINK.has(a)) return 'candidate_exchange_sink';
  if (FWD.has(a)) return 'forwarder';
  return '';
}

function mainPass(t, ti, sp) {
  const FWD = perTokenLabels(t);
  const src = new Set([ZERO]); if (sp.selfIssuer) src.add(t.contract);
  // suffix minimum of positive CS (candidate rule: superset of the exact run-minimum rule of v1 plan 2.4)
  const suf = new Array(ND).fill(Infinity);
  { let m = Infinity; for (let i = ND - 1; i >= 0; i--) { const c = sp.CS[i]; if (c != null && c > 0n && Number(c) < m) m = Number(c); suf[i] = m; } }
  const F = new Map(), Mn = new Map();
  const L = (a) => (F.get(a) || 0n) - (Mn.get(a) || 0n);
  const upd = (a, delta) => { const f = (F.get(a) || 0n) + delta; F.set(a, f); if (f < (Mn.get(a) || 0n)) Mn.set(a, f); };
  const EX = new Map(); // addr -> [inK, inS, inF, outK, outS, outF] BigInt cumulative
  const exTouched = new Set(), touched = new Set();
  const firstIn = new Map();
  const cand = new Map();
  const exRows = ['address,day,cum_in_exchange,cum_in_sink,cum_in_forwarder,cum_out_exchange,cum_out_sink,cum_out_forwarder'];
  const ffRows = ['address,first_in_day,block,logIndex,tx,funder,amount_raw,funder_class'];
  let recBuf = Buffer.allocUnsafe(Math.max(1024, (t.rows + 10) * 2 * REC)); let nrec = 0;
  let curDay = null, nValid = 0, nRows = 0;
  const closeDay = (d) => {
    const i = d - DAY0;
    for (const a of exTouched) { const e = EX.get(a); exRows.push(`${a},${d},${e[0]},${e[1]},${e[2]},${e[3]},${e[4]},${e[5]}`); }
    exTouched.clear();
    const thr = suf[i];
    if (thr !== Infinity) for (const a of touched) { if (cand.has(a)) continue; const l = L(a); if (l > 0n && Number(l) >= P_CAND * thr) cand.set(a, d); }
    touched.clear();
  };
  const putRec = (subj, cp, dOff, flags, share) => {
    const o = nrec * REC; recBuf.writeUInt32LE(subj, o); recBuf.writeUInt32LE(cp, o + 4); recBuf.writeUInt16LE(dOff, o + 8); recBuf.writeUInt16LE(ti, o + 10);
    recBuf.writeUInt8(flags, o + 12); recBuf.writeFloatLE(share, o + 16); nrec++;
  };
  for (const c of rowsOf(t)) {
    nRows++;
    const ts = +c[1]; const day = Math.floor(ts / 86400);
    if (curDay != null && day !== curDay) closeDay(curDay);
    curDay = day;
    const from = c[4], to = c[5], am = c[6];
    if (from === to || am === '0') continue;
    nValid++;
    const a = BigInt(am);
    const dOff = day - DAY0;
    const csd = sp.CS[dOff]; const share = csd != null && csd > 0n ? Number(am) / Number(csd) : 0;
    const cf = exCls(from, FWD), ct = exCls(to, FWD);
    // balances (mint sources untracked)
    if (!src.has(from)) { upd(from, -a); touched.add(from); }
    if (!src.has(to)) { upd(to, a); touched.add(to); }
    // first funder
    if (!src.has(to) && !firstIn.has(to)) { firstIn.set(to, 1); ffRows.push(`${to},${day},${c[0]},${c[2]},${c[3]},${from},${am},${funderCls(from, src, FWD)}`); }
    // exchange-class flows (per token, raw units)
    if (cf) { let e = EX.get(to); if (!e) { e = [0n, 0n, 0n, 0n, 0n, 0n]; EX.set(to, e); } e[cf - 1] += a; exTouched.add(to); }
    if (ct) { let e = EX.get(from); if (!e) { e = [0n, 0n, 0n, 0n, 0n, 0n]; EX.set(from, e); } e[2 + ct] += a; exTouched.add(from); }
    // global records: flags bit0 = subject received; bits1-2 = class of counterparty (0 none, 1 exchange, 2 sink, 3 forwarder)
    const fid = idOf(from), tid = idOf(to);
    if (fid !== ZID) putRec(fid, tid, dOff, (ct << 1), ct ? share : 0);
    if (tid !== ZID) putRec(tid, fid, dOff, 1 | (cf << 1), cf ? share : 0);
  }
  if (curDay != null) closeDay(curDay);
  // candidates: never the zero/burn addresses or the token's own contract
  for (const a of [ZERO, DEAD, ONE, t.contract]) cand.delete(a);
  candByTok.set(t.base, cand);
  // write per-token files
  fs.writeFileSync(path.join(OUTD, 'ex_flows', `${t.file}.csv.gz`), zlib.gzipSync(exRows.join('\n') + '\n'));
  fs.writeFileSync(path.join(OUTD, 'first_funder', `${t.file}.csv.gz`), zlib.gzipSync(ffRows.join('\n') + '\n'));
  const sRows = ['day,S_raw,CS_raw,SL_raw,SL_gt_S'];
  for (let i = sp.firstDay - DAY0; i < ND; i++) sRows.push(`${DAY0 + i},${sp.S[i]},${sp.CS[i]},${sp.SL[i]},${sp.SL[i] > sp.S[i] ? 1 : 0}`);
  fs.writeFileSync(path.join(OUTD, 'supply', `${t.file}.csv.gz`), zlib.gzipSync(sRows.join('\n') + '\n'));
  // append global records to address shards
  const parts = Array.from({ length: NSH }, () => []);
  for (let r = 0; r < nrec; r++) { const subj = recBuf.readUInt32LE(r * REC); parts[shardOf(addrOf[subj])].push(r); }
  for (let s = 0; s < NSH; s++) {
    const idx = parts[s]; if (!idx.length) continue;
    const b = Buffer.allocUnsafe(idx.length * REC); idx.forEach((r, j) => recBuf.copy(b, j * REC, r * REC, r * REC + REC));
    fs.appendFileSync(shardFiles[s], b);
  }
  recBuf = null;
  return { rows: nRows, validRows: nValid, addressesWithInflow: firstIn.size, exFlowRows: exRows.length - 1, candidates: cand.size, records: nrec };
}

// ---------- shard pass: per address per day, all tokens ----------
function shardPass(s) {
  const f = shardFiles[s]; if (!fs.existsSync(f)) return 0;
  const buf = fs.readFileSync(f); const n = buf.length / REC;
  if (n >= 2 ** 25) throw new Error(`shard ${s} has ${n} records (> 2^25)`);
  const keys = new BigUint64Array(n);
  for (let i = 0; i < n; i++) { const o = i * REC; keys[i] = (BigInt(buf.readUInt32LE(o)) << 36n) | (BigInt(buf.readUInt16LE(o + 8)) << 25n) | BigInt(i); }
  keys.sort();
  const out = ['address,day,cum_transfers,cum_counterparties,cum_tokens,cum_in_exchange_n,cum_in_sink_n,cum_in_forwarder_n,cum_out_exchange_n,cum_out_sink_n,cum_out_forwarder_n,cum_tokens_in_from_exclass,cum_tokens_out_to_exclass,cum_in_exclass_supply_share,cum_out_exclass_supply_share'];
  const chunks = []; let rowsOut = 0;
  let cur = -1, curD = -1, cps = null, toks = null, tin = null, tout = null, cnt = null;
  const emit = () => { out.push(`${addrOf[cur]},${DAY0 + curD},${cnt[0]},${cps.size},${toks.size},${cnt[1]},${cnt[2]},${cnt[3]},${cnt[4]},${cnt[5]},${cnt[6]},${tin.size},${tout.size},${+cnt[7].toPrecision(6)},${+cnt[8].toPrecision(6)}`); rowsOut++;
    if (out.length > 200000) { chunks.push(zlib.gzipSync(out.join('\n') + '\n')); out.length = 0; } };
  for (let k = 0; k < n; k++) {
    const key = keys[k]; const i = Number(key & 0x1ffffffn); const o = i * REC;
    const subj = buf.readUInt32LE(o), cp = buf.readUInt32LE(o + 4), dOff = buf.readUInt16LE(o + 8), tk = buf.readUInt16LE(o + 10), fl = buf.readUInt8(o + 12), sh = buf.readFloatLE(o + 16);
    if (subj !== cur) { if (cur >= 0) emit(); cur = subj; curD = dOff; cps = new Set(); toks = new Set(); tin = new Set(); tout = new Set(); cnt = [0, 0, 0, 0, 0, 0, 0, 0, 0]; }
    else if (dOff !== curD) { emit(); curD = dOff; }
    cnt[0]++; if (cp !== ZID) cps.add(cp); toks.add(tk);
    const cls = (fl >> 1) & 3;
    if (cls) { if (fl & 1) { cnt[cls]++; cnt[7] += sh; tin.add(tk); } else { cnt[3 + cls]++; cnt[8] += sh; tout.add(tk); } }
  }
  if (cur >= 0) emit();
  if (out.length) chunks.push(zlib.gzipSync(out.join('\n') + '\n'));
  fs.writeFileSync(path.join(OUTD, 'addr_day', `shard_${String(s).padStart(3, '0')}.csv.gz`), Buffer.concat(chunks));
  return rowsOut;
}

(async () => {
  const t0 = Date.now();
  log(`build_inputs2 start: ${TOK.length} tokens, labels ${LBL}, P_CAND ${P_CAND}`);
  for (const f of shardFiles) fs.rmSync(f, { force: true });
  for (let ti = 0; ti < TOK.length; ti++) {
    const t = TOK[ti];
    let sp = supplyPass(t, false);
    let selfIssuer = false, violZeroOnly = sp.viol;
    if (sp.viol > 0) { sp = supplyPass(t, true); selfIssuer = true; }
    const r = mainPass(t, ti, sp);
    summary.tokens.push({ base: t.base, contract: t.contract, file: t.file, tokIdx: ti, born: sp.born, firstDay: sp.firstDay, selfIssuer, daysSLgtS_zeroOnly: violZeroOnly,
      daysSLgtS_final: sp.viol, ...r });
    log(`${t.base} (${ti + 1}/${TOK.length}): rows ${r.rows}, valid ${r.validRows}, candidates ${r.candidates}, exflow rows ${r.exFlowRows}, self-issuer ${selfIssuer} (SL>S days ${violZeroOnly} -> ${sp.viol}), addresses so far ${addrOf.length}, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  }
  // candidates (union over tokens) and edges between them
  const cRows = ['token,address,first_qualify_day,infra_reason'];
  const C = new Set(); const infraCount = {};
  for (const t of TOK) for (const [a, d] of candByTok.get(t.base)) {
    const why = infraReason(a); cRows.push(`${t.base},${a},${d},${why}`);
    if (why) infraCount[why] = (infraCount[why] || 0) + 1; else C.add(a);
  }
  fs.writeFileSync(path.join(OUTD, 'candidates.csv.gz'), zlib.gzipSync(cRows.join('\n') + '\n'));
  log(`candidates: ${cRows.length - 1} (token, address) pairs, ${C.size} distinct non-infrastructure addresses; infrastructure dropped ${JSON.stringify(infraCount)}`);
  const eRows = ['token,day,block,logIndex,tx,from,to,amount_raw,share_of_CS_d'];
  let nEdges = 0; const eChunks = [];
  for (const t of TOK) {
    const st = summary.tokens.find((x) => x.base === t.base);
    const sup = zlib.gunzipSync(fs.readFileSync(path.join(OUTD, 'supply', `${t.file}.csv.gz`))).toString().split('\n').slice(1).filter(Boolean);
    const CSd = new Map(sup.map((l) => { const p = l.split(','); return [+p[0], p[2]]; }));
    let ne = 0;
    for (const c of rowsOf(t)) {
      const from = c[4], to = c[5], am = c[6];
      if (from === to || am === '0' || !C.has(from) || !C.has(to)) continue;
      const day = Math.floor(+c[1] / 86400); const cs = CSd.get(day);
      eRows.push(`${t.base},${day},${c[0]},${c[2]},${c[3]},${from},${to},${am},${cs && BigInt(cs) > 0n ? +(Number(am) / Number(cs)).toPrecision(6) : ''}`); ne++;
      if (eRows.length > 200000) { eChunks.push(zlib.gzipSync(eRows.join('\n') + '\n')); eRows.length = 0; }
    }
    st.edgesBetweenCandidates = ne; nEdges += ne;
  }
  if (eRows.length) eChunks.push(zlib.gzipSync(eRows.join('\n') + '\n'));
  fs.writeFileSync(path.join(OUTD, 'edges_candidates.csv.gz'), Buffer.concat(eChunks));
  log(`edges between candidates: ${nEdges}`);
  // per address per day, all tokens
  let nAD = 0;
  for (let s = 0; s < NSH; s++) { nAD += shardPass(s); if (s % 16 === 15) log(`addr_day shards ${s + 1}/${NSH}, rows ${nAD}`); }
  for (const f of shardFiles) fs.rmSync(f, { force: true });
  summary.built = new Date().toISOString();
  Object.assign(summary, { tokensN: TOK.length, distinctAddresses: addrOf.length, candidatePairs: cRows.length - 1, candidateAddressesNonInfra: C.size,
    infraDropped: infraCount, edgesBetweenCandidates: nEdges, addrDayRows: nAD, labelsDir: path.relative(ROOT, LBL), minutes: +((Date.now() - t0) / 60000).toFixed(1) });
  fs.writeFileSync(path.join(OUTD, 'summary.json'), JSON.stringify(summary, null, 1));
  log(`done in ${summary.minutes} min: ${JSON.stringify({ ...summary, tokens: undefined })}`);
})().catch((e) => { log('FATAL ' + (e.stack || e.message)); process.exit(1); });
