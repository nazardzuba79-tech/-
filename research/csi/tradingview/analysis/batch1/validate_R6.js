// Independent validation of R6 (PREREGISTRATION_RESEARCH_BATCH1.md, section "R6.") written from the plan text only.
// Readings chosen (most conservative / literal; one reading only, not tuned):
//  - Signal at each BTCUSDT funding settlement S (every 8h). Percentile = share of the rates of the previous
//    180 days (settlement times in [S-180d, S), current excluded) that are <= current rate ("weak" percentile rank).
//    Signal if percentile <= 10%. Signals only once a full 180 days of funding history exist (first rate 2019-09-10).
//  - "24 hours from the next hour": the settlement at S is known at S; entry at the open of the 1h bar starting at
//    S+1h (not the bar starting at S), exit at the open of the bar starting at S+25h.
//  - New signal while the position is open (signal time < current exit time) extends the exit to its own S+25h.
//  - Result of a merged position (1x, notional = equity at entry): price P_exit/P_entry - 1, plus funding at every
//    settlement strictly inside (entry, exit): -rate * P_settle/P_entry (long pays positive, receives negative;
//    P_settle = open of the 1h bar starting at the settlement), minus 0.30% flat costs per position.
//  - A position belongs to the period of its entry time. Development: 2019-09 .. 2022-12-31 (effectively from
//    2020-03-08 because of the 180-day history). Holdout: entries 2023-01-01 .. 2026-11-30; a position whose exit
//    lies past the last available bar is dropped (not truncated).
//  - Pass: holdout mean merged-position result after costs > 0 AND holdout positions >= 30.
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const BIG = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big';
// Sensitivity switches (informational only, NOT used for the decision; defaults = the decision reading):
//  ENTRY_DELAY_H (default 1): entry at S+delay; PCT_MODE=strict counts previous rates < current instead of <=.
const DELAY = process.env.ENTRY_DELAY_H != null ? +process.env.ENTRY_DELAY_H : 1;
const STRICT = process.env.PCT_MODE === 'strict';
const SENS = DELAY !== 1 || STRICT;
const OUT = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/analysis/batch1/validate_R6_results' + (SENS ? `_sens_delay${DELAY}${STRICT ? '_strict' : ''}` : '') + '.json';
const H = 3600e3, D = 24 * H;
const COST = 0.003;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

