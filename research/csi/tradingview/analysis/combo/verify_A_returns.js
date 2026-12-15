#!/usr/bin/env node
// Independent verifier (PART A): recompute event 7-day returns from raw public exchange daily candles fetched here
// (own fetch, not the builder's candle cache). Entry = close of day d+1 (UTC daily candle), exit = close of entry+7.
// Excess = r_token - r_BTC (Binance BTCUSDT), trade result long = excess - 0.003, short = -excess - 0.003.
// 20 events are drawn at random with a fixed seed (the required sample); every other event is also recomputed.
// Also checks that no pair EARLIER in the plan's priority order had candles on both days (pair choice).
// Information only. Public endpoints, no keys, paced requests.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const CSV = path.join(__dirname, 'events_partA.csv');
const COST = 0.003, H = 7, SEED = 20261202;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
const ms = (d) => Date.parse(d + 'T00:00:00Z');
function parseCsv(txt) {
  const lines = txt.trim().split(/\r?\n/); const head = lines[0].split(',');
  return lines.slice(1).map((ln) => { const out = []; let cur = '', q = false; for (const ch of ln) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return Object.fromEntries(head.map((h, i) => [h, out[i]])); });
}
let lastCall = {};
async function getJson(url, host, gap = 300) {
  for (let i = 0; i < 5; i++) {
    const w = (lastCall[host] || 0) + gap - Date.now(); if (w > 0) await sleep(w); lastCall[host] = Date.now();
    try {
      const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': 'research-verifier/1.0' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 || r.status >= 500) { await sleep(5000 * (i + 1)); continue; }
      return { status: r.status, j: await r.json() };
    } catch (e) { await sleep(3000 * (i + 1)); }
  }
  throw new Error('failed ' + url);
}
// returns {day: close} for days a..b inclusive
async function closes(ex, base, q, a, b) {
  const out = {};
  if (ex === 'binance') {
    const { j } = await getJson(`https://api.binance.com/api/v3/klines?symbol=${base}${q}&interval=1d&startTime=${ms(a)}&endTime=${ms(b)}&limit=100`, 'binance');
    if (Array.isArray(j)) for (const k of j) out[new Date(k[0]).toISOString().slice(0, 10)] = +k[4];
  } else if (ex === 'bybit') {
    const { j } = await getJson(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${base}${q}&interval=D&start=${ms(a)}&end=${ms(b)}&limit=100`, 'bybit');
    if (j && j.result && Array.isArray(j.result.list)) for (const k of j.result.list) out[new Date(+k[0]).toISOString().slice(0, 10)] = +k[4];
  } else if (ex === 'okx') {
    const { j } = await getJson(`https://www.okx.com/api/v5/market/history-candles?instId=${base}-${q}&bar=1Dutc&after=${ms(b) + 1}&before=${ms(a) - 1}&limit=100`, 'okx');
    if (j && Array.isArray(j.data)) for (const k of j.data) out[new Date(+k[0]).toISOString().slice(0, 10)] = +k[4];
  } else if (ex === 'coinbase') {
    const { status, j } = await getJson(`https://api.exchange.coinbase.com/products/${base}-${q}/candles?granularity=86400&start=${a}T00:00:00Z&end=${b}T00:00:00Z`, 'coinbase', 400);
    if (status === 200 && Array.isArray(j)) for (const k of j) out[new Date(k[0] * 1000).toISOString().slice(0, 10)] = +k[4];
  }
  return out;
}
// seeded RNG (mulberry32)
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PRIORITY = [['binance', 'USDT'], ['binance', 'USDC'], ['binance', 'FDUSD'], ['bybit', 'USDT'], ['bybit', 'USDC'], ['okx', 'USDT'], ['okx', 'USDC'], ['okx', 'USD'], ['coinbase', 'USD'], ['coinbase', 'USDC'], ['coinbase', 'USDT']];

(async () => {
  const ev = parseCsv(fs.readFileSync(CSV, 'utf8')).filter((x) => x.r_7 !== '');
  const R = rng(SEED); const idx = [...ev.keys()];
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const sample = new Set(idx.slice(0, 20));
  const btcCache = {};
  const rows = []; let maxDiff = 0;
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]; const entry = addDays(e.day, 1), exit = addDays(entry, H);
    if (entry !== e.entry_day) throw new Error('entry day mismatch ' + e.day);
    const [ex, q] = e.pair_7.split(':');
    const c = await closes(ex, e.symbol, q, entry, exit);
    const key = entry + exit; if (!btcCache[key]) btcCache[key] = await closes('binance', 'BTC', 'USDT', entry, exit);
    const b = btcCache[key];
    const r = c[entry] && c[exit] ? c[exit] / c[entry] - 1 : null; const rb = b[entry] && b[exit] ? b[exit] / b[entry] - 1 : null;
    const side = e.rule === 'A1' || e.rule === 'A2' ? 1 : -1;
    const net = r != null && rb != null ? side * (r - rb) - COST : null;
    const d = net == null ? null : Math.abs(net - +e.excess_net_7); if (d != null) maxDiff = Math.max(maxDiff, d);
    // pair priority check: any earlier pair in priority with both candles?
    let earlier = null;
    for (const [pe, pq] of PRIORITY) {
      if (pe === ex && pq === q) break;
      if (pq === e.symbol) continue;
      const cc = await closes(pe, e.symbol, pq, entry, exit);
      if (cc[entry] && cc[exit]) { earlier = `${pe}:${pq} entry ${cc[entry]} (builder pair ${c[entry]})`; break; }
    }
    rows.push({ sample: sample.has(i), rule: e.rule, day: e.day, symbol: e.symbol, pair: e.pair_7, split: e.split, my_r: r, builder_r: +e.r_7, my_rbtc: rb, builder_rbtc: +e.rbtc_7, my_net: net, builder_net: +e.excess_net_7, abs_diff: d, earlier_priority_pair_with_data: earlier });
    process.stdout.write(`${i + 1}/${ev.length} ${e.rule} ${e.day} ${e.symbol} ${e.pair_7} mine ${net == null ? 'NA' : net.toFixed(5)} builder ${e.excess_net_7}${earlier ? ' EARLIER:' + earlier : ''}\n`);
  }
  const st = (xs) => { const n = xs.length; const m = xs.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return { n, mean_pct: +(m * 100).toFixed(3), t: +(m / (sd / Math.sqrt(n))).toFixed(3) }; };
  const summary = {
    seed: SEED, sample_events: rows.filter((x) => x.sample).map((x) => `${x.rule} ${x.day} ${x.symbol}`),
    sample_max_abs_diff: Math.max(...rows.filter((x) => x.sample && x.abs_diff != null).map((x) => x.abs_diff)),
    all_max_abs_diff: maxDiff, not_recomputable: rows.filter((x) => x.my_net == null).map((x) => `${x.rule} ${x.day} ${x.symbol} ${x.pair}`),
    earlier_pair_available: rows.filter((x) => x.earlier_priority_pair_with_data).map((x) => `${x.rule} ${x.day} ${x.symbol}: ${x.earlier_priority_pair_with_data}`),
    holdout_from_my_candles: Object.fromEntries(['A1', 'A3'].map((ru) => [ru, st(rows.filter((x) => x.rule === ru && x.split === 'holdout' && x.my_net != null).map((x) => x.my_net))])),
  };
  fs.writeFileSync(path.join(__dirname, 'verify_A_returns.json'), JSON.stringify({ summary, rows }, null, 1));
  console.log(JSON.stringify(summary, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
