'use strict';
// Implementer B: footprint (cluster) patterns, plan PREREGISTRATION_CLUSTERS.md.
// Written from the plan text only. Node v24, no packages. Run: node clusters_B.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..');            // research/csi/tradingview
const DATA = path.join(ROOT, 'exports', 'big', 'clusters');
const OUT = __dirname;

const DAY = 86400000, M15 = 900000, H1 = 3600000;
const D0 = Date.UTC(2026, 1, 18);
const S = D0 + 7 * DAY;                                      // 2026-02-25
const E = Date.UTC(2026, 11, 3);                             // 2026-12-03
const SPLIT = Math.floor((S + 0.7 * (E - S)) / DAY) * DAY;  // B
const SPLIT_OI = SPLIT;                                      // B_OI (OI available from D0)
const LAST120 = E - 120 * DAY;
const F_IMB = 30e6, F_UA = 20e6, F_CS = 50e6;                // micro-units of coin
const COSTS = [0.0015, 0.0005, 0];

function fail(msg) { throw new Error(msg); }
if (S !== 1771977600000) fail('S mismatch ' + S);
if (E !== 1796256000000) fail('E mismatch ' + E);
if (SPLIT !== 1788912000000) fail('split mismatch ' + SPLIT);

const u = x => Math.round(x * 1e6);
const cents = x => Math.round(x * 100);

// ---------------------------------------------------------------- data loading
function cIndexFn(coin) {
  if (coin === 'BTC') return p => { if (!Number.isInteger(p)) fail('BTC level not integer ' + p); return Math.ceil(p / 10); };
  return p => Math.ceil(Math.round(p * 10) / 5);
}

function newSeries(coin, tf) {
  return {
    coin, tf, dur: tf === '15m' ? M15 : H1, stepC: coin === 'BTC' ? 1000 : 50,
    tO: [], O: [], H: [], L: [], C: [], V: [], D: [], cb: [], ct: [], off: [], bid: [], ask: [], Pp: [],
  };
}

function load15(coin, checks) {
  const s = newSeries(coin, '15m');
  const cidx = cIndexFn(coin);
  const dir = path.join(DATA, 'fp15', coin);
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.json.gz')).sort();
  checks.days = files.length;
  checks.firstDay = files[0].slice(0, 10);
  checks.lastDay = files[files.length - 1].slice(0, 10);
  checks.badBarCountDays = 0; checks.volMismatch = 0; checks.topMismatch = 0; checks.botMismatch = 0;
  checks.gaps = 0; checks.emptyLevels = 0; checks.nZero = 0;
  const stepC = s.stepC;
  for (const f of files) {
    const bars = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString('utf8'));
    if (bars.length !== 96) checks.badBarCountDays++;
    const prof = new Map(); let pMaxH = -Infinity, pMinL = Infinity, cntPrev = 0;
    for (const b of bars) {
      if (!(b.n > 0)) checks.nZero++;
      const O = cents(b.o), H = cents(b.h), L = cents(b.l), C = cents(b.c);
      let cb = null, ct = null, tb = null, ta = null;
      for (const lv of b.L) {
        const c = cidx(lv[0]);
        const bi = u(lv[1]), as = u(lv[2]);
        if (bi === 0 && as === 0) checks.emptyLevels++;
        if (cb === null) { cb = c; ct = c; tb = [bi]; ta = [as]; continue; }
        if (c < ct) fail('levels not ascending ' + coin + ' ' + b.t);
        while (ct < c) { ct++; tb.push(0); ta.push(0); }
        tb[tb.length - 1] += bi; ta[ta.length - 1] += as;
      }
      let sb = 0, sa = 0;
      for (let k = 0; k < tb.length; k++) { sb += tb[k]; sa += ta[k]; }
      if (sb + sa !== u(b.v) || sa !== u(b.bv) || sb !== u(b.sv)) checks.volMismatch++;
      if (ct !== Math.ceil(H / stepC)) checks.topMismatch++;
      if (cb !== Math.ceil(L / stepC)) checks.botMismatch++;
      const n = s.tO.length;
      if (n > 0 && b.t !== s.tO[n - 1] + M15) checks.gaps++;
      // POC of the day profile from earlier 15m bars of the same UTC day (C12)
      let Pp = NaN;
      if (cntPrev >= 4) {
        let best = null, bestV = -1, bestDist = Infinity;
        const ref = pMaxH + pMinL;
        for (const [c, v] of prof) {
          const dist = Math.abs(2 * (c * stepC - stepC / 2) - ref);
          if (v > bestV || (v === bestV && (dist < bestDist || (dist === bestDist && c < best)))) { best = c; bestV = v; bestDist = dist; }
        }
        Pp = best * stepC - stepC / 2;
      }
      s.tO.push(b.t); s.O.push(O); s.H.push(H); s.L.push(L); s.C.push(C);
      s.V.push(sb + sa); s.D.push(sa - sb); s.cb.push(cb); s.ct.push(ct); s.off.push(s.bid.length); s.Pp.push(Pp);
      for (let k = 0; k < tb.length; k++) { s.bid.push(tb[k]); s.ask.push(ta[k]); }
      for (let k = 0; k < tb.length; k++) { const c = cb + k, v = tb[k] + ta[k]; if (v > 0) prof.set(c, (prof.get(c) || 0) + v); }
      if (H > pMaxH) pMaxH = H; if (L < pMinL) pMinL = L; cntPrev++;
    }
  }
  s.bid = Float64Array.from(s.bid); s.ask = Float64Array.from(s.ask);
  checks.bars = s.tO.length;
  checks.firstBar = new Date(s.tO[0]).toISOString(); checks.lastBar = new Date(s.tO[s.tO.length - 1]).toISOString();
  return s;
}

