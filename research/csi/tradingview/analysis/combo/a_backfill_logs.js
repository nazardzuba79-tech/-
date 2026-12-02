#!/usr/bin/env node
// PART A step 1 (PREREGISTRATION_COMBINATIONS.md): backfill ERC-20 Transfer logs to/from the watched non-exchange
// wallets on Ethereum and Arbitrum, 2025-06-01 00:00 UTC .. 2026-11-30 23:59:59 UTC, from free keyless public RPCs.
// Resumable: progress is saved after every window in exports/big/combo/backfill_progress.json; logs are appended to
// exports/big/combo/logs_<chain>.ndjson (duplicates from an interrupted window are removed later by tx:logIndex).
// RPC endpoints, pacing, range splitting and log decoding are copied from whales/watch.js (tested there 2026-12-02).
// Information only. No keys, no signing, no orders.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'combo');
const WALLETS = path.join(ROOT, 'whales', 'wallets.json');
const PROGRESS = path.join(OUT, 'backfill_progress.json');
const START_TS = Date.parse('2025-06-01T00:00:00Z') / 1000;
const END_TS = Date.parse('2026-12-01T00:00:00Z') / 1000; // exclusive
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const UA = 'whale-research/1.0 (research, no trading)';

const CHAINS = {
  ethereum: { name: 'Ethereum', blockTime: 12, delayMs: 120, window: 20000,
    endpoints: [
      { url: 'https://gateway.tenderly.co/public/mainnet', maxRange: 20000 },
      { url: 'https://rpc.mevblocker.io', maxRange: 10000 },
      { url: 'https://rpc.flashbots.net', maxRange: 2000 }, // refuses old ranges for some queries ("pruned history unavailable")
    ] },
  arbitrum: { name: 'Arbitrum One', blockTime: 0.25, delayMs: 120, window: 100000,
    endpoints: [
      { url: 'https://gateway.tenderly.co/public/arbitrum', maxRange: 100000 },
      { url: 'https://arb1.arbitrum.io/rpc', maxRange: 30000 },
    ] },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => '0x' + n.toString(16);
const pad32 = (addr) => '0x' + '0'.repeat(24) + addr.slice(2).toLowerCase();
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fb; } }
function writeJson(f, o) { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o, null, 2)); fs.renameSync(tmp, f); }

