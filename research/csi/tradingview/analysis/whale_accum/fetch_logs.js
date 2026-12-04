#!/usr/bin/env node
// Step 2: all ERC-20 Transfer logs of every included token (universe.json) on Ethereum mainnet,
// 2022-01-01 00:00 UTC (or contract creation, whichever is later) .. 2026-11-30 23:59:59 UTC.
// Public keyless JSON-RPC only (Tenderly public gateway, Polkachu, MEV Blocker). Information only, no keys, no orders.
// Resumable: state in exports/big/whale_accum/fetch_state.json; per-token rows are appended to logs/<BASE>__<contract>.csv
// and the file is truncated to the last saved byte length on restart; finished tokens are gzipped to .csv.gz.
// Usage: node fetch_logs.js [--hours=6 | --until=ISO] [--eps=polkachu,mevblocker] [--group-big=40] [--group-small=20]
//        [--max-transfers=3000000] [--only=BASE,BASE] [--verify-only]
// Tokens are fetched in groups: one eth_getLogs call carries the addresses of all tokens in the group, rows are split by
// token address into per-token files (fewer calls for public endpoints that scan by block range).
// Columns: block,ts,logIndex,tx,from,to,amount   (amount = raw integer, not divided by decimals; ts = unix seconds UTC)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { pipeline } = require('node:stream/promises');
const L = require('./lib');

