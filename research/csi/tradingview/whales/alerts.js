#!/usr/bin/env node
// Whale alerts: a short notification when a watched wallet does something far outside its own usual range.
// INFORMATION ONLY. It never trades, never signs anything, uses no exchange keys. The last research
// (../RESULTS_COMBINATIONS_UA.md) found no profitable whale rule; alerts say so and never say buy or sell.
//
// Meant to run every hour (Windows Task Scheduler "CSI Whale Alerts"). One run:
//   1. reads ERC-20 Transfer logs of the watched wallets (wallets.json) for the last 2 hours with watch.js functions
//      (overlap with the previous run is removed by chain + tx hash + log index);
//   2. reads native ETH + WETH balances of every watched Ethereum / Arbitrum / Base address at the confirmed block of
//      that chain's log scan and turns the change since the previous run (at most 3 hours earlier) into one ETH flow.
//      WETH9 wraps/unwraps emit Deposit/Withdrawal, not Transfer, so ETH and WETH are counted together from balances
//      and WETH Transfer logs of watched wallets are skipped. A suspicious read (0 after non-zero, or a big jump) is
//      re-read from another endpoint and skipped if the two differ; if many wallets of one chain jump at once, the
//      whole chain's balance step is skipped and the old balances kept;
//   3. keeps hourly net flows per organisation and token for 72 hours in alerts_state.json (local, not in git) and
//      writes finished UTC days into history_daily.json (rolling "usual level", 400 days);
//   4. compares the last 24 hours (72 hours for W2) with the usual level from the past only: baseline.json
//      (18-month backfill, built by baseline.js) plus history_daily.json;
//   5. writes ALERTS_UA.md, alerts_last.json, alerts.log and delivers new alerts through notify.js.
// Alert types (thresholds in T below, chosen once, see README_UA.md "Сповіщення"):
//   W1 organisation (not exchange): 24h net of one token (or native ETH) >= max(own 99th percentile, 250k $),
//      or >= 250k $ of a token it never moved for 250k $ in a day before.
//   W2 two or more organisations net-receive (or net-give) the same token within 72h, each >= 250k $.
//   W3 public figure / project treasury: 24h net of any asset >= max(own 99th percentile over all asset-days, 100k $).
//   W1 "new size" and W5 need 90 days of history on the chain of the flow: the 18-month backfill covers only Ethereum
//   and Arbitrum, so a flow seen only on Base waits for 90 days of live history on Base.
//   W4 exchange: 24h net of stablecoins / ETH / wrapped BTC beyond its own rolling 99th percentile (>= 1M $),
//      only after 30 usable days of history.
//   W5 fund / market maker receives >= 250k $ of an exchange-listed token it had never moved (>= 1,000 $ a day) before.
// Usage:
//   node alerts.js                       normal hourly run (delivers)
//   node alerts.js --dry                 same check, prints what would fire, writes and delivers nothing
//   node alerts.js --test-notify         one test notification through every configured channel, then exit
//   node alerts.js --replay 2025-09-01..2026-11-30   run the alert logic over the local 18-month backfill, print only
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const W = require('./watch.js');

const DIR = __dirname;
const ROOT = path.resolve(DIR, '..');
const BACKFILL_DIR = path.join(ROOT, 'exports', 'big', 'combo');
const F = {
  state: path.join(DIR, 'alerts_state.json'),
  history: path.join(DIR, 'history_daily.json'),
  baseline: path.join(DIR, 'baseline.json'),
  md: path.join(DIR, 'ALERTS_UA.md'),
  last: path.join(DIR, 'alerts_last.json'),
  log: path.join(DIR, 'alerts.log'),
  tokenCache: path.join(DIR, 'token_cache.json'),
  lock: path.join(DIR, 'alerts.lock'),
};

// Thresholds, chosen once from the principle "own 99th percentile and a dollar floor" (never fitted to prices).
const T = {
  Q: 0.99,
  W1_FLOOR: 250000, W2_FLOOR: 250000, W3_FLOOR: 100000, W4_FLOOR: 1000000, W5_FLOOR: 250000,
  ACTIVE_MIN: 1000, // a token-day counts as "active" (and the token as "touched") from 1,000 $ moved
  MIN_HISTORY_DAYS: 90, // W1 "new size" and W5 "new token" need at least this many days of token history
  W4_MIN_DAYS: 30, NATIVE_MIN_DAYS: 30, // rolling history needed before exchange / native ETH comparisons
  SCAN_HOURS: 2, BUCKET_KEEP_H: 74, NATIVE_MAX_GAP_H: 3, DAY_MIN_HOURS: 20, FINALIZE_AFTER_H: 3,
  COOLDOWN_H: { W1: 24, W2: 72, W3: 24, W4: 24, W5: 24 },
  KEEP_FIRED_DAYS: 30, HISTORY_CAP_DAYS: 400, LIST_MAX: 50, MAX_NOTIFY: 5,
  NATIVE_JUMP_SHARE: 0.5, // a balance change >= W1_FLOOR and > 50% of the previous balance is re-read from another endpoint
  NATIVE_GUARD_MIN: 2, // ... and if more than a third of one chain's wallets (at least 2) move >= ACTIVE_MIN at once, or
  // at least 2 of them read exactly 0 after a non-zero balance, that chain's balance step is skipped and the old balances
  // are kept (a bad or unsynced node is more likely than a real event; the next run within 3 hours catches up)
  LOCK_STALE_MIN: 20, // another run holding alerts.lock for less than this many minutes means "still running"
};
const TYPES = ['W1', 'W2', 'W3', 'W4', 'W5'];
const PRIORITY = { W2: 0, W5: 1, W1: 2, W4: 3, W3: 4 };
const ORG_CATS = ['fund', 'market maker', 'project treasury', 'public figure / politically connected'];
const GROUPS = ['grp:stable', 'grp:eth', 'grp:btc'];
const NATIVE = 'native-eth';
const LIVE_CHAINS = ['ethereum', 'arbitrum', 'base'];
const HISTORY_CHAINS = ['ethereum', 'arbitrum']; // chains of the 18-month backfill
// WETH9-style contracts: counted together with native ETH from balances (they emit Deposit/Withdrawal, not Transfer)
const WETH = { ethereum: '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', arbitrum: '0x82af49447d8a07e3bd95bd0d56f35241523fbab1', base: '0x4200000000000000000000000000000000000006' };
const EXPLORER = { ethereum: 'https://etherscan.io', arbitrum: 'https://arbiscan.io', base: 'https://basescan.org' };

// Exchange (W4) assets: a fixed contract list, so the 60-day balance bootstrap (baseline.js) and the hourly log count
// measure the same thing. [group, symbol, decimals]; symbols and decimals are checked on chain by baseline.js.
const W4_TOKENS = {
  ethereum: {
    '0xdac17f958d2ee523a2206206994597c13d831ec7': ['grp:stable', 'USDT', 6],
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': ['grp:stable', 'USDC', 6],
    '0x6b175474e89094c44da98b954eedeac495271d0f': ['grp:stable', 'DAI', 18],
    '0xdc035d45d973e3ec169d2276ddab16f1e407384f': ['grp:stable', 'USDS', 18],
    '0xc5f0f7b66764f6ec8c8dff7ba683102295e16409': ['grp:stable', 'FDUSD', 18],
    '0x6c3ea9036406852006290770bedfcaba0e23a0e8': ['grp:stable', 'PYUSD', 6],
    '0x8d0d000ee44948fc98c9b98a4fa4921476f08b0d': ['grp:stable', 'USD1', 18],
    '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': ['grp:eth', 'WETH', 18],
    '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599': ['grp:btc', 'WBTC', 8],
    '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf': ['grp:btc', 'CBBTC', 8],
  },
  arbitrum: {
    '0xaf88d065e77c8cc2239327c5edb3a432268e5831': ['grp:stable', 'USDC', 6],
    '0xff970a61a04b1ca14834a43f5de4533ebddb5cc8': ['grp:stable', 'USDC', 6], // bridged USDC.e (symbol() says USDC)
    '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': ['grp:stable', 'USD0', 6], // USDT on Arbitrum, renamed USDT0 (symbol() says USD₮0)
    '0x82af49447d8a07e3bd95bd0d56f35241523fbab1': ['grp:eth', 'WETH', 18],
    '0x2f2a2543b76a4166549f7aab2e75bef0aefc5b0f': ['grp:btc', 'WBTC', 8],
  },
  base: {
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': ['grp:stable', 'USDC', 6],
    '0x4200000000000000000000000000000000000006': ['grp:eth', 'WETH', 18],
    '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf': ['grp:btc', 'CBBTC', 8],
  },
};