function build1h(s15) {
  const s = newSeries(s15.coin, '1h');
  const bid = [], ask = [];
  s.cvdFrom15 = [];
  const n15 = s15.tO.length;
  for (let i = 0; i + 3 < n15; i++) {
    if (s15.tO[i] % H1 !== 0) continue;
    if (s15.tO[i + 3] !== s15.tO[i] + 3 * M15) continue;
    let cb = Infinity, ct = -Infinity, H = -Infinity, L = Infinity, V = 0, D = 0;
    for (let j = i; j < i + 4; j++) { cb = Math.min(cb, s15.cb[j]); ct = Math.max(ct, s15.ct[j]); H = Math.max(H, s15.H[j]); L = Math.min(L, s15.L[j]); V += s15.V[j]; D += s15.D[j]; }
    const nl = ct - cb + 1, tb = new Array(nl).fill(0), ta = new Array(nl).fill(0);
    for (let j = i; j < i + 4; j++) {
      const off = s15.off[j], b0 = s15.cb[j];
      for (let c = s15.cb[j]; c <= s15.ct[j]; c++) { tb[c - cb] += s15.bid[off + c - b0]; ta[c - cb] += s15.ask[off + c - b0]; }
    }
    s.tO.push(s15.tO[i]); s.O.push(s15.O[i]); s.H.push(H); s.L.push(L); s.C.push(s15.C[i + 3]);
    s.V.push(V); s.D.push(D); s.cb.push(cb); s.ct.push(ct); s.off.push(bid.length); s.Pp.push(s15.Pp[i]);
    for (let k = 0; k < nl; k++) { bid.push(tb[k]); ask.push(ta[k]); }
    s.cvdFrom15.push(s15.cvd[i + 3]);
  }
  s.bid = Float64Array.from(bid); s.ask = Float64Array.from(ask);
  return s;
}

function loadOI(coin) {
  const lines = fs.readFileSync(path.join(DATA, `oi_15m_${coin}.csv`), 'utf8').trim().split(/\r?\n/);
  const m = new Map(); let prev = null, gaps = 0;
  for (let k = 1; k < lines.length; k++) {
    const [ms, oi] = lines[k].split(',');
    const t = Number(ms); m.set(t, parseFloat(oi));
    if (prev !== null && t !== prev + M15) gaps++;
    prev = t;
  }
  return { map: m, rows: lines.length - 1, gaps };
}

function loadFunding(coin) {
  const lines = fs.readFileSync(path.join(DATA, `funding_${coin}.csv`), 'utf8').trim().split(/\r?\n/);
  const t = [], r = [];
  for (let k = 1; k < lines.length; k++) {
    const [ms, rate] = lines[k].split(',');
    t.push(Math.round(Number(ms) / 60000) * 60000); r.push(parseFloat(rate));
  }
  const idx = t.map((x, i) => i).sort((a, b) => t[a] - t[b]);
  return { t: idx.map(i => t[i]), r: idx.map(i => r[i]), rows: t.length };
}

function finish(s, oi) {
  const n = s.tO.length; s.n = n;
  const st = s.stepC;
  s.tC = s.tO.map(x => x + s.dur);
  s.poc = new Array(n); s.m = new Array(n); s.atr = new Array(n); s.cvd = new Array(n);
  s.maxH20 = new Array(n).fill(NaN); s.minL20 = new Array(n).fill(NaN); s.maxCVD20 = new Array(n).fill(NaN); s.minCVD20 = new Array(n).fill(NaN); s.sumV20 = new Array(n).fill(NaN);
  s.dayPrevMaxH = new Array(n); s.dayPrevMinL = new Array(n); s.dOI = new Array(n);
  let cvd = 0, atr = 0, dayKey = -1, dMax = -Infinity, dMin = Infinity;
  for (let i = 0; i < n; i++) {
    const H = s.H[i], L = s.L[i], off = s.off[i], cb = s.cb[i];
    // POC
    let best = null, bestV = -1, bestDist = Infinity;
    for (let c = cb; c <= s.ct[i]; c++) {
      const v = s.bid[off + c - cb] + s.ask[off + c - cb];
      const dist = Math.abs(2 * (c * st - st / 2) - (H + L));
      if (v > bestV || (v === bestV && dist < bestDist)) { best = c; bestV = v; bestDist = dist; }
    }
    s.poc[i] = best; s.m[i] = best * st - st / 2;
    // ATR (Wilder)
    const tr = i === 0 ? H - L : Math.max(H - L, Math.abs(H - s.C[i - 1]), Math.abs(L - s.C[i - 1]));
    if (i === 0) atr = tr; else { const Lk = Math.min(i + 1, 14); atr = ((Lk - 1) * atr + tr) / Lk; }
    s.atr[i] = atr;
    cvd += s.D[i]; s.cvd[i] = cvd;
    // day context
    const dk = Math.floor(s.tO[i] / DAY);
    if (dk !== dayKey) { dayKey = dk; dMax = -Infinity; dMin = Infinity; }
    s.dayPrevMaxH[i] = dMax; s.dayPrevMinL[i] = dMin;   // -Inf / +Inf on the first bar of the day
    if (H > dMax) dMax = H; if (L < dMin) dMin = L;
    // OI
    const a = oi.map.get(s.tO[i]), b = oi.map.get(s.tC[i]);
    s.dOI[i] = (a === undefined || b === undefined) ? NaN : b - a;
  }
  if (s.cvdFrom15) {
    let mism = 0;
    for (let i = 0; i < n; i++) if (s.cvdFrom15[i] !== s.cvd[i]) mism++;
    s.cvdCheckMismatch = mism;
    s.cvd = s.cvdFrom15.slice();
  }
  for (let i = 20; i < n; i++) {
    let mh = -Infinity, ml = Infinity, mc = -Infinity, nc = Infinity, sv = 0;
    for (let j = i - 20; j < i; j++) {
      if (s.H[j] > mh) mh = s.H[j]; if (s.L[j] < ml) ml = s.L[j];
      if (s.cvd[j] > mc) mc = s.cvd[j]; if (s.cvd[j] < nc) nc = s.cvd[j]; sv += s.V[j];
    }
    s.maxH20[i] = mh; s.minL20[i] = ml; s.maxCVD20[i] = mc; s.minCVD20[i] = nc; s.sumV20[i] = sv;
  }
  return s;
}

// ---------------------------------------------------------------- footprint helpers
const bidAt = (s, i, c) => s.bid[s.off[i] + c - s.cb[i]];
const askAt = (s, i, c) => s.ask[s.off[i] + c - s.cb[i]];
const volAt = (s, i, c) => bidAt(s, i, c) + askAt(s, i, c);
const lo = (s, c) => (c - 1) * s.stepC;
const hi = (s, c) => c * s.stepC;
const mid = (s, c) => c * s.stepC - s.stepC / 2;

