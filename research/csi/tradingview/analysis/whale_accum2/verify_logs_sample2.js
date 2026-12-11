#!/usr/bin/env node
// v2 spot check of token files completed AFTER v1 (tokens not in the v1 snapshot of coverage.json): random tokens, random
// 5,000-block ranges (starting at the block of a random row), re-fetched from a public RPC that is NOT the one that
// fetched the token last, compared row by row (block, logIndex, from, to, amount). Public keyless RPC, information only.
// Usage: node verify_logs_sample2.js [--n=40]
// Output: exports/big/whale_accum2/verify_sample2.json, verify_sample2.log (v1 verify files are not touched)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');
const L = require('../whale_accum/lib');
const N = +((process.argv.find((a) => a.startsWith('--n=')) || '--n=40').slice(4));
const OUT2 = path.join(L.ROOT, 'exports', 'big', 'whale_accum2');
const log = L.mkLogger(path.join(OUT2, 'verify_sample2.log'));
const EPS = { blockpi: L.ENDPOINTS.find((e) => e.name === 'blockpi'), mevblocker: L.ENDPOINTS.find((e) => e.name === 'mevblocker'), polkachu: L.ENDPOINTS.find((e) => e.name === 'polkachu') };
// polkachu fetched none of the v1-partial tokens (those were MEV Blocker, then BlockPI), so it is independent for them too
const pickEp = (last) => (last === 'polkachu' ? EPS.mevblocker : EPS.polkachu);

async function rowsInRange(file, a, b) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  const out = []; let h = true;
  for await (const line of rl) { if (h) { h = false; continue; } const c = line.split(','); const bn = +c[0]; if (bn > b) { rl.close(); break; } if (bn >= a) out.push(`${bn}:${c[2]}:${c[4]}:${c[5]}:${c[6]}`); }
  return out;
}
async function blockOfRow(file, k) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  let i = -1;
  for await (const line of rl) { if (i === k) { rl.close(); return +line.split(',')[0]; } i++; }
  return null;
}
(async () => {
  const st = L.readJson(path.join(L.OUT, 'fetch_state.json'), null);
  const v1 = new Set(L.readJson(path.join(OUT2, 'v1_snapshot', 'coverage.json'), { tokens: [] }).tokens.filter((t) => t.status === 'done').map((t) => t.contract));
  const done = Object.values(st.tokens).filter((s) => s.status === 'done' && s.count > 0 && !v1.has(s.contract));
  const res = { tokensEligible: done.length, checks: 0, equal: 0, diffs: [], byEndpoint: {} };
  for (let i = 0; i < N && done.length; i++) {
    const s = done[Math.floor(Math.random() * done.length)];
    const ep = pickEp(s.lastEndpoint);
    const k = Math.floor(Math.random() * s.count);
    const a = await blockOfRow(path.join(L.OUT, 'logs', `${s.file}.csv.gz`), k); const b = a + 4999;
    let logs = null;
    for (let j = 0; j < 5 && !logs; j++) { try { logs = await L.rpcOnce(ep, 'eth_getLogs', [{ address: s.contract, topics: [L.TRANSFER_TOPIC], fromBlock: L.hex(a), toBlock: L.hex(b) }], 60000); } catch (e) { await L.sleep(3000 * (j + 1)); } }
    if (!logs) { log(`${s.base} blocks ${a}-${b}: ${ep.name} gave no answer, skipped`); continue; }
    const ref = logs.filter((l) => !l.removed && l.topics.length === 3 && l.data.length === 66)
      .map((l) => `${parseInt(l.blockNumber, 16)}:${parseInt(l.logIndex, 16)}:0x${l.topics[1].slice(26)}:0x${l.topics[2].slice(26)}:${BigInt(l.data).toString()}`.toLowerCase());
    const mine = await rowsInRange(path.join(L.OUT, 'logs', `${s.file}.csv.gz`), a, b);
    res.checks++; res.byEndpoint[`${s.lastEndpoint}->${ep.name}`] = (res.byEndpoint[`${s.lastEndpoint}->${ep.name}`] || 0) + 1;
    const eq = ref.length === mine.length && ref.every((x, j) => x === mine[j]);
    if (eq) res.equal++; else res.diffs.push({ token: s.base, a, b, ref: ref.length, file: mine.length });
    log(`${s.base} (fetched by ${s.lastEndpoint}) blocks ${a}-${b}: ${ep.name} ${ref.length} rows, file ${mine.length} rows, ${eq ? 'identical' : 'DIFFERENT'}`);
  }
  res.checked_at = new Date().toISOString();
  L.writeJson(path.join(OUT2, 'verify_sample2.json'), res);
  log(`verify sample 2: ${res.checks} ranges, identical ${res.equal}, different ${res.diffs.length}`);
})();
