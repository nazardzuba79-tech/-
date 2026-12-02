#!/usr/bin/env node
// Paper (no real money) forward records F1 and F2 of ../PREREGISTRATION_FORWARD_2.md.
//   F1: sharply negative BTCUSDT funding -> 24h long (R6 of batch 1 without changes).
//   F2: short new Binance USDT-M perpetuals, isolated 1x margin of 2% of the account, capped loss.
// Rules, start and evaluation are frozen in frozen_rule.json; every run replays public Binance data from the start.
// Usage: node paper_forward2.js                     update STATUS_UA.md, status.json and the registry seen_contracts.json
//        node paper_forward2.js <pretendStartISO>   print only, write nothing (pretend the records started then)
//        node paper_forward2.js --selfcheck         F1 engine on the local history files vs ../analysis/batch1/results_R6.json, plus an F2 arithmetic test
//        node paper_forward2.js --history           F2 rule on perpetuals launched 2024-01-01 .. 2026-11-30: REFERENCE ONLY, writes history_reference.json
// Public endpoints only, no keys, no orders.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const DIR = __dirname;
const TV = path.join(DIR, '..');
const RULE = JSON.parse(fs.readFileSync(path.join(DIR, 'frozen_rule.json'), 'utf8'));
const H1 = 3600e3, H8 = 8 * H1, DAY = 24 * H1;
const FAPI = 'https://fapi.binance.com/fapi/v1';
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const R1 = RULE.F1, R2 = RULE.F2;
const LOOKBACK = R1.lookback_days * DAY, PCT = R1.percentile_threshold, HOLD = R1.hold_hours * H1, COST1 = 2 * R1.fee_per_side;
const FEE2 = 0.0015, FRAC2 = 0.02, MAXOPEN2 = R2.max_concurrent, LIQ2 = 2 - 0.005, HOLD2 = 7 * DAY;
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };

// ======================= F1 engine (same logic as ../analysis/batch1/R6.js) =======================
// fund: [{t, rate}] sorted, t rounded to the hour. Returns the percentile series and the signals.
function f1Signals(fund) {
  const series = [], signals = []; let lo = 0;
  for (let i = 0; i < fund.length; i++) {
    const T = fund[i].t;
    if (T - LOOKBACK < fund[0].t) continue; // no full 180-day history yet
    while (fund[lo].t < T - LOOKBACK) lo++;
    let n = 0, le = 0;
    for (let j = lo; j < i; j++) { n++; if (fund[j].rate <= fund[i].rate) le++; }
    const p = le / n; series.push({ t: T, rate: fund[i].rate, p, n });
    if (p <= PCT) signals.push({ t: T, rate: fund[i].rate, p, n });
  }
  return { series, signals };
}
// merged positions: entry = T+1h, exit = entry+24h; a signal before the current exit extends it
function f1Merge(signals) {
  const out = []; let cur = null;
  for (const s of signals) {
    const entry = s.t + H1;
    if (cur && s.t < cur.exit) { cur.exit = entry + HOLD; cur.signals.push(s.t); continue; }
    if (cur) out.push(cur);
    cur = { first_signal: s.t, entry, exit: entry + HOLD, signals: [s.t] };
  }
  if (cur) out.push(cur);
  return out;
}
// funding of a long between entry and upTo (settlements strictly after entry and strictly before exit and <= upTo)
function f1Funding(p, fund, px, pe, upTo) { let f = 0, n = 0; for (const x of fund) { if (x.t <= p.entry || x.t >= p.exit || x.t > upTo) continue; f -= x.rate * px(x.t) / pe; n++; } return { f, n }; }
function f1Close(p, fund, px) { const pe = px(p.entry), pxExit = px(p.exit); const { f, n } = f1Funding(p, fund, px, pe, Infinity); const priceRet = pxExit / pe - 1; return { ...p, hours: (p.exit - p.entry) / H1, n_signals: p.signals.length, entry_px: pe, exit_px: pxExit, price_ret: priceRet, funding_ret: f, n_funding: n, net: priceRet + f - COST1 }; }

// ======================= F2 engine =======================
// evs: [{symbol, onboard, entryT, exitT}] (only events that count); data[symbol] = {h1: Map(t -> [o,h,l,c]), d1: Map(closeTime -> close), fundAt: Map(t -> rate)}
function runF2(evs, data, from, lastHour, eq0) {
  let cash = eq0, peak = eq0, mdd = 0; const open = [], closed = [], skipped = [], log = [];
  const byEntry = new Map(); for (const e of [...evs].sort((a, b) => a.entryT - b.entryT || a.onboard - b.onboard || (a.symbol < b.symbol ? -1 : 1))) { if (!byEntry.has(e.entryT)) byEntry.set(e.entryT, []); byEntry.get(e.entryT).push(e); }
  const value = (p, price) => Math.max(0, p.margin + p.q * (p.entry - price));
  const finish = (p, t, back, how, exitPx) => { cash += back; const res = (back - p.margin0 - p.feeIn) / p.margin0; const r = { symbol: p.symbol, onboard: iso(p.onboard), entry_time: iso(p.entryT), entry_px: p.entry, exit_time: iso(t), exit_px: exitPx, how, result_pct: +(res * 100).toFixed(2), funding_pct: +(p.funding / p.margin0 * 100).toFixed(2), n_funding: p.nFunding, account_pct: +((back - p.margin0 - p.feeIn) / p.eqAtEntry * 100).toFixed(3) }; closed.push(r); log.push({ t: iso(t), what: how, symbol: p.symbol, price: exitPx, result_pct: r.result_pct }); };
  const t0 = Math.ceil(from / H1) * H1;
  for (let t = t0; t <= lastHour + H1; t += H1) {
    // 1) funding settlements at the instant t (in (entry, exit])
    for (const p of open) { const D = data[p.symbol]; const r = D.fundAt.get(t); if (r === undefined || t <= p.entryT || t > p.exitT) continue; const b = D.h1.get(t); const price = b ? b[0] : p.last; const amt = r * p.q * price; p.margin += amt; p.funding += amt; p.nFunding++; }
    // 2) exits at the daily close
    for (let i = open.length - 1; i >= 0; i--) { const p = open[i]; if (p.exitT !== t) continue; const D = data[p.symbol]; let px = D.d1.get(t), how = 'exit'; if (px === undefined) { const b = D.h1.get(t - H1); if (b) px = b[3]; else { px = p.last; how = 'exit_stale'; } } const back = Math.max(0, p.margin + p.q * (p.entry - px) - FEE2 * p.q * px); open.splice(i, 1); finish(p, t, back, how, px); }
    // 3) entries at the daily close
    for (const e of byEntry.get(t) || []) {
      const D = data[e.symbol];
      let px = D ? D.d1.get(t) : undefined; if (px === undefined && D) { const b = D.h1.get(t - H1); if (b) px = b[3]; }
      if (px === undefined || !(px > 0)) { skipped.push({ symbol: e.symbol, entry_time: iso(t), reason: 'no price' }); continue; }
      if (open.length >= MAXOPEN2) { skipped.push({ symbol: e.symbol, entry_time: iso(t), reason: '10 positions already open' }); log.push({ t: iso(t), what: 'skipped', symbol: e.symbol }); continue; }
      const eqNow = cash + open.reduce((s, p) => s + value(p, p.last), 0);
      const m = FRAC2 * eqNow, fee = FEE2 * m; if (m + fee > cash || m <= 0) { skipped.push({ symbol: e.symbol, entry_time: iso(t), reason: 'no cash' }); continue; }
      cash -= m + fee;
      const p = { symbol: e.symbol, onboard: e.onboard, entryT: t, exitT: e.exitT, entry: px, liq: px * LIQ2, q: m / px, margin: m, margin0: m, feeIn: fee, eqAtEntry: eqNow, funding: 0, nFunding: 0, last: px };
      open.push(p); log.push({ t: iso(t), what: 'entry', symbol: e.symbol, price: px, liq_price: +p.liq.toPrecision(6), margin_usd: +m.toFixed(2) });
    }
    if (t > lastHour) break;
    // 4) the 1h bar [t, t+1h): liquidation on the high, then equity at the high (worst case) and at the close
    let low = cash, cl = cash;
    for (let i = open.length - 1; i >= 0; i--) {
      const p = open[i]; const b = data[p.symbol].h1.get(t);
      if (b && b[1] >= p.liq) { open.splice(i, 1); finish(p, t + H1, 0, 'liquidation', +p.liq.toPrecision(6)); closed[closed.length - 1].exit_time = iso(t); continue; } // liquidated inside the 1h bar starting at t
      low += value(p, b ? b[1] : p.last); if (b) p.last = b[3]; cl += value(p, p.last);
    }
    if (low / peak - 1 < mdd) mdd = low / peak - 1; if (cl > peak) peak = cl;
  }
  const equity = cash + open.reduce((s, p) => s + value(p, p.last), 0);
  return { equity, cash, maxdd: mdd, closed, skipped, log,
    open: open.map((p) => ({ symbol: p.symbol, onboard: iso(p.onboard), entry_time: iso(p.entryT), planned_exit: iso(p.exitT), entry_px: p.entry, liq_price: +p.liq.toPrecision(6), last_px: p.last, margin_usd: +p.margin0.toFixed(2), unrealised_pct: +((value(p, p.last) - FEE2 * p.q * p.last - p.margin0 - p.feeIn) / p.margin0 * 100).toFixed(2), funding_pct: +(p.funding / p.margin0 * 100).toFixed(2) })) };
}
const entryTimeOf = (onboard) => Math.ceil((onboard + DAY) / DAY) * DAY;

