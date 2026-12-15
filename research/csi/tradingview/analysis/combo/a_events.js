#!/usr/bin/env node
// PART A step 3 (PREREGISTRATION_COMBINATIONS.md): daily net flow per organisation per token, events A1-A4,
// forward returns from the close of the day after the event (+1, +3, +7, +30 days), absolute and in excess of BTC,
// minus 0.30% round-trip cost, split first 60% / last 40% of events by time, decision on the 7-day excess result.
// Inputs: exports/big/combo/logs_*.ndjson, exports/big/combo/prices_daily.json, whales/wallets.json.
// Output: analysis/combo/results_partA.json, analysis/combo/events_partA.csv. Information only, never a trade trigger.
//
// Readings fixed before looking at any result (the most conservative where the plan is ambiguous):
//  * organisation = wallets.json "entity"; its category for the information split = category of most of its wallets
//    in this backfill (Galaxy Digital: 1 fund + 2 market-maker wallets -> market maker). A second information split
//    (added after the first run, information only) uses the category of the wallet with the largest |net| that org-day.
//  * a transfer counts for each watched non-exchange side; inflows to unsolicited_inflows wallets are not counted
//    (their outflows are); the wallet's own_token_symbols are not counted for that wallet; stablecoins and wrapped or
//    staked ETH/BTC are not counted; a transfer between two wallets of the same organisation nets to zero.
//  * token = CoinGecko coin id (the same coin on Ethereum and Arbitrum is one token).
//  * value = amount x that UTC day's close of the first verified pair in priority order that has a candle that day;
//    no candle that day -> the transfer is dropped and counted.
//  * A1/A3: one event per token per day on which at least one organisation's net is >= +250k / <= -250k
//    (several organisations on the same token-day give one event, not several).
//  * A2/A4: event on the day the count of distinct organisations with an A1/A3 day for that token within the last 3
//    days (d-2..d) first reaches 2 (it re-arms only after the count drops below 2).
//  * entry = close of day d+1, exit = close of day d+1+h, same exchange pair for entry and exit (first pair in priority
//    that has both); BTC = Binance BTCUSDT same days. Only complete days are used (before the run date).
//  * trade result (long) = r - 0.003; (short) = -r - 0.003; excess uses r_token - r_BTC in place of r.
//  * split: events of a rule that have a 7-day result, ordered by event day (then token id); first 60% selection,
//    last 40% holdout; the same boundary day is used for every horizon.
//  * pass (plan): holdout, 7-day excess trade result after cost mean > 0 (i.e. long excess > 0, short price excess < 0),
//    t > 2, n >= 30. Because events of one token overlap in time, the result is also required to hold on the
//    non-overlapping subset (per rule and token, an event is kept only if its entry is >= 7 days after the previous kept
//    entry). A rule passes only if both hold.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'combo');
const HERE = __dirname;
const WALLETS = path.join(ROOT, 'whales', 'wallets.json');
const PRICES = path.join(OUT, 'prices_daily.json');
const THRESH = 250000, COST = 0.003, HORIZONS = [1, 3, 7, 30], DECISION_H = 7, SPLIT = 0.6, MIN_N = 30, T_MIN = 2;
const EXCHANGES = ['binance', 'bybit', 'okx', 'coinbase'];
const EX_QUOTES = { binance: ['USDT', 'USDC', 'FDUSD'], bybit: ['USDT', 'USDC'], okx: ['USDT', 'USDC', 'USD'], coinbase: ['USD', 'USDC', 'USDT'] };
const CHAINS = ['ethereum', 'arbitrum'];
const RULES = { A1: { side: 1, multi: false }, A2: { side: 1, multi: true }, A3: { side: -1, multi: false }, A4: { side: -1, multi: true } };

