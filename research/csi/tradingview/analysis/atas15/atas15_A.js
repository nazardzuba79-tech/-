'use strict';
// Implementer A: PREREGISTRATION_ATAS_TOP15.md, literal implementation.
// Node v24, no npm packages. One bar-loop engine shared by all 55 variants.
const fs = require('fs');
const zlib = require('zlib');

const ROOT = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview';
const BIG = ROOT + '/exports/big';
const OUT = ROOT + '/analysis/atas15';

const M5 = 300000, M15 = 900000, M30 = 1800000, H1 = 3600000, H4 = 14400000, DAY = 86400000;
const TFDUR = { '5m': M5, '15m': M15, '30m': M30, '1h': H1, '4h': H4, '1d': DAY };
const T = s => Date.parse(s);
const log = (...a) => process.stderr.write(a.join(' ') + '\n');

const AMBIGUITIES = [];
const amb = s => AMBIGUITIES.push(s);

// ---------------------------------------------------------------- data loading
function readText(f) {
  const b = fs.readFileSync(f);
  return (f.endsWith('.gz') ? zlib.gunzipSync(b) : b).toString('utf8');
}

function loadBars(file, baseDur) {
  const lines = readText(file).split(/\r?\n/);
  const rows = [];
  let unsorted = false, last = -Infinity, misaligned = 0;
  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i];
    if (!ln) continue;
    const p = ln.split(',');
    const ms = Number(p[0]);
    if (!Number.isFinite(ms)) continue;
    if (ms < last) unsorted = true;
    last = ms;
    if (ms % baseDur !== 0) misaligned++;
    rows.push([ms, Number(p[1]), Number(p[2]), Number(p[3]), Number(p[4]),
      Math.round(Number(p[5]) * 1000), Math.round(Number(p[6]) * 1000)]);
  }
  if (unsorted) rows.sort((a, b) => a[0] - b[0]); // stable: first row of a duplicated ms stays first
  const ded = [];
  let dups = 0;
  for (const r of rows) {
    if (ded.length && ded[ded.length - 1][0] === r[0]) { dups++; continue; }
    ded.push(r);
  }
  const n = ded.length;
  const S = { dur: baseDur, n, to: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n),
    l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), tb: new Float64Array(n), d: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    const r = ded[i];
    S.to[i] = r[0]; S.o[i] = r[1]; S.h[i] = r[2]; S.l[i] = r[3]; S.c[i] = r[4]; S.v[i] = r[5]; S.tb[i] = r[6];
    S.d[i] = 2 * r[6] - r[5];
  }
  log('loaded', file.split('/').pop(), 'rows', n, 'dups', dups, 'unsorted', unsorted, 'misaligned', misaligned);
  return S;
}

function aggregate(B, dur) {
  const need = dur / B.dur;
  if (need === 1) return Object.assign({}, B, { dur });
  const acc = { to: [], o: [], h: [], l: [], c: [], v: [], tb: [] };
  let i = 0;
  const n = B.n;
  while (i < n) {
    const g = Math.floor(B.to[i] / dur) * dur;
    let j = i;
    while (j < n && Math.floor(B.to[j] / dur) * dur === g) j++;
    if (j - i === need) {
      let h = -Infinity, l = Infinity, v = 0, tb = 0;
      for (let q = i; q < j; q++) {
        if (B.h[q] > h) h = B.h[q];
        if (B.l[q] < l) l = B.l[q];
        v += B.v[q]; tb += B.tb[q];
      }
      acc.to.push(g); acc.o.push(B.o[i]); acc.h.push(h); acc.l.push(l); acc.c.push(B.c[j - 1]); acc.v.push(v); acc.tb.push(tb);
    }
    i = j;
  }
  const m = acc.to.length;
  const S = { dur, n: m };
  for (const k of ['to', 'o', 'h', 'l', 'c', 'v', 'tb']) S[k] = Float64Array.from(acc[k]);
  S.d = new Float64Array(m);
  for (let k = 0; k < m; k++) S.d[k] = 2 * S.tb[k] - S.v[k];
  return S;
}

function loadOI(file) {
  const lines = readText(file).split(/\r?\n/);
  const mp = new Map();
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(',');
    if (p.length < 2 || p[1] === '' || p[1] === undefined) continue;
    const ms = Number(p[0]), v = Number(p[1]);
    if (!Number.isFinite(ms) || !Number.isFinite(v)) continue;
    if (!mp.has(ms)) mp.set(ms, v);
  }
  return mp;
}

function loadFunding(file) {
  const lines = readText(file).split(/\r?\n/);
  const arr = [];
  for (let i = 1; i < lines.length; i++) {
    const p = lines[i].split(',');
    if (p.length < 2) continue;
    const ms = Number(p[0]), r = Number(p[1]);
    if (!Number.isFinite(ms) || !Number.isFinite(r)) continue;
    arr.push([Math.round(ms / 60000) * 60000, r]);
  }
  arr.sort((a, b) => a[0] - b[0]);
  const ts = Float64Array.from(arr.map(x => x[0]));
  const pre = new Float64Array(arr.length + 1);
  for (let i = 0; i < arr.length; i++) pre[i + 1] = pre[i] + arr[i][1];
  // first index with ts > x
  const ub = x => { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] <= x) lo = m + 1; else hi = m; } return lo; };
  // first index with ts >= x
  const lb = x => { let lo = 0, hi = ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ts[m] < x) lo = m + 1; else hi = m; } return lo; };
  // sum of rates strictly between a and b
  return (a, b) => { const i = ub(a), j = lb(b); return j > i ? pre[j] - pre[i] : 0; };
}