// ---------- token classes (one rule for live and replay) ----------
const WRAPPED_BTC = ['WBTC', 'CBBTC', 'TBTC', 'LBTC', 'SOLVBTC', 'FBTC', 'EBTC', 'UNIBTC', 'PUMPBTC', 'BTCB', 'XSOLVBTC', 'KBTC', 'RENBTC', 'HBTC', 'SBTC', 'ENZOBTC', 'UBTC'];
const FIAT_STABLES = ['XSGD', 'EURS', 'EUROC', 'EURC', 'EURT', 'EURCV', 'EURE', 'AEUR', 'EURI', 'GYEN', 'JPYC', 'XIDR', 'BRZ', 'BRLA', 'CADC', 'TRYB', 'MXNB', 'ZCHF', 'GBPT', 'VCHF', 'VEUR', 'AUDD', 'XCHF'];
let SETTINGS = null;
function settings() {
  if (!SETTINGS) { const c = W.readJson(path.join(DIR, 'wallets.json'), {}); SETTINGS = c.settings || {}; }
  return SETTINGS;
}
// 'stable' (USD), 'fiat' (other currency stablecoin, not valued), 'wrapped-eth', 'wrapped-btc' or 'token'.
function classify(symbol, price, ethUsd, btcUsd) {
  const s = String(symbol || '').toUpperCase(); const st = settings();
  if (FIAT_STABLES.includes(s)) return 'fiat';
  if ((st.stablecoin_symbols || []).map((x) => x.toUpperCase()).includes(s)) return s.startsWith('EUR') ? 'fiat' : 'stable';
  if (/USD/.test(s) && price != null && price > 0.97 && price < 1.03) return 'stable';
  if ((st.wrapped_native_symbols || []).map((x) => x.toUpperCase()).includes(s) || /^(W|ST|WST|CB|R|S)ETH$/.test(s)) return 'wrapped-eth';
  if (WRAPPED_BTC.includes(s)) return 'wrapped-btc';
  if (/ETH/.test(s) && price && ethUsd && price / ethUsd > 0.8 && price / ethUsd < 1.6) return 'wrapped-eth';
  if (/BTC/.test(s) && price && btcUsd && price / btcUsd > 0.8 && price / btcUsd < 1.25) return 'wrapped-btc';
  return 'token';
}

// ---------- small helpers ----------
const HOUR = 3600 * 1000, DAY = 24 * HOUR;
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const hourOf = (ms) => new Date(Math.floor(ms / HOUR) * HOUR).toISOString().slice(0, 13) + ':00Z';
const addDays = (d, n) => dayOf(Date.parse(d + 'T00:00:00Z') + n * DAY);
const sig3 = (x) => (x === 0 ? 0 : Number(x.toPrecision(3)));
function writeJsonAtomic(file, obj, pretty = 1) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, pretty) + '\n', 'utf8'); fs.renameSync(tmp, file); }
function logLine(text) {
  try { if (fs.existsSync(F.log) && fs.statSync(F.log).size > 2 * 1024 * 1024) fs.renameSync(F.log, F.log + '.old'); fs.appendFileSync(F.log, `${new Date().toISOString().replace(/\.\d+Z$/, 'Z')} ${text}\n`, 'utf8'); } catch (e) { /* logging never breaks a run */ }
}
function quantile(sortedAsc, q) { const n = sortedAsc.length; if (!n) return null; return sortedAsc[Math.max(0, Math.ceil(q * n) - 1)]; }
function fmtUsd(x) {
  const a = Math.abs(x); const f = (v, d) => v.toFixed(d).replace('.', ',');
  if (a >= 1e9) return `${f(a / 1e9, 2)} млрд $`;
  if (a >= 1e6) return `${f(a / 1e6, a >= 1e8 ? 0 : 1)} млн $`;
  if (a >= 1e3) return `${f(a / 1e3, 0)} тис. $`;
  return `${f(a, 0)} $`;
}
const monthUa = (d) => (d ? `${d.slice(5, 7)}.${d.slice(0, 4)}` : '—');
const dateUa = (d) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '—');
// "з 06.2025" for the 18-month history; "з 02.12.2026, мережа Base" for a chain that has only live history
const sinceUa = (a) => (a.chain_note ? `з ${dateUa(a.since)}, мережа ${a.chain_note}` : `з ${monthUa(a.since)}`);
const orgsUa = (n) => (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'організації' : 'організацій');

// ---------- flows: DayData = { nets: { entity: { tokenKey: { net, in, out, cls, top } } }, meta: { tokenKey: {symbol, exchanges} } } ----------
function newDayData() { return { nets: {}, meta: {} }; }
function addFlow(D, entity, key, signedUsd, cls, top) {
  const e = (D.nets[entity] = D.nets[entity] || {});
  const x = e[key] || (e[key] = { net: 0, in: 0, out: 0, cls, top: null });
  x.net += signedUsd; if (signedUsd > 0) x.in += signedUsd; else x.out -= signedUsd;
  if (top && (!x.top || Math.abs(top.u) > Math.abs(x.top.u))) x.top = top;
}
function mergeDays(list) { // sum several DayData (for the 72h view in replay)
  const D = newDayData();
  for (const d of list) {
    if (!d) continue; Object.assign(D.meta, d.meta || {});
    for (const [e, toks] of Object.entries(d.nets)) for (const [k, x] of Object.entries(toks)) {
      const t = (D.nets[e] = D.nets[e] || {})[k] || (D.nets[e][k] = { net: 0, in: 0, out: 0, cls: x.cls, top: null });
      t.net += x.net; t.in += x.in; t.out += x.out; if (x.top && (!t.top || Math.abs(x.top.u) > Math.abs(t.top.u))) t.top = x.top;
    }
  }
  return D;
}
// History entry -> flow ({net, gross, cls}); history stores [net, gross] for class 'token', native ETH and exchange
// groups, and [net, gross, cls] for an organisation's other classes (stable, wrapped-eth, wrapped-btc).
function normEntry(key, x) {
  if (Array.isArray(x)) return { net: x[0], gross: x[1], cls: x[2] || (key === NATIVE ? 'native' : key.startsWith('grp:') ? 'group' : 'token') };
  return { net: x.net, gross: Math.max(x.in, x.out), cls: key === NATIVE ? 'native' : key.startsWith('grp:') ? 'group' : x.cls };
}

// ---------- the "usual level", from the past only ----------
class View {
  constructor() { this.vals = {}; this.sortedCache = {}; this.sized = {}; this.touched = {}; this.activeDays = {}; this.tokenDays = 0; this.nativeDays = 0; this.exchangeDays = 0; this.firstTokenDay = null; this.firstExchangeDay = null; this.firstNativeDay = null; }
  push(k, v) { (this.vals[k] = this.vals[k] || []).push(v); delete this.sortedCache[k]; }
  sorted(k) { if (!this.sortedCache[k]) this.sortedCache[k] = [...(this.vals[k] || [])].sort((a, b) => a - b); return this.sortedCache[k]; }
  p(entity, kind, q) { return quantile(this.sorted(entity + '|' + kind), q); }
  max(entity, kind) { const s = this.sorted(entity + '|' + kind); return s.length ? s[s.length - 1] : null; }
  count(entity, kind) { return (this.vals[entity + '|' + kind] || []).length; }
  share(entity, kind, v) { const s = this.sorted(entity + '|' + kind); if (!s.length) return null; let i = 0; while (i < s.length && s[i] < v) i++; return i / s.length; }
  isSized(e, k) { return !!(this.sized[e] && this.sized[e].has(k)); }
  isTouched(e, k) { return !!(this.touched[e] && this.touched[e].has(k)); }
  // kinds: { tokens, native, exchange } = which parts of this day are complete; exchangeEntities are zero-filled.
  addDay(day, nets, kinds, cats) {
    if (kinds.tokens) { this.tokenDays++; if (!this.firstTokenDay || day < this.firstTokenDay) this.firstTokenDay = day; }
    if (kinds.native) { this.nativeDays++; if (!this.firstNativeDay || day < this.firstNativeDay) this.firstNativeDay = day; }
    if (kinds.exchange) {
      this.exchangeDays++; if (!this.firstExchangeDay || day < this.firstExchangeDay) this.firstExchangeDay = day;
      for (const [e, c] of Object.entries(cats)) if (c === 'exchange') for (const g of GROUPS) { const x = nets[e] && nets[e][g]; this.push(e + '|' + g, Math.abs(x ? normEntry(g, x).net : 0)); }
    }
    for (const [e, toks] of Object.entries(nets)) {
      if (!cats[e] || cats[e] === 'exchange') continue;
      let active = false;
      for (const [k, raw] of Object.entries(toks)) {
        const x = normEntry(k, raw);
        // pool 'any' (W3): |net| of every active asset-day of any class (token, stablecoin, wrapped, native ETH)
        if (x.cls === 'native') {
          if (kinds.native && Math.abs(x.net) >= T.ACTIVE_MIN) { this.push(e + '|native', Math.abs(x.net)); this.push(e + '|any', Math.abs(x.net)); }
          continue;
        }
        if (!kinds.tokens || x.cls === 'group' || x.cls === 'fiat') continue;
        if (x.gross >= T.ACTIVE_MIN) this.push(e + '|any', Math.abs(x.net));
        if (x.cls === 'token') {
          if (x.gross >= T.ACTIVE_MIN) { (this.touched[e] = this.touched[e] || new Set()).add(k); this.push(e + '|tok', Math.abs(x.net)); active = true; }
          if (Math.abs(x.net) >= T.W1_FLOOR) (this.sized[e] = this.sized[e] || new Set()).add(k);
        }
      }
      if (active) this.activeDays[e] = (this.activeDays[e] || 0) + 1;
    }
  }
  static fromBaseline(b) {
    const v = new View(); if (!b || !b.orgs) return v;
    for (const [e, o] of Object.entries(b.orgs)) {
      v.vals[e + '|tok'] = [...(o.token_day_abs_net_usd || [])];
      v.vals[e + '|any'] = [...(o.any_day_abs_net_usd || [])];
      v.sized[e] = new Set(o.tokens_sized || []); v.touched[e] = new Set(o.tokens_touched || []); v.activeDays[e] = o.active_days || 0;
    }
    v.tokenDays = b.backfill ? b.backfill.days : 0; v.firstTokenDay = b.backfill ? b.backfill.from : null;
    return v;
  }
}