const OUT = L.OUT;
const LOGDIR = path.join(OUT, 'logs');
fs.mkdirSync(LOGDIR, { recursive: true });
const STATE = path.join(OUT, 'fetch_state.json');
const BTMAP = path.join(OUT, 'blocktime_map.json');
const log = L.mkLogger(path.join(OUT, 'fetch_logs.log'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const HOURS = +arg('hours', 6);
const EPS = arg('eps', 'blockpi,polkachu,mevblocker').split(','); // tenderly,tenderly2 also possible (1 GB/day egress cap)
// group size, budget (projected remaining transfers per group) and rate (logs/s, for the deadline check) are per endpoint in lib.js
const FINISH_ONLY = process.argv.includes('--finish-only');
const DEFER = +arg('defer', 1500000); // tokens projected above this many transfers are fetched last
const MAX_TRANSFERS = +arg('max-transfers', 3000000);
const ONLY = arg('only', '') ? new Set(arg('only', '').split(',')) : null;
const DEADLINE = arg('until', '') ? Date.parse(arg('until', '')) : Date.now() + HOURS * 3600e3;
const MAP_STEP = 50000; // one header every 50,000 blocks (~7 days); used only when a log has no blockTimestamp
const SAMPLE_N = 8, SAMPLE_SPAN = 20000;

const state = L.readJson(STATE, { created: new Date().toISOString(), runs: [], tokens: {} });
let dirty = false;
function save() { L.writeJson(STATE, state); dirty = false; }

// ---------- block <-> time ----------
async function setupWindow() {
  if (state.window) return;
  log('locating window blocks (binary search over block timestamps)');
  const startBlock = await L.firstBlockAtOrAfter(L.WINDOW_START_TS);
  const endBlock = (await L.firstBlockAtOrAfter(L.WINDOW_END_TS)) - 1;
  state.window = { startBlock, endBlock, startTs: await L.blockTs(startBlock), endTs: await L.blockTs(endBlock),
    note: 'startBlock = first block with timestamp >= 2022-01-01T00:00:00Z; endBlock = last block with timestamp < 2026-12-01T00:00:00Z' };
  save();
  log(`window blocks ${startBlock} .. ${endBlock}`);
}
let btmap = null;
async function setupBlockMap() {
  btmap = L.readJson(BTMAP, null);
  if (btmap && btmap.done) return;
  const { startBlock, endBlock } = state.window;
  btmap = btmap || { step: MAP_STEP, points: {} };
  const want = []; for (let b = startBlock; b < endBlock; b += MAP_STEP) want.push(b); want.push(endBlock);
  // extra points around the Merge (block 15537394, 2022-09-15): block time changed from ~13-15 s to exactly 12 s slots
  for (const b of [15537393, 15537394]) if (b > startBlock && b < endBlock) want.push(b);
  let n = 0;
  for (const b of want) {
    if (btmap.points[b] != null) continue;
    btmap.points[b] = await L.blockTs(b); n++;
    if (n % 50 === 0) { L.writeJson(BTMAP, btmap, false); log(`block-time map ${Object.keys(btmap.points).length}/${want.length}`); }
  }
  // measure interpolation error on random blocks
  const errs = [];
  for (let i = 0; i < 200; i++) {
    const b = startBlock + Math.floor(Math.random() * (endBlock - startBlock));
    const t = await L.blockTs(b); errs.push(Math.abs(interp(b) - t));
  }
  errs.sort((a, b) => a - b);
  btmap.check = { randomBlocks: errs.length, maxAbsErrorSec: errs[errs.length - 1], medianAbsErrorSec: errs[Math.floor(errs.length / 2)],
    p95AbsErrorSec: errs[Math.floor(errs.length * 0.95)], checked_at: new Date().toISOString() };
  btmap.done = true;
  L.writeJson(BTMAP, btmap, false);
  log(`block-time map done: ${Object.keys(btmap.points).length} points, interpolation error on 200 random blocks max ${btmap.check.maxAbsErrorSec}s median ${btmap.check.medianAbsErrorSec}s`);
}
let mapKeys = null;
function interp(b) {
  if (!mapKeys) mapKeys = Object.keys(btmap.points).map(Number).sort((x, y) => x - y);
  let lo = 0, hi = mapKeys.length - 1;
  if (b <= mapKeys[0]) return btmap.points[mapKeys[0]];
  if (b >= mapKeys[hi]) return btmap.points[mapKeys[hi]];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (mapKeys[m] <= b) lo = m; else hi = m; }
  const b0 = mapKeys[lo], b1 = mapKeys[hi], t0 = btmap.points[b0], t1 = btmap.points[b1];
  return Math.round(t0 + ((t1 - t0) * (b - b0)) / (b1 - b0));
}

// ---------- getLogs with adaptive splitting (one or many token addresses per call) ----------
function parseSuggested(msg) {
  const m = String(msg).match(/\[(0x[0-9a-f]+),\s*(0x[0-9a-f]+)\]/i);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16)] : null;
}
async function getLogsAdaptive(worker, addrs, a, b) {
  // returns { logs, b } where b may be smaller than requested (caller continues from b+1)
  let tries = 0, shrunk = false;
  for (;;) {
    if (Date.now() > DEADLINE) throw Object.assign(new Error('deadline'), { kind: 'deadline' });
    const ep = worker.ep;
    if (b - a + 1 > ep.maxRange) b = a + ep.maxRange - 1;
    try {
      const logs = await L.rpcOnce(ep, 'eth_getLogs', [{ address: addrs.length === 1 ? addrs[0] : addrs, topics: [L.TRANSFER_TOPIC], fromBlock: L.hex(a), toBlock: L.hex(b) }], 90000);
      if (ep.baseGap == null) ep.baseGap = ep.minGapMs;
      if (ep.minGapMs > ep.baseGap) ep.minGapMs = Math.max(ep.baseGap, Math.floor(ep.minGapMs * 0.9)); // relax after a rate limit
      return { logs, b, shrunk };
    } catch (e) {
      const timedOut = /timed out|timeout|aborted/i.test(e.message);
      if (e.kind === 'toomany' || e.kind === 'range' || (timedOut && b > a)) {
        const s = parseSuggested(e.message);
        if (s && s[0] === a && s[1] >= a && s[1] < b) { b = s[1]; shrunk = true; continue; }
        if (b > a) { b = a + Math.floor((b - a) / 2); shrunk = true; if (timedOut) tries++; if (tries < 30) continue; }
        if (!timedOut) throw new Error(`cannot split single block ${a}: ${e.message.slice(0, 160)}`);
      }
      tries++;
      if (e.kind === 'rate') { if (ep.baseGap == null) ep.baseGap = ep.minGapMs; ep.minGapMs = Math.min(5000, Math.round(ep.minGapMs * 1.5)); ep.rateHits = (ep.rateHits || 0) + 1; await L.sleep(3000 * Math.min(tries, 10)); }
      else await L.sleep(3000 * Math.min(tries, 10));
      if (tries >= 30) throw e;
    }
  }
}

