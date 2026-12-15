// clusters_A.js — independent implementer "A" of PREREGISTRATION_CLUSTERS.md
// Node v24, no packages. One bar-loop engine shared by all 80 variants.
// Usage: node clusters_A.js
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..');           // research/csi/tradingview
const DATA = path.join(ROOT, 'exports', 'big', 'clusters');
const OUT = __dirname;

// ---------- constants from the plan ----------
const D0 = Date.UTC(2026, 1, 18);
const S = 1771977600000;  // 2026-02-25 00:00 UTC
const E = 1796256000000;  // 2026-12-03 00:00 UTC
const DAY = 86400000;
const B = Math.floor((S + 0.7 * (E - S)) / DAY) * DAY;  // must equal 1788912000000
const B_OI = B;
const M15 = 900000, H1 = 3600000;
const F_IMB = 30000000;   // 30 coins in micro-units
const F_UA = 20000000;    // 20 coins
const F_CS = 50000000;    // 50 coins
const COSTS = [0.0015, 0.0005, 0];
const FIRST_DAY = '2026-02-18', LAST_DAY = '2026-12-02';

if (S !== Date.UTC(2026, 1, 25)) throw new Error('S mismatch');
if (E !== Date.UTC(2026, 11, 3)) throw new Error('E mismatch');
if (B !== 1788912000000) throw new Error('B mismatch ' + B);

const u = x => Math.round(x * 1e6);
const cents = x => Math.round(x * 100);

const checks = { data: {}, notes: [] };

