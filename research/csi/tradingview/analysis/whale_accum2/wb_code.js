'use strict';
// Stage 0b of PREREGISTRATION_WHALE_ACCUM_2.md (section 2.9): code status of U2 u HB u FUN minus the addresses already in the
// code files of section 1 (v1 code_cache_wa.json, v2 labels/code_cache.json; and code_cache_wb.json itself when resuming).
// Method exactly as v1 section 2.4 0b (analysis/whale_accum/wa_code.js): public keyless Ethereum JSON-RPC eth_getCode at "latest";
// no keys, no signing, no orders, no accounts. Servers in plan order: Polkachu, BlockPI public, MEV Blocker (Tenderly not used:
// its daily egress cap had not reset, see DATA_NOTES2.md section 2). JSON-RPC batches of <= 50 calls if a server accepts batches,
// else single calls; sequential requests, pause >= 0.25 s, back-off on rate limits, at most 3 attempts per address.
// Classification: "0x" -> eoa; exactly 23 bytes starting 0xef0100 -> eoa_7702_delegated; anything else -> contract;
// still failing after 3 attempts -> unknown. If unknown > 1% of the queried addresses: stop and report (exit 2).
// Plan v2 2.9: if any server asks for captcha, login or key: stop and report (exit 3) - stricter than v1, which skipped that server.
// Usage: node analysis/whale_accum2/wb_code.js [list files...] (default: exports/big/whale_accum2/out/{U2,HB,FUN}_A.txt)
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const BIG = path.join(ROOT, 'exports', 'big');
const W2 = path.join(BIG, 'whale_accum2');
const LISTS = process.argv.slice(2).length ? process.argv.slice(2).map(f => path.resolve(f)) : ['U2', 'HB', 'FUN'].map(k => path.join(W2, 'out', k + '_A.txt'));
const OUT = path.join(W2, 'code_cache_wb.json');
const LOGF = path.join(W2, 'code_cache_wb.log');
const HAVE_FILES = [path.join(BIG, 'whale_accum', 'labels', 'code_cache_wa.json'), path.join(W2, 'labels', 'code_cache.json')];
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
  const all = new Set();
  for (const f of LISTS) for (const a of fs.readFileSync(f, 'utf8').split('\n')) { const s = a.trim().toLowerCase(); if (s) all.add(s); }
  const want = [...all].sort();
  const have = new Set(); for (const f of HAVE_FILES) for (const a of Object.keys(JSON.parse(fs.readFileSync(f, 'utf8')))) have.add(a.toLowerCase());
  const out = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
  const todo0 = want.filter(a => !have.has(a));
  const todo = todo0.filter(a => !out[a] || out[a].k === 'unknown');
  log(`lists ${LISTS.map(f => path.basename(f)).join(',')}; union ${want.length}; not in existing code files ${todo0.length}; still to query ${todo.length}`);
  const probe = [todo[0] || want[0], todo[1] || want[1]];
  for (const sv of SERVERS) {
    try { const j = await post(sv, probe.map((a, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_getCode', params: [a, 'latest'] }))); sv.batch = Array.isArray(j) && j.length === 2 && j.every(x => x && typeof x.result === 'string'); }
    catch (e) { sv.batch = false; if (e.kind === 'blocked') { sv.dead = true; stats.blocked.push(sv.name + ': ' + e.message); } }
    log(`server ${sv.name}: batch ${sv.batch}${sv.dead ? ' BLOCKED (login/captcha/key) - not used' : ''}`);
  }
  if (SERVERS.some(s => s.dead)) { log('a server asks for login/captcha/key - stop and report (plan 2.9 0b)'); process.exit(3); }
  const attempts = new Map(); const queue = todo.slice(); let done = 0, lastSave = Date.now();
  const save = () => { const tmp = OUT + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(out)); fs.renameSync(tmp, OUT); };
  while (queue.length) {
    const sv = SERVERS.find(s => !s.dead && !(s.pausedUntil > Date.now())) || SERVERS.find(s => !s.dead);
    if (sv.pausedUntil > Date.now()) await sleep(sv.pausedUntil - Date.now());
    const n = sv.batch ? Math.min(50, queue.length) : 1; const as = queue.splice(0, n);
    const got = new Map();
    try {
      if (sv.batch) { const j = await post(sv, as.map((a, i) => ({ jsonrpc: '2.0', id: i, method: 'eth_getCode', params: [a, 'latest'] }))); if (!Array.isArray(j)) throw new Error('batch reply not an array'); for (const x of j) { const k = x && kindOf(x.result); if (k && as[x.id] !== undefined) got.set(as[x.id], k); } }
      else { const j = await post(sv, { jsonrpc: '2.0', id: 1, method: 'eth_getCode', params: [as[0], 'latest'] }); const k = j && kindOf(j.result); if (k) got.set(as[0], k); else throw new Error('bad reply ' + JSON.stringify(j).slice(0, 100)); }
      sv.backoff = 0;
    } catch (e) {
      stats.byServer[sv.name].errors++;
      if (e.kind === 'blocked') { sv.dead = true; stats.blocked.push(sv.name + ': ' + e.message); log(`server ${sv.name} asks for login/captcha/key - not used further`); }
      else if (e.kind === 'rate') { sv.backoff = Math.min(120000, (sv.backoff || 2000) * 2); sv.pausedUntil = Date.now() + sv.backoff; log(`rate limited on ${sv.name}, pause ${sv.backoff} ms`); }
      else { sv.pausedUntil = Date.now() + 5000; log(`error on ${sv.name}: ${String(e.message).slice(0, 120)}`); }
      if (SERVERS.some(s => s.dead)) { log('a server asks for login/captcha/key - stop and report (plan 2.9 0b)'); save(); process.exit(3); }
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
  fs.writeFileSync(path.join(W2, 'code_cache_wb_summary.json'), JSON.stringify({ lists: LISTS.map(f => path.relative(ROOT, f).replace(/\\/g, '/')), union: want.length, queried: todo0.length, kinds, unknown_share: unk / Math.max(1, todo0.length), calls: stats.calls, byServer: stats.byServer, servers: SERVERS.map(s => ({ name: s.name, url: s.url, batch: !!s.batch, blocked: !!s.dead })), failures: stats.failures, blocked: stats.blocked, finished: new Date().toISOString() }, null, 1));
  if (unk > 0.01 * todo0.length) { log('unknown > 1% of queried addresses: STOP, do not run the main test'); process.exit(2); }
})().catch(e => { log('fatal ' + e.stack); process.exit(1); });
