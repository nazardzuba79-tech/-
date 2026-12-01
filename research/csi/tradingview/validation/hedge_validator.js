// Independent validator for the "hedge / funding carry" backtest (S1, K1, K2).
// Written from the textual description only. No imports from analysis/.
// Usage: node validation/hedge_validator.js [--json out.json]
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const BIG = path.join(__dirname, '..', 'exports', 'big');
const H1 = 3600000, H4 = 4 * H1, DAY = 24 * H1, YEAR = 365.25 * DAY;
const END_TAG = '20261130';

// ---------- loading ----------
function load1h(sym, kind) {
  const f = path.join(BIG, `${sym}_binance_${kind}_1h_${END_TAG}.csv.gz`);
  const rows = zlib.gunzipSync(fs.readFileSync(f)).toString('utf8').trim().split(/\r?\n/);
  rows.shift();
  const out = [];
  for (const r of rows) {
    const p = r.split(',');
    out.push({ t: +p[0], o: +p[1], h: +p[2], l: +p[3], c: +p[4] });
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}
function loadFunding(sym, raw) {
  const f = path.join(BIG, `${sym}_binance_perp_funding_${END_TAG}.csv`);
  const rows = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/);
  rows.shift();
  // funding stamps carry a few ms of jitter (e.g. 08:00:00.001); snap to the nearest minute
  return rows.map(r => { const p = r.split(','); return { t: raw ? +p[0] : Math.round(+p[0] / 60000) * 60000, rate: +p[1] }; })
    .sort((a, b) => a.t - b.t);
}

// ---------- aggregation ----------
function aggregate(bars, span) {
  const out = [];
  let cur = null;
  for (const b of bars) {
    const k = Math.floor(b.t / span) * span;
    if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, n: 1 }; out.push(cur); }
    else { if (b.h > cur.h) cur.h = b.h; if (b.l < cur.l) cur.l = b.l; cur.c = b.c; cur.n++; }
  }
  return out;
}

// ---------- rules ----------
// Donchian long-only state per bar (decision at that bar's close).
function donchianState(bars, nIn, nOut) {
  const st = new Array(bars.length).fill(0);
  let pos = 0;
  for (let i = 0; i < bars.length; i++) {
    if (i >= nIn) {
      let hh = -Infinity;
      for (let j = i - nIn; j < i; j++) if (bars[j].h > hh) hh = bars[j].h;
      if (pos === 0 && bars[i].c > hh) pos = 1;
    }
    if (i >= nOut && pos === 1) {
      let ll = Infinity;
      for (let j = i - nOut; j < i; j++) if (bars[j].l < ll) ll = bars[j].l;
      // an entry and an exit cannot both be true on the same bar (close > prior highs >= prior lows)
      if (bars[i].c < ll) pos = 0;
    }
    st[i] = pos;
  }
  return st;
}
// Supertrend, TradingView convention. Returns 1 when trend is up (in market), 0 when down.
function supertrendState(bars, len, factor) {
  const n = bars.length, st = new Array(n).fill(0);
  let atr = NaN, trSum = 0;
  let prevUp = NaN, prevLo = NaN, prevSt = NaN, prevAtr = NaN, dir = 1; // dir 1 = down (TV), -1 = up
  for (let i = 0; i < n; i++) {
    const b = bars[i];
    const tr = i === 0 ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c));
    if (i < len) { trSum += tr; atr = i === len - 1 ? trSum / len : NaN; }
    else atr = (atr * (len - 1) + tr) / len;
    const mid = (b.h + b.l) / 2;
    let up = mid + factor * atr, lo = mid - factor * atr;
    const pc = i > 0 ? bars[i - 1].c : NaN;
    const pLo = Number.isNaN(prevLo) ? 0 : prevLo, pUp = Number.isNaN(prevUp) ? 0 : prevUp;
    lo = (lo > pLo || pc < pLo) ? lo : pLo;
    up = (up < pUp || pc > pUp) ? up : pUp;
    if (Number.isNaN(prevAtr)) dir = 1;
    else if (prevSt === prevUp) dir = b.c > up ? -1 : 1;
    else dir = b.c < lo ? 1 : -1;
    const stv = dir === -1 ? lo : up;
    st[i] = dir === -1 ? 1 : 0;
    prevUp = up; prevLo = lo; prevSt = stv; prevAtr = atr;
  }
  return st;
}