// buy imbalance on level c (c_bot < c <= c_top): ask(c) > 3*bid(c-1) and ask(c) > F
function buyImb(s, i, c) { return c > s.cb[i] && c <= s.ct[i] && askAt(s, i, c) > 3 * bidAt(s, i, c - 1) && askAt(s, i, c) > F_IMB; }
// sell imbalance on level c (c_bot <= c < c_top): bid(c) > 3*ask(c+1) and bid(c) > F
function sellImb(s, i, c) { return c >= s.cb[i] && c < s.ct[i] && bidAt(s, i, c) > 3 * askAt(s, i, c + 1) && bidAt(s, i, c) > F_IMB; }
function stacks(s, i, side) {
  const cache = side > 0 ? (s._bs || (s._bs = new Array(s.n))) : (s._ss || (s._ss = new Array(s.n)));
  if (cache[i]) return cache[i];
  const out = []; let run = null;
  const f = side > 0 ? buyImb : sellImb;
  for (let c = s.cb[i]; c <= s.ct[i]; c++) {
    if (f(s, i, c)) { if (run) run[1] = c; else run = [c, c]; }
    else { if (run && run[1] - run[0] + 1 >= 3) out.push(run); run = null; }
  }
  if (run && run[1] - run[0] + 1 >= 3) out.push(run);
  cache[i] = out; return out;
}
function anyImb(s, i, side) {
  const f = side > 0 ? buyImb : sellImb;
  for (let c = s.cb[i]; c <= s.ct[i]; c++) if (f(s, i, c)) return true;
  return false;
}
// edge levels: top k (side>0) or bottom k (side<0), within [c_bot, c_top]
function edgeLevels(s, i, side, k) {
  const out = [];
  if (side > 0) for (let c = s.ct[i]; c >= s.ct[i] - k + 1 && c >= s.cb[i]; c--) out.push(c);
  else for (let c = s.cb[i]; c <= s.cb[i] + k - 1 && c <= s.ct[i]; c++) out.push(c);
  return out;
}

// ---------------------------------------------------------------- signal functions (one per family)
// Return null or a spec: {entry:'mkt'|'limit', P?, exit:{kind:'default'|'tpAtr'|'ownSL'|'trail', tp?, sl?, rMult?}}
const MKT_DEF = { entry: 'mkt', exit: { kind: 'default' } };
const FAM = {};

FAM.C01 = (s, i, d) => {
  const bs = stacks(s, i, 1), ss = stacks(s, i, -1);
  if (d > 0) return bs.length > 0 && ss.length === 0 && s.D[i] > 0 ? MKT_DEF : null;
  return ss.length > 0 && bs.length === 0 && s.D[i] < 0 ? MKT_DEF : null;
};

FAM.C02 = (s, i, d) => {
  const O = s.O[i], C = s.C[i];
  if (d > 0) {
    if (!(C > O)) return null;
    let best = null;
    for (const st of stacks(s, i, 1)) if (hi(s, st[1]) < C && (best === null || st[1] > best[1])) best = st;
    return best ? { entry: 'limit', P: hi(s, best[1]), exit: { kind: 'default' } } : null;
  }
  if (!(C < O)) return null;
  let best = null;
  for (const st of stacks(s, i, -1)) if (lo(s, st[0]) > C && (best === null || st[0] < best[0])) best = st;
  return best ? { entry: 'limit', P: lo(s, best[0]), exit: { kind: 'default' } } : null;
};

FAM.C03 = (s, i, d) => {
  const H = s.H[i], L = s.L[i];
  if (d < 0) {
    if (!(s.dayPrevMaxH[i] > -Infinity && H > s.dayPrevMaxH[i])) return null;
    if (!(s.D[i] < 0)) return null;
    for (const st of stacks(s, i, -1)) if (2 * mid(s, st[0]) >= H + L) return MKT_DEF;
    return null;
  }
  if (!(s.dayPrevMinL[i] < Infinity && L < s.dayPrevMinL[i])) return null;
  if (!(s.D[i] > 0)) return null;
  for (const st of stacks(s, i, 1)) if (2 * mid(s, st[1]) <= H + L) return MKT_DEF;
  return null;
};

FAM.C04 = (s, i, d) => {
  const cb = s.cb[i], ct = s.ct[i], H = s.H[i], L = s.L[i], C = s.C[i];
  if (!(ct > cb)) return null;
  if (d < 0) {
    const a = askAt(s, i, ct);
    return a > 3 * bidAt(s, i, ct - 1) && a > F_IMB && 2 * C < H + L ? MKT_DEF : null;
  }
  const b = bidAt(s, i, cb);
  return b > 3 * askAt(s, i, cb + 1) && b > F_IMB && 2 * C > H + L ? MKT_DEF : null;
};

FAM.C05 = (s, i, d) => {
  const cb = s.cb[i], ct = s.ct[i], C = s.C[i];
  if (d < 0) { if (!(s.H[i] >= s.maxH20[i])) return null; }
  else { if (!(s.L[i] <= s.minL20[i])) return null; }
  for (const j of edgeLevels(s, i, d < 0 ? 1 : -1, 3)) {
    const vj = volAt(s, i, j);
    if (!(vj > 0)) continue;
    const hasLo = j - 1 >= cb, hasHi = j + 1 <= ct;
    let ok;
    if (hasLo && hasHi) ok = 2 * vj >= 3 * (volAt(s, i, j - 1) + volAt(s, i, j + 1));
    else if (hasLo) ok = vj >= 3 * volAt(s, i, j - 1);
    else if (hasHi) ok = vj >= 3 * volAt(s, i, j + 1);
    else ok = false;
    if (!ok) continue;
    if (d < 0) { if (askAt(s, i, j) > bidAt(s, i, j) && C < lo(s, j)) return MKT_DEF; }
    else { if (bidAt(s, i, j) > askAt(s, i, j) && C > hi(s, j)) return MKT_DEF; }
  }
  return null;
};

FAM.C06 = (s, i, d) => {
  const cb = s.cb[i], ct = s.ct[i];
  const unfHigh = askAt(s, i, ct) > F_UA && bidAt(s, i, ct) > 0;
  const unfLow = bidAt(s, i, cb) > F_UA && askAt(s, i, cb) > 0;
  if (d > 0) return unfHigh && !unfLow ? { entry: 'mkt', exit: { kind: 'tpAtr', tp: s.H[i] } } : null;
  return unfLow && !unfHigh ? { entry: 'mkt', exit: { kind: 'tpAtr', tp: s.L[i] } } : null;
};

function c07class(s, i) {
  const O = s.O[i], C = s.C[i], m = s.m[i];
  if (C > O) { if (m < C) return 'SB'; if (m > C) return 'WB'; return null; }
  if (C < O) { if (m > C) return 'SS'; if (m < C) return 'WS'; return null; }
  return null;
}
FAM.C07 = (s, i, d) => {
  if (i < 1) return null;
  const a = c07class(s, i - 1), b = c07class(s, i);
  if (d < 0) return a === 'WB' && b === 'SS' ? MKT_DEF : null;
  return a === 'WS' && b === 'SB' ? MKT_DEF : null;
};

