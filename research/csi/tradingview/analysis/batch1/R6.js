// R6 of PREREGISTRATION_RESEARCH_BATCH1.md: sharply negative funding -> short-term long BTC.
// Usage (from research/csi/tradingview): node analysis/batch1/R6.js
// Built-in modules only. Reads exports/big/btcusdt_binance_perp_1h_20261130.csv.gz and
// exports/big/btcusdt_binance_perp_funding_20261130.csv; writes analysis/batch1/results_R6.json.
//
// Rule as implemented (readings chosen before running, see "readings" in the output):
//  - at every BTCUSDT funding settlement T (8h): p = share of the settlements in [T-180d, T) whose rate <= rate(T)
//    (empirical CDF; ties count against the signal). Only settlements with a full 180 days of prior history are used.
//  - p <= 0.10 -> long the perpetual, 1x, entry at the open of the 1h bar starting at T+1h ("from the next hour"),
//    exit 24h after entry (open of the bar at entry+24h). A signal whose time is inside an open position
//    (T < current exit) moves the exit to its own entry+24h; it is the same position (no extra cost).
//  - result of a merged position = exit/entry - 1 - sum(rate_k * price_k / entry) over settlements held - 0.30%.
//    Funding price_k = open of the 1h bar at the settlement hour (as in analysis/leverage_backtest.js).
//  - a position belongs to the part in which it was opened (first signal time). Positions whose exit is after
//    the last 1h bar are dropped (reported).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const H1 = 3600e3, H8 = 8 * H1, DAY = 24 * H1;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const COST = 0.003, LOOKBACK = 180 * DAY, PCT = 0.10, HOLD = 24 * H1;