// ---------- data ----------
const lines = zlib.gunzipSync(fs.readFileSync(path.join(BIG, 'btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n');
const header = lines[0];
const bars = lines.slice(1).map((l) => { const r = l.split(','); return { t: +r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] }; });
const openAt = new Map();
const checks = { header, bars: bars.length, first_bar: iso(bars[0].t), last_bar: iso(bars[bars.length - 1].t) };
let gaps = [], nonAligned = 0, badPx = 0, dup = 0;
for (let i = 0; i < bars.length; i++) {
  const b = bars[i];
  if (b.t % H !== 0) nonAligned++;
  if (!(b.o > 0 && b.c > 0 && b.h >= Math.max(b.o, b.c) && b.l <= Math.min(b.o, b.c))) badPx++;
  if (openAt.has(b.t)) dup++;
  openAt.set(b.t, b.o);
  if (i > 0 && b.t - bars[i - 1].t !== H) gaps.push(iso(bars[i - 1].t) + ' -> ' + iso(b.t));
}
checks.bar_gaps = gaps; checks.bar_nonaligned = nonAligned; checks.bar_bad_ohlc = badPx; checks.bar_dups = dup;
const lastBarT = bars[bars.length - 1].t;
// price at time ms = open of the bar starting at ms; if that bar is missing, previous bar close (logged)
const closeAt = new Map(bars.map((b) => [b.t + H, b.c]));
let pxFallback = 0;
function px(ms) { if (openAt.has(ms)) return openAt.get(ms); if (closeAt.has(ms)) { pxFallback++; return closeAt.get(ms); } return null; }

const fl = fs.readFileSync(path.join(BIG, 'btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1);
const fund = [];
let maxOff = 0;
for (const l of fl) { const r = l.split(','); const raw = +r[0]; const t = Math.round(raw / H) * H; maxOff = Math.max(maxOff, Math.abs(raw - t)); fund.push({ t, r: +r[1] }); }
fund.sort((a, b) => a.t - b.t);
const fgaps = []; let fdup = 0, fnot8 = 0;
for (let i = 1; i < fund.length; i++) { const d = fund[i].t - fund[i - 1].t; if (d === 0) fdup++; else if (d !== 8 * H) fgaps.push(iso(fund[i - 1].t) + ' -> ' + iso(fund[i].t)); }
for (const f of fund) if (f.t % (8 * H) !== 0) fnot8++;
const rates = fund.map((f) => f.r);
checks.funding = { n: fund.length, first: iso(fund[0].t), last: iso(fund[fund.length - 1].t), max_timestamp_offset_ms: maxOff, gaps: fgaps, dups: fdup, not_on_8h_grid: fnot8, min: Math.min(...rates), max: Math.max(...rates), share_exactly_0_0001: rates.filter((x) => x === 0.0001).length / rates.length };
const fundMap = new Map(fund.map((f) => [f.t, f.r]));

// ---------- signals ----------
const t0 = fund[0].t;
const signals = [];
let lo = 0;
for (let i = 0; i < fund.length; i++) {
  const S = fund[i].t;
  if (S - 180 * D < t0) continue; // need full 180 days of history
  while (fund[lo].t < S - 180 * D) lo++;
  let n = 0, le = 0;
  for (let j = lo; j < i; j++) { n++; if (STRICT ? fund[j].r < fund[i].r : fund[j].r <= fund[i].r) le++; }
  const pct = le / n;
  if (pct <= 0.10) signals.push({ S, rate: fund[i].r, pct, n });
}

// ---------- merge into positions ----------
const positions = [];
let cur = null;
for (const s of signals) {
  if (cur && s.S < cur.exit) { cur.exit = s.S + (24 + DELAY) * H; cur.signals++; continue; }
  if (cur) positions.push(cur);
  cur = { entry: s.S + DELAY * H, exit: s.S + (24 + DELAY) * H, signals: 1, firstSignal: s.S };
}
if (cur) positions.push(cur);

function evalHold(entry, exit) {
  const p0 = px(entry), p1 = px(exit);
  if (p0 == null || p1 == null) return null;
  let f = 0, nf = 0;
  for (let t = Math.ceil((entry + 1) / (8 * H)) * 8 * H; t < exit; t += 8 * H) {
    if (!fundMap.has(t)) continue;
    const p = px(t); f += -fundMap.get(t) * p / p0; nf++;
  }
  const price = p1 / p0 - 1;
  return { price, funding: f, nf, net: price + f - COST };
}
const dropped = [];
for (const p of positions) {
  if (p.exit > lastBarT) { p.dropped = true; dropped.push(iso(p.entry)); continue; }
  Object.assign(p, evalHold(p.entry, p.exit));
}

const DEV = [Date.UTC(2019, 8, 1), Date.UTC(2023, 0, 1)];
const HOLD = [Date.UTC(2023, 0, 1), Date.UTC(2026, 11, 1)];

// ---------- stats ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a) => { const b = [...a].sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
const pc = (x, d = 3) => +(100 * x).toFixed(d);
function summary(ps, range) {
  const r = ps.map((p) => p.net);
  const R = rng(12345); const bm = [];
  for (let k = 0; k < 10000; k++) { let s = 0; for (let i = 0; i < r.length; i++) s += r[Math.floor(R() * r.length)]; bm.push(s / r.length); }
  bm.sort((a, b) => a - b);
  let eq = 1, peak = 1, mdd = 0;
  // hourly mark-to-market equity (funding booked at settlements), cash when flat
  for (const p of ps) {
    const p0 = px(p.entry); let fAcc = 0;
    for (let t = p.entry + H; t <= p.exit; t += H) {
      if (t < p.exit && t % (8 * H) === 0 && fundMap.has(t)) fAcc += -fundMap.get(t) * px(t) / p0;
      const val = eq * (px(t) / p0 + fAcc - (t === p.exit ? COST : COST / 2));
      peak = Math.max(peak, val); mdd = Math.min(mdd, val / peak - 1);
    }
    eq *= 1 + p.net; peak = Math.max(peak, eq);
  }
  const years = (range[1] - range[0]) / (365.25 * D);
  const hours = ps.reduce((s, p) => s + (p.exit - p.entry) / H, 0);
  const byYear = {};
  for (const p of ps) { const y = new Date(p.entry).getUTCFullYear(); (byYear[y] = byYear[y] || []).push(p.net); }
  const sorted = [...r].sort((a, b) => b - a);
  return {
    positions: r.length, signals: ps.reduce((s, p) => s + p.signals, 0),
    mean_pct: pc(mean(r)), median_pct: pc(median(r)), sd_pct: pc(sd(r)), t: +(mean(r) / (sd(r) / Math.sqrt(r.length))).toFixed(2),
    bootstrap95_pct: [pc(bm[249]), pc(bm[9749])], bootstrap_share_mean_le0: +(bm.filter((x) => x <= 0).length / bm.length).toFixed(3),
    win_pct: pc(r.filter((x) => x > 0).length / r.length, 1), worst_pct: pc(Math.min(...r), 2), best_pct: pc(Math.max(...r), 2),
    mean_price_pct: pc(mean(ps.map((p) => p.price))), mean_funding_pct: pc(mean(ps.map((p) => p.funding))), cost_pct: -100 * COST,
    mean_hold_h: +(hours / ps.length).toFixed(1), time_in_market_pct: pc(hours / ((range[1] - range[0]) / H), 1),
    compounded_pct: pc(eq - 1, 1), cagr_pct: pc(eq ** (1 / years) - 1, 1), max_dd_hourly_mtm_pct: pc(mdd, 1),
    by_year: Object.fromEntries(Object.entries(byYear).map(([y, a]) => [y, { mean_pct: pc(mean(a), 2), n: a.length }])),
    mean_without_5_best_pct: pc(mean(sorted.slice(5))),
  };
}
const inR = (p, R) => !p.dropped && p.entry >= R[0] && p.entry < R[1];
const devP = positions.filter((p) => inR(p, DEV)), holdP = positions.filter((p) => inR(p, HOLD));
const devRange = [devP[0].entry, DEV[1]], holdRange = [HOLD[0], Math.min(HOLD[1], lastBarT)];

// references
function ref24(R) {
  const a = [];
  for (const f of fund) { if (f.t < R[0] || f.t >= R[1]) continue; if (f.t - 180 * D < t0) continue; const e = evalHold(f.t + H, f.t + 25 * H); if (e && f.t + 25 * H <= lastBarT) a.push(e.net); }
  return { n: a.length, mean_pct: pc(mean(a)), median_pct: pc(median(a)), win_pct: pc(a.filter((x) => x > 0).length / a.length, 1) };
}
function refSameLen(ps, R) {
  // for each position length, mean over every eligible settlement start (entry S+1h) in the period
  const starts = fund.filter((f) => f.t >= R[0] && f.t < R[1] && f.t - 180 * D >= t0).map((f) => f.t + H);
  const cache = new Map(); const out = [];
  for (const p of ps) {
    const L = p.exit - p.entry;
    if (!cache.has(L)) { const a = []; for (const s of starts) { if (s + L > lastBarT) continue; const e = evalHold(s, s + L); if (e) a.push(e.net); } cache.set(L, mean(a)); }
    out.push(cache.get(L));
  }
  return pc(mean(out));
}
function bh(R) { const a = px(R[0]), b = px(Math.min(R[1], lastBarT)); let f = 0; for (const x of fund) if (x.t > R[0] && x.t < R[1]) f += x.r * px(x.t) / a; return { price_pct: pc(b / a - 1, 1), funding_paid_by_1x_long_pct_of_start_notional: pc(f, 1) }; }

const dev = summary(devP, devRange), hold = summary(holdP, holdRange);
const pass = hold.mean_pct > 0 && hold.positions >= 30;
const out = {
  test: 'R6 independent validation (validate_R6.js, plan text only)',
  readings: 'percentile = share of previous-180-day rates <= current (current excluded), signal if <= 10%; entry open of bar S+1h, exit open of bar S+25h; extension if new signal time < current exit; funding -rate*P_settle/P_entry at settlements inside the hold; flat 0.30% cost per merged position; position belongs to period of its entry; incomplete final position dropped',
  data_checks: checks, price_fallbacks_used: pxFallback, dropped_incomplete_positions: dropped,
  total_signals: signals.length, total_positions: positions.length,
  development: { from: iso(devRange[0]), to: '2022-12-31', ...dev },
  holdout: { from: '2023-01-01', to: iso(holdRange[1]), ...hold },
  reference_24h_every_settlement: { development: ref24(DEV), holdout: ref24(HOLD) },
  reference_same_lengths_every_start_mean_pct: { development: refSameLen(devP, DEV), holdout: refSameLen(holdP, HOLD) },
  reference_buy_and_hold: { development: bh([devRange[0], DEV[1]]), holdout: bh(HOLD) },
  criterion: 'holdout mean merged-position result after 0.30% costs (and funding) > 0 and holdout positions >= 30',
  pass,
  holdout_positions_list: holdP.map((p) => ({ entry: iso(p.entry), exit: iso(p.exit), signals: p.signals, net_pct: pc(p.net), price_pct: pc(p.price), funding_pct: pc(p.funding) })),
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
const { holdout_positions_list, ...brief } = out;
console.log(JSON.stringify(brief, null, 1));
