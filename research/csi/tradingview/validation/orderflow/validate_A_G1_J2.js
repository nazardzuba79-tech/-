// Independent validator: patterns A long, G1 long, J2 long on 5m and 15m BTCUSDT perp bars.
// Written only from PREREGISTRATION_ORDERFLOW_PATTERNS.md and _2.md.
'use strict';
const fs = require('fs');
const path = require('path');

const DATA = path.resolve(__dirname, '../../exports/big/btcusdt_perp_5m_vision.csv');
const OUT = path.resolve(__dirname, 'validation_results.json');
const WARMUP = 220;
const COSTS = [0, 0.05, 0.15];

// ---------- load ----------
function load() {
  const txt = fs.readFileSync(DATA, 'utf8');
  const lines = txt.split(/\r?\n/);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    const p = l.split(',');
    rows.push([+p[0], +p[1], +p[2], +p[3], +p[4], +p[5], +p[6]]);
  }
  rows.sort((a, b) => a[0] - b[0]);
  // de-duplicate by timestamp (keep first)
  const out = [];
  let dups = 0, gaps = 0;
  for (const r of rows) {
    if (out.length && out[out.length - 1][0] === r[0]) { dups++; continue; }
    if (out.length && r[0] - out[out.length - 1][0] !== 300000) gaps++;
    out.push(r);
  }
  return { rows: out, dups, gaps };
}

function toArrays(rows) {
  const n = rows.length;
  const a = { n, ms: new Float64Array(n), o: new Float64Array(n), h: new Float64Array(n), l: new Float64Array(n), c: new Float64Array(n), v: new Float64Array(n), tb: new Float64Array(n) };
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    a.ms[i] = r[0]; a.o[i] = r[1]; a.h[i] = r[2]; a.l[i] = r[3]; a.c[i] = r[4]; a.v[i] = r[5]; a.tb[i] = r[6];
  }
  return a;
}

// 15m: three complete consecutive 5m bars starting at :00/:15/:30/:45 UTC
function to15(rows) {
  const out = [];
  let dropped = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r[0] % 900000 !== 0) continue;
    if (i + 2 >= rows.length) { dropped++; continue; }
    const r1 = rows[i + 1], r2 = rows[i + 2];
    if (r1[0] !== r[0] + 300000 || r2[0] !== r[0] + 600000) { dropped++; continue; }
    out.push([r[0], r[1], Math.max(r[2], r1[2], r2[2]), Math.min(r[3], r1[3], r2[3]), r2[4], r[5] + r1[5] + r2[5], r[6] + r1[6] + r2[6]]);
  }
  return { rows: out, dropped };
}

// ---------- indicators ----------
function derive(a) {
  const n = a.n;
  const d = new Float64Array(n), cvd = new Float64Array(n), atr = new Float64Array(n).fill(NaN);
  let s = 0;
  for (let i = 0; i < n; i++) { d[i] = 2 * a.tb[i] - a.v[i]; s += d[i]; cvd[i] = s; }
  // ATR(14) Wilder: TR with previous close; seed = SMA of first 14 TRs
  const tr = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    tr[i] = i === 0 ? a.h[i] - a.l[i] : Math.max(a.h[i] - a.l[i], Math.abs(a.h[i] - a.c[i - 1]), Math.abs(a.l[i] - a.c[i - 1]));
  }
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i < 14) { sum += tr[i]; if (i === 13) atr[i] = sum / 14; }
    else atr[i] = (atr[i - 1] * 13 + tr[i]) / 14;
  }
  return { d, cvd, atr };
}

// ---------- signals ----------
function signalsA(a, x) {
  const n = a.n, sig = new Uint8Array(n);
  for (let t = 20; t < n; t++) {
    let mnL = Infinity, mnC = Infinity;
    for (let k = t - 20; k < t; k++) { if (a.l[k] < mnL) mnL = a.l[k]; if (x.cvd[k] < mnC) mnC = x.cvd[k]; }
    if (a.l[t] < mnL && !(x.cvd[t] < mnC)) sig[t] = 1;
  }
  return sig;
}

