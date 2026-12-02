#!/usr/bin/env node
// Builds the "usual level" for whale alerts (alerts.js), from the PAST only. Information only, never trades.
//   1. Organisations (funds, market makers, treasuries, public figures): the 18-month local backfill
//      (../exports/big/combo/logs_*.ndjson + prices_daily.json, 2025-06-01..2026-11-30, git-ignored, this laptop only).
//      Per organisation: daily |net| USD per token-day (tokens of class "token" that trade on Binance/Bybit/OKX/Coinbase;
//      a token-day is active from 1,000 $ moved), its 95th/99th percentile and max, the share of active days, the tokens
//      it ever moved >= 250k $ net in a day ("sized") and the tokens it ever moved >= 1,000 $ ("touched"); for W3 also
//      |net| of every active asset-day of any class (tokens, stablecoins, wrapped ETH/BTC).
//   2. Exchanges and native ETH (not in the backfill): a 60-day bootstrap from daily balance snapshots taken at
//      00:00 UTC with one Multicall3 eth_call per chain and day (getEthBalance + balanceOf of the fixed W4 contracts;
//      a balance change over a day is that day's net flow). Organisations: native ETH + WETH together (WETH9 wraps emit
//      no Transfer, alerts.js counts them the same way). Written into history_daily.json as src "bootstrap".
//   3. Expected frequency of every alert type, computed with the alert code of alerts.js (walk forward: the usual
//      level on each day comes only from earlier days; the first 90 backfill days / first 30 bootstrap days only learn).
// Output: baseline.json (committed, small) and history_daily.json. Usage: node baseline.js [--no-bootstrap]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const W = require('./watch.js');
const A = require('./alerts.js');

const DIR = __dirname;
const BOOT_DAYS = 60;
const MULTICALL = '0xca11bde05977b3631167028862be2a173976ca11'; // Multicall3, same address on Ethereum, Arbitrum, Base
const DAY = 86400000;
const log = (s) => console.log(s);

// ---------- Multicall3 tryAggregate(bool,(address,bytes)[]) -> (bool,bytes)[] ----------
const word = (n) => BigInt(n).toString(16).padStart(64, '0');
function encTryAggregate(calls) {
  const elems = calls.map((c) => { const len = c.data.length / 2; return c.target.slice(2).toLowerCase().padStart(64, '0') + word(64) + word(len) + c.data.padEnd(Math.ceil(len / 32) * 64, '0'); });
  let off = 32 * calls.length; const offs = [];
  for (const e of elems) { offs.push(word(off)); off += e.length / 2; }
  return '0xbce38bd7' + word(0) + word(64) + word(calls.length) + offs.join('') + elems.join('');
}
function decTryAggregate(hex) {
  const h = hex.slice(2); const rd = (o) => Number(BigInt('0x' + h.slice(o * 2, o * 2 + 64)));
  const arr = rd(0); const n = rd(arr); const base = arr + 32; const out = [];
  for (let i = 0; i < n; i++) {
    const eo = base + rd(base + 32 * i); const ok = BigInt('0x' + h.slice(eo * 2, eo * 2 + 64)) !== 0n;
    const bo = eo + rd(eo + 32); const len = rd(bo); const data = h.slice((bo + 32) * 2, (bo + 32 + len) * 2);
    out.push(ok && data.length === 64 ? BigInt('0x' + data) : null);
  }
  return out;
}
const addrArg = (a) => a.slice(2).toLowerCase().padStart(64, '0');