// ---------- the alert rules (one function for live and replay) ----------
// ctx: { d24, d72, view, cats, meta, nowMs, label }
function evaluate(ctx) {
  const { d24, d72, view, cats } = ctx; const out = []; const meta = ctx.meta || {};
  const sym = (k) => (k === NATIVE ? 'ETH' : (meta[k] && meta[k].symbol) || k);
  const exs = (k) => (meta[k] && meta[k].exchanges) || [];
  // W2: two or more organisations, same token, same direction, 72h
  const grp = {};
  for (const [e, toks] of Object.entries(d72.nets)) {
    if (!cats[e] || cats[e] === 'exchange') continue;
    for (const [k, x] of Object.entries(toks)) {
      if (x.cls !== 'token' || Math.abs(x.net) < T.W2_FLOOR) continue;
      const dir = x.net > 0 ? 'in' : 'out'; (grp[k + '|' + dir] = grp[k + '|' + dir] || []).push({ entity: e, net: x.net, top: x.top });
    }
  }
  for (const [kd, list] of Object.entries(grp)) {
    if (list.length < 2) continue; const [k, dir] = kd.split('|');
    list.sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    const top = list.map((x) => x.top).filter(Boolean).sort((a, b) => Math.abs(b.u) - Math.abs(a.u))[0] || null;
    out.push({ type: 'W2', key: `W2|${k}|${dir}`, token: k, symbol: sym(k), exchanges: exs(k), dir, usd: list.reduce((s, x) => s + x.net, 0), entities: list.map((x) => ({ entity: x.entity, category: cats[x.entity], usd: Math.round(x.net) })), top });
  }
  // W1, W3, W5: one organisation, 24h
  const histOk = view.tokenDays >= T.MIN_HISTORY_DAYS;
  for (const [e, toks] of Object.entries(d24.nets)) {
    const cat = cats[e]; if (!cat || cat === 'exchange') continue;
    for (const [k, x] of Object.entries(toks)) {
      const v = Math.abs(x.net); if (v < Math.min(T.W1_FLOOR, T.W3_FLOOR, T.W5_FLOOR)) continue;
      const dir = x.net > 0 ? 'in' : 'out';
      const base = { entity: e, category: cat, token: k, symbol: sym(k), exchanges: exs(k), dir, usd: x.net, top: x.top };
      if (x.cls === 'token') {
        // "never before" needs history on the chain of the flow: a flow seen only outside the backfill chains (Base)
        // waits for T.MIN_HISTORY_DAYS of live history there and then says since when and on which chain
        let newOk = histOk, since = view.firstTokenDay, chainNote = null;
        if (Array.isArray(x.chains) && x.chains.length && x.chains.every((c) => !HISTORY_CHAINS.includes(c))) {
          const starts = x.chains.map((c) => (ctx.chainSince || {})[c] || null);
          const start = starts.includes(null) ? null : starts.sort().pop();
          newOk = !!start && (ctx.nowMs - Date.parse(start + 'T00:00:00Z')) / DAY >= T.MIN_HISTORY_DAYS;
          since = start; chainNote = x.chains.map((c) => W.CHAIN_UA[c] || c).join(', ');
        }
        const nb = { ...base, since, chain_note: chainNote };
        if ((cat === 'fund' || cat === 'market maker') && newOk && x.net >= T.W5_FLOOR && !view.isTouched(e, k)) out.push({ type: 'W5', key: `W5|${e}|${k}`, ...nb });
        const p99 = view.p(e, 'tok', T.Q); const thr = Math.max(T.W1_FLOOR, p99 || 0);
        if (v >= thr) out.push({ type: 'W1', key: `W1|${e}|${k}|${dir}`, ...(p99 != null ? base : nb), reason: p99 != null ? 'p99' : newOk ? 'new_size' : 'floor', p99, max: view.max(e, 'tok'), share: view.share(e, 'tok', v), n: view.count(e, 'tok'), since: p99 != null ? view.firstTokenDay : since });
        else if (newOk && v >= T.W1_FLOOR && !view.isSized(e, k)) out.push({ type: 'W1', key: `W1|${e}|${k}|${dir}`, ...nb, reason: 'new_size', p99 });
      } else if (x.cls === 'native' && view.nativeDays >= T.NATIVE_MIN_DAYS) {
        const p99 = view.p(e, 'native', T.Q); const thr = Math.max(T.W1_FLOOR, p99 || 0);
        if (v >= thr) out.push({ type: 'W1', key: `W1|${e}|${k}|${dir}`, ...base, reason: p99 != null ? 'p99_native' : 'quiet_native', p99, max: view.max(e, 'native'), share: view.share(e, 'native', v), n: view.count(e, 'native'), since: view.firstNativeDay, days: view.nativeDays });
      }
      if (cat === 'project treasury' || cat === 'public figure / politically connected') {
        // W3: beyond this wallet's own usual level over all its active asset-days (any class), and >= 100k $
        const p99a = view.p(e, 'any', T.Q);
        if (v >= Math.max(T.W3_FLOOR, p99a || 0)) out.push({ type: 'W3', key: `W3|${e}|${k}|${dir}`, ...base, cls: x.cls, p99: p99a, max: view.max(e, 'any'), share: view.share(e, 'any', v), n: view.count(e, 'any'), since: view.firstTokenDay || view.firstNativeDay });
      }
    }
  }
  // W4: exchanges, rolling own 99th percentile
  if (view.exchangeDays >= T.W4_MIN_DAYS) {
    for (const [e, c] of Object.entries(cats)) {
      if (c !== 'exchange') continue;
      for (const g of GROUPS) {
        const x = d24.nets[e] && d24.nets[e][g]; if (!x) continue;
        const v = Math.abs(x.net); const p99 = view.p(e, g, T.Q); const thr = Math.max(T.W4_FLOOR, p99 || 0);
        if (v >= thr) out.push({ type: 'W4', key: `W4|${e}|${g}|${x.net > 0 ? 'in' : 'out'}`, entity: e, category: c, token: g, symbol: g, dir: x.net > 0 ? 'in' : 'out', usd: x.net, top: x.top, p99, max: view.max(e, g), days: view.exchangeDays, since: view.firstExchangeDay });
      }
    }
  }
  // one alert per organisation + token + direction: W2 > W5 > W1 > W4 > W3
  out.sort((a, b) => PRIORITY[a.type] - PRIORITY[b.type] || Math.abs(b.usd) - Math.abs(a.usd));
  const covered = new Set(); const res = [];
  for (const a of out) {
    const ids = a.type === 'W2' ? a.entities.map((x) => `${x.entity}|${a.token}|${a.dir}`) : [`${a.entity}|${a.token}|${a.dir}`];
    if (a.type !== 'W2' && ids.some((id) => covered.has(id))) continue;
    ids.forEach((id) => covered.add(id)); res.push(a);
  }
  return res;
}
// fires once: a key that fired less than its cooldown ago is dropped
function admit(cands, fired, nowMs) {
  const res = [];
  for (const a of cands) { const last = fired[a.key]; if (last != null && nowMs - last < T.COOLDOWN_H[a.type] * HOUR) continue; fired[a.key] = nowMs; res.push(a); }
  return res;
}

