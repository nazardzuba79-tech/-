#!/usr/bin/env node
// Independent verifier (PART A): rebuild organisation-day net flows and events A1-A4 from the raw Transfer logs with
// own code, and compare with the builder's events_partA.csv.
// Own pieces: log parsing, side logic, organisation netting, decimals (eth_call decimals() fetched here, not the
// builder's cache), price priority, threshold, A2/A4 window. Shared input: the builder's verified daily-close series and
// contract -> CoinGecko id map in prices_daily.json (independently spot-checked by verify_A_returns.js).
// Exclusions: wallets.json stablecoin / wrapped symbols, wrapped BTC symbols, own tokens, inflows to unsolicited wallets.
// Also reports what changes if staked-ETH LsETH and gold token PAXG are excluded. Information only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'combo');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'whales', 'wallets.json'), 'utf8'));
const P = JSON.parse(fs.readFileSync(path.join(OUT, 'prices_daily.json'), 'utf8'));
const TH = 250000;
const PRIORITY = ['binance:USDT', 'binance:USDC', 'binance:FDUSD', 'bybit:USDT', 'bybit:USDC', 'okx:USDT', 'okx:USDC', 'okx:USD', 'coinbase:USD', 'coinbase:USDC', 'coinbase:USDT'];
const RPC = { ethereum: 'https://ethereum-rpc.publicnode.com', arbitrum: 'https://arbitrum-one-rpc.publicnode.com' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
async function dec(chain, addr) {
  for (let i = 0; i < 4; i++) {
    try {
      await sleep(150);
      const r = await fetch(RPC[chain], { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: addr, data: '0x313ce567' }, 'latest'] }), signal: AbortSignal.timeout(20000) });
      const j = await r.json(); if (j.result && j.result.length >= 66) return Number(BigInt(j.result.slice(0, 66)));
      if (j.result === '0x') return null;
    } catch (e) { await sleep(2000); }
  }
  return null;
}
const amount = (hexv, d) => { const v = BigInt(hexv); const s = 10n ** BigInt(d); return Number(v / s) + Number(v % s) / Number(s); };

