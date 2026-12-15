'use strict';
// Independent validator for rule "P2" (altcoin basket + own Donchian 20/10 per coin).
// Written from the text description only; no code shared with analysis/portfolio_backtest.js.
// Usage: node validation/portfolio_validator.js
// Output: validation/results_portfolio_validator.json + console tables.

const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'exports', 'big', 'binance_spot_usdt_all_1d_20261130.json.gz');
const OUT = path.join(__dirname, 'results_portfolio_validator.json');
const DAY = 86400000;

const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(DATA)));
const SY = raw.symbols;
let T0 = Infinity;
for (const s of Object.values(SY)) T0 = Math.min(T0, s.t0);
const dayOf = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - T0) / DAY);
const isoOf = d => new Date(T0 + d * DAY).toISOString().slice(0, 10);
const LAST = dayOf('2026-11-30');
const isMonthFirst = d => new Date(T0 + d * DAY).getUTCDate() === 1;

// ---------------------------------------------------------------- exclusions
const STABLE = ['USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'FDUSD', 'SUSD', 'UST', 'USDS', 'USDSB', 'USDSOLD',
  'AEUR', 'EURI', 'USD1', 'USDE', 'BFUSD', 'RLUSD', 'RWUSD', 'XUSD', 'BKRW', 'KGST', 'U'];
const FIAT = ['EUR', 'GBP', 'AUD'];
const WRAPPED = ['WBTC', 'WBETH', 'BETH', 'BNSOL'];
const GOLD = ['PAXG', 'XAUT'];
const ALL_BASES = new Set(Object.values(SY).map(s => s.base));
function exclusionReason(base) {
  if (base === 'BTC') return 'btc';
  if (STABLE.includes(base)) return 'stable';
  if (FIAT.includes(base)) return 'fiat';
  if (WRAPPED.includes(base)) return 'wrapped';
  if (GOLD.includes(base)) return 'gold';
  if (/(BULL|BEAR)$/.test(base)) return 'leveraged';
  for (const suf of ['UP', 'DOWN']) {
    if (base.endsWith(suf) && base.length > suf.length && ALL_BASES.has(base.slice(0, -suf.length))) return 'leveraged';
  }
  return null;
}

// ---------------------------------------------------------------- instruments
function buildInstruments() {
  const list = [];
  for (const [sym, s] of Object.entries(SY)) {
    const n = s.c.length;
    const g0 = Math.round((s.t0 - T0) / DAY);
    const filled = i => s.q[i] === 0 && s.h[i] === s.l[i];
    const segs = [];
    let i = 0, segStart = 0;
    while (i < n) {
      if (filled(i)) {
        let j = i;
        while (j < n && filled(j)) j++;
        if (j - i >= 4) { if (i > segStart) segs.push([segStart, i - 1]); segStart = j; }
        i = j;
      } else i++;
    }
    if (segStart < n) segs.push([segStart, n - 1]);
    segs.forEach(([a, b], k) => {
      const inst = {
        id: sym + (segs.length > 1 ? '#' + (k + 1) : ''), sym, base: s.base,
        s: g0 + a, e: g0 + b,
        o: s.o.slice(a, b + 1), h: s.h.slice(a, b + 1), l: s.l.slice(a, b + 1),
        c: s.c.slice(a, b + 1), q: s.q.slice(a, b + 1),
      };
      inst.endsEarly = inst.e < LAST;
      inst.stCache = new Map();
      list.push(inst);
    });
  }
  return list;
}
function donchian(inst, N, M) {
  const n = inst.c.length, st = new Uint8Array(n);
  let cur = 0;
  for (let i = 0; i < n; i++) {
    if (!cur && i >= N) {
      let hh = -Infinity;
      for (let k = i - N; k < i; k++) if (inst.h[k] > hh) hh = inst.h[k];
      if (inst.c[i] > hh) cur = 1;
    } else if (cur && i >= M) {
      let ll = Infinity;
      for (let k = i - M; k < i; k++) if (inst.l[k] < ll) ll = inst.l[k];
      if (inst.c[i] < ll) cur = 0;
    }
    st[i] = cur;
  }
  return st;
}
const INSTR = buildInstruments();
function stateOf(inst, nIn, nOut) {
  const k = nIn + '/' + nOut;
  let st = inst.stCache.get(k);
  if (!st) { st = donchian(inst, nIn, nOut); inst.stCache.set(k, st); }
  return st;
}