// ---------- plain Ukrainian text ----------
const CAT_UA = { fund: 'фонд', 'market maker': 'маркет-мейкер', exchange: 'біржа', 'project treasury': 'скарбниця проєкту', 'public figure / politically connected': 'публічна особа / політично пов’язані' };
const GROUP_UA = { 'grp:stable': 'стейблкоїнів (USDT, USDC тощо)', 'grp:eth': 'ETH (разом з WETH)', 'grp:btc': 'обгорнутого BTC (WBTC, cbBTC)' };
// The A1 test (../RESULTS_COMBINATIONS_UA.md): held-back part 20 cases -5.43%, earlier part 28 cases +1.05% (7 days vs BTC).
const NOTE_IN = 'На відкладеній частині історії (20 випадків) токен після великих надходжень до маркетмейкерів у середньому падав відносно BTC (−5,4% за 7 днів); на ранішій частині (28 випадків) було +1,05%.';
const NOTE_OUT = 'В історії після великих віддач стійкої закономірності в ціні не знайдено (на рівні випадковості).';
const NOT_SIGNAL = 'Це інформація, не сигнал.';
function linkOf(top) { if (!top || !EXPLORER[top.c]) return null; if (top.h) return `${EXPLORER[top.c]}/tx/${top.h}`; if (top.a) return `${EXPLORER[top.c]}/address/${top.a}`; return null; }
function textOf(a) {
  const verb = a.dir === 'in' ? 'отримав' : 'віддав';
  const ex = a.exchanges && a.exchanges.length ? ` Торгується: ${a.exchanges.join(', ')}.` : '';
  const since = monthUa(a.since);
  // the A1 finding is about market makers receiving tokens; native ETH is not a token of that test
  const mmNote = (cat) => (a.token === NATIVE ? '' : a.dir === 'in' && cat === 'market maker' ? ' ' + NOTE_IN : a.dir === 'out' ? ' ' + NOTE_OUT : '');
  let t;
  // name the class next to the symbol, so a token called "ETH" is not read as native ETH
  const CLS_UA = { 'wrapped-eth': 'обгорнутий або застейканий ETH', 'wrapped-btc': 'обгорнутий BTC', stable: 'стейблкоїн' };
  const assetOf = () => (a.token === NATIVE ? 'ETH (разом з WETH)' : CLS_UA[a.cls] ? `токена ${a.symbol} (${CLS_UA[a.cls]})` : a.symbol);
  if (a.type === 'W1') {
    const asset = assetOf();
    let why;
    if (a.reason === 'new_size') why = `раніше (${sinceUa(a)}) він ніколи не рухав цей токен на таку суму за добу`;
    else if (a.reason === 'quiet_native') why = `за попередні ${a.days} днів спостереження помітних рухів ETH у нього не було`;
    else if (a.reason === 'floor') why = `історії для порівняння ще немає${a.chain_note ? ` (мережа ${a.chain_note})` : ''}, спрацював поріг 250 тис. $`;
    else if (a.max != null && Math.abs(a.usd) > a.max) why = `це більше, ніж будь-коли з ${since}`;
    else why = `це більше, ніж у ${Math.max(99, Math.floor((a.share || 0.99) * 100))}% його днів з рухами ${a.token === NATIVE ? 'ETH' : 'токенів'} з ${since}`;
    t = `Кит: ${a.entity} (${CAT_UA[a.category] || a.category}) ${verb} ${fmtUsd(a.usd)} ${asset} за 24 год — ${why}.${ex}${mmNote(a.category)}`;
  } else if (a.type === 'W2') {
    const who = a.entities.map((x) => `${x.entity} (${fmtUsd(x.usd)})`).join(', ');
    const n = a.entities.length; const mm = a.entities.some((x) => x.category === 'market maker');
    t = `Кити разом: ${n} ${orgsUa(n)} ${a.dir === 'in' ? 'отримали' : 'віддали'} ${a.symbol} за 72 год: ${who}. За 18 місяців історії такого не траплялося жодного разу.${ex}${a.dir === 'in' ? (mm ? ' ' + NOTE_IN : '') : ' ' + NOTE_OUT}`;
  } else if (a.type === 'W3') {
    const asset = assetOf();
    let why;
    if (a.p99 == null) why = 'історії для порівняння ще немає, спрацював поріг 100 тис. $';
    else if (a.max != null && Math.abs(a.usd) > a.max) why = `це більше, ніж будь-коли з ${since}`;
    else why = `це більше, ніж у ${Math.max(99, Math.floor((a.share || 0.99) * 100))}% днів з рухами цього гаманця з ${since}`;
    t = `Помітний гаманець: ${a.entity} (${CAT_UA[a.category] || a.category}) ${verb} ${fmtUsd(a.usd)} ${asset} за 24 год — ${why}.${a.cls === 'token' ? ex : ''}`;
  } else if (a.type === 'W4') {
    const what = GROUP_UA[a.token] || a.token;
    const lvl = a.max != null && Math.abs(a.usd) > a.max ? `більше, ніж будь-коли за час спостереження (днів: ${a.days})` : `більше, ніж у 99% днів спостереження (днів: ${a.days})`;
    const hint = a.token === 'grp:stable' ? 'Стейблкоїни на біржу заводять і для купівлі, і для інших цілей; показник грубий' : 'Надходження на біржу часто готують до продажу, але показник грубий';
    t = a.dir === 'in'
      ? `Біржа: на відстежувані гаманці ${a.entity} за 24 год надійшло на ${fmtUsd(a.usd)} ${what} більше, ніж виведено — ${lvl}. ${hint}: ми бачимо лише кілька гаманців біржі.`
      : `Біржа: з відстежуваних гаманців ${a.entity} за 24 год виведено на ${fmtUsd(a.usd)} ${what} більше, ніж надійшло — ${lvl}. Показник грубий: це можуть бути перекази між власними гаманцями біржі.`;
  } else if (a.type === 'W5') {
    t = `Новий токен у кита: ${a.entity} (${CAT_UA[a.category] || a.category}) отримав ${fmtUsd(a.usd)} ${a.symbol} за 24 год, а раніше (${sinceUa(a)}) цей токен у нього не рухався.${ex}${a.category === 'market maker' ? ' ' + NOTE_IN : ''}`;
  }
  return `${t} ${NOT_SIGNAL}`;
}
function record(a, atIso, extra = {}) {
  const link = linkOf(a.top);
  return { key: a.key, type: a.type, at: atIso, entity: a.entity || null, category: a.category || null, entities: a.entities || null, token: a.token, symbol: a.token === NATIVE ? 'ETH' : a.symbol,
    direction: a.dir, usd: Math.round(a.usd), reason: a.reason || null, exchanges: a.exchanges || [], link, text: textOf(a) + (link ? ' ' + link : ''), ...extra };
}

// ---------- entities ----------
function entities(wallets) {
  const cnt = {}; for (const w of wallets) { const c = (cnt[w.entity] = cnt[w.entity] || {}); c[w.category] = (c[w.category] || 0) + 1; }
  const cats = {}; for (const [e, c] of Object.entries(cnt)) cats[e] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  const byKey = {}; for (const w of wallets) byKey[w.chain + ':' + w.address] = w;
  return { cats, byKey };
}

// ---------- 18-month backfill (local, git-ignored; built by ../analysis/combo/a_backfill_logs.js and a_prices.js) ----------
async function loadBackfill(log = () => {}) {
  const P = W.readJson(path.join(BACKFILL_DIR, 'prices_daily.json'), null);
  if (!P) throw new Error('немає локальної історії ' + path.join(BACKFILL_DIR, 'prices_daily.json'));
  const { wallets } = W.loadWallets(() => {});
  const { cats, byKey } = entities(wallets);
  const decCache = W.readJson(path.join(BACKFILL_DIR, 'decimals_cache.json'), {});
  const tokenCache = W.readJson(F.tokenCache, {});
  let tokenCacheDirty = false;
  async function decimals(ck, contract) {
    const k = ck + ':' + contract;
    if (decCache[k] != null) return decCache[k];
    const core = W.CORE_TOKENS[ck] && W.CORE_TOKENS[ck][contract]; if (core) return core.decimals;
    const w4 = W4_TOKENS[ck] && W4_TOKENS[ck][contract]; if (w4) return w4[2];
    const tc = tokenCache[ck] && tokenCache[ck][contract]; if (tc && Number.isInteger(tc.decimals)) return tc.decimals;
    const m = await W.tokenMeta(ck, contract, tokenCache); tokenCacheDirty = true; return m.decimals ?? null;
  }
  const EXQ = { binance: ['USDT', 'USDC', 'FDUSD'], bybit: ['USDT', 'USDC'], okx: ['USDT', 'USDC', 'USD'], coinbase: ['USD', 'USDC', 'USDT'] };
  const valCache = {};
  function valueOn(tinfo, d) { // -> { p, cls, symbol, exchanges } or null
    const ck = tinfo.cgId + '|' + d; if (valCache[ck] !== undefined) return valCache[ck];
    const sym = String(tinfo.symbol || '').toUpperCase(); const coin = P.coins[tinfo.cgId];
    let p = null; const exs = [];
    if (coin && coin.series) for (const ex of W.EXCHANGES) for (const q of EXQ[ex]) { const s = coin.series[`${ex}:${q}`]; if (s && s[d]) { if (p == null) p = s[d]; if (!exs.includes(W.EX_NAME[ex])) exs.push(W.EX_NAME[ex]); } }
    const cls = classify(sym, p, P.eth[d], P.btc[d]);
    let r = null;
    if (cls === 'token') r = p != null ? { p, cls, symbol: sym, exchanges: exs } : null;
    else if (cls === 'stable') r = { p: 1, cls, symbol: sym, exchanges: [] };
    else if (cls === 'wrapped-eth') { const v = p ?? (['WETH', 'ETH', 'STETH'].includes(sym) ? P.eth[d] : null); r = v ? { p: v, cls, symbol: sym, exchanges: [] } : null; }
    else if (cls === 'wrapped-btc') { const v = p ?? (['WBTC', 'CBBTC', 'TBTC', 'LBTC', 'BTCB'].includes(sym) ? P.btc[d] : null); r = v ? { p: v, cls, symbol: sym, exchanges: [] } : null; }
    return (valCache[ck] = r);
  }
  const days = {}; const seen = new Set(); const C = { logs: 0, duplicates: 0, sides: 0, unvalued: 0 };
  let first = null, last = null;
  for (const ck of ['ethereum', 'arbitrum']) {
    const f = path.join(BACKFILL_DIR, `logs_${ck}.ndjson`); if (!fs.existsSync(f)) continue;
    const rl = readline.createInterface({ input: fs.createReadStream(f) });
    for await (const line of rl) {
      if (!line) continue; const l = JSON.parse(line); C.logs++;
      const key = ck + ':' + l.h + ':' + l.i; if (seen.has(key)) { C.duplicates++; continue; } seen.add(key);
      const d = dayOf(l.ts * 1000); if (d < '2025-06-01' || d > '2026-11-30') continue;
      if (!first || d < first) first = d; if (!last || d > last) last = d;
      if (l.f === l.o) continue;
      const tinfo = P.tokens[ck + ':' + l.t]; if (!tinfo || !tinfo.cgId) continue;
      for (const [addr, sign] of [[l.f, -1], [l.o, +1]]) {
        const w = byKey[ck + ':' + addr]; if (!w || w.category === 'exchange') continue;
        if (sign > 0 && w.unsolicited_inflows) continue;
        if (w.own.has(String(tinfo.symbol || '').toUpperCase())) continue;
        const v = valueOn(tinfo, d); if (!v || v.cls === 'fiat') { C.unvalued++; continue; }
        const dec = await decimals(ck, l.t); if (dec == null) { C.unvalued++; continue; }
        const usdAbs = W.formatUnits(BigInt(l.v), dec) * v.p;
        const D = days[d] || (days[d] = newDayData());
        addFlow(D, w.entity, tinfo.cgId, sign * usdAbs, v.cls, { u: sign * usdAbs, c: ck, h: l.h });
        D.meta[tinfo.cgId] = { symbol: v.symbol, exchanges: v.exchanges };
        C.sides++;
      }
    }
  }
  if (tokenCacheDirty) W.writeJson(F.tokenCache, tokenCache);
  log(`backfill: logs ${C.logs}, sides counted ${C.sides}, days ${first}..${last}`);
  return { days, cats, from: first, to: last, counts: C };
}

