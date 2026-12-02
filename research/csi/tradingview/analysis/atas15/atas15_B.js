'use strict';
// atas15_B.js — independent implementer "B" of PREREGISTRATION_ATAS_TOP15.md.
// Written from the plan text alone. Node v24, no packages. Run: node atas15_B.js
// Outputs: results_B.json, trades_B.csv (same folder).

const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const ROOT = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview';
const BIG = ROOT + '/exports/big';
const OUT = path.join(ROOT, 'analysis', 'atas15');
const DAY = 86400000;
const TFMS = { '5m': 300000, '15m': 900000, '30m': 1800000, '1h': 3600000, '4h': 14400000, '1d': 86400000 };
const U = (s) => Date.parse(s + 'T00:00:00Z');
const COSTS = { c015: 0.0015, c005: 0.0005, c0: 0 };

const AMBIGUITIES = [
  'P03: section 5 says "Цілі немає (ATAS)", while section 2.5 says "if a rule has its own stop but no target: TP = entry ± 1.5*R". P03 is the only rule with its own stop and no stated target, so the general 2.5 rule was applied literally: P03 TP = entry ± 1.5R (plus day-end exit).',
  'R <= 0 check (2.4) is applied to every stop, including the default ATR stop (only matters if ATR = 0); the target-beyond-entry check is applied to every target type (only binding for the P07 ATAS target).',
  'RSI at bar 0 (avgGain = avgLoss = 0): both "RSI=100 if avgLoss=0" and "RSI=50 if avgGain=avgLoss" apply; 50 was used. Irrelevant after warm-up.',
  'Indicator exit condition true on the very last bar of data (no open_{k+1}): trade closed at last close with exit_reason forced_end, forced_end=1.',
  'Random baseline (section 6): time limit for day-end rules (P03, P07) = number of bars from the entry bar to the last bar of that day, inclusive; for P11/P12 = round((exit_time - entry_time)/tf); stop/target distance kept as signed fraction of entry (sl/entry - 1). share_random_ge_real = share of the 100 repeats whose mean random net_015 >= real mean net_015 of that part.',
  'P02 conditions |P(j2)-P(j1)| >= 2*tick are evaluated on raw JS float differences (prices compared as-is, no rounding), as section 2.1 says.',
  'P06: entry at t+1 is allowed even if t+1 is in the next day (the plan restricts this only for P07).',
  'P15 on ETH/SOL is not computed (no 5m data); P15 can get at most pass_without_ethsol, never pass_strict.',
  'When n < 2 or sd = 0, t is reported as null and p = 1.',
  'trades_B.csv: plan columns in plan order, plus an appended column "side" (+1 long, -1 short) requested by the task.',
];

// ------------------------------------------------------------------ loading
function readText(p) {
  const buf = fs.readFileSync(p);
  return (p.endsWith('.gz') ? zlib.gunzipSync(buf) : buf).toString('utf8');
}
function eachRow(p, cb) {
  const txt = readText(p);
  let i = txt.indexOf('\n') + 1; // skip header
  while (i < txt.length) {
    let j = txt.indexOf('\n', i);
    if (j < 0) j = txt.length;
    let line = txt.slice(i, j);
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (line.length) cb(line.split(','));
    i = j + 1;
  }
}

function makeBars(rows, dur) {
  const n = rows.length;
  const b = { dur, n, to: new Float64Array(n), O: new Float64Array(n), H: new Float64Array(n), L: new Float64Array(n), C: new Float64Array(n), V: new Float64Array(n), TB: new Float64Array(n), D: new Float64Array(n), cache: {} };
  for (let k = 0; k < n; k++) {
    const r = rows[k];
    b.to[k] = r[0]; b.O[k] = r[1]; b.H[k] = r[2]; b.L[k] = r[3]; b.C[k] = r[4]; b.V[k] = r[5]; b.TB[k] = r[6];
    b.D[k] = 2 * r[6] - r[5];
  }
  return b;
}

// base file: dedupe ms (first row wins), integer thousandths for volumes.
function loadBase(p, dur) {
  const rows = [];
  const seen = new Set();
  let misaligned = 0;
  eachRow(p, (f) => {
    const ms = Number(f[0]);
    if (seen.has(ms)) return;
    seen.add(ms);
    if (ms % dur !== 0) { misaligned++; return; }
    rows.push([ms, Number(f[1]), Number(f[2]), Number(f[3]), Number(f[4]), Math.round(Number(f[5]) * 1000), Math.round(Number(f[6]) * 1000)]);
  });
  rows.sort((a, b) => a[0] - b[0]);
  const bars = makeBars(rows, dur);
  bars.misaligned = misaligned;
  return bars;
}

// aggregate on UTC boundaries; a bar exists only if all components exist.
function aggregate(base, dur) {
  if (dur === base.dur) return base;
  const need = dur / base.dur;
  const rows = [];
  const n = base.n;
  let i = 0;
  while (i < n) {
    const bucket = Math.floor(base.to[i] / dur) * dur;
    let j = i;
    while (j < n && Math.floor(base.to[j] / dur) * dur === bucket) j++;
    if (j - i === need) {
      let h = -Infinity, l = Infinity, v = 0, tb = 0;
      for (let k = i; k < j; k++) {
        if (base.H[k] > h) h = base.H[k];
        if (base.L[k] < l) l = base.L[k];
        v += base.V[k]; tb += base.TB[k];
      }
      rows.push([bucket, base.O[i], h, l, base.C[j - 1], v, tb]);
    }
    i = j;
  }
  return makeBars(rows, dur);
}

function loadFunding(p) {
  const arr = [];
  eachRow(p, (f) => {
    const ms = Number(f[0]); const r = Number(f[1]);
    if (Number.isFinite(ms) && Number.isFinite(r)) arr.push([Math.round(ms / 60000) * 60000, r]);
  });
  arr.sort((a, b) => a[0] - b[0]);
  return { t: Float64Array.from(arr.map((x) => x[0])), r: Float64Array.from(arr.map((x) => x[1])) };
}
function lowerBound(a, x) { // first index with a[i] >= x
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < x) lo = m + 1; else hi = m; }
  return lo;
}
function upperBound(a, x) { // first index with a[i] > x
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; }
  return lo;
}
// sum of rates with time strictly between entry and exit
function fundingSum(F, entryT, exitT) {
  let s = 0;
  for (let i = upperBound(F.t, entryT); i < F.t.length && F.t[i] < exitT; i++) s += F.r[i];
  return s;
}

function loadOI(p) {
  const arr = [];
  const seen = new Set();
  eachRow(p, (f) => {
    const ms = Number(f[0]);
    if (f[1] === undefined || f[1] === '') return;
    const v = Number(f[1]);
    if (!Number.isFinite(ms) || !Number.isFinite(v) || seen.has(ms)) return;
    seen.add(ms); arr.push([ms, v]);
  });
  arr.sort((a, b) => a[0] - b[0]);
  return { t: Float64Array.from(arr.map((x) => x[0])), v: Float64Array.from(arr.map((x) => x[1])) };
}
// OI of a bar: snapshot at t_close, else last snapshot in (t_close-15min, t_close]; never later.
function oiForBars(b, S) {
  const out = new Float64Array(b.n).fill(NaN);
  for (let k = 0; k < b.n; k++) {
    const tc = b.to[k] + b.dur;
    const i = upperBound(S.t, tc) - 1;
    if (i >= 0 && S.t[i] > tc - 900000) out[k] = S.v[i];
  }
  return out;
}

