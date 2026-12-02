#!/usr/bin/env node
// Verifier: independent recomputation of the "usual level" behind replay alerts (W1 tokens, W5), past days only.
// Reads the raw backfill (../exports/big/combo/logs_*.ndjson, prices_daily.json) with its own aggregation code and
// compares with alerts.js replayBackfill(). Only A.classify (the token class rule) is reused. Prints a table; writes nothing.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const A = require('./alerts.js');

const BF = path.join(__dirname, '..', 'exports', 'big', 'combo');
const EXQ = { binance: ['USDT', 'USDC', 'FDUSD'], bybit: ['USDT', 'USDC'], okx: ['USDT', 'USDC', 'USD'], coinbase: ['USD', 'USDC', 'USDT'] };
const q = (s, p) => s[Math.max(0, Math.ceil(p * s.length) - 1)];

(async () => {
  const P = JSON.parse(fs.readFileSync(path.join(BF, 'prices_daily.json'), 'utf8'));
  const dec = JSON.parse(fs.readFileSync(path.join(BF, 'decimals_cache.json'), 'utf8'));
  const tc = JSON.parse(fs.readFileSync(path.join(__dirname, 'token_cache.json'), 'utf8'));
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'wallets.json'), 'utf8'));
  const byKey = {}; const cnt = {};
  for (const w of cfg.wallets) {
    const e = w.entity || w.label; byKey[w.chain + ':' + w.address.toLowerCase()] = { e, cat: w.category, uns: !!w.unsolicited_inflows, own: new Set((w.own_token_symbols || []).map((s) => s.toUpperCase())) };
    (cnt[e] = cnt[e] || {})[w.category] = (cnt[e][w.category] || 0) + 1;
  }
  const price = (cg, d) => { const c = P.coins[cg]; if (!c || !c.series) return null; for (const ex of ['binance', 'bybit', 'okx', 'coinbase']) for (const qq of EXQ[ex]) { const s = c.series[ex + ':' + qq]; if (s && s[d]) return s[d]; } return null; };
  const days = {}; const seen = new Set(); let noDec = 0;
  for (const ck of ['ethereum', 'arbitrum']) {
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(BF, `logs_${ck}.ndjson`)) });
    for await (const line of rl) {
      if (!line) continue; const l = JSON.parse(line);
      const k = ck + ':' + l.h + ':' + l.i; if (seen.has(k)) continue; seen.add(k);
      const d = new Date(l.ts * 1000).toISOString().slice(0, 10); if (d < '2025-06-01' || d > '2026-11-30' || l.f === l.o) continue;
      const ti = P.tokens[ck + ':' + l.t]; if (!ti || !ti.cgId) continue;
      const sym = String(ti.symbol || '').toUpperCase(); const p = price(ti.cgId, d);
      if (A.classify(sym, p, P.eth[d], P.btc[d]) !== 'token' || p == null) continue;
      const dd = dec[ck + ':' + l.t] ?? (tc[ck] && tc[ck][l.t] && tc[ck][l.t].decimals); if (dd == null) { noDec++; continue; }
      const usd = Number(BigInt(l.v)) / 10 ** dd * p;
      for (const [a, s] of [[l.f, -1], [l.o, 1]]) {
        const w = byKey[ck + ':' + a]; if (!w || w.cat === 'exchange' || (s > 0 && w.uns) || w.own.has(sym)) continue;
        const x = ((days[d] = days[d] || {})[w.e] = days[d][w.e] || {})[ti.cgId] || (days[d][w.e][ti.cgId] = { net: 0, in: 0, out: 0 });
        x.net += s * usd; if (s > 0) x.in += usd; else x.out += usd;
      }
    }
  }
  const r = await A.replayBackfill(null, null);
  const checks = r.alerts.filter((a) => a.type === 'W1' || a.type === 'W5');
  let bad = 0;
  console.log('day        type entity          token                     usd_alert   usd_mine    p99_past   p99_all    max_past   touched sized verdict');
  for (const a of checks) {
    const past = []; const all = []; let touched = false, sized = false;
    for (const [d, ents] of Object.entries(days)) for (const [tok, x] of Object.entries(ents[a.entity] || {})) {
      if (Math.max(x.in, x.out) < 1000) { if (d < a.at && Math.abs(x.net) >= 250000 && tok === a.token) sized = true; continue; }
      all.push(Math.abs(x.net)); if (d < a.at) { past.push(Math.abs(x.net)); if (tok === a.token) touched = true; if (tok === a.token && Math.abs(x.net) >= 250000) sized = true; }
    }
    past.sort((x, y) => x - y); all.sort((x, y) => x - y);
    const mine = days[a.at] && days[a.at][a.entity] && days[a.at][a.entity][a.token] ? days[a.at][a.entity][a.token].net : 0;
    const p99p = past.length ? q(past, 0.99) : null, p99a = q(all, 0.99);
    const v = Math.abs(mine); let ok;
    if (a.type === 'W5') ok = !touched && mine >= 250000;
    else if (a.reason === 'new_size') ok = !sized && v >= 250000 && v < Math.max(250000, p99p || 0);
    else ok = v >= Math.max(250000, p99p || 0);
    ok = ok && Math.abs(Math.round(mine) - a.usd) <= Math.max(2, Math.abs(a.usd) * 0.001);
    if (!ok) bad++;
    const f = (n) => (n == null ? '-' : Math.round(n).toString()).padStart(10);
    console.log(`${a.at} ${a.type}   ${a.entity.padEnd(15)} ${a.token.slice(0, 25).padEnd(25)} ${f(a.usd)} ${f(mine)} ${f(p99p)} ${f(p99a)} ${f(past[past.length - 1])}  ${String(touched).padEnd(7)} ${String(sized).padEnd(5)} ${ok ? 'OK' : 'MISMATCH'} ${a.reason || ''}`);
  }
  console.log(`checked ${checks.length}, mismatches ${bad}, logs without decimals skipped ${noDec}`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e.stack); process.exit(2); });