// E3 exposure per spot 4h bar (known at that bar's close).
function e3Exposure(spot4h) {
  const days = aggregate(spot4h, DAY);
  const dSt = donchianState(days, 20, 10);
  const stSt = supertrendState(spot4h, 10, 3);
  const d4St = donchianState(spot4h, 55, 20);
  const dayIdx = new Map(days.map((d, i) => [d.t, i]));
  const exp = new Array(spot4h.length), parts = new Array(spot4h.length);
  for (let i = 0; i < spot4h.length; i++) {
    const b = spot4h[i];
    const di = dayIdx.get(Math.floor(b.t / DAY) * DAY);
    // the day's decision is known only at the close of its 20:00 bar; before that use the previous day
    const dayClosed = (b.t % DAY) === 20 * H1;
    const a = dayClosed ? dSt[di] : (di > 0 ? dSt[di - 1] : 0);
    parts[i] = [a, stSt[i], d4St[i]];
    exp[i] = (a + stSt[i] + d4St[i]) / 3;
  }
  return { exp, parts };
}

// ---------- data set per symbol ----------
function prepare(sym, o = {}) {
  const spot1 = load1h(sym, 'spot'), perp1 = load1h(sym, 'perp'), fund = loadFunding(sym, o.rawFundingStamps);
  const spot4 = aggregate(spot1, H4), perp4 = aggregate(perp1, H4);
  const { exp, parts } = e3Exposure(spot4);
  // common grid: 4h buckets present in both series
  const pIdx = new Map(perp4.map((b, i) => [b.t, i]));
  const grid = [];
  for (let i = 0; i < spot4.length; i++) {
    const j = pIdx.get(spot4[i].t);
    if (j === undefined) continue;
    grid.push({ t: spot4[i].t, so: spot4[i].o, sc: spot4[i].c, po: perp4[j].o, pc: perp4[j].c, ph: perp4[j].h, e: exp[i], parts: parts[i], sn: spot4[i].n, pn: perp4[j].n });
  }
  const firstPerp = perp1[0].t;
  return { sym, spot1, perp1, spot4, perp4, fund, grid, firstPerp, evalStart: firstPerp + 210 * DAY };
}

// ---------- simulation ----------
// opt: delay (extra bars of execution delay), cost, fundPosMult (scale positive funding), fundAllMult,
//      fundConv: 'end' => funding stamped T belongs to holding interval (open_k, open_k+1]; 'start' => [open_k, open_k+1)
function simulate(d, mode, opt = {}) {
  const delay = opt.delay || 0, cost = opt.cost === undefined ? 0.0015 : opt.cost;
  const fPos = opt.fundPosMult === undefined ? 1 : opt.fundPosMult, fAll = opt.fundAllMult === undefined ? 1 : opt.fundAllMult;
  const conv = opt.fundConv || 'end';
  const g = d.grid, n = g.length;
  let k0 = g.findIndex(b => b.t >= d.evalStart);
  if (opt.k0 !== undefined) k0 = opt.k0;
  // funding per interval k (open_k -> open_k+1)
  const F = new Float64Array(n);
  let fi = 0; const fund = d.fund;
  let fundSum = 0, fundCount = 0;
  for (let k = 0; k < n - 1; k++) {
    const a = g[k].t, b = g[k + 1].t;
    if (conv === 'end') { while (fi < fund.length && fund[fi].t <= a) fi++; }
    else { while (fi < fund.length && fund[fi].t < a) fi++; }
    let s = 0, j = fi;
    while (j < fund.length && (conv === 'end' ? fund[j].t <= b : fund[j].t < b)) {
      let r = fund[j].rate; if (r > 0) r *= fPos; r *= fAll; s += r;
      if (k >= k0) { fundSum += fund[j].rate; fundCount++; }
      j++;
    }
    F[k] = s; fi = j;
  }
  const posAt = k => { // exposure of the E3 rule that applies to interval k
    const i = k - 1 - delay; return i >= 0 ? g[i].e : 0;
  };
  const eq = [], ts = [];
  let equity = 1, changes = 0, turnover = 0;
  let prevE = null;
  let sumSpot = 0, sumPerpLeg = 0, sumFund = 0, sumCost = 0;
  for (let k = k0; k < n - 1; k++) {
    const e = posAt(k), h = 1 - e;
    // costs at open k
    let c = 0;
    if (k === k0) {
      if (mode === 'S1') c = cost * e;
      else if (mode === 'K1') c = cost * 1 + cost * h;
      else if (mode === 'K2') c = cost * 2;
      else if (mode === 'S0') c = cost;
    } else if (mode === 'S1' || mode === 'K1') {
      const dlt = Math.abs(e - prevE);
      if (dlt > 1e-12) { c = cost * dlt; changes++; turnover += dlt; }
    }
    equity *= (1 - c); sumCost += Math.log(1 - c);
    eq.push(equity); ts.push(g[k].t);
    const rs = g[k + 1].so / g[k].so - 1, rp = g[k + 1].po / g[k].po - 1;
    let r;
    if (mode === 'S1') r = e * rs;
    else if (mode === 'K1') r = rs - h * rp + h * F[k];
    else if (mode === 'K2') r = rs - rp + F[k];
    else if (mode === 'S0') r = rs;
    sumSpot += (mode === 'S1' ? e : 1) * rs; sumPerpLeg += (mode === 'K1' ? -h * rp : mode === 'K2' ? -rp : 0);
    sumFund += (mode === 'K1' ? h * F[k] : mode === 'K2' ? F[k] : 0);
    equity *= (1 + r);
    prevE = e;
  }
  eq.push(equity); ts.push(g[n - 1].t);
  return { eq, ts, changes, turnover, fundSum, fundCount, k0, sumSpot, sumPerpLeg, sumFund, sumCost };
}