// ------------------------------------------------------------------ day profiles (2.3)
function buildDays(base) {
  const perDay = DAY / base.dur;
  const map = new Map();
  const n = base.n;
  let i = 0;
  while (i < n) {
    const d = Math.floor(base.to[i] / DAY);
    let j = i;
    while (j < n && Math.floor(base.to[j] / DAY) === d) j++;
    if (j - i === perDay) map.set(d, dayProfile(base, i, j));
    i = j;
  }
  return map;
}
function dayProfile(b, i, j) {
  let high = -Infinity, low = Infinity;
  for (let k = i; k < j; k++) { if (b.H[k] > high) high = b.H[k]; if (b.L[k] < low) low = b.L[k]; }
  const closeX = b.C[j - 1];
  const w = closeX * 0.001;
  const idx = new Array(j - i);
  let bmin = Infinity, bmax = -Infinity;
  for (let k = i; k < j; k++) {
    const TP = (b.H[k] + b.L[k] + b.C[k]) / 3;
    const bb = Math.floor(TP / w);
    idx[k - i] = bb;
    if (bb < bmin) bmin = bb;
    if (bb > bmax) bmax = bb;
  }
  const vol = new Float64Array(bmax - bmin + 1);
  let total = 0;
  for (let k = i; k < j; k++) { vol[idx[k - i] - bmin] += b.V[k]; total += b.V[k]; }
  const mid = (high + low) / 2;
  let poc = bmin, best = -1, bestDist = Infinity;
  for (let bb = bmin; bb <= bmax; bb++) {
    const v = vol[bb - bmin];
    const dist = Math.abs((bb + 0.5) * w - mid);
    if (v > best) { best = v; poc = bb; bestDist = dist; }
    else if (v === best && dist < bestDist) { poc = bb; bestDist = dist; } // equal dist -> keep lower
  }
  let lo = poc, hi = poc, zone = vol[poc - bmin];
  while (10 * zone < 7 * total) {
    const canUp = hi < bmax, canDn = lo > bmin;
    if (!canUp && !canDn) break;
    let goUp;
    if (!canUp) goUp = false;
    else if (!canDn) goUp = true;
    else {
      const upSum = vol[hi + 1 - bmin] + (hi + 2 <= bmax ? vol[hi + 2 - bmin] : 0);
      const dnSum = vol[lo - 1 - bmin] + (lo - 2 >= bmin ? vol[lo - 2 - bmin] : 0);
      goUp = upSum >= dnSum; // tie -> upper
    }
    if (goUp) { zone += vol[hi + 1 - bmin]; hi++; if (hi + 1 <= bmax) { zone += vol[hi + 1 - bmin]; hi++; } }
    else { zone += vol[lo - 1 - bmin]; lo--; if (lo - 1 >= bmin) { zone += vol[lo - 1 - bmin]; lo--; } }
  }
  return { high, low, w, poc: (poc + 0.5) * w, val: lo * w, vah: (hi + 1) * w };
}

// ------------------------------------------------------------------ indicators (2.2)
function memo(b, key, fn) { if (!(key in b.cache)) b.cache[key] = fn(); return b.cache[key]; }

function ATR14(b) {
  return memo(b, 'atr14', () => {
    const a = new Float64Array(b.n);
    for (let k = 0; k < b.n; k++) {
      const hl = b.H[k] - b.L[k];
      const tr = k === 0 ? hl : Math.max(hl, Math.abs(b.H[k] - b.C[k - 1]), Math.abs(b.L[k] - b.C[k - 1]));
      const Lk = Math.min(k + 1, 14);
      a[k] = k === 0 ? tr : ((Lk - 1) * a[k - 1] + tr) / Lk;
    }
    return a;
  });
}
function RSI(b, n) {
  return memo(b, 'rsi' + n, () => {
    const r = new Float64Array(b.n);
    let g = 0, l = 0;
    for (let k = 0; k < b.n; k++) {
      if (k >= 1) {
        const diff = b.C[k] - b.C[k - 1];
        const gain = Math.max(diff, 0), loss = Math.max(-diff, 0);
        g = (g * (n - 1) + gain) / n;
        l = (l * (n - 1) + loss) / n;
      }
      if (g === l) r[k] = 50;
      else if (l === 0) r[k] = 100;
      else r[k] = 100 - 100 / (1 + g / l);
    }
    return r;
  });
}
function smaWin(x, n) {
  const out = new Float64Array(x.length);
  for (let k = 0; k < x.length; k++) {
    const cnt = Math.min(k + 1, n);
    let s = 0;
    for (let i = k - cnt + 1; i <= k; i++) s += x[i];
    out[k] = s / cnt;
  }
  return out;
}
function SMA50(b) { return memo(b, 'sma50', () => smaWin(b.C, 50)); }
function CCI(b, n) {
  return memo(b, 'cci' + n, () => {
    const TP = new Float64Array(b.n);
    for (let k = 0; k < b.n; k++) TP[k] = (b.H[k] + b.L[k] + b.C[k]) / 3;
    const m = smaWin(TP, n);
    const out = new Float64Array(b.n);
    for (let k = 0; k < b.n; k++) {
      const cnt = Math.min(k + 1, n);
      let s = 0;
      for (let i = k - cnt + 1; i <= k; i++) s += Math.abs(TP[i] - m[k]);
      const MD = s / cnt;
      out[k] = (MD === 0 || TP[k] === m[k]) ? 0 : (TP[k] - m[k]) / (0.015 * MD);
    }
    return out;
  });
}
function SQUEEZE(b) {
  return memo(b, 'sqz', () => {
    const n = b.n, st = new Int8Array(n), x = new Float64Array(n), val = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const cnt = Math.min(k + 1, 20);
      let sc = 0, shl = 0, hh = -Infinity, ll = Infinity;
      for (let i = k - cnt + 1; i <= k; i++) {
        sc += b.C[i]; shl += b.H[i] - b.L[i];
        if (b.H[i] > hh) hh = b.H[i];
        if (b.L[i] < ll) ll = b.L[i];
      }
      const smaC = sc / cnt;
      let sv = 0;
      for (let i = k - cnt + 1; i <= k; i++) sv += (b.C[i] - smaC) * (b.C[i] - smaC);
      const sd = Math.sqrt(sv / cnt);
      const smaHL = shl / cnt;
      const upperBB = smaC + 2 * sd, lowerBB = smaC - 2 * sd;
      const upperKC = smaC + 1.5 * smaHL, lowerKC = smaC - 1.5 * smaHL;
      if (lowerBB > lowerKC && upperBB < upperKC) st[k] = 1;       // sqzOn (black)
      else if (lowerBB < lowerKC && upperBB > upperKC) st[k] = -1; // sqzOff (grey)
      else st[k] = 0;
      x[k] = b.C[k] - ((hh + ll) / 2 + smaC) / 2;
    }
    for (let k = 0; k < n; k++) {
      const N = Math.min(k + 1, 20);
      let su = 0, sx = 0, sux = 0, suu = 0;
      for (let i = k - N + 1, u = 0; i <= k; i++, u++) { su += u; sx += x[i]; sux += u * x[i]; suu += u * u; }
      const den = N * suu - su * su;
      const bb = den === 0 ? 0 : (N * sux - su * sx) / den;
      const a = (sx - bb * su) / N;
      val[k] = a + bb * (N - 1);
    }
    return { st, val };
  });
}
function TD(b) {
  return memo(b, 'td', () => {
    const Up = new Int32Array(b.n), Dn = new Int32Array(b.n);
    for (let k = 4; k < b.n; k++) {
      Up[k] = b.C[k] > b.C[k - 4] ? Up[k - 1] + 1 : 0;
      Dn[k] = b.C[k] < b.C[k - 4] ? Dn[k - 1] + 1 : 0;
    }
    return { Up, Dn };
  });
}
// strict 2+2 swing; all five values must be finite
function swings(arr, high) {
  const n = arr.length, s = new Uint8Array(n);
  for (let j = 2; j + 2 < n; j++) {
    const v = arr[j];
    if (!Number.isFinite(v) || !Number.isFinite(arr[j - 1]) || !Number.isFinite(arr[j - 2]) || !Number.isFinite(arr[j + 1]) || !Number.isFinite(arr[j + 2])) continue;
    if (high) { if (v > arr[j - 1] && v > arr[j + 1] && v > arr[j - 2] && v > arr[j + 2]) s[j] = 1; }
    else if (v < arr[j - 1] && v < arr[j + 1] && v < arr[j - 2] && v < arr[j + 2]) s[j] = 1;
  }
  return s;
}