function classify(msg, status) {
  const m = String(msg || '');
  if (status === 429 || /rate.?limit|too many requests|request limit reached|capacity|throttl/i.test(m)) return 'rate';
  if (/fetch failed|timeout|aborted|ECONN|ENOTFOUND|socket|network|EAI_AGAIN|HTTP 5\d\d/i.test(m)) return 'network';
  if (/archive|personal token|api key|unauthori|specify an address|pruned/i.test(m)) return 'other';
  if (/range|span|too large|exceed|more than|results|too many|max|limit|blocks/i.test(m)) return 'range';
  return 'other';
}
function learnedLimit(m) {
  if (/logs matched|results|response size|too many logs/i.test(m)) return null;
  const pats = [/maximum (?:block range )?(\d+) blocks?/i, /only (\d+) are/i, /limited to 0 - (\d+)/i, /range \d+ exceeds limit of (\d+)/i,
    /greater than (\d+) max/i, /ranges over (\d+)/i, /maximum block range (\d+)/i, /exceed maximum block range (\d+)/i];
  for (const p of pats) { const x = m.match(p); if (x) return Math.max(1, parseInt(x[1], 10)); }
  return null;
}
const stats = { calls: 0, errors: 0 };
async function rpcOnce(ep, method, params, chain) {
  const wait = (ep.lastCall || 0) + chain.delayMs - Date.now(); if (wait > 0) await sleep(wait);
  ep.lastCall = Date.now(); stats.calls++;
  let res, text;
  try {
    res = await fetch(ep.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(60000) });
    text = await res.text();
  } catch (e) { stats.errors++; const err = new Error(e.message); err.kind = 'network'; throw err; }
  let j; try { j = JSON.parse(text); } catch (e) {
    stats.errors++; const err = new Error(`HTTP ${res.status} ${text.slice(0, 120)}`); err.kind = classify(err.message, res.status); throw err;
  }
  if (j.error) { stats.errors++; const msg = `${j.error.message || ''} ${j.error.data ? JSON.stringify(j.error.data) : ''}`.trim(); const err = new Error(msg); err.kind = classify(msg, res.status); throw err; }
  return j.result;
}
async function rpc(chain, method, params) {
  let last;
  for (const ep of chain.endpoints) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try { return await rpcOnce(ep, method, params, chain); } catch (e) {
        last = e; if (e.kind === 'rate' || e.kind === 'network') { await sleep(1000 * 2 ** attempt); continue; } break;
      }
    }
  }
  throw last || new Error('no endpoint');
}
async function epLogs(ep, chain, a, b, topics, depth = 0) {
  if (b - a + 1 > ep.maxRange) {
    const out = []; for (let s = a; s <= b; s += ep.maxRange) out.push(...await epLogs(ep, chain, s, Math.min(b, s + ep.maxRange - 1), topics, depth));
    return out;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    try { return await rpcOnce(ep, 'eth_getLogs', [{ fromBlock: hex(a), toBlock: hex(b), topics }], chain); } catch (e) {
      if (e.kind === 'range' && b > a && depth < 30) {
        const lim = learnedLimit(e.message);
        if (lim && lim < b - a + 1) { ep.maxRange = Math.min(ep.maxRange, lim); return epLogs(ep, chain, a, b, topics, depth + 1); }
        const mid = a + Math.floor((b - a) / 2);
        return [...await epLogs(ep, chain, a, mid, topics, depth + 1), ...await epLogs(ep, chain, mid + 1, b, topics, depth + 1)];
      }
      if (e.kind === 'rate' || e.kind === 'network') { await sleep(1500 * 2 ** attempt); continue; }
      throw e;
    }
  }
  throw new Error(`${ep.url}: retries exhausted for blocks ${a}-${b}`);
}
// one window; each endpoint tried in order (an endpoint that refuses old ranges simply fails over to the next)
async function getLogs(chain, a, b, topics, used) {
  let last;
  for (const ep of chain.endpoints) {
    try { const r = await epLogs(ep, chain, a, b, topics); used[ep.url] = (used[ep.url] || 0) + 1; return r; } catch (e) { last = e; ep.failures = (ep.failures || 0) + 1; }
  }
  throw new Error(`logs ${a}-${b}: ${last ? last.message.slice(0, 200) : 'no endpoint'}`);
}
async function blockTs(chain, n) { const b = await rpc(chain, 'eth_getBlockByNumber', [hex(n), false]); if (!b) throw new Error('block ' + n + ' missing'); return parseInt(b.timestamp, 16); }
async function firstBlockAtOrAfter(chain, ts, latest, latestTs) {
  let hi = latest; let dist = Math.ceil((latestTs - ts) / chain.blockTime);
  let lo = Math.max(1, latest - Math.ceil(dist * 1.5));
  for (let i = 0; i < 8 && lo > 1 && (await blockTs(chain, lo)) > ts; i++) { dist *= 2; lo = Math.max(1, latest - dist * 2); }
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if ((await blockTs(chain, mid)) < ts) lo = mid + 1; else hi = mid; }
  return lo;
}