function stats(eq, ts, a, b) { // indexes a..b inclusive of the equity array
  let peak = eq[a], mdd = 0;
  for (let i = a; i <= b; i++) { if (eq[i] > peak) peak = eq[i]; const dd = eq[i] / peak - 1; if (dd < mdd) mdd = dd; }
  const years = (ts[b] - ts[a]) / YEAR;
  return { from: new Date(ts[a]).toISOString(), to: new Date(ts[b]).toISOString(), years: +years.toFixed(4),
    total: eq[b] / eq[a] - 1, cagr: Math.pow(eq[b] / eq[a], 1 / years) - 1, mdd };
}
function report(d, mode, opt) {
  const s = simulate(d, mode, opt), n = s.eq.length;
  // whole period: equity before the initial cost is 1, so prepend it
  const eqW = [1].concat(s.eq), tsW = [s.ts[0]].concat(s.ts);
  const whole = stats(eqW, tsW, 0, n);
  const midT = (s.ts[0] + s.ts[n - 1]) / 2;
  let m = s.ts.findIndex(t => t >= midT);
  const h1 = stats(eqW, tsW, 0, m + 1), h2 = stats(s.eq, s.ts, m, n - 1);
  // changes per half
  const g = d.grid; let c1 = 0, c2 = 0;
  if (mode === 'S1' || mode === 'K1') {
    const delay = (opt && opt.delay) || 0;
    for (let k = s.k0 + 1; k < g.length - 1; k++) {
      const e = k - 1 - delay >= 0 ? g[k - 1 - delay].e : 0, p = k - 2 - delay >= 0 ? g[k - 2 - delay].e : 0;
      if (Math.abs(e - p) > 1e-12) { if (g[k].t < s.ts[m]) c1++; else c2++; }
    }
  }
  whole.changesPerYear = s.changes / whole.years; h1.changesPerYear = c1 / h1.years; h2.changesPerYear = c2 / h2.years;
  return { whole, h1, h2, fundSum: s.fundSum, fundCount: s.fundCount, turnover: s.turnover,
    parts: { spot: s.sumSpot, perpLeg: s.sumPerpLeg, funding: s.sumFund, costLog: s.sumCost }, sim: s };
}
function perYear(s) {
  const out = {};
  let a = 0;
  for (let i = 1; i <= s.eq.length; i++) {
    const y0 = new Date(s.ts[a]).getUTCFullYear();
    if (i === s.eq.length || new Date(s.ts[i]).getUTCFullYear() !== y0) {
      const b = Math.min(i, s.eq.length - 1);
      const st = stats(s.eq, s.ts, a, b);
      out[y0] = { ret: st.total, mdd: st.mdd };
      a = b; if (i >= s.eq.length - 1) break;
    }
  }
  return out;
}