// ------------------------------------------------------------------ signal specs
// spec = {kind:'market'|'stop'|'limit_side', dir, level, validTo, sideOK, slType:'atr'|'abs'|null, atr, slLevel,
//         tpType:'atrmul'|'R'|'abs'|null, tpMul, tpLevel, timeBars, dayEnd, exitInd, sigAtFill}
function defaultSpec(dir, atr) {
  return { kind: 'market', dir, slType: 'atr', atr, tpType: 'atrmul', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
}
const newSigs = (n) => new Array(n).fill(null);
const bull = (b, k) => b.C[k] > b.O[k];
const bear = (b, k) => b.C[k] < b.O[k];

// P01 Delta Turnaround
function sigP01(A, tf, dir) {
  const b = A.bars(tf), atr = ATR14(b), s = newSigs(b.n);
  for (let t = 2; t < b.n; t++) {
    if (dir === 1) {
      if (bear(b, t - 2) && bear(b, t - 1) && bull(b, t) && b.L[t] <= b.L[t - 1] && b.D[t] > 0) s[t] = defaultSpec(1, atr[t]);
    } else if (bull(b, t - 2) && bull(b, t - 1) && bear(b, t) && b.H[t] >= b.H[t - 1] && b.D[t] < 0) s[t] = defaultSpec(-1, atr[t]);
  }
  return { b, s };
}

// P02 divergence (OI or RSI source)
function sigP02(A, tf, src, mode, dir) {
  const b = A.bars(tf), atr = ATR14(b), s = newSigs(b.n);
  const I = src === 'OI' ? A.oi(tf) : RSI(b, 14);
  const thr = src === 'OI' ? 500 : 5;
  const high = dir === -1; // shorts come from pairs of highs, longs from pairs of lows
  const P = high ? b.H : b.L;
  const pSw = memo(b, 'psw' + high, () => swings(P, high));
  const iSw = memo(b, 'isw' + src + high, () => swings(I, high));
  for (let t = 4; t < b.n; t++) {
    const j2 = t - 2;
    if (!pSw[j2]) continue;
    let j1 = -1;
    for (let j = j2 - 5; j >= 0 && j >= j2 - 500; j--) if (pSw[j]) { j1 = j; break; }
    if (j1 < 0) continue;
    let k2 = -1;
    for (let k = j2; k >= j2 - 2 && k >= 0; k--) if (iSw[k]) { k2 = k; break; }
    if (k2 < 0) continue;
    let k1 = -1;
    for (const k of [j1, j1 - 1, j1 + 1, j1 - 2, j1 + 2]) if (k >= 0 && iSw[k]) { k1 = k; break; }
    if (k1 < 0 || !(k1 < k2)) continue;
    if (!(Math.abs(P[j2] - P[j1]) >= 2 * A.tick)) continue;
    if (!(Math.abs(I[k2] - I[k1]) >= thr)) continue;
    let ok = false;
    if (high) {
      if (mode === 'EXH') ok = P[j2] > P[j1] && I[k2] <= I[k1];
      else ok = P[j2] <= P[j1] && I[k2] > I[k1];
    } else if (mode === 'EXH') ok = P[j2] < P[j1] && I[k2] >= I[k1];
    else ok = P[j2] >= P[j1] && I[k2] < I[k1];
    if (ok) s[t] = defaultSpec(dir, atr[t]);
  }
  return { b, s };
}

// P03 previous-day POC test (30m, limit order active 00:30..end of day)
function sigP03(A, dir) {
  const b = A.bars('30m'), s = newSigs(b.n), days = A.days;
  for (let d0 = 0; d0 + 47 < b.n; d0++) {
    if (b.to[d0] % DAY !== 0) continue;
    if (b.to[d0 + 47] !== b.to[d0] + 47 * b.dur) continue; // all 48 bars of day D
    const prof = days.get(b.to[d0] / DAY - 1);
    if (!prof) continue;
    const POC = prof.poc;
    const C = b.C;
    s[d0] = {
      kind: 'limit_side', dir, level: POC, validTo: d0 + 47,
      sideOK: dir === 1 ? (k) => C[k - 1] > POC : (k) => C[k - 1] < POC,
      slType: 'abs', slLevel: dir === 1 ? prof.val - A.tick : prof.vah + A.tick,
      tpType: 'R', tpMul: 1.5, timeBars: null, dayEnd: d0 + 47, exitInd: null, sigAtFill: true,
    };
  }
  return { b, s };
}

// P04 Squeeze Momentum breakout (15m)
function sigP04(A, dir) {
  const b = A.bars('15m'), atr = ATR14(b), { st, val } = SQUEEZE(b), s = newSigs(b.n);
  const exitInd = new Uint8Array(b.n);
  for (let k = 1; k < b.n; k++) exitInd[k] = dir === 1 ? (val[k] <= val[k - 1] ? 1 : 0) : (val[k] >= val[k - 1] ? 1 : 0);
  let last = 0;
  for (let t = 0; t < b.n; t++) {
    if (st[t] === -1 && last === 1) {
      if ((dir === 1 && val[t] > 0) || (dir === -1 && val[t] < 0)) {
        s[t] = { kind: 'market', dir, slType: 'atr', atr: atr[t], tpType: null, timeBars: 24, dayEnd: null, exitInd };
      }
    }
    if (st[t] !== 0) last = st[t];
  }
  return { b, s };
}

// P05 shooting star (1d, short only)
function sigP05(A) {
  const b = A.bars('1d'), s = newSigs(b.n);
  for (let t = 21; t < b.n; t++) {
    const k = t - 1;
    const R = b.H[k] - b.L[k];
    if (!(R > 0)) continue;
    const top = Math.max(b.O[k], b.C[k]);
    const B = Math.abs(b.C[k] - b.O[k]);
    const Ush = b.H[k] - top;
    if (!(Ush >= 2 * B)) continue;
    if (!(top <= b.L[k] + R / 3)) continue;
    if (!(b.C[k] > b.C[k - 20])) continue;
    if (!(b.C[t] < Math.min(b.O[k], b.C[k]))) continue;
    s[t] = { kind: 'market', dir: -1, slType: 'abs', slLevel: b.H[k] + A.tick, tpType: 'R', tpMul: 2, timeBars: 24, dayEnd: null, exitInd: null };
  }
  return { b, s };
}

// group bar indices of a series by UTC day
function dayGroups(b) {
  return memo(b, 'dayGroups', () => {
    const g = [];
    let i = 0;
    while (i < b.n) {
      const d = Math.floor(b.to[i] / DAY);
      let j = i;
      while (j < b.n && Math.floor(b.to[j] / DAY) === d) j++;
      g.push({ d, i, j }); // indices [i, j)
      i = j;
    }
    return g;
  });
}

// P06 liquidity grab of previous-day low/high (30m)
function sigP06(A, dir) {
  const b = A.bars('30m'), s = newSigs(b.n);
  for (const { d, i, j } of dayGroups(b)) {
    const prev = A.days.get(d - 1);
    if (!prev) continue;
    for (let t = i; t < j; t++) {
      if (dir === 1 && b.L[t] < prev.low) {
        if (b.C[t] > prev.low) s[t] = { kind: 'market', dir, slType: 'abs', slLevel: b.L[t] - A.tick, tpType: 'R', tpMul: 2, timeBars: 24, dayEnd: null, exitInd: null };
        break;
      }
      if (dir === -1 && b.H[t] > prev.high) {
        if (b.C[t] < prev.high) s[t] = { kind: 'market', dir, slType: 'abs', slLevel: b.H[t] + A.tick, tpType: 'R', tpMul: 2, timeBars: 24, dayEnd: null, exitInd: null };
        break;
      }
    }
  }
  return { b, s };
}

// P07 Dalton 80% rule (30m)
function sigP07(A, dir) {
  const b = A.bars('30m'), atr = ATR14(b), s = newSigs(b.n);
  for (const { d, i, j } of dayGroups(b)) {
    const prev = A.days.get(d - 1);
    if (!prev) continue;
    if (b.to[i] !== d * DAY) continue; // first 30m bar of the day missing
    const OD = b.O[i];
    if (dir === 1 && !(OD < prev.val)) continue;
    if (dir === -1 && !(OD > prev.vah)) continue;
    const inVA = (k) => prev.val <= b.C[k] && b.C[k] <= prev.vah;
    for (let t = i + 1; t < j; t++) {
      if (inVA(t - 1) && inVA(t)) {
        if (t + 1 < j) {
          s[t] = { kind: 'market', dir, slType: 'atr', atr: atr[t], tpType: 'abs', tpLevel: dir === 1 ? prev.vah : prev.val, timeBars: null, dayEnd: j - 1, exitInd: null };
        }
        break; // only the first such bar of the day
      }
    }
  }
  return { b, s };
}

// P08 key reversal (1d)
function sigP08(A, dir) {
  const b = A.bars('1d'), s = newSigs(b.n);
  for (let t = 1; t < b.n; t++) {
    if (dir === 1 && b.L[t] < b.L[t - 1] && b.C[t] > b.H[t - 1]) {
      s[t] = { kind: 'stop', dir, level: b.H[t] + A.tick, validTo: t + 1, slType: 'abs', slLevel: b.L[t] - A.tick, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
    } else if (dir === -1 && b.H[t] > b.H[t - 1] && b.C[t] < b.L[t - 1]) {
      s[t] = { kind: 'stop', dir, level: b.L[t] - A.tick, validTo: t + 1, slType: 'abs', slLevel: b.H[t] + A.tick, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
    }
  }
  return { b, s };
}

// P09 three-bar pullback
function sigP09(A, tf, dir) {
  const b = A.bars(tf), sma = SMA50(b), s = newSigs(b.n);
  for (let t = 3; t < b.n; t++) {
    if (dir === 1) {
      if (b.C[t] > sma[t] && bear(b, t - 3) && bear(b, t - 2) && bear(b, t - 1) && bull(b, t)) {
        const sl = Math.min(b.L[t - 3], b.L[t - 2], b.L[t - 1], b.L[t]) - A.tick;
        s[t] = { kind: 'stop', dir, level: b.H[t] + A.tick, validTo: t + 1, slType: 'abs', slLevel: sl, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
      }
    } else if (b.C[t] < sma[t] && bull(b, t - 3) && bull(b, t - 2) && bull(b, t - 1) && bear(b, t)) {
      const sl = Math.max(b.H[t - 3], b.H[t - 2], b.H[t - 1], b.H[t]) + A.tick;
      s[t] = { kind: 'stop', dir, level: b.L[t] - A.tick, validTo: t + 1, slType: 'abs', slLevel: sl, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
    }
  }
  return { b, s };
}

// P10 NR7
function sigP10(A, tf, dir) {
  const b = A.bars(tf), sma = SMA50(b), s = newSigs(b.n);
  for (let t = 6; t < b.n; t++) {
    const r = b.H[t] - b.L[t];
    let mn = Infinity;
    for (let i = 1; i <= 6; i++) mn = Math.min(mn, b.H[t - i] - b.L[t - i]);
    if (!(r < mn)) continue;
    if (dir === 1 && b.C[t] > sma[t]) {
      s[t] = { kind: 'stop', dir, level: b.H[t] + A.tick, validTo: t + 1, slType: 'abs', slLevel: b.L[t] - A.tick, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
    } else if (dir === -1 && b.C[t] < sma[t]) {
      s[t] = { kind: 'stop', dir, level: b.L[t] - A.tick, validTo: t + 1, slType: 'abs', slLevel: b.H[t] + A.tick, tpType: 'R', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
    }
  }
  return { b, s };
}

// P11 Colby RSI(5) daily long
function sigP11(A) {
  const b = A.bars('1d'), r = RSI(b, 5), s = newSigs(b.n);
  const exitInd = new Uint8Array(b.n);
  for (let k = 0; k < b.n; k++) exitInd[k] = r[k] > 70 ? 1 : 0;
  for (let t = 0; t < b.n; t++) if (r[t] < 30) s[t] = { kind: 'market', dir: 1, slType: null, tpType: null, timeBars: null, dayEnd: null, exitInd };
  return { b, s };
}

// P12 Colby CCI daily
function sigP12(A, n, dir) {
  const b = A.bars('1d'), c = CCI(b, n), s = newSigs(b.n);
  const lvl = n === 14 ? (dir === 1 ? 100 : -100) : 0;
  const exitInd = new Uint8Array(b.n);
  for (let k = 0; k < b.n; k++) exitInd[k] = dir === 1 ? (c[k] < lvl ? 1 : 0) : (c[k] > lvl ? 1 : 0);
  for (let t = 1; t < b.n; t++) {
    const ok = dir === 1 ? (c[t - 1] <= lvl && c[t] > lvl) : (c[t - 1] >= lvl && c[t] < lvl);
    if (ok) s[t] = { kind: 'market', dir, slType: null, tpType: null, timeBars: null, dayEnd: null, exitInd };
  }
  return { b, s };
}

// P13 sell-side sweep under swing lows (1h, long)
function sigP13(A) {
  const b = A.bars('1h'), atr = ATR14(b), s = newSigs(b.n);
  const sw = memo(b, 'psw' + false, () => swings(b.L, false));
  for (let sb = 3; sb + 2 < b.n; sb++) {
    let ref = -Infinity, found = false;
    let runMin = Math.min(b.L[sb - 2], b.L[sb - 1]); // min L[j+1..sb-1] for j = sb-3
    for (let j = sb - 3; j >= 0 && j >= sb - 50; j--) {
      if (sw[j] && runMin >= b.L[j] && b.L[sb] < b.L[j]) {
        found = true;
        if (b.L[j] > ref) ref = b.L[j];
      }
      runMin = Math.min(runMin, b.L[j]);
    }
    if (!found) continue;
    if (b.C[sb] > ref && b.C[sb + 1] > ref && b.C[sb + 2] > ref) s[sb + 2] = defaultSpec(1, atr[sb + 2]);
  }
  return { b, s };
}

// P14 TD Sequential (ATAS version)
function sigP14(A, tf, num, dir) {
  const b = A.bars(tf), atr = ATR14(b), { Up, Dn } = TD(b), s = newSigs(b.n);
  for (let t = 0; t < b.n; t++) {
    if (dir === -1 && Up[t] === num) s[t] = defaultSpec(-1, atr[t]);
    if (dir === 1 && Dn[t] === num) s[t] = defaultSpec(1, atr[t]);
  }
  return { b, s };
}

// P15 Crabel EE2 (first 5m bar of the UTC day)
function sigP15(A, dir) {
  const b = A.bars('5m'), atr = ATR14(b), s = newSigs(b.n);
  const first = new Map();
  for (let k = 0; k < b.n; k++) if (b.to[k] % DAY === 0) first.set(b.to[k] / DAY, k);
  for (const [d, f] of first) {
    const R = b.H[f] - b.L[f];
    if (!(R > 0)) continue;
    let ok;
    if (dir === 1) ok = b.O[f] <= b.L[f] + 0.25 * R && b.C[f] >= b.H[f] - 0.25 * R;
    else ok = b.O[f] >= b.H[f] - 0.25 * R && b.C[f] <= b.L[f] + 0.25 * R;
    if (!ok) continue;
    let sum = 0, all = true;
    for (let i = 1; i <= 10; i++) { const k = first.get(d - i); if (k === undefined) { all = false; break; } sum += b.V[k]; }
    if (!all) continue;
    if (!(10 * b.V[f] > sum)) continue;
    let last = f;
    while (last + 1 < b.n && Math.floor(b.to[last + 1] / DAY) === d) last++;
    if (last === f) continue;
    s[f] = { kind: 'stop', dir, level: dir === 1 ? b.H[f] + A.tick : b.L[f] - A.tick, validTo: last, slType: 'atr', atr: atr[f], tpType: 'atrmul', tpMul: 1.5, timeBars: 24, dayEnd: null, exitInd: null };
  }
  return { b, s };
}

// ------------------------------------------------------------------ simulator (2.4 - 2.6)
function simulate(b, sigs, win, F, meta) {
  const { n, dur, to, O, H, L, C } = b;
  const trades = [];
  let pos = null, ord = null;
  const inWin = (tc) => tc >= win.start && tc < win.end;

  function open(p, price, fromOrder) {
    p.entry = price; p.fromOrder = fromOrder;
    let sl = null, R = null;
    if (p.slType === 'atr') sl = price - p.dir * p.atr;
    else if (p.slType === 'abs') sl = p.slLevel;
    if (sl !== null) { R = p.dir * (price - sl); if (!(R > 0)) return false; }
    let tp = null;
    if (p.tpType === 'atrmul') tp = price + p.dir * p.tpMul * p.atr;
    else if (p.tpType === 'R') tp = price + p.dir * p.tpMul * R;
    else if (p.tpType === 'abs') tp = p.tpLevel;
    if (tp !== null && !(p.dir * (tp - price) > 0)) return false;
    p.sl = sl; p.tp = tp;
    return true;
  }
  function close(k, price, time, reason) {
    const p = pos; pos = null;
    const gross = p.dir * (price / p.entry - 1);
    const fund = p.dir * fundingSum(F, to[p.entryBar], time);
    let N;
    if (p.timeBars) N = p.timeBars;
    else if (p.dayEnd !== null && p.dayEnd !== undefined) N = p.dayEnd - p.entryBar + 1;
    else N = Math.round((time - to[p.entryBar]) / dur);
    trades.push({
      id: meta.id, asset: meta.asset,
      part: win.split == null ? 'all' : (p.sigTClose < win.split ? 'research' : 'holdout'),
      signal_t_close: p.sigTClose, sigBar: p.sigBar, entryBar: p.entryBar, exitBar: k,
      entry_time: to[p.entryBar], entry_price: p.entry, exit_time: time, exit_price: price, exit_reason: reason,
      sl: p.sl, tp: p.tp, gross, fund,
      net_015: gross - fund - 2 * COSTS.c015, net_005: gross - fund - 2 * COSTS.c005, net_0: gross - fund,
      forced_end: reason === 'forced_end' ? 1 : 0, side: p.dir,
      N, slFrac: p.sl === null ? null : p.sl / p.entry - 1, tpFrac: p.tp === null ? null : p.tp / p.entry - 1,
    });
  }

  for (let k = 0; k < n; k++) {
    // A: scheduled market entry at open_k
    if (pos && pos.entry === undefined && pos.entryBar === k) {
      if (!open(pos, O[k], false)) pos = null;
    }
    // B: pending order fill on bar k
    if (!pos && ord && k >= ord.validFrom && k <= ord.validTo) {
      let fill = null;
      const d = ord.dir;
      if (ord.kind === 'stop') {
        if (d === 1) { if (H[k] >= ord.level) fill = Math.max(O[k], ord.level); }
        else if (L[k] <= ord.level) fill = Math.min(O[k], ord.level);
      } else if (ord.kind === 'limit_side' && ord.sideOK(k)) {
        if (d === 1) { if (L[k] <= ord.level) fill = Math.min(O[k], ord.level); }
        else if (H[k] >= ord.level) fill = Math.max(O[k], ord.level);
      }
      if (fill !== null) {
        const p = Object.assign({}, ord);
        ord = null; // used (filled, or removed if invalid)
        if (p.sigAtFill) { p.sigTClose = to[k]; p.sigBar = k - 1; }
        p.entryBar = k;
        if ((!p.sigAtFill || inWin(p.sigTClose)) && open(p, fill, true)) pos = p;
      }
    }
    // C: exits on bar k
    if (pos && pos.entry !== undefined && k >= pos.entryBar) {
      const d = pos.dir;
      if (pos.exitAtOpen === k) close(k, O[k], to[k], 'indicator');
      else {
        const first = k === pos.entryBar && pos.fromOrder;
        let done = false;
        if (pos.sl !== null && (d === 1 ? L[k] <= pos.sl : H[k] >= pos.sl)) {
          const px = first ? pos.sl : (d === 1 ? Math.min(O[k], pos.sl) : Math.max(O[k], pos.sl));
          close(k, px, to[k] + dur, 'sl'); done = true;
        }
        if (!done && pos.tp !== null && (d === 1 ? H[k] >= pos.tp : L[k] <= pos.tp)) {
          const px = first ? pos.tp : (d === 1 ? Math.max(O[k], pos.tp) : Math.min(O[k], pos.tp));
          close(k, px, to[k] + dur, 'tp'); done = true;
        }
        if (!done && pos.timeBars && k === pos.entryBar + pos.timeBars - 1) { close(k, C[k], to[k] + dur, 'time'); done = true; }
        if (!done && pos.dayEnd !== null && pos.dayEnd !== undefined && k === pos.dayEnd) { close(k, C[k], to[k] + dur, 'day_end'); done = true; }
        if (!done && pos.exitInd && pos.exitInd[k]) {
          if (k + 1 < n) pos.exitAtOpen = k + 1;
          else { close(k, C[k], to[k] + dur, 'forced_end'); done = true; }
        }
        if (!done && k === n - 1) close(k, C[k], to[k] + dur, 'forced_end');
      }
    }
    // D: order whose last bar is k is removed at close of k
    if (ord && k >= ord.validTo) ord = null;
    // E: new signal at close of k
    if (!pos && !ord && sigs[k]) {
      const sp = sigs[k];
      if (sp.kind === 'limit_side') {
        if (k + 1 < n && to[k + 1] === to[k] + dur) ord = Object.assign({}, sp, { validFrom: k + 1 });
      } else {
        const stc = to[k] + dur;
        if (inWin(stc) && k + 1 < n && to[k + 1] === stc) {
          if (sp.kind === 'market') pos = Object.assign({}, sp, { entryBar: k + 1, sigTClose: stc, sigBar: k });
          else ord = Object.assign({}, sp, { validFrom: k + 1, sigTClose: stc, sigBar: k });
        }
      }
    }
  }
  return trades;
}

// ------------------------------------------------------------------ statistics
function lgamma(z) {
  const g = 7;
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * z))) - lgamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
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
function ibeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
  return 1 - bt * betacf(b, a, 1 - x) / b;
}
// one-sided p = 1 - F_{t,df}(t)
function pOneSided(t, df) {
  const ib = ibeta(df / (df + t * t), df / 2, 0.5);
  return t > 0 ? 0.5 * ib : 1 - 0.5 * ib;
}
function tstats(arr) {
  const n = arr.length;
  if (n === 0) return { n, mean: null, t: null, p: 1 };
  let s = 0; for (const x of arr) s += x;
  const mean = s / n;
  if (n < 2) return { n, mean, t: null, p: 1 };
  let v = 0; for (const x of arr) v += (x - mean) * (x - mean);
  const sd = Math.sqrt(v / (n - 1));
  if (!(sd > 0)) return { n, mean, t: null, p: 1 };
  const t = mean / (sd / Math.sqrt(n));
  return { n, mean, t, p: pOneSided(t, n - 1) };
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
function summarize(tr) {
  const st = tstats(tr.map((x) => x.net_015));
  return {
    n: tr.length,
    mean_gross: mean(tr.map((x) => x.gross)),
    mean_net_015: st.mean, mean_net_005: mean(tr.map((x) => x.net_005)), mean_net_0: mean(tr.map((x) => x.net_0)),
    mean_fund: mean(tr.map((x) => x.fund)),
    t: st.t, p: st.p,
    win_rate: tr.length ? tr.filter((x) => x.net_015 > 0).length / tr.length : null,
  };
}

// ------------------------------------------------------------------ random baseline (section 6)
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomTrade(b, F, e, dir, N, slFrac, tpFrac) {
  const { O, H, L, C, to, dur } = b;
  const entry = O[e];
  const sl = slFrac === null ? null : entry * (1 + slFrac);
  const tp = tpFrac === null ? null : entry * (1 + tpFrac);
  let px = null, time = null;
  for (let k = e; k <= e + N - 1; k++) {
    if (sl !== null && (dir === 1 ? L[k] <= sl : H[k] >= sl)) { px = dir === 1 ? Math.min(O[k], sl) : Math.max(O[k], sl); time = to[k] + dur; break; }
    if (tp !== null && (dir === 1 ? H[k] >= tp : L[k] <= tp)) { px = dir === 1 ? Math.max(O[k], tp) : Math.min(O[k], tp); time = to[k] + dur; break; }
    if (k === e + N - 1) { px = C[k]; time = to[k] + dur; }
  }
  const gross = dir * (px / entry - 1);
  const fund = dir * fundingSum(F, to[e], time);
  return gross - fund - 2 * COSTS.c015;
}
function randomBaseline(b, F, trades, win, varNum) {
  const parts = [
    { name: 'research', lo: win.start, hi: win.split },
    { name: 'holdout', lo: win.split, hi: win.end },
  ].map((p) => ({
    ...p,
    tr: trades.filter((x) => x.part === p.name).sort((x, y) => x.entry_time - y.entry_time),
    a: lowerBound(b.to, p.lo), z: lowerBound(b.to, p.hi) - 1,
  }));
  const means = { research: [], holdout: [] };
  for (let rep = 0; rep < 100; rep++) {
    const rng = mulberry32(20261202 + varNum * 1000 + rep);
    for (const p of parts) {
      let s = 0, cnt = 0;
      for (const tr of p.tr) {
        const r = rng();
        const hiIdx = Math.min(p.z, b.n - tr.N);
        const nc = hiIdx - p.a + 1;
        if (nc <= 0) continue;
        const e = p.a + Math.floor(r * nc);
        s += randomTrade(b, F, e, tr.side, tr.N, tr.slFrac, tr.tpFrac); cnt++;
      }
      if (cnt) means[p.name].push(s / cnt);
    }
  }
  const realR = mean(parts[0].tr.map((x) => x.net_015));
  const realH = mean(parts[1].tr.map((x) => x.net_015));
  return {
    research_mean_net_015: mean(means.research),
    holdout_mean_net_015: mean(means.holdout),
    share_random_ge_real_research: realR === null || !means.research.length ? null : means.research.filter((m) => m >= realR).length / means.research.length,
    share_random_ge_real_holdout: realH === null || !means.holdout.length ? null : means.holdout.filter((m) => m >= realH).length / means.holdout.length,
  };
}

// ------------------------------------------------------------------ assets
function makeAsset(name, baseFile, baseDur, fundFile, oiFile, tick, win) {
  const base = loadBase(baseFile, baseDur);
  const cache = {};
  const A = {
    name, tick, win, base,
    bars(tf) { if (!cache[tf]) cache[tf] = aggregate(base, TFMS[tf]); return cache[tf]; },
    days: buildDays(base),
    F: loadFunding(fundFile),
    oiSnap: loadOI(oiFile),
    oi(tf) { const b = A.bars(tf); return memo(b, 'oi', () => oiForBars(b, A.oiSnap)); },
  };
  return A;
}

// ------------------------------------------------------------------ variants (section 9)
const V = [];
const add = (id, pattern, direction, tf, family, build) => V.push({ num: V.length + 1, id, pattern, direction, tf, family, build });
for (const tf of ['1h', '4h']) for (const d of [1, -1]) add(`P01_${d === 1 ? 'long' : 'short'}_${tf}`, 'P01', d, tf, 'A', (A) => sigP01(A, tf, d));
for (const src of ['OI', 'RSI']) for (const tf of ['1h', '4h']) for (const mode of ['EXH', 'ABS']) for (const d of [1, -1]) {
  add(`P02_${src}_${mode}_${d === 1 ? 'long' : 'short'}_${tf}`, 'P02', d, tf, src === 'OI' ? 'B' : 'A', (A) => sigP02(A, tf, src, mode, d));
}
for (const d of [1, -1]) add(`P03_${d === 1 ? 'long' : 'short'}_30m`, 'P03', d, '30m', 'A', (A) => sigP03(A, d));
for (const d of [1, -1]) add(`P04_${d === 1 ? 'long' : 'short'}_15m`, 'P04', d, '15m', 'A', (A) => sigP04(A, d));
add('P05_short_1d', 'P05', -1, '1d', 'A', (A) => sigP05(A));
for (const d of [1, -1]) add(`P06_${d === 1 ? 'long' : 'short'}_30m`, 'P06', d, '30m', 'A', (A) => sigP06(A, d));
for (const d of [1, -1]) add(`P07_${d === 1 ? 'long' : 'short'}_30m`, 'P07', d, '30m', 'A', (A) => sigP07(A, d));
for (const d of [1, -1]) add(`P08_${d === 1 ? 'long' : 'short'}_1d`, 'P08', d, '1d', 'A', (A) => sigP08(A, d));
for (const tf of ['1h', '4h']) for (const d of [1, -1]) add(`P09_${d === 1 ? 'long' : 'short'}_${tf}`, 'P09', d, tf, 'A', (A) => sigP09(A, tf, d));
for (const tf of ['1h', '4h']) for (const d of [1, -1]) add(`P10_${d === 1 ? 'long' : 'short'}_${tf}`, 'P10', d, tf, 'A', (A) => sigP10(A, tf, d));
add('P11_long_1d', 'P11', 1, '1d', 'A', (A) => sigP11(A));
for (const n of [14, 2]) for (const d of [1, -1]) add(`P12_CCI${n}_${d === 1 ? 'long' : 'short'}_1d`, 'P12', d, '1d', 'A', (A) => sigP12(A, n, d));
add('P13_long_1h', 'P13', 1, '1h', 'A', (A) => sigP13(A));
for (const num of [9, 13]) for (const tf of ['1h', '4h']) for (const d of [1, -1]) add(`P14_${num}_${d === 1 ? 'long' : 'short'}_${tf}`, 'P14', d, tf, 'A', (A) => sigP14(A, tf, num, d));
for (const d of [1, -1]) add(`P15_${d === 1 ? 'long' : 'short'}_5m`, 'P15', d, '5m', 'A', (A) => sigP15(A, d));

// ------------------------------------------------------------------ main
function main() {
  const t0 = Date.now();
  if (V.length !== 55) throw new Error('variant count ' + V.length);
  const END = U('2026-12-01');
  const BTC = makeAsset('BTC', BIG + '/btcusdt_perp_5m_vision.csv', 300000, BIG + '/btcusdt_binance_perp_funding_20261130.csv',
    BIG + '/btcusdt_perp_metrics_5m_vision.csv', 0.1,
    { A: { start: U('2020-03-01'), end: END, split: U('2024-11-21') }, B: { start: U('2020-10-01'), end: END, split: U('2025-01-24') } });
  const ETH = makeAsset('ETH', BIG + '/ethusdt_binance_perp_15m_20261130.csv.gz', 900000, BIG + '/ethusdt_binance_perp_funding_20261130.csv',
    BIG + '/combo/ethusdt_perp_metrics_5m_vision.csv', 0.01,
    { A: { start: U('2020-03-01'), end: END, split: null }, B: { start: U('2022-01-01'), end: END, split: null } });
  const SOL = makeAsset('SOL', BIG + '/solusdt_binance_perp_15m_20261130.csv.gz', 900000, BIG + '/solusdt_binance_perp_funding_20261130.csv',
    BIG + '/combo/solusdt_perp_metrics_5m_vision.csv', 0.001,
    { A: { start: U('2020-11-15'), end: END, split: null }, B: { start: U('2022-01-01'), end: END, split: null } });
  console.log('loaded', (Date.now() - t0) / 1000, 's; BTC 5m rows', BTC.base.n, 'ETH 15m', ETH.base.n, 'SOL 15m', SOL.base.n);

  const data = {
    btc_5m_rows: BTC.base.n, btc_misaligned_rows: BTC.base.misaligned, eth_15m_rows: ETH.base.n, sol_15m_rows: SOL.base.n,
    btc_complete_days: BTC.days.size, eth_complete_days: ETH.days.size, sol_complete_days: SOL.days.size,
    bars: {},
  };
  for (const tf of ['5m', '15m', '30m', '1h', '4h', '1d']) data.bars['BTC_' + tf] = BTC.bars(tf).n;
  for (const tf of ['15m', '30m', '1h', '4h', '1d']) { data.bars['ETH_' + tf] = ETH.bars(tf).n; data.bars['SOL_' + tf] = SOL.bars(tf).n; }

  const allTrades = [];
  const recs = [];
  for (const v of V) {
    const per = {};
    for (const A of [BTC, ETH, SOL]) {
      if (v.pattern === 'P15' && A.name !== 'BTC') { per[A.name] = null; continue; }
      const { b, s } = v.build(A);
      const tr = simulate(b, s, A.win[v.family], A.F, { id: v.id, asset: A.name });
      const nSig = s.reduce((acc, x) => acc + (x ? 1 : 0), 0);
      per[A.name] = { b, tr, nSig };
      allTrades.push(...tr);
    }
    const btr = per.BTC.tr;
    const R = summarize(btr.filter((x) => x.part === 'research'));
    const Hd = summarize(btr.filter((x) => x.part === 'holdout'));
    const coin = (c) => {
      if (!per[c]) return { n: null, mean_net_015: null, mean_net_005: null, t: null, note: 'no 5m data' };
      const s = summarize(per[c].tr);
      return { n: s.n, mean_net_015: s.mean_net_015, mean_net_005: s.mean_net_005, mean_net_0: s.mean_net_0, t: s.t, win_rate: s.win_rate };
    };
    const rnd = randomBaseline(per.BTC.b, BTC.F, btr, BTC.win[v.family], v.num);
    const exitReasons = {};
    for (const x of btr) exitReasons[x.exit_reason] = (exitReasons[x.exit_reason] || 0) + 1;
    recs.push({
      num: v.num, id: v.id, pattern: v.pattern, direction: v.direction === 1 ? 'long' : 'short', tf: v.tf, family: v.family,
      n_research: R.n, n_holdout: Hd.n,
      mean_gross: R.mean_gross, mean_net_015: R.mean_net_015, mean_net_005: R.mean_net_005, mean_net_0: R.mean_net_0, mean_fund: R.mean_fund,
      t: R.t, p: R.p, bh_significant: false, win_rate: R.win_rate,
      mean_gross_holdout: Hd.mean_gross, mean_net_holdout: Hd.mean_net_015, mean_net_005_holdout: Hd.mean_net_005, mean_net_0_holdout: Hd.mean_net_0,
      t_holdout: Hd.t, p_holdout: Hd.p, win_rate_holdout: Hd.win_rate,
      eth: coin('ETH'), sol: coin('SOL'),
      random: rnd,
      btc_signals_raw: per.BTC.nSig, btc_exit_reasons: exitReasons,
      pass_strict: false, pass_without_ethsol: false, pass_lenient: false,
    });
    console.log(v.num, v.id, 'res n', R.n, 'mean', R.mean_net_015 === null ? null : R.mean_net_015.toFixed(5), 't', R.t === null ? null : R.t.toFixed(2), '| hold n', Hd.n, '| eth', per.ETH ? per.ETH.tr.length : '-', 'sol', per.SOL ? per.SOL.tr.length : '-');
  }

  // Benjamini-Hochberg over all 55 (research p at 0.15%)
  const m = recs.length;
  const sorted = recs.map((r) => r.p).map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p);
  let kStar = 0;
  for (let k = 1; k <= m; k++) if (sorted[k - 1].p <= 0.05 * k / m) kStar = k;
  for (let k = 0; k < kStar; k++) recs[sorted[k].i].bh_significant = true;
  const bhThreshold = kStar > 0 ? 0.05 * kStar / m : null;

  for (const r of recs) {
    const minN = r.tf === '1d' ? 30 : 100;
    const c1 = r.mean_net_015 !== null && r.mean_net_015 > 0 && r.bh_significant;
    const c2 = r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.t_holdout !== null && r.t_holdout >= 2 && r.n_holdout >= minN;
    const c3 = r.eth.n > 0 && r.sol.n > 0 && r.eth.mean_net_015 > 0 && r.sol.mean_net_015 > 0;
    r.criteria = { research: c1, holdout: c2, eth_sol: r.pattern === 'P15' ? null : c3 };
    r.pass_strict = r.pattern === 'P15' ? false : (c1 && c2 && c3);
    r.pass_without_ethsol = r.pattern === 'P15' ? (c1 && c2) : false;
    r.pass_lenient = r.mean_net_015 !== null && r.mean_net_015 > 0 && r.mean_net_holdout !== null && r.mean_net_holdout > 0 && r.n_holdout >= 100;
  }

  // sanity checks
  const numFields = ['signal_t_close', 'entry_time', 'entry_price', 'exit_time', 'exit_price', 'gross', 'fund', 'net_015', 'net_005', 'net_0'];
  let nanCount = 0, badEntry = 0, badExit = 0, badSLside = 0;
  for (const x of allTrades) {
    for (const f of numFields) if (!Number.isFinite(x[f])) nanCount++;
    if (!(x.entryBar > x.sigBar) || !(x.entry_time >= x.signal_t_close)) badEntry++;
    if (!(x.exit_time > x.entry_time) && !(x.exit_reason !== 'indicator' && x.exit_time >= x.entry_time)) badExit++;
    if (x.sl !== null && !(x.side * (x.entry_price - x.sl) > 0)) badSLside++;
  }
  const cci2 = CCI(BTC.bars('1d'), 2);
  let cci2Odd = 0;
  for (let k = 1; k < cci2.length; k++) { const a = Math.abs(cci2[k]); if (!(a === 0 || Math.abs(a - 200 / 3) < 1e-6)) cci2Odd++; }
  const sanity = {
    total_trades: allTrades.length,
    nan_numeric_fields: nanCount,
    entries_not_after_signal_bar: badEntry,
    exits_not_after_entry: badExit,
    stop_on_wrong_side: badSLside,
    cci2_values_not_pm66_7_or_0: cci2Odd,
    t_cdf_selftest: { 'p(t=2,df=10) expect 0.036694': pOneSided(2, 10), 'p(t=1.96,df=1e6) expect 0.024998': pOneSided(1.96, 1e6), 'p(t=-1,df=5) expect 0.818391': pOneSided(-1, 5), 'p(t=3,df=2) expect 0.047733': pOneSided(3, 2) },
    variants_with_zero_btc_research_trades: recs.filter((r) => r.n_research === 0).map((r) => r.id),
    variants_with_zero_btc_holdout_trades: recs.filter((r) => r.n_holdout === 0).map((r) => r.id),
    variants_with_zero_eth_or_sol_trades: recs.filter((r) => r.pattern !== 'P15' && (r.eth.n === 0 || r.sol.n === 0)).map((r) => r.id),
    data,
  };

  const passes = recs.filter((r) => r.pass_strict).map((r) => r.id);
  const out = {
    plan: 'PREREGISTRATION_ATAS_TOP15.md', builder: 'B', m, bh_k: kStar,
    split_A: '2024-11-21T00:00:00Z', split_B: '2025-01-24T00:00:00Z',
    summary: {
      variants: m,
      bh_q: 0.05, bh_k: kStar, bh_threshold: bhThreshold,
      bh_significant: recs.filter((r) => r.bh_significant).map((r) => r.id),
      unadjusted_p_lt_005: recs.filter((r) => r.p < 0.05).map((r) => r.id),
      passes_strict: passes, passes_strict_count: passes.length,
      pass_without_ethsol: recs.filter((r) => r.pass_without_ethsol).map((r) => r.id),
      passes_lenient: recs.filter((r) => r.pass_lenient).map((r) => r.id),
      costs: { main_per_side: 0.0015, ref_per_side: [0.0005, 0] },
      generated_utc: new Date().toISOString(),
      runtime_s: (Date.now() - t0) / 1000,
      ambiguities: AMBIGUITIES,
      sanity,
    },
    variants: recs,
  };
  fs.writeFileSync(path.join(OUT, 'results_B.json'), JSON.stringify(out, null, 1));

  const cols = ['id', 'asset', 'part', 'signal_t_close', 'entry_time', 'entry_price', 'exit_time', 'exit_price', 'exit_reason', 'sl', 'tp', 'gross', 'fund', 'net_015', 'net_005', 'net_0', 'forced_end', 'side'];
  const lines = [cols.join(',')];
  for (const x of allTrades) lines.push(cols.map((c) => (x[c] === null || x[c] === undefined ? '' : String(x[c]))).join(','));
  fs.writeFileSync(path.join(OUT, 'trades_B.csv'), lines.join('\n') + '\n');
  console.log('done', (Date.now() - t0) / 1000, 's; trades', allTrades.length, 'BH k', kStar, 'passes', passes);
  console.log('sanity', JSON.stringify({ ...sanity, data: undefined }));
}

main();