FAM.C08 = (s, i, d) => {
  const H = s.H[i], L = s.L[i], m = s.m[i];
  if (d < 0) return H >= s.maxH20[i] && 3 * (m - L) >= 2 * (H - L) && s.D[i] > 0 ? MKT_DEF : null;
  return L <= s.minL20[i] && 3 * (m - L) <= (H - L) && s.D[i] < 0 ? MKT_DEF : null;
};

FAM.C09 = (s, i, d) => {
  const O = s.O[i], H = s.H[i], L = s.L[i], C = s.C[i], m = s.m[i];
  if (!(H > L)) return null;
  const Wl = Math.min(O, C) - L, Wu = H - Math.max(O, C), Bd = Math.abs(C - O);
  if (d > 0) return Wl >= 2 * Bd && Wl >= 2 * Wu && m < Math.min(O, C) && 3 * (m - L) <= (H - L) ? MKT_DEF : null;
  return Wu >= 2 * Bd && Wu >= 2 * Wl && m > Math.max(O, C) && 3 * (H - m) <= (H - L) ? MKT_DEF : null;
};

FAM.C10 = (s, i, d) => {
  const cb = s.cb[i], ct = s.ct[i];
  if (ct - cb + 1 < 5) return null;
  if (d > 0) {
    if (!(s.L[i] <= s.minL20[i])) return null;
    for (let k = 0; k < 5; k++) if (!(volAt(s, i, cb + k) > 0)) return null;
    for (let k = 0; k < 4; k++) if (!(bidAt(s, i, cb + k) < bidAt(s, i, cb + k + 1))) return null;
    return MKT_DEF;
  }
  if (!(s.H[i] >= s.maxH20[i])) return null;
  for (let k = 0; k < 5; k++) if (!(volAt(s, i, ct - k) > 0)) return null;
  for (let k = 0; k < 4; k++) if (!(askAt(s, i, ct - k) < askAt(s, i, ct - k - 1))) return null;
  return MKT_DEF;
};

FAM.C11 = (s, i, d) => {
  const O = s.O[i], C = s.C[i];
  if (d > 0) {
    if (!(C > O) || !(s.L[i] <= s.minL20[i])) return null;
    for (let c = s.cb[i]; c <= s.ct[i]; c++) { const v = volAt(s, i, c); if (v >= F_CS && 5 * bidAt(s, i, c) >= 4 * v) return { entry: 'mkt', exit: { kind: 'trail', sl: s.L[i] - s.stepC } }; }
    return null;
  }
  if (!(C < O) || !(s.H[i] >= s.maxH20[i])) return null;
  for (let c = s.cb[i]; c <= s.ct[i]; c++) { const v = volAt(s, i, c); if (v >= F_CS && 5 * askAt(s, i, c) >= 4 * v) return { entry: 'mkt', exit: { kind: 'trail', sl: s.H[i] + s.stepC } }; }
  return null;
};

FAM.C12 = (s, i, d) => {
  const Pp = s.Pp[i]; if (Number.isNaN(Pp)) return null;
  const O = s.O[i], C = s.C[i], V = s.V[i], D = s.D[i];
  if (d > 0) return O < Pp && Pp < C && 10 * D >= 3 * V ? MKT_DEF : null;
  return O > Pp && Pp > C && 10 * D <= -3 * V ? MKT_DEF : null;
};

FAM.C13 = (s, i, d) => {
  if (i < 2) return null;
  const p = i - 1, pc = s.poc[p];
  if (d < 0) {
    if (!(s.H[p] > s.H[p - 1])) return null;
    if (!(s.m[p] > Math.max(s.O[p], s.C[p]))) return null;
    if (!(s.H[i] >= lo(s, pc) && s.C[i] < lo(s, pc))) return null;
    return { entry: 'mkt', exit: { kind: 'ownSL', sl: Math.max(s.H[p], s.H[i]) + 2 * s.stepC, rMult: 3 } };
  }
  if (!(s.L[p] < s.L[p - 1])) return null;
  if (!(s.m[p] < Math.min(s.O[p], s.C[p]))) return null;
  if (!(s.L[i] <= hi(s, pc) && s.C[i] > hi(s, pc))) return null;
  return { entry: 'mkt', exit: { kind: 'ownSL', sl: Math.min(s.L[p], s.L[i]) - 2 * s.stepC, rMult: 3 } };
};

FAM.C14 = (s, i, d) => {
  if (i < 1) return null;
  const p = i - 1, pc = s.poc[p];
  const Op = s.O[p], Cp = s.C[p], Hp = s.H[p], Lp = s.L[p];
  if (d > 0) {
    if (!(Cp > Op && 2 * (Cp - Op) >= (Hp - Lp) && s.D[p] > 0 && Cp > hi(s, pc))) return null;
    if (!(s.L[i] < Cp && s.L[i] >= lo(s, pc) && s.C[i] > hi(s, pc))) return null;
    return { entry: 'mkt', exit: { kind: 'ownSL', sl: s.L[i] - 2 * s.stepC, rMult: 3 } };
  }
  if (!(Cp < Op && 2 * (Op - Cp) >= (Hp - Lp) && s.D[p] < 0 && Cp < lo(s, pc))) return null;
  if (!(s.H[i] > Cp && s.H[i] <= hi(s, pc) && s.C[i] < lo(s, pc))) return null;
  return { entry: 'mkt', exit: { kind: 'ownSL', sl: s.H[i] + 2 * s.stepC, rMult: 3 } };
};

function c15setup(s, j, d) {
  if (j < 20) return false;
  if (d < 0) { if (!(s.cvd[j] > s.maxCVD20[j] && s.H[j] <= s.maxH20[j])) return false; }
  else { if (!(s.cvd[j] < s.minCVD20[j] && s.L[j] >= s.minL20[j])) return false; }
  const edge = edgeLevels(s, j, d < 0 ? 1 : -1, 3);
  let sd = 0, sv = 0, anomaly = false;
  const nlev = s.ct[j] - s.cb[j] + 1;
  for (const c of edge) {
    if (d < 0 ? buyImb(s, j, c) : sellImb(s, j, c)) return false;
    const v = volAt(s, j, c);
    sd += askAt(s, j, c) - bidAt(s, j, c); sv += v;
    if (nlev * v >= 3 * s.V[j]) anomaly = true;
  }
  return 10 * Math.abs(sd) <= sv && anomaly;
}
FAM.C15 = (s, i, d) => {
  const V = s.V[i], D = s.D[i];
  if (d < 0) { if (!(10 * D <= -V && anyImb(s, i, -1))) return null; }
  else { if (!(10 * D >= V && anyImb(s, i, 1))) return null; }
  for (let k = 1; k <= 3; k++) if (i - k >= 0 && c15setup(s, i - k, d)) return MKT_DEF;
  return null;
};