function decode(l) {
  if (l.removed) return null;
  const tp = l.topics || [];
  let from, to, amt;
  if (tp.length === 3 && l.data && l.data.length === 66) { from = '0x' + tp[1].slice(26); to = '0x' + tp[2].slice(26); amt = l.data; }
  else if (tp.length === 1 && l.data && l.data.length === 2 + 192) { from = '0x' + l.data.slice(26, 66); to = '0x' + l.data.slice(90, 130); amt = '0x' + l.data.slice(130, 194); }
  else return null;
  return { from: from.toLowerCase(), to: to.toLowerCase(), amt: BigInt(amt).toString() };
}

// projected transfers per token from SAMPLE_N windows of SAMPLE_SPAN blocks spread over the window (all group addresses at once)
async function estimate(worker, toks) {
  const { startBlock, endBlock } = state.window;
  const total = endBlock - startBlock + 1;
  const cnt = new Map(toks.map((t) => [t.contract, 0]));
  for (let i = 0; i < SAMPLE_N; i++) {
    let a = startBlock + Math.floor(((i + 0.5) * total) / SAMPLE_N) - SAMPLE_SPAN / 2;
    const end = a + SAMPLE_SPAN - 1;
    while (a <= end) {
      const r = await getLogsAdaptive(worker, toks.map((t) => t.contract), a, end);
      for (const l of r.logs) { const k = l.address.toLowerCase(); if (cnt.has(k)) cnt.set(k, cnt.get(k) + 1); }
      a = r.b + 1;
    }
  }
  for (const t of toks) {
    const n = cnt.get(t.contract);
    state.tokens[t.contract].estimate = { sampleLogs: n, sampleBlocks: SAMPLE_N * SAMPLE_SPAN, projected: Math.round((n / (SAMPLE_N * SAMPLE_SPAN)) * total) };
  }
}

async function gz(src, dst) { await pipeline(fs.createReadStream(src), zlib.createGzip({ level: 6 }), fs.createWriteStream(dst + '.tmp')); fs.renameSync(dst + '.tmp', dst); }
const HEADER = 'block,ts,logIndex,tx,from,to,amount\n';

