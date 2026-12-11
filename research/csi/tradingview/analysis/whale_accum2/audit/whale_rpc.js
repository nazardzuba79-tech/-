'use strict';
// Auditor step 3: current on-chain state of the wallets of the 40 inspected events (public keyless JSON-RPC only:
// eth_getCode, eth_getTransactionCount, eth_getBalance, balanceOf). No keys, no accounts, no explorer pages.
// Usage: node analysis/whale_accum2/audit/whale_rpc.js            (wallets of the 40 inspected events -> whale_rpc_now.json)
//        node analysis/whale_accum2/audit/whale_rpc.js all <tmpdir> (every wallet of every deduplicated P event -> whale_rpc_all.json)
const fs = require('fs'), path = require('path');
const RPCS = ['https://ethereum-rpc.polkachu.com', 'https://rpc.mevblocker.io', 'https://ethereum.public.blockpi.network/v1/rpc/public'];
const ALL = process.argv[2] === 'all';
const J = ALL ? { top20: JSON.parse(fs.readFileSync(path.join(process.argv[3], 'p_events_nodes.json'), 'utf8')).events.map((e) => ({ ...e, wallets_detail: e.nodes })), random20: [] } : JSON.parse(fs.readFileSync(path.join(__dirname, 'whale_inspect_40.json'), 'utf8'));
const items = []; const seen = new Set();
for (const ev of [...J.top20, ...J.random20]) for (const w of ev.wallets_detail) { const k = ev.contract + '|' + w.a; if (seen.has(k)) continue; seen.add(k); items.push({ base: ev.base, contract: ev.contract, a: w.a }); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function batch(calls) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls), signal: AbortSignal.timeout(30000) });
      if (!r.ok) { lastErr = url + ' http ' + r.status; await sleep(800); continue; }
      const j = await r.json(); if (!Array.isArray(j) || j.length !== calls.length || j.some((x) => x.error || x.result === undefined)) { lastErr = url + ' bad batch'; await sleep(800); continue; }
      const m = new Map(j.map((x) => [x.id, x.result])); return { url, res: calls.map((c) => m.get(c.id)) };
    } catch (e) { lastErr = url + ' ' + e.message; await sleep(800); }
  }
  throw new Error('all servers failed: ' + lastErr);
}
(async () => {
  const out = []; const used = {}; let block = null;
  for (let i = 0; i < items.length; i += 12) {
    const chunk = items.slice(i, i + 12); const calls = []; let id = 1;
    calls.push({ jsonrpc: '2.0', id: id++, method: 'eth_blockNumber', params: [] });
    for (const it of chunk) {
      calls.push({ jsonrpc: '2.0', id: id++, method: 'eth_getCode', params: [it.a, 'latest'] });
      calls.push({ jsonrpc: '2.0', id: id++, method: 'eth_getTransactionCount', params: [it.a, 'latest'] });
      calls.push({ jsonrpc: '2.0', id: id++, method: 'eth_getBalance', params: [it.a, 'latest'] });
      calls.push({ jsonrpc: '2.0', id: id++, method: 'eth_call', params: [{ to: it.contract, data: '0x70a08231000000000000000000000000' + it.a.slice(2) }, 'latest'] });
    }
    const { url, res } = await batch(calls); used[url] = (used[url] || 0) + 1; block = parseInt(res[0], 16);
    chunk.forEach((it, k) => { const code = res[1 + 4 * k]; const kind = code === '0x' ? 'eoa' : (code.length === 48 && code.startsWith('0xef0100') ? 'eoa_7702_delegated' : 'contract'); out.push({ ...it, code_kind_now: kind, nonce_now: parseInt(res[2 + 4 * k], 16), eth_balance_now: Number(BigInt(res[3 + 4 * k])) / 1e18, token_balance_raw_now: BigInt(res[4 + 4 * k] === '0x' ? '0x0' : res[4 + 4 * k]).toString(), block }); });
    await sleep(600);
  }
  fs.writeFileSync(path.join(__dirname, ALL ? 'whale_rpc_all.json' : 'whale_rpc_now.json'), JSON.stringify({ fetched_at: new Date().toISOString(), block, servers_used: used, note: 'public keyless JSON-RPC; nonce = number of transactions ever sent by the wallet', wallets: out }, null, 1));
  console.log('wallets', out.length, 'block', block, JSON.stringify(used));
})().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