// ---------- loading (streaming day files, keep compact working-level bars) ----------
function dayList() {
  const out = [];
  for (let t = Date.UTC(2026, 1, 18); t <= Date.UTC(2026, 11, 2); t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

function load15(coin) {
  const step = coin === 'BTC' ? 1000 : 50;
  const bars = [];
  const chk = { days: 0, bars: 0, volMismatch: 0, bvMismatch: 0, svMismatch: 0, hiLoMismatch: 0, badBarsPerDay: 0, gaps: 0, nZero: 0, emptyStored: 0 };
  for (const day of dayList()) {
    const fn = path.join(DATA, 'fp15', coin, day + '.json.gz');
    const arr = JSON.parse(zlib.gunzipSync(fs.readFileSync(fn)).toString('utf8'));
    chk.days++;
    if (arr.length !== 96) chk.badBarsPerDay++;
    for (const r of arr) {
      const O = cents(r.o), H = cents(r.h), L = cents(r.l), C = cents(r.c);
      // aggregate stored levels into working levels
      let cb = Infinity, ct = -Infinity;
      const tmp = new Map();
      let sumS = 0, sumB = 0;
      for (const lv of r.L) {
        const p = lv[0];
        let c;
        if (coin === 'BTC') c = Math.ceil(p / 10);
        else { const q = Math.round(p * 10); c = Math.ceil(q / 5); }
        const s = u(lv[1]), b = u(lv[2]);
        if (s === 0 && b === 0) chk.emptyStored++;
        sumS += s; sumB += b;
        let e = tmp.get(c);
        if (!e) { e = [0, 0]; tmp.set(c, e); }
        e[0] += s; e[1] += b;
      }
      for (const [c, e] of tmp) if (e[0] + e[1] > 0) { if (c < cb) cb = c; if (c > ct) ct = c; }
      const n = ct - cb + 1;
      const bid = new Array(n).fill(0), ask = new Array(n).fill(0);
      for (const [c, e] of tmp) if (c >= cb && c <= ct) { bid[c - cb] += e[0]; ask[c - cb] += e[1]; }
      if (sumS + sumB !== u(r.v)) chk.volMismatch++;
      if (sumS !== u(r.sv)) chk.svMismatch++;
      if (sumB !== u(r.bv)) chk.bvMismatch++;
      if (ct !== Math.ceil(H / step) || cb !== Math.ceil(L / step)) chk.hiLoMismatch++;
      if (!(r.n > 0)) chk.nZero++;
      if (bars.length && bars[bars.length - 1].t + M15 !== r.t) chk.gaps++;
      bars.push({ t: r.t, tc: r.t + M15, O, H, L, C, cb, ct, bid, ask, V: sumS + sumB, D: sumB - sumS });
      chk.bars++;
    }
  }
  if (bars[0].t !== D0) chk.firstBarWrong = true;
  chk.firstBar = new Date(bars[0].t).toISOString();
  chk.lastBar = new Date(bars[bars.length - 1].t).toISOString();
  checks.data[coin + '_15m'] = chk;
  return bars;
}

function toHour(b15) {
  const out = [];
  let i = 0;
  while (i < b15.length) {
    const h = Math.floor(b15[i].t / H1) * H1;
    const grp = [];
    while (i < b15.length && Math.floor(b15[i].t / H1) * H1 === h) { grp.push(b15[i]); i++; }
    if (grp.length !== 4) continue; // only complete hours
    let cb = Infinity, ct = -Infinity, H = -Infinity, L = Infinity, V = 0, D = 0;
    for (const g of grp) { if (g.cb < cb) cb = g.cb; if (g.ct > ct) ct = g.ct; if (g.H > H) H = g.H; if (g.L < L) L = g.L; V += g.V; D += g.D; }
    const n = ct - cb + 1;
    const bid = new Array(n).fill(0), ask = new Array(n).fill(0);
    for (const g of grp) for (let k = 0; k < g.bid.length; k++) { bid[g.cb + k - cb] += g.bid[k]; ask[g.cb + k - cb] += g.ask[k]; }
    out.push({ t: h, tc: h + H1, O: grp[0].O, H, L, C: grp[3].C, cb, ct, bid, ask, V, D, first15: grp[0] });
  }
  return out;
}

function loadOI(coin) {
  const lines = fs.readFileSync(path.join(DATA, `oi_15m_${coin}.csv`), 'utf8').trim().split(/\r?\n/);
  const m = new Map();
  let prev = null, gaps = 0;
  for (let k = 1; k < lines.length; k++) {
    const [ms, oi] = lines[k].split(',');
    const t = Number(ms);
    m.set(t, Math.round(parseFloat(oi) * 1e8));
    if (prev !== null && t - prev !== M15) gaps++;
    prev = t;
  }
  checks.data['OI_' + coin] = { rows: lines.length - 1, gaps };
  return m;
}

function loadFunding(coin) {
  const lines = fs.readFileSync(path.join(DATA, `funding_${coin}.csv`), 'utf8').trim().split(/\r?\n/);
  const ts = [], rs = [];
  for (let k = 1; k < lines.length; k++) {
    const [ms, r] = lines[k].split(',');
    ts.push(Math.round(Number(ms) / 60000) * 60000);
    rs.push(parseFloat(r));
  }
  checks.data['funding_' + coin] = { rows: ts.length };
  return { ts, rs };
}

function fundingSum(fund, tIn, tOut) {
  let s = 0;
  for (let k = 0; k < fund.ts.length; k++) {
    const t = fund.ts[k];
    if (t > tIn && t < tOut) s += fund.rs[k];
  }
  return s;
}

// ---------- features (shared) ----------
function features(bars, step, oiMap, b15ForDayPOC, tf) {
  const N = bars.length;
  let atr = 0, cvd = 0;
  for (let i = 0; i < N; i++) {
    const b = bars[i];
    b.nlev = b.ct - b.cb + 1;
    // ATR Wilder
    let tr = b.H - b.L;
    if (i > 0) { const pc = bars[i - 1].C; tr = Math.max(b.H - b.L, Math.abs(b.H - pc), Math.abs(b.L - pc)); }
    const Lk = Math.min(i + 1, 14);
    atr = i === 0 ? tr : ((Lk - 1) * atr + tr) / Lk;
    b.atr = atr;
    cvd += b.D; b.cvd = cvd;
    // POC
    let best = -1, bestV = -1, bestDist = Infinity;
    for (let k = 0; k < b.nlev; k++) {
      const c = b.cb + k, V = b.bid[k] + b.ask[k];
      const dist = Math.abs(2 * (c * step - step / 2) - (b.H + b.L));
      if (V > bestV || (V === bestV && dist < bestDist)) { best = c; bestV = V; bestDist = dist; }
      // equal V and equal dist -> keep lower (earlier, ascending)
    }
    b.poc = best; b.m = best * step - step / 2;
    // imbalances: buyImb at level c (cb<c<=ct): ask(c) > 3*bid(c-1) && ask(c) > F
    //             sellImb at level c-1: bid(c-1) > 3*ask(c) && bid(c-1) > F
    const buyImb = new Uint8Array(b.nlev), sellImb = new Uint8Array(b.nlev);
    for (let k = 1; k < b.nlev; k++) {
      if (b.ask[k] > 3 * b.bid[k - 1] && b.ask[k] > F_IMB) buyImb[k] = 1;
      if (b.bid[k - 1] > 3 * b.ask[k] && b.bid[k - 1] > F_IMB) sellImb[k - 1] = 1;
    }
    b.buyImb = buyImb; b.sellImb = sellImb;
    b.anyBuyImb = buyImb.some(x => x); b.anySellImb = sellImb.some(x => x);
    b.stB = stacks(buyImb, b.cb); b.stS = stacks(sellImb, b.cb);
    // OI
    const oc = oiMap.get(b.tc), oo = oiMap.get(b.t);
    b.dOI = (oc === undefined || oo === undefined) ? null : oc - oo;
  }
  // 20-bar windows (exclude t)
  for (let i = 0; i < N; i++) {
    const b = bars[i];
    if (i < 20) { b.w = null; continue; }
    let mxH = -Infinity, mnL = Infinity, mxC = -Infinity, mnC = Infinity, sV = 0;
    for (let k = i - 20; k < i; k++) {
      const x = bars[k];
      if (x.H > mxH) mxH = x.H; if (x.L < mnL) mnL = x.L; if (x.cvd > mxC) mxC = x.cvd; if (x.cvd < mnC) mnC = x.cvd; sV += x.V;
    }
    b.w = { maxH20: mxH, minL20: mnL, maxCVD20: mxC, minCVD20: mnC, sumV20: sV };
  }
  // day extremes of previous bars of same TF in same UTC day
  for (let i = 0; i < N; i++) {
    const b = bars[i];
    const d = Math.floor(b.t / DAY);
    if (i > 0 && Math.floor(bars[i - 1].t / DAY) === d) {
      const p = bars[i - 1];
      b.dayPrevMaxH = p.dayPrevMaxH === null ? p.H : Math.max(p.dayPrevMaxH, p.H);
      b.dayPrevMinL = p.dayPrevMinL === null ? p.L : Math.min(p.dayPrevMinL, p.L);
    } else { b.dayPrevMaxH = null; b.dayPrevMinL = null; }
  }
  // day POC (from 15m bars of the same UTC day closed by t_open(t)); needs >= 4 bars
  for (const b of bars) {
    const f = tf === '15m' ? b : b.first15;
    b.dayPOCmid = f.dayPOCmid15;
  }
}

function dayPOC15(b15, step) {
  // for each 15m bar: day POC mid of profile of earlier bars of same UTC day (null if < 4)
  let curDay = -1, prof = null, cnt = 0, mxH = 0, mnL = 0;
  for (const b of b15) {
    const d = Math.floor(b.t / DAY);
    if (d !== curDay) { curDay = d; prof = new Map(); cnt = 0; mxH = -Infinity; mnL = Infinity; }
    if (cnt >= 4) {
      let best = null, bestV = -1, bestDist = Infinity;
      for (const [c, V] of prof) {
        const dist = Math.abs(2 * (c * step - step / 2) - (mxH + mnL));
        if (V > bestV || (V === bestV && (dist < bestDist || (dist === bestDist && c < best)))) { best = c; bestV = V; bestDist = dist; }
      }
      b.dayPOCmid15 = best * step - step / 2;
    } else b.dayPOCmid15 = null;
    for (let k = 0; k < b.bid.length; k++) { const c = b.cb + k; prof.set(c, (prof.get(c) || 0) + b.bid[k] + b.ask[k]); }
    cnt++; if (b.H > mxH) mxH = b.H; if (b.L < mnL) mnL = b.L;
  }
}

function stacks(flags, cb) {
  const out = []; let k = 0;
  while (k < flags.length) {
    if (flags[k]) { let e = k; while (e + 1 < flags.length && flags[e + 1]) e++; if (e - k + 1 >= 3) out.push([cb + k, cb + e]); k = e + 1; }
    else k++;
  }
  return out;
}

// ---------- rules ----------
// Each rule(bars, i, step, dir) -> null | spec
// spec: {kind:'market'|'limit', P?, exit:'default'|'c06'|'ownR'|'c11', sl?, mult?, tp?, atr}
const V_ = (b, c) => b.bid[c - b.cb] + b.ask[c - b.cb];
const bidAt = (b, c) => b.bid[c - b.cb];
const askAt = (b, c) => b.ask[c - b.cb];
const lo = (c, s) => (c - 1) * s, hi = (c, s) => c * s, mid = (c, s) => c * s - s / 2;

function cls7(b) {
  if (b.C > b.O) { if (b.m < b.C) return 'SB'; if (b.m > b.C) return 'WB'; return null; }
  if (b.C < b.O) { if (b.m > b.C) return 'SS'; if (b.m < b.C) return 'WS'; return null; }
  return null;
}
function isSetup15(bars, s, step, dir) {
  if (s < 0) return false;
  const b = bars[s]; if (!b.w) return false;
  if (dir > 0) { if (!(b.cvd < b.w.minCVD20 && b.L >= b.w.minL20)) return false; }
  else { if (!(b.cvd > b.w.maxCVD20 && b.H <= b.w.maxH20)) return false; }
  let sd = 0, sv = 0, anom = false;
  for (let q = 0; q < 3; q++) {
    const c = dir < 0 ? b.ct - q : b.cb + q;
    if (c < b.cb || c > b.ct) continue;
    const k = c - b.cb;
    if (dir < 0 && b.buyImb[k]) return false;
    if (dir > 0 && b.sellImb[k]) return false;
    sd += b.ask[k] - b.bid[k]; sv += b.bid[k] + b.ask[k];
    if (b.nlev * (b.bid[k] + b.ask[k]) >= 3 * b.V) anom = true;
  }
  if (!(10 * Math.abs(sd) <= sv)) return false;
  return anom;
}

const RULES = {
  C01(bars, i, step, dir) {
    const b = bars[i];
    if (dir > 0) return (b.stB.length > 0 && b.stS.length === 0 && b.D > 0) ? { kind: 'market', exit: 'default' } : null;
    return (b.stS.length > 0 && b.stB.length === 0 && b.D < 0) ? { kind: 'market', exit: 'default' } : null;
  },
  C02(bars, i, step, dir) {
    const b = bars[i];
    if (dir > 0) {
      if (!(b.C > b.O)) return null;
      let best = null;
      for (const st of b.stB) if (hi(st[1], step) < b.C && (best === null || st[1] > best[1])) best = st;
      return best ? { kind: 'limit', P: hi(best[1], step), exit: 'default' } : null;
    }
    if (!(b.C < b.O)) return null;
    let best = null;
    for (const st of b.stS) if (lo(st[0], step) > b.C && (best === null || st[0] < best[0])) best = st;
    return best ? { kind: 'limit', P: lo(best[0], step), exit: 'default' } : null;
  },
  C03(bars, i, step, dir) {
    const b = bars[i];
    if (dir < 0) {
      if (b.dayPrevMaxH === null || !(b.H > b.dayPrevMaxH) || !(b.D < 0)) return null;
      for (const st of b.stS) if (2 * mid(st[0], step) >= b.H + b.L) return { kind: 'market', exit: 'default' };
      return null;
    }
    if (b.dayPrevMinL === null || !(b.L < b.dayPrevMinL) || !(b.D > 0)) return null;
    for (const st of b.stB) if (2 * mid(st[1], step) <= b.H + b.L) return { kind: 'market', exit: 'default' };
    return null;
  },
  C04(bars, i, step, dir) {
    const b = bars[i];
    if (!(b.ct > b.cb)) return null;
    if (dir < 0) {
      const a = askAt(b, b.ct), pb = bidAt(b, b.ct - 1);
      return (a > 3 * pb && a > F_IMB && 2 * b.C < b.H + b.L) ? { kind: 'market', exit: 'default' } : null;
    }
    const bd = bidAt(b, b.cb), na = askAt(b, b.cb + 1);
    return (bd > 3 * na && bd > F_IMB && 2 * b.C > b.H + b.L) ? { kind: 'market', exit: 'default' } : null;
  },
  C05(bars, i, step, dir) {
    const b = bars[i]; if (!b.w) return null;
    if (dir < 0 ? !(b.H >= b.w.maxH20) : !(b.L <= b.w.minL20)) return null;
    for (let q = 0; q < 3; q++) {
      const j = dir < 0 ? b.ct - q : b.cb + q;
      if (j < b.cb || j > b.ct) continue;
      const Vj = V_(b, j);
      if (!(Vj > 0)) continue;
      const hasL = j - 1 >= b.cb, hasR = j + 1 <= b.ct;
      let ok;
      if (hasL && hasR) ok = 2 * Vj >= 3 * (V_(b, j - 1) + V_(b, j + 1));
      else if (hasL) ok = Vj >= 3 * V_(b, j - 1);
      else if (hasR) ok = Vj >= 3 * V_(b, j + 1);
      else ok = false;
      if (!ok) continue;
      if (dir < 0) { if (askAt(b, j) > bidAt(b, j) && b.C < lo(j, step)) return { kind: 'market', exit: 'default' }; }
      else { if (bidAt(b, j) > askAt(b, j) && b.C > hi(j, step)) return { kind: 'market', exit: 'default' }; }
    }
    return null;
  },
  C06(bars, i, step, dir) {
    const b = bars[i];
    const uh = askAt(b, b.ct) > F_UA && bidAt(b, b.ct) > 0;
    const ul = bidAt(b, b.cb) > F_UA && askAt(b, b.cb) > 0;
    if (dir > 0) return (uh && !ul) ? { kind: 'market', exit: 'c06', tp: b.H } : null;
    return (ul && !uh) ? { kind: 'market', exit: 'c06', tp: b.L } : null;
  },
  C07(bars, i, step, dir) {
    if (i < 1) return null;
    const a = cls7(bars[i - 1]), c = cls7(bars[i]);
    if (dir < 0) return (a === 'WB' && c === 'SS') ? { kind: 'market', exit: 'default' } : null;
    return (a === 'WS' && c === 'SB') ? { kind: 'market', exit: 'default' } : null;
  },
  C08(bars, i, step, dir) {
    const b = bars[i]; if (!b.w) return null;
    if (dir < 0) return (b.H >= b.w.maxH20 && 3 * (b.m - b.L) >= 2 * (b.H - b.L) && b.D > 0) ? { kind: 'market', exit: 'default' } : null;
    return (b.L <= b.w.minL20 && 3 * (b.m - b.L) <= (b.H - b.L) && b.D < 0) ? { kind: 'market', exit: 'default' } : null;
  },
  C09(bars, i, step, dir) {
    const b = bars[i];
    if (!(b.H > b.L)) return null;
    const Wl = Math.min(b.O, b.C) - b.L, Wu = b.H - Math.max(b.O, b.C), Bd = Math.abs(b.C - b.O);
    if (dir > 0) return (Wl >= 2 * Bd && Wl >= 2 * Wu && b.m < Math.min(b.O, b.C) && 3 * (b.m - b.L) <= (b.H - b.L)) ? { kind: 'market', exit: 'default' } : null;
    return (Wu >= 2 * Bd && Wu >= 2 * Wl && b.m > Math.max(b.O, b.C) && 3 * (b.H - b.m) <= (b.H - b.L)) ? { kind: 'market', exit: 'default' } : null;
  },
  C10(bars, i, step, dir) {
    const b = bars[i]; if (!b.w) return null;
    if (b.nlev < 5) return null;
    if (dir > 0) {
      if (!(b.L <= b.w.minL20)) return null;
      for (let q = 0; q < 5; q++) if (!(b.bid[q] + b.ask[q] > 0)) return null;
      for (let q = 0; q < 4; q++) if (!(b.bid[q] < b.bid[q + 1])) return null;
      return { kind: 'market', exit: 'default' };
    }
    if (!(b.H >= b.w.maxH20)) return null;
    const n = b.nlev - 1;
    for (let q = 0; q < 5; q++) if (!(b.bid[n - q] + b.ask[n - q] > 0)) return null;
    for (let q = 0; q < 4; q++) if (!(b.ask[n - q] < b.ask[n - q - 1])) return null;
    return { kind: 'market', exit: 'default' };
  },
  C11(bars, i, step, dir) {
    const b = bars[i]; if (!b.w) return null;
    if (dir > 0) {
      if (!(b.C > b.O) || !(b.L <= b.w.minL20)) return null;
      for (let k = 0; k < b.nlev; k++) { const V = b.bid[k] + b.ask[k]; if (V >= F_CS && 5 * b.bid[k] >= 4 * V) return { kind: 'market', exit: 'c11', sl: b.L - step }; }
      return null;
    }
    if (!(b.C < b.O) || !(b.H >= b.w.maxH20)) return null;
    for (let k = 0; k < b.nlev; k++) { const V = b.bid[k] + b.ask[k]; if (V >= F_CS && 5 * b.ask[k] >= 4 * V) return { kind: 'market', exit: 'c11', sl: b.H + step }; }
    return null;
  },
  C12(bars, i, step, dir) {
    const b = bars[i]; const Pp = b.dayPOCmid;
    if (Pp === null || Pp === undefined) return null;
    if (dir > 0) return (b.O < Pp && Pp < b.C && 10 * b.D >= 3 * b.V) ? { kind: 'market', exit: 'default' } : null;
    return (b.O > Pp && Pp > b.C && 10 * b.D <= -3 * b.V) ? { kind: 'market', exit: 'default' } : null;
  },
  C13(bars, i, step, dir) {
    if (i < 2) return null;
    const b = bars[i], p = bars[i - 1], pp = bars[i - 2];
    if (dir < 0) {
      if (!(p.H > pp.H) || !(p.m > Math.max(p.O, p.C))) return null;
      const l = lo(p.poc, step);
      if (!(b.H >= l && b.C < l)) return null;
      return { kind: 'market', exit: 'ownR', sl: Math.max(p.H, b.H) + 2 * step, mult: 3 };
    }
    if (!(p.L < pp.L) || !(p.m < Math.min(p.O, p.C))) return null;
    const h = hi(p.poc, step);
    if (!(b.L <= h && b.C > h)) return null;
    return { kind: 'market', exit: 'ownR', sl: Math.min(p.L, b.L) - 2 * step, mult: 3 };
  },
  C14(bars, i, step, dir) {
    if (i < 1) return null;
    const b = bars[i], p = bars[i - 1];
    if (dir > 0) {
      if (!(p.C > p.O && 2 * (p.C - p.O) >= (p.H - p.L) && p.D > 0 && p.C > hi(p.poc, step))) return null;
      if (!(b.L < p.C && b.L >= lo(p.poc, step) && b.C > hi(p.poc, step))) return null;
      return { kind: 'market', exit: 'ownR', sl: b.L - 2 * step, mult: 3 };
    }
    if (!(p.C < p.O && 2 * (p.O - p.C) >= (p.H - p.L) && p.D < 0 && p.C < lo(p.poc, step))) return null;
    if (!(b.H > p.C && b.H <= hi(p.poc, step) && b.C < lo(p.poc, step))) return null;
    return { kind: 'market', exit: 'ownR', sl: b.H + 2 * step, mult: 3 };
  },
  C15(bars, i, step, dir) {
    const b = bars[i];
    if (dir < 0) { if (!(10 * b.D <= -b.V && b.anySellImb)) return null; }
    else { if (!(10 * b.D >= b.V && b.anyBuyImb)) return null; }
    for (let s = i - 1; s >= i - 3; s--) if (isSetup15(bars, s, step, dir)) return { kind: 'market', exit: 'default' };
    return null;
  },
  C16(bars, i, step, dir) {
    if (i < 1) return null;
    const b = bars[i]; if (!b.w) return null;
    const dp = askAt(b, b.poc) - bidAt(b, b.poc);
    if (dir > 0) {
      const R = b.w.maxH20;
      return (b.C > R && lo(b.poc, step) > R && b.V > bars[i - 1].V && 4 * (b.C - b.L) >= 3 * (b.H - b.L) && dp > 0) ? { kind: 'market', exit: 'default' } : null;
    }
    const R = b.w.minL20;
    return (b.C < R && hi(b.poc, step) < R && b.V > bars[i - 1].V && 4 * (b.H - b.C) >= 3 * (b.H - b.L) && dp < 0) ? { kind: 'market', exit: 'default' } : null;
  },
  C17(bars, i, step, dir) {
    const b = bars[i]; if (!b.w) return null;
    if (!(10 * b.V > b.w.sumV20)) return null;
    if (dir > 0) return (b.D > 0 && b.C > hi(b.poc, step)) ? { kind: 'limit', P: b.m, exit: 'ownR', sl: b.L - step, mult: 1.5 } : null;
    return (b.D < 0 && b.C < lo(b.poc, step)) ? { kind: 'limit', P: b.m, exit: 'ownR', sl: b.H + step, mult: 1.5 } : null;
  },
  C18(bars, i, step, dir) {
    const b = bars[i]; if (!b.w || b.dOI === null) return null;
    if (dir > 0) return (b.L < b.w.minL20 && b.C > b.w.minL20 && b.cvd > b.w.minCVD20 && b.dOI < 0 && b.poc <= b.cb + 2 && bidAt(b, b.poc) > askAt(b, b.poc)) ? { kind: 'market', exit: 'default' } : null;
    return (b.H > b.w.maxH20 && b.C < b.w.maxH20 && b.cvd < b.w.maxCVD20 && b.dOI < 0 && b.poc >= b.ct - 2 && askAt(b, b.poc) > bidAt(b, b.poc)) ? { kind: 'market', exit: 'default' } : null;
  },
  C19(bars, i, step, dir) {
    const b = bars[i]; if (!b.w || b.dOI === null) return null;
    if (dir > 0) return (b.stB.length > 0 && 10 * b.D >= b.V && b.cvd > b.w.maxCVD20 && b.dOI > 0) ? { kind: 'market', exit: 'default' } : null;
    return (b.stS.length > 0 && 10 * b.D <= -b.V && b.cvd < b.w.minCVD20 && b.dOI > 0) ? { kind: 'market', exit: 'default' } : null;
  },
  C20(bars, i, step, dir) {
    const b = bars[i]; if (!b.w || b.dOI === null) return null;
    if (dir < 0) return (b.H > b.w.maxH20 && b.cvd <= b.w.maxCVD20 && b.dOI > 0 && b.C < b.m) ? { kind: 'market', exit: 'default' } : null;
    return (b.L < b.w.minL20 && b.cvd >= b.w.minCVD20 && b.dOI > 0 && b.C > b.m) ? { kind: 'market', exit: 'default' } : null;
  },
};

// ---------- variants ----------
const FAMILIES = Object.keys(RULES);
const VARIANTS = [];
// order per family: long 15m, short 15m, long 1h, short 1h (plan section 9)
for (const fam of FAMILIES) {
  for (const [dirName, tf] of [['long', '15m'], ['short', '15m'], ['long', '1h'], ['short', '1h']]) {
    VARIANTS.push({ no: VARIANTS.length + 1, id: `${fam}_${dirName}_${tf}`, family: fam, direction: dirName, dir: dirName === 'long' ? 1 : -1, tf });
  }
}
if (VARIANTS.length !== 80) throw new Error('variants != 80');

// ---------- exits ----------
function makeExit(spec, entry, dir, sigBar) {
  // returns {sl, tp, trail} or null (no trade)
  if (spec.exit === 'default') {
    return { sl: entry - dir * sigBar.atr, tp: entry + dir * 1.5 * sigBar.atr, trail: false };
  }
  if (spec.exit === 'c06') {
    if (!(dir * (spec.tp - entry) > 0)) return null;
    return { sl: entry - dir * sigBar.atr, tp: spec.tp, trail: false };
  }
  const R = dir > 0 ? entry - spec.sl : spec.sl - entry;
  if (!(R > 0)) return null;
  if (spec.exit === 'c11') return { sl: spec.sl, tp: null, trail: true };
  const tp = entry + dir * spec.mult * R;
  if (!(dir * (tp - entry) > 0)) return null;
  return { sl: spec.sl, tp, trail: false };
}

// ---------- the shared bar-loop engine ----------
function simulate(bars, specs, dir, tf, step, fund, assetLabelFn) {
  const N = bars.length;
  const maxBars = tf === '15m' ? 24 : 8;
  const W = tf === '15m' ? 24 : 8;
  const trades = [];
  let trade = null, order = null, pend = null;
  const accepted = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    const b = bars[k];
    if (pend !== null) {
      const s = pend; pend = null;
      if (b.t === bars[s].tc) {
        const entry = b.O;
        const ex = makeExit(specs[s], entry, dir, bars[s]);
        if (ex) trade = { s, entryIdx: k, entry, sl: ex.sl, sl0: ex.sl, tp: ex.tp, trail: ex.trail, atP: false };
      }
    }
    if (order !== null) {
      if (b.t !== bars[k - 1].tc) order = null;
      else {
        const P = order.P;
        let filled = false, price = 0, atP = false;
        if (dir > 0 && b.L < P) { filled = true; price = Math.min(b.O, P); atP = !(b.O <= P); }
        if (dir < 0 && b.H > P) { filled = true; price = Math.max(b.O, P); atP = !(b.O >= P); }
        if (filled) {
          const s = order.s; order = null;
          const ex = makeExit(specs[s], price, dir, bars[s]);
          if (ex) trade = { s, entryIdx: k, entry: price, sl: ex.sl, sl0: ex.sl, tp: ex.tp, trail: ex.trail, atP };
        } else if (k === order.s + W) order = null;
      }
    }
    if (trade !== null) {
      const j = k - trade.entryIdx + 1;
      let exitP = null, reason = null;
      if (trade.atP && k === trade.entryIdx) {
        if (dir > 0 ? b.L <= trade.sl : b.H >= trade.sl) { exitP = trade.sl; reason = 'sl'; }
      } else {
        if (dir > 0) {
          if (b.L <= trade.sl) { exitP = Math.min(b.O, trade.sl); reason = 'sl'; }
          else if (trade.tp !== null && b.H >= trade.tp) { exitP = Math.max(b.O, trade.tp); reason = 'tp'; }
        } else {
          if (b.H >= trade.sl) { exitP = Math.max(b.O, trade.sl); reason = 'sl'; }
          else if (trade.tp !== null && b.L <= trade.tp) { exitP = Math.min(b.O, trade.tp); reason = 'tp'; }
        }
      }
      if (reason === null && j === maxBars) { exitP = b.C; reason = 'time'; }
      if (reason === null && k === N - 1) { exitP = b.C; reason = 'forced_end'; }
      if (reason !== null) {
        const sb = bars[trade.s];
        const entryTime = bars[trade.entryIdx].t, exitTime = b.tc;
        const gross = dir * (exitP / trade.entry - 1);
        const fsum = fundingSum(fund, entryTime, exitTime);
        const f = dir * fsum;
        trades.push({
          signal_idx: trade.s, signal_t_close: sb.tc, part: sb.tc < B ? 'research' : 'holdout',
          entry_time: entryTime, entry_price: trade.entry, exit_time: exitTime, exit_price: exitP, exit_reason: reason,
          sl: trade.sl0, tp: trade.tp, gross, fund: f,
          net_015: gross - f - 2 * COSTS[0], net_005: gross - f - 2 * COSTS[1], net_0: gross - f - 2 * COSTS[2],
          forced_end: reason === 'forced_end' ? 1 : 0, entryIdx: trade.entryIdx,
        });
        trade = null;
      } else if (trade.trail) {
        if (dir > 0) trade.sl = Math.max(trade.sl, b.L - step);
        else trade.sl = Math.min(trade.sl, b.H + step);
      }
    }
    // signal at close of k
    if (trade === null && order === null && pend === null && specs[k] && b.tc >= S && b.tc < E) {
      accepted[k] = 1;
      if (specs[k].kind === 'market') { if (k + 1 < N) pend = k; }
      else order = { s: k, P: specs[k].P };
    }
  }
  return { trades, accepted };
}

// ---------- statistics ----------
function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const MAXIT = 1000, EPS = 1e-15, FPMIN = 1e-300;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
function tPvalueOneSided(t, nu) { // P(T > t)
  const x = nu / (nu + t * t);
  const tail = 0.5 * ibeta(nu / 2, 0.5, x);
  return t > 0 ? tail : 1 - tail;
}
function stat(xs) {
  const n = xs.length;
  if (n === 0) return { n: 0, mean: null, t: null, p: 1, win: null };
  let s = 0; for (const x of xs) s += x; const mean = s / n;
  let win = 0; for (const x of xs) if (x > 0) win++;
  if (n < 2) return { n, mean, t: null, p: 1, win: win / n };
  let ss = 0; for (const x of xs) ss += (x - mean) ** 2;
  const sd = Math.sqrt(ss / (n - 1));
  if (!(sd > 0)) return { n, mean, t: null, p: 1, win: win / n };
  const t = mean / (sd / Math.sqrt(n));
  return { n, mean, t, p: tPvalueOneSided(t, n - 1), win: win / n };
}
const meanOf = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

// ---------- random baseline ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function randomTrade(bars, e, dir, slPct, tpPct, maxBars, fund) {
  const entry = bars[e].O;
  const sl = entry * (1 - dir * slPct);
  const tp = tpPct === null ? null : entry * (1 + dir * tpPct);
  let exitP = null, k = e;
  for (let j = 1; j <= maxBars; j++) {
    k = e + j - 1; const b = bars[k];
    if (dir > 0) {
      if (b.L <= sl) { exitP = Math.min(b.O, sl); break; }
      if (tp !== null && b.H >= tp) { exitP = Math.max(b.O, tp); break; }
    } else {
      if (b.H >= sl) { exitP = Math.max(b.O, sl); break; }
      if (tp !== null && b.L <= tp) { exitP = Math.min(b.O, tp); break; }
    }
    if (j === maxBars) { exitP = b.C; break; }
  }
  const gross = dir * (exitP / entry - 1);
  const f = dir * fundingSum(fund, bars[e].t, bars[k].tc);
  return gross - f - 2 * COSTS[0];
}
function randomBaseline(v, bars, trades, fund) {
  const maxBars = v.tf === '15m' ? 24 : 8;
  const N = bars.length;
  const cand = { research: [], holdout: [] };
  for (let e = 0; e < N; e++) {
    if (e + maxBars - 1 > N - 1) continue;
    const t = bars[e].t;
    if (t >= S && t < B) cand.research.push(e);
    else if (t >= B && t < E) cand.holdout.push(e);
  }
  const parts = ['research', 'holdout'];
  const real = {};
  for (const p of parts) real[p] = trades.filter(x => x.part === p).sort((a, b) => a.entry_time - b.entry_time);
  const realMean = { research: meanOf(real.research.map(x => x.net_015)), holdout: meanOf(real.holdout.map(x => x.net_015)) };
  const sums = { research: 0, holdout: 0 }, cnts = { research: 0, holdout: 0 };
  let geR = 0, geH = 0;
  for (let rep = 0; rep < 100; rep++) {
    const rnd = mulberry32(20261203 + v.no * 1000 + rep);
    const repMean = {};
    for (const p of parts) {
      let s = 0, n = 0;
      for (const tr of real[p]) {
        const r = rnd();
        const cs = cand[p];
        const e = cs[Math.floor(r * cs.length)];
        const slPct = Math.abs(tr.entry_price - tr.sl) / tr.entry_price;
        const tpPct = tr.tp === null ? null : Math.abs(tr.tp - tr.entry_price) / tr.entry_price;
        const net = randomTrade(bars, e, v.dir, slPct, tpPct, maxBars, fund);
        s += net; n++;
      }
      repMean[p] = n ? s / n : null;
      sums[p] += s; cnts[p] += n;
    }
    if (repMean.research !== null && repMean.research >= realMean.research) geR++;
    if (repMean.holdout !== null && repMean.holdout >= realMean.holdout) geH++;
  }
  return {
    research_mean_net_015: cnts.research ? sums.research / cnts.research : null,
    holdout_mean_net_015: cnts.holdout ? sums.holdout / cnts.holdout : null,
    share_random_ge_real_research: real.research.length ? geR / 100 : null,
    share_random_ge_real_holdout: real.holdout.length ? geH / 100 : null,
    reps: 100,
  };
}