// ---------------------------------------------------------------- indicators
function smaW(x, n) {
  const N = x.length, out = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const s0 = Math.max(0, k - n + 1);
    let s = 0;
    for (let i = s0; i <= k; i++) s += x[i];
    out[k] = s / (k - s0 + 1);
  }
  return out;
}
function stdPopW(x, n, mean) {
  const N = x.length, out = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const s0 = Math.max(0, k - n + 1);
    let ss = 0;
    for (let i = s0; i <= k; i++) { const d = x[i] - mean[k]; ss += d * d; }
    out[k] = Math.sqrt(ss / (k - s0 + 1));
  }
  return out;
}
function hhW(h, n) { const N = h.length, out = new Float64Array(N); for (let k = 0; k < N; k++) { let m = -Infinity; for (let i = Math.max(0, k - n + 1); i <= k; i++) if (h[i] > m) m = h[i]; out[k] = m; } return out; }
function llW(l, n) { const N = l.length, out = new Float64Array(N); for (let k = 0; k < N; k++) { let m = Infinity; for (let i = Math.max(0, k - n + 1); i <= k; i++) if (l[i] < m) m = l[i]; out[k] = m; } return out; }
function linregW(x, n) {
  const N = x.length, out = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const s0 = Math.max(0, k - n + 1), M = k - s0 + 1;
    let su = 0, sx = 0, sux = 0, suu = 0;
    for (let i = s0, u = 0; i <= k; i++, u++) { su += u; sx += x[i]; sux += u * x[i]; suu += u * u; }
    const den = M * suu - su * su;
    const b = den === 0 ? 0 : (M * sux - su * sx) / den;
    const a = (sx - b * su) / M;
    out[k] = a + b * (M - 1);
  }
  return out;
}
function atr14(S) {
  const N = S.n, out = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    let tr;
    if (k === 0) tr = S.h[k] - S.l[k];
    else tr = Math.max(S.h[k] - S.l[k], Math.abs(S.h[k] - S.c[k - 1]), Math.abs(S.l[k] - S.c[k - 1]));
    const L = Math.min(k + 1, 14);
    out[k] = k === 0 ? tr : ((L - 1) * out[k - 1] + tr) / L;
  }
  return out;
}
function rsi(c, n) {
  const N = c.length, out = new Float64Array(N);
  let g = 0, ls = 0;
  for (let k = 0; k < N; k++) {
    if (k >= 1) {
      const diff = c[k] - c[k - 1];
      const gain = Math.max(diff, 0), loss = Math.max(-diff, 0);
      g = (g * (n - 1) + gain) / n;
      ls = (ls * (n - 1) + loss) / n;
    }
    out[k] = ls === 0 ? 100 : 100 - 100 / (1 + g / ls);
  }
  return out;
}
function cci(S, n) {
  const N = S.n, tp = new Float64Array(N), out = new Float64Array(N);
  for (let k = 0; k < N; k++) tp[k] = (S.h[k] + S.l[k] + S.c[k]) / 3;
  const m = smaW(tp, n);
  for (let k = 0; k < N; k++) {
    const s0 = Math.max(0, k - n + 1);
    let sa = 0;
    for (let i = s0; i <= k; i++) sa += Math.abs(tp[i] - m[k]);
    const md = sa / (k - s0 + 1);
    out[k] = (md === 0 || tp[k] === m[k]) ? 0 : (tp[k] - m[k]) / (0.015 * md);
  }
  return out;
}
function squeeze(S) {
  const N = S.n;
  const basis = smaW(S.c, 20), dev = stdPopW(S.c, 20, basis);
  const rng = new Float64Array(N);
  for (let k = 0; k < N; k++) rng[k] = S.h[k] - S.l[k];
  const rma = smaW(rng, 20);
  const hh = hhW(S.h, 20), ll = llW(S.l, 20);
  const state = new Int8Array(N); // 1 on (black), -1 off (grey), 0 none
  const x = new Float64Array(N);
  for (let k = 0; k < N; k++) {
    const upperBB = basis[k] + 2 * dev[k], lowerBB = basis[k] - 2 * dev[k];
    const upperKC = basis[k] + 1.5 * rma[k], lowerKC = basis[k] - 1.5 * rma[k];
    if (lowerBB > lowerKC && upperBB < upperKC) state[k] = 1;
    else if (lowerBB < lowerKC && upperBB > upperKC) state[k] = -1;
    x[k] = S.c[k] - ((hh[k] + ll[k]) / 2 + basis[k]) / 2;
  }
  return { state, val: linregW(x, 20) };
}
function tdSeq(c) {
  const N = c.length, U = new Int32Array(N), D = new Int32Array(N);
  for (let k = 4; k < N; k++) {
    U[k] = c[k] > c[k - 4] ? U[k - 1] + 1 : 0;
    D[k] = c[k] < c[k - 4] ? D[k - 1] + 1 : 0;
  }
  return { U, D };
}
function oiForSeries(S, mp) {
  const out = new Float64Array(S.n);
  for (let k = 0; k < S.n; k++) {
    const tc = S.to[k] + S.dur;
    let v = mp.get(tc);
    if (v === undefined) v = mp.get(tc - M5);
    if (v === undefined) v = mp.get(tc - 2 * M5);
    out[k] = v === undefined ? NaN : v;
  }
  return out;
}
function swingFlags(arr, high) {
  const N = arr.length, f = new Uint8Array(N);
  for (let j = 2; j + 2 < N; j++) {
    const a = arr[j];
    if (Number.isNaN(a) || Number.isNaN(arr[j - 1]) || Number.isNaN(arr[j + 1]) || Number.isNaN(arr[j - 2]) || Number.isNaN(arr[j + 2])) continue;
    if (high) { if (a > arr[j - 1] && a > arr[j + 1] && a > arr[j - 2] && a > arr[j + 2]) f[j] = 1; }
    else { if (a < arr[j - 1] && a < arr[j + 1] && a < arr[j - 2] && a < arr[j + 2]) f[j] = 1; }
  }
  return f;
}
function lastAtOrBefore(flags) {
  const N = flags.length, out = new Int32Array(N);
  let last = -1;
  for (let j = 0; j < N; j++) { if (flags[j]) last = j; out[j] = last; }
  return out;
}

// ---------------------------------------------------------------- asset context
function makeAsset(name, base, baseKind, oiMap, fund, tick) {
  const A = { name, base, baseKind, oiMap, fund, tick, series: {}, ind: {} };
  const baseDur = base.dur;
  A.S = tf => {
    if (!A.series[tf]) {
      const dur = TFDUR[tf];
      if (dur < baseDur) return null;
      A.series[tf] = aggregate(base, dur);
    }
    return A.series[tf];
  };
  A.I = (tf, name, fn) => {
    const key = tf + ':' + name;
    if (!(key in A.ind)) A.ind[key] = fn(A.S(tf));
    return A.ind[key];
  };
  // day stats from base bars (5m for BTC, 15m for ETH/SOL)
  const perDay = baseKind === '5m' ? 288 : 96;
  const days = new Map();
  for (let i = 0; i < base.n; i++) {
    const d = Math.floor(base.to[i] / DAY);
    let s = days.get(d);
    if (!s) { s = { first: i, last: i, count: 0, high: -Infinity, low: Infinity }; days.set(d, s); }
    s.last = i; s.count++;
    if (base.h[i] > s.high) s.high = base.h[i];
    if (base.l[i] < s.low) s.low = base.l[i];
  }
  for (const s of days.values()) { s.complete = s.count === perDay; s.closeLast = base.c[s.last]; }
  A.days = days;
  A.profile = d => {
    const s = days.get(d);
    if (!s || !s.complete) return null;
    if (s.prof !== undefined) return s.prof;
    const closeX = s.closeLast;
    const w = closeX * 0.001;
    const bins = new Map();
    let bmin = Infinity, bmax = -Infinity, total = 0;
    for (let i = s.first; i <= s.last; i++) {
      const TP = (base.h[i] + base.l[i] + base.c[i]) / 3;
      const b = Math.floor(TP / w);
      bins.set(b, (bins.get(b) || 0) + base.v[i]);
      if (b < bmin) bmin = b;
      if (b > bmax) bmax = b;
      total += base.v[i];
    }
    const vol = b => bins.get(b) || 0;
    const mid = (s.high + s.low) / 2;
    let poc = bmin, pv = -1, pdist = Infinity;
    for (let b = bmin; b <= bmax; b++) {
      const v = vol(b), dist = Math.abs((b + 0.5) * w - mid);
      if (v > pv || (v === pv && dist < pdist)) { poc = b; pv = v; pdist = dist; }
      // tie with equal distance: keep lower (earlier) bin
    }
    let lo = poc, hi = poc, zone = vol(poc);
    while (10 * zone < 7 * total) {
      const upA = hi < bmax, dnA = lo > bmin;
      if (!upA && !dnA) break;
      const addUp = () => { for (let q = 0; q < 2 && hi < bmax; q++) { hi++; zone += vol(hi); } };
      const addDn = () => { for (let q = 0; q < 2 && lo > bmin; q++) { lo--; zone += vol(lo); } };
      if (!upA) addDn();
      else if (!dnA) addUp();
      else {
        const upS = vol(hi + 1) + (hi + 2 <= bmax ? vol(hi + 2) : 0);
        const dnS = vol(lo - 1) + (lo - 2 >= bmin ? vol(lo - 2) : 0);
        if (upS >= dnS) addUp(); else addDn();
      }
    }
    s.prof = { w, poc: (poc + 0.5) * w, val: lo * w, vah: (hi + 1) * w, pocBin: poc, lo, hi };
    return s.prof;
  };
  return A;
}