// Walk forward over days; the view only holds days before the evaluated day. Returns fired alerts.
function walk(dayList, getDay, cats, opts) {
  const view = opts.view || new View(); const fired = {}; const alerts = [];
  for (let i = 0; i < dayList.length; i++) {
    const d = dayList[i]; const D = getDay(d);
    if (i >= opts.warmup && (!opts.from || d >= opts.from) && (!opts.to || d <= opts.to)) {
      const d72 = mergeDays([getDay(addDays(d, -2)), getDay(addDays(d, -1)), D]);
      const nowMs = Date.parse(d + 'T00:00:00Z') + DAY;
      const meta = Object.assign({}, d72.meta);
      const cands = evaluate({ d24: D || newDayData(), d72, view, cats, meta, nowMs });
      for (const a of admit(cands.filter((x) => !opts.types || opts.types.includes(x.type)), fired, nowMs)) alerts.push(record(a, d, { replay: true }));
    }
    if (D) view.addDay(d, D.nets, opts.kinds, cats); else view.addDay(d, {}, opts.kinds, cats);
  }
  return { alerts, view };
}
function daysBetween(a, b) { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; }
function summarize(alerts, nDays) {
  const by = Object.fromEntries(TYPES.map((t) => [t, alerts.filter((a) => a.type === t).length]));
  return { days: nDays, total: alerts.length, by_type: by, per_week: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, nDays ? Math.round((v / nDays) * 7 * 100) / 100 : null])), per_week_total: nDays ? Math.round((alerts.length / nDays) * 7 * 100) / 100 : null };
}
// Replay over the 18-month backfill (tokens of organisations: W1 tokens, W2, W3 tokens/stablecoins, W5).
async function replayBackfill(from, to, log = () => {}) {
  const B = await loadBackfill(log);
  const all = daysBetween(B.from, B.to);
  const warmEnd = all[Math.min(T.MIN_HISTORY_DAYS, all.length - 1)];
  const f = !from || from < warmEnd ? warmEnd : from; const t = !to || to > B.to ? B.to : to;
  const { alerts } = walk(all, (d) => B.days[d], B.cats, { warmup: T.MIN_HISTORY_DAYS, from: f, to: t, kinds: { tokens: true } });
  return { from: f, to: t, warmup_until: warmEnd, alerts, summary: summarize(alerts, daysBetween(f, t).length) };
}
// Replay over the balance bootstrap in history_daily.json (native ETH: W1/W3; exchanges: W4). First 30 days learn only.
function replayBootstrap(history, cats) {
  const ds = Object.keys(history.days || {}).filter((d) => history.days[d].src === 'bootstrap').sort();
  if (ds.length <= T.W4_MIN_DAYS) return null;
  const toDay = (d) => { const h = history.days[d]; if (!h) return null; const D = newDayData(); for (const [e, toks] of Object.entries(h.nets)) for (const [k, x] of Object.entries(toks)) { const n = normEntry(k, x); addFlow(D, e, k, n.net, n.cls, null); } return D; };
  const { alerts } = walk(ds, toDay, cats, { warmup: T.W4_MIN_DAYS, kinds: { native: true, exchange: true } });
  return { from: ds[T.W4_MIN_DAYS], to: ds[ds.length - 1], alerts, summary: summarize(alerts, ds.length - T.W4_MIN_DAYS) };
}