// one group = tokens that share the same next block; fetched together with an address list
async function fetchGroup(worker, group) {
  const { startBlock, endBlock } = state.window;
  const tag = `[w${worker.id} ${worker.ep.name}]`;
  const fresh = group.filter((t) => state.tokens[t.contract].next == null);
  if (fresh.length) {
    const need = fresh.filter((t) => !state.tokens[t.contract].estimate);
    if (need.length) await estimate(worker, need);
    for (const t of fresh) {
      const st = state.tokens[t.contract];
      if (st.estimate.projected > MAX_TRANSFERS * 1.2) {
        st.status = 'skipped_heavy'; st.reason = `projected ${st.estimate.projected} transfers in window from ${SAMPLE_N} samples of ${SAMPLE_SPAN} blocks (> ${MAX_TRANSFERS})`;
        st.finished_at = new Date().toISOString(); log(`${tag} ${t.base} SKIP heavy: ${st.reason}`); continue;
      }
      st.next = startBlock; st.count = 0; st.nonstandard = 0; st.tsInterpolated = 0; st.calls = 0; st.started_at = new Date().toISOString();
      fs.writeFileSync(path.join(LOGDIR, `${st.file}.csv`), HEADER); st.bytes = Buffer.byteLength(HEADER);
    }
    save();
  }
  let active = group.filter((t) => state.tokens[t.contract].status !== 'skipped_heavy');
  if (!active.length) return;
  for (const t of active) { // resume: drop anything appended after the last saved state
    const st = state.tokens[t.contract]; const plain = path.join(LOGDIR, `${st.file}.csv`);
    if (!fs.existsSync(plain)) throw new Error(`${t.base}: partial file missing`);
    if (fs.statSync(plain).size > st.bytes) fs.truncateSync(plain, st.bytes);
    st.status = 'running';
  }
  let next = state.tokens[active[0].contract].next;
  const sumEst = active.reduce((s, t) => s + (state.tokens[t.contract].estimate ? state.tokens[t.contract].estimate.projected : 0), 0);
  log(`${tag} group of ${active.length} from block ${next}: ${active.map((t) => t.base).join(',')} (est total ${sumEst})`);
  const target = worker.ep.resultCap ? Math.floor(worker.ep.resultCap * 0.7) : 30000;
  let span = worker.ep.maxRange, chunks = 0;
  while (next <= endBlock && active.length) {
    const r = await getLogsAdaptive(worker, active.map((t) => t.contract), next, Math.min(endBlock, next + span - 1));
    const by = new Map(active.map((t) => [t.contract, []]));
    for (const l of r.logs) {
      const k = l.address.toLowerCase(); const arr = by.get(k); if (!arr) continue;
      const st = state.tokens[k];
      const d = decode(l); if (!d) { st.nonstandard++; continue; }
      const bn = parseInt(l.blockNumber, 16);
      let ts = l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : null;
      if (ts == null) { ts = interp(bn); st.tsInterpolated++; }
      if (st.firstTs == null) st.firstTs = ts;
      st.lastTs = ts;
      arr.push(`${bn},${ts},${parseInt(l.logIndex, 16)},${l.transactionHash},${d.from},${d.to},${d.amt}`);
    }
    for (const t of active) {
      const st = state.tokens[t.contract]; const lines = by.get(t.contract);
      if (lines.length) { const s = lines.join('\n') + '\n'; fs.appendFileSync(path.join(LOGDIR, `${st.file}.csv`), s); st.bytes += Buffer.byteLength(s); }
      st.count += lines.length; st.calls++; st.next = r.b + 1; st.updated_at = new Date().toISOString(); st.lastEndpoint = worker.ep.name;
    }
    const got = r.b - next + 1;
    span = r.logs.length > 0 ? Math.max(1, Math.min(worker.ep.maxRange, Math.floor((got * target) / r.logs.length))) : Math.min(worker.ep.maxRange, got * 2);
    // never grow more than 2x per call, and not at all right after the server refused / timed out on a larger range
    span = Math.max(1, Math.min(span, r.shrunk ? got : got * 2));
    next = r.b + 1; chunks++;
    // drop tokens that turn out too heavy
    for (const t of active.slice()) {
      const st = state.tokens[t.contract];
      if (st.count > MAX_TRANSFERS) {
        st.status = 'skipped_heavy'; st.reason = `more than ${MAX_TRANSFERS} transfers reached at block ${st.next}; partial file deleted`;
        st.finished_at = new Date().toISOString(); fs.rmSync(path.join(LOGDIR, `${st.file}.csv`), { force: true }); st.next = null;
        active = active.filter((x) => x !== t); log(`${tag} ${t.base} SKIP heavy during download (${st.count} rows)`);
      }
    }
    save();
    if (chunks % 50 === 0) log(`${tag} group ${active[0] ? active[0].base : ''}.. ${(((next - startBlock) / (endBlock - startBlock + 1)) * 100).toFixed(1)}% rows ${active.reduce((s, t) => s + state.tokens[t.contract].count, 0)} calls ${chunks}`);
  }
  for (const t of active) {
    const st = state.tokens[t.contract];
    await gz(path.join(LOGDIR, `${st.file}.csv`), path.join(LOGDIR, `${st.file}.csv.gz`));
    fs.rmSync(path.join(LOGDIR, `${st.file}.csv`), { force: true });
    st.status = 'done'; st.finished_at = new Date().toISOString(); st.gzBytes = fs.statSync(path.join(LOGDIR, `${st.file}.csv.gz`)).size;
    log(`${tag} ${t.base} DONE rows ${st.count} nonstandard ${st.nonstandard} tsInterpolated ${st.tsInterpolated} gz ${(st.gzBytes / 1e6).toFixed(1)} MB`);
  }
  save();
}