// ---------- second engine: real unit holdings, no free rebalancing ----------
// Holds spot units qs, short perp units qp and a USDT balance (idle cash for S1, futures margin otherwise).
// Trades happen only (1) when the E3 target changes, (2) when the short drifts from its target share of
// equity by more than `band`; every traded notional on either leg pays `cost`.
// Funding is paid on the short's notional at the price of the funding moment.
// modes: 'S1'  spot = e*E, rest cash
//        'K1'  spot = E, short = (1-e)*E                      (as claimed: zero USDT margin)
//        'K1s' spot = (e + w*(1-e))*E, short = w*(1-e)*E, USDT margin = (1-w)*(1-e)*E
//        'K2'  spot = w*E, short = w*E, USDT margin = (1-w)*E  (w = 1 is the claim)
function simulateUnits(d, mode, opt = {}) {
  const delay = opt.delay || 0, cost = opt.cost === undefined ? 0.0015 : opt.cost, w = opt.w === undefined ? 1 : opt.w;
  const band = opt.band === undefined ? 0.2 : opt.band, maint = opt.maint === undefined ? 0.01 : opt.maint;
  const g = d.grid, n = g.length, fund = d.fund;
  const k0 = g.findIndex(b => b.t >= d.evalStart);
  const posAt = k => { const i = k - 1 - delay; return i >= 0 ? g[i].e : 0; };
  let qs = 0, qp = 0, usdt = 1, fi = 0;
  while (fi < fund.length && fund[fi].t <= g[k0].t) fi++;
  const eq = [], ts = [];
  let trades = 0, turnover = 0, fees = 0, prevE = null, minMargin = { v: Infinity }, fundingUsd = 0;
  const liq = [];
  const targets = (E, e) => {
    const h = 1 - e;
    if (mode === 'S1') return [e * E, 0];
    if (mode === 'K1') return [E, h * E];
    if (mode === 'K1s') return [(e + w * h) * E, w * h * E];
    return [w * E, w * E];
  };
  const rebalance = (k, e) => {
    const S = g[k].so, P = g[k].po, E = qs * S + usdt;
    const [tS, tP] = targets(E, e);
    const tr = Math.abs(tS - qs * S) + Math.abs(tP - qp * P), fee = cost * tr;
    usdt = E - tS - fee; qs = tS / S; qp = tP / P; trades++; turnover += tr / E; fees += fee / E;
  };
  for (let k = k0; k < n - 1; k++) {
    const e = posAt(k);
    const P = g[k].po, E = qs * g[k].so + usdt;
    let need = k === k0 || (mode !== 'K2' && Math.abs(e - prevE) > 1e-12);
    if (!need && qp > 0) {
      const tP = targets(E, e)[1];
      if (tP > 0 && Math.abs(qp * P / tP - 1) > band) need = true;
    }
    if (need) rebalance(k, e);
    prevE = e;
    eq.push(qs * g[k].so + usdt); ts.push(g[k].t);
    // worst point for the short inside the bar (last-price high of the perp); all usdt is futures margin here
    if (qp > 0 && (mode === 'K1s' || mode === 'K2') && w < 1) {
      const ratio = (usdt - qp * (g[k].ph - P)) / (qp * g[k].ph);
      if (ratio < minMargin.v) minMargin = { v: ratio, t: new Date(g[k].t).toISOString() };
      if (ratio < maint) liq.push(new Date(g[k].t).toISOString());
    }
    const P1 = g[k + 1].po;
    usdt -= qp * (P1 - P);
    while (fi < fund.length && fund[fi].t <= g[k + 1].t) { const f = qp * P1 * fund[fi].rate; usdt += f; fundingUsd += f; fi++; }
  }
  eq.push(qs * g[n - 1].so + usdt); ts.push(g[n - 1].t);
  return { eq, ts, trades, turnover, fees, minMargin, liq };
}
function reportUnits(d, mode, opt) {
  const s = simulateUnits(d, mode, opt), n = s.eq.length;
  const eqW = [1].concat(s.eq), tsW = [s.ts[0]].concat(s.ts);
  const midT = (s.ts[0] + s.ts[n - 1]) / 2, m = s.ts.findIndex(t => t >= midT);
  return { whole: stats(eqW, tsW, 0, n), h1: stats(eqW, tsW, 0, m + 1), h2: stats(s.eq, s.ts, m, n - 1), trades: s.trades, turnover: s.turnover, fees: s.fees, minMargin: s.minMargin, liqBars: s.liq.length, firstLiq: s.liq[0] || null };
}