// ---------- data ----------
const barLines = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'exports/big/btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n').slice(1);
const bars = barLines.map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
const openAt = new Map(bars.map((b) => [b[0], b[1]]));
const firstBar = bars[0][0], lastBar = bars[bars.length - 1][0];
for (let i = 1; i < bars.length; i++) if (bars[i][0] - bars[i - 1][0] !== H1) throw new Error('gap in 1h bars at ' + iso(bars[i][0]));
const fund = fs.readFileSync(path.join(ROOT, 'exports/big/btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1)
  .map((l) => { const r = l.split(','); return { raw: +r[0], t: Math.round(+r[0] / H1) * H1, rate: +r[1] }; }).sort((a, b) => a.t - b.t);
for (let i = 1; i < fund.length; i++) if (fund[i].t - fund[i - 1].t !== H8) throw new Error('funding interval not 8h at ' + iso(fund[i].t));
const rateAt = new Map(fund.map((f) => [f.t, f.rate]));
// price at an hour: open of that 1h bar (no gaps in the file, checked above)
const px = (ms) => { const v = openAt.get(ms); if (v === undefined) throw new Error('no bar at ' + iso(ms)); return v; };

// ---------- signals (only past and current settlement rates are used) ----------
const signals = []; const pctSeries = [];
let lo = 0;
for (let i = 0; i < fund.length; i++) {
  const T = fund[i].t;
  if (T - LOOKBACK < fund[0].t) continue; // no full 180-day history yet
  while (fund[lo].t < T - LOOKBACK) lo++;
  let n = 0, le = 0;
  for (let j = lo; j < i; j++) { n++; if (fund[j].rate <= fund[i].rate) le++; }
  const p = le / n;
  pctSeries.push({ t: T, rate: fund[i].rate, p, n });
  if (p <= PCT) signals.push({ t: T, rate: fund[i].rate, p, n });
}

// ---------- merged positions ----------
const positions = []; let cur = null; const dropped = [];
for (const s of signals) {
  const entry = s.t + H1; // first full hour after the settlement
  if (cur && s.t < cur.exit) { cur.exit = entry + HOLD; cur.signals.push(s.t); continue; }
  if (cur) positions.push(cur);
  cur = { first_signal: s.t, entry, exit: entry + HOLD, signals: [s.t] };
}
if (cur) positions.push(cur);
const done = [];
for (const p of positions) {
  if (p.exit > lastBar) { dropped.push({ first_signal: iso(p.first_signal), entry: iso(p.entry), planned_exit: iso(p.exit), reason: 'exit after last 1h bar' }); continue; }
  const pe = px(p.entry), pxExit = px(p.exit);
  let fundRet = 0, nFund = 0;
  for (let t = Math.ceil((p.entry + 1) / H8) * H8; t < p.exit; t += H8) { const r = rateAt.get(t); if (r === undefined) throw new Error('missing funding ' + iso(t)); fundRet -= r * px(t) / pe; nFund++; }
  const priceRet = pxExit / pe - 1;
  done.push({ first_signal: p.first_signal, entry: p.entry, exit: p.exit, hours: (p.exit - p.entry) / H1, n_signals: p.signals.length, entry_px: pe, exit_px: pxExit,
    price_ret: priceRet, funding_ret: fundRet, n_funding: nFund, net: priceRet + fundRet - COST });
}

// ---------- statistics ----------
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
// deterministic bootstrap of the mean (xorshift seed fixed)
function bootCI(a, B = 20000) { let s = 123456789; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; const ms = []; for (let b = 0; b < B; b++) { let t = 0; for (let i = 0; i < a.length; i++) t += a[Math.floor(rnd() * a.length)]; ms.push(t / a.length); } ms.sort((x, y) => x - y); return [ms[Math.floor(0.025 * B)], ms[Math.floor(0.975 * B)], ms.filter((x) => x <= 0).length / B]; }
const pc = (x, d = 3) => +(x * 100).toFixed(d);
function summarize(list, from, to) {
  const net = list.map((x) => x.net);
  if (!net.length) return { positions: 0 };
  let eq = 1, peak = 1, mdd = 0; for (const x of net) { eq *= 1 + x; if (eq > peak) peak = eq; if (eq / peak - 1 < mdd) mdd = eq / peak - 1; }
  const yrs = (to - from) / (365.25 * DAY); const hrs = list.reduce((s, x) => s + x.hours, 0);
  const byYear = {}; for (const x of list) { const y = new Date(x.first_signal).getUTCFullYear(); (byYear[y] = byYear[y] || []).push(x.net); }
  const [ciLo, ciHi, pLE0] = bootCI(net);
  return {
    positions: list.length, signals: list.reduce((s, x) => s + x.n_signals, 0),
    mean_net_pct: pc(mean(net)), median_net_pct: pc(median(net)), sd_net_pct: pc(net.length > 1 ? sd(net) : 0), t_stat: +(net.length > 1 ? mean(net) / (sd(net) / Math.sqrt(net.length)) : 0).toFixed(2),
    bootstrap_95ci_mean_pct: [pc(ciLo), pc(ciHi)], bootstrap_share_mean_le_0: +pLE0.toFixed(4),
    win_rate_pct: +(100 * net.filter((x) => x > 0).length / net.length).toFixed(1),
    worst_pct: pc(Math.min(...net)), best_pct: pc(Math.max(...net)),
    mean_price_ret_pct: pc(mean(list.map((x) => x.price_ret))), mean_funding_ret_pct: pc(mean(list.map((x) => x.funding_ret))), cost_pct: pc(COST),
    mean_hours: +(hrs / list.length).toFixed(1), time_in_market_pct: +(100 * hrs * H1 / (to - from)).toFixed(1),
    compounded_total_pct: pc(eq - 1, 1), compounded_per_year_pct: pc(Math.pow(eq, 1 / yrs) - 1, 1), max_drawdown_compounded_pct: pc(mdd, 1),
    by_year: Object.fromEntries(Object.entries(byYear).map(([y, a]) => [y, { positions: a.length, mean_net_pct: pc(mean(a)), median_net_pct: pc(median(a)), sum_net_pct: pc(a.reduce((s, x) => s + x, 0), 2) }])),
  };
}

// benchmarks (reference only, not part of the criterion):
//  A) unconditional: a 24h long from the hour after EVERY settlement in the part (same 180-day eligibility, same cost and funding, not merged)
//  B) buy and hold of the perpetual over the part (open of first bar to open of last bar, funding paid, one 0.30% round trip)
function oneHold(entry, exit) { const pe = px(entry); let f = 0; for (let t = Math.ceil((entry + 1) / H8) * H8; t < exit; t += H8) f -= rateAt.get(t) * px(t) / pe; return px(exit) / pe - 1 + f - COST; }
function benchUncond(from, to) { const a = []; for (const s of pctSeries) { if (s.t < from || s.t > to) continue; const e = s.t + H1; if (e + HOLD > lastBar) continue; a.push(oneHold(e, e + HOLD)); } return { holds: a.length, mean_net_pct: pc(mean(a)), median_net_pct: pc(median(a)), win_rate_pct: +(100 * a.filter((x) => x > 0).length / a.length).toFixed(1) }; }
function benchBH(from, to) { const e = Math.ceil(Math.max(from, pctSeries[0].t, firstBar) / H1) * H1, x = Math.min(Math.floor(to / H1) * H1, lastBar); const pe = px(e); let f = 0; for (let t = Math.ceil(e / H8) * H8; t < x; t += H8) { const r = rateAt.get(t); if (r !== undefined) f -= r * px(t) / pe; } const tot = px(x) / pe - 1; return { from: iso(e), to: iso(x), price_change_pct: pc(tot, 1), funding_paid_pct_of_start: pc(-f, 1) }; }
// conditional-on-timing reference: unconditional mean of holds with the SAME durations as the strategy positions,
// starting at every eligible "hour after settlement" in the part
function benchMatched(list, from, to) { const starts = pctSeries.filter((s) => s.t >= from && s.t <= to).map((s) => s.t + H1); const durs = list.map((x) => x.exit - x.entry); let tot = 0, n = 0; for (const d of durs) for (const e of starts) { if (e + d > lastBar) continue; tot += oneHold(e, e + d); n++; } return { mean_net_pct_same_durations_all_starts: pc(tot / n), pairs: n }; }

const parts = {
  development: { from: Date.parse('2019-09-01T00:00:00Z'), to: Date.parse('2022-12-31T23:59:59Z') },
  holdout: { from: Date.parse('2023-01-01T00:00:00Z'), to: Date.parse('2026-11-30T23:59:59Z') },
};
const out = {
  test: 'R6', plan: 'PREREGISTRATION_RESEARCH_BATCH1.md, section R6',
  data: { bars: 'Binance BTCUSDT perpetual 1h ' + iso(firstBar) + ' .. ' + iso(lastBar) + ' (' + bars.length + ' bars, no gaps)', funding: 'Binance BTCUSDT funding ' + iso(fund[0].t) + ' .. ' + iso(fund[fund.length - 1].t) + ' (' + fund.length + ' settlements, all 8h apart)', first_eligible_settlement: iso(pctSeries[0].t) },
  readings: [
    'Percentile = share of settlements in the previous 180 days [T-180d, T) (current one excluded, ~540 values) with rate <= current rate (ties count against the signal, i.e. fewer signals). Signal if <= 10%.',
    'Only settlements with a full 180 days of prior funding history are eligible, so the development part effectively starts ' + iso(pctSeries[0].t) + '.',
    '"From the next hour" = entry at the open of the 1h bar that starts 1 hour after the settlement hour (settlement 00:00 -> entry 01:00), not at the 00:00 bar open.',
    'Holding: 24 hours from entry (exit at the open of the 1h bar at entry+24h). A signal at time T with T < current exit extends the exit to T+1h+24h; same position, no extra cost.',
    'Costs: 0.30% subtracted once per merged position (round trip), as the criterion states; 1x notional = equity at entry.',
    'Funding: real Binance rates; a long pays rate x notional at each settlement strictly between entry and exit; notional priced at the open of the settlement-hour bar.',
    'A merged position belongs to the part where its first signal occurred; holdout signals use 2022 funding as part of their 180-day history (past data only).',
    'Positions whose exit falls after the last available 1h bar are dropped.',
    'The criterion uses the arithmetic mean of per-position net results (not compounded).',
  ],
  params: { lookback_days: 180, percentile_threshold: PCT, hold_hours: 24, cost_round_trip: COST, leverage: 1 },
  dropped_incomplete: dropped,
};
for (const [k, r] of Object.entries(parts)) {
  const list = done.filter((x) => x.first_signal >= r.from && x.first_signal <= r.to);
  out[k] = { period: iso(r.from) + ' .. ' + iso(r.to), strategy: summarize(list, Math.max(r.from, pctSeries[0].t), r.to), benchmark_unconditional_24h: benchUncond(r.from, r.to), benchmark_same_durations: benchMatched(list, r.from, r.to), benchmark_buy_hold: benchBH(r.from, r.to) };
}
const H = out.holdout.strategy;
out.criterion = { text: 'holdout: mean result of merged position after 0.30% costs > 0 AND positions >= 30', holdout_mean_net_pct: H.mean_net_pct, holdout_positions: H.positions, passed: H.positions >= 30 && H.mean_net_pct > 0 };
out.positions = done.map((x) => ({ part: x.first_signal < parts.holdout.from ? 'dev' : 'holdout', first_signal: iso(x.first_signal), entry: iso(x.entry), exit: iso(x.exit), hours: x.hours, signals: x.n_signals, entry_px: x.entry_px, exit_px: x.exit_px, price_pct: pc(x.price_ret), funding_pct: pc(x.funding_ret), net_pct: pc(x.net) }));
out.signal_list = signals.map((s) => ({ t: iso(s.t), rate: s.rate, pct: +s.p.toFixed(4) }));
fs.writeFileSync(path.join(__dirname, 'results_R6.json'), JSON.stringify(out, null, 1) + '\n');
for (const k of ['development', 'holdout']) { const s = out[k].strategy; console.log(k, JSON.stringify({ ...s, by_year: undefined })); console.log('  by year', JSON.stringify(s.by_year)); console.log('  uncond', JSON.stringify(out[k].benchmark_unconditional_24h), 'matched', JSON.stringify(out[k].benchmark_same_durations), 'bh', JSON.stringify(out[k].benchmark_buy_hold)); }
console.log('dropped', JSON.stringify(dropped));
console.log('CRITERION', JSON.stringify(out.criterion));