// ---------- main ----------
function buildCoin(coin) {
  const step = coin === 'BTC' ? 1000 : 50;
  const b15 = load15(coin);
  dayPOC15(b15, step);
  const b1h = toHour(b15);
  checks.data[coin + '_1h'] = { bars: b1h.length, first: new Date(b1h[0].t).toISOString(), last: new Date(b1h[b1h.length - 1].t).toISOString() };
  const oi = loadOI(coin);
  const fund = loadFunding(coin);
  features(b15, step, oi, null, '15m');
  features(b1h, step, oi, null, '1h');
  // free memory not needed
  for (const b of b1h) delete b.first15;
  return { coin, step, series: { '15m': b15, '1h': b1h }, fund };
}

function iso(ms) { return new Date(ms).toISOString(); }

function main() {
  const t0 = Date.now();
  const btc = buildCoin('BTC');
  const eth = buildCoin('ETH');
  console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');
  const coins = { BTC: btc, ETH: eth };

  const allTrades = [];
  const records = [];
  const signalRows = [];
  const last120 = E - 120 * DAY;
  const months = (E - S) / DAY / 30.4375;

  for (const v of VARIANTS) {
    const rec = { id: v.id, no: v.no, family: v.family, direction: v.direction, tf: v.tf };
    for (const coin of ['BTC', 'ETH']) {
      const c = coins[coin];
      const bars = c.series[v.tf];
      const specs = new Array(bars.length).fill(null);
      let nSig = 0;
      for (let i = 0; i < bars.length; i++) {
        const sp = RULES[v.family](bars, i, c.step, v.dir);
        if (sp) {
          specs[i] = sp;
          if (bars[i].tc >= S && bars[i].tc < E) nSig++;
        }
      }
      const { trades, accepted } = simulate(bars, specs, v.dir, v.tf, c.step, c.fund);
      for (const tr of trades) { if (coin === 'ETH') tr.part = 'full'; tr.id = v.id; tr.asset = coin; allTrades.push(tr); }
      if (coin === 'BTC') {
        if (v.tf === '15m') {
          for (let i = 0; i < bars.length; i++) if (specs[i] && bars[i].t >= last120 && bars[i].tc >= S && bars[i].tc < E) signalRows.push([v.id, bars[i].t, accepted[i]]);
        }
        const R = trades.filter(x => x.part === 'research'), Hd = trades.filter(x => x.part === 'holdout');
        const s15 = stat(R.map(x => x.net_015));
        const sh = stat(Hd.map(x => x.net_015));
        Object.assign(rec, {
          n_research: R.length, n_holdout: Hd.length,
          mean_gross: meanOf(R.map(x => x.gross)), mean_net_015: s15.mean, mean_net_005: meanOf(R.map(x => x.net_005)), mean_net_0: meanOf(R.map(x => x.net_0)),
          t: s15.t, p: s15.p, bh_significant: false, win_rate: s15.win,
          mean_net_holdout: sh.mean, t_holdout: sh.t, p_holdout: sh.p, win_rate_holdout: sh.win,
          mean_gross_holdout: meanOf(Hd.map(x => x.gross)), mean_net_005_holdout: meanOf(Hd.map(x => x.net_005)), mean_net_0_holdout: meanOf(Hd.map(x => x.net_0)),
          signals_btc: nSig, signals_per_month_btc: nSig / months, trades_per_month_btc: trades.length / months,
          exit_reasons_btc: trades.reduce((a, x) => (a[x.exit_reason] = (a[x.exit_reason] || 0) + 1, a), {}),
        });
        rec.random = randomBaseline(v, bars, trades, c.fund);
      } else {
        const se = stat(trades.map(x => x.net_015));
        rec.eth = { n: trades.length, mean_net_015: se.mean, mean_net_005: meanOf(trades.map(x => x.net_005)), mean_net_0: meanOf(trades.map(x => x.net_0)), t: se.t, signals: nSig };
      }
    }
    records.push(rec);
    process.stdout.write('.');
  }
  console.log('\nsimulated in', ((Date.now() - t0) / 1000).toFixed(1), 's');

  // BH
  const m = 80;
  const sorted = records.map((r, k) => ({ p: r.p, k })).sort((a, b) => a.p - b.p || a.k - b.k);
  let bh_k = 0;
  for (let r = 1; r <= m; r++) if (sorted[r - 1].p <= 0.05 * r / m) bh_k = r;
  for (let r = 0; r < bh_k; r++) records[sorted[r].k].bh_significant = true;
  for (const r of records) {
    r.pass_strict = !!(r.mean_net_015 !== null && r.mean_net_015 > 0 && r.bh_significant &&
      r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.t_holdout !== null && r.t_holdout >= 2 && r.n_holdout >= 100 &&
      r.eth.n > 0 && r.eth.mean_net_015 > 0);
    r.pass_lenient = !!(r.mean_net_015 !== null && r.mean_net_015 > 0 && r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.n_holdout >= 100);
  }

  // sanity checks on trades
  const sanity = { trades: allTrades.length, nan: 0, entryBeforeSignalClose: 0, exitNotAfterEntry: 0, badPart: 0, slWrongSide: 0, forcedEnd: 0 };
  for (const tr of allTrades) {
    for (const k of ['entry_price', 'exit_price', 'gross', 'fund', 'net_015', 'net_005', 'net_0', 'sl']) if (!Number.isFinite(tr[k])) sanity.nan++;
    if (tr.tp !== null && !Number.isFinite(tr.tp)) sanity.nan++;
    if (tr.entry_time < tr.signal_t_close) sanity.entryBeforeSignalClose++;
    if (!(tr.exit_time > tr.entry_time)) sanity.exitNotAfterEntry++;
    if (tr.asset === 'BTC' && ((tr.part === 'research') !== (tr.signal_t_close < B))) sanity.badPart++;
    const dir = tr.id.includes('_long_') ? 1 : -1;
    if (dir * (tr.entry_price - tr.sl) <= 0) sanity.slWrongSide++;
    if (tr.forced_end) sanity.forcedEnd++;
  }
  for (const r of records) for (const [k, val] of Object.entries(r)) if (typeof val === 'number' && !Number.isFinite(val)) sanity.nan++;

  // trades csv.gz
  const hdr = 'id,asset,part,signal_t_close,entry_time,entry_price,exit_time,exit_price,exit_reason,sl,tp,gross,fund,net_015,net_005,net_0,forced_end';
  const order = new Map(VARIANTS.map(v => [v.id, v.no]));
  allTrades.sort((a, b) => order.get(a.id) - order.get(b.id) || (a.asset < b.asset ? -1 : a.asset > b.asset ? 1 : 0) || a.entry_time - b.entry_time);
  const usd = x => (x / 100).toString();
  const lines = [hdr];
  for (const t of allTrades) lines.push([t.id, t.asset, t.part, t.signal_t_close, t.entry_time, usd(t.entry_price), t.exit_time, usd(t.exit_price), t.exit_reason,
    usd(t.sl), t.tp === null ? '' : usd(t.tp), t.gross, t.fund, t.net_015, t.net_005, t.net_0, t.forced_end].join(','));
  fs.writeFileSync(path.join(OUT, 'trades_A.csv.gz'), zlib.gzipSync(lines.join('\n') + '\n'));

  // signals csv
  signalRows.sort((a, b) => order.get(a[0]) - order.get(b[0]) || a[1] - b[1]);
  const sl = ['variant_id,bar_open_ms,bar_open_utc,accepted'];
  for (const r of signalRows) sl.push(`${r[0]},${r[1]},${iso(r[1])},${r[2]}`);
  fs.writeFileSync(path.join(OUT, 'signals_A_btc15_last120d.csv'), sl.join('\n') + '\n');

  // summary
  const passS = records.filter(r => r.pass_strict).map(r => r.id);
  const passL = records.filter(r => r.pass_lenient).map(r => r.id);
  const unadj = records.filter(r => r.p < 0.05).map(r => r.id);
  const famMonthly = {};
  for (const r of records) {
    famMonthly[r.family] = famMonthly[r.family] || {};
    famMonthly[r.family][r.tf] = (famMonthly[r.family][r.tf] || 0) + r.signals_per_month_btc;
  }
  const top10 = records.filter(r => r.t !== null).sort((a, b) => b.t - a.t).slice(0, 10).map(r => ({
    id: r.id, n_research: r.n_research, mean_net_015: r.mean_net_015, t: r.t, p: r.p, bh_significant: r.bh_significant,
    n_holdout: r.n_holdout, mean_net_holdout: r.mean_net_holdout, t_holdout: r.t_holdout, eth_n: r.eth.n, eth_mean_net_015: r.eth.mean_net_015,
  }));
  const out = {
    plan: 'PREREGISTRATION_CLUSTERS.md', implementer: 'A', m: 80, bh_k,
    data_start: FIRST_DAY, data_end: LAST_DAY, S, E, split_A: B, split_B: B_OI,
    split_A_utc: iso(B), split_B_utc: iso(B_OI), S_utc: iso(S), E_utc: iso(E),
    generated: new Date().toISOString(),
    summary: {
      variants: records.length, bh_k, bh_significant: records.filter(r => r.bh_significant).map(r => r.id),
      pass_strict: passS, pass_lenient: passL, unadjusted_p_lt_005: unadj, n_unadjusted_p_lt_005: unadj.length,
      research_mean_net_015_positive: records.filter(r => r.mean_net_015 !== null && r.mean_net_015 > 0).length,
      holdout_mean_net_015_positive: records.filter(r => r.mean_net_holdout !== null && r.mean_net_holdout > 0).length,
      eth_mean_net_015_positive: records.filter(r => r.eth.mean_net_015 !== null && r.eth.mean_net_015 > 0).length,
      top10_research_t: top10,
      signals_per_month_btc_by_family: famMonthly,
      total_trades: allTrades.length,
      data_checks: checks.data,
      trade_sanity: sanity,
      ambiguities: [
        'Limit fill with O_k == P (buy) / O_k == P (sell) after L_k < P / H_k > P: treated as "filled at O_k" (plan: "O_k <= P for buy ... execution at O_k"), so the entry bar is checked normally (stop and target), not stop-only.',
        'If bar No. 24 (15m) / No. 8 (1h) of a trade is also the last bar of data, exit_reason = time (the time exit applies on that bar anyway); forced_end only when the trade is still open after the last bar without reaching its time limit.',
        'Trades CSV prices (entry_price, exit_price, sl, tp) are written in USD = integer cents / 100 (ATR-based sl/tp may have fractional cents). sl = initial stop (for C11 the initial stop before trailing).',
        'ETH trades have part = "full" (whole period S..E, no split).',
        'Random baseline research/holdout_mean_net_015 = mean over all random trades of all 100 repetitions (equal to the mean of the 100 repetition means). share_random_ge_real = share of repetitions whose mean net_015 >= real mean of that part. Random trades in research use candidates S <= t_open < B, holdout B <= t_open < E, with at least 24/8 bars from the entry bar inclusive to the end of data.',
        'win_rate = share of trades with net_015 > 0 (strict).',
        'Signals CSV (BTC 15m, bars with t_open >= E - 120 days = 2026-08-05 00:00 UTC): every bar where the rule condition is true at bar close and S <= t_close < E, regardless of the one-trade lock or entry-time rejections; column accepted = 1 if the engine accepted this signal (no open trade/pending order), even if the entry was later rejected (e.g. C06 O_{t+1} >= H_t, R <= 0, unfilled limit).',
        'signals_per_month = raw signals with S <= t_close < E divided by (E - S) / 30.4375 days.',
        'C06 when the bar has a single working level (c_top = c_bot): both edge tests are applied to that one level literally.',
        'C15: "no buy imbalance among top 3 levels" uses the buy-imbalance flag at level c (ask(c) vs bid(c-1)); "no sell imbalance among bottom 3" uses the sell-imbalance flag at level c-1 (bid(c-1) vs ask(c)), as defined in 2.3. Trigger "at least one sell/buy imbalance" = any single-level imbalance anywhere in the bar. Top/bottom 3 levels limited to [c_bot, c_top].',
        'C03 for 1h: "previous bars of the same timeframe in the same UTC day" = previous 1h bars of that UTC day (first hour of a day gives no signal).',
        'C12 for 1h: day profile from all 15m bars of the UTC day with t_close <= t_open of the hour (>= 4 needed, so 00:00 hour gives no signal).',
        'C11 trailing stop updated also after the entry bar (k >= 1 includes the entry bar).',
        'Market entry rejected at t+1 (R <= 0 or target not beyond entry): no trade, and a new signal on bar t+1 itself may be accepted at its close.',
        'Default exit with ATR: sl/tp computed from the actual entry price and ATR14 of the signal bar (for C02 the bar after which the order was placed).',
      ],
    },
    variants: records,
  };
  fs.writeFileSync(path.join(OUT, 'results_A.json'), JSON.stringify(out, null, 1));
  console.log('bh_k', bh_k, 'pass_strict', passS, 'pass_lenient', passL.length, 'unadj', unadj.length, 'trades', allTrades.length);
  console.log('sanity', JSON.stringify(sanity));
  console.log('checks', JSON.stringify(checks.data));
  console.log('top10', JSON.stringify(top10.map(r => [r.id, r.n_research, +r.t.toFixed(2), r.n_holdout, r.mean_net_holdout, r.t_holdout])));
  console.log('done in', ((Date.now() - t0) / 1000).toFixed(1), 's');
}

main();