const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
function formatUnits(raw, decimals) {
  const neg = raw < 0n; let s = (neg ? -raw : raw).toString();
  if (decimals > 0) { s = s.padStart(decimals + 1, '0'); s = s.slice(0, -decimals) + '.' + s.slice(-decimals); }
  return parseFloat((neg ? '-' : '') + s);
}
function stats(xs) {
  const n = xs.length; if (!n) return { n: 0, mean: null, t: null, median: null, win: null };
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : null;
  const s = [...xs].sort((a, b) => a - b);
  const r = (x, k = 5) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** k) / 10 ** k);
  return { n, mean: r(m), t: sd ? r(m / (sd / Math.sqrt(n)), 3) : null, median: r(n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2), win: r(xs.filter((x) => x > 0).length / n, 3) };
}

(async () => {
  const runDay = new Date().toISOString().slice(0, 10); // candles of this day are incomplete
  const cfg = JSON.parse(fs.readFileSync(WALLETS, 'utf8'));
  const P = JSON.parse(fs.readFileSync(PRICES, 'utf8'));
  const tokenCache = JSON.parse(fs.readFileSync(path.join(ROOT, 'whales', 'token_cache.json'), 'utf8'));
  const prog = JSON.parse(fs.readFileSync(path.join(OUT, 'backfill_progress.json'), 'utf8'));
  const ws = cfg.wallets.filter((w) => w.category !== 'exchange' && CHAINS.includes(w.chain)).map((w) => ({ ...w, address: w.address.toLowerCase(), own: new Set((w.own_token_symbols || []).map((s) => s.toUpperCase())) }));
  const byKey = {}; for (const w of ws) byKey[w.chain + ':' + w.address] = w;
  const orgCat = {};
  { const cnt = {}; for (const w of ws) { const c = (cnt[w.entity] = cnt[w.entity] || {}); c[w.category] = (c[w.category] || 0) + 1; }
    for (const [e, c] of Object.entries(cnt)) orgCat[e] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }

  // decimals: token_cache.json (watch.js) first, otherwise eth_call decimals() once via public RPC
  const RPC = { ethereum: ['https://gateway.tenderly.co/public/mainnet', 'https://ethereum-rpc.publicnode.com'], arbitrum: ['https://gateway.tenderly.co/public/arbitrum', 'https://arbitrum-one-rpc.publicnode.com'] };
  const decCacheF = path.join(OUT, 'decimals_cache.json');
  const decCache = fs.existsSync(decCacheF) ? JSON.parse(fs.readFileSync(decCacheF, 'utf8')) : {};
  async function decimals(chain, contract) {
    const k = chain + ':' + contract;
    if (decCache[k] !== undefined) return decCache[k];
    const tc = tokenCache[chain] && tokenCache[chain][contract];
    if (tc && Number.isInteger(tc.decimals)) return (decCache[k] = tc.decimals);
    for (const url of RPC[chain]) {
      try {
        const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: contract, data: '0x313ce567' }, 'latest'] }), signal: AbortSignal.timeout(30000) });
        const j = await r.json(); if (j.result && j.result !== '0x') { const v = parseInt(j.result.slice(0, 66), 16); if (Number.isFinite(v) && v <= 36) return (decCache[k] = v); }
      } catch (e) { /* next */ }
    }
    return (decCache[k] = null);
  }

  const coinOf = {}; for (const [k, t] of Object.entries(P.tokens)) if (t.cgId && P.coins[t.cgId]) coinOf[k] = t.cgId;
  const pairKeys = (coin) => { const out = []; for (const ex of EXCHANGES) for (const q of EX_QUOTES[ex]) if (coin.series[`${ex}:${q}`]) out.push(`${ex}:${q}`); return out; };
  const priceOn = (coin, d) => { if (d >= runDay) return null; for (const k of pairKeys(coin)) { const v = coin.series[k][d]; if (v) return { p: v, k }; } return null; };

  // ---- read logs, build org/coin/day flows ----
  const C = { logs_total: 0, duplicates: 0, outside_window: 0, self_transfers: 0, sides_counted: 0, sides_unsolicited_inflow_skipped: 0,
    sides_token_not_priceable: 0, sides_own_token_skipped: 0, sides_no_price_that_day: 0, sides_no_decimals: 0, sides_excluded_stable_or_wrapped: 0 };
  const history = {};
  const flows = {}; // coin|day|org -> net usd
  const flowsCat = {}; // coin|day|org -> {wallet category: net usd} (information split only)
  const seen = new Set();
  const startD = '2025-06-01', endD = '2026-11-30';
  for (const ck of CHAINS) {
    const f = path.join(OUT, `logs_${ck}.ndjson`); if (!fs.existsSync(f)) continue;
    const h = (history[ck] = { logs: 0, first_day: null, last_day: null, days_with_logs: new Set() });
    const rl = readline.createInterface({ input: fs.createReadStream(f) });
    for await (const line of rl) {
      if (!line) continue; const l = JSON.parse(line); C.logs_total++;
      const key = ck + ':' + l.h + ':' + l.i; if (seen.has(key)) { C.duplicates++; continue; } seen.add(key);
      const d = new Date(l.ts * 1000).toISOString().slice(0, 10);
      if (d < startD || d > endD) { C.outside_window++; continue; }
      h.logs++; h.days_with_logs.add(d); if (!h.first_day || d < h.first_day) h.first_day = d; if (!h.last_day || d > h.last_day) h.last_day = d;
      if (l.f === l.o) { C.self_transfers++; continue; }
      for (const [addr, dir] of [[l.f, -1], [l.o, +1]]) {
        const w = byKey[ck + ':' + addr]; if (!w) continue;
        if (dir > 0 && w.unsolicited_inflows) { C.sides_unsolicited_inflow_skipped++; continue; }
        const tk = ck + ':' + l.t; const tinfo = P.tokens[tk];
        if (tinfo && (tinfo.status === 'stablecoin' || tinfo.status === 'wrapped_or_staked')) { C.sides_excluded_stable_or_wrapped++; continue; }
        const cid = coinOf[tk]; if (!cid) { C.sides_token_not_priceable++; continue; }
        const coin = P.coins[cid];
        if (w.own.has(coin.symbol)) { C.sides_own_token_skipped++; continue; }
        const px = priceOn(coin, d); if (!px) { C.sides_no_price_that_day++; continue; }
        const dec = await decimals(ck, l.t); if (dec == null) { C.sides_no_decimals++; continue; }
        const usd = formatUnits(BigInt(l.v), dec) * px.p;
        const fk = cid + '|' + d + '|' + w.entity; flows[fk] = (flows[fk] || 0) + dir * usd; C.sides_counted++;
        const fc = (flowsCat[fk] = flowsCat[fk] || {}); fc[w.category] = (fc[w.category] || 0) + dir * usd;
      }
    }
    h.days_with_logs = h.days_with_logs.size;
  }
  fs.writeFileSync(decCacheF, JSON.stringify(decCache));

  // stablecoin by price behaviour (watch.js rule: symbol contains USD and price 0.97-1.03) -> drop such coins
  // non-USD fiat stablecoins (not in wallets.json stablecoin_symbols, which lists USD and EUR ones)
  const FIAT_STABLES = new Set(['XSGD', 'EURS', 'EUROC', 'EURT', 'EURCV', 'EURE', 'AEUR', 'EURI', 'GYEN', 'JPYC', 'XIDR', 'BRZ', 'BRLA', 'CADC', 'TRYB', 'MXNB', 'ZCHF', 'GBPT', 'VCHF', 'VEUR', 'AUDD', 'XCHF']);
  const dynStable = new Set(Object.values(P.coins).filter((c) => FIAT_STABLES.has(c.symbol) || /USD/.test(c.symbol) && (() => { const v = Object.values(c.series)[0]; if (!v) return false; const xs = Object.values(v).sort((a, b) => a - b); const m = xs[Math.floor(xs.length / 2)]; return m > 0.97 && m < 1.03; })()).map((c) => c.cgId));

  // wrapped / staked ETH or BTC not caught by symbol: median price ratio to ETH within 0.8-1.6 or to BTC within 0.8-1.25
  const dynWrapped = new Set(Object.values(P.coins).filter((c) => {
    const v = Object.values(c.series)[0]; if (!v) return false;
    const ratio = (ref) => { const xs = Object.entries(v).filter(([d]) => ref[d]).map(([d, p]) => p / ref[d]).sort((a, b) => a - b); return xs.length ? xs[Math.floor(xs.length / 2)] : null; };
    // a wrapped/staked coin tracks its base almost exactly: median ratio near 1 AND day-to-day ratio changes tiny (sd < 1%)
    const track = (ref) => { const ds = Object.keys(v).filter((d) => ref[d]).sort(); const ch = []; for (let i = 1; i < ds.length; i++) ch.push(Math.log((v[ds[i]] / ref[ds[i]]) / (v[ds[i - 1]] / ref[ds[i - 1]]))); if (ch.length < 20) return false; const m = ch.reduce((x, y) => x + y, 0) / ch.length; return Math.sqrt(ch.reduce((x, y) => x + (y - m) ** 2, 0) / (ch.length - 1)) < 0.01; };
    const re = ratio(P.eth), rb = ratio(P.btc);
    return (re != null && re > 0.8 && re < 1.6 && track(P.eth)) || (rb != null && rb > 0.8 && rb < 1.25 && track(P.btc));
  }).map((c) => c.cgId));

  // ---- org-day events ----
  const orgDays = []; // {coin, day, org, net, cat}
  for (const [k, net] of Object.entries(flows)) {
    const [coin, d, org] = k.split('|');
    if (dynStable.has(coin) || dynWrapped.has(coin)) continue;
    if (Math.abs(net) >= THRESH) { const fc = flowsCat[k]; const wcat = Object.entries(fc).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0][0]; orgDays.push({ coin, day: d, org, net, side: net > 0 ? 1 : -1, cat: orgCat[org], wcat }); }
  }
  orgDays.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.coin < b.coin ? -1 : 1));

  // ---- events ----
  const events = [];
  for (const [rule, R] of Object.entries(RULES)) {
    const od = orgDays.filter((x) => x.side === R.side);
    const byCoin = {}; for (const x of od) (byCoin[x.coin] = byCoin[x.coin] || []).push(x);
    for (const [coin, xs] of Object.entries(byCoin)) {
      const days = [...new Set(xs.map((x) => x.day))].sort();
      if (!R.multi) {
        for (const d of days) { const who = xs.filter((x) => x.day === d); events.push({ rule, coin, day: d, orgs: [...new Set(who.map((x) => x.org))], cats: [...new Set(who.map((x) => x.cat))], wcats: [...new Set(who.map((x) => x.wcat))], usd: who.reduce((a, b) => a + b.net, 0) }); }
      } else {
        // walk every calendar day from the first to the last org-day + 2 so the trigger re-arms correctly
        let prevTrue = false;
        for (let d = days[0]; d <= addDays(days[days.length - 1], 2); d = addDays(d, 1)) {
          const win = xs.filter((x) => x.day >= addDays(d, -2) && x.day <= d);
          const orgs = [...new Set(win.map((x) => x.org))];
          const now = orgs.length >= 2;
          if (now && !prevTrue) events.push({ rule, coin, day: d, orgs, cats: [...new Set(win.map((x) => x.cat))], wcats: [...new Set(win.map((x) => x.wcat))], usd: win.reduce((a, b) => a + b.net, 0) });
          prevTrue = now;
        }
      }
    }
  }
  // ---- forward returns ----
  const btc = P.btc;
  const dropped = { no_entry_price: 0 };
  for (const e of events) {
    const coin = P.coins[e.coin]; e.symbol = coin.symbol; e.entry_day = addDays(e.day, 1); e.r = {};
    const keys = pairKeys(coin);
    for (const h of HORIZONS) {
      const x = addDays(e.entry_day, h);
      if (x >= runDay || e.entry_day >= runDay) continue;
      const k = keys.find((kk) => coin.series[kk][e.entry_day] && coin.series[kk][x]);
      if (!k || !btc[e.entry_day] || !btc[x]) continue;
      const r = coin.series[k][x] / coin.series[k][e.entry_day] - 1; const rb = btc[x] / btc[e.entry_day] - 1;
      const side = RULES[e.rule].side;
      e.r[h] = { pair: k, r, rb, ex: r - rb, abs_net: side * r - COST, ex_net: side * (r - rb) - COST };
    }
    if (!Object.keys(e.r).length) dropped.no_entry_price++;
  }

  // ---- split + stats ----
  function nonOverlap(evs) { const lastEntry = {}; const out = []; for (const e of [...evs].sort((a, b) => (a.entry_day < b.entry_day ? -1 : 1))) { const p = lastEntry[e.coin]; if (p && e.entry_day < addDays(p, DECISION_H)) continue; lastEntry[e.coin] = e.entry_day; out.push(e); } return out; }
  function block(evs) {
    const o = {};
    for (const h of HORIZONS) {
      const xs = evs.filter((e) => e.r[h]);
      o['h' + h] = { abs_net: stats(xs.map((e) => e.r[h].abs_net)), excess_net: stats(xs.map((e) => e.r[h].ex_net)), price_excess_gross: stats(xs.map((e) => e.r[h].ex)) };
    }
    return o;
  }
  const results = {};
  for (const rule of Object.keys(RULES)) {
    const evs = events.filter((e) => e.rule === rule);
    const withD = evs.filter((e) => e.r[DECISION_H]).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.coin < b.coin ? -1 : 1));
    const nSel = Math.floor(withD.length * SPLIT);
    const boundary = withD.length ? withD[Math.min(nSel, withD.length - 1)].day : null;
    // all events (also those without a 7-day result) assigned by the boundary position of the ordered list
    const selSet = new Set(withD.slice(0, nSel));
    const sel = evs.filter((e) => (e.r[DECISION_H] ? selSet.has(e) : boundary && e.day < boundary));
    const hold = evs.filter((e) => !sel.includes(e));
    for (const e of sel) e.split = 'selection'; for (const e of hold) e.split = 'holdout';
    const holdD = hold.filter((e) => e.r[DECISION_H]);
    const st = stats(holdD.map((e) => e.r[DECISION_H].ex_net));
    const no = nonOverlap(holdD); const stNo = stats(no.map((e) => e.r[DECISION_H].ex_net));
    const planPass = st.n >= MIN_N && st.mean > 0 && st.t > T_MIN;
    const robustPass = stNo.n >= MIN_N && stNo.mean > 0 && stNo.t > T_MIN;
    const byCat = {}, byWCat = {};
    for (const cat of ['market maker', 'fund', 'public figure / politically connected', 'project treasury']) {
      const ce = evs.filter((e) => e.cats.includes(cat));
      byCat[cat] = { events: ce.length, all: block(ce), holdout: block(ce.filter((e) => hold.includes(e))) };
      const cw = evs.filter((e) => e.wcats.includes(cat));
      byWCat[cat] = { events: cw.length, all: block(cw), holdout: block(cw.filter((e) => hold.includes(e))) };
    }
    results[rule] = {
      side: RULES[rule].side > 0 ? 'long' : 'short', events: evs.length, events_with_7d_result: withD.length,
      first_event_day: evs.length ? evs.map((e) => e.day).sort()[0] : null, last_event_day: evs.length ? evs.map((e) => e.day).sort().slice(-1)[0] : null,
      split_boundary_day: boundary, selection: { events: sel.length, ...block(sel) }, holdout: { events: hold.length, ...block(hold) },
      decision: { holdout_7d_excess_net: st, holdout_7d_excess_net_non_overlapping: stNo, plan_criterion_pass: planPass, non_overlap_pass: robustPass, PASS: planPass && robustPass },
      distinct_tokens: new Set(evs.map((e) => e.coin)).size, by_category_information_only: byCat, by_dominant_wallet_category_information_only: byWCat,
    };
  }
  const priced = Object.values(P.coins).filter((c) => Object.keys(c.series).length);
  const firstPx = {}; for (const c of priced) for (const p of c.pairs) firstPx[p.ex] = (firstPx[p.ex] || 0) + 1;
  const out = {
    generated_at: new Date().toISOString(), plan: 'research/csi/tradingview/PREREGISTRATION_COMBINATIONS.md, part A', is_trade_signal: false,
    data: {
      window: [startD, endD], last_complete_price_day: addDays(runDay, -1),
      backfill: Object.fromEntries(Object.entries(prog.chains).map(([k, p]) => [k, { from_block: p.from_block, to_block: p.to_block, done: !!p.done, next_block: p.next, logs: p.logs, nonstandard_skipped: p.nonstandard, endpoints: p.endpoints, errors: p.errors }])),
      history, wallets_used: ws.map((w) => `${w.id} (${w.entity}, ${w.category}, ${w.chain})`), organisations: orgCat,
      price_summary: { ...P.summary, pairs_refused_same_ticker: P.summary.pairs_refused_same_ticker.length, verified_pairs_by_exchange: firstPx, dynamic_stablecoins_dropped: [...dynStable], dynamic_wrapped_or_staked_dropped: [...dynWrapped] },
      counts: C, org_days_over_threshold: { accumulation: orgDays.filter((x) => x.side > 0).length, distribution: orgDays.filter((x) => x.side < 0).length },
      org_days_by_org: orgDays.reduce((a, x) => { const k = x.org + (x.side > 0 ? ' +' : ' -'); a[k] = (a[k] || 0) + 1; return a; }, {}),
      events_without_any_return: dropped.no_entry_price,
      max_abs_daily_net_usd_by_org: Object.entries(flows).reduce((m, [k, v]) => { const [coin, , org] = k.split('|'); if (dynStable.has(coin) || dynWrapped.has(coin)) return m; m[org] = Math.max(m[org] || 0, Math.round(Math.abs(v))); return m; }, {}),
      org_coin_days_with_any_counted_flow: Object.keys(flows).length,
    },
    settings: { threshold_usd: THRESH, cost_round_trip: COST, horizons_days: HORIZONS, decision_horizon: DECISION_H, split: SPLIT, min_events: MIN_N, t_min: T_MIN },
    results,
    verdict: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, r.decision.PASS ? 'PASS' : 'FAIL'])),
  };
  fs.writeFileSync(path.join(HERE, 'results_partA.json'), JSON.stringify(out, null, 1));
  const csv = ['rule,day,coin,symbol,orgs,cats,net_usd,entry_day,' + HORIZONS.map((h) => `pair_${h},r_${h},rbtc_${h},excess_net_${h}`).join(',') + ',split'];
  for (const r of Object.keys(RULES)) {
    for (const e of events.filter((x) => x.rule === r).sort((a, b) => (a.day < b.day ? -1 : 1))) {
      csv.push([e.rule, e.day, e.coin, e.symbol, '"' + e.orgs.join('; ') + '"', '"' + e.cats.join('; ') + '"', Math.round(e.usd), e.entry_day,
        ...HORIZONS.flatMap((h) => (e.r[h] ? [e.r[h].pair, e.r[h].r.toFixed(5), e.r[h].rb.toFixed(5), e.r[h].ex_net.toFixed(5)] : ['', '', '', ''])), e.split].join(','));
    }
  }
  fs.writeFileSync(path.join(HERE, 'events_partA.csv'), csv.join('\n') + '\n');
  console.log(JSON.stringify({ counts: C, history, org_days: out.data.org_days_over_threshold, verdict: out.verdict,
    decision: Object.fromEntries(Object.entries(results).map(([k, r]) => [k, { events: r.events, with7d: r.events_with_7d_result, boundary: r.split_boundary_day, ...r.decision }])) }, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