// G1 long. variant 'recentInRange': most recent earlier swing low with 10<=s-p<=100.
// variant 'immediate': the immediately preceding swing low, required 10<=s-p<=100.
function signalsG1(a, x, variant) {
  const n = a.n, sig = new Uint8Array(n);
  const isSwing = new Uint8Array(n);
  for (let s = 5; s + 5 < n; s++) {
    let ok = true;
    for (let k = s - 5; k <= s + 5 && ok; k++) if (k !== s && !(a.l[s] < a.l[k])) ok = false; // strictly lowest of 11
    if (ok) isSwing[s] = 1;
  }
  const swings = [];
  for (let s = 0; s < n; s++) if (isSwing[s]) swings.push(s);
  for (let j = 0; j < swings.length; j++) {
    const s = swings[j];
    const t = s + 5; // decision at the close of the confirming bar
    let p = -1;
    if (variant === 'immediate') {
      if (j > 0 && s - swings[j - 1] >= 10 && s - swings[j - 1] <= 100) p = swings[j - 1];
    } else {
      for (let q = j - 1; q >= 0; q--) {
        const dist = s - swings[q];
        if (dist < 10) continue;
        if (dist > 100) break;
        p = swings[q]; break;
      }
    }
    if (p < 0) continue;
    if (a.l[s] > a.l[p] && x.cvd[s] < x.cvd[p]) sig[t] = 1;
  }
  return sig;
}

// rolling 95th percentile (linear interpolation, numpy default) of previous W values
function rollingP95(vals, W) {
  const n = vals.length, res = new Float64Array(n).fill(NaN);
  const win = new Float64Array(W);
  let m = 0;
  const lb = (x) => { let lo = 0, hi = m; while (lo < hi) { const mid = (lo + hi) >> 1; if (win[mid] < x) lo = mid + 1; else hi = mid; } return lo; };
  const pos = 0.95 * (W - 1), fl = Math.floor(pos), fr = pos - fl;
  for (let t = 0; t < n; t++) {
    if (m === W) res[t] = win[fl] + fr * (win[fl + 1] - win[fl]);
    // add vals[t]
    if (m === W) { // remove vals[t-W]
      const r = lb(vals[t - W]);
      win.copyWithin(r, r + 1, m); m--;
    }
    const ins = lb(vals[t]);
    win.copyWithin(ins + 1, ins, m); win[ins] = vals[t]; m++;
  }
  return res;
}

function signalsJlong(a, x) {
  const n = a.n, sig = new Uint8Array(n);
  const absd = new Float64Array(n); for (let i = 0; i < n; i++) absd[i] = Math.abs(x.d[i]);
  const pd = rollingP95(absd, 2000), pv = rollingP95(a.v, 2000);
  for (let t = 2000; t < n; t++) {
    if (!(absd[t] > pd[t] && a.v[t] > pv[t])) continue;
    if (!(a.c[t] > a.o[t] && x.d[t] > 0)) continue;
    const rg = a.h[t] - a.l[t];
    if (!(rg > a.h[t - 1] - a.l[t - 1] && rg > a.h[t - 2] - a.l[t - 2])) continue;
    sig[t] = 1;
  }
  return sig;
}

// ---------- trades ----------
// standard trade: long, entry open[t+1], stop entry-ATR[t], target entry+1.5ATR[t], stop first, time exit close[t+24]
function tradesStandard(a, x, sig, startT) {
  const n = a.n, trades = [];
  let busyUntil = -1;
  for (let t = startT; t + 24 < n; t++) {
    if (!sig[t] || t < busyUntil) continue;
    const A = x.atr[t]; if (!(A > 0)) continue;
    const e = a.o[t + 1], stop = e - A, tgt = e + 1.5 * A;
    let exit = NaN, xb = -1, why = '';
    for (let k = t + 1; k <= t + 24; k++) {
      if (a.l[k] <= stop) { exit = stop; xb = k; why = 'stop'; break; }
      if (a.h[k] >= tgt) { exit = tgt; xb = k; why = 'target'; break; }
    }
    if (xb < 0) { exit = a.c[t + 24]; xb = t + 24; why = 'time'; }
    trades.push({ t, entry: e, exit, xb, why, grossPct: (exit / e - 1) * 100 });
    busyUntil = xb; // a new signal at the close of the exit bar or later may be taken
  }
  return trades;
}