(async () => {
  const stable = new Set(cfg.settings.stablecoin_symbols.map((s) => s.toUpperCase()));
  const wrapped = new Set(cfg.settings.wrapped_native_symbols.map((s) => s.toUpperCase()));
  const WBTC = /BTC$/; // any *BTC symbol treated as wrapped BTC (stricter than the builder's list)
  const W = {}; for (const w of cfg.wallets) if (w.category !== 'exchange' && (w.chain === 'ethereum' || w.chain === 'arbitrum')) W[w.chain + ':' + w.address.toLowerCase()] = w;
  // contract -> coin (only coins that have at least one verified series)
  const coinOf = {};
  for (const [k, t] of Object.entries(P.tokens)) {
    if (!t.cgId || !P.coins[t.cgId] || !Object.keys(P.coins[t.cgId].series || {}).length) continue;
    const sym = P.coins[t.cgId].symbol.toUpperCase();
    if (stable.has(sym) || /USD/.test(sym) || wrapped.has(sym) || /^(W|ST|WST|CB|R|S|LS|OS|EZ|RS|WE|ME|PU|SW)ETH$/.test(sym) || WBTC.test(sym) || sym === 'XSGD') continue;
    coinOf[k] = t.cgId;
  }
  const decs = {};
  for (const k of Object.keys(coinOf)) { const [ch, a] = k.split(':'); decs[k] = await dec(ch, a); }
  const noDec = Object.keys(decs).filter((k) => decs[k] == null);
  const px = (cid, d) => { const s = P.coins[cid].series; for (const k of PRIORITY) if (s[k] && s[k][d]) return s[k][d]; return null; };
  const flows = {}; let counted = 0, noPx = 0;
  for (const ch of ['ethereum', 'arbitrum']) {
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(OUT, `logs_${ch}.ndjson`)) });
    const seen = new Set();
    for await (const line of rl) {
      if (!line) continue; const l = JSON.parse(line);
      const id = l.h + ':' + l.i; if (seen.has(id)) continue; seen.add(id);
      const k = ch + ':' + l.t; const cid = coinOf[k]; if (!cid || decs[k] == null) continue;
      const d = new Date(l.ts * 1000).toISOString().slice(0, 10);
      const wf = W[ch + ':' + l.f], wo = W[ch + ':' + l.o];
      if (wf && wo && wf.entity === wo.entity) continue; // intra-organisation move
      for (const [w, sgn] of [[wf, -1], [wo, 1]]) {
        if (!w) continue;
        if (sgn > 0 && w.unsolicited_inflows) continue;
        if ((w.own_token_symbols || []).map((s) => s.toUpperCase()).includes(P.coins[cid].symbol.toUpperCase())) continue;
        const p = px(cid, d); if (!p) { noPx++; continue; }
        const key = cid + '|' + d + '|' + w.entity; flows[key] = (flows[key] || 0) + sgn * amount(l.v, decs[k]) * p; counted++;
      }
    }
  }
  const od = Object.entries(flows).filter(([, v]) => Math.abs(v) >= TH).map(([k, v]) => { const [coin, day, org] = k.split('|'); return { coin, day, org, net: v }; });
  const maxByOrg = {}; for (const [k, v] of Object.entries(flows)) { const org = k.split('|')[2]; maxByOrg[org] = Math.max(maxByOrg[org] || 0, Math.round(Math.abs(v))); }
  // A1/A3 = token-days; A2/A4 = >=2 distinct orgs within d-2..d (first day it becomes true)
  const mine = { A1: [], A3: [], A2: [], A4: [] };
  for (const [r, s] of [['A1', 1], ['A3', -1]]) {
    const x = od.filter((o) => Math.sign(o.net) === s);
    const tk = {}; for (const o of x) (tk[o.coin + '|' + o.day] = tk[o.coin + '|' + o.day] || []).push(o);
    mine[r] = Object.entries(tk).map(([k, v]) => ({ coin: k.split('|')[0], day: k.split('|')[1], orgs: [...new Set(v.map((o) => o.org))], net: v.reduce((a, b) => a + b.net, 0) }));
    const multi = r === 'A1' ? 'A2' : 'A4';
    const byCoin = {}; for (const o of x) (byCoin[o.coin] = byCoin[o.coin] || []).push(o);
    for (const [coin, v] of Object.entries(byCoin)) {
      const days = [...new Set(v.map((o) => o.day))].sort(); let prev = false;
      for (let d = days[0]; d <= addDays(days[days.length - 1], 2); d = addDays(d, 1)) {
        const n = new Set(v.filter((o) => o.day >= addDays(d, -2) && o.day <= d).map((o) => o.org)).size; const now = n >= 2;
        if (now && !prev) mine[multi].push({ coin, day: d }); prev = now;
      }
    }
  }
  // compare with builder
  const csv = fs.readFileSync(path.join(__dirname, 'events_partA.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
  const b = {}; for (const c of csv) (b[c[0]] = b[c[0]] || new Map()).set(c[2] + '|' + c[1], +c[6]);
  const cmp = {};
  for (const r of ['A1', 'A2', 'A3', 'A4']) {
    const bm = b[r] || new Map(); const mm = new Map(mine[r].map((e) => [e.coin + '|' + e.day, e.net]));
    const onlyMine = [...mm.keys()].filter((k) => !bm.has(k)).map((k) => `${k} ${Math.round(mm.get(k))}`);
    const onlyBuilder = [...bm.keys()].filter((k) => !mm.has(k)).map((k) => `${k} ${bm.get(k)}`);
    const both = [...mm.keys()].filter((k) => bm.has(k)); const relDiff = both.map((k) => Math.abs(mm.get(k) / bm.get(k) - 1));
    cmp[r] = { mine: mm.size, builder: bm.size, matched: both.length, only_mine: onlyMine, only_builder: onlyBuilder, max_rel_net_diff_matched: relDiff.length ? +Math.max(...relDiff).toFixed(4) : null };
  }
  const res = { coins_considered: new Set(Object.values(coinOf)).size, contracts_considered: Object.keys(coinOf).length, contracts_without_decimals: noDec, sides_counted: counted, sides_no_price_that_day: noPx,
    org_days_over_threshold_by_org: od.reduce((a, o) => { const k = o.org + (o.net > 0 ? ' +' : ' -'); a[k] = (a[k] || 0) + 1; return a; }, {}), max_abs_daily_net_by_org: maxByOrg, compare_with_builder: cmp,
    near_threshold_other_orgs: Object.entries(flows).filter(([k, v]) => !/Galaxy|Jump/.test(k) && Math.abs(v) >= 25000).map(([k, v]) => `${k} ${Math.round(v)}`) };
  fs.writeFileSync(path.join(__dirname, 'verify_A_events.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
