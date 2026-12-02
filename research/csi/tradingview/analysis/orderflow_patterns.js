// Order-flow patterns on 5m and 15m bars of the Binance BTCUSDT perpetual.
// Part 1: PREREGISTRATION_ORDERFLOW_PATTERNS.md (patterns A-G). Part 2: PREREGISTRATION_ORDERFLOW_PATTERNS_2.md (patterns H-R).
// Every rule is a list of signal bars (+1 long / -1 short) decided at the close of bar i using bars <= i only.
// Standard trade: entry at the open of bar i+1, stop 1 ATR(14), target 1.5 ATR, both checked on bars i+1..i+24 (stop first if both),
// else exit at the close of bar i+24; one open trade per rule. Rule J2 uses its own limit entry, described in part 2.
// Usage (from research/csi/tradingview): node analysis/orderflow_patterns.js exports/big analysis/results_orderflow_patterns.json
'use strict';
const fs = require('fs');
const path = require('path');
const [dir, outPath] = process.argv.slice(2);
const M5 = 5 * 60e3, DAY = 864e5;
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const mt = fs.readFileSync(path.join(dir, 'btcusdt_perp_metrics_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).filter((r) => r[1] > 0);
const oiAt = new Map(mt.map((r) => [Math.round(r[0] / 60e3) * 60e3, r[1]]));

// ---- previous-day volume profile from 5m bars (rule R): POC and 70% value area, bins of 0.1% of the day's first open
const profile = new Map(); // day start ms -> {vah, val, poc}
{
  const byDay = new Map();
  for (const r of kl) { const d = Math.floor(r[0] / DAY) * DAY; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); }
  for (const [d, rows] of byDay) {
    if (rows.length < 288) continue; // complete days only
    const step = rows[0][1] * 0.001; const bins = new Map();
    for (const r of rows) { const tp = (r[2] + r[3] + r[4]) / 3; const b = Math.floor(tp / step); bins.set(b, (bins.get(b) || 0) + r[5]); }
    const keys = [...bins.keys()].sort((a, b) => a - b); let poc = keys[0]; for (const k of keys) if (bins.get(k) > bins.get(poc)) poc = k;
    const total = keys.reduce((s, k) => s + bins.get(k), 0); let lo = poc, hi = poc, acc = bins.get(poc);
    while (acc < 0.7 * total) { const up = bins.get(hi + 1) || 0, dn = bins.get(lo - 1) || 0; if (up === 0 && dn === 0) { if (hi < keys[keys.length - 1]) hi++; else if (lo > keys[0]) lo--; else break; continue; } if (up >= dn) { hi++; acc += up; } else { lo--; acc += dn; } }
    profile.set(d + DAY, { val: lo * step, vah: (hi + 1) * step, poc: (poc + 0.5) * step }); // used on the NEXT day
  }
}

function bars(step) {
  const out = []; let cur = null, cnt = 0; const need = step / M5;
  for (const r of kl) { const b = Math.floor(r[0] / step) * step; if (!cur || cur.t !== b) { if (cur && cnt === need) out.push(cur); cur = { t: b, o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], tb: r[6] }; cnt = 1; } else { if (r[2] > cur.h) cur.h = r[2]; if (r[3] < cur.l) cur.l = r[3]; cur.c = r[4]; cur.v += r[5]; cur.tb += r[6]; cnt++; } }
  if (cur && cnt === need) out.push(cur);
  return out;
}
// rolling percentile of the previous w values (sorted window)
function rollingPct(x, w, q) {
  const out = new Array(x.length).fill(null); const win = [];
  const ins = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } win.splice(lo, 0, v); };
  const del = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } win.splice(lo, 1); };
  for (let i = 0; i < x.length; i++) { if (win.length === w) out[i] = win[Math.min(w - 1, Math.floor(q * w))]; ins(x[i]); if (win.length > w) del(x[i - w]); }
  return out;
}