// ---------------------------------------------------------------- baskets
const basketCache = new Map();
function getBasket(D, N, excl, tag) {
  excl = excl || exclusionReason;
  const key = D + '|' + N + '|' + (tag || '');
  if (basketCache.has(key)) return basketCache.get(key);
  const cand = [];
  for (const inst of INSTR) {
    if (excl(inst.base)) continue;
    if (inst.s > D - 60) continue;      // at least 60 days of history before D
    if (inst.e < D - 1) continue;       // data on the previous day
    const v = [];
    for (let d = D - 30; d <= D - 1; d++) v.push(inst.q[d - inst.s]);
    v.sort((a, b) => a - b);
    const med = (v[14] + v[15]) / 2;
    cand.push({ inst, med });
  }
  cand.sort((a, b) => b.med - a.med || (a.inst.id < b.inst.id ? -1 : 1));
  const top = cand.slice(0, N);
  basketCache.set(key, top);
  return top;
}

// ---------------------------------------------------------------- simulation
function sim(opt) {
  const o = Object.assign({ N: 30, cost: 0.0015, lag: 0, exec: 'o', delistZero: false, record: false, excl: null, tag: '', seq: false, nIn: 20, nOut: 10 }, opt);
  const start = dayOf(o.start), end = dayOf(o.end);
  if (!isMonthFirst(start)) throw new Error('start must be a month start');
  const PX = o.exec === 'o' ? 'o' : 'c';
  let cash = 1;
  const pos = new Map();
  const eq = new Float64Array(end - start + 1);
  let basket = null;
  const seqTgt = new Map();
  const rec = o.record ? {
    held: new Set(), entries: 0, exits: 0, adjusts: 0, delistExits: 0, capped: 0, fillDayTrades: 0, turnover: 0,
    pnlByInst: new Map(), contribByInst: new Map(), episodes: [], open: new Map(), dailyContribByInst: new Map(),
    nHeld: [], invested: [], lastBuyDay: new Map(),
  } : null;
  let prevE = 1;
  const flow = new Map();
  const addFlow = (inst, x) => flow.set(inst, (flow.get(inst) || 0) + x);
  const note = (inst, d, kind, value, E) => {
    if (!rec) return;
    rec[kind]++;
    rec.turnover += value / E;
    if (inst.q[d - inst.s] === 0) rec.fillDayTrades++;
    if (kind === 'entries') { rec.held.add(inst); rec.open.set(inst, { id: inst.id, open: isoOf(d), pnl: 0, contrib: 0 }); }
  };
  const tradable = (inst, d) => inst.s <= d && d <= inst.e;
  const stateAt = (inst, sd) => (sd < inst.s || sd > inst.e) ? 0 : stateOf(inst, o.nIn, o.nOut)[sd - inst.s];
  const equityAt = (d, f) => { let E = cash; for (const [inst, u] of pos) E += u * inst[f][d - inst.s]; return E; };

  for (let d = start; d <= end; d++) {
    flow.clear();
    const prevVal = new Map();
    for (const [inst, u] of pos) prevVal.set(inst, u * inst.c[Math.min(d - 1, inst.e) - inst.s]);
    const closedToday = [];
    // 1. instruments whose data ended: sold at the last price (or zero)
    for (const [inst, u] of pos) {
      if (inst.e < d) {
        const v = u * inst.c[inst.c.length - 1];
        const got = o.delistZero ? 0 : v * (1 - o.cost);
        cash += got; addFlow(inst, got); pos.delete(inst); closedToday.push(inst);
        if (rec) { rec.exits++; rec.delistExits++; rec.turnover += v / prevE; }
      }
    }
    const dd = d - o.lag;       // nominal day whose "open" decision is executed on day d
    const sd = dd - 1;          // decision close
    if (dd >= start) {
      const event = isMonthFirst(dd);
      if (event) basket = getBasket(dd, o.N, o.excl, o.tag);
      const nb = basket.length;
      if (o.strat === 'BTC') {
        if (dd === start) {
          const b = INSTR.find(x => x.sym === 'BTCUSDT');
          pos.set(b, cash * (1 - o.cost) / b[PX][d - b.s]); cash = 0;
        }
      } else if (o.seq) {
        // Emulation of the author's order handling (used only to trace differences, never for my own numbers):
        // targets on the pre-cost open equity, zero-weight orders first, then basket members in volume-rank
        // order, each buy capped by the cash available at that moment, a capped/skipped buy is not retried.
        const orders = [];
        if (event) {
          const inB = new Set(basket.map(x => x.inst));
          for (const inst of pos.keys()) if (!inB.has(inst)) orders.push([inst, 0]);
          for (const { inst } of basket) {
            const w = (o.strat === 'P2' && !stateAt(inst, sd)) ? 0 : 1 / nb;
            seqTgt.set(inst, w > 0); orders.push([inst, w]);
          }
        } else if (o.strat === 'P2') {
          for (const { inst } of basket) {
            const w = stateAt(inst, sd) ? 1 / nb : 0;
            if ((w > 0) !== (seqTgt.get(inst) || false)) { seqTgt.set(inst, w > 0); orders.push([inst, w]); }
          }
        }
        if (orders.length) {
          const E0 = equityAt(d, PX);
          orders.sort((x, y) => x[1] - y[1]);
          for (const [inst, w] of orders) {
            if (!tradable(inst, d)) continue;
            const p = inst[PX][d - inst.s], have = (pos.get(inst) || 0) * p;
            let delta = w * E0 - have;
            if (Math.abs(delta) < 1e-9) continue;
            if (delta > 0) delta = Math.min(delta, cash / (1 + o.cost));
            if (delta <= 0 && have === 0) continue;
            cash -= delta + o.cost * Math.abs(delta); addFlow(inst, -(delta + o.cost * Math.abs(delta)));
            const u = (have + delta) / p;
            if (u < 1e-12) { pos.delete(inst); closedToday.push(inst); } else pos.set(inst, u);
          }
        }
      } else if (event) {
        const targets = new Map();
        for (const { inst } of basket) {
          if (!tradable(inst, d)) continue;
          if (o.strat === 'P2' && !stateAt(inst, sd)) continue;
          targets.set(inst, 1 / nb);
        }
        let Epre = cash;
        const val = new Map();
        for (const [inst, u] of pos) { const v = u * inst[PX][d - inst.s]; val.set(inst, v); Epre += v; }
        let Epost = Epre;
        for (let it = 0; it < 30; it++) {
          let tv = 0;
          for (const [inst, w] of targets) tv += Math.abs(w * Epost - (val.get(inst) || 0));
          for (const [inst, v] of val) if (!targets.has(inst)) tv += v;
          Epost = Epre - o.cost * tv;
        }
        for (const [inst, v] of val) {
          if (!targets.has(inst)) {
            addFlow(inst, v * (1 - o.cost)); pos.delete(inst); closedToday.push(inst);
            note(inst, d, 'exits', v, Epre);
          }
        }
        let sumT = 0;
        for (const [inst, w] of targets) {
          const tgt = w * Epost, cur = val.get(inst) || 0, delta = tgt - cur;
          sumT += tgt;
          if (delta >= 0) addFlow(inst, -delta * (1 + o.cost)); else addFlow(inst, -delta * (1 - o.cost));
          note(inst, d, cur === 0 ? 'entries' : 'adjusts', Math.abs(delta), Epre);
          pos.set(inst, tgt / inst[PX][d - inst.s]);
        }
        cash = Epost - sumT;
      } else if (o.strat === 'P2') {
        for (const [inst, u] of pos) {
          if (!stateAt(inst, sd)) {
            const v = u * inst[PX][d - inst.s];
            const E = equityAt(d, PX);
            cash += v * (1 - o.cost); addFlow(inst, v * (1 - o.cost)); pos.delete(inst); closedToday.push(inst);
            note(inst, d, 'exits', v, E);
          }
        }
        for (const { inst } of basket) {
          if (pos.has(inst) || !tradable(inst, d) || !stateAt(inst, sd)) continue;
          const E = equityAt(d, PX);
          let buy = E / nb;
          const maxBuy = cash / (1 + o.cost);
          if (buy > maxBuy) { buy = maxBuy; if (rec) rec.capped++; }
          if (buy <= 1e-12) continue;
          cash -= buy * (1 + o.cost); addFlow(inst, -buy * (1 + o.cost));
          pos.set(inst, buy / inst[PX][d - inst.s]);
          note(inst, d, 'entries', buy, E);
        }
      }
    }
    // mark at the close
    const E = equityAt(d, 'c');
    eq[d - start] = E;
    if (rec) {
      const seen = new Set([...prevVal.keys(), ...pos.keys(), ...flow.keys()]);
      for (const inst of seen) {
        const valNow = pos.has(inst) ? pos.get(inst) * inst.c[d - inst.s] : 0;
        const pnl = valNow - (prevVal.get(inst) || 0) + (flow.get(inst) || 0);
        const contrib = pnl / prevE;
        rec.pnlByInst.set(inst.id, (rec.pnlByInst.get(inst.id) || 0) + pnl);
        rec.contribByInst.set(inst.id, (rec.contribByInst.get(inst.id) || 0) + contrib);
        let arr = rec.dailyContribByInst.get(inst.id);
        if (!arr) { arr = new Map(); rec.dailyContribByInst.set(inst.id, arr); }
        arr.set(d, contrib);
        const ep = rec.open.get(inst);
        if (ep) { ep.pnl += pnl; ep.contrib += contrib; }
      }
      for (const inst of closedToday) {
        const ep = rec.open.get(inst);
        if (ep) { ep.close = isoOf(d); rec.episodes.push(ep); rec.open.delete(inst); }
      }
      rec.nHeld.push(pos.size);
      let inv = 0; for (const [inst, u] of pos) inv += u * inst.c[d - inst.s];
      rec.invested.push(inv / E);
    }
    prevE = E;
  }
  if (rec) for (const ep of rec.open.values()) { ep.close = 'open'; rec.episodes.push(ep); }
  return { eq, start, end, rec, stats: stats(eq) };
}