// per-series day index helpers
function dayIndex(S) {
  if (S._days) return S._days;
  const m = new Map();
  for (let k = 0; k < S.n; k++) {
    const d = Math.floor(S.to[k] / DAY);
    let e = m.get(d);
    if (!e) { e = { first: k, last: k, count: 0, startPresent: S.to[k] === d * DAY }; m.set(d, e); }
    e.last = k; e.count++;
  }
  S._days = m;
  return m;
}

// ---------------------------------------------------------------- variant list (section 9)
const VARIANTS = [];
(function build() {
  const add = (id, pat, dir, tf, extra) => VARIANTS.push(Object.assign({ num: VARIANTS.length + 1, id, pat, dir, tf, fam: 'A' }, extra || {}));
  for (const tf of ['1h', '4h']) { add(`P01_long_${tf}`, 'P01', 1, tf); add(`P01_short_${tf}`, 'P01', -1, tf); }
  for (const src of ['OI', 'RSI']) for (const tf of ['1h', '4h']) for (const kind of ['EXH', 'ABS']) for (const d of [1, -1])
    add(`P02_${src}_${kind}_${d > 0 ? 'long' : 'short'}_${tf}`, 'P02', d, tf, { src, kind, fam: src === 'OI' ? 'B' : 'A' });
  add('P03_long_30m', 'P03', 1, '30m'); add('P03_short_30m', 'P03', -1, '30m');
  add('P04_long_15m', 'P04', 1, '15m'); add('P04_short_15m', 'P04', -1, '15m');
  add('P05_short_1d', 'P05', -1, '1d');
  add('P06_long_30m', 'P06', 1, '30m'); add('P06_short_30m', 'P06', -1, '30m');
  add('P07_long_30m', 'P07', 1, '30m'); add('P07_short_30m', 'P07', -1, '30m');
  add('P08_long_1d', 'P08', 1, '1d'); add('P08_short_1d', 'P08', -1, '1d');
  for (const P of ['P09', 'P10']) for (const tf of ['1h', '4h']) { add(`${P}_long_${tf}`, P, 1, tf); add(`${P}_short_${tf}`, P, -1, tf); }
  add('P11_long_1d', 'P11', 1, '1d');
  add('P12_CCI14_long_1d', 'P12', 1, '1d', { cci: 14 }); add('P12_CCI14_short_1d', 'P12', -1, '1d', { cci: 14 });
  add('P12_CCI2_long_1d', 'P12', 1, '1d', { cci: 2 }); add('P12_CCI2_short_1d', 'P12', -1, '1d', { cci: 2 });
  add('P13_long_1h', 'P13', 1, '1h');
  for (const cnt of [9, 13]) for (const tf of ['1h', '4h']) { add(`P14_${cnt}_long_${tf}`, 'P14', 1, tf, { cnt }); add(`P14_${cnt}_short_${tf}`, 'P14', -1, tf, { cnt }); }
  add('P15_long_5m', 'P15', 1, '5m'); add('P15_short_5m', 'P15', -1, '5m');
})();
const PATNAME = { P01: 'Delta Turnaround', P02: 'ATAS Divergence (OI/RSI)', P03: 'Previous-day POC test', P04: 'Squeeze Momentum breakout',
  P05: 'Shooting star', P06: 'Liquidity grab of previous-day low/high', P07: 'Dalton 80% rule', P08: 'Key reversal bar',
  P09: 'Three-bar pullback', P10: 'NR7', P11: 'Colby RSI(5)', P12: 'Colby CCI', P13: 'BTC H1 sell-side sweep', P14: 'TD Sequential (ATAS)', P15: 'Crabel EE2' };