async function randomRow(file, k) { // stream (files can exceed the max string length)
  const rl = require('node:readline').createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let i = -1;
  for await (const line of rl) { if (i === k) { rl.close(); return line.split(','); } i++; }
  return null;
}
async function verifyTimestamps() {
  // compare blockTimestamp from logs with block headers for random rows of finished tokens
  const done = Object.values(state.tokens).filter((s) => s.status === 'done' && s.count > 0);
  if (!done.length) return;
  const out = { rows: 0, mismatches: 0, checked_at: new Date().toISOString(), examples: [] };
  for (let i = 0; i < 40; i++) {
    const s = done[Math.floor(Math.random() * done.length)];
    const r = await randomRow(path.join(LOGDIR, `${s.file}.csv.gz`), Math.floor(Math.random() * s.count));
    if (!r) continue;
    const t = await L.blockTs(+r[0]); out.rows++;
    if (t !== +r[1]) { out.mismatches++; out.examples.push({ file: s.file, block: +r[0], file_ts: +r[1], header_ts: t }); }
  }
  state.timestampCheck = out; save();
  log(`timestamp check: ${out.rows} random rows vs block headers, mismatches ${out.mismatches}`);
}

function coverage() {
  const { startTs, endTs } = state.window;
  const toks = Object.values(state.tokens);
  const uniTok = new Map(((L.readJson(path.join(OUT, 'universe.json'), { tokens: [] })).tokens || []).filter((t) => t.include).map((t) => [t.contract, t]));
  const cov = { built: new Date().toISOString(), window: state.window, byStatus: {}, done18m: 0, tokens: [] };
  for (const s of toks) {
    const u = uniTok.get(s.contract);
    const status = u ? s.status : (s.status === 'done' ? 'done_but_dropped_from_universe' : 'dropped_from_universe');
    cov.byStatus[status] = (cov.byStatus[status] || 0) + 1;
    const effStart = s.firstTs ? Math.max(startTs, s.firstTs) : null;
    const months = effStart ? +((endTs - effStart) / (30.44 * 86400)).toFixed(1) : null;
    const row = { base: s.base, contract: s.contract, status, rows: s.count || 0, liqQuartile: u ? u.liqQuartile : null, liqMedianPct: u ? u.liquidity.medianPct : null,
      delisted: u ? u.delisted : null,
      firstTransfer: s.firstTs ? new Date(s.firstTs * 1000).toISOString() : null, lastTransfer: s.lastTs ? new Date(s.lastTs * 1000).toISOString() : null,
      coveredMonths: status === 'done' ? months : null, reason: s.reason || null, file: status === 'done' ? `logs/${s.file}.csv.gz` : null };
    if (status === 'done' && months >= 18) cov.done18m++;
    cov.tokens.push(row);
  }
  for (const [c, u] of uniTok) if (!state.tokens[c]) { cov.byStatus.not_started = (cov.byStatus.not_started || 0) + 1; cov.tokens.push({ base: u.base, contract: c, status: 'not_started', liqQuartile: u.liqQuartile }); }
  const q = {}; cov.tokens.filter((r) => r.status === 'done').forEach((r) => { q[r.liqQuartile] = (q[r.liqQuartile] || 0) + 1; });
  cov.doneByLiqQuartile = q;
  cov.note = 'coveredMonths = months from max(2022-01-01, first transfer seen) to 2026-11-30. A token is complete when status = done (all blocks of the window fetched).';
  L.writeJson(path.join(OUT, 'coverage.json'), cov);
  return cov;
}