function stats(eq) {
  const n = eq.length;
  const years = n / 365.25;
  const total = eq[n - 1];
  const cagr = Math.pow(total, 1 / years) - 1;
  let peak = 1, mdd = 0;
  for (let i = 0; i < n; i++) { if (eq[i] > peak) peak = eq[i]; const dd = eq[i] / peak - 1; if (dd < mdd) mdd = dd; }
  return { total: total - 1, cagr, mdd, ratio: mdd === 0 ? null : cagr / -mdd, days: n };
}
const pct = x => (x * 100).toFixed(2);
const short = s => ({ annual_pct: +pct(s.cagr), maxdd_pct: +pct(s.mdd), ratio: +s.ratio.toFixed(3), total_pct: +pct(s.total) });

// ---------------------------------------------------------------- run sets
const PERIODS = {
  whole: ['2018-01-01', '2026-11-30'],
  half1: ['2018-01-01', '2021-12-31'],
  half2: ['2022-01-01', '2026-11-30'],
};
function runSet(over, periods) {
  const res = {};
  for (const [name, [a, b]] of Object.entries(periods || PERIODS)) {
    res[name] = {};
    for (const strat of ['EW', 'P2', 'BTC']) {
      res[name][strat] = short(sim(Object.assign({ strat, start: a, end: b }, over)).stats);
    }
  }
  const w = res.whole, h1 = res.half1, h2 = res.half2;
  res.conditions = {
    dd_smaller_than_EW: w.P2.maxdd_pct > w.EW.maxdd_pct,
    ratio_beats_EW_and_BTC_whole: w.P2.ratio > w.EW.ratio && w.P2.ratio > w.BTC.ratio,
    ratio_beats_EW_each_half: h1.P2.ratio > h1.EW.ratio && h2.P2.ratio > h2.EW.ratio,
  };
  res.all_hold = Object.values(res.conditions).every(Boolean);
  return res;
}

