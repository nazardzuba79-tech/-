'use strict';
// Stage 0b of PREREGISTRATION_WHALE_ACCUM.md (section 2.4): code status of every address of U that is not in code_cache.json.
// Usage: node analysis/whale_accum/wa_code.js exports/big [U list file, default exports/big/whale_accum/out/U_A.txt]
// Public keyless Ethereum JSON-RPC only (eth_getCode at "latest"); no keys, no signing, no orders, no accounts.
// Servers in plan order: Polkachu, BlockPI public, MEV Blocker (Tenderly is not used: its daily cap had not reset).
// Sequential requests (one at a time), pause >= 0.25 s, back-off on rate limits, at most 3 attempts per address.
// Classification: "0x" -> eoa; exactly 23 bytes starting 0xef0100 -> eoa_7702_delegated; anything else -> contract;
// still failing after 3 attempts -> unknown.
const fs = require('fs'), path = require('path');
const BIG = path.resolve(process.argv[2] || 'exports/big');
const WA = path.join(BIG, 'whale_accum');
const ULIST = path.resolve(process.argv[3] || path.join(WA, 'out', 'U_A.txt'));
const OUT = path.join(WA, 'labels', 'code_cache_wa.json');
const LOGF = path.join(WA, 'labels', 'code_cache_wa.log');
const UA = 'onchain-research/1.0 (read-only research)';
const SERVERS = [
  { name: 'polkachu', url: 'https://ethereum-rpc.polkachu.com' },
  { name: 'blockpi', url: 'https://ethereum.public.blockpi.network/v1/rpc/public' },
  { name: 'mevblocker', url: 'https://rpc.mevblocker.io' },
];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const log = (s) => { const l = new Date().toISOString() + ' ' + s; console.log(l); fs.appendFileSync(LOGF, l + '\n'); };
function kindOf(code) {
  if (typeof code !== 'string' || !/^0x[0-9a-fA-F]*$/.test(code)) return null;
  const n = (code.length - 2) / 2;
  if (n === 0) return { k: 'eoa', n: 0 };
  if (n === 23 && /^0xef0100/i.test(code)) return { k: 'eoa_7702_delegated', n };
  return { k: 'contract', n };
}
const BLOCKED_RE = /captcha|cloudflare|access denied|api[ _-]?key|unauthori[sz]ed|forbidden|login|sign in/i;
let lastCall = 0; const stats = { calls: 0, byServer: {}, failures: [], blocked: [] };
async function post(sv, body) {
  const wait = lastCall + 250 - Date.now(); if (wait > 0) await sleep(wait); lastCall = Date.now();
  stats.calls++; stats.byServer[sv.name] = stats.byServer[sv.name] || { calls: 0, errors: 0, rate: 0 }; stats.byServer[sv.name].calls++;
  const res = await fetch(sv.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const text = await res.text();
  if (res.status === 429 || /rate.?limit|too many requests/i.test(text.slice(0, 500))) { stats.byServer[sv.name].rate++; const e = new Error('rate limited'); e.kind = 'rate'; throw e; }
  let j; try { j = JSON.parse(text); } catch (e) { const err = new Error(`HTTP ${res.status} non-JSON ${text.slice(0, 100)}`); err.kind = BLOCKED_RE.test(text) ? 'blocked' : 'other'; throw err; }
  return j;
}

(async () => {
  const U = fs.readFileSync(ULIST, 'utf8').split('\n').map(s => s.trim().toLowerCase()).filter(Boolean);
  const cc = JSON.parse(fs.readFileSync(path.join(WA, 'labels', 'code_cache.json'), 'utf8'));
  const have = new Set(Object.keys(cc).map(a => a.toLowerCase()));
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const todo0 = U.filter(a => !have.has(a));
  const todo = todo0.filter(a => !out[a] || out[a].k === 'unknown');
  log(`U ${U.length}; not in code_cache.json ${todo0.length}; still to query ${todo.length}`);
  // probe batch support per server
  const probe = [todo[0] || U[0], todo[1] || U[1]];
  for (const sv of SERVERS) {
    try { const j = await post(sv, probe.map((a, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_getCode', params: [a, 'latest'] }))); sv.batch = Array.isArray(j) && j.length === 2 && j.every(x => x && typeof x.result === 'string'); }
    catch (e) { sv.batch = false; if (e.kind === 'blocked') { sv.dead = true; stats.blocked.push(sv.name + ': ' + e.message); } }
    log(`server ${sv.name}: batch ${sv.batch}${sv.dead ? ' BLOCKED (login/captcha/key) - not used' : ''}`);
  }
  if (SERVERS.every(s => s.dead)) { log('all servers ask for login/captcha/key - stop'); process.exit(3); }
  const attempts = new Map(); let queue = todo.slice(); let done = 0, lastSave = Date.now();
  const save = () => { const tmp = OUT + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(out)); fs.renameSync(tmp, OUT); };
  while (queue.length) {
    const sv = SERVERS.find(s => !s.dead && !(s.pausedUntil > Date.now())) || SERVERS.find(s => !s.dead);
    if (sv.pausedUntil > Date.now()) await sleep(sv.pausedUntil - Date.now());
    const n = sv.batch ? Math.min(50, queue.length) : 1; const as = queue.splice(0, n);
    let got = new Map();
    try {
      if (sv.batch) { const j = await post(sv, as.map((a, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_getCode', params: [a, 'latest'] }))); if (!Array.isArray(j)) throw new Error('batch reply not an array'); for (const x of j) { const k = x && kindOf(x.result); if (k && as[x.id] !== undefined) got.set(as[x.id], k); } }
      else { const j = await post(sv, { jsonrpc: '2.0', id: 1, method: 'eth_getCode', params: [as[0], 'latest'] }); const k = j && kindOf(j.result); if (k) got.set(as[0], k); else throw new Error('bad reply ' + JSON.stringify(j).slice(0, 100)); }
      sv.backoff = 0;
    } catch (e) {
      stats.byServer[sv.name].errors++;
      if (e.kind === 'blocked') { sv.dead = true; stats.blocked.push(sv.name + ': ' + e.message); log(`server ${sv.name} asks for login/captcha/key - not used further`); }
      else if (e.kind === 'rate') { sv.backoff = Math.min(120000, (sv.backoff || 2000) * 2); sv.pausedUntil = Date.now() + sv.backoff; log(`rate limited on ${sv.name}, pause ${sv.backoff} ms`); }
      else { sv.pausedUntil = Date.now() + 5000; log(`error on ${sv.name}: ${String(e.message).slice(0, 120)}`); }
      if (SERVERS.every(s => s.dead)) { log('all servers blocked - stop'); save(); process.exit(3); }
    }
    for (const a of as) {
      if (got.has(a)) { out[a] = got.get(a); done++; continue; }
      const k = (attempts.get(a) || 0) + 1; attempts.set(a, k);
      if (k < 3) queue.push(a); else { out[a] = { k: 'unknown', n: null }; stats.failures.push(a); }
    }
    if (Date.now() - lastSave > 30000) { save(); lastSave = Date.now(); log(`progress ${done}/${todo.length}, queue ${queue.length}`); }
  }
  save();
  const kinds = {}; for (const a of todo0) { const k = out[a] ? out[a].k : 'missing'; kinds[k] = (kinds[k] || 0) + 1; }
  const unk = (kinds.unknown || 0) + (kinds.missing || 0);
  log(`finished: queried ${todo0.length}; kinds ${JSON.stringify(kinds)}; unknown share ${(unk / Math.max(1, todo0.length)).toFixed(5)}; calls ${stats.calls} ${JSON.stringify(stats.byServer)}; blocked ${JSON.stringify(stats.blocked)}`);
  fs.writeFileSync(path.join(WA, 'labels', 'code_cache_wa_summary.json'), JSON.stringify({ U: U.length, queried: todo0.length, kinds, unknown_share: unk / Math.max(1, todo0.length), calls: stats.calls, byServer: stats.byServer, servers: SERVERS.map(s => ({ name: s.name, url: s.url, batch: !!s.batch, blocked: !!s.dead })), failures: stats.failures, blocked: stats.blocked, finished: new Date().toISOString() }, null, 1));
  if (unk > 0.01 * todo0.length) { log('unknown > 1% of queried addresses: STOP, do not run the main test'); process.exit(2); }
})().catch(e => { log('fatal ' + e.stack); process.exit(1); });