(async () => {
  if (process.argv.includes('--verify-only')) { await verifyTimestamps(); const cv = coverage(); log(`verify-only: ${JSON.stringify(cv.byStatus)}, done >= 18 months ${cv.done18m}`); return; }
  const uni = L.readJson(path.join(OUT, 'universe.json'), null);
  if (!uni) throw new Error('universe.json missing: run fetch_universe.js first');
  const run = { started_at: new Date().toISOString(), hours: HOURS, until: new Date(DEADLINE).toISOString(), endpoints: EPS, maxTransfers: MAX_TRANSFERS };
  state.runs.push(run); save();
  await setupWindow();
  await setupBlockMap();
  const toks = uni.tokens.filter((t) => t.include && (!ONLY || ONLY.has(t.base))).sort((a, b) => a.fetchOrder - b.fetchOrder);
  for (const t of toks) {
    if (!state.tokens[t.contract]) state.tokens[t.contract] = { base: t.base, contract: t.contract, status: 'pending', file: `${t.base.replace(/[^A-Za-z0-9]/g, '_')}__${t.contract}` };
    Object.assign(state.tokens[t.contract], { liqQuartile: t.liqQuartile, liqMedianPct: t.liquidity.medianPct, fetchOrder: t.fetchOrder });
  }
  save();
  const queue = toks.filter((t) => ['pending', 'running', 'partial', 'error'].includes(state.tokens[t.contract].status));
  log(`run start: ${toks.length} tokens in universe, ${queue.length} to do, endpoints ${EPS.join(',')}, deadline ${new Date(DEADLINE).toISOString()}`);
  const hb = setInterval(() => {
    const c = {}; Object.values(state.tokens).forEach((s) => { c[s.status] = (c[s.status] || 0) + 1; });
    log(`heartbeat ${JSON.stringify(c)} gaps ${L.ENDPOINTS.map((e) => e.name + ':' + e.minGapMs + '/' + (e.rateHits || 0) + ':' + (L.stats.byEp[e.url] ? Math.round(L.stats.msByEp[e.url] / L.stats.byEp[e.url]) + 'ms' : '-')).join(' ')} rpc calls ${L.stats.calls} errors ${L.stats.errors} MB ${(L.stats.bytes / 1e6).toFixed(0)}`);
  }, 300000);
  // estimates for all not-started tokens up front (one call carries many addresses), so groups can be packed by size
  const estWorker = { id: 0, ep: L.ENDPOINTS.find((e) => e.name === EPS[0]) };
  const needEst = queue.filter((t) => state.tokens[t.contract].next == null && !state.tokens[t.contract].estimate);
  for (let i = 0; i < needEst.length && Date.now() < DEADLINE; i += 60) {
    await estimate(estWorker, needEst.slice(i, i + 60)); save();
    log(`estimates ${Math.min(i + 60, needEst.length)}/${needEst.length}`);
  }
  const estOf = (t) => { const st = state.tokens[t.contract]; return st.estimate ? st.estimate.projected : 0; };
  const remOf = (t) => { const st = state.tokens[t.contract]; const w = state.window; const f = st.next == null ? 1 : (w.endBlock - st.next + 1) / (w.endBlock - w.startBlock + 1); return estOf(t) * f; };
  // order: liquidity order, but tokens projected above DEFER transfers go to the end (more complete tokens within the time cap)
  queue.sort((a, b) => ((estOf(a) > DEFER) - (estOf(b) > DEFER)) || (a.fetchOrder - b.fetchOrder));
  log(`queue: ${queue.length} tokens, ${queue.filter((t) => estOf(t) > DEFER).length} deferred (projected > ${DEFER} transfers)`);
  const busyKeys = new Set(); // next-block keys of groups another worker is fetching right now
  function takeGroup(w) {
    if (!queue.length) return null;
    const stOf = (t) => state.tokens[t.contract];
    let idx = queue.findIndex((t) => stOf(t).next != null && stOf(t).lastEndpoint === w.ep.name);
    // a fast endpoint takes over an unfinished group of another endpoint (largest remaining first)
    if (idx < 0 && w.ep.takeOver) { let best = -1; queue.forEach((t, i) => { if (stOf(t).next != null && !busyKeys.has(stOf(t).next) && (best < 0 || remOf(t) > remOf(queue[best]))) best = i; }); idx = best; }
    if (idx < 0 && FINISH_ONLY) return null; // --finish-only: complete started groups, start nothing new
    if (idx < 0) idx = queue.findIndex((t) => stOf(t).next == null);
    if (idx < 0) idx = 0;
    const key = stOf(queue[idx]).next == null ? null : stOf(queue[idx]).next;
    const g = []; let sum = 0;
    // do not start more than the endpoint can finish before the deadline (measured ~1,000 logs/s per endpoint on 2026-12-04)
    const budget = Math.min(w.budget, w.rate * Math.max(0, (DEADLINE - Date.now()) / 1000) * 0.8);
    for (let i = 0; i < queue.length && g.length < w.size;) {
      const t = queue[i]; const st = stOf(t);
      if ((st.next == null ? null : st.next) === key && (g.length === 0 ? remOf(t) <= budget || key != null : sum + remOf(t) <= budget)) { g.push(t); sum += remOf(t); queue.splice(i, 1); } else i++;
    }
    return g;
  }
  const workers = EPS.map((name, i) => {
    const ep = L.ENDPOINTS.find((e) => e.name === name); if (!ep) throw new Error('unknown endpoint ' + name);
    return { id: i + 1, ep, size: ep.group, budget: ep.budget, rate: ep.rate };
  });
  await Promise.all(workers.map(async (w, wi) => {
    await L.sleep(wi * 2000);
    while (queue.length && Date.now() < DEADLINE) {
      const g = takeGroup(w); if (!g || !g.length) break;
      const gkey = state.tokens[g[0].contract].next; if (gkey != null) busyKeys.add(gkey);
      try { await fetchGroup(w, g); } catch (e) {
        const stopped = e.kind === 'deadline';
        for (const t of g) {
          const st = state.tokens[t.contract];
          if (st.status === 'done' || st.status === 'skipped_heavy') continue;
          if (stopped) { st.status = 'partial'; continue; }
          st.status = 'error'; st.lastError = e.message.slice(0, 300); st.errors = (st.errors || 0) + 1;
          if (st.errors < 3) queue.push(t);
        }
        save();
        if (stopped) { log(`[w${w.id} ${w.ep.name}] stopped at deadline (${g.map((t) => t.base).join(',')})`); break; }
        log(`[w${w.id} ${w.ep.name}] group ERROR ${e.message.slice(0, 200)} (${g.map((t) => t.base).join(',')})`);
        await L.sleep(30000);
      }
    }
  }));
  clearInterval(hb);
  for (const s of Object.values(state.tokens)) if (s.status === 'running') s.status = 'partial';
  run.finished_at = new Date().toISOString(); run.rpc = { calls: L.stats.calls, errors: L.stats.errors, mb: Math.round(L.stats.bytes / 1e6), byEndpoint: L.stats.byEp };
  save();
  await verifyTimestamps().catch((e) => log('timestamp check failed ' + e.message));
  const cov = coverage();
  log(`run end: ${JSON.stringify(cov.byStatus)}, done with >= 18 months: ${cov.done18m}, by liquidity quartile ${JSON.stringify(cov.doneByLiqQuartile)}`);
})().catch((e) => { log('FATAL ' + (e.stack || e.message)); try { save(); } catch (er) { /* ignore */ } process.exit(1); });