// ---------------------------------------------------------------- rule builders
// signal(t) returns null or a sig object:
// { dir, entry: {type:'market'} | {type:'order', from, to, perBar(k)->{kind:'stop'|'limit', side, price}|null},
//   deferPeriod, slFn(e)->number|null, ownStop, tpFn(e,sl)->number|null, atasTarget, timeLimit, dayEnd, indExit, randKind }
function buildRule(v, A) {
  const S = A.S(v.tf);
  if (!S) return null;
  const { o, h, l, c, d } = S;
  const dir = v.dir, tick = A.tick, N = S.n;
  const atr = A.I(v.tf, 'atr14', atr14);
  const defExit = t => ({ slFn: e => e - dir * atr[t], tpFn: e => e + dir * 1.5 * atr[t], ownStop: false, timeLimit: 24 });
  const rTarget = mult => (e, sl) => e + mult * (e - sl);
  const market = { type: 'market' };
  const bull = k => c[k] > o[k], bear = k => c[k] < o[k];
  const R = { exitCond: null };

  switch (v.pat) {
    case 'P01':
      R.signal = t => {
        if (t < 2) return null;
        if (dir > 0) { if (bear(t - 2) && bear(t - 1) && bull(t) && l[t] <= l[t - 1] && d[t] > 0) return Object.assign({ entry: market }, defExit(t)); }
        else { if (bull(t - 2) && bull(t - 1) && bear(t) && h[t] >= h[t - 1] && d[t] < 0) return Object.assign({ entry: market }, defExit(t)); }
        return null;
      };
      break;
    case 'P02': {
      const high = dir < 0; // shorts from swing highs, longs from swing lows
      const P = high ? h : l;
      const isP = A.I(v.tf, high ? 'swH' : 'swL', SS => swingFlags(high ? SS.h : SS.l, high));
      const lastP = A.I(v.tf, high ? 'lastSwH' : 'lastSwL', () => lastAtOrBefore(isP));
      let I, thr;
      if (v.src === 'OI') { I = A.I(v.tf, 'oi', SS => oiForSeries(SS, A.oiMap)); thr = 500; }
      else { I = A.I(v.tf, 'rsi14', SS => rsi(SS.c, 14)); thr = 5; }
      const isS = A.I(v.tf, v.src + (high ? 'swH' : 'swL'), () => swingFlags(I, high));
      R.signal = t => {
        const j2 = t - 2;
        if (j2 < 2 || !isP[j2] || j2 - 5 < 0) return null;
        const j1 = lastP[j2 - 5];
        if (j1 < 0 || j2 - j1 > 500) return null;
        let k2 = -1;
        for (const q of [j2, j2 - 1, j2 - 2]) if (q >= 0 && isS[q]) { k2 = q; break; }
        let k1 = -1;
        for (const q of [j1, j1 - 1, j1 + 1, j1 - 2, j1 + 2]) if (q >= 0 && q < N && isS[q]) { k1 = q; break; }
        if (k1 < 0 || k2 < 0 || !(k1 < k2)) return null;
        if (!(Math.abs(P[j2] - P[j1]) >= 2 * tick)) return null;
        if (!(Math.abs(I[k2] - I[k1]) >= thr)) return null;
        let ok = false;
        if (high) ok = v.kind === 'EXH' ? (h[j2] > h[j1] && I[k2] <= I[k1]) : (h[j2] <= h[j1] && I[k2] > I[k1]);
        else ok = v.kind === 'EXH' ? (l[j2] < l[j1] && I[k2] >= I[k1]) : (l[j2] >= l[j1] && I[k2] < I[k1]);
        return ok ? Object.assign({ entry: market }, defExit(t)) : null;
      };
      break;
    }
    case 'P03': {
      const DI = dayIndex(S);
      R.signal = t => {
        const day = Math.floor(S.to[t] / DAY);
        if (S.to[t] !== day * DAY) return null; // only at close of the 00:00 bar of day D
        const e = DI.get(day);
        if (!e || e.count !== 48 || e.first !== t || e.last !== t + 47) return null;
        const pf = A.profile(day - 1);
        if (!pf) return null;
        const POC = pf.poc;
        const sl = dir > 0 ? pf.val - tick : pf.vah + tick;
        return {
          entry: { type: 'order', from: t + 1, to: t + 47, perBar: k => {
            const cp = c[k - 1];
            if (dir > 0 && cp > POC) return { kind: 'limit', side: 1, price: POC };
            if (dir < 0 && cp < POC) return { kind: 'limit', side: -1, price: POC };
            return null;
          } },
          deferPeriod: true, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: null, dayEnd: t + 47, randKind: 'dayend'
        };
      };
      break;
    }
    case 'P04': {
      const sq = A.I(v.tf, 'squeeze', squeeze);
      const { state, val } = sq;
      const prevState = A.I(v.tf, 'sqzPrev', () => { const p = new Int8Array(N); let last = 0; for (let k = 0; k < N; k++) { p[k] = last; if (state[k] !== 0) last = state[k]; } return p; });
      R.signal = t => {
        if (state[t] !== -1 || prevState[t] !== 1) return null;
        if (dir > 0 ? !(val[t] > 0) : !(val[t] < 0)) return null;
        return { entry: market, slFn: e => e - dir * atr[t], ownStop: false, tpFn: () => null, timeLimit: 24, indExit: true };
      };
      R.exitCond = k => (k >= 1) && (dir > 0 ? val[k] <= val[k - 1] : val[k] >= val[k - 1]);
      break;
    }
    case 'P05':
      R.signal = t => {
        const s = t - 1;
        if (s - 20 < 0) return null;
        const Rs = h[s] - l[s];
        if (!(Rs > 0)) return null;
        const B = Math.abs(c[s] - o[s]);
        const U = h[s] - Math.max(o[s], c[s]);
        if (!(U >= 2 * B)) return null;
        if (!(Math.max(o[s], c[s]) <= l[s] + Rs / 3)) return null;
        if (!(c[s] > c[s - 20])) return null;
        if (!(c[t] < Math.min(o[s], c[s]))) return null;
        const sl = h[s] + tick;
        return { entry: market, slFn: () => sl, ownStop: true, tpFn: rTarget(2), timeLimit: 24 };
      };
      break;
    case 'P06': {
      const DI = dayIndex(S);
      const firstBreak = new Map();
      for (const [day, e] of DI) {
        const st = A.days.get(day - 1);
        if (!st || !st.complete) continue;
        let fb = -1;
        for (let k = e.first; k <= e.last; k++) {
          if (dir > 0 ? l[k] < st.low : h[k] > st.high) { fb = k; break; }
        }
        if (fb >= 0) firstBreak.set(day, { k: fb, lvl: dir > 0 ? st.low : st.high });
      }
      R.signal = t => {
        const fb = firstBreak.get(Math.floor(S.to[t] / DAY));
        if (!fb || fb.k !== t) return null;
        if (dir > 0 ? !(c[t] > fb.lvl) : !(c[t] < fb.lvl)) return null;
        const sl = dir > 0 ? l[t] - tick : h[t] + tick;
        return { entry: market, slFn: () => sl, ownStop: true, tpFn: rTarget(2), timeLimit: 24 };
      };
      break;
    }
    case 'P07': {
      const DI = dayIndex(S);
      const plan = new Map();
      for (const [day, e] of DI) {
        if (!e.startPresent) continue;
        const pf = A.profile(day - 1);
        if (!pf) continue;
        const OD = o[e.first];
        if (dir > 0 ? !(OD < pf.val) : !(OD > pf.vah)) continue;
        let sig = -1;
        for (let k = e.first + 1; k <= e.last; k++) {
          if (pf.val <= c[k - 1] && c[k - 1] <= pf.vah && pf.val <= c[k] && c[k] <= pf.vah) { sig = k; break; }
        }
        if (sig >= 0) plan.set(day, { k: sig, pf, last: e.last });
      }
      R.signal = t => {
        const day = Math.floor(S.to[t] / DAY);
        const p = plan.get(day);
        if (!p || p.k !== t) return null;
        if (t + 1 >= N || Math.floor(S.to[t + 1] / DAY) !== day) return null;
        return { entry: market, slFn: e => e - dir * atr[t], ownStop: false, tpFn: () => null,
          atasTarget: dir > 0 ? p.pf.vah : p.pf.val, timeLimit: null, dayEnd: p.last, randKind: 'dayend' };
      };
      break;
    }
    case 'P08':
      R.signal = t => {
        if (t < 1) return null;
        if (dir > 0) {
          if (!(l[t] < l[t - 1] && c[t] > h[t - 1])) return null;
          const sl = l[t] - tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: 1, price: h[t] + tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        } else {
          if (!(h[t] > h[t - 1] && c[t] < l[t - 1])) return null;
          const sl = h[t] + tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: -1, price: l[t] - tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        }
      };
      break;
    case 'P09': {
      const sma50 = A.I(v.tf, 'sma50', SS => smaW(SS.c, 50));
      R.signal = t => {
        if (t < 3) return null;
        if (dir > 0) {
          if (!(c[t] > sma50[t] && bear(t - 3) && bear(t - 2) && bear(t - 1) && bull(t))) return null;
          const sl = Math.min(l[t - 3], l[t - 2], l[t - 1], l[t]) - tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: 1, price: h[t] + tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        } else {
          if (!(c[t] < sma50[t] && bull(t - 3) && bull(t - 2) && bull(t - 1) && bear(t))) return null;
          const sl = Math.max(h[t - 3], h[t - 2], h[t - 1], h[t]) + tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: -1, price: l[t] - tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        }
      };
      break;
    }
    case 'P10': {
      const sma50 = A.I(v.tf, 'sma50', SS => smaW(SS.c, 50));
      R.signal = t => {
        if (t < 6) return null;
        const r = h[t] - l[t];
        let mn = Infinity;
        for (let i = 1; i <= 6; i++) mn = Math.min(mn, h[t - i] - l[t - i]);
        if (!(r < mn)) return null;
        if (dir > 0) {
          if (!(c[t] > sma50[t])) return null;
          const sl = l[t] - tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: 1, price: h[t] + tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        } else {
          if (!(c[t] < sma50[t])) return null;
          const sl = h[t] + tick;
          return { entry: { type: 'order', from: t + 1, to: t + 1, perBar: () => ({ kind: 'stop', side: -1, price: l[t] - tick }) }, slFn: () => sl, ownStop: true, tpFn: rTarget(1.5), timeLimit: 24 };
        }
      };
      break;
    }
    case 'P11': {
      const r5 = A.I(v.tf, 'rsi5', SS => rsi(SS.c, 5));
      R.signal = t => (r5[t] < 30 ? { entry: market, slFn: () => null, ownStop: false, tpFn: () => null, timeLimit: null, indExit: true, randKind: 'duration' } : null);
      R.exitCond = k => r5[k] > 70;
      break;
    }
    case 'P12': {
      const n = v.cci;
      const cc = A.I(v.tf, 'cci' + n, SS => cci(SS, n));
      const lv = n === 14 ? 100 : 0;
      const ex = { slFn: () => null, ownStop: false, tpFn: () => null, timeLimit: null, indExit: true, randKind: 'duration' };
      if (dir > 0) {
        R.signal = t => (t >= 1 && cc[t - 1] <= lv && cc[t] > lv ? Object.assign({ entry: market }, ex) : null);
        R.exitCond = k => cc[k] < lv;
      } else {
        R.signal = t => (t >= 1 && cc[t - 1] >= -lv && cc[t] < -lv ? Object.assign({ entry: market }, ex) : null);
        R.exitCond = k => cc[k] > -lv;
      }
      break;
    }
    case 'P13': {
      const swL = A.I(v.tf, 'swL', SS => swingFlags(SS.l, false));
      R.signal = t => {
        const s = t - 2;
        if (s - 3 < 2) return null;
        let mn = Math.min(l[s - 1], l[s - 2]);
        let ref = -Infinity, found = false;
        for (let j = s - 3; j >= Math.max(2, s - 50); j--) {
          if (swL[j] && mn >= l[j] && l[s] < l[j]) { found = true; if (l[j] > ref) ref = l[j]; }
          mn = Math.min(mn, l[j]);
        }
        if (!found) return null;
        if (!(c[s] > ref && c[s + 1] > ref && c[s + 2] > ref)) return null;
        return Object.assign({ entry: market }, defExit(t));
      };
      break;
    }
    case 'P14': {
      const td = A.I(v.tf, 'td', SS => tdSeq(SS.c));
      const arr = dir > 0 ? td.D : td.U;
      R.signal = t => (arr[t] === v.cnt ? Object.assign({ entry: market }, defExit(t)) : null);
      break;
    }
    case 'P15': {
      const DI = dayIndex(S);
      R.signal = t => {
        const day = Math.floor(S.to[t] / DAY);
        if (S.to[t] !== day * DAY) return null;
        const Rf = h[t] - l[t];
        if (!(Rf > 0)) return null;
        if (dir > 0) { if (!(o[t] <= l[t] + 0.25 * Rf && c[t] >= h[t] - 0.25 * Rf)) return null; }
        else { if (!(o[t] >= h[t] - 0.25 * Rf && c[t] <= l[t] + 0.25 * Rf)) return null; }
        let sum = 0;
        for (let q = 1; q <= 10; q++) {
          const e = DI.get(day - q);
          if (!e || !e.startPresent) return null;
          sum += S.v[e.first];
        }
        if (!(10 * S.v[t] > sum)) return null;
        const e0 = DI.get(day);
        const price = dir > 0 ? h[t] + tick : l[t] - tick;
        return Object.assign({ entry: { type: 'order', from: t + 1, to: e0.last, perBar: () => ({ kind: 'stop', side: dir, price }) } }, defExit(t));
      };
      break;
    }
    default: throw new Error('unknown pattern ' + v.pat);
  }
  return { S, R };
}