// When loaded by another script (validation/portfolio_extra.js) only the engine is exported; nothing is run.
if (require.main !== module) {
  module.exports = { sim, stats, short, runSet, getBasket, exclusionReason, INSTR, SY, ALL_BASES, PERIODS, dayOf, isoOf, isMonthFirst, LAST };
  return;
}
const out = { generated: new Date().toISOString(), data_end: isoOf(LAST), instruments: INSTR.length };
out.excluded = {};
for (const b of [...ALL_BASES].sort()) { const r = exclusionReason(b); if (r) (out.excluded[r] = out.excluded[r] || []).push(b); }
out.split_instruments = INSTR.filter(x => x.id.includes('#')).map(x => `${x.id} ${isoOf(x.s)}..${isoOf(x.e)}`);

// base
out.base = runSet({});
// yearly (fresh start each year)
out.yearly = {};
for (let y = 2018; y <= 2026; y++) {
  const a = `${y}-01-01`, b = y === 2026 ? '2026-11-30' : `${y}-12-31`;
  out.yearly[y] = {};
  for (const strat of ['EW', 'P2', 'BTC']) {
    const s = sim({ strat, start: a, end: b }).stats;
    out.yearly[y][strat] = { return_pct: +pct(s.total), maxdd_pct: +pct(s.mdd) };
  }
}
// stresses
const P2020 = { whole: ['2020-01-01', '2026-11-30'], half1: ['2020-01-01', '2021-12-31'], half2: ['2022-01-01', '2026-11-30'] };
out.stress = {
  a_one_day_later: runSet({ lag: 1 }),
  b_cost_030: runSet({ cost: 0.003 }),
  c_delisted_zero: runSet({ delistZero: true }),
  d_basket_20: runSet({ N: 20 }),
  d_basket_50: runSet({ N: 50 }),
  e_start_2020: runSet({}, P2020),
  f_trade_at_close_t1: runSet({ exec: 'c' }),
  // extra, not requested
  x_two_days_later: runSet({ lag: 2 }),
  x_one_day_later_cost_030: runSet({ lag: 1, cost: 0.003 }),
  x_one_day_later_delisted_zero_cost_030: runSet({ lag: 1, cost: 0.003, delistZero: true }),
  x_no_stock_tokens: runSet({ excl: b => exclusionReason(b) || (/B$/.test(b) && SY[b + 'USDT'].t0 >= Date.UTC(2026, 5, 1)), tag: 'nostock' }),
};