FAM.C16 = (s, i, d) => {
  if (i < 1) return null;
  const H = s.H[i], L = s.L[i], C = s.C[i], pc = s.poc[i];
  const dP = askAt(s, i, pc) - bidAt(s, i, pc);
  if (d > 0) { const R = s.maxH20[i]; return C > R && lo(s, pc) > R && s.V[i] > s.V[i - 1] && 4 * (C - L) >= 3 * (H - L) && dP > 0 ? MKT_DEF : null; }
  const R = s.minL20[i]; return C < R && hi(s, pc) < R && s.V[i] > s.V[i - 1] && 4 * (H - C) >= 3 * (H - L) && dP < 0 ? MKT_DEF : null;
};

FAM.C17 = (s, i, d) => {
  const pc = s.poc[i];
  if (!(10 * s.V[i] > s.sumV20[i])) return null;
  if (d > 0) return s.D[i] > 0 && s.C[i] > hi(s, pc) ? { entry: 'limit', P: mid(s, pc), exit: { kind: 'ownSL', sl: s.L[i] - s.stepC, rMult: 1.5 } } : null;
  return s.D[i] < 0 && s.C[i] < lo(s, pc) ? { entry: 'limit', P: mid(s, pc), exit: { kind: 'ownSL', sl: s.H[i] + s.stepC, rMult: 1.5 } } : null;
};

FAM.C18 = (s, i, d) => {
  const dOI = s.dOI[i]; if (Number.isNaN(dOI)) return null;
  const pc = s.poc[i];
  if (d > 0) return s.L[i] < s.minL20[i] && s.C[i] > s.minL20[i] && s.cvd[i] > s.minCVD20[i] && dOI < 0 && pc <= s.cb[i] + 2 && bidAt(s, i, pc) > askAt(s, i, pc) ? MKT_DEF : null;
  return s.H[i] > s.maxH20[i] && s.C[i] < s.maxH20[i] && s.cvd[i] < s.maxCVD20[i] && dOI < 0 && pc >= s.ct[i] - 2 && askAt(s, i, pc) > bidAt(s, i, pc) ? MKT_DEF : null;
};

FAM.C19 = (s, i, d) => {
  const dOI = s.dOI[i]; if (Number.isNaN(dOI)) return null;
  if (d > 0) return stacks(s, i, 1).length > 0 && 10 * s.D[i] >= s.V[i] && s.cvd[i] > s.maxCVD20[i] && dOI > 0 ? MKT_DEF : null;
  return stacks(s, i, -1).length > 0 && 10 * s.D[i] <= -s.V[i] && s.cvd[i] < s.minCVD20[i] && dOI > 0 ? MKT_DEF : null;
};

FAM.C20 = (s, i, d) => {
  const dOI = s.dOI[i]; if (Number.isNaN(dOI)) return null;
  if (d < 0) return s.H[i] > s.maxH20[i] && s.cvd[i] <= s.maxCVD20[i] && dOI > 0 && s.C[i] < s.m[i] ? MKT_DEF : null;
  return s.L[i] < s.minL20[i] && s.cvd[i] >= s.minCVD20[i] && dOI > 0 && s.C[i] > s.m[i] ? MKT_DEF : null;
};

// ---------------------------------------------------------------- trade simulator (separate from signals)
function exitLevels(spec, entry, atr, d) {
  const x = spec.exit;
  if (x.kind === 'default') return { sl: entry - d * atr, tp: entry + d * 1.5 * atr, trail: false };
  if (x.kind === 'tpAtr') { if (d * (x.tp - entry) <= 0) return null; return { sl: entry - d * atr, tp: x.tp, trail: false }; }
  const R = d * (entry - x.sl);
  if (R <= 0) return null;
  if (x.kind === 'ownSL') return { sl: x.sl, tp: entry + d * x.rMult * R, trail: false };
  if (x.kind === 'trail') return { sl: x.sl, tp: null, trail: true };
  fail('unknown exit ' + x.kind);
}

function simExit(s, k0, d, sl, tp, trail, limitAtP, T) {
  let SL = sl;
  for (let k = k0; ; k++) {
    const num = k - k0 + 1;
    if (limitAtP && k === k0) {
      if (d > 0 ? s.L[k] <= SL : s.H[k] >= SL) return { k, price: SL, reason: 'sl', forced: 0 };
    } else {
      if (d > 0 ? s.L[k] <= SL : s.H[k] >= SL) return { k, price: d > 0 ? Math.min(s.O[k], SL) : Math.max(s.O[k], SL), reason: 'sl', forced: 0 };
      if (tp !== null && (d > 0 ? s.H[k] >= tp : s.L[k] <= tp)) return { k, price: d > 0 ? Math.max(s.O[k], tp) : Math.min(s.O[k], tp), reason: 'tp', forced: 0 };
    }
    if (num === T) return { k, price: s.C[k], reason: 'time', forced: 0 };
    if (k === s.n - 1) return { k, price: s.C[k], reason: 'forced_end', forced: 1 };
    if (trail) SL = d > 0 ? Math.max(SL, s.L[k] - s.stepC) : Math.min(SL, s.H[k] + s.stepC);
  }
}

function fundingSum(fund, a, b) {
  // rates with rounded time strictly between a and b
  let lo_ = 0, hi_ = fund.t.length;
  while (lo_ < hi_) { const mI = (lo_ + hi_) >> 1; if (fund.t[mI] <= a) lo_ = mI + 1; else hi_ = mI; }
  let sum = 0, cnt = 0;
  for (let k = lo_; k < fund.t.length && fund.t[k] < b; k++) { sum += fund.r[k]; cnt++; }
  return { sum, cnt };
}

