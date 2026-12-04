// Shared helpers for the multi-wallet accumulation dataset (whale_accum).
// Public keyless JSON-RPC only (no keys, no signing, no orders). Information only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'whale_accum');
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const UA = 'onchain-research/1.0 (read-only research)';
const WINDOW_START_TS = Date.parse('2022-01-01T00:00:00Z') / 1000;
const WINDOW_END_TS = Date.parse('2026-12-01T00:00:00Z') / 1000; // exclusive: last second 2026-11-30T23:59:59Z

// Probed 2026-12-04 with an address-filtered eth_getLogs (see DATA_NOTES.md):
//  tenderly: up to 1,000,000+ blocks per call, cap 20,000 results (error suggests a block range), returns blockTimestamp.
//  mevblocker: max 10,000 blocks per call, returns blockTimestamp.
//  flashbots: max 2,000 blocks. publicnode/ankr: need a token for archive. drpc free: 100 blocks. cloudflare: 800. 1rpc: 50.
//  polkachu (probed 2026-12-04 08:10): no result cap seen (162,523 logs in one reply), ~100,000 blocks per call before its
//  30 s server timeout (time grows with the block range, not with the number of addresses), returns blockTimestamp.
//  Tenderly public gateway has an egress cap of 1 GB per day per client (headers x-tdly-egress-limit); it was exhausted
//  at 07:55 UTC on 2026-12-04 (reset 2026-12-05 07:35 UTC), so it is not used by default after that.
//  BlockPI public (probed 2026-12-04 11:05): max 5,000 blocks per call, full history, no result cap seen (144,054 logs in one
//  reply), ~10,000+ logs/s. Polkachu and MEV Blocker delivered only ~1,000 logs/s each for dense multi-token queries.
//  Flashbots: some backends are pruned below ~block 15.5M and answer inconsistently, not used.
//  group = max tokens per group, budget = max projected remaining transfers per group, rate = logs/s used for the deadline check
const ENDPOINTS = [
  { name: 'tenderly', url: 'https://gateway.tenderly.co/public/mainnet', maxRange: 1000000, minGapMs: 250, resultCap: 20000, group: 40, budget: 8000000, rate: 3000 },
  { name: 'tenderly2', url: 'https://mainnet.gateway.tenderly.co', maxRange: 1000000, minGapMs: 250, resultCap: 20000, group: 40, budget: 8000000, rate: 3000 },
  { name: 'mevblocker', url: 'https://rpc.mevblocker.io', maxRange: 10000, minGapMs: 250, resultCap: 10000, group: 20, budget: 2500000, rate: 1000 },
  { name: 'polkachu', url: 'https://ethereum-rpc.polkachu.com', maxRange: 100000, minGapMs: 500, resultCap: null, group: 40, budget: 3000000, rate: 800 },
  { name: 'blockpi', url: 'https://ethereum.public.blockpi.network/v1/rpc/public', maxRange: 5000, minGapMs: 300, resultCap: null, group: 60, budget: 15000000, rate: 5000, takeOver: true },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => '0x' + n.toString(16);
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fb; } }
function writeJson(f, o, pretty = true) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, pretty ? JSON.stringify(o, null, 1) : JSON.stringify(o)); fs.renameSync(tmp, f); }
function readGzCsv(f) { return zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'); }
function mkLogger(file) {
  return (s) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); fs.appendFileSync(file, line + '\n'); };
}

