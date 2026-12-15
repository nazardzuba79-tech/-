#!/usr/bin/env node
// Independent spot check of finished token files: for random tokens and random 5,000-block ranges, re-fetch the
// Transfer logs from a DIFFERENT public RPC (MEV Blocker) and compare row count and (block, logIndex, from, to, amount).
// Usage: node verify_logs_sample.js [--n=30]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');
const L = require('./lib');
const N = +((process.argv.find((a) => a.startsWith('--n=')) || '--n=30').slice(4));
const log = L.mkLogger(path.join(L.OUT, 'verify_sample.log'));
const mev = L.ENDPOINTS[2];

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
  const done = Object.values(st.tokens).filter((s) => s.status === 'done' && s.count > 0 && s.count < 1500000);
  const res = { checks: 0, equal: 0, diffs: [] };
  for (let i = 0; i < N; i++) {
    const s = done[Math.floor(Math.random() * done.length)];
    // range starts at the block of a random row of the file (so most ranges contain transfers)
    const k = Math.floor(Math.random() * s.count);
    const a = await blockOfRow(path.join(L.OUT, 'logs', `${s.file}.csv.gz`), k); const b = a + 4999;
    let logs = null;
    for (let k = 0; k < 5 && !logs; k++) { try { logs = await L.rpcOnce(mev, 'eth_getLogs', [{ address: s.contract, topics: [L.TRANSFER_TOPIC], fromBlock: L.hex(a), toBlock: L.hex(b) }], 60000); } catch (e) { await L.sleep(3000 * (k + 1)); } }
    if (!logs) continue;
    const ref = logs.filter((l) => !l.removed && l.topics.length === 3 && l.data.length === 66)
      .map((l) => `${parseInt(l.blockNumber, 16)}:${parseInt(l.logIndex, 16)}:0x${l.topics[1].slice(26)}:0x${l.topics[2].slice(26)}:${BigInt(l.data).toString()}`.toLowerCase());
    const mine = await rowsInRange(path.join(L.OUT, 'logs', `${s.file}.csv.gz`), a, b);
    res.checks++;
    const eq = ref.length === mine.length && ref.every((x, j) => x === mine[j]);
    if (eq) res.equal++; else res.diffs.push({ token: s.base, a, b, ref: ref.length, file: mine.length });
    log(`${s.base} blocks ${a}-${b}: mevblocker ${ref.length} rows, file ${mine.length} rows, ${eq ? 'identical' : 'DIFFERENT'}`);
  }
  res.checked_at = new Date().toISOString();
  L.writeJson(path.join(L.OUT, 'verify_sample.json'), res);
  log(`verify sample: ${res.checks} ranges, identical ${res.equal}, different ${res.diffs.length}`);
})();