function makeTrade(s, fund, d, kEntry, entry, ex, sigIdx, sl, tp) {
  const entryTime = s.tO[kEntry], exitTime = s.tC[ex.k];
  const gross = d * (ex.price / entry - 1);
  const fs_ = fundingSum(fund, entryTime, exitTime);
  const f = d * fs_.sum;
  return {
    sigIdx, signal_t_close: s.tC[sigIdx], kEntry, kExit: ex.k, entry_time: entryTime, entry_price: entry, exit_time: exitTime,
    exit_price: ex.price, exit_reason: ex.reason, sl, tp, gross, fund: f, fundCnt: fs_.cnt,
    net_015: gross - f - 2 * COSTS[0], net_005: gross - f - 2 * COSTS[1], net_0: gross - f - 2 * COSTS[2], forced_end: ex.forced,
  };
}

function runVariant(s, fund, fam, d) {
  const T = s.tf === '15m' ? 24 : 8, W = T;
  const trades = [], sigs = [];
  let freeFrom = 0;
  for (let i = 20; i < s.n; i++) {
    const tc = s.tC[i];
    if (tc < S || tc >= E) continue;
    const spec = fam(s, i, d);
    if (!spec) continue;
    const accepted = i >= freeFrom;
    sigs.push({ i, accepted });
    if (!accepted) continue;
    if (spec.entry === 'mkt') {
      const k = i + 1;
      if (k >= s.n || s.tO[k] !== tc) continue;
      const entry = s.O[k];
      const lv = exitLevels(spec, entry, s.atr[i], d);
      if (!lv) continue;
      const ex = simExit(s, k, d, lv.sl, lv.tp, lv.trail, false, T);
      trades.push(makeTrade(s, fund, d, k, entry, ex, i, lv.sl, lv.tp));
      freeFrom = ex.k;
    } else {
      const P = spec.P;
      let filled = -1, price = 0, atP = false, removedAt = i + W;
      for (let k = i + 1; k <= i + W; k++) {
        if (k >= s.n) { removedAt = s.n; break; }
        if (s.tO[k] !== s.tC[k - 1]) { removedAt = k - 1; break; }   // gap: order removed
        if (d > 0 ? s.L[k] < P : s.H[k] > P) {
          filled = k;
          price = d > 0 ? Math.min(s.O[k], P) : Math.max(s.O[k], P);
          atP = d > 0 ? s.O[k] > P : s.O[k] < P;
          break;
        }
      }
      if (filled < 0) { freeFrom = removedAt; continue; }
      const lv = exitLevels(spec, price, s.atr[i], d);
      if (!lv) { freeFrom = filled; continue; }
      const ex = simExit(s, filled, d, lv.sl, lv.tp, lv.trail, atP, T);
      const tr = makeTrade(s, fund, d, filled, price, ex, i, lv.sl, lv.tp);
      tr.limitAtP = atP;
      trades.push(tr);
      freeFrom = ex.k;
    }
  }
  return { trades, sigs };
}

// ---------------------------------------------------------------- statistics
function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + g + 0.5;
  for (let k = 1; k < g + 2; k++) a += c[k] / (x + k);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const MAXIT = 1000, EPS = 1e-15, FPMIN = 1e-300;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, dd = 1 - qab * x / qap;
  if (Math.abs(dd) < FPMIN) dd = FPMIN; dd = 1 / dd; let h = dd;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    dd = 1 + aa * dd; if (Math.abs(dd) < FPMIN) dd = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; dd = 1 / dd; h *= dd * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    dd = 1 + aa * dd; if (Math.abs(dd) < FPMIN) dd = FPMIN; c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN; dd = 1 / dd;
    const del = dd * c; h *= del; if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
function pOneSided(t, df) {   // P(T > t), T ~ Student t(df)
  const x = df / (df + t * t);
  const tail = 0.5 * ibeta(df / 2, 0.5, x);
  return t > 0 ? tail : 1 - tail;
}
function stats(xs) {
  const n = xs.length;
  if (n === 0) return { n, mean: null, sd: null, t: null, p: 1 };
  let m = 0; for (const x of xs) m += x; m /= n;
  if (n < 2) return { n, mean: m, sd: null, t: null, p: 1 };
  let ss = 0; for (const x of xs) ss += (x - m) * (x - m);
  const sd = Math.sqrt(ss / (n - 1));
  if (!(sd > 0)) return { n, mean: m, sd, t: null, p: 1 };
  const t = m / (sd / Math.sqrt(n));
  return { n, mean: m, sd, t, p: pOneSided(t, n - 1) };
}
const meanOf = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;