// ---------- real-world risk numbers ----------
function riskNumbers(d) {
  const sIdx = new Map(d.spot1.map(b => [b.t, b]));
  const end = d.perp1[d.perp1.length - 1].t;
  let maxGap = { v: -Infinity }, minGap = { v: Infinity }, sumAbs = 0, cnt = 0;
  let max1hCC = { v: -Infinity }, max1hHC = { v: -Infinity }, max24CC = { v: -Infinity }, max24HC = { v: -Infinity }, max7d = { v: -Infinity }, max30d = { v: -Infinity };
  let gapHL = { v: -Infinity };
  const p = d.perp1;
  for (let i = 0; i < p.length; i++) {
    const b = p[i]; if (b.t < d.evalStart || b.t > end) continue;
    const s = sIdx.get(b.t);
    const iso = new Date(b.t).toISOString();
    if (s) {
      const gp = b.c / s.c - 1; cnt++; sumAbs += Math.abs(gp);
      if (gp > maxGap.v) maxGap = { v: gp, t: iso, perp: b.c, spot: s.c };
      if (gp < minGap.v) minGap = { v: gp, t: iso, perp: b.c, spot: s.c };
      // crude in-bar bound: perp high vs spot high in the same hour (not simultaneous prints)
      const gh = b.h / s.h - 1; if (gh > gapHL.v) gapHL = { v: gh, t: iso };
    }
    if (i >= 1) {
      const r = b.c / p[i - 1].c - 1; if (r > max1hCC.v) max1hCC = { v: r, t: iso };
      const r2 = b.h / p[i - 1].c - 1; if (r2 > max1hHC.v) max1hHC = { v: r2, t: iso };
    }
    if (i >= 24) {
      const r = b.c / p[i - 24].c - 1; if (r > max24CC.v) max24CC = { v: r, t: iso };
      const r2 = b.h / p[i - 24].c - 1; if (r2 > max24HC.v) max24HC = { v: r2, t: iso };
    }
    if (i >= 168) { const r = b.h / p[i - 168].c - 1; if (r > max7d.v) max7d = { v: r, t: iso }; }
    if (i >= 720) { const r = b.h / p[i - 720].c - 1; if (r > max30d.v) max30d = { v: r, t: iso }; }
  }
  return { hoursCompared: cnt, meanAbsGap: sumAbs / cnt, maxGap, minGap, maxHighVsSpotHighSameHour: gapHL,
    max1hCloseToClose: max1hCC, max1hPrevCloseToHigh: max1hHC, max24hCloseToClose: max24CC, max24hCloseToHigh: max24HC,
    max7dCloseToHigh: max7d, max30dCloseToHigh: max30d };
}

// ---------- main ----------
const pct = (x, dgt = 2) => (x * 100).toFixed(dgt) + '%';
function line(name, r) {
  const f = x => `CAGR ${pct(x.cagr).padStart(8)}  MDD ${pct(x.mdd).padStart(8)}  chg/yr ${x.changesPerYear.toFixed(1).padStart(6)}`;
  console.log(`${name.padEnd(28)} whole: ${f(r.whole)} | H1: ${f(r.h1)} | H2: ${f(r.h2)}`);
}
function strip(r) { const { sim, ...rest } = r; return rest; }

