#!/usr/bin/env node
// Independent verifier (PART A): completeness spot-check of the builder's Transfer-log backfill against a DIFFERENT
// public RPC (publicnode). Random block ranges (fixed seed) on Ethereum and Arbitrum; for each range the set of
// standard ERC-20 Transfer logs (3 topics, 32-byte data) from/to the watched non-exchange wallets is compared by
// tx hash + log index with logs_<chain>.ndjson. Information only; read-only eth_getLogs, no keys.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'combo');
const prog = JSON.parse(fs.readFileSync(path.join(OUT, 'backfill_progress.json'), 'utf8'));
const T = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
// publicnode refuses archive queries without a token, so: MEV Blocker (fallback Cloudflare, max 800 blocks) and the
// Arbitrum Foundation RPC. None of them is the builder's Tenderly endpoint.
const RPC = { ethereum: ['https://rpc.mevblocker.io', 'https://cloudflare-eth.com'], arbitrum: ['https://arb1.arbitrum.io/rpc'] };
const SPAN = { ethereum: 800, arbitrum: 10000 }, N = { ethereum: 10, arbitrum: 6 }, N_TARGET = 5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
async function getLogs(chain, a, b, topics) {
  let lastErr;
  for (const url of RPC[chain]) {
    for (let i = 0; i < 3; i++) {
      try {
        await sleep(250);
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getLogs', params: [{ fromBlock: '0x' + a.toString(16), toBlock: '0x' + b.toString(16), topics }] }), signal: AbortSignal.timeout(60000) });
        const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (e) { lastErr = new Error(url + ' HTTP ' + r.status + ' non-JSON'); break; }
        if (j.error) { lastErr = new Error(url + ' ' + JSON.stringify(j.error).slice(0, 200)); if (/range|limit|too|exceed/i.test(lastErr.message) && b > a) { const m = a + Math.floor((b - a) / 2); return [...await getLogs(chain, a, m, topics), ...await getLogs(chain, m + 1, b, topics)]; } break; }
        return j.result;
      } catch (e) { lastErr = e; await sleep(2000 * (i + 1)); }
    }
  }
  throw lastErr;
}
(async () => {
  const R = rng(777);
  const result = {};
  for (const chain of ['ethereum', 'arbitrum']) {
    const p = prog.chains[chain]; const addrs = p.addresses.map((a) => '0x' + '0'.repeat(24) + a.slice(2).toLowerCase());
    const ranges = []; for (let i = 0; i < N[chain]; i++) { const a = p.from_block + Math.floor(R() * (p.to_block - p.from_block - SPAN[chain])); ranges.push([a, a + SPAN[chain] - 1]); }
    // plus N_TARGET ranges centred on random builder logs of Galaxy Digital / Jump Trading (where all events come from)
    { const gj = new Set(['0x15abb66ba754f05cbc0165a64a11cded1543de48', '0x33566c9d8be6cf0b23795e0d380e112be9d75836', '0xf584f8728b874a6a5c7a8d4d387c9aae9172d621', '0x9507c04b10486547584c37bcbd931b2a4fee9a41']); const bs = [];
      const rl0 = readline.createInterface({ input: fs.createReadStream(path.join(OUT, `logs_${chain}.ndjson`)) });
      for await (const line of rl0) { if (!line) continue; const l = JSON.parse(line); if (gj.has(l.f) || gj.has(l.o)) bs.push(l.b); }
      for (let i = 0; i < N_TARGET && bs.length; i++) { const c = bs[Math.floor(R() * bs.length)]; ranges.push([c - Math.floor(SPAN[chain] / 2), c - Math.floor(SPAN[chain] / 2) + SPAN[chain] - 1]); } }
    // builder's logs inside those ranges
    const have = ranges.map(() => new Set());
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(OUT, `logs_${chain}.ndjson`)) });
    for await (const line of rl) { if (!line) continue; const l = JSON.parse(line); ranges.forEach(([a, b], i) => { if (l.b >= a && l.b <= b) have[i].add(l.h + ':' + l.i); }); }
    result[chain] = [];
    for (let i = 0; i < ranges.length; i++) {
      const [a, b] = ranges[i];
      try {
        const flat = (x) => x;
        const outL = flat(await getLogs(chain, a, b, [T, addrs])); const inL = flat(await getLogs(chain, a, b, [T, null, addrs]));
        const ref = new Set(); for (const l of [...outL, ...inL]) if (l.topics.length === 3 && l.data && l.data.length === 66) ref.add(l.transactionHash + ':' + parseInt(l.logIndex, 16));
        const missing = [...ref].filter((k) => !have[i].has(k)); const extra = [...have[i]].filter((k) => !ref.has(k));
        result[chain].push({ blocks: `${a}-${b}`, reference_logs: ref.size, builder_logs: have[i].size, missing_in_builder: missing.length, extra_in_builder: extra.length });
      } catch (e) { result[chain].push({ blocks: `${a}-${b}`, error: String(e.message).slice(0, 200) }); }
      console.log(chain, JSON.stringify(result[chain][result[chain].length - 1]));
    }
  }
  fs.writeFileSync(path.join(__dirname, 'verify_A_logs_spot.json'), JSON.stringify(result, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