// ---------- live run ----------
function freshState() { return { schema: 'whale-alerts-state/1', seen: {}, buckets: {}, meta: {}, native: {}, hours: {}, fired: {}, chain_since: {} }; }
async function ethBtcUsd(log) {
  const t = await W.binanceTickers(log);
  let eth = t && t.ETHUSDT, btc = t && t.BTCUSDT;
  if (!eth || !btc) { const p = await W.coinGeckoPrices(['ethereum', 'bitcoin'], log); eth = eth || (p.ethereum && p.ethereum.usd); btc = btc || (p.bitcoin && p.bitcoin.usd); }
  return { eth: eth || null, btc: btc || null, tickers: t };
}
// Prices, listing on the 4 exchanges and class for the tokens of organisations (watch.js method, 10% CoinGecko check).
async function priceTokens(tokens, tickers, px, log) {
  if (!Object.keys(tokens).length) return { source: 'не потрібні' };
  const cg = await W.loadCoinGeckoMap(log);
  const books = await W.loadExchangeBooks(log, tickers);
  const tokenCache = W.readJson(F.tokenCache, {});
  for (const t of Object.values(tokens)) {
    const core = W.CORE_TOKENS[t.chain] && W.CORE_TOKENS[t.chain][t.contract];
    const cgE = cg.map && cg.map[W.CHAINS[t.chain].cgPlatform] ? cg.map[W.CHAINS[t.chain].cgPlatform][t.contract] : null;
    t.cgId = cgE ? cgE.id : core ? core.cgId : null; t.cgSymbol = cgE ? cgE.symbol : core ? core.symbol : null;
  }
  const ids = [...new Set(Object.values(tokens).filter((t) => t.cgId).map((t) => t.cgId))];
  const cgp = ids.length ? await W.coinGeckoPrices(ids, log) : {};
  for (const t of Object.values(tokens)) {
    t.price = null; t.exchanges = [];
    if (!t.cgId) continue;
    const core = W.CORE_TOKENS[t.chain] && W.CORE_TOKENS[t.chain][t.contract];
    const m = core ? { symbol: core.symbol, decimals: core.decimals } : await W.tokenMeta(t.chain, t.contract, tokenCache);
    t.decimals = m.decimals; t.symbol = W.cleanSymbol((t.cgSymbol || m.symbol || '?')).toUpperCase();
    const c = cgp[t.cgId];
    const found = [];
    if (c || core) for (const k of W.EXCHANGES) { const x = await W.exchangeMatch(k, t.symbol, c ? c.usd : null, books[k]); if (x) found.push(x); }
    t.exchanges = found.map((x) => W.EX_NAME[x.exchange]);
    t.price = found.length ? found[0].price : c ? c.usd : null;
    if (t.decimals == null) t.price = null;
    t.cls = classify(t.symbol, t.price, px.eth, px.btc);
    if (t.cls === 'token' && !found.length) t.price = null; // only tokens that trade on Binance, Bybit, OKX or Coinbase
    if (t.cls === 'fiat') t.price = null;
  }
  W.writeJson(F.tokenCache, tokenCache);
  return { source: cg.source, exchanges: Object.fromEntries(W.EXCHANGES.map((k) => [k, books[k].ok])) };
}
function bucketAdd(state, entity, key, hourIso, signedUsd, cls, top) {
  const e = (state.buckets[entity] = state.buckets[entity] || {}); const k = (e[key] = e[key] || {});
  const b = k[hourIso] || (k[hourIso] = { n: 0, i: 0, o: 0, c: cls, t: null, ch: [] });
  b.n += signedUsd; if (signedUsd > 0) b.i += signedUsd; else b.o -= signedUsd;
  if (top && (!b.t || Math.abs(top.u) > Math.abs(b.t.u))) b.t = top;
  if (top && top.c) { b.ch = b.ch || []; if (!b.ch.includes(top.c)) b.ch.push(top.c); } // chains of this flow
}
function windowData(state, fromMs, toMs) {
  const D = newDayData(); D.meta = state.meta;
  for (const [e, toks] of Object.entries(state.buckets)) for (const [k, hs] of Object.entries(toks)) for (const [h, b] of Object.entries(hs)) {
    const t = Date.parse(h); if (t < fromMs || t >= toMs) continue;
    const x = (D.nets[e] = D.nets[e] || {})[k] || (D.nets[e][k] = { net: 0, in: 0, out: 0, cls: b.c, top: null, chains: [] });
    x.net += b.n; x.in += b.i; x.out += b.o; if (b.t && (!x.top || Math.abs(b.t.u) > Math.abs(x.top.u))) x.top = b.t;
    for (const c of b.ch || (b.t && b.t.c ? [b.t.c] : [])) if (!x.chains.includes(c)) x.chains.push(c);
  }
  return D;
}
function liveView(baseline, history, cats) {
  const v = View.fromBaseline(baseline);
  const bEnd = baseline && baseline.backfill ? baseline.backfill.to : null;
  for (const d of Object.keys(history.days || {}).sort()) {
    const h = history.days[d];
    const full = h.src === 'bootstrap' || (h.hours && (h.hours.ethereum || 0) >= T.DAY_MIN_HOURS);
    if (!full) continue;
    const kinds = { tokens: h.kinds.includes('tokens') && (!bEnd || d > bEnd), native: h.kinds.includes('native'), exchange: h.kinds.includes('exchange') };
    v.addDay(d, h.nets, kinds, cats);
  }
  return v;
}
function finalizeDays(state, history, nowMs, cats) {
  const added = [];
  for (let dayStart = Math.floor((nowMs - 3 * DAY) / DAY) * DAY; dayStart + DAY + T.FINALIZE_AFTER_H * HOUR <= nowMs; dayStart += DAY) {
    const d = dayOf(dayStart); if (history.days[d]) continue;
    const hours = {}; for (const ck of LIVE_CHAINS) hours[ck] = (state.hours[ck] || []).filter((h) => h.startsWith(d)).length;
    if (!Object.values(hours).some((n) => n > 0)) continue;
    if (dayStart < nowMs - (T.BUCKET_KEEP_H - 2) * HOUR) continue; // buckets for that day are gone
    const D = windowData(state, dayStart, dayStart + DAY); const nets = {};
    for (const [e, toks] of Object.entries(D.nets)) for (const [k, x] of Object.entries(toks)) {
      const gross = Math.max(x.in, x.out);
      const keep = k.startsWith('grp:') ? cats[e] === 'exchange' : k === NATIVE ? Math.abs(x.net) >= T.ACTIVE_MIN : x.cls !== 'fiat' && gross >= T.ACTIVE_MIN;
      if (keep) (nets[e] = nets[e] || {})[k] = k.startsWith('grp:') || k === NATIVE || x.cls === 'token' ? [Math.round(x.net), Math.round(gross)] : [Math.round(x.net), Math.round(gross), x.cls];
    }
    history.days[d] = { src: 'live', kinds: ['tokens', 'native', 'exchange'], hours, nets };
    for (const [e, toks] of Object.entries(nets)) for (const k of Object.keys(toks)) if (!k.startsWith('grp:') && k !== NATIVE && state.meta[k]) history.meta[k] = { symbol: state.meta[k].symbol };
    added.push(d);
  }
  const ds = Object.keys(history.days).sort(); for (const d of ds.slice(0, Math.max(0, ds.length - T.HISTORY_CAP_DAYS))) delete history.days[d];
  return added;
}