// ---------------------------------------------------------------- the single bar-loop engine
function runEngine(v, A, period) {
  const built = buildRule(v, A);
  if (!built) return null;
  const { S, R } = built;
  const N = S.n, dur = S.dur, dir = v.dir;
  const trades = [];
  let pos = null, pend = null;
  const inPeriod = tc => tc >= period.start && tc < period.end;

  const exit = (k, price, time, reason, lastBar) => {
    const gross = dir * (price / pos.entry - 1);
    const fund = dir * A.fund(pos.entryTime, time);
    const tr = {
      id: v.id, asset: A.name, part: period.split == null ? 'confirm' : (pos.stc < period.split ? 'research' : 'holdout'),
      side: dir > 0 ? 'long' : 'short', signal_t_close: pos.stc, entry_time: pos.entryTime, entry_price: pos.entry,
      exit_time: time, exit_price: price, exit_reason: reason, sl: pos.sl, tp: pos.tp, gross, fund,
      net_015: gross - fund - 2 * 0.0015, net_005: gross - fund - 2 * 0.0005, net_0: gross - fund - 0,
      forced_end: reason === 'forced_end' ? 1 : 0,
      // internal
      _sidx: pos.sidx, _eidx: pos.entryIdx, _lastBar: lastBar, _timeLimit: pos.timeLimit, _dayEnd: pos.dayEnd, _randKind: pos.randKind,
    };
    trades.push(tr);
    pos = null;
  };

  const tryOpen = (sig, k, price, isPending, sidx, stc) => {
    const sl = sig.slFn(price);
    if (sig.ownStop) { const Rk = dir > 0 ? price - sl : sl - price; if (!(Rk > 0)) return false; }
    let tp = sig.tpFn ? sig.tpFn(price, sl) : null;
    if (sig.atasTarget != null) { tp = sig.atasTarget; if (dir > 0 ? !(tp > price) : !(tp < price)) return false; }
    pos = { entryIdx: k, entry: price, entryTime: S.to[k], sl: sl == null ? null : sl, tp: tp == null ? null : tp, isPending,
      timeEnd: sig.timeLimit ? k + sig.timeLimit - 1 : null, timeLimit: sig.timeLimit || null, dayEnd: sig.dayEnd == null ? null : sig.dayEnd,
      indExit: !!sig.indExit, sidx, stc, exitAtOpen: false,
      randKind: sig.randKind || (sig.timeLimit ? 'time' : 'duration') };
    return true;
  };

  for (let k = 0; k < N; k++) {
    // (a) pending entry
    if (pend) {
      if (pend.type === 'market') {
        if (k === pend.bar) { const sig = pend.sig; pend = null; tryOpen(sig, k, S.o[k], false, sig._sidx, sig._stc); }
      } else if (k >= pend.from && k <= pend.to) {
        const od = pend.sig.entry.perBar(k);
        if (od) {
          let filled = false, price = NaN;
          if (od.kind === 'stop') {
            if (od.side > 0) { if (S.h[k] >= od.price) { filled = true; price = Math.max(S.o[k], od.price); } }
            else if (S.l[k] <= od.price) { filled = true; price = Math.min(S.o[k], od.price); }
          } else {
            if (od.side > 0) { if (S.l[k] <= od.price) { filled = true; price = Math.min(S.o[k], od.price); } }
            else if (S.h[k] >= od.price) { filled = true; price = Math.max(S.o[k], od.price); }
          }
          if (filled) {
            const sig = pend.sig; pend = null;
            if (sig.deferPeriod) { const stc = S.to[k]; if (inPeriod(stc)) tryOpen(sig, k, price, true, k - 1, stc); }
            else tryOpen(sig, k, price, true, sig._sidx, sig._stc);
          }
        }
      }
    }
    // (b) position exits, order of section 2.5
    if (pos) {
      if (pos.exitAtOpen) {
        exit(k, S.o[k], S.to[k], 'indicator', k - 1);
      } else {
        const first = k === pos.entryIdx && pos.isPending;
        const o = S.o[k], h = S.h[k], l = S.l[k];
        let px = null, why = null;
        if (dir > 0) {
          if (pos.sl != null && l <= pos.sl) { px = first ? pos.sl : Math.min(o, pos.sl); why = 'sl'; }
          else if (pos.tp != null && h >= pos.tp) { px = first ? pos.tp : Math.max(o, pos.tp); why = 'tp'; }
        } else {
          if (pos.sl != null && h >= pos.sl) { px = first ? pos.sl : Math.max(o, pos.sl); why = 'sl'; }
          else if (pos.tp != null && l <= pos.tp) { px = first ? pos.tp : Math.min(o, pos.tp); why = 'tp'; }
        }
        if (why) exit(k, px, S.to[k] + dur, why, k);
        else if (pos.timeEnd === k) exit(k, S.c[k], S.to[k] + dur, 'time', k);
        else if (pos.dayEnd === k) exit(k, S.c[k], S.to[k] + dur, 'day_end', k);
      }
      if (pos && pos.indExit && k >= pos.entryIdx && R.exitCond(k)) pos.exitAtOpen = true;
      if (pos && k === N - 1) exit(k, S.c[k], S.to[k] + dur, 'forced_end', k);
    }
    // (c) expire pending order whose last bar is k
    if (pend && pend.type !== 'market' && k >= pend.to) pend = null;
    // (d) new signal at close of k
    if (!pos && !pend) {
      const sig = R.signal(k);
      if (sig) {
        sig._sidx = k; sig._stc = S.to[k] + dur;
        if (sig.deferPeriod || inPeriod(sig._stc)) {
          const contig = k + 1 < N && S.to[k + 1] === S.to[k] + dur;
          if (sig.entry.type === 'market') { if (contig) pend = { type: 'market', bar: k + 1, sig }; }
          else if (contig) pend = { type: 'order', from: sig.entry.from, to: Math.min(sig.entry.to, N - 1), sig };
        }
      }
    }
  }
  return { S, trades };
}