async function dailyCloses(symbol, fromMs) {
  const j = await W.httpJson(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1d&startTime=${fromMs}&limit=200`);
  const m = {}; for (const k of j) m[A.dayOf(k[0])] = parseFloat(k[4]); return m;
}

async function bootstrap(wallets, cats) {
  const today0 = Math.floor(Date.now() / DAY) * DAY;
  const bounds = []; for (let i = BOOT_DAYS; i >= 0; i--) bounds.push(today0 - i * DAY);
  const eth = await dailyCloses('ETHUSDT', bounds[0]), btc = await dailyCloses('BTCUSDT', bounds[0]);
  const days = {}; const report = {};
  await Promise.all(['ethereum', 'arbitrum', 'base'].map(async (ck) => {
    const chain = W.CHAINS[ck]; const ws = wallets.filter((w) => w.chain === ck); if (!ws.length) return;
    const t0 = Date.now(); const rep = (report[ck] = { wallets: ws.length, tokens_checked: {}, snapshots: 0, failed_calls: 0 });
    // W4 contracts: check symbol and decimals on chain; a mismatch is dropped, not guessed
    const tokens = [];
    for (const [c, [g, sym, dec]] of Object.entries(A.W4_TOKENS[ck] || {})) {
      const m = await W.tokenMeta(ck, c, {});
      const ok = m.decimals === dec && String(m.symbol).toUpperCase().replace(/[^A-Z0-9]/g, '').startsWith(sym.replace(/[^A-Z0-9]/g, '').slice(0, 4));
      rep.tokens_checked[sym + ' ' + c] = ok ? 'ok' : `MISMATCH (on chain ${m.symbol}/${m.decimals})`;
      if (ok) tokens.push({ c, g, dec });
    }
    const calls = []; // { w, kind: 'native'|'token', g, dec }
    for (const w of ws) {
      calls.push({ w, kind: 'native', target: MULTICALL, data: '4d2301cc' + addrArg(w.address) });
      if (w.category === 'exchange') for (const t of tokens) calls.push({ w, kind: 'token', g: t.g, dec: t.dec, target: t.c, data: '70a08231' + addrArg(w.address) });
      else for (const t of tokens) if (t.c === A.WETH[ck]) calls.push({ w, kind: 'token', g: t.g, dec: t.dec, target: t.c, data: '70a08231' + addrArg(w.address) }); // WETH with native ETH
    }
    // block at each 00:00 UTC (first block at or after it), newest to oldest; the snapshot is the state before that block
    const latest = parseInt(await W.rpc(chain, 'eth_blockNumber', []), 16) - chain.confirmations;
    let hi = latest, hiTs = await W.blockTs(chain, latest); const blocks = new Array(bounds.length);
    for (let i = bounds.length - 1; i >= 0; i--) { const b = await W.blockAtTime(chain, bounds[i] / 1000, hi, hiTs); blocks[i] = b; hi = b; hiTs = await W.blockTs(chain, b); }
    const snaps = [];
    for (let i = 0; i < blocks.length; i++) {
      try { snaps.push(decTryAggregate(await W.rpc(chain, 'eth_call', [{ to: MULTICALL, data: encTryAggregate(calls) }, W.hex(blocks[i] - 1)]))); rep.snapshots++; } catch (e) { snaps.push(null); rep.failed_calls++; log(`${ck}: snapshot ${A.dayOf(bounds[i])} failed: ${e.message.slice(0, 120)}`); }
    }
    for (let j = 0; j < bounds.length - 1; j++) {
      const d = A.dayOf(bounds[j]); const a = snaps[j], b = snaps[j + 1]; if (!a || !b || !eth[d] || !btc[d]) continue;
      const D = (days[d] = days[d] || { ent: {}, chains: {} }); D.chains[ck] = true;
      calls.forEach((c, i) => {
        if (a[i] == null || b[i] == null) return;
        const unit = c.kind === 'native' ? W.formatUnits(b[i] - a[i], 18) : W.formatUnits(b[i] - a[i], c.dec);
        const price = c.kind === 'native' || c.g === 'grp:eth' ? eth[d] : c.g === 'grp:btc' ? btc[d] : 1;
        let usd = unit * price; if (!usd) return;
        if (c.w.category !== 'exchange' && usd > 0 && c.w.unsolicited_inflows) return;
        const key = c.w.category === 'exchange' ? (c.kind === 'native' ? 'grp:eth' : c.g) : A.NATIVE;
        const e = (D.ent[c.w.entity] = D.ent[c.w.entity] || {}); e[key] = (e[key] || 0) + usd;
      });
    }
    rep.from_block = blocks[0]; rep.to_block = blocks[blocks.length - 1]; rep.seconds = Math.round((Date.now() - t0) / 1000);
    log(`${ck}: ${calls.length} balances x ${rep.snapshots} snapshots in ${rep.seconds} s`);
  }));
  const out = {};
  const chainsNeeded = [...new Set(wallets.filter((w) => ['ethereum', 'arbitrum', 'base'].includes(w.chain)).map((w) => w.chain))];
  for (const [d, D] of Object.entries(days)) {
    if (!chainsNeeded.every((c) => D.chains[c])) continue; // a day counts only if every chain has both snapshots
    const nets = {};
    for (const [e, toks] of Object.entries(D.ent)) for (const [k, v] of Object.entries(toks)) {
      if (cats[e] !== 'exchange' && Math.abs(v) < A.T.ACTIVE_MIN) continue;
      (nets[e] = nets[e] || {})[k] = [Math.round(v), Math.round(Math.abs(v))];
    }
    out[d] = { src: 'bootstrap', kinds: ['native', 'exchange'], hours: { ethereum: 24, arbitrum: 24, base: 24 }, nets };
  }
  return { days: out, report, from: A.dayOf(bounds[0]), to: A.dayOf(bounds[bounds.length - 2]) };
}

(async () => {
  const opts = W.parseArgs(process.argv.slice(2));
  const t0 = Date.now();
  const { wallets } = W.loadWallets(log);
  const { cats } = A.entities(wallets);
  // 1. organisations from the 18-month backfill
  const B = await A.loadBackfill(log);
  const all = A.daysBetween(B.from, B.to);
  const view = new A.View();
  for (const d of all) view.addDay(d, B.days[d] ? B.days[d].nets : {}, { tokens: true }, cats);
  const symbols = {}; for (const D of Object.values(B.days)) for (const [k, m] of Object.entries(D.meta)) symbols[k] = m.symbol;
  const orgs = {};
  for (const [e, c] of Object.entries(cats)) {
    if (c === 'exchange') continue;
    const vals = view.sorted(e + '|tok'); const anyVals = view.sorted(e + '|any');
    orgs[e] = {
      category: c, active_days: view.activeDays[e] || 0, days_in_window: all.length, active_share: Math.round(((view.activeDays[e] || 0) / all.length) * 1000) / 1000,
      token_days: vals.length, p95_usd: vals.length ? Math.round(A_q(vals, 0.95)) : null, p99_usd: vals.length ? Math.round(A_q(vals, 0.99)) : null, max_usd: vals.length ? Math.round(vals[vals.length - 1]) : null,
      tokens_sized: [...(view.sized[e] || [])].sort(), tokens_sized_symbols: [...(view.sized[e] || [])].sort().map((k) => symbols[k] || k),
      tokens_touched: [...(view.touched[e] || [])].sort(),
      token_day_abs_net_usd: vals.map((v) => (v === 0 ? 0 : Number(v.toPrecision(3)))),
      any_days: anyVals.length, any_p99_usd: anyVals.length ? Math.round(A_q(anyVals, 0.99)) : null,
      any_day_abs_net_usd: anyVals.map((v) => (v === 0 ? 0 : Number(v.toPrecision(3)))),
    };
  }
  // 2. exchanges and native ETH: 60-day balance bootstrap
  const history = W.readJson(A.F.history, { schema: 'whale-history/1', days: {}, meta: {} });
  let boot = null;
  if (!opts['no-bootstrap']) {
    try {
      boot = await bootstrap(wallets, cats);
      for (const [d, x] of Object.entries(boot.days)) if (!history.days[d] || history.days[d].src !== 'live') history.days[d] = x;
      history.updated_at = W.nowIso();
      fs.writeFileSync(A.F.history, JSON.stringify(history) + '\n', 'utf8');
    } catch (e) { log('bootstrap failed: ' + e.message); boot = { error: e.message.slice(0, 300) }; }
  }
  const bootDays = Object.keys(history.days).filter((d) => history.days[d].src === 'bootstrap').sort();
  // exchange and native levels as of now (information; alerts.js recomputes them every run from history_daily.json)
  const hv = new A.View(); for (const d of bootDays) hv.addDay(d, history.days[d].nets, { native: true, exchange: true }, cats);
  const exchanges = {}; const native = {};
  for (const [e, c] of Object.entries(cats)) {
    if (c === 'exchange') exchanges[e] = Object.fromEntries(A.GROUPS.map((g) => { const s = hv.sorted(e + '|' + g); return [g, s.length ? { days: s.length, p95_usd: Math.round(A_q(s, 0.95)), p99_usd: Math.round(A_q(s, 0.99)), max_usd: Math.round(s[s.length - 1]) } : null]; }));
    else { const s = hv.sorted(e + '|native'); native[e] = { active_days: s.length, p99_usd: s.length ? Math.round(A_q(s, 0.99)) : null, max_usd: s.length ? Math.round(s[s.length - 1]) : null, note: 'native ETH + WETH' }; }
  }
  // 3. expected frequency with the alert code itself
  const rb = await A.replayBackfill(null, null, () => {});
  const rboot = A.replayBootstrap(history, cats);
  const perDay = (rb.summary.total / rb.summary.days) + (rboot ? rboot.summary.total / rboot.summary.days : 0);
  const pick = (list, n) => { const out = []; for (const t of A.TYPES) out.push(...list.filter((a) => a.type === t).slice(-n)); return out; };
  const out = {
    schema: 'whale-baseline/1', is_trade_signal: false, built_at: W.nowIso(), built_in_s: Math.round((Date.now() - t0) / 1000),
    about: 'Usual level per organisation for alerts.js, built from the past only. Information only: the 18-month test found no profitable whale rule.',
    thresholds: A.T,
    rules: {
      token_day: 'net USD of one token (CoinGecko id) for one organisation in one UTC day; only tokens of class token that trade on Binance, Bybit, OKX or Coinbase; stablecoins, wrapped/staked ETH and BTC, own project tokens and inflows to unsolicited_inflows wallets are not tokens here',
      active: 'a token-day is active when max(in, out) >= 1,000 $; percentiles use |net| of active token-days pooled over all tokens of that organisation (nearest rank)',
      any_day: 'W3 level: |net| of every active asset-day of any class (token, stablecoin, wrapped ETH/BTC; native ETH + WETH from history_daily.json in alerts.js), pooled per organisation',
      sized: 'tokens with |net| >= 250,000 $ on some day', touched: 'tokens with max(in, out) >= 1,000 $ on some day',
      exchanges: 'daily net of grp:stable, grp:eth (native ETH + WETH), grp:btc (WBTC, cbBTC) over all watched wallets of one exchange; every usable day counts (zero if no flow)',
    },
    backfill: { from: B.from, to: B.to, days: all.length, logs: B.counts.logs, sides_counted: B.counts.sides, chains: ['ethereum', 'arbitrum'], note: 'Base wallets and exchange wallets are not in the backfill' },
    orgs,
    bootstrap: boot && !boot.error ? { done: true, method: 'daily balance snapshots at 00:00 UTC via Multicall3 eth_call (getEthBalance, balanceOf) on public keyless RPC', days: bootDays.length, from: bootDays[0], to: bootDays[bootDays.length - 1], chains: boot.report } : { done: bootDays.length > 0, reused_from_history: bootDays.length, error: boot && boot.error ? boot.error : null },
    exchanges_now: exchanges, native_now: native,
    expected_frequency: {
      method: 'alerts.js evaluate() + admit() walked day by day; the usual level on each day uses only earlier days',
      tokens_backfill: { from: rb.from, to: rb.to, learning_only_until: rb.warmup_until, ...rb.summary },
      native_and_exchanges_bootstrap: rboot ? { from: rboot.from, to: rboot.to, ...rboot.summary } : null,
      w4_note: 'W4 needs 30 usable days of exchange history; with the 60-day bootstrap it is active from the first run',
      total_per_day: Math.round(perDay * 100) / 100, total_per_week: Math.round(perDay * 7 * 10) / 10,
    },
    examples: [...pick(rb.alerts, 3), ...(rboot ? pick(rboot.alerts, 2) : [])].map((a) => ({ day: a.at, type: a.type, text: a.text })),
  };
  fs.writeFileSync(A.F.baseline, JSON.stringify(out, null, 1) + '\n', 'utf8');
  log(JSON.stringify({ orgs: Object.fromEntries(Object.entries(orgs).map(([e, o]) => [e, { token_days: o.token_days, active_share: o.active_share, p95: o.p95_usd, p99: o.p99_usd, max: o.max_usd, any_days: o.any_days, any_p99: o.any_p99_usd, sized: o.tokens_sized.length, touched: o.tokens_touched.length }])), bootstrap: out.bootstrap, exchanges_now: exchanges, native_now: native, expected_frequency: out.expected_frequency }, null, 1));
  log(`written baseline.json (${fs.statSync(A.F.baseline).size} bytes) in ${out.built_in_s} s`);
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });

function A_q(sortedAsc, q) { const n = sortedAsc.length; return sortedAsc[Math.max(0, Math.ceil(q * n) - 1)]; }