// J2: buy limit at 50% of signal bar, valid bars t+1..t+6; stop at signal low; target entry+1.5*risk; time exit close[t+24]
function tradesJ2(a, sig, startT) {
  const n = a.n, trades = [];
  let busyUntil = -1, unfilled = 0;
  for (let t = startT; t + 24 < n; t++) {
    if (!sig[t] || t < busyUntil) continue;
    const lim = (a.h[t] + a.l[t]) / 2, stop = a.l[t];
    let f = -1, e = NaN, atOpen = false;
    for (let k = t + 1; k <= t + 6; k++) {
      if (a.o[k] <= lim) { f = k; e = a.o[k]; atOpen = true; break; }
      if (a.l[k] <= lim) { f = k; e = lim; break; }
    }
    if (f < 0) { unfilled++; busyUntil = t + 6; continue; }
    const risk = e - stop;
    if (!(risk > 0)) { // filled at/below the stop level: stopped immediately at the fill price
      trades.push({ t, f, entry: e, exit: e, xb: f, why: 'stop@fill', grossPct: 0 }); busyUntil = f; continue;
    }
    const tgt = e + 1.5 * risk;
    let exit = NaN, xb = -1, why = '';
    for (let k = f; k <= t + 24; k++) {
      if (a.l[k] <= stop) { exit = stop; xb = k; why = 'stop'; break; }
      const canTarget = k > f || atOpen; // intra-bar fill: the bar's high may predate the fill
      if (canTarget && a.h[k] >= tgt) { exit = tgt; xb = k; why = 'target'; break; }
    }
    if (xb < 0) { exit = a.c[t + 24]; xb = t + 24; why = 'time'; }
    trades.push({ t, f, entry: e, exit, xb, why, grossPct: (exit / e - 1) * 100 });
    busyUntil = xb;
  }
  return { trades, unfilled };
}

function summarize(trades, split) {
  const part = (arr) => {
    const r = { trades: arr.length };
    for (const c of COSTS) {
      const net = arr.map((q) => q.grossPct - 2 * c);
      r['avg_cost' + c] = arr.length ? net.reduce((s, v) => s + v, 0) / arr.length : NaN;
      r['win_cost' + c] = arr.length ? (100 * net.filter((v) => v > 0).length) / arr.length : NaN;
    }
    r.exits = arr.reduce((m, q) => { m[q.why] = (m[q.why] || 0) + 1; return m; }, {});
    return r;
  };
  return { research: part(trades.filter((q) => q.t < split)), holdout: part(trades.filter((q) => q.t >= split)) };
}

function run(label, rows) {
  const a = toArrays(rows), x = derive(a);
  const split = WARMUP + Math.floor(0.7 * (a.n - WARMUP));
  const out = { timeframe: label, bars: a.n, first: new Date(a.ms[0]).toISOString(), last: new Date(a.ms[a.n - 1]).toISOString(), splitBar: split, splitTime: new Date(a.ms[split]).toISOString(), rules: {} };
  out.rules.A_long = summarize(tradesStandard(a, x, signalsA(a, x), WARMUP), split);
  out.rules.G1_long = summarize(tradesStandard(a, x, signalsG1(a, x, 'recentInRange'), WARMUP), split);
  out.rules.G1_long_variant_immediatePrev = summarize(tradesStandard(a, x, signalsG1(a, x, 'immediate'), WARMUP), split);
  const j = tradesJ2(a, signalsJlong(a, x), WARMUP);
  out.rules.J2_long = summarize(j.trades, split);
  out.rules.J2_long.unfilledSignals = j.unfilled;
  return out;
}

const L = load();
console.log('5m rows', L.rows.length, 'dups', L.dups, 'gaps', L.gaps);
const r5 = run('5m', L.rows);
const R15 = to15(L.rows);
console.log('15m rows', R15.rows.length, 'dropped incomplete groups', R15.dropped);
const r15 = run('15m', R15.rows);
const res = { data: { rows5: L.rows.length, dups: L.dups, gaps5: L.gaps, rows15: R15.rows.length, dropped15: R15.dropped }, results: [r5, r15] };
fs.writeFileSync(OUT, JSON.stringify(res, null, 2));
for (const r of [r5, r15]) {
  console.log(`\n== ${r.timeframe} bars=${r.bars} ${r.first}..${r.last} split@${r.splitBar} ${r.splitTime}`);
  for (const [k, v] of Object.entries(r.rules)) {
    const f = (p) => `n=${p.trades} avg0=${p.avg_cost0.toFixed(4)} win0=${p.win_cost0.toFixed(1)} avg.05=${p.avg_cost0.toFixed(4) && p['avg_cost0.05'].toFixed(4)} avg.15=${p['avg_cost0.15'].toFixed(4)} ${JSON.stringify(p.exits)}`;
    console.log(k.padEnd(34), 'R:', f(v.research), '\n'.padEnd(36), 'H:', f(v.holdout), v.unfilledSignals !== undefined ? `unfilled=${v.unfilledSignals}` : '');
  }
}
