#!/usr/bin/env node
// Verifier: runs alerts.js live in a throw-away copy of this folder (scratch dir given as argv[2]) with a stub notify.js,
// so nothing is ever shown or sent. Scenarios: dedup of two normal runs, fresh state (native ETH), failed balance read,
// balance read returning 0x0 from one server and from every server, network down. alerts.js reads balances through
// W.rpcOnce (per endpoint), so the patch below replaces W.rpcOnce. Public keyless endpoints only; never trades.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SRC = __dirname;
const SB = path.resolve(process.argv[2] || path.join(require('node:os').tmpdir(), 'csi_alerts_sandbox'));
const only = process.argv[3] || 'all';
const COPY = ['alerts.js', 'watch.js', 'wallets.json', 'baseline.json', 'history_daily.json', 'alerts_state.json', 'alerts_last.json', 'token_cache.json', 'coingecko_cache.json'];
const STUB = `'use strict';
const fs = require('node:fs'); const path = require('node:path');
async function send(messages, opts = {}) { const f = path.join(__dirname, 'notify_calls.json'); let a = []; try { a = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {} a.push({ at: new Date().toISOString(), messages }); fs.writeFileSync(f, JSON.stringify(a, null, 1)); return { toast: { sent: messages.length, failed: 0, error: null }, telegram: { configured: false, sent: 0, failed: 0, error: null } }; }
module.exports = { send };
`;
const PATCH = `'use strict';
const W = require(${JSON.stringify(path.join(SB, 'watch.js'))}); const mode = process.env.VERIFY_MODE || '';
const orig = W.rpcOnce;
if (mode === 'balance-throw') W.rpcOnce = async (ep, m, p, c) => { if (m === 'eth_getBalance') { const e = new Error('simulated RPC failure'); e.kind = 'other'; throw e; } return orig(ep, m, p, c); };
// one bad server (the first endpoint of every chain) answers 0x0 for balances
if (mode === 'balance-zero') W.rpcOnce = async (ep, m, p, c) => { if (m === 'eth_getBalance' && c && ep === c.endpoints[0]) return '0x0'; return orig(ep, m, p, c); };
// every server answers 0x0: the re-read agrees, so only the per-chain guard can catch it
if (mode === 'balance-zero-all') W.rpcOnce = async (ep, m, p, c) => { if (m === 'eth_getBalance') return '0x0'; return orig(ep, m, p, c); };
if (mode === 'net-down') globalThis.fetch = async () => { throw new TypeError('fetch failed (simulated)'); };
`;
function setup() {
  fs.rmSync(SB, { recursive: true, force: true }); fs.mkdirSync(SB, { recursive: true });
  for (const f of COPY) if (fs.existsSync(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(SB, f));
  fs.writeFileSync(path.join(SB, 'notify.js'), STUB); fs.writeFileSync(path.join(SB, 'patch.js'), PATCH);
}
function run(label, mode = '', args = []) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['-r', path.join(SB, 'patch.js'), path.join(SB, 'alerts.js'), '--quiet', ...args], { cwd: SB, encoding: 'utf8', env: { ...process.env, VERIFY_MODE: mode }, timeout: 15 * 60 * 1000 });
  const last = JSON.parse(fs.readFileSync(path.join(SB, 'alerts_last.json'), 'utf8'));
  const st = JSON.parse(fs.readFileSync(path.join(SB, 'alerts_state.json'), 'utf8'));
  const calls = fs.existsSync(path.join(SB, 'notify_calls.json')) ? JSON.parse(fs.readFileSync(path.join(SB, 'notify_calls.json'), 'utf8')) : [];
  const c = last.last_check;
  console.log(`[${label}] exit ${r.status} in ${Math.round((Date.now() - t0) / 1000)} s; chains ${Object.entries(c.chains).map(([k, v]) => k + ':' + (v.ok ? 'ok' : 'FAIL')).join(' ')}; new_transfers ${c.new_transfers}; counted ${c.counted_sides}; native_checked ${c.native_checked}; native_moves ${c.native_moves}; at ${c.at}`);
  if (r.stderr.trim()) console.log(`[${label}] stderr: ${r.stderr.trim().slice(0, 400)}`);
  return { r, last, st, calls, c };
}
const nativeSum = (st) => { let s = 0, n = 0; for (const toks of Object.values(st.buckets)) for (const [k, hs] of Object.entries(toks)) if (k === 'native-eth' || k === 'grp:eth') for (const b of Object.values(hs)) if (b.t && b.t.a) { s += Math.abs(b.n); n++; } return { s: Math.round(s), n }; };
function snapshotBuckets(st) { const m = {}; for (const [e, toks] of Object.entries(st.buckets)) for (const [k, hs] of Object.entries(toks)) for (const [h, b] of Object.entries(hs)) m[e + '|' + k + '|' + h] = b.n; return m; }