function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- main
function main() {
  const t0 = Date.now();
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
  const data = {}, checks = {};
  for (const coin of ['BTC', 'ETH']) {
    checks[coin] = {};
    const oi = loadOI(coin), fund = loadFunding(coin);
    checks[coin].oiRows = oi.rows; checks[coin].oiGaps = oi.gaps; checks[coin].fundingRows = fund.rows;
    const s15 = finish(load15(coin, checks[coin]), oi);
    const s1h = finish(build1h(s15), oi);
    checks[coin].hours = s1h.n; checks[coin].cvd1hMismatch = s1h.cvdCheckMismatch;
    let missingOI15 = 0; for (let i = 0; i < s15.n; i++) if (Number.isNaN(s15.dOI[i])) missingOI15++;
    checks[coin].missingOI15m = missingOI15;
    data[coin] = { '15m': s15, '1h': s1h, fund };
    log('loaded', coin, JSON.stringify(checks[coin]));
  }

  const variants = [];
  for (let f = 1; f <= 20; f++) {
    const fam = 'C' + String(f).padStart(2, '0');
    for (const [dir, tf] of [['long', '15m'], ['short', '15m'], ['long', '1h'], ['short', '1h']]) {
      variants.push({ num: variants.length + 1, id: `${fam}_${dir}_${tf}`, family: fam, direction: dir, tf, d: dir === 'long' ? 1 : -1 });
    }
  }
  if (variants.length !== 80) fail('variant count');

  // random-baseline candidate bars per tf and part
  const candidates = {};
  for (const tf of ['15m', '1h']) {
    const s = data.BTC[tf], T = tf === '15m' ? 24 : 8;
    const res = [], hold = [];
    for (let e = 0; e < s.n; e++) {
      if (e + T - 1 > s.n - 1) continue;
      const to = s.tO[e];
      if (to >= S && to < SPLIT) res.push(e); else if (to >= SPLIT && to < E) hold.push(e);
    }
    candidates[tf] = { research: res, holdout: hold };
  }

  const csv = ['id,asset,part,signal_t_close,entry_time,entry_price,exit_time,exit_price,exit_reason,sl,tp,gross,fund,net_015,net_005,net_0,forced_end'];
  const sigCsv = ['variant_id,bar_open_utc,bar_open_ms,accepted'];
  const records = [];
  const sanity = { nanFields: 0, entryBeforeSignalClose: 0, exitNotAfterEntry: 0, tooLong: 0, fundMoreThanOne: 0, limitTrades: 0, limitAtP: 0, forcedEnd: 0 };
  const px = c => String(c / 100);
  const num = x => (x === null || x === undefined) ? '' : String(x);

  for (const v of variants) {
    const fam = FAM[v.family];
    const out = {};
    for (const coin of ['BTC', 'ETH']) {
      const s = data[coin][v.tf];
      out[coin] = runVariant(s, data[coin].fund, fam, v.d);
      const T = v.tf === '15m' ? 24 : 8;
      for (const tr of out[coin].trades) {
        tr.part = coin === 'ETH' ? 'full' : (tr.signal_t_close < SPLIT ? 'research' : 'holdout');
        for (const k of ['entry_price', 'exit_price', 'sl', 'gross', 'fund', 'net_015', 'net_005', 'net_0']) if (!Number.isFinite(tr[k])) sanity.nanFields++;
        if (tr.tp !== null && !Number.isFinite(tr.tp)) sanity.nanFields++;
        if (tr.entry_time < tr.signal_t_close) sanity.entryBeforeSignalClose++;
        if (!(tr.exit_time > tr.entry_time)) sanity.exitNotAfterEntry++;
        if (tr.kExit - tr.kEntry + 1 > T) sanity.tooLong++;
        if (tr.fundCnt > 1) sanity.fundMoreThanOne++;
        if (tr.limitAtP !== undefined) { sanity.limitTrades++; if (tr.limitAtP) sanity.limitAtP++; }
        if (tr.forced_end) sanity.forcedEnd++;
        csv.push([v.id, coin, tr.part, tr.signal_t_close, tr.entry_time, px(tr.entry_price), tr.exit_time, px(tr.exit_price), tr.exit_reason,
          px(tr.sl), tr.tp === null ? '' : px(tr.tp), num(tr.gross), num(tr.fund), num(tr.net_015), num(tr.net_005), num(tr.net_0), tr.forced_end].join(','));
      }
    }
    // signals file: BTC 15m, last 120 days
    if (v.tf === '15m') {
      const s = data.BTC['15m'];
      for (const sg of out.BTC.sigs) if (s.tO[sg.i] >= LAST120) sigCsv.push(`${v.id},${new Date(s.tO[sg.i]).toISOString()},${s.tO[sg.i]},${sg.accepted ? 1 : 0}`);
    }
    const btc = out.BTC.trades, eth = out.ETH.trades;
    const R = btc.filter(t => t.part === 'research'), Hd = btc.filter(t => t.part === 'holdout');
    const sR = stats(R.map(t => t.net_015)), sH = stats(Hd.map(t => t.net_015)), sE = stats(eth.map(t => t.net_015));
    // random baseline
    const T = v.tf === '15m' ? 24 : 8, sB = data.BTC[v.tf], fundB = data.BTC.fund;
    const cand = candidates[v.tf];
    const repR = [], repH = [];
    let allR = 0, allH = 0, cntR = 0, cntH = 0;
    for (let r = 0; r < 100; r++) {
      const rng = mulberry32(20261203 + v.num * 1000 + r);
      let sumR = 0, sumH = 0;
      for (const [arr, partName] of [[R, 'research'], [Hd, 'holdout']]) {
        const cs = cand[partName];
        for (const tr of arr) {
          const e = cs[Math.floor(rng() * cs.length)];
          const entry = sB.O[e];
          const fsl = Math.abs(tr.entry_price - tr.sl) / tr.entry_price;
          const ftp = tr.tp === null ? null : Math.abs(tr.tp - tr.entry_price) / tr.entry_price;
          const sl = entry * (1 - v.d * fsl);
          const tp = ftp === null ? null : entry * (1 + v.d * ftp);
          const ex = simExit(sB, e, v.d, sl, tp, false, false, T);
          const gross = v.d * (ex.price / entry - 1);
          const f = v.d * fundingSum(fundB, sB.tO[e], sB.tC[ex.k]).sum;
          const net = gross - f - 2 * COSTS[0];
          if (partName === 'research') sumR += net; else sumH += net;
        }
      }
      if (R.length) { repR.push(sumR / R.length); allR += sumR; cntR += R.length; }
      if (Hd.length) { repH.push(sumH / Hd.length); allH += sumH; cntH += Hd.length; }
    }
    const months = (E - S) / DAY / 30.4375;
    const rec = {
      num: v.num, id: v.id, family: v.family, direction: v.direction, tf: v.tf,
      n_research: R.length, n_holdout: Hd.length,
      mean_gross: meanOf(R.map(t => t.gross)), mean_net_015: sR.mean, mean_net_005: meanOf(R.map(t => t.net_005)), mean_net_0: meanOf(R.map(t => t.net_0)),
      t: sR.t, p: sR.p, bh_significant: false,
      win_rate: R.length ? R.filter(t => t.net_015 > 0).length / R.length : null,
      mean_net_holdout: sH.mean, t_holdout: sH.t, p_holdout: sH.p,
      win_rate_holdout: Hd.length ? Hd.filter(t => t.net_015 > 0).length / Hd.length : null,
      mean_gross_holdout: meanOf(Hd.map(t => t.gross)), mean_net_005_holdout: meanOf(Hd.map(t => t.net_005)), mean_net_0_holdout: meanOf(Hd.map(t => t.net_0)),
      eth: { n: eth.length, mean_net_015: sE.mean, mean_net_005: meanOf(eth.map(t => t.net_005)), mean_net_0: meanOf(eth.map(t => t.net_0)), t: sE.t, win_rate: eth.length ? eth.filter(t => t.net_015 > 0).length / eth.length : null },
      random: {
        research_mean_net_015: cntR ? allR / cntR : null, holdout_mean_net_015: cntH ? allH / cntH : null,
        share_random_ge_real_research: R.length ? repR.filter(x => x >= sR.mean).length / repR.length : null,
        share_random_ge_real_holdout: Hd.length ? repH.filter(x => x >= sH.mean).length / repH.length : null,
      },
      signals_btc_raw: out.BTC.sigs.length, signals_btc_accepted: out.BTC.sigs.filter(x => x.accepted).length,
      signals_btc_per_month: out.BTC.sigs.length / months, trades_btc_per_month: btc.length / months,
      signals_eth_raw: out.ETH.sigs.length,
      exit_reasons_btc: btc.reduce((a, t) => (a[t.exit_reason] = (a[t.exit_reason] || 0) + 1, a), {}),
      pass_strict: false, pass_lenient: false,
    };
    records.push(rec);
    log(v.id, 'sig', rec.signals_btc_raw, 'nR', rec.n_research, 'nH', rec.n_holdout, 'nETH', rec.eth.n, 'meanR', rec.mean_net_015 === null ? null : rec.mean_net_015.toFixed(5), 't', rec.t === null ? null : rec.t.toFixed(2));
  }

  // BH over all 80 variants
  const m = 80;
  const order = records.map((r, k) => k).sort((a, b) => records[a].p - records[b].p);
  let kStar = 0;
  for (let k = 1; k <= m; k++) if (records[order[k - 1]].p <= 0.05 * k / m) kStar = k;
  for (let k = 0; k < kStar; k++) records[order[k]].bh_significant = true;
  for (const r of records) {
    r.pass_strict = !!(r.mean_net_015 !== null && r.mean_net_015 > 0 && r.bh_significant &&
      r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.t_holdout !== null && r.t_holdout >= 2 && r.n_holdout >= 100 &&
      r.eth.n > 0 && r.eth.mean_net_015 > 0);
    r.pass_lenient = !!(r.mean_net_015 !== null && r.mean_net_015 > 0 && r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.n_holdout >= 100);
  }

  const famMonthly = {};
  for (const r of records) {
    const k = r.family; famMonthly[k] = famMonthly[k] || { '15m': 0, '1h': 0 };
    famMonthly[k][r.tf] += r.signals_btc_per_month;
  }
  const top10 = records.filter(r => r.t !== null).sort((a, b) => b.t - a.t).slice(0, 10)
    .map(r => ({ id: r.id, n_research: r.n_research, mean_net_015: r.mean_net_015, t: r.t, p: r.p, bh: r.bh_significant, n_holdout: r.n_holdout, mean_net_holdout: r.mean_net_holdout, t_holdout: r.t_holdout, eth_mean_net_015: r.eth.mean_net_015, eth_n: r.eth.n }));

  const summary = {
    plan: 'PREREGISTRATION_CLUSTERS.md', implementer: 'B', m, bh_k: kStar, data_start: '2026-02-18', data_end: '2026-12-02',
    S, E, split_A: SPLIT, split_B: SPLIT_OI,
    split_A_utc: new Date(SPLIT).toISOString(), split_B_utc: new Date(SPLIT_OI).toISOString(),
    n_bh_significant: kStar, n_pass_strict: records.filter(r => r.pass_strict).length, n_pass_lenient: records.filter(r => r.pass_lenient).length,
    n_p_below_005_uncorrected: records.filter(r => r.p < 0.05).length,
    n_variants_positive_research: records.filter(r => r.mean_net_015 > 0).length,
    n_variants_positive_holdout: records.filter(r => r.mean_net_holdout > 0).length,
    n_variants_no_research_trades: records.filter(r => r.n_research === 0).length,
    total_trades_btc: records.reduce((a, r) => a + r.n_research + r.n_holdout, 0), total_trades_eth: records.reduce((a, r) => a + r.eth.n, 0),
    top10_research_t: top10,
    family_signals_per_month_btc: famMonthly,
    data_checks: checks, sanity,
    units: { prices_in_trades_csv: 'USD (internally integer cents)', times: 'Unix ms UTC', returns: 'fraction of entry price' },
    random_baseline: '100 reps per variant, mulberry32 seed 20261203 + num*1000 + rep, BTC only; research trades then holdout trades in entry-time order, one rand per trade; candidates: bars with t_open in part and >= T bars to end of data (incl. entry bar)',
    ambiguities: [
      'Raw signals (signals_B_btc15_last120d.csv, signals_btc_raw) are bars meeting the section-5 conditions with S <= t_close < E; accepted=1 if not blocked by an open trade or pending order. Entry-time checks (C06 O_{t+1} beyond target, R <= 0) are not part of the raw signal.',
      'Limit fill: condition L_k < P (H_k > P) is applied first, then price min(O_k,P). If O_k = P exactly and L_k = P, there is no fill (touch only).',
      'Limit entry bar: "filled at P" special handling (stop only, exactly at SL, no TP) applies only when the bar opened strictly on the other side of P (O_k > P for buy, O_k < P for sell); if O_k = P the bar is checked as a normal bar.',
      'Limit order with R <= 0 at fill (C17) or unfilled expiry: blocks new signals up to and including the fill bar / last bar of the term only until that bar (signal on that bar is accepted).',
      'If bar No. T (24 or 8) is also the last bar of data, exit_reason = time (not forced_end).',
      'trades CSV column sl = initial stop; for C11 the trailing stop moves it later. The random baseline uses this initial stop distance.',
      'C03: "previous bars of the day" are bars of the same timeframe whose t_open falls in the same UTC day as t_open of bar t.',
      'C05/C15 edge levels: neighbours / top-3 levels restricted to [c_bot, c_top]; a neighbour level with zero volume still counts as a neighbour.',
      'C15: buy imbalance for "top 3 levels without buy imbalance" is evaluated per level with the section-2.3 definition (only levels c > c_bot can have a buy imbalance; only c < c_top can have a sell imbalance). Setup bars need >= 20 previous bars; they may lie before S.',
      'C16 needs bar t-1 (V_t > V_{t-1}); C13 uses bars t-2, t-1, t by index.',
      'CVD for 1h = CVD of the last 15m component (checked equal to 1h cumulative delta).',
      'Day profile for C12 on 1h = profile of 15m bars before the hour start (the same Pp as the 15m bar opening at that hour).',
      'random.share_random_ge_real_research = share of 100 reps whose mean net_015 over the research random trades >= the real research mean (holdout analogue also given).',
      'ETH part label in trades CSV = "full" (whole period S..E, no split).',
    ],
    runtime_s: (Date.now() - t0) / 1000,
  };

  fs.writeFileSync(path.join(OUT, 'results_B.json'), JSON.stringify({ summary, variants: records }, null, 1));
  fs.writeFileSync(path.join(OUT, 'trades_B.csv.gz'), zlib.gzipSync(csv.join('\n') + '\n'));
  fs.writeFileSync(path.join(OUT, 'signals_B_btc15_last120d.csv'), sigCsv.join('\n') + '\n');
  log('done. BH k =', kStar, 'strict passes', summary.n_pass_strict, 'lenient', summary.n_pass_lenient, 'sanity', JSON.stringify(sanity));
}

main();