function main() {
  const out = {};
  const btc = prepare('btcusdt');
  const g = btc.grid;
  console.log('BTC first perp bar', new Date(btc.firstPerp).toISOString(), 'evalStart', new Date(btc.evalStart).toISOString());
  console.log('grid bars', g.length, 'first', new Date(g[0].t).toISOString(), 'last', new Date(g[g.length - 1].t).toISOString());
  const inEval = g.filter(b => b.t >= btc.evalStart);
  const partial = inEval.filter(b => b.sn < 4 || b.pn < 4);
  let missing = 0; for (let i = 1; i < inEval.length; i++) if (inEval[i].t - inEval[i - 1].t !== H4) missing += (inEval[i].t - inEval[i - 1].t) / H4 - 1;
  console.log('eval grid bars', inEval.length, 'partial 4h bars (spot hours missing)', partial.length, 'missing 4h buckets', missing);

  const base = {};
  for (const m of ['S0', 'S1', 'K1', 'K2']) { base[m] = report(btc, m, {}); line('BTC ' + m, base[m]); }
  console.log('periods: whole', base.S1.whole.from, '->', base.S1.whole.to, '| H1 ends / H2 starts', base.S1.h1.to);
  console.log('funding sum over eval (BTC):', pct(base.K2.fundSum, 3), 'payments', base.K2.fundCount);
  console.log('K1 parts (sum of simple per-bar returns): ', JSON.stringify(base.K1.parts));
  console.log('S1 parts: ', JSON.stringify(base.S1.parts));
  console.log('K2 parts: ', JSON.stringify(base.K2.parts));
  // average exposure and funding earned while hedged
  let eSum = 0, cnt = 0; for (let k = base.S1.sim.k0; k < g.length - 1; k++) { eSum += g[k - 1].e; cnt++; }
  console.log('mean E3 exposure in eval', (eSum / cnt).toFixed(4), 'S1 turnover (sum |d exposure|)', base.S1.turnover.toFixed(2));
  out.btc = { evalStart: new Date(btc.evalStart).toISOString(), S0: strip(base.S0), S1: strip(base.S1), K1: strip(base.K1), K2: strip(base.K2), meanExposure: eSum / cnt };

  // K2 per calendar year
  const py = perYear(base.K2.sim);
  console.log('\nBTC K2 per calendar year:'); for (const y of Object.keys(py)) console.log('  ', y, 'ret', pct(py[y].ret), 'mdd', pct(py[y].mdd));
  out.btc.K2perYear = py;
  const pyK1 = perYear(base.K1.sim), pyS1 = perYear(base.S1.sim);
  console.log('BTC K1 vs S1 per calendar year:'); for (const y of Object.keys(pyK1)) console.log('  ', y, 'K1', pct(pyK1[y].ret), 'S1', pct(pyS1[y].ret), 'diff', pct(pyK1[y].ret - pyS1[y].ret));
  out.btc.K1perYear = pyK1; out.btc.S1perYear = pyS1;

  // ETH, SOL
  for (const sym of ['ethusdt', 'solusdt']) {
    const d = prepare(sym);
    const r = {}; for (const m of ['S1', 'K1', 'K2']) r[m] = report(d, m, {});
    console.log(`\n${sym} evalStart ${new Date(d.evalStart).toISOString()} funding sum ${pct(r.K2.fundSum, 3)} (${r.K2.fundCount} payments)`);
    for (const m of ['S1', 'K1', 'K2']) line(sym + ' ' + m, r[m]);
    out[sym] = { evalStart: new Date(d.evalStart).toISOString(), S1: strip(r.S1), K1: strip(r.K1), K2: strip(r.K2), risk: riskNumbers(d) };
  }

  // stress
  console.log('\n--- stress (BTC) ---');
  const stress = {};
  const runs = {
    'delay+1 bar': { delay: 1 }, 'cost 0.30%': { cost: 0.003 }, 'delay+1 & cost 0.30%': { delay: 1, cost: 0.003 },
    'funding stamped at interval start': { fundConv: 'start' },
  };
  for (const [name, o] of Object.entries(runs)) {
    const s1 = report(btc, 'S1', o), k1 = report(btc, 'K1', o);
    line(name + ' S1', s1); line(name + ' K1', k1);
    console.log(`   K1-S1 CAGR diff: whole ${pct(k1.whole.cagr - s1.whole.cagr)} H1 ${pct(k1.h1.cagr - s1.h1.cagr)} H2 ${pct(k1.h2.cagr - s1.h2.cagr)}; MDD K1-S1: whole ${pct(k1.whole.mdd - s1.whole.mdd)} H1 ${pct(k1.h1.mdd - s1.h1.mdd)} H2 ${pct(k1.h2.mdd - s1.h2.mdd)}`);
    stress[name] = { S1: strip(s1), K1: strip(k1) };
  }
  const k2runs = { 'K2 positive funding x0.75': { fundPosMult: 0.75 }, 'K2 all funding x0.75': { fundAllMult: 0.75 }, 'K2 cost 0.30%': { cost: 0.003 }, 'K2 funding at interval start': { fundConv: 'start' } };
  for (const [name, o] of Object.entries(k2runs)) { const r = report(btc, 'K2', o); line(name, r); stress[name] = strip(r); }
  out.stress = stress;

  // break-even cash yield for S1's idle cash
  {
    const s = base.S1.sim; const gg = btc.grid;
    const tryY = y => { let eq = 1; for (let k = s.k0; k < gg.length - 1; k++) { const e = gg[k - 1].e; const dt = (gg[k + 1].t - gg[k].t) / YEAR; eq *= (1 + e * (gg[k + 1].so / gg[k].so - 1) + (1 - e) * y * dt); } return eq; };
    const target = base.K1.sim.eq[base.K1.sim.eq.length - 1] / base.S1.sim.eq[base.S1.sim.eq.length - 1];
    const b0 = tryY(0); let lo = 0, hi = 0.5; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (tryY(mid) / b0 < target) lo = mid; else hi = mid; }
    console.log('\nbreak-even yield on S1 idle cash that erases the K1 advantage (whole period):', pct(lo));
    out.btc.breakEvenCashYield = lo;
  }

  // real-world risk
  const rk = riskNumbers(btc); out.btc.risk = rk;
  console.log('\n--- BTC perp vs spot, 1h closes in eval ---');
  console.log(JSON.stringify(rk, null, 1));
  for (const sym of ['ethusdt', 'solusdt']) console.log(sym, 'gap max', pct(out[sym].risk.maxGap.v), out[sym].risk.maxGap.t, 'min', pct(out[sym].risk.minGap.v), out[sym].risk.minGap.t,
    '1h rise', pct(out[sym].risk.max1hCloseToClose.v), '24h rise', pct(out[sym].risk.max24hCloseToClose.v));

  // ---------- extras: tests of the simplifications ----------
  console.log('\n--- units engine (no free 4h rebalancing; trades only at signal changes or when the short drifts 20% from target) ---');
  const u = {}; out.units = u;
  const l2 = (name, r) => {
    const f = x => `${pct(x.cagr).padStart(7)} / ${pct(x.mdd).padStart(7)}`;
    console.log(`${name.padEnd(30)} whole ${f(r.whole)} | H1 ${f(r.h1)} | H2 ${f(r.h2)} | trades ${r.trades} turnover ${r.turnover.toFixed(1)} fees ${pct(r.fees)} | min margin ${r.minMargin.v === Infinity ? 'n/a' : pct(r.minMargin.v) + ' ' + r.minMargin.t} liqBars ${r.liqBars} ${r.firstLiq || ''}`);
  };
  const cases = [
    ['S1 units', 'S1', {}], ['K1 units (w=1, as claimed)', 'K1', {}], ['K2 units (w=1, band 20%)', 'K2', {}], ['K2 units (w=1, band 10%)', 'K2', { band: 0.1 }],
    ['K1s w=0.80 (25% margin)', 'K1s', { w: 0.8 }], ['K1s w=0.667 (50% margin)', 'K1s', { w: 2 / 3 }], ['K1s w=0.50 (100% margin)', 'K1s', { w: 0.5 }],
    ['K2 w=0.80 (25% margin)', 'K2', { w: 0.8 }], ['K2 w=0.667 (50% margin)', 'K2', { w: 2 / 3 }], ['K2 w=0.50 (100% margin)', 'K2', { w: 0.5 }],
    ['S1 units delay+1', 'S1', { delay: 1 }], ['K1 units delay+1', 'K1', { delay: 1 }], ['S1 units cost 0.30%', 'S1', { cost: 0.003 }], ['K1 units cost 0.30%', 'K1', { cost: 0.003 }],
    ['K1s w=0.667 delay+1', 'K1s', { w: 2 / 3, delay: 1 }], ['K1s w=0.667 cost 0.30%', 'K1s', { w: 2 / 3, cost: 0.003 }],
  ];
  for (const [name, mode, o] of cases) { const r = reportUnits(btc, mode, o); l2(name, r); u[name] = r; }

  // funding earned while hedged, by half
  {
    const s = base.S1.sim, gg = btc.grid, midIso = base.S1.h1.to;
    const acc = { h1: { hf: 0, f: 0, h: 0, n: 0, yrs: 0 }, h2: { hf: 0, f: 0, h: 0, n: 0, yrs: 0 } };
    let fi = 0, cum = 0; const cumAt = [];
    for (let k = 0; k < gg.length; k++) { while (fi < btc.fund.length && btc.fund[fi].t <= gg[k].t) { cum += btc.fund[fi].rate; fi++; } cumAt.push(cum); }
    for (let k = s.k0; k < gg.length - 1; k++) {
      const hh = 1 - gg[k - 1].e, F = cumAt[k + 1] - cumAt[k];
      const a = new Date(gg[k].t).toISOString() < midIso ? acc.h1 : acc.h2;
      a.hf += hh * F; a.f += F; a.h += hh; a.n++; a.yrs += (gg[k + 1].t - gg[k].t) / YEAR;
    }
    for (const k of ['h1', 'h2']) {
      const a = acc[k], mh = a.h / a.n;
      console.log(`${k}: mean hedge ${mh.toFixed(3)}; all funding ${pct(a.f)} (${pct(a.f / a.yrs)}/yr); funding earned by the K1 hedge ${pct(a.hf)} = ${pct(a.hf / a.yrs)}/yr of capital = ${pct(a.hf / a.yrs / mh)}/yr on hedged notional; funding rate while NOT hedged ${pct((a.f - a.hf) / a.yrs / (1 - mh))}/yr`);
    }
    out.btc.hedgeFundingByHalf = acc;
  }
  // K2 path statistics
  {
    const s = base.K2.sim;
    const worst = bars => { let w = { v: Infinity }; for (let i = bars; i < s.eq.length; i++) { const r = s.eq[i] / s.eq[i - bars] - 1; if (r < w.v) w = { v: r, t: new Date(s.ts[i]).toISOString() }; } return w; };
    const w30 = worst(180), w90 = worst(540), w365 = worst(2190);
    let longest = 0, pk = s.eq[0], pkT = s.ts[0];
    for (let i = 0; i < s.eq.length; i++) { if (s.eq[i] >= pk) { pk = s.eq[i]; pkT = s.ts[i]; } else longest = Math.max(longest, (s.ts[i] - pkT) / DAY); }
    console.log('K2 BTC worst rolling 30d', pct(w30.v), w30.t, '| worst 90d', pct(w90.v), w90.t, '| worst 365d', pct(w365.v), w365.t, '| longest time under water (days)', longest.toFixed(0));
    out.btc.K2path = { worst30d: w30, worst90d: w90, worst365d: w365, longestUnderwaterDays: longest };
    const inE = btc.fund.filter(f => f.t > s.ts[0] && f.t <= s.ts[s.ts.length - 1]);
    let mn = Infinity, mx = -Infinity, nNeg = 0; for (const f of inE) { if (f.rate < mn) mn = f.rate; if (f.rate > mx) mx = f.rate; if (f.rate < 0) nNeg++; }
    console.log('funding payments negative:', nNeg, 'of', inE.length, 'min', mn, 'max', mx);
  }
  // author-convention check: raw (unrounded) funding stamps
  {
    const raw = prepare('btcusdt', { rawFundingStamps: true }); const k1 = report(raw, 'K1', {}), k2 = report(raw, 'K2', {});
    line('BTC K1 raw funding stamps', k1); line('BTC K2 raw funding stamps', k2);
    const sraw = prepare('solusdt', { rawFundingStamps: true }); line('SOL K2 raw funding stamps', report(sraw, 'K2', {}));
    out.rawStampCheck = { K1: strip(k1), K2: strip(k2) };
    let jit = 0, tot = 0; for (const f of raw.fund) { if (f.t < raw.evalStart) continue; tot++; if (f.t % 60000 !== 0) jit++; }
    console.log('BTC funding stamps in eval with ms jitter:', jit, 'of', tot);
  }

  const ji = process.argv.indexOf('--json');
  if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(out, null, 1));
}
if (require.main === module) main();
module.exports = { simulateUnits, reportUnits, prepare, simulate, report, stats, perYear, riskNumbers, aggregate, donchianState, supertrendState, e3Exposure };