function analyse(B, step) {
  const N = B.length; const o = B.map((b) => b.o), h = B.map((b) => b.h), l = B.map((b) => b.l), c = B.map((b) => b.c), v = B.map((b) => b.v);
  const delta = B.map((b) => 2 * b.tb - b.v); const dp = B.map((b, i) => (b.v > 0 ? delta[i] / b.v : 0));
  const cvd = new Array(N); { let s = 0; for (let i = 0; i < N; i++) { s += delta[i]; cvd[i] = s; } }
  const oi = B.map((b) => { const x = oiAt.get(b.t + step); return x === undefined ? null : x; });
  const rng = B.map((b) => b.h - b.l);
  const atr = new Array(N).fill(null); { let a = null, sum = 0; for (let i = 1; i < N; i++) { const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])); if (a === null) { sum += tr; if (i === 14) { a = sum / 14; atr[i] = a; } } else { a = (a * 13 + tr) / 14; atr[i] = a; } } }
  const meanPrev = (arr, i, n) => { let t = 0; for (let k = i - n; k < i; k++) t += arr[k]; return t / n; };
  const minPrev = (arr, i, n) => { let m = Infinity; for (let k = i - n; k < i; k++) if (arr[k] < m) m = arr[k]; return m; };
  const maxPrev = (arr, i, n) => { let m = -Infinity; for (let k = i - n; k < i; k++) if (arr[k] > m) m = arr[k]; return m; };
  const medPrev = (arr, i, n) => { const s = arr.slice(i - n, i).sort((a, b) => a - b); return (s[(n - 1) >> 1] + s[n >> 1]) / 2; };
  const zPast = (x, i) => { if (i < 200 || x[i] === null) return null; let m = 0, q = 0; for (let k = i - 200; k < i; k++) { if (x[k] === null) return null; m += x[k]; q += x[k] * x[k]; } m /= 200; const sd = Math.sqrt(Math.max(0, q / 200 - m * m)); return sd > 0 ? (x[i] - m) / sd : null; };
  const dcvd12 = cvd.map((x, i) => (i >= 12 ? x - cvd[i - 12] : null));
  const r12 = c.map((x, i) => (i >= 12 ? Math.log(x / c[i - 12]) : null));
  const o12 = oi.map((x, i) => (i >= 12 && x !== null && oi[i - 12] !== null ? x / oi[i - 12] - 1 : null));
  const zc = new Array(N).fill(null), zr = new Array(N).fill(null), zo = new Array(N).fill(null);
  for (let i = 212; i < N; i++) { zc[i] = zPast(dcvd12, i); zr[i] = zPast(r12, i); zo[i] = zPast(o12, i); }
  const third = (i) => (rng[i] > 0 ? (c[i] - l[i]) / rng[i] : 0.5); // 0 = closed at the low, 1 = at the high
  const S = {}; const mk = (name) => (S[name] = new Int8Array(N));
  const from = 220;

  // ---------- part 1 ----------
  const p1 = {
    'A лонг: ціна оновила низ, дельта ні': [1, (i) => l[i] < minPrev(l, i, 20) && cvd[i] > minPrev(cvd, i, 20)],
    'A шорт: ціна оновила верх, дельта ні': [-1, (i) => h[i] > maxPrev(h, i, 20) && cvd[i] < maxPrev(cvd, i, 20)],
    'B лонг: поглинання продажів': [1, (i) => v[i] > 2 * meanPrev(v, i, 20) && delta[i] < -0.25 * v[i] && c[i] >= (h[i] + l[i]) / 2],
    'B шорт: поглинання покупок': [-1, (i) => v[i] > 2 * meanPrev(v, i, 20) && delta[i] > 0.25 * v[i] && c[i] <= (h[i] + l[i]) / 2],
    'C лонг: дельта падає, ціна ні': [1, (i) => zc[i] !== null && zc[i] < -2 && c[i] >= c[i - 12]],
    'C шорт: дельта росте, ціна ні': [-1, (i) => zc[i] !== null && zc[i] > 2 && c[i] <= c[i - 12]],
    'D лонг: великий агресивний покупець': [1, (i) => v[i] > 4 * meanPrev(v, i, 20) && delta[i] > 0.3 * v[i]],
    'D шорт: великий агресивний продавець': [-1, (i) => v[i] > 4 * meanPrev(v, i, 20) && delta[i] < -0.3 * v[i]],
    'E1 лонг: ціна вгору, OI вгору': [1, (i) => zr[i] !== null && zo[i] !== null && zr[i] > 1 && zo[i] > 1],
    'E2 шорт: ціна вниз, OI вгору': [-1, (i) => zr[i] !== null && zo[i] !== null && zr[i] < -1 && zo[i] > 1],
    'E3 лонг: ціна вниз, OI вниз (ліквідації)': [1, (i) => zr[i] !== null && zo[i] !== null && zr[i] < -1 && zo[i] < -1],
    'E4 шорт: ціна вгору, OI вниз (закриття шортів)': [-1, (i) => zr[i] !== null && zo[i] !== null && zr[i] > 1 && zo[i] < -1],
    'F лонг: аномальний обсяг на новому низі': [1, (i) => v[i] > 4 * meanPrev(v, i, 20) && l[i] < minPrev(l, i, 20)],
    'F шорт: аномальний обсяг на новому верху': [-1, (i) => v[i] > 4 * meanPrev(v, i, 20) && h[i] > maxPrev(h, i, 20)],
  };
  const swLo = new Array(N).fill(false), swHi = new Array(N).fill(false);
  for (let p = 5; p + 5 < N; p++) { let lo = true, hi = true; for (let k = p - 5; k <= p + 5; k++) { if (k === p) continue; if (l[k] <= l[p]) lo = false; if (h[k] >= h[p]) hi = false; } swLo[p] = lo; swHi[p] = hi; }
  const prevSwing = (sw, p) => { for (let q = p - 10; q >= Math.max(0, p - 100); q--) if (sw[q]) return q; return -1; };
  const g = (sw, kind) => (i) => { const p = i - 5; if (p < 110 || !sw[p]) return false; const q = prevSwing(sw, p); if (q < 0) return false;
    if (kind === 'G1L') return l[p] > l[q] && cvd[p] < cvd[q];
    if (kind === 'G2L') return l[p] < l[q] && cvd[p] > cvd[q];
    if (kind === 'G1S') return h[p] < h[q] && cvd[p] > cvd[q];
    return h[p] > h[q] && cvd[p] < cvd[q]; };
  p1['G1 лонг: вищий мінімум ціни, нижчий мінімум CVD'] = [1, g(swLo, 'G1L')];
  p1['G2 лонг: нижчий мінімум ціни, вищий CVD'] = [1, g(swLo, 'G2L')];
  p1['G1 шорт: нижчий максимум ціни, вищий CVD'] = [-1, g(swHi, 'G1S')];
  p1['G2 шорт: вищий максимум ціни, нижчий CVD'] = [-1, g(swHi, 'G2S')];
  for (const [name, [d, f]] of Object.entries(p1)) { const a = mk(name); for (let i = from; i < N; i++) if (f(i)) a[i] = d; }

  // ---------- part 2 ----------
  const newHi = (i) => h[i] > maxPrev(h, i, 20), newLo = (i) => l[i] < minPrev(l, i, 20);
  const p2 = {
    'H1 шорт: слабкий пробій верху (дельта% < 5)': [-1, (i) => newHi(i) && cvd[i] <= maxPrev(cvd, i, 20) && Math.abs(dp[i]) < 0.05],
    'H1 лонг: слабкий пробій низу (дельта% < 5)': [1, (i) => newLo(i) && cvd[i] >= minPrev(cvd, i, 20) && Math.abs(dp[i]) < 0.05],
    'H2 лонг: сильний пробій верху (дельта% >= 10)': [1, (i) => newHi(i) && dp[i] >= 0.10],
    'H2 шорт: сильний пробій низу (дельта% <= -10)': [-1, (i) => newLo(i) && dp[i] <= -0.10],
    'I лонг: зелена свічка з дельтою% <= -20': [1, (i) => c[i] > o[i] && dp[i] <= -0.20],
    'I шорт: червона свічка з дельтою% >= 20': [-1, (i) => c[i] < o[i] && dp[i] >= 0.20],
  };
  const absD = delta.map(Math.abs); const pD = rollingPct(absD, 2000, 0.95), pV = rollingPct(v, 2000, 0.95);
  const jBar = (i, d) => pD[i] !== null && absD[i] > pD[i] && v[i] > pV[i] && Math.sign(delta[i]) === d && (d > 0 ? c[i] > o[i] : c[i] < o[i]) && rng[i] > rng[i - 1] && rng[i] > rng[i - 2];
  p2['J1 лонг: бар з великою дельтою і обсягом, за ним'] = [1, (i) => jBar(i, 1)];
  p2['J1 шорт: бар з великою дельтою і обсягом, за ним'] = [-1, (i) => jBar(i, -1)];
  p2['J2 лонг: той самий бар, ліміт на 50%'] = [1, (i) => jBar(i, 1)];
  p2['J2 шорт: той самий бар, ліміт на 50%'] = [-1, (i) => jBar(i, -1)];
  const quiet = (i) => rng[i] < medPrev(rng, i, 20) && v[i] < v[i - 1] && v[i] < v[i - 2];
  p2['K шорт: немає попиту + підтвердження'] = [-1, (i) => { const k = i - 1; return quiet(k) && c[k] > o[k] && third(k) >= 1 / 3 && third(k) <= 2 / 3 && c[i] < o[i] && v[i] > v[k]; }];
  p2['K лонг: немає пропозиції + підтвердження'] = [1, (i) => { const k = i - 1; return quiet(k) && c[k] < o[k] && third(k) >= 2 / 3 && c[i] > o[i] && v[i] > v[k]; }];
  const climax = (k) => v[k] > 2 * meanPrev(v, k, 20) && rng[k] >= 1.5 * meanPrev(rng, k, 20);
  p2['L шорт: кульмінація покупок + спадний бар'] = [-1, (i) => { const k = i - 1; return climax(k) && c[k] > c[k - 20] && third(k) >= 1 / 3 && third(k) <= 2 / 3 && delta[k] > 0 && c[i] < o[i]; }];
  p2['M лонг: ціна, CVD і OI вгору'] = [1, (i) => zr[i] !== null && zc[i] !== null && zo[i] !== null && zr[i] > 1 && zc[i] > 1 && zo[i] > 1];
  p2['M шорт: ціна і CVD вниз, OI вгору'] = [-1, (i) => zr[i] !== null && zc[i] !== null && zo[i] !== null && zr[i] < -1 && zc[i] < -1 && zo[i] > 1];
  const exhaust = (i, sgn) => { let k = i; while (k - 1 >= 0 && Math.sign(delta[k - 1]) === sgn && Math.abs(delta[k - 1]) > Math.abs(delta[k]) && Math.sign(delta[k]) === sgn) k--; const len = i - k + 1; if (len < 3 || Math.sign(delta[i]) !== sgn) return false; if (Math.abs(delta[i]) > 0.25 * Math.abs(delta[k])) return false; const move = sgn * (c[i] - o[k]); return atr[i] !== null && move <= 0.5 * atr[i]; };
  p2['N шорт: вичерпання покупок'] = [-1, (i) => exhaust(i, 1)];
  p2['N лонг: вичерпання продажів'] = [1, (i) => exhaust(i, -1)];
  for (const [name, [d, f]] of Object.entries(p2)) { const a = mk(name); for (let i = from; i < N; i++) if (f(i)) a[i] = d; }
  { // L long: selling climax, then a quieter retest that holds; one entry per climax
    const a = mk('L лонг: кульмінація продажів + ретест'); for (let k = from; k < N; k++) { if (!(climax(k) && c[k] < o[k] && c[k] < c[k - 20])) continue; for (let i = k + 3; i <= Math.min(N - 1, k + 20); i++) { if (atr[i] !== null && l[i] >= l[k] && l[i] <= l[k] + 0.5 * atr[i] && v[i] <= 0.5 * v[k] && c[i] > o[i]) { a[i] = 1; break; } } }
  }
  { // O: retest of the extreme-delta candle of the last 50 bars
    const aL = mk('O лонг: ретест свічки з макс. дельтою'), aS = mk('O шорт: ретест свічки з мін. дельтою'); const usedL = new Set(), usedS = new Set();
    // v1.1 (correction after the independent review): the signal is the first bar after the candle that BOTH entered its range and
    // closed beyond it; the candle may be any of the 50 bars before i (v1.0 required that no earlier bar entered the range at all,
    // which almost never happens, so O never traded)
    for (let i = from; i < N; i++) { let mx = i - 50, mn = i - 50; for (let k = i - 50; k < i; k++) { if (delta[k] > delta[mx]) mx = k; if (delta[k] < delta[mn]) mn = k; }
      if (delta[mx] > 0 && !usedL.has(mx) && l[i] <= h[mx] && c[i] > h[mx]) { aL[i] = 1; usedL.add(mx); }
      if (delta[mn] < 0 && !usedS.has(mn) && h[i] >= l[mn] && c[i] < l[mn]) { aS[i] = -1; usedS.add(mn); } }
  }
  { // Q: daily CVD filter on A, C, G
    const dayStart = new Array(N); for (let i = 0; i < N; i++) dayStart[i] = i > 0 && Math.floor(B[i].t / DAY) === Math.floor(B[i - 1].t / DAY) ? dayStart[i - 1] : i;
    for (const name of Object.keys(p1).filter((n) => /^[ACG]/.test(n))) { const src = S[name]; const a = mk('Q ' + name + ' + денний фільтр'); for (let i = from; i < N; i++) { if (!src[i]) continue; const ds = dayStart[i]; const pd = c[i] - o[ds], cd = cvd[i] - (ds > 0 ? cvd[ds - 1] : 0); const disagree = Math.sign(pd) !== Math.sign(cd) && pd !== 0 && cd !== 0; if (!disagree || Math.sign(pd) === src[i]) a[i] = src[i]; } }
  }
  { // R: false break of the previous day's value area
    const aS = mk('R шорт: хибний вихід вище VAH'), aL = mk('R лонг: хибний вихід нижче VAL'); let day = -1, wasAbove = false, wasBelow = false, doneS = false, doneL = false;
    for (let i = from; i < N; i++) { const d = Math.floor(B[i].t / DAY) * DAY; if (d !== day) { day = d; wasAbove = wasBelow = doneS = doneL = false; } const p = profile.get(d); if (!p) continue;
      // v1.1: the current bar's own wick counts (a bar that pokes above VAH and closes back below is the false break itself)
      if (h[i] > p.vah) wasAbove = true; if (l[i] < p.val) wasBelow = true;
      if (!doneS && wasAbove && c[i] < p.vah) { aS[i] = -1; doneS = true; } if (!doneL && wasBelow && c[i] > p.val) { aL[i] = 1; doneL = true; } }
  }

  // ---------- trades ----------
  const res = {};
  for (const [name, sig] of Object.entries(S)) {
    const usesOI = /^(E|M)/.test(name); let firstI = from; if (usesOI) { while (firstI < N && zo[firstI] === null) firstI++; }
    const cut = firstI + Math.floor((N - 1 - firstI) * 0.7); const trades = []; let busyUntil = -1; const isJ2 = /^J2/.test(name);
    // v1.1 corrections after the independent review: J2 target on the fill bar counts only for a fill at the open (the high may come
    // before an intrabar fill); a stop or target crossed by a gap fills at the open; a signal on the exit bar is allowed; last bar fixed.
    for (let i = firstI; i + 24 < N; i++) {
      const d = sig[i]; if (!d || i < busyUntil || !atr[i]) continue;
      let e, stop, tgt, j0, fillAtOpen = true;
      if (isJ2) { const lim = (h[i] + l[i]) / 2; j0 = -1; for (let j = i + 1; j <= i + 6; j++) if (d > 0 ? l[j] <= lim : h[j] >= lim) { j0 = j; fillAtOpen = d > 0 ? o[j] <= lim : o[j] >= lim; e = fillAtOpen ? o[j] : lim; break; } if (j0 < 0) { busyUntil = i + 7; continue; } stop = d > 0 ? l[i] : h[i]; const risk = d * (e - stop); if (risk <= 0) continue; tgt = e + d * 1.5 * risk; }
      else { j0 = i + 1; e = o[j0]; stop = e - d * atr[i]; tgt = e + d * 1.5 * atr[i]; }
      let exit = null, j = j0; for (; j <= i + 24; j++) {
        const hs = d > 0 ? l[j] <= stop : h[j] >= stop; const ht = (j > j0 || fillAtOpen) && (d > 0 ? h[j] >= tgt : l[j] <= tgt);
        if (hs) { exit = j > j0 && (d > 0 ? o[j] < stop : o[j] > stop) ? o[j] : stop; break; }
        if (ht) { exit = j > j0 && (d > 0 ? o[j] > tgt : o[j] < tgt) ? o[j] : tgt; break; } }
      if (exit === null) { j = i + 24; exit = c[j]; }
      trades.push({ part: i < cut ? 'research' : 'holdout', g: d * (exit - e) / e }); busyUntil = j;
    }
    const part = (p, cost) => { const t = trades.filter((x) => x.part === p); const n = t.map((x) => x.g - 2 * cost); const w = n.filter((x) => x > 0), ls = n.filter((x) => x <= 0); const avg = (a) => (a.length ? a.reduce((s2, x) => s2 + x, 0) / a.length * 100 : 0); return { trades: t.length, win_pct: t.length ? +(100 * w.length / t.length).toFixed(1) : 0, avg_pct: +avg(n).toFixed(3), avg_win_pct: +avg(w).toFixed(3), avg_loss_pct: +avg(ls).toFixed(3), sum_pct: +(n.reduce((s2, x) => s2 + x, 0) * 100).toFixed(1) }; };
    const r = { part: /^[A-G] /.test(name) || /^[A-G]\d /.test(name) ? 1 : 2, from: new Date(B[firstI].t).toISOString().slice(0, 10), cut: new Date(B[cut].t).toISOString().slice(0, 10), to: new Date(B[N - 1].t).toISOString().slice(0, 10) };
    for (const [k, cost] of [['c015', 0.0015], ['c005', 0.0005], ['c0', 0]]) r[k] = { research: part('research', cost), holdout: part('holdout', cost) };
    r.pass_015 = r.c015.research.avg_pct > 0 && r.c015.holdout.avg_pct > 0 && r.c015.holdout.trades >= 100;
    r.pass_005_info = r.c005.research.avg_pct > 0 && r.c005.holdout.avg_pct > 0 && r.c005.holdout.trades >= 100;
    r.pass_0_info = r.c0.research.avg_pct > 0 && r.c0.holdout.avg_pct > 0 && r.c0.holdout.trades >= 100;
    res[name] = r;
  }
  return res;
}
const out = { plans: ['PREREGISTRATION_ORDERFLOW_PATTERNS.md', 'PREREGISTRATION_ORDERFLOW_PATTERNS_2.md'], data: 'Binance BTCUSDT perpetual 5m klines with taker buy volume and 5m open interest, data.binance.vision', bars_5m: kl.length, first_5m: new Date(kl[0][0]).toISOString(), last_5m: new Date(kl[kl.length - 1][0]).toISOString(), oi_rows: mt.length, oi_from: mt.length ? new Date(mt[0][0]).toISOString() : null, tf: {} };
for (const [tf, step] of [['5m', M5], ['15m', 3 * M5]]) out.tf[tf] = analyse(bars(step), step);
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
for (const tf of Object.keys(out.tf)) { console.log('== ' + tf); for (const [name, r] of Object.entries(out.tf[tf])) { const f = (x) => `n${x.trades} w${x.win_pct}% ${x.avg_pct}%`; console.log(name.slice(0, 52).padEnd(52), `| .15 R ${f(r.c015.research)} H ${f(r.c015.holdout)} | .05 H ${f(r.c005.holdout)} | 0 R ${f(r.c0.research)} H ${f(r.c0.holdout)} ${r.pass_015 ? 'PASS' : ''}${r.pass_005_info ? ' p.05' : ''}${r.pass_0_info ? ' p0' : ''}`); } }
