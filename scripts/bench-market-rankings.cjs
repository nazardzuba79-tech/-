// Replay a saved, public CoinGecko rankings response. Start from the repository root.
// node scripts/bench-market-rankings.cjs <public-response.json> <baseline-dist> <candidate-dist>
// No production traffic, accounts, secrets, data generation or database connections.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { once } = require('node:events');
const { resolve } = require('node:path');
const express = require('express');
const [fixture, original, candidate] = process.argv.slice(2);
const blocks = 120;
const warmupBlocks = 2;
const readsPerBlock = 8;
assert(fixture && original && candidate, 'supply public fixture, baseline, and candidate directories');
const input = readFileSync(fixture);
const payload = JSON.parse(input);
assert.equal(payload.source, 'coingecko');
assert(Array.isArray(payload.rankings) && payload.rankings.length > 0);
const percentile = (xs, p) => [...xs].sort((a, b) => a - b)[Math.ceil(xs.length * p / 100) - 1];
const digest = b => createHash('sha256').update(b).digest('hex');
const expected = digest(Buffer.from(JSON.stringify({ source: 'coingecko', rankings: payload.rankings })));
async function start(dir) {
  const { marketRouter } = require(resolve(dir, 'api/routes/market.js'));
  const state = { rows: payload.rankings, calls: 0, times: [], cpu: 0 };
  const app = express();
  app.use(marketRouter({}, { getRankings: async () => { state.calls++; return state.rows; } }, {}, {}));
  state.server = app.listen(0, '127.0.0.1');
  await once(state.server, 'listening');
  state.url = 'http://127.0.0.1:' + state.server.address().port + '/market/external/rankings';
  return state;
}
async function sample(state, i, measure) {
  // Each block starts with a new provider array. Half the requests revalidate.
  const cold = i === 0;
  if (cold) state.rows = structuredClone(payload.rankings);
  const headers = i % 2 ? { 'If-None-Match': state.etag, 'Cache-Control': 'max-age=0' } : {};
  const base = process.cpuUsage();
  const t = performance.now();
  const res = await fetch(state.url, { headers });
  const data = Buffer.from(await res.arrayBuffer());
  const ms = performance.now() - t;
  const cpu = process.cpuUsage(base);
  assert.equal(res.status, i % 2 ? 304 : 200);
  if (res.status === 200) {
    assert.equal(digest(data), expected);
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  } else assert.equal(data.length, 0);
  const etag = res.headers.get('etag');
  assert(etag);
  if (state.etag) assert.equal(etag, state.etag);
  state.etag = etag;
  if (measure) {
    state.times.push({ ms, kind: cold ? 'cold' : res.status === 304 ? 'conditional' : 'warm' });
    state.cpu += (cpu.user + cpu.system) / 1000;
  }
}
function result(state) {
  const summary = { getRankingsCalls: state.calls, cpuMs: state.cpu };
  for (const key of ['all', 'cold', 'warm', 'conditional']) {
    const xs = state.times.filter(x => key === 'all' || x.kind === key).map(x => x.ms);
    summary[key] = { n: xs.length, mean: xs.reduce((a, b) => a + b) / xs.length,
      p50: percentile(xs, 50), p95: percentile(xs, 95), p99: percentile(xs, 99) };
  }
  return summary;
}
(async () => {
  const a = await start(original);
  const b = await start(candidate);
  try {
    for (let block = -warmupBlocks; block < blocks; block++) {
      for (const s of block % 2 ? [b, a] : [a, b]) {
        for (let i = 0; i < readsPerBlock; i++) await sample(s, i, block >= 0);
      }
    }
    assert.equal(a.calls, (blocks + warmupBlocks) * readsPerBlock);
    assert.equal(b.calls, a.calls);
    assert.equal(a.etag, b.etag);
    console.log(JSON.stringify({ bytes: input.length, rows: payload.rankings.length, sha256: digest(input),
      node: process.version, before: result(a), after: result(b) }, null, 2));
  } finally {
    for (const s of [a, b]) { s.server.closeAllConnections(); s.server.close(); }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