// One wallet's native ETH and WETH balance at one block. Endpoints in the chain's order; with `avoid` (the endpoints of a
// first read) the other endpoints in reverse order, so a suspicious value is checked against a different server.
async function readOn(chain, eps, method, params) {
  let last = null;
  for (const ep of eps) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const v = await W.rpcOnce(ep, method, params, chain);
        if (typeof v !== 'string' || !/^0x[0-9a-fA-F]+$/.test(v)) { const err = new Error(`unexpected answer to ${method}`); err.kind = 'other'; throw err; }
        return { v, ep };
      } catch (e) { last = e; if (e.kind === 'rate' || e.kind === 'network') { await W.sleep(800 * 2 ** attempt); continue; } break; }
    }
  }
  throw last || new Error('no endpoint');
}
async function ethBalances(chain, address, weth, tag, avoid) {
  const eps = avoid ? chain.endpoints.slice().reverse().filter((e) => !avoid.includes(e)) : chain.endpoints;
  const a = await readOn(chain, eps, 'eth_getBalance', [address, tag]);
  const b = await readOn(chain, eps, 'eth_call', [{ to: weth, data: '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0') }, tag]);
  return { wei: BigInt(a.v), weth: BigInt(b.v), eps: [a.ep, b.ep] };
}
// alerts.lock: a second run (manual or scheduled) while one is still working would overwrite alerts_state.json
function takeLock() {
  for (let i = 0; i < 2; i++) {
    try { const fd = fs.openSync(F.lock, 'wx'); fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`); fs.closeSync(fd); return true; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let age; try { age = Date.now() - fs.statSync(F.lock).mtimeMs; } catch (e2) { continue; } // removed meanwhile: try again
      if (age < T.LOCK_STALE_MIN * 60 * 1000) return false;
      try { fs.unlinkSync(F.lock); } catch (e3) { /* another run took it over */ } // stale lock of a crashed run
    }
  }
  return false;
}
function releaseLock() { try { fs.unlinkSync(F.lock); } catch (e) { /* already gone */ } }

async function live(opts) {
  const dry = !!opts.dry; const t0 = Date.now(); const nowIso = W.nowIso();
  const lines = []; const log = (s) => { lines.push(s); if (!opts.quiet) console.log(s); logLine((dry ? '[dry] ' : '') + s); };
  log(`=== перевірка ${nowIso}${dry ? ' (без надсилання і без запису)' : ''} ===`);
  const { wallets } = W.loadWallets(log);
  const { cats, byKey } = entities(wallets);
  let state = W.readJson(F.state, null); const freshStart = !state; if (!state) state = freshState();
  const history = W.readJson(F.history, { schema: 'whale-history/1', about: '', days: {}, meta: {} });
  const baseline = W.readJson(F.baseline, null);
  const prevLast = W.readJson(F.last, { alerts: [] });
  const nowMs = Date.now();

  // 1. logs, last 2 hours
  const byChain = {}; for (const w of wallets) if (LIVE_CHAINS.includes(w.chain)) (byChain[w.chain] = byChain[w.chain] || []).push(w);
  const chainRes = await Promise.all(Object.entries(byChain).map(([ck, ws]) => W.collectChain(ck, ws, T.SCAN_HOURS, log, { native: false })));
  const px = await ethBtcUsd(log);
  const check = { at: nowIso, chains: {}, new_transfers: 0, counted_sides: 0, native_checked: 0, native_moves: 0, eth_usd: px.eth, btc_usd: px.btc };
  const newLogs = [];
  for (const c of chainRes) {
    check.chains[c.chain] = { ok: c.ok, error: c.error, from_block: c.from_block ?? null, to_block: c.to_block ?? null, from_time: c.from_time ?? null, to_time: c.to_time ?? null, transfers: c.logs.length };
    if (!c.ok) continue;
    const fromMs = Date.parse(c.from_time), toMs = Date.parse(c.to_time);
    const seen = (state.seen[c.chain] = state.seen[c.chain] || {});
    for (const [k, b] of Object.entries(seen)) if (b < c.from_block) delete seen[k];
    for (const l of c.logs) {
      const k = l.tx + ':' + l.li; if (seen[k] != null) continue; seen[k] = l.block;
      const ts = c.to_block > c.from_block ? fromMs + ((l.block - c.from_block) / (c.to_block - c.from_block)) * (toMs - fromMs) : toMs;
      newLogs.push({ ...l, chain: c.chain, ts });
    }
    const hs = new Set(state.hours[c.chain] || []);
    for (let h = Math.floor(fromMs / HOUR) * HOUR; h <= toMs; h += HOUR) if (h + HOUR / 2 >= fromMs && h + HOUR / 2 <= toMs) hs.add(hourOf(h));
    state.hours[c.chain] = [...hs].filter((h) => Date.parse(h) >= nowMs - 4 * DAY).sort();
    // first day of live history on this chain (Base has no 18-month backfill; W1 "new size" / W5 wait 90 days there)
    state.chain_since = state.chain_since || {};
    if (!state.chain_since[c.chain]) state.chain_since[c.chain] = (state.hours[c.chain][0] || nowIso).slice(0, 10);
  }
  check.new_transfers = newLogs.length;
  // WETH of watched wallets is counted from balances together with native ETH (step 3), never from Transfer logs
  const isWeth = (l) => WETH[l.chain] === l.token;

  // 2. prices for tokens of organisations; exchange assets use the fixed W4 list
  const tokens = {};
  for (const l of newLogs) {
    if (l.from === l.to || isWeth(l)) continue;
    const sides = [byKey[l.chain + ':' + l.from], byKey[l.chain + ':' + l.to]].filter(Boolean);
    if (sides.some((w) => w.category !== 'exchange')) { const k = l.chain + ':' + l.token; tokens[k] = tokens[k] || { chain: l.chain, contract: l.token }; }
  }
  const priceInfo = await priceTokens(tokens, px.tickers, px, log);
  for (const l of newLogs) {
    if (l.from === l.to || isWeth(l)) continue;
    for (const [addr, sign] of [[l.from, -1], [l.to, +1]]) {
      const w = byKey[l.chain + ':' + addr]; if (!w) continue;
      if (sign > 0 && w.unsolicited_inflows) continue;
      const hour = hourOf(l.ts);
      if (w.category === 'exchange') {
        const a = W4_TOKENS[l.chain] && W4_TOKENS[l.chain][l.token]; if (!a) continue;
        const unit = a[0] === 'grp:stable' ? 1 : a[0] === 'grp:eth' ? px.eth : px.btc; if (!unit) continue;
        const u = sign * W.formatUnits(l.raw, a[2]) * unit;
        bucketAdd(state, w.entity, a[0], hour, u, 'group', { u, c: l.chain, h: l.tx }); check.counted_sides++;
      } else {
        const t = tokens[l.chain + ':' + l.token]; if (!t || t.price == null || !t.cgId) continue;
        if (w.own.has(t.symbol)) continue;
        const u = sign * W.formatUnits(l.raw, t.decimals) * t.price;
        bucketAdd(state, w.entity, t.cgId, hour, u, t.cls, { u, c: l.chain, h: l.tx });
        state.meta[t.cgId] = { symbol: t.symbol, exchanges: t.exchanges, cls: t.cls }; check.counted_sides++;
      }
    }
  }

  // 3. native ETH + WETH: balance change since the previous run (at most 3 hours ago), read at the confirmed block of
  //    the log scan of that chain. A chain whose scan failed keeps its old balances (the next run catches up within 3 h).
  check.native_failed = 0; check.native_suspect_skipped = 0; check.native_chains_skipped = [];
  if (px.eth) {
    await Promise.all(chainRes.map(async (c) => {
      if (!c.ok || !WETH[c.chain] || c.to_block == null) return;
      const chain = W.CHAINS[c.chain]; const tag = W.hex(c.to_block); const ws = byChain[c.chain] || [];
      const rows = [];
      for (const w of ws) {
        const k = c.chain + ':' + w.address; const prev = state.native[k];
        let r; try { r = await ethBalances(chain, w.address, WETH[c.chain], tag, null); } catch (e) { check.native_failed++; continue; }
        check.native_checked++;
        const usable = prev && prev.weth != null && nowMs - prev.at <= T.NATIVE_MAX_GAP_H * HOUR && !(prev.block != null && c.to_block <= prev.block);
        if (!usable) {
          if (prev && prev.block != null && c.to_block <= prev.block) continue;
          // no usable previous balance: only a new reference is stored, but a zero read where a balance existed before
          // must be confirmed by another endpoint, otherwise one bad server would poison the reference for 3 hours
          const zeroSuspect = prev && ((r.wei === 0n && prev.wei !== '0') || (prev.weth != null && r.weth === 0n && prev.weth !== '0'));
          if (zeroSuspect) {
            let r2 = null; try { r2 = await ethBalances(chain, w.address, WETH[c.chain], tag, r.eps); } catch (e) { r2 = null; }
            if (!r2 || r2.wei !== r.wei || r2.weth !== r.weth) { check.native_suspect_skipped++; log(`${W.CHAIN_UA[c.chain] || c.chain}: ${w.entity} ${w.address}: нульовий залишок ETH/WETH не підтвердився іншим сервером; старий залишок збережено`); continue; }
          }
          rows.push({ w, k, r, delta: null }); continue;
        }
        const pWei = BigInt(prev.wei), pWeth = BigInt(prev.weth);
        const delta = W.formatUnits(r.wei + r.weth - pWei - pWeth, 18) * px.eth;
        const prevUsd = W.formatUnits(pWei + pWeth, 18) * px.eth;
        const suspect = (r.wei === 0n && pWei !== 0n) || (r.weth === 0n && pWeth !== 0n) || (Math.abs(delta) >= T.W1_FLOOR && Math.abs(delta) > T.NATIVE_JUMP_SHARE * prevUsd);
        if (suspect) { // read again from other endpoints; keep the old balance unless both reads agree
          let r2 = null; try { r2 = await ethBalances(chain, w.address, WETH[c.chain], tag, r.eps); } catch (e) { r2 = null; }
          if (!r2 || r2.wei !== r.wei || r2.weth !== r.weth) {
            check.native_suspect_skipped++;
            log(`${W.CHAIN_UA[c.chain] || c.chain}: ${w.entity} ${w.address}: підозрілий залишок ETH/WETH (зміна ${fmtUsd(delta)}), ${r2 ? 'друге читання з іншого сервера дало інше число' : 'друге читання не вдалося'}; гаманець пропущено, старий залишок збережено`);
            continue;
          }
        }
        rows.push({ w, k, r, delta, zeroed: (r.wei === 0n && pWei !== 0n) || (r.weth === 0n && pWeth !== 0n) });
      }
      // only alert-sized moves count toward the chain guard: on chains with 3-5 wallets ordinary 1,000 $ moves of an
      // exchange wallet would otherwise switch the whole chain off; a server failure shows up as big jumps or zeros
      const moved = rows.filter((x) => x.delta != null && Math.abs(x.delta) >= T.W1_FLOOR).length;
      const zeroed = rows.filter((x) => x.zeroed).length;
      if ((moved >= T.NATIVE_GUARD_MIN && moved > ws.length / 3) || zeroed >= T.NATIVE_GUARD_MIN) {
        check.native_chains_skipped.push(c.chain);
        log(`${W.CHAIN_UA[c.chain] || c.chain}: залишок ETH/WETH змінився одразу в ${moved} з ${ws.length} гаманців (обнулився в ${zeroed}); схоже на збій сервера, зміни ETH у цій мережі цього разу не враховано, старі залишки збережено`);
        return;
      }
      for (const { w, k, r, delta } of rows) {
        if (delta != null && Math.abs(delta) >= 1 && !(delta > 0 && w.unsolicited_inflows)) {
          bucketAdd(state, w.entity, w.category === 'exchange' ? 'grp:eth' : NATIVE, hourOf(nowMs), delta, w.category === 'exchange' ? 'group' : 'native', { u: delta, c: c.chain, a: w.address });
          if (Math.abs(delta) >= T.ACTIVE_MIN) check.native_moves++;
        }
        state.native[k] = { wei: r.wei.toString(), weth: r.weth.toString(), at: nowMs, block: c.to_block };
      }
    }));
  }
  for (const toks of Object.values(state.buckets)) for (const hs of Object.values(toks)) for (const h of Object.keys(hs)) if (Date.parse(h) < nowMs - T.BUCKET_KEEP_H * HOUR) delete hs[h];
  for (const [e, toks] of Object.entries(state.buckets)) { for (const [k, hs] of Object.entries(toks)) if (!Object.keys(hs).length) delete toks[k]; if (!Object.keys(toks).length) delete state.buckets[e]; }

  // 4. finished days into the rolling history, then compare with the usual level
  const addedDays = finalizeDays(state, history, nowMs, cats);
  const view = liveView(baseline, history, cats);
  const d24 = windowData(state, nowMs - DAY, nowMs + HOUR);
  const d72 = windowData(state, nowMs - 3 * DAY, nowMs + HOUR);
  const cands = evaluate({ d24, d72, view, cats, meta: state.meta, nowMs, chainSince: state.chain_since || {} });
  for (const [k, t] of Object.entries(state.fired)) if (nowMs - t > T.KEEP_FIRED_DAYS * DAY) delete state.fired[k];
  const fresh = admit(cands, state.fired, nowMs).map((a) => record(a, nowIso));
  check.w4 = { history_days: view.exchangeDays, needed: T.W4_MIN_DAYS, active: view.exchangeDays >= T.W4_MIN_DAYS };
  check.native_history_days = view.nativeDays; check.token_history_days = view.tokenDays;
  check.baseline = baseline ? { built_at: baseline.built_at, backfill: baseline.backfill ? `${baseline.backfill.from}..${baseline.backfill.to}` : null } : null;
  check.fresh_state = freshStart; check.days_added_to_history = addedDays; check.duration_s = Math.round((Date.now() - t0) / 1000);
  check.prices = priceInfo;
  log(`нових переказів ${check.new_transfers}, враховано сторін ${check.counted_sides}, ETH-балансів ${check.native_checked}, нових сповіщень ${fresh.length}`);
  for (const a of fresh) log(`СПОВІЩЕННЯ ${a.type}: ${a.text}`);

  if (dry) { log('Режим --dry: нічого не записано і не надіслано.'); return { ok: true, fresh, check }; }
  // 5. outputs, then delivery
  const all = [...fresh.slice().reverse(), ...(prevLast.alerts || [])].slice(0, T.LIST_MAX);
  writeJsonAtomic(F.state, state, 0);
  writeJsonAtomic(F.history, { ...history, schema: 'whale-history/1', about: 'Daily net USD per organisation (tokens of class token: [net, max(in,out)]; native ETH + WETH: [net, |net|]; other classes: [net, max(in,out), class]) and per exchange (grp:stable, grp:eth = native ETH + WETH, grp:btc): [net, max(in,out)]. src bootstrap = 60-day balance snapshots (baseline.js), live = alerts.js hourly scans; hours = scanned hours per chain (a live day is used only with >= 20 Ethereum hours). Past only; information only.', updated_at: nowIso }, 0);
  let delivery = { skipped: true };
  if (fresh.length) {
    const notify = require('./notify.js');
    const msgs = fresh.slice(0, T.MAX_NOTIFY).map((a) => ({ title: `CSI: кит (${a.type})`, body: a.text }));
    if (fresh.length > T.MAX_NOTIFY) msgs.push({ title: 'CSI: кити', body: `ще ${fresh.length - T.MAX_NOTIFY} сповіщень, див. ALERTS_UA.md` });
    delivery = await notify.send(msgs, { log });
  }
  check.delivery = delivery;
  const lastOut = { schema: 'whale-alerts/1', is_trade_signal: false, disclaimer: 'Information only. The 18-month test found no profitable whale rule; tokens that market makers received in size on average fell vs BTC over 7 days in the held-back part (-5.43%, 20 cases; the earlier part, 28 cases, was +1.05%). Not a buy or sell instruction.', generated_at: nowIso, thresholds: T, last_check: check, alerts: all };
  writeJsonAtomic(F.last, lastOut, 1);
  fs.writeFileSync(F.md, renderMd(lastOut, baseline), 'utf8');
  return { ok: true, fresh, check };
}

function kyivTime(iso) { return W.kyiv(iso); }
function renderMd(s, baseline) {
  const c = s.last_check; const L = [];
  L.push('# Сповіщення про китів');
  L.push('');
  L.push('> **Це інформація, а не сигнал для угоди.** Перевірка на історії за 18 місяців не знайшла вигідного правила «повторювати за китами». На відкладеній частині історії (20 випадків) токени, які маркетмейкери отримували великими сумами, далі в середньому падали відносно BTC (−5,4% за 7 днів); на ранішій частині (28 випадків) було +1,05%.');
  L.push('');
  L.push(`Остання перевірка: ${kyivTime(c.at)} (Київ). Перевіряється щогодини: перекази токенів за останні 2 години і зміна залишку ETH разом з WETH на ${c.native_checked} адресах.`);
  if (c.native_chains_skipped && c.native_chains_skipped.length) L.push(`- Зміну ETH цього разу не враховано в мережах: ${c.native_chains_skipped.map((k) => W.CHAIN_UA[k] || k).join(', ')} (схоже на збій сервера).`);
  if (c.native_suspect_skipped) L.push(`- Пропущено гаманців з підозрілим залишком ETH: ${c.native_suspect_skipped}.`);
  const ch = Object.entries(c.chains).map(([k, v]) => `${W.CHAIN_UA[k] || k} ${v.ok ? `(блоки ${v.from_block}–${v.to_block}, переказів ${v.transfers})` : '(не вдалося прочитати)'}`).join('; ');
  L.push(`- Мережі: ${ch}.`);
  L.push(`- Нових переказів: ${c.new_transfers}. Ціна ETH: ${c.eth_usd ? Math.round(c.eth_usd) + ' $' : 'невідома'}.`);
  L.push(`- Звичний рівень: ${baseline ? `історія 18 місяців (${baseline.backfill.from} — ${baseline.backfill.to})` : 'файл baseline.json відсутній, тому порівняння лише з власною історією'} плюс щоденна історія після цього.`);
  L.push(c.w4.active ? `- Біржі (W4): історії ${c.w4.history_days} днів, порівняння працює.` : `- Біржі (W4): історії лише ${c.w4.history_days} днів з потрібних ${c.w4.needed}, тому сповіщень про біржі ще немає.`);
  if (c.delivery && !c.delivery.skipped) L.push(`- Надіслано: на ноутбук ${c.delivery.toast ? c.delivery.toast.sent : 0}, у Telegram ${c.delivery.telegram && c.delivery.telegram.configured ? c.delivery.telegram.sent : 'не підключено'}.`);
  L.push('');
  L.push(`## Останні сповіщення (до ${T.LIST_MAX}, нові зверху)`);
  L.push('');
  if (!s.alerts.length) L.push('Поки що нічого незвичного.');
  for (const a of s.alerts) { L.push(`- **${kyivTime(a.at)}**, ${a.type}: ${a.text}`); }
  L.push('');
  L.push('## Що означають типи');
  L.push('');
  L.push('- **W1**: фонд, маркет-мейкер, скарбниця чи публічна особа за добу отримала або віддала токен (чи ETH разом з WETH) на суму, більшу, ніж у 99% її звичайних днів, і щонайменше 250 тис. $; або вперше рухає цей токен на таку суму.');
  L.push('- **W2**: дві або більше організації за 72 години отримали (або віддали) той самий токен, кожна від 250 тис. $. За 18 місяців такого не було жодного разу.');
  L.push('- **W3**: публічна особа (наприклад, World Liberty Financial, пов’язана з родиною Трампа) або скарбниця проєкту за добу рухає більше, ніж у 99% своїх днів з рухами (будь-що: токени, стейблкоїни, ETH), і щонайменше 100 тис. $.');
  L.push('- **W4**: на відстежувані гаманці біржі за добу надійшло (або з них виведено) стейблкоїнів, ETH чи BTC більше, ніж у 99% звичайних днів, і щонайменше 1 млн $.');
  L.push('- **W5**: фонд чи маркет-мейкер отримав від 250 тис. $ токена, який торгується на Binance, Bybit, OKX або Coinbase і якого в нього раніше не було.');
  L.push('');
  L.push('Докладно: `README_UA.md`, розділ «Сповіщення». Машинна версія: `alerts_last.json`.');
  L.push('');
  return L.join('\n');
}

// ---------- entry ----------
if (require.main !== module) {
  module.exports = { T, TYPES, W4_TOKENS, GROUPS, NATIVE, classify, View, evaluate, admit, textOf, record, entities, loadBackfill, walk, daysBetween, summarize, replayBackfill, replayBootstrap, newDayData, addFlow, normEntry, fmtUsd, F, addDays, dayOf, WETH, HISTORY_CHAINS, windowData, bucketAdd, renderMd };
  return;
}
(async () => {
  const argv = process.argv.slice(2);
  const opts = W.parseArgs(argv);
  const ri = argv.indexOf('--replay'); if (ri >= 0 && argv[ri + 1] && !argv[ri + 1].startsWith('--')) opts.replay = argv[ri + 1];
  try {
    if (opts['test-notify']) {
      const notify = require('./notify.js');
      const r = await notify.send([{ title: 'CSI: перевірка', body: 'CSI: перевірка сповіщень про китів. Якщо ви це бачите, сповіщення працюють.' }], { log: (s) => { console.log(s); logLine('[test] ' + s); } });
      console.log(JSON.stringify(r));
      process.exit(r.toast.sent + (r.telegram.sent || 0) > 0 ? 0 : 1);
    }
    if (opts.replay) {
      const m = String(opts.replay === true ? '' : opts.replay).match(/^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
      if (!m) throw new Error('формат: --replay YYYY-MM-DD..YYYY-MM-DD');
      const r = await replayBackfill(m[1], m[2], (s) => console.log(s));
      console.log(`Перевірка на історії ${r.from}..${r.to} (перші ${T.MIN_HISTORY_DAYS} днів історії лише для навчання, до ${r.warmup_until}). Нічого не надсилається.`);
      for (const a of r.alerts) console.log(`${a.at} ${a.type}: ${a.text}`);
      const boot = replayBootstrap(W.readJson(F.history, { days: {} }), entities(W.loadWallets(() => {}).wallets).cats);
      if (boot) { console.log(`\nETH-залишки та біржі (60 днів знімків, перші 30 лише для навчання): ${boot.from}..${boot.to}`); for (const a of boot.alerts) console.log(`${a.at} ${a.type}: ${a.text}`); }
      console.log('\nПідсумок (історія токенів): ' + JSON.stringify(r.summary));
      if (boot) console.log('Підсумок (ETH і біржі): ' + JSON.stringify(boot.summary));
      process.exit(0);
    }
    // one run at a time (the scheduled task and a manual run could otherwise overwrite each other's state)
    const locked = opts.dry ? null : takeLock();
    if (locked === false) { const m = 'інша перевірка ще працює (alerts.lock молодший за 20 хв), цей запуск пропущено'; console.log(m); logLine(m); process.exit(0); }
    let code = 1;
    try { const r = await live(opts); code = r.ok ? 0 : 1; } finally { if (locked) releaseLock(); }
    process.exit(code);
  } catch (e) { const msg = 'Fatal: ' + (e.stack || e.message); console.error(msg); logLine(msg); process.exit(1); }
})();