// ======================= F2 event selection =======================
const STABLE = new Set(['USDT', 'USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'UST', 'FDUSD', 'AEUR', 'EURI', 'EUR', 'GBP', 'AUD', 'XUSD', 'USD1', 'BFUSD', 'USDE', 'RLUSD', 'USDS', 'KGST', 'U', 'RWUSD', 'PYUSD', 'SUSD', 'USDJ', 'IDRT', 'BIDR', 'BVND', 'FRXUSD', 'USDEB']);
const normBase = (b) => String(b || '').replace(/^(1000000|100000|10000|1000|1M)(?=.)/, '');
// c: {symbol, baseAsset, contractType, quoteAsset, underlyingType, onboard}; older: [{symbol, base, onboard}] of USDT-M perpetuals; renameOf(symbol) -> {from, note, added} | null
function exclusionOf(c, older, renameOf) {
  if (c.contractType !== 'PERPETUAL') return `не безстроковий USDT-M (${c.contractType})`;
  if (c.quoteAsset !== 'USDT') return `не USDT-M (рахується в ${c.quoteAsset})`;
  if (c.underlyingType === 'INDEX') return 'індекс, а не новий токен';
  const b = normBase(c.baseAsset);
  if (STABLE.has(b)) return 'стейблкоїн';
  // only contracts launched before this one count (a later contract must not change an earlier decision)
  const m = /^(.+)(UP|DOWN|BULL|BEAR)$/.exec(b); if (m && older.some((o) => o.symbol !== c.symbol && o.onboard < c.onboard && normBase(o.base) === m[1])) return 'токен з плечем';
  const same = older.filter((o) => o.symbol !== c.symbol && o.onboard < c.onboard && normBase(o.base) === b);
  if (same.length) return `перейменування або переоформлення наявного контракту ${same.map((o) => o.symbol).join(', ')}`;
  const r = renameOf(c.symbol); if (r) return r.applies ? `перейменування ${r.from} (${r.note})` : null;
  return null;
}

// ======================= network =======================
let lastFundingCall = 0;
async function getJson(url, isFunding) {
  for (let a = 0; a < 6; a++) {
    if (isFunding) { const w = lastFundingCall + 700 - Date.now(); if (w > 0) await sleep(w); lastFundingCall = Date.now(); }
    try { const r = await fetch(url); if (r.status === 200) return await r.json(); if (r.status === 400) return null; await sleep(r.status === 429 || r.status === 418 ? 60000 : 2000 * (a + 1)); } catch (e) { await sleep(2000 * (a + 1)); }
  }
  throw new Error('Біржа не віддала дані (' + url.split('?')[0] + '). Спробуйте пізніше.');
}
async function klines(symbol, interval, fromMs, toMs) { // complete bars only
  const step = interval === '1h' ? H1 : DAY, now = Date.now(), m = new Map(); let start = fromMs;
  // a short window asks for fewer bars (lower request weight at the exchange)
  const lim = toMs && toMs - fromMs < 400 * step ? 499 : 1500;
  for (;;) { const j = await getJson(`${FAPI}/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${lim}&startTime=${start}${toMs ? '&endTime=' + toMs : ''}`); if (!j || !j.length) break; for (const k of j) if (k[0] + step <= now) m.set(k[0], [k[0], +k[1], +k[2], +k[3], +k[4]]); if (j.length < lim) break; start = j[j.length - 1][0] + step; await sleep(150); }
  return [...m.values()].sort((a, b) => a[0] - b[0]);
}
async function fundingHist(symbol, fromMs, toMs) {
  const out = new Map(); let start = fromMs;
  for (;;) { const j = await getJson(`${FAPI}/fundingRate?symbol=${encodeURIComponent(symbol)}&limit=1000&startTime=${start}${toMs ? '&endTime=' + toMs : ''}`, true); if (!j || !j.length) break; for (const f of j) out.set(Math.round(f.fundingTime / H1) * H1, +f.fundingRate); const last = j[j.length - 1].fundingTime; if (j.length < 1000) break; start = last + 1; }
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([t, rate]) => ({ t, rate }));
}
// F2 data of one event: 1d bars from the launch day to the exit, 1h bars and funding from the entry to min(exit, upTo)
async function f2Data(symbol, onboard, entryT, exitT, upTo) {
  const until = Math.min(exitT, upTo);
  const d = await klines(symbol, '1d', Math.floor(onboard / DAY) * DAY, exitT - 1);
  const h = await klines(symbol, '1h', entryT - H1, until - 1);
  const f = await fundingHist(symbol, entryT, until + 60000);
  if (!d.length && !h.length) return null;
  return { src: 'fapi', h1: new Map(h.map((k) => [k[0], [k[1], k[2], k[3], k[4]]])), d1: new Map(d.map((k) => [k[0] + DAY, k[4]])), fundAt: new Map(f.map((x) => [x.t, x.rate])), first1d: d.length ? d[0][0] : null };
}

// ======================= self-check =======================
function selfcheck() {
  // --- F1 on the local history files, compared with ../analysis/batch1/results_R6.json (holdout)
  const bars = zlib.gunzipSync(fs.readFileSync(path.join(TV, 'exports/big/btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
  const openAt = new Map(bars.map((b) => [b[0], b[1]])); const lastBar = bars[bars.length - 1][0];
  const px = (ms) => { const v = openAt.get(ms); if (v === undefined) throw new Error('no bar at ' + iso(ms)); return v; };
  const fund = fs.readFileSync(path.join(TV, 'exports/big/btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return { t: Math.round(+r[0] / H1) * H1, rate: +r[1] }; }).sort((a, b) => a.t - b.t);
  const { series, signals } = f1Signals(fund);
  const done = f1Merge(signals).filter((p) => p.exit <= lastBar).map((p) => f1Close(p, fund, px));
  const from = Date.parse('2023-01-01T00:00:00Z'), to = Date.parse('2026-11-30T23:59:59Z');
  const list = done.filter((x) => x.first_signal >= from && x.first_signal <= to);
  const pc = (x, d = 3) => +(x * 100).toFixed(d); const net = list.map((x) => x.net);
  let eq = 1, peak = 1, mdd = 0; for (const x of net) { eq *= 1 + x; if (eq > peak) peak = eq; if (eq / peak - 1 < mdd) mdd = eq / peak - 1; }
  const f0 = Math.max(from, series[0].t), yrs = (to - f0) / (365.25 * DAY), hrs = list.reduce((s, x) => s + x.hours, 0);
  const mine = { positions: list.length, signals: list.reduce((s, x) => s + x.n_signals, 0), mean_net_pct: pc(mean(net)), median_net_pct: pc(median(net)), sd_net_pct: pc(sd(net)), t_stat: +(mean(net) / (sd(net) / Math.sqrt(net.length))).toFixed(2), win_rate_pct: +(100 * net.filter((x) => x > 0).length / net.length).toFixed(1), worst_pct: pc(Math.min(...net)), best_pct: pc(Math.max(...net)), mean_price_ret_pct: pc(mean(list.map((x) => x.price_ret))), mean_funding_ret_pct: pc(mean(list.map((x) => x.funding_ret))), mean_hours: +(hrs / list.length).toFixed(1), time_in_market_pct: +(100 * hrs * H1 / (to - f0)).toFixed(1), compounded_total_pct: pc(eq - 1, 1), compounded_per_year_pct: pc(Math.pow(eq, 1 / yrs) - 1, 1), max_drawdown_compounded_pct: pc(mdd, 1) };
  const R6 = JSON.parse(fs.readFileSync(path.join(TV, 'analysis/batch1/results_R6.json'), 'utf8')); const ref = R6.holdout.strategy;
  let ok = true; console.log('F1 self-check: engine on the local files vs analysis/batch1/results_R6.json, holdout 2023-01-01 .. 2026-11-30');
  for (const k of Object.keys(mine)) { const same = mine[k] === ref[k]; if (!same) ok = false; console.log(`  ${k.padEnd(30)} engine ${String(mine[k]).padStart(9)}   R6 ${String(ref[k]).padStart(9)}   ${same ? 'SAME' : 'DIFFERENT'}`); }
  const refPos = R6.positions.filter((x) => x.part === 'holdout'); let posSame = refPos.length === list.length;
  for (let i = 0; posSame && i < list.length; i++) { const a = list[i], b = refPos[i]; if (iso(a.entry) !== b.entry || iso(a.exit) !== b.exit || pc(a.net) !== b.net_pct || a.n_signals !== b.signals) posSame = false; }
  if (!posSame) ok = false;
  console.log(`  every holdout position (entry, exit, signals, net): ${posSame ? 'SAME' : 'DIFFERENT'} (${list.length} vs ${refPos.length})`);
  console.log(`  criterion as in R6: positions ${mine.positions} >= 30 and mean ${mine.mean_net_pct}% > 0 -> ${mine.positions >= 30 && mine.mean_net_pct > 0} (R6: ${R6.criterion.passed})`);
  console.log('F1 self-check result:', ok ? 'MATCHES R6' : 'DOES NOT MATCH R6');
  // --- F2 arithmetic on a made-up case (checks fees, funding, liquidation cap, 10-position limit)
  const T = Date.parse('2030-01-10T00:00:00Z'); const data = {}; const evs = [];
  const mk = (sym, path1h, d1close, fund) => { const h1 = new Map(); path1h.forEach((b, i) => h1.set(T + i * H1, b)); data[sym] = { h1, d1: new Map([[T, 100], [T + HOLD2, d1close]]), fundAt: new Map(fund) }; evs.push({ symbol: sym, onboard: T - 2 * DAY + evs.length, entryT: T, exitT: T + HOLD2 }); };
  const flat = (hi) => Array.from({ length: 7 * 24 }, () => [100, hi, 99, 100]);
  mk('AAAUSDT', flat(150), 80, [[T + 8 * H1, 0.001], [T + HOLD2, 0.001]]);
  const liqPath = flat(120); liqPath[50] = [100, 199.5, 99, 150]; mk('BBBUSDT', liqPath, 50, []);
  for (let i = 0; i < 10; i++) mk('Z' + i + 'USDT', flat(101), 100, []);
  const r = runF2(evs, data, T - DAY, T + HOLD2 + 2 * H1, 10000);
  const a = r.closed.find((x) => x.symbol === 'AAAUSDT'), b = r.closed.find((x) => x.symbol === 'BBBUSDT');
  // AAA: margin 200, q 2, price +40, funding 2 x (0.001 x 2 x 100) = 0.4, exit fee 0.15% x 160 = 0.24, entry fee 0.3 -> (200.4 + 40 - 0.24 - 200 - 0.3) / 200 = +19.93%
  const expA = +(((200 + 0.4 + 40 - 0.0015 * 2 * 80) - 200 - 0.3) / 200 * 100).toFixed(2);
  const okF2 = a && a.result_pct === expA && b && b.how === 'liquidation' && b.result_pct === -100.15 && r.skipped.length === 2 && r.closed.length === 10;
  console.log(`F2 arithmetic test: AAA result ${a && a.result_pct}% (expected ${expA}%), BBB ${b && b.how} ${b && b.result_pct}% (expected liquidation -100.15%), skipped by the 10-position limit ${r.skipped.length} (expected 2) -> ${okF2 ? 'OK' : 'WRONG'}`);
  process.exit(ok && okF2 ? 0 : 1);
}

// ======================= live / pretend / history =======================
const fmt = (x, d = 2) => (x > 0 ? '+' : '') + x.toFixed(d) + '%';
const fmtUsd = (x) => x.toFixed(2);
const readJson = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return dflt; } };
const REG_FILE = path.join(DIR, 'seen_contracts.json'), HIST_FILE = path.join(DIR, 'history_reference.json');

async function computeF1(START, now) {
  const lastHour = Math.floor(now / H1) * H1 - H1;
  const bars = await klines('BTCUSDT', '1h', Math.min(START, lastHour) - DAY);
  const fund = await fundingHist('BTCUSDT', Math.min(START, now) - LOOKBACK - 2 * DAY);
  if (!bars.length || !fund.length) throw new Error('Немає даних BTCUSDT.');
  const barAt = new Map(bars.map((b) => [b[0], b])); const lastBar = bars[bars.length - 1][0];
  // price at an hour = open of that 1h bar (as in R6); if a bar is missing, the last earlier close
  const px = (ms) => { const b = barAt.get(ms); if (b) return b[1]; let best = null; for (const x of bars) { if (x[0] < ms) best = x[4]; else break; } if (best === null) throw new Error('no BTC price at ' + iso(ms)); return best; };
  const { series, signals } = f1Signals(fund);
  const mine = signals.filter((s) => s.t >= START);
  const positions = f1Merge(mine);
  let eq = 1, peak = 1, mdd = 0; const closed = []; let open = null, pending = null;
  for (const p of positions) {
    if (p.entry > lastBar) { pending = { first_signal: iso(p.first_signal), entry: iso(p.entry) }; continue; }
    const pe = px(p.entry); const eq0 = eq;
    for (let t = p.entry; t < Math.min(p.exit, lastBar + H1); t += H1) { const b = barAt.get(t); if (!b) continue; const { f } = f1Funding(p, fund, px, pe, t); const lo = eq0 * (1 + b[3] / pe - 1 + f - COST1), cl = eq0 * (1 + b[4] / pe - 1 + f - COST1); if (lo / peak - 1 < mdd) mdd = lo / peak - 1; if (cl > peak && t + H1 < p.exit) peak = cl; }
    if (p.exit <= lastBar) { const c = f1Close(p, fund, px); eq = eq0 * (1 + c.net); if (eq > peak) peak = eq; if (eq / peak - 1 < mdd) mdd = eq / peak - 1; closed.push({ first_signal: iso(c.first_signal), entry: iso(c.entry), exit: iso(c.exit), hours: c.hours, signals: c.n_signals, entry_px: c.entry_px, exit_px: c.exit_px, price_pct: +(c.price_ret * 100).toFixed(3), funding_pct: +(c.funding_ret * 100).toFixed(3), net_pct: +(c.net * 100).toFixed(3), account_after_usd: +(RULE.start_equity_usd * eq).toFixed(2) }); }
    else { const last = bars[bars.length - 1]; const { f } = f1Funding(p, fund, px, pe, lastBar); const u = last[4] / pe - 1 + f - COST1; open = { first_signal: iso(p.first_signal), entry: iso(p.entry), planned_exit: iso(p.exit), signals: p.signals.length, entry_px: pe, last_px: last[4], unrealised_pct_if_closed_now: +(u * 100).toFixed(3) }; eq = eq0 * (1 + u); }
  }
  const lastS = series[series.length - 1];
  const nets = closed.map((x) => x.net_pct);
  return { lastHour: lastBar, price: bars[bars.length - 1][4], equity: eq, maxdd: mdd, closed, open, pending, signals_after_start: mine.length,
    mean_net_pct: nets.length ? +mean(nets).toFixed(3) : null, last_settlement: lastS ? { t: iso(lastS.t), rate: lastS.rate, percentile_pct: +(lastS.p * 100).toFixed(1), signal: lastS.p <= PCT } : null };
}

async function computeF2(START, now, opts) {
  const lastHour = Math.floor(now / H1) * H1 - H1;
  const info = await getJson(`${FAPI}/exchangeInfo`); if (!info || !info.symbols) throw new Error('Біржа не віддала список контрактів.');
  const reg = opts.registry; const renames = readJson(path.join(DIR, 'renames.json'), { live: [], history_reference: [] });
  // candidates: registry + current exchangeInfo (+ extra delisted ones in history mode)
  const cand = new Map();
  for (const c of Object.values(reg.contracts || {})) cand.set(c.symbol, { symbol: c.symbol, baseAsset: c.baseAsset, contractType: c.contractType, quoteAsset: c.quoteAsset, underlyingType: c.underlyingType, onboard: Date.parse(c.onboardDate_utc), first_seen: c.first_seen_utc, status: c.last_status });
  for (const s of info.symbols) cand.set(s.symbol, { symbol: s.symbol, baseAsset: s.baseAsset, contractType: s.contractType, quoteAsset: s.quoteAsset, underlyingType: s.underlyingType, onboard: s.onboardDate, first_seen: cand.has(s.symbol) ? cand.get(s.symbol).first_seen : null, status: s.status });
  for (const x of opts.extra || []) if (!cand.has(x.symbol)) cand.set(x.symbol, x);
  const older = [...cand.values()].filter((c) => c.contractType === 'PERPETUAL' && c.quoteAsset === 'USDT').map((c) => ({ symbol: c.symbol, base: c.baseAsset, onboard: c.onboard }));
  // USDT-M perpetuals seen on earlier runs but no longer in exchangeInfo: without them a relaunch (e.g. 1000000BOB -> BOB)
  // would switch from excluded to taken after the old contract is removed, rewriting the record in hindsight
  for (const [sym, p] of Object.entries(reg.perpetuals_seen || {})) if (!cand.has(sym)) older.push({ symbol: sym, base: p.base, onboard: Date.parse(p.onboard_utc) });
  const inWindow = (c) => c.onboard > START && (!opts.until || c.onboard < opts.until);
  const list = [...cand.values()].filter(inWindow).sort((a, b) => a.onboard - b.onboard || (a.symbol < b.symbol ? -1 : 1));
  const renameOf = (sym) => {
    if (opts.history) { const r = (renames.history_reference || []).find((x) => x.symbol === sym); return r ? { from: r.from, note: r.note, applies: true } : null; }
    const r = (renames.live || []).find((x) => x.symbol === sym); if (!r) return null; const c = cand.get(sym); const applies = c && Date.parse(r.added_utc) < entryTimeOf(c.onboard);
    return { from: r.from, note: r.note || '', applies };
  };
  const excluded = [], events = [], late = [];
  for (const c of list) {
    const why = exclusionOf(c, older, renameOf);
    if (why) { excluded.push({ symbol: c.symbol, onboard: iso(c.onboard), reason: why }); continue; }
    const r = renameOf(c.symbol); if (r && !r.applies) late.push(c.symbol);
    events.push({ symbol: c.symbol, onboard: c.onboard, entryT: entryTimeOf(c.onboard), exitT: entryTimeOf(c.onboard) + HOLD2, status: c.status, extra: !!c.extraSrc });
  }
  // data for events whose entry already happened
  const data = {}; const missing = [];
  const due = events.filter((e) => e.entryT <= lastHour + H1);
  let k = 0;
  const cache = opts.cache || null; const fromCache = [];
  for (const e of due) {
    let d = await f2Data(e.symbol, e.onboard, e.entryT, e.exitT, lastHour + H1);
    if (!d && opts.localWindow) d = opts.localWindow(e);
    // the exchange no longer serves this symbol: use the copy saved by an earlier run, so the event does not vanish
    if (!d && cache) { d = cacheToData(cache[e.symbol], e); if (d) fromCache.push(e.symbol); }
    if (d) data[e.symbol] = d; else missing.push(e.symbol);
    if (d && cache && d.src === 'fapi') cache[e.symbol] = dataToCache(d, e);
    if (opts.progress && ++k % 25 === 0) console.error(`  дані: ${k} з ${due.length}`);
  }
  const usable = events.filter((e) => e.entryT > lastHour + H1 || data[e.symbol]);
  const res = runF2(usable, data, START, lastHour, RULE.start_equity_usd);
  const waiting = events.filter((e) => e.entryT > lastHour + H1).map((e) => ({ symbol: e.symbol, onboard: iso(e.onboard), entry_time: iso(e.entryT) }));
  // launch-time check: first 1d bar later than the launch day (onboardDate may differ from the first trade)
  const lateStart = due.filter((e) => data[e.symbol] && data[e.symbol].first1d !== null && data[e.symbol].first1d > Math.floor(e.onboard / DAY) * DAY).map((e) => e.symbol);
  return { info, lastHour, events, excluded, waiting, missing, from_saved_copy: fromCache, late_rename_entries: late, first_bar_after_launch_day: lateStart, ...res };
}

// Saved copy of one event's exchange data (1h bars, daily closes, funding) inside seen_contracts.json.
// Fresh exchange data is always preferred; the copy is used only when the exchange no longer serves the symbol.
function dataToCache(d, e) {
  return { entry_utc: iso(e.entryT), exit_utc: iso(e.exitT), h1: [...d.h1.entries()].sort((a, b) => a[0] - b[0]).map(([t, b]) => [t, ...b]),
    d1: [...d.d1.entries()].sort((a, b) => a[0] - b[0]), funding: [...d.fundAt.entries()].sort((a, b) => a[0] - b[0]), first1d: d.first1d };
}
function cacheToData(c, e) {
  if (!c || c.entry_utc !== iso(e.entryT) || c.exit_utc !== iso(e.exitT)) return null; // launch time changed: the copy is for another window
  return { src: 'saved copy', h1: new Map(c.h1.map((k) => [k[0], k.slice(1)])), d1: new Map(c.d1), fundAt: new Map(c.funding), first1d: c.first1d };
}
// One contract / one saved event per line, so the daily git diff stays small and readable.
function writeRegistry(reg) {
  const keys = Object.keys(reg); const out = ['{'];
  keys.forEach((k, i) => {
    const v = reg[k]; const comma = i < keys.length - 1 ? ',' : '';
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => x && typeof x === 'object')) {
      const ks = Object.keys(v); out.push(` ${JSON.stringify(k)}: {`); ks.forEach((s, j) => out.push(`  ${JSON.stringify(s)}: ${JSON.stringify(v[s])}${j < ks.length - 1 ? ',' : ''}`)); out.push(` }${comma}`);
    } else out.push(` ${JSON.stringify(k)}: ${JSON.stringify(v)}${comma}`);
  });
  out.push('}'); fs.writeFileSync(REG_FILE, out.join('\n') + '\n');
}

function updateRegistry(reg, info, START, nowIso) {
  reg.contracts = reg.contracts || {}; let added = 0;
  for (const s of info.symbols) {
    if (!(s.onboardDate > START)) continue;
    const prev = reg.contracts[s.symbol];
    if (!prev) { reg.contracts[s.symbol] = { symbol: s.symbol, baseAsset: s.baseAsset, contractType: s.contractType, quoteAsset: s.quoteAsset, underlyingType: s.underlyingType, underlyingSubType: s.underlyingSubType || [], onboardDate_utc: new Date(s.onboardDate).toISOString(), first_seen_utc: nowIso, last_seen_utc: nowIso, last_status: s.status }; added++; }
    else { prev.last_seen_utc = nowIso; prev.last_status = s.status; const od = new Date(s.onboardDate).toISOString(); if (prev.onboardDate_utc !== od) { (prev.onboard_changes = prev.onboard_changes || []).push({ was: prev.onboardDate_utc, seen_utc: nowIso }); prev.onboardDate_utc = od; } }
  }
  // every USDT-M perpetual ever seen (any launch date), append-only: used by the rename / relaunch exclusion
  reg.perpetuals_seen = reg.perpetuals_seen || {};
  for (const s of info.symbols) if (s.contractType === 'PERPETUAL' && s.quoteAsset === 'USDT' && !reg.perpetuals_seen[s.symbol]) reg.perpetuals_seen[s.symbol] = { base: s.baseAsset, onboard_utc: new Date(s.onboardDate).toISOString(), first_seen_utc: nowIso };
  reg.event_data = reg.event_data || {};
  return added;
}

function summaryF2(res, eq0) {
  const rs = res.closed.map((x) => x.result_pct);
  return { equity_usd: +res.equity.toFixed(2), result_pct: +((res.equity / eq0 - 1) * 100).toFixed(2), maxdd_pct: +(res.maxdd * 100).toFixed(1), events_closed: rs.length, liquidations: res.closed.filter((x) => x.how === 'liquidation').length, skipped_10_open: res.skipped.filter((x) => x.reason.startsWith('10')).length, skipped_no_price: res.skipped.filter((x) => x.reason === 'no price').length, mean_event_pct: rs.length ? +mean(rs).toFixed(2) : null, median_event_pct: rs.length ? +median(rs).toFixed(2) : null, share_positive_pct: rs.length ? +(100 * rs.filter((x) => x > 0).length / rs.length).toFixed(1) : null };
}

async function history() {
  const START = Date.parse('2024-01-01T00:00:00Z') - 1, UNTIL = Date.parse('2026-12-01T00:00:00Z'), now = Date.now();
  // delisted perpetuals from the R3 data files (archive symbol lists and first bars), only those no longer in exchangeInfo
  const R3DIR = path.join(TV, 'exports/big/batch1/R3');
  const U = readJson(path.join(R3DIR, 'universe_lists.json'), { um_monthly: [], um_daily: [] });
  const first = readJson(path.join(R3DIR, 'perp_first_bar.json'), {});
  const r3 = readJson(path.join(TV, 'analysis/batch1/results_R3.json'), { events: [] });
  const info = await getJson(`${FAPI}/exchangeInfo`); const inInfo = new Set(info.symbols.map((s) => s.symbol));
  const names = new Set([...(U.um_monthly || []), ...(U.um_daily || []), ...r3.events.map((e) => e.perp).filter(Boolean)].filter((s) => s.endsWith('USDT') && !s.includes('_') && !inInfo.has(s)));
  const extra = [], notFound = [];
  for (const s of [...names].sort()) {
    const f = first[s]; const known = f ? Math.min(...[f.fapi, f.vision].filter((x) => x != null)) : null;
    let t = Number.isFinite(known) ? known : null;
    const d1 = await getJson(`${FAPI}/klines?symbol=${s}&interval=1d&startTime=0&limit=1`); if (d1 && d1.length) t = t === null ? d1[0][0] : Math.min(t, d1[0][0]);
    if (t === null) { notFound.push(s); continue; }
    if (t < START - DAY || t >= UNTIL) continue;
    // launch time = first 1h bar if the API still has it, else the start of the first day
    const h = await getJson(`${FAPI}/klines?symbol=${s}&interval=1h&startTime=${Math.floor(t / DAY) * DAY}&limit=1`); const launch = h && h.length ? h[0][0] : t;
    extra.push({ symbol: s, baseAsset: s.replace(/USDT$/, ''), contractType: 'PERPETUAL', quoteAsset: 'USDT', underlyingType: 'COIN', onboard: launch, status: 'REMOVED', extraSrc: h && h.length ? 'first 1h bar (fapi)' : 'first daily bar (R3 files)' });
    await sleep(150);
  }
  const localWindow = (e) => { // R3 cached window (1h bars + funding) for a symbol the API no longer serves
    const fn = fs.existsSync(path.join(R3DIR, 'perp')) ? fs.readdirSync(path.join(R3DIR, 'perp')).filter((x) => x.startsWith(e.symbol + '_')) : [];
    for (const f of fn) { const w = readJson(path.join(R3DIR, 'perp', f), null); if (!w || !w.kl) continue; const h1 = new Map(w.kl.map((k) => [k[0], [k[1], k[2], k[3], k[4]]])); if (!h1.has(e.entryT - H1)) continue; const d1 = new Map(); for (const k of w.kl) if ((k[0] + H1) % DAY === 0) d1.set(k[0] + H1, k[4]); return { src: 'R3 local window', h1, d1, fundAt: new Map((w.funding || []).map(([t, r]) => [Math.round(t / H1) * H1, r])), first1d: null }; }
    return null;
  };
  console.error(`Довідка 2024–2026: шукаю дані (це кілька хвилин)...`);
  const res = await computeF2(START, now, { registry: { contracts: {} }, extra, until: UNTIL, history: true, localWindow, progress: true });
  const S = summaryF2(res, RULE.start_equity_usd);
  const byYear = {}; for (const x of res.closed) { const y = x.entry_time.slice(0, 4); (byYear[y] = byYear[y] || []).push(x.result_pct); }
  const out = { label: 'REFERENCE ONLY, NOT EVIDENCE: the F2 rule applied to perpetuals launched 2024-01-01 .. 2026-11-30 as if it had existed then; the rule variant was not in a check plan before it was seen on history', computed_utc: new Date().toISOString().slice(0, 19) + 'Z',
    universe: `exchangeInfo now (${info.symbols.length} contracts, incl. SETTLING ones) + ${extra.length} removed perpetuals found in the R3 files (launch time from the first 1h bar or first daily bar)`, removed_symbols_used: extra.map((x) => `${x.symbol} (${iso(x.onboard)}, ${x.extraSrc})`), removed_symbols_without_any_date: notFound,
    events: res.events.length, excluded: res.excluded, missing_data: res.missing, first_bar_after_launch_day: res.first_bar_after_launch_day, summary: S,
    by_entry_year: Object.fromEntries(Object.entries(byYear).map(([y, a]) => [y, { events: a.length, mean_pct: +mean(a).toFixed(2), median_pct: +median(a).toFixed(2), liquidations: res.closed.filter((x) => x.entry_time.startsWith(y) && x.how === 'liquidation').length }])),
    still_open_now: res.open, closed: res.closed, skipped: res.skipped };
  fs.writeFileSync(HIST_FILE, JSON.stringify(out, null, 1) + '\n');
  console.log('ДОВІДКА, НЕ ДОКАЗ: правило F2 на ф\'ючерсах, запущених 2024-01-01 .. 2026-11-30');
  console.log(JSON.stringify({ events: out.events, excluded: res.excluded.length, missing_data: res.missing, removed_symbols_used: out.removed_symbols_used, ...S, by_entry_year: out.by_entry_year, still_open: res.open.length }, null, 1));
  const other = res.excluded.filter((x) => x.reason.startsWith('не '));
  console.log(`Виключено: ${other.length} інших контрактів (TradFi, квартальні, не в USDT); за правилами плану: ` + res.excluded.filter((x) => !x.reason.startsWith('не ')).map((x) => `${x.symbol} (${x.reason})`).join('; '));
  console.log('Найгірші:', [...res.closed].sort((a, b) => a.result_pct - b.result_pct).slice(0, 6).map((x) => `${x.symbol} ${x.entry_time.slice(0, 10)} ${x.result_pct}% ${x.how}`).join('; '));
  console.log('Найкращі:', [...res.closed].sort((a, b) => b.result_pct - a.result_pct).slice(0, 6).map((x) => `${x.symbol} ${x.entry_time.slice(0, 10)} ${x.result_pct}%`).join('; '));
  console.log('Записано у history_reference.json.');
}

async function live(PRETEND) {
  const START = Date.parse(PRETEND || RULE.start_utc); if (!Number.isFinite(START)) throw new Error('Не розумію дату старту: ' + PRETEND);
  const now = Date.now(), nowIso = new Date(now).toISOString().slice(0, 19) + 'Z', EQ0 = RULE.start_equity_usd;
  const reg = readJson(REG_FILE, { note: '', contracts: {} });
  const f1 = await computeF1(START, now);
  if (!PRETEND) reg.event_data = reg.event_data || {};
  // a pretend run reads the registry of perpetuals but writes nothing (its copies of event data are thrown away)
  const f2 = await computeF2(START, now, PRETEND ? { registry: { contracts: {}, perpetuals_seen: reg.perpetuals_seen || {} } } : { registry: reg, cache: reg.event_data });
  if (!PRETEND) { reg.note = 'contracts: USDT-M futures contracts with onboardDate after the start of the record (any type; exclusions are decided by paper_forward2.js). perpetuals_seen: every USDT-M perpetual ever seen, for the rename / relaunch exclusion. event_data: the exchange data of each F2 event (1h bars [t, open, high, low, close], daily closes [close time, close], funding [t, rate]), used only if the exchange stops serving the symbol. Appended on every run, entries are never removed.'; reg.start_utc = RULE.start_utc; updateRegistry(reg, f2.info, START, nowIso); }
  const lastHour = Math.min(f1.lastHour, f2.lastHour); const days = Math.max(0, (lastHour + H1 - START) / DAY); const started = lastHour + H1 > START;
  const F2S = summaryF2(f2, EQ0);
  const v1 = days < R1.evaluation.min_days ? 'too early' : f1.closed.length >= 30 && f1.mean_net_pct > 0 && f1.equity > 1 ? 'confirmed on new days' : 'not confirmed';
  const v2 = days < R2.evaluation.min_days || F2S.events_closed < R2.evaluation.min_events ? 'too early' : F2S.mean_event_pct > 0 && F2S.equity_usd > EQ0 ? 'confirmed on new days' : 'not confirmed';
  const status = { updated_utc: nowIso, start_utc: RULE.start_utc, pretend_start: PRETEND || null, last_closed_hour: iso(lastHour), days_since_start: +days.toFixed(1), started,
    F1: { equity_usd: +(EQ0 * f1.equity).toFixed(2), result_pct: +((f1.equity - 1) * 100).toFixed(2), maxdd_pct: +(f1.maxdd * 100).toFixed(1), positions_closed: f1.closed.length, signals_after_start: f1.signals_after_start, mean_net_pct: f1.mean_net_pct, btc_price: f1.price, last_settlement: f1.last_settlement, open: f1.open, pending_entry: f1.pending, last_positions: f1.closed.slice(-6), verdict: v1 },
    F2: { ...F2S, open: f2.open, waiting_for_entry: f2.waiting, excluded: f2.excluded, missing_data: f2.missing, from_saved_copy: f2.from_saved_copy, late_rename_entries: f2.late_rename_entries, first_bar_after_launch_day: f2.first_bar_after_launch_day, last_events: f2.log.slice(-10), closed: f2.closed, skipped: f2.skipped, verdict: v2 } };
  const ua = { 'too early': 'ще рано', 'confirmed on new days': 'підтверджено на нових днях', 'not confirmed': 'не підтверджено' };
  const L = [];
  L.push('# Паперові записи на нових днях: від\'ємне фінансування (F1) і шорт нових ф\'ючерсів (F2)', '');
  L.push(`Оновлено ${nowIso.replace('T', ' ').replace('Z', '')} за Гринвічем. Справжніх грошей тут немає: це запис того, що дали б два правила з плану \`../PREREGISTRATION_FORWARD_2.md\` від ${(PRETEND || RULE.start_utc).slice(0, 10)}. Обидва правила — не доведені переваги, їх перевіряють лише нові дні.`, '');
  if (PRETEND) L.push(`**Це уявний старт ${PRETEND}: нічого не записано, справжній старт — ${RULE.start_utc.slice(0, 10)}.**`, '');
  if (!started) L.push(`Записи ще не почалися: старт ${RULE.start_utc.replace('T', ' ').slice(0, 16)} за Гринвічем.`, '');
  L.push(`Остання закрита година: ${status.last_closed_hour}. Днів від старту: ${status.days_since_start}. Рахунок кожного запису на старті: ${EQ0} USD.`, '');
  L.push('| Запис | Зараз, USD | Результат | Найбільша просадка | Закритих угод | Середній результат угоди | Оцінка |', '|---|---|---|---|---|---|---|');
  L.push(`| F1. Від'ємне фінансування, лонг BTC | ${fmtUsd(status.F1.equity_usd)} | ${fmt(status.F1.result_pct)} | ${status.F1.maxdd_pct.toFixed(1)}% | ${status.F1.positions_closed} | ${status.F1.mean_net_pct === null ? '—' : fmt(status.F1.mean_net_pct, 3)} | ${ua[v1]} |`);
  L.push(`| F2. Шорт нових ф'ючерсів | ${fmtUsd(F2S.equity_usd)} | ${fmt(F2S.result_pct)} | ${F2S.maxdd_pct.toFixed(1)}% | ${F2S.events_closed} | ${F2S.mean_event_pct === null ? '—' : fmt(F2S.mean_event_pct)} | ${ua[v2]} |`, '');
  // F1
  L.push('## F1. Різко від\'ємне фінансування (BTCUSDT)', '');
  const ls = f1.last_settlement;
  if (ls) L.push(`Останнє фінансування ${ls.t}: ставка ${(ls.rate * 100).toFixed(4)}%. Нижчих або рівних ставок за попередні 180 днів — ${ls.percentile_pct}%. ${ls.signal ? 'Це сигнал (10% або менше).' : 'Сигналу немає (потрібно 10% або менше).'} Ціна BTC: ${f1.price}.`, '');
  if (f1.open) L.push(`Відкрита позиція: лонг з ${f1.open.entry} за ${f1.open.entry_px}, вихід за планом ${f1.open.planned_exit} (сигналів у ній: ${f1.open.signals}). Якби закрити зараз: ${fmt(f1.open.unrealised_pct_if_closed_now, 3)} після комісій.`, '');
  else if (f1.pending) L.push(`Є сигнал ${f1.pending.first_signal}, вхід о ${f1.pending.entry}.`, '');
  else L.push('Відкритої позиції немає.', '');
  if (f1.closed.length) { L.push('Останні позиції:', '', '| Вхід | Вихід | Ціна входу → виходу | Фінансування | Результат після комісій |', '|---|---|---|---|---|'); for (const x of f1.closed.slice(-6)) L.push(`| ${x.entry} | ${x.exit} | ${x.entry_px} → ${x.exit_px} | ${fmt(x.funding_pct, 3)} | ${fmt(x.net_pct, 3)} |`); L.push(''); }
  L.push(`Оцінка: ${ua[v1]}. Оцінюється не раніше ніж через ${R1.evaluation.min_days} днів: підтверджено, якщо середній результат позиції після витрат додатний, позицій щонайменше 30, а рахунок у плюсі.`, '');
  // F2
  L.push('## F2. Шорт нових ф\'ючерсів Binance з обмеженою втратою', '');
  L.push(`Нових контрактів після старту: ${f2.events.length} взято в запис, ${f2.excluded.length} не взято. Ліквідацій: ${F2S.liquidations}. Пропущено, бо вже було 10 позицій: ${F2S.skipped_10_open}.`, '');
  if (f2.open.length) { L.push('| Відкрита позиція | Вхід (шорт) | Ціна входу | Ліквідація на | Остання ціна | Застава, USD | Результат зараз |', '|---|---|---|---|---|---|---|'); for (const o of f2.open) L.push(`| ${o.symbol} (вихід ${o.planned_exit}) | ${o.entry_time} | ${o.entry_px} | ${o.liq_price} | ${o.last_px} | ${o.margin_usd} | ${fmt(o.unrealised_pct)} |`); L.push(''); } else L.push('Відкритих позицій немає.', '');
  if (f2.waiting.length) L.push('Чекають входу: ' + f2.waiting.map((w) => `${w.symbol} (запуск ${w.onboard}, вхід ${w.entry_time})`).join('; ') + '.', '');
  if (f2.excluded.length) {
    // contracts of other kinds (stocks, commodities, quarterly, other quote currency) only as counts; token-related exclusions by name
    const other = f2.excluded.filter((x) => x.reason.startsWith('не ')); const named = f2.excluded.filter((x) => !x.reason.startsWith('не '));
    const kinds = {}; for (const x of other) { const k = /TRADIFI/.test(x.reason) ? 'акції, товари, валюти (TradFi)' : /QUARTER/.test(x.reason) ? 'квартальні ф\'ючерси' : /рахується в/.test(x.reason) ? 'не в USDT' : x.reason; kinds[k] = (kinds[k] || 0) + 1; }
    if (other.length) L.push(`Не взято як не ті контракти: ${Object.entries(kinds).map(([k, n]) => `${k} — ${n}`).join('; ')}.`, '');
    if (named.length) L.push('Не взято за правилами плану: ' + named.map((x) => `${x.symbol} — ${x.reason}`).join('; ') + '.', '');
  }
  if (f2.closed.length) { L.push('Останні закриті події:', '', '| Контракт | Вхід (шорт) | Вихід | Ціна входу → виходу | Фінансування | Результат застави після витрат |', '|---|---|---|---|---|---|'); for (const x of f2.closed.slice(-8)) L.push(`| ${x.symbol} | ${x.entry_time} | ${x.exit_time}${x.how === 'liquidation' ? ' ЛІКВІДАЦІЯ' : x.how === 'exit_stale' ? ' (торги зупинились раніше)' : ''} | ${x.entry_px} → ${x.exit_px} | ${fmt(x.funding_pct)} | ${fmt(x.result_pct)} |`); L.push(''); }
  if (f2.late_rename_entries.length) L.push(`Увага: перейменування ${f2.late_rename_entries.join(', ')} внесено до списку вже після входу, тому подія лишається в записі.`, '');
  if (f2.missing.length) L.push(`Немає даних біржі для: ${f2.missing.join(', ')} (ці події не враховано).`, '');
  if (f2.from_saved_copy.length) L.push(`Біржа вже не віддає дані для: ${f2.from_saved_copy.join(', ')}, тому використано копію, збережену раніше в \`seen_contracts.json\`.`, '');
  const ev = f2.log.slice(-8);
  if (ev.length) { L.push('Останні події:', ''); for (const e of ev) L.push(`- ${e.t}: ${e.symbol} — ${e.what === 'entry' ? `шорт за ${e.price}, застава ${e.margin_usd} USD, ліквідація на ${e.liq_price}` : e.what === 'liquidation' ? `ЛІКВІДАЦІЯ на ${e.price}, втрачено заставу (${fmt(e.result_pct)})` : e.what === 'skipped' ? 'пропущено: вже 10 позицій' : `вихід за ${e.price}, результат ${fmt(e.result_pct)} застави`}`); L.push(''); }
  L.push(`Оцінка: ${ua[v2]}. Оцінюється не раніше ніж через ${R2.evaluation.min_days} днів і щонайменше ${R2.evaluation.min_events} закритих подій: підтверджено, якщо середній результат події після витрат додатний, а рахунок у плюсі.`, '');
  const H = readJson(HIST_FILE, null);
  if (H && H.summary) { const s = H.summary; L.push('## Для довідки: що правило F2 дало б у 2024–2026 (не доказ)', '', `Якби це правило існувало тоді: подій ${s.events_closed}, ліквідацій ${s.liquidations}, пропущено через 10 позицій ${s.skipped_10_open}, середній результат події ${fmt(s.mean_event_pct)}, рахунок ${fmtUsd(s.equity_usd)} USD (${fmt(s.result_pct)}), найбільша просадка ${s.maxdd_pct.toFixed(1)}%. Пораховано ${H.computed_utc.slice(0, 10)}. Це не доказ: правило з обмеженою втратою не було в плані перевірки, коли історію вже бачили. Деталі: \`history_reference.json\`.`, ''); }
  L.push('## Як це читати', '',
    '- F1: коли ставка фінансування BTC дуже низька (серед найнижчих 10% за пів року), запис купує BTC на весь рахунок без плеча на 24 години; новий сигнал під час позиції продовжує її ще на 24 години.',
    '- F2: коли на Binance запускається новий безстроковий ф\'ючерс, запис через добу після запуску (на найближчому закритті дня о 00:00 за Гринвічем) відкриває шорт на 2% рахунку без плеча і тримає 7 днів. Якщо ціна майже подвоїться (вхід × 1.995), позиція ліквідується і втрачається лише її застава.',
    '- Комісія 0.15% на вхід і на вихід, фінансування за справжньою ставкою.',
    '- Біржа показує лише теперішні контракти, тому програма веде власний список побачених контрактів і зберігає ціни та фінансування кожної події (`seen_contracts.json`) — подія не зникне, навіть якщо контракт потім закриють і біржа прибере його дані.',
    '- Це запис на нових днях, а не порада й не обіцянка.', '');
  if (PRETEND) { console.log(L.join('\n')); return; }
  writeRegistry(reg);
  fs.writeFileSync(path.join(DIR, 'status.json'), JSON.stringify(status, null, 1) + '\n');
  fs.writeFileSync(path.join(DIR, 'STATUS_UA.md'), L.join('\n'));
  console.log(`Оновлено: година ${status.last_closed_hour}, днів ${status.days_since_start}; F1 ${fmt(status.F1.result_pct)} (${status.F1.positions_closed} позицій), F2 ${fmt(F2S.result_pct)} (${F2S.events_closed} подій, ${f2.open.length} відкрито, ${f2.waiting.length} чекають)${started ? '' : '; записи ще не почалися'}`);
}

if (require.main !== module) { module.exports = { f1Signals, f1Merge, f1Close, runF2, exclusionOf, entryTimeOf, updateRegistry }; return; }
const arg = process.argv[2] || null;
const main = arg === '--selfcheck' ? async () => selfcheck() : arg === '--history' ? history : () => live(arg);
main().catch((e) => { console.error(e.message || e); process.exit(1); });