async function runChain(ck, wallets, prog, log) {
  const chain = CHAINS[ck];
  const p = prog.chains[ck] || (prog.chains[ck] = {});
  if (p.done) { log(`${chain.name}: already done`); return; }
  if (p.from_block == null) {
    const latest = parseInt(await rpc(chain, 'eth_blockNumber', []), 16);
    const latestTs = await blockTs(chain, latest);
    p.from_block = await firstBlockAtOrAfter(chain, START_TS, latest, latestTs);
    p.to_block = (await firstBlockAtOrAfter(chain, END_TS, latest, latestTs)) - 1;
    p.from_block_ts = await blockTs(chain, p.from_block); p.to_block_ts = await blockTs(chain, p.to_block);
    p.next = p.from_block; p.logs = 0; p.nonstandard = 0; p.windows = 0; p.endpoints = {}; p.errors = [];
    p.addresses = wallets.map((w) => w.address);
    writeJson(PROGRESS, prog);
    log(`${chain.name}: blocks ${p.from_block} (${new Date(p.from_block_ts * 1000).toISOString()}) .. ${p.to_block} (${new Date(p.to_block_ts * 1000).toISOString()})`);
  }
  const padded = p.addresses.map(pad32);
  const file = path.join(OUT, `logs_${ck}.ndjson`);
  const tsCache = {};
  while (p.next <= p.to_block) {
    const a = p.next, b = Math.min(p.to_block, a + chain.window - 1);
    let raw;
    for (let attempt = 0; ; attempt++) {
      try {
        const outL = await getLogs(chain, a, b, [TRANSFER_TOPIC, padded], p.endpoints);
        const inL = await getLogs(chain, a, b, [TRANSFER_TOPIC, null, padded], p.endpoints);
        raw = [...outL, ...inL]; break;
      } catch (e) {
        if (attempt >= 5) throw e;
        log(`${chain.name}: window ${a}-${b} failed (${e.message.slice(0, 120)}), retry in ${30 * (attempt + 1)} s`);
        for (const ep of chain.endpoints) ep.failures = 0;
        await sleep(30000 * (attempt + 1));
      }
    }
    const lines = []; const seen = new Set();
    for (const l of raw) {
      const key = l.transactionHash + ':' + parseInt(l.logIndex, 16); if (seen.has(key)) continue; seen.add(key);
      if (!l.topics || l.topics.length !== 3 || !l.data || l.data.length !== 66) { p.nonstandard++; continue; }
      const bn = parseInt(l.blockNumber, 16);
      let ts = l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : null;
      if (ts == null) { ts = tsCache[bn] ?? (tsCache[bn] = await blockTs(chain, bn)); }
      lines.push(JSON.stringify({ c: ck, t: l.address.toLowerCase(), f: '0x' + l.topics[1].slice(26).toLowerCase(), o: '0x' + l.topics[2].slice(26).toLowerCase(),
        v: l.data, b: bn, ts, h: l.transactionHash, i: parseInt(l.logIndex, 16) }));
    }
    if (lines.length) fs.appendFileSync(file, lines.join('\n') + '\n');
    p.logs += lines.length; p.windows++; p.next = b + 1; p.updated_at = new Date().toISOString();
    writeJson(PROGRESS, prog);
    if (p.windows % 25 === 0) log(`${chain.name}: ${((p.next - p.from_block) / (p.to_block - p.from_block + 1) * 100).toFixed(1)}% block ${p.next}, logs ${p.logs}, rpc calls ${stats.calls}`);
  }
  p.done = true; p.finished_at = new Date().toISOString(); writeJson(PROGRESS, prog);
  log(`${chain.name}: DONE, logs ${p.logs}, nonstandard skipped ${p.nonstandard}`);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const log = (s) => { const line = `${new Date().toISOString()} ${s}`; console.log(line); fs.appendFileSync(path.join(OUT, 'backfill.log'), line + '\n'); };
  const cfg = JSON.parse(fs.readFileSync(WALLETS, 'utf8'));
  const ws = cfg.wallets.filter((w) => w.category !== 'exchange' && CHAINS[w.chain]).map((w) => ({ ...w, address: w.address.toLowerCase() }));
  const prog = readJson(PROGRESS, { started_at: new Date().toISOString(), window: [new Date(START_TS * 1000).toISOString(), new Date(END_TS * 1000).toISOString()], chains: {} });
  const only = (process.argv.find((a) => a.startsWith('--chains=')) || '').slice(9);
  const chains = only ? only.split(',') : Object.keys(CHAINS);
  const res = await Promise.allSettled(chains.map((ck) => runChain(ck, ws.filter((w) => w.chain === ck), prog, log)));
  res.forEach((r, i) => { if (r.status === 'rejected') { log(`${chains[i]}: FAILED ${r.reason && r.reason.message}`); prog.chains[chains[i]].errors.push(String(r.reason && r.reason.message).slice(0, 300)); } });
  writeJson(PROGRESS, prog);
  log(`rpc calls ${stats.calls}, errors ${stats.errors}`);
  process.exit(res.every((r) => r.status === 'fulfilled') ? 0 : 1);
})();