// ---------------------------------------------------------------- statistics
function lgamma(x) {
  const g = 7, cf = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = cf[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += cf[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
function betacf(a, b, x) {
  const MAXIT = 1000, EPS = 1e-15, FPMIN = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
// one-sided p, H1: mean > 0
function pOneSided(t, df) {
  const x = df / (df + t * t);
  const tail = 0.5 * ibeta(df / 2, 0.5, x); // P(T > |t|)
  return t > 0 ? tail : 1 - tail;
}
function stats(xs) {
  const n = xs.length;
  if (n === 0) return { n: 0, mean: null, sd: null, t: null, p: 1, win: null };
  let s = 0;
  for (const x of xs) s += x;
  const mean = s / n;
  let win = 0;
  for (const x of xs) if (x > 0) win++;
  if (n < 2) return { n, mean, sd: null, t: null, p: 1, win: win / n };
  let ss = 0;
  for (const x of xs) ss += (x - mean) * (x - mean);
  const sd = Math.sqrt(ss / (n - 1));
  if (!(sd > 0)) return { n, mean, sd, t: null, p: 1, win: win / n };
  const t = mean / (sd / Math.sqrt(n));
  return { n, mean, sd, t, p: pOneSided(t, n - 1), win: win / n };
}
const mean = xs => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- random-entry baseline (section 6), BTC only
function randomBaseline(v, A, S, trades, period) {
  const N = S.n, dur = S.dur, dir = v.dir;
  const firstGE = x => { let lo = 0, hi = N; while (lo < hi) { const m = (lo + hi) >> 1; if (S.to[m] < x) lo = m + 1; else hi = m; } return lo; };
  const parts = {
    research: { a: firstGE(period.start), b: firstGE(period.split) - 1 },
    holdout: { a: firstGE(period.split), b: firstGE(period.end) - 1 },
  };
  const ordered = { research: [], holdout: [] };
  for (const tr of trades) ordered[tr.part].push(tr);
  for (const k of ['research', 'holdout']) ordered[k].sort((x, y) => x.entry_time - y.entry_time);
  const limitOf = tr => {
    if (tr._randKind === 'time') return tr._timeLimit;
    if (tr._randKind === 'dayend') return tr._dayEnd - tr._eidx + 1;
    return tr._lastBar - tr._eidx + 1; // indicator-only exits: actual duration in bars
  };
  const simulate = (tr, e, L) => {
    const entry = S.o[e];
    const sl = tr.sl == null ? null : entry * (tr.sl / tr.entry_price);
    const tp = tr.tp == null ? null : entry * (tr.tp / tr.entry_price);
    let px = null, k = e;
    for (; k <= e + L - 1; k++) {
      const o = S.o[k], h = S.h[k], l = S.l[k];
      if (dir > 0) {
        if (sl != null && l <= sl) { px = Math.min(o, sl); break; }
        if (tp != null && h >= tp) { px = Math.max(o, tp); break; }
      } else {
        if (sl != null && h >= sl) { px = Math.max(o, sl); break; }
        if (tp != null && l <= tp) { px = Math.min(o, tp); break; }
      }
    }
    if (px == null) { k = e + L - 1; px = S.c[k]; }
    const gross = dir * (px / entry - 1);
    const fund = dir * A.fund(S.to[e], S.to[k] + dur);
    return gross - fund - 2 * 0.0015;
  };
  const repMeans = { research: [], holdout: [] };
  for (let rep = 0; rep < 100; rep++) {
    const rng = mulberry32(20261202 + v.num * 1000 + rep);
    for (const part of ['research', 'holdout']) {
      const list = ordered[part];
      if (!list.length) continue;
      let s = 0, cnt = 0;
      for (const tr of list) {
        const L = limitOf(tr);
        const r = rng();
        const a = parts[part].a, b = Math.min(parts[part].b, N - L);
        const Nc = b - a + 1;
        if (Nc <= 0) continue;
        const e = a + Math.floor(r * Nc);
        s += simulate(tr, e, L); cnt++;
      }
      if (cnt) repMeans[part].push(s / cnt);
    }
  }
  const realR = mean(ordered.research.map(x => x.net_015)), realH = mean(ordered.holdout.map(x => x.net_015));
  return {
    research_mean_net_015: mean(repMeans.research),
    holdout_mean_net_015: mean(repMeans.holdout),
    share_random_ge_real_research: repMeans.research.length ? repMeans.research.filter(x => x >= realR).length / repMeans.research.length : null,
    share_random_ge_real_holdout: repMeans.holdout.length ? repMeans.holdout.filter(x => x >= realH).length / repMeans.holdout.length : null,
  };
}

// ---------------------------------------------------------------- main
function main() {
  const t0 = Date.now();
  const PERIOD_BTC = {
    A: { start: T('2020-03-01T00:00:00Z'), end: T('2026-12-01T00:00:00Z'), split: T('2024-11-21T00:00:00Z') },
    B: { start: T('2020-10-01T00:00:00Z'), end: T('2026-12-01T00:00:00Z'), split: T('2025-01-24T00:00:00Z') },
  };
  const END = T('2026-12-01T00:00:00Z');
  const PERIOD_ALT = {
    ETH: { A: { start: T('2020-03-01T00:00:00Z'), end: END, split: null }, B: { start: T('2022-01-01T00:00:00Z'), end: END, split: null } },
    SOL: { A: { start: T('2020-11-15T00:00:00Z'), end: END, split: null }, B: { start: T('2022-01-01T00:00:00Z'), end: END, split: null } },
  };

  const btc = makeAsset('BTC', loadBars(BIG + '/btcusdt_perp_5m_vision.csv', M5), '5m',
    loadOI(BIG + '/btcusdt_perp_metrics_5m_vision.csv'), loadFunding(BIG + '/btcusdt_binance_perp_funding_20261130.csv'), 0.1);
  const eth = makeAsset('ETH', loadBars(BIG + '/ethusdt_binance_perp_15m_20261130.csv.gz', M15), '15m',
    loadOI(BIG + '/combo/ethusdt_perp_metrics_5m_vision.csv'), loadFunding(BIG + '/ethusdt_binance_perp_funding_20261130.csv'), 0.01);
  const sol = makeAsset('SOL', loadBars(BIG + '/solusdt_binance_perp_15m_20261130.csv.gz', M15), '15m',
    loadOI(BIG + '/combo/solusdt_perp_metrics_5m_vision.csv'), loadFunding(BIG + '/solusdt_binance_perp_funding_20261130.csv'), 0.001);
  log('data loaded in', (Date.now() - t0) / 1000, 's');

  const allTrades = [];
  const records = [];
  const sanity = [];
  for (const v of VARIANTS) {
    const per = PERIOD_BTC[v.fam];
    const run = runEngine(v, btc, per);
    const trades = run.trades;
    // sanity checks
    for (const tr of trades) {
      for (const k of ['entry_price', 'exit_price', 'gross', 'fund', 'net_015', 'net_005', 'net_0']) if (!Number.isFinite(tr[k])) sanity.push(`${v.id} non-finite ${k}`);
      if (!(tr._eidx > tr._sidx)) sanity.push(`${v.id} entry bar not after signal bar at ${tr.entry_time}`);
      if (!(tr.entry_time >= tr.signal_t_close)) sanity.push(`${v.id} entry_time before signal close at ${tr.entry_time}`);
      if (!(tr.exit_time >= tr.entry_time)) sanity.push(`${v.id} exit before entry at ${tr.entry_time}`);
      if (!(tr.signal_t_close >= per.start && tr.signal_t_close < per.end)) sanity.push(`${v.id} signal outside period ${tr.signal_t_close}`);
    }
    for (let i = 1; i < trades.length; i++) if (trades[i].entry_time < trades[i - 1].exit_time) sanity.push(`${v.id} overlapping trades at ${trades[i].entry_time}`);
    const R = trades.filter(x => x.part === 'research'), Hd = trades.filter(x => x.part === 'holdout');
    const sR = stats(R.map(x => x.net_015)), sH = stats(Hd.map(x => x.net_015));
    const rnd = randomBaseline(v, btc, run.S, trades, per);
    const alt = {};
    for (const [name, A] of [['eth', eth], ['sol', sol]]) {
      if (v.pat === 'P15') { alt[name] = { n: 0, mean_net_015: null, mean_net_005: null, t: null, note: 'no 5m data for ETH/SOL; not computed' }; continue; }
      const r = runEngine(v, A, PERIOD_ALT[A.name][v.fam]);
      for (const tr of r.trades) {
        for (const k of ['entry_price', 'exit_price', 'gross', 'fund', 'net_015']) if (!Number.isFinite(tr[k])) sanity.push(`${v.id} ${A.name} non-finite ${k}`);
        if (!(tr._eidx > tr._sidx)) sanity.push(`${v.id} ${A.name} entry bar not after signal bar`);
        allTrades.push(tr);
      }
      const st = stats(r.trades.map(x => x.net_015));
      alt[name] = { n: st.n, mean_net_015: st.mean, mean_net_005: mean(r.trades.map(x => x.net_005)), t: st.t, p: st.p, win_rate: st.win };
    }
    for (const tr of trades) allTrades.push(tr);
    const exitCounts = {};
    for (const tr of trades) exitCounts[tr.exit_reason] = (exitCounts[tr.exit_reason] || 0) + 1;
    records.push({
      num: v.num, id: v.id, pattern: `${v.pat} ${PATNAME[v.pat]}`, direction: v.dir > 0 ? 'long' : 'short', tf: v.tf, family: v.fam,
      n_research: R.length, n_holdout: Hd.length,
      mean_gross: mean(R.map(x => x.gross)), mean_net_015: sR.mean, mean_net_005: mean(R.map(x => x.net_005)), mean_net_0: mean(R.map(x => x.net_0)),
      mean_fund: mean(R.map(x => x.fund)),
      t: sR.t, p: sR.p, bh_significant: false, win_rate: sR.win,
      mean_gross_holdout: mean(Hd.map(x => x.gross)), mean_net_holdout: sH.mean, mean_net_005_holdout: mean(Hd.map(x => x.net_005)), mean_net_0_holdout: mean(Hd.map(x => x.net_0)),
      t_holdout: sH.t, p_holdout: sH.p, win_rate_holdout: sH.win,
      eth: alt.eth, sol: alt.sol, random: rnd, exit_reasons_btc: exitCounts,
      pass_strict: false, pass_lenient: false,
    });
    log(`${v.num} ${v.id}: nR=${R.length} nH=${Hd.length} meanR=${sR.mean} tR=${sR.t} meanH=${sH.mean} eth=${alt.eth.n} sol=${alt.sol.n} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }

  // BH over m = 55
  const m = records.length;
  const sorted = records.map(r => r.p).sort((a, b) => a - b);
  let kStar = 0;
  for (let k = 1; k <= m; k++) if (sorted[k - 1] <= 0.05 * k / m) kStar = k;
  const pCut = kStar > 0 ? sorted[kStar - 1] : null;
  for (const r of records) {
    r.bh_significant = kStar > 0 && r.p <= pCut;
    const nMin = r.tf === '1d' ? 30 : 100;
    const c1 = r.mean_net_015 != null && r.mean_net_015 > 0 && r.bh_significant;
    const c2 = r.mean_net_holdout != null && r.mean_net_holdout > 0 && r.t_holdout != null && r.t_holdout >= 2 && r.n_holdout >= nMin;
    const c3 = r.eth.n > 0 && r.sol.n > 0 && r.eth.mean_net_015 > 0 && r.sol.mean_net_015 > 0;
    r.criteria = { research: c1, holdout: c2, eth_sol: r.id.startsWith('P15') ? null : c3 };
    r.pass_strict = r.id.startsWith('P15') ? false : (c1 && c2 && c3);
    if (r.id.startsWith('P15')) r.pass_without_eth_sol_check = c1 && c2;
    r.pass_lenient = r.mean_net_015 != null && r.mean_net_015 > 0 && r.mean_net_holdout != null && r.mean_net_holdout > 0 && r.n_holdout >= 100;
    r.unadjusted_p_lt_005 = r.p < 0.05;
  }

  // ambiguities (decided before seeing results; literal readings)
  amb('P03 target: plan says "Цілі немає (ATAS)" but section 2.5 says a rule with its own stop and no target gets TP = entry ± 1.5R. P03 has its own stop (VAL−tick / VAH+tick) and no target, so TP = 1.5R was applied literally, in addition to the day-end exit.');
  amb('P04: "Тейку немає" read literally: no take-profit; only ATR stop, indicator exit and 24-bar limit.');
  amb('RSI: when avgLoss = 0 the RSI = 100 rule is applied first (also when avgGain = avgLoss = 0); RSI = 50 for equal non-zero averages comes from the formula.');
  amb('R ≤ 0 check applied only to rules with their own stop (P03, P05, P06, P08, P09, P10); ATR-based stops are not checked. ATAS-target check applied to P07 (VAH/VAL); multiples of R are always beyond entry.');
  amb('P02: price-swing difference |P(j2)−P(j1)| ≥ 2*tick compared as raw JS doubles (e.g. a 0.2 USDT difference may compute as 0.19999 and fail), per "порівнюються як є".');
  amb('P03: "всі 30m-свічки дня D, потрібні для ордера" read as all 48 30m bars of day D present.');
  amb('P07: "first bar of day D" requirement uses the 00:00 30m bar; signal search starts at the second bar of the day.');
  amb('Random baseline: duration for indicator-only exits (P11, P12) = bars from entry bar to the bar whose close triggered the exit (inclusive); random SL/TP = random entry × (real SL or TP / real entry). share_random_ge_real_holdout also reported. Real-trade mean uses net 0.15%. Random means = mean of the 100 per-repeat means.');
  amb('ETH/SOL trades written to trades_A.csv with part = "confirm". P15 not run on ETH/SOL (no 5m data); eth/sol n = 0 and pass_strict = false, pass_without_eth_sol_check reported.');
  amb('Holdout t ≥ 2 and lenient criterion use net 0.15%; lenient n ≥ 100 applies to all timeframes including 1d (plan text).');
  amb('Market entry and day orders require the next bar to be contiguous; P15 order valid from f+1 to the last 5m bar of the day.');
  amb('Indicator exit flagged on the last bar of data -> closed as forced_end at the last close.');

  const passes = records.filter(r => r.pass_strict).map(r => r.id);
  const summary = {
    plan: 'PREREGISTRATION_ATAS_TOP15.md', builder: 'A', m, variants: records.length, bh_k: kStar,
    bh_threshold_p: pCut, bh_threshold_line_at_k: kStar > 0 ? 0.05 * kStar / m : null,
    bh_significant: records.filter(r => r.bh_significant).map(r => r.id),
    split_A: '2024-11-21T00:00:00Z', split_B: '2025-01-24T00:00:00Z',
    passes, pass_count: passes.length,
    p15_pass_without_eth_sol_check: records.filter(r => r.pass_without_eth_sol_check).map(r => r.id),
    lenient_passes: records.filter(r => r.pass_lenient).map(r => r.id),
    unadjusted_p_lt_005: records.filter(r => r.unadjusted_p_lt_005).map(r => r.id),
    total_trades_btc: records.reduce((a, r) => a + r.n_research + r.n_holdout, 0),
    sanity_issues: sanity.slice(0, 50), sanity_issue_count: sanity.length,
    ambiguities: AMBIGUITIES,
    runtime_s: (Date.now() - t0) / 1000,
  };
  const clean = (k, val) => (typeof val === 'number' && !Number.isFinite(val) ? null : val);
  fs.writeFileSync(OUT + '/results_A.json', JSON.stringify({ summary, variants: records }, clean, 1));

  const cols = ['id', 'asset', 'part', 'side', 'signal_t_close', 'entry_time', 'entry_price', 'exit_time', 'exit_price', 'exit_reason', 'sl', 'tp', 'gross', 'fund', 'net_015', 'net_005', 'net_0', 'forced_end'];
  const lines = [cols.join(',')];
  for (const tr of allTrades) lines.push(cols.map(c => (tr[c] == null ? '' : tr[c])).join(','));
  fs.writeFileSync(OUT + '/trades_A.csv', lines.join('\n') + '\n');
  log('done; BH k*', kStar, 'passes', passes.length, 'sanity issues', sanity.length, 'trades rows', allTrades.length);
}

main();