// ---------------------------------------------------------------- real-world numbers (base P2, whole period)
{
  const [a, b] = PERIODS.whole;
  const r = sim({ strat: 'P2', start: a, end: b, record: true });
  const ew = sim({ strat: 'EW', start: a, end: b, record: true });
  const rec = r.rec, eq = r.eq, n = eq.length, years = n / 365.25;
  const rw = {};
  rw.distinct_instruments_held = rec.held.size;
  rw.distinct_symbols_held = new Set([...rec.held].map(x => x.sym)).size;
  rw.entries = rec.entries; rw.exits = rec.exits; rw.delist_exits = rec.delistExits; rw.rebalance_adjustments = rec.adjusts;
  rw.entries_per_year = +(rec.entries / years).toFixed(1);
  rw.orders_per_year_incl_rebalance = +((rec.entries + rec.exits + rec.adjusts) / years).toFixed(1);
  rw.turnover_per_year_x_equity = +(rec.turnover / years).toFixed(2);
  rw.cost_drag_per_year_pct = +(rec.turnover / years * 0.15).toFixed(2);
  rw.buys_capped_by_cash = rec.capped;
  rw.trades_on_zero_volume_days = rec.fillDayTrades;
  rw.ew_turnover_per_year_x_equity = +(ew.rec.turnover / years).toFixed(2);
  rw.avg_coins_held = +(rec.nHeld.reduce((x, y) => x + y, 0) / n).toFixed(2);
  rw.avg_invested_share = +(rec.invested.reduce((x, y) => x + y, 0) / n).toFixed(3);
  rw.days_fully_in_cash_share = +(rec.nHeld.filter(x => x === 0).length / n).toFixed(3);
  // concentration by coin, dollar P&L (start equity 1)
  const totalPnl = eq[n - 1] - 1;
  const byPnl = [...rec.pnlByInst.entries()].sort((x, y) => y[1] - x[1]);
  rw.total_gain_x_start_equity = +totalPnl.toFixed(3);
  rw.top10_coins_dollar = byPnl.slice(0, 10).map(([id, p]) => [id, +p.toFixed(3)]);
  rw.top10_coins_share_of_gain_dollar = +(byPnl.slice(0, 10).reduce((s, x) => s + x[1], 0) / totalPnl).toFixed(3);
  rw.coins_with_profit = byPnl.filter(x => x[1] > 0).length;
  rw.coins_with_loss = byPnl.filter(x => x[1] < 0).length;
  // concentration, time-normalised (sum of daily contributions to the equity return)
  const totalContrib = [...rec.contribByInst.values()].reduce((s, x) => s + x, 0);
  const byC = [...rec.contribByInst.entries()].sort((x, y) => y[1] - x[1]);
  rw.sum_daily_returns = +totalContrib.toFixed(3);
  rw.top10_coins_contrib = byC.slice(0, 10).map(([id, p]) => [id, +p.toFixed(3)]);
  rw.top10_coins_share_of_gain_contrib = +(byC.slice(0, 10).reduce((s, x) => s + x[1], 0) / totalContrib).toFixed(3);
  // equity without the 10 best coins (their daily contributions removed, the money sits in cash)
  for (const k of [1, 3, 5, 10]) {
    const drop = new Set(byC.slice(0, k).map(x => x[0]));
    const e2 = new Float64Array(n); let E = 1, prev = 1;
    for (let i = 0; i < n; i++) {
      const d = r.start + i;
      const ret = eq[i] / prev - 1; prev = eq[i];
      let rem = 0;
      for (const id of drop) { const m = rec.dailyContribByInst.get(id); if (m && m.has(d)) rem += m.get(d); }
      E *= 1 + ret - rem; e2[i] = E;
    }
    rw['without_top' + k + '_coins'] = short(stats(e2));
  }
  // episodes
  const eps = rec.episodes.slice().sort((x, y) => y.contrib - x.contrib);
  rw.episodes = eps.length;
  rw.episodes_winning_share = +(eps.filter(e => e.pnl > 0).length / eps.length).toFixed(3);
  rw.top10_episodes_contrib = eps.slice(0, 10).map(e => [e.id, e.open, e.close, +e.contrib.toFixed(3)]);
  rw.top10_episodes_share_of_gain_contrib = +(eps.slice(0, 10).reduce((s, e) => s + e.contrib, 0) / totalContrib).toFixed(3);
  const epsD = rec.episodes.slice().sort((x, y) => y.pnl - x.pnl);
  rw.top10_episodes_share_of_gain_dollar = +(epsD.slice(0, 10).reduce((s, e) => s + e.pnl, 0) / totalPnl).toFixed(3);
  rw.worst10_episodes_contrib = eps.slice(-10).reverse().map(e => [e.id, e.open, e.close, +e.contrib.toFixed(3)]);
  // worst day / month
  const worst = (series, start) => {
    let wd = { r: 0 }, prev = 1;
    for (let i = 0; i < series.length; i++) { const x = series[i] / prev - 1; if (x < wd.r) wd = { r: x, day: isoOf(start + i) }; prev = series[i]; }
    const months = new Map(); prev = 1; let wm = { r: 0 }, bm = { r: 0 };
    for (let i = 0; i < series.length; i++) months.set(isoOf(start + i).slice(0, 7), series[i]);
    let neg = 0;
    for (const [m, v] of months) { const x = v / prev - 1; if (x < wm.r) wm = { r: x, month: m }; if (x > bm.r) bm = { r: x, month: m }; if (x < 0) neg++; prev = v; }
    return { worst_day: [wd.day, +pct(wd.r)], worst_month: [wm.month, +pct(wm.r)], best_month: [bm.month, +pct(bm.r)], months: months.size, losing_months: neg };
  };
  rw.p2 = worst(eq, r.start);
  rw.ew = worst(ew.eq, ew.start);
  // longest time under water
  {
    let peak = 1, since = 0, longest = 0, lf = 0;
    for (let i = 0; i < n; i++) { if (eq[i] >= peak) { peak = eq[i]; since = i; } else if (i - since > longest) { longest = i - since; lf = since; } }
    rw.longest_underwater_days = longest; rw.longest_underwater_from = isoOf(r.start + lf);
    let pk = 1, pi = 0, m = 0, at = 0, from = 0;
    for (let i = 0; i < n; i++) { if (eq[i] > pk) { pk = eq[i]; pi = i; } const dd = eq[i] / pk - 1; if (dd < m) { m = dd; at = i; from = pi; } }
    rw.maxdd_from = isoOf(r.start + from); rw.maxdd_to = isoOf(r.start + at);
  }
  // baskets: new listings, liquidity, composition
  const byYear = {};
  const everInBasket = new Set();
  const artefacts = [];
  for (let d = r.start; d <= r.end; d++) {
    if (!isMonthFirst(d)) continue;
    const bk = getBasket(d, 30);
    const y = isoOf(d).slice(0, 4);
    const o = byYear[y] = byYear[y] || { months: 0, size: 0, fresh: 0, minMed: [], stock: 0 };
    o.months++; o.size += bk.length;
    o.fresh += bk.filter(x => d - x.inst.s < 180).length;
    o.stock += bk.filter(x => /B$/.test(x.inst.base) && SY[x.inst.sym].t0 >= Date.UTC(2026, 5, 1)).length;
    o.minMed.push(bk[bk.length - 1].med);
    for (const x of bk) everInBasket.add(x.inst.id);
  }
  rw.baskets_by_year = {};
  let allFresh = 0, allSize = 0;
  for (const [y, o] of Object.entries(byYear)) {
    const mm = o.minMed.slice().sort((x, y2) => x - y2);
    allFresh += o.fresh; allSize += o.size;
    rw.baskets_by_year[y] = {
      avg_size: +(o.size / o.months).toFixed(1),
      new_listing_share: +(o.fresh / o.size).toFixed(3),
      stock_token_share: +(o.stock / o.size).toFixed(3),
      smallest_member_median_usdt_min: Math.round(mm[0]),
      smallest_member_median_usdt_median: Math.round(mm[Math.floor(mm.length / 2)]),
    };
  }
  rw.new_listing_share_all = +(allFresh / allSize).toFixed(3);
  rw.distinct_instruments_ever_in_basket = everInBasket.size;
  rw.dead_instruments_ever_in_basket = [...everInBasket].filter(id => INSTR.find(x => x.id === id).endsEarly).length;
  // suspicious one-day close-to-close moves (possible redenominations) inside the basket while a member
  for (let d = r.start + 1; d <= r.end; d++) {
    let m = d; while (!isMonthFirst(m)) m--;
    if (m < r.start) continue;
    for (const { inst } of getBasket(m, 30)) {
      if (d - 1 < inst.s || d > inst.e) continue;
      const x = inst.c[d - inst.s] / inst.c[d - 1 - inst.s];
      if (x > 3 || x < 0.25) artefacts.push([inst.id, isoOf(d), inst.c[d - 1 - inst.s], inst.c[d - inst.s], 'P2 held prev close: ' + (stateOf(inst, 20, 10)[d - 2 - inst.s] ? 'yes' : 'no')]);
    }
  }
  rw.extreme_moves_inside_basket = artefacts;
  out.realworld = rw;
  out.basket_2018_01 = getBasket(dayOf('2018-01-01'), 30).map(x => x.inst.id);
  out.basket_2026_11 = getBasket(dayOf('2026-11-01'), 30).map(x => x.inst.id + ':' + Math.round(x.med / 1e6) + 'M');
  // equity checkpoints for cross-checking
  out.equity_checkpoints = {};
  for (const day of ['2018-12-31', '2019-12-31', '2020-12-31', '2021-12-31', '2022-12-31', '2023-12-31', '2024-12-31', '2025-12-31', '2026-11-30']) {
    out.equity_checkpoints[day] = { P2: +eq[dayOf(day) - r.start].toFixed(4), EW: +ew.eq[dayOf(day) - ew.start].toFixed(4) };
  }
}