function classify(msg, status) {
  const m = String(msg || '');
  if (status === 429 || /rate.?limit|too many requests|request limit reached|capacity|throttl/i.test(m)) return 'rate';
  if (/fetch failed|timeout|aborted|ECONN|ENOTFOUND|socket|network|EAI_AGAIN|HTTP 5\d\d|terminated|other side closed/i.test(m)) return 'network';
  if (/more than \d+ results|try with this block range|too many results|logs matched|response size/i.test(m)) return 'toomany';
  if (/archive|personal token|api key|unauthori|pruned/i.test(m)) return 'other';
  if (/range|span|too large|exceed|max|limit|blocks/i.test(m)) return 'range';
  return 'other';
}
const stats = { calls: 0, errors: 0, bytes: 0, byEp: {}, msByEp: {} };
async function rpcOnce(ep, method, params, timeoutMs = 90000) {
  const wait = (ep.lastCall || 0) + ep.minGapMs - Date.now(); if (wait > 0) await sleep(wait);
  ep.lastCall = Date.now(); stats.calls++; stats.byEp[ep.url] = (stats.byEp[ep.url] || 0) + 1;
  let res, text;
  try {
    res = await fetch(ep.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(timeoutMs) });
    text = await res.text();
  } catch (e) { stats.errors++; stats.msByEp[ep.url] = (stats.msByEp[ep.url] || 0) + (Date.now() - ep.lastCall); const err = new Error(e.message); err.kind = 'network'; throw err; }
  stats.msByEp[ep.url] = (stats.msByEp[ep.url] || 0) + (Date.now() - ep.lastCall);
  stats.bytes += text.length;
  let j; try { j = JSON.parse(text); } catch (e) {
    stats.errors++; const err = new Error(`HTTP ${res.status} ${text.slice(0, 120)}`); err.kind = classify(err.message, res.status); throw err;
  }
  if (j.error) {
    stats.errors++; const msg = `${j.error.message || ''} ${j.error.data ? (typeof j.error.data === 'string' ? j.error.data : JSON.stringify(j.error.data)) : ''}`.trim();
    const err = new Error(msg); err.kind = classify(msg, res.status); err.status = res.status; throw err;
  }
  return j.result;
}
// generic call with rotation and retries (for small calls: eth_call, getCode, getBlock)
async function rpc(method, params, eps = ENDPOINTS) {
  let last;
  for (let round = 0; round < 4; round++) {
    for (const ep of eps) {
      if (ep.blockedUntil > Date.now() && round < 3) continue;
      try { return await rpcOnce(ep, method, params, 30000); } catch (e) {
        last = e;
        if (e.kind === 'rate') ep.blockedUntil = Date.now() + 600000; // rate-limited endpoint: skip it for 10 min
        if (e.kind === 'rate' || e.kind === 'network') { await sleep(800 * 2 ** round); continue; }
        if (e.kind === 'other' && /execution reverted|revert/i.test(e.message)) throw e;
      }
    }
  }
  throw last || new Error('no endpoint');
}
async function blockTs(n) { const b = await rpc('eth_getBlockByNumber', [hex(n), false]); if (!b) throw new Error('block ' + n + ' missing'); return parseInt(b.timestamp, 16); }
async function firstBlockAtOrAfter(ts) {
  const latest = parseInt(await rpc('eth_blockNumber', []), 16);
  let lo = 1, hi = latest;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if ((await blockTs(mid)) < ts) lo = mid + 1; else hi = mid; }
  return lo;
}

// ABI string decode (string or bytes32)
function decodeString(h) {
  if (!h || h === '0x') return null;
  const b = Buffer.from(h.slice(2), 'hex');
  if (b.length >= 64) {
    const off = Number(BigInt('0x' + b.slice(0, 32).toString('hex')));
    if (off + 32 <= b.length) {
      const len = Number(BigInt('0x' + b.slice(off, off + 32).toString('hex')));
      if (len < 200 && off + 32 + len <= b.length) return b.slice(off + 32, off + 32 + len).toString('utf8').replace(/\0/g, '');
    }
  }
  if (b.length === 32) return b.toString('utf8').replace(/\0/g, '').trim();
  return null;
}

module.exports = { ROOT, OUT, TRANSFER_TOPIC, UA, WINDOW_START_TS, WINDOW_END_TS, ENDPOINTS, sleep, hex, readJson, writeJson,
  readGzCsv, mkLogger, classify, stats, rpcOnce, rpc, blockTs, firstBlockAtOrAfter, decodeString };