const out = {};
// A. two normal runs in a row with an injected unusual flow: one notification, then none
if (only === 'all' || only === 'dedup') {
  setup();
  const st = JSON.parse(fs.readFileSync(path.join(SB, 'alerts_state.json'), 'utf8'));
  const h = new Date(Math.floor(Date.now() / 3600000) * 3600000).toISOString().slice(0, 13) + ':00Z';
  ((st.buckets['Jump Trading'] = st.buckets['Jump Trading'] || {})['verify-fake'] = {})[h] = { n: 1e7, i: 1e7, o: 0, c: 'token', t: null };
  st.meta['verify-fake'] = { symbol: 'FAKE<script>"&\'</text><text>X', exchanges: ['Binance'], cls: 'token' };
  fs.writeFileSync(path.join(SB, 'alerts_state.json'), JSON.stringify(st));
  const r1 = run('dedup run 1');
  const s1 = snapshotBuckets(r1.st);
  const r2 = run('dedup run 2');
  const s2 = snapshotBuckets(r2.st);
  const fake1 = r1.last.alerts.filter((a) => a.token === 'verify-fake'); const fake2 = r2.last.alerts.filter((a) => a.token === 'verify-fake');
  const cut = Date.parse(r1.c.chains.ethereum.to_time) - 3600000; let changed = 0, compared = 0;
  for (const [k, v] of Object.entries(s1)) { const hh = Date.parse(k.split('|').pop()); if (hh < cut && !k.includes('native') && !k.includes('grp:eth')) { compared++; if (Math.abs((s2[k] ?? 0) - v) > 1e-6) changed++; } }
  const keys2 = r2.last.alerts.map((a) => a.key + '@' + a.at); const dupKeys = r2.last.alerts.filter((a, i) => r2.last.alerts.findIndex((b) => b.key === a.key) !== i).map((a) => a.key);
  console.log(`[dedup] notify calls after run1 ${r1.calls.length} (messages ${r1.calls.reduce((s, c) => s + c.messages.length, 0)}), after run2 ${r2.calls.length}; fake alert in list after run1 ${fake1.length}, after run2 ${fake2.length}; keys repeated in list ${dupKeys.length} ${dupKeys.join(',')}`);
  console.log(`[dedup] buckets older than run1 scan end -1h compared ${compared}, changed by run2 ${changed}`);
  if (fake1[0]) console.log('[dedup] fake alert text: ' + fake1[0].text.slice(0, 200));
  out.dedup = { calls1: r1.calls.length, calls2: r2.calls.length, changed, compared, firstMessage: r1.calls[0] && r1.calls[0].messages[0] };
  void keys2;
}
// B. fresh state: first run must not turn whole balances into flows; second run only small genuine changes
if (only === 'all' || only === 'native') {
  setup(); fs.rmSync(path.join(SB, 'alerts_state.json'));
  const a = run('fresh run 1'); const n1 = nativeSum(a.st);
  const b = run('fresh run 2'); const n2 = nativeSum(b.st);
  console.log(`[native] native buckets after fresh run 1: ${n1.n} (|sum| ${n1.s} $); after run 2: ${n2.n} (|sum| ${n2.s} $); notify calls ${b.calls.length}`);
  // C. failed balance read is skipped (state.native kept)
  const before = JSON.stringify(b.st.native);
  const c = run('balance read throws', 'balance-throw'); const n3 = nativeSum(c.st);
  console.log(`[native] after throw: native_checked ${c.c.native_checked}, state.native unchanged ${JSON.stringify(c.st.native) === before}, native buckets ${n3.n} (|sum| ${n3.s} $)`);
  // D. RPC answers 0x0 (a bad or unsynced node): does it create a fake move?
  const d = run('balance read returns 0x0', 'balance-zero'); const n4 = nativeSum(d.st);
  console.log(`[native] after 0x0 from one server: native_moves ${d.c.native_moves}, suspect skipped ${d.c.native_suspect_skipped}, chains skipped ${JSON.stringify(d.c.native_chains_skipped)}, native buckets ${n4.n} (|sum| ${n4.s} $), new alerts ${d.calls.length - c.calls.length > 0 ? JSON.stringify(d.calls[d.calls.length - 1].messages.map((m) => m.body.slice(0, 120))) : 0}`);
  // F. every server answers 0x0
  const before2 = JSON.stringify(d.st.native);
  const f = run('balance read returns 0x0 everywhere', 'balance-zero-all'); const n5 = nativeSum(f.st);
  console.log(`[native] after 0x0 everywhere: native_moves ${f.c.native_moves}, suspect skipped ${f.c.native_suspect_skipped}, chains skipped ${JSON.stringify(f.c.native_chains_skipped)}, state.native unchanged on skipped chains ${f.c.native_chains_skipped.every((ck) => Object.keys(f.st.native).filter((k) => k.startsWith(ck + ':')).every((k) => JSON.stringify(f.st.native[k]) === JSON.stringify(JSON.parse(before2)[k])))}, native buckets ${n5.n} (|sum| ${n5.s} $), new alerts ${f.calls.length - d.calls.length > 0 ? JSON.stringify(f.calls[f.calls.length - 1].messages.map((m) => m.body.slice(0, 120))) : 0}`);
  // G. a normal run afterwards must not book the reverse move
  const g = run('normal run after the bad reads'); const n6 = nativeSum(g.st);
  console.log(`[native] normal run after: native_moves ${g.c.native_moves}, native buckets ${n6.n} (|sum| ${n6.s} $), new alerts ${g.calls.length - f.calls.length > 0 ? JSON.stringify(g.calls[g.calls.length - 1].messages.map((m) => m.body.slice(0, 120))) : 0}`);
}
// E. network down
if (only === 'all' || only === 'down') {
  setup();
  const e = run('network down', 'net-down');
  const logTail = fs.existsSync(path.join(SB, 'alerts.log')) ? fs.readFileSync(path.join(SB, 'alerts.log'), 'utf8').trim().split('\n').slice(-6).join('\n') : '(no log)';
  console.log(`[down] notify calls ${e.calls.length}; log tail:\n${logTail}`);
}
console.log('sandbox: ' + SB);