fs.writeFileSync(OUT, JSON.stringify(out, null, 1));

// ---------------------------------------------------------------- console
const row = (name, s) => `${name.padEnd(8)} annual ${String(s.annual_pct).padStart(8)}%  maxDD ${String(s.maxdd_pct).padStart(7)}%  ratio ${String(s.ratio).padStart(7)}  total ${s.total_pct}%`;
const show = (title, set) => {
  console.log('\n== ' + title + (set.all_hold === undefined ? '' : `   conditions: ${JSON.stringify(set.conditions)} => ${set.all_hold ? 'HOLD' : 'FAIL'}`));
  for (const p of ['whole', 'half1', 'half2']) { console.log(' ' + p); for (const s of ['EW', 'P2', 'BTC']) console.log('   ' + row(s, set[p][s])); }
};
show('BASE', out.base);
console.log('\n== yearly (fresh start)'); for (const [y, v] of Object.entries(out.yearly)) console.log(' ', y, 'P2', v.P2.return_pct, '(dd', v.P2.maxdd_pct + ')', ' EW', v.EW.return_pct, '(dd', v.EW.maxdd_pct + ')', ' BTC', v.BTC.return_pct);
for (const [k, v] of Object.entries(out.stress)) show('STRESS ' + k, v);
console.log('\n== real world'); console.log(JSON.stringify(out.realworld, null, 1));
console.log('excluded', JSON.stringify(out.excluded));
console.log('splits', out.split_instruments.join('; '));
console.log('basket 2018-01', out.basket_2018_01.join(' '));
console.log('basket 2026-11', out.basket_2026_11.join(' '));
