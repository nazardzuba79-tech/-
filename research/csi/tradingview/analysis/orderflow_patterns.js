// Order-flow patterns on 5m and 15m, per PREREGISTRATION_ORDERFLOW_PATTERNS.md (patterns A-F, bracket exit, costs 0.15 / 0.05 / 0).
// Usage (from research/csi/tradingview): node analysis/orderflow_patterns.js exports/big analysis/results_orderflow_patterns.json
const fs = require('fs');
const path = require('path');
const [dir, outPath] = process.argv.slice(2);
const M5 = 5 * 60e3;
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
const mt = fs.readFileSync(path.join(dir, 'btcusdt_perp_metrics_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number)).filter((r) => r[1] > 0);
const oiAt = new Map(mt.map((r) => [Math.round(r[0] / 60e3) * 60e3, r[1]]));

function bars(step) { // aggregate 5m rows into bars of `step` ms; only complete bars
  const out = []; let cur = null, cnt = 0, need = step / M5;
  for (const r of kl) { const b = Math.floor(r[0] / step) * step; if (!cur || cur.t !== b) { if (cur && cnt === need) out.push(cur); cur = { t: b, o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], tb: r[6] }; cnt = 1; } else { if (r[2] > cur.h) cur.h = r[2]; if (r[3] < cur.l) cur.l = r[3]; cur.c = r[4]; cur.v += r[5]; cur.tb += r[6]; cnt++; } }
  if (cur && cnt === need) out.push(cur);
  return out;
}

function analyse(B, step) {
  const N = B.length; const o = B.map((b) => b.o), h = B.map((b) => b.h), l = B.map((b) => b.l), c = B.map((b) => b.c), v = B.map((b) => b.v);
  const delta = B.map((b) => 2 * b.tb - b.v); const cvd = new Array(N); let s = 0; for (let i = 0; i < N; i++) { s += delta[i]; cvd[i] = s; }
  // open interest at the close of each bar (snapshot exactly at close time)
  const oi = B.map((b) => { const x = oiAt.get(b.t + step); return x === undefined ? null : x; });
  // ATR(14) Wilder
  const atr = new Array(N).fill(null); { let a = null, sum = 0; for (let i = 1; i < N; i++) { const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])); if (a === null) { sum += tr; if (i === 14) { a = sum / 14; atr[i] = a; } } else { a = (a * 13 + tr) / 14; atr[i] = a; } } }
  const meanPrev = (arr, i, n) => { let t = 0; for (let k = i - n; k < i; k++) t += arr[k]; return t / n; };
  const minPrev = (arr, i, n) => { let m = Infinity; for (let k = i - n; k < i; k++) if (arr[k] < m) m = arr[k]; return m; };
  const maxPrev = (arr, i, n) => { let m = -Infinity; for (let k = i - n; k < i; k++) if (arr[k] > m) m = arr[k]; return m; };
  // z-score of x[i] against x[i-200..i-1]; null if any value is missing
  const zPast = (x, i) => { if (i < 200 || x[i] === null) return null; let m = 0, q = 0; for (let k = i - 200; k < i; k++) { if (x[k] === null) return null; m += x[k]; q += x[k] * x[k]; } m /= 200; const sd = Math.sqrt(Math.max(0, q / 200 - m * m)); return sd > 0 ? (x[i] - m) / sd : null; };
  const dcvd12 = cvd.map((x, i) => (i >= 12 ? x - cvd[i - 12] : null));
  const r12 = c.map((x, i) => (i >= 12 ? Math.log(x / c[i - 12]) : null));
  const o12 = oi.map((x, i) => (i >= 12 && x !== null && oi[i - 12] !== null ? x / oi[i - 12] - 1 : null));
  const zc = new Array(N).fill(null), zr = new Array(N).fill(null), zo = new Array(N).fill(null);
  for (let i = 212; i < N; i++) { zc[i] = zPast(dcvd12, i); zr[i] = zPast(r12, i); zo[i] = zPast(o12, i); }
  // signals: +1 long, -1 short, 0 none; each rule is one direction
  const rules = {
    'A лонг: ціна оновила низ, дельта ні': (i) => l[i] < minPrev(l, i, 20) && cvd[i] > minPrev(cvd, i, 20),
    'A шорт: ціна оновила верх, дельта ні': (i) => h[i] > maxPrev(h, i, 20) && cvd[i] < maxPrev(cvd, i, 20),
    'B лонг: поглинання продажів': (i) => v[i] > 2 * meanPrev(v, i, 20) && delta[i] < -0.25 * v[i] && c[i] >= (h[i] + l[i]) / 2,
    'B шорт: поглинання покупок': (i) => v[i] > 2 * meanPrev(v, i, 20) && delta[i] > 0.25 * v[i] && c[i] <= (h[i] + l[i]) / 2,
    'C лонг: дельта падає, ціна ні': (i) => zc[i] !== null && zc[i] < -2 && c[i] >= c[i - 12],
    'C шорт: дельта росте, ціна ні': (i) => zc[i] !== null && zc[i] > 2 && c[i] <= c[i - 12],
    'D лонг: великий агресивний покупець': (i) => v[i] > 4 * meanPrev(v, i, 20) && delta[i] > 0.3 * v[i],
    'D шорт: великий агресивний продавець': (i) => v[i] > 4 * meanPrev(v, i, 20) && delta[i] < -0.3 * v[i],
    'E1 лонг: ціна вгору, OI вгору': (i) => zr[i] !== null && zo[i] !== null && zr[i] > 1 && zo[i] > 1,
    'E2 шорт: ціна вниз, OI вгору': (i) => zr[i] !== null && zo[i] !== null && zr[i] < -1 && zo[i] > 1,
    'E3 лонг: ціна вниз, OI вниз (ліквідації)': (i) => zr[i] !== null && zo[i] !== null && zr[i] < -1 && zo[i] < -1,
    'E4 шорт: ціна вгору, OI вниз (закриття шортів)': (i) => zr[i] !== null && zo[i] !== null && zr[i] > 1 && zo[i] < -1,
    'F лонг: аномальний обсяг на новому низі': (i) => v[i] > 4 * meanPrev(v, i, 20) && l[i] < minPrev(l, i, 20),
    'F шорт: аномальний обсяг на новому верху': (i) => v[i] > 4 * meanPrev(v, i, 20) && h[i] > maxPrev(h, i, 20),
  };
  // G: swing divergences of CVD. A swing low at p (low[p] is the lowest of p-5..p+5) is known at bar p+5, the decision bar.
  const swLo = new Array(N).fill(false), swHi = new Array(N).fill(false);
  for (let p = 5; p + 5 < N; p++) { let lo = true, hi = true; for (let k = p - 5; k <= p + 5; k++) { if (k === p) continue; if (l[k] <= l[p]) lo = false; if (h[k] >= h[p]) hi = false; } swLo[p] = lo; swHi[p] = hi; }
  const prevSwing = (sw, p) => { for (let q = p - 10; q >= Math.max(0, p - 100); q--) if (sw[q]) return q; return -1; };
  const g = (sw, kind) => (i) => { const p = i - 5; if (p < 110 || !sw[p]) return false; const q = prevSwing(sw, p); if (q < 0) return false;
    if (kind === 'G1L') return l[p] > l[q] && cvd[p] < cvd[q];
    if (kind === 'G2L') return l[p] < l[q] && cvd[p] > cvd[q];
    if (kind === 'G1S') return h[p] < h[q] && cvd[p] > cvd[q];
    return h[p] > h[q] && cvd[p] < cvd[q]; };
  rules['G1 лонг: вищий мінімум ціни, нижчий мінімум CVD'] = g(swLo, 'G1L');
  rules['G2 лонг: нижчий мінімум ціни, вищий CVD'] = g(swLo, 'G2L');
  rules['G1 шорт: нижчий максимум ціни, вищий CVD'] = g(swHi, 'G1S');
  rules['G2 шорт: вищий максимум ціни, нижчий CVD'] = g(swHi, 'G2S');
  const res = {};
  for (const [name, sig] of Object.entries(rules)) {
    const dir = / лонг/.test(name) ? 1 : -1; const usesOI = /^E/.test(name);
    let firstI = 220; if (usesOI) { while (firstI < N && zo[firstI] === null) firstI++; }
    const cut = firstI + Math.floor((N - 1 - firstI) * 0.7);
    const trades = []; let busyUntil = -1;
    for (let i = firstI; i + 25 < N; i++) {
      if (i < busyUntil || !atr[i] || !sig(i)) continue;
      const e = o[i + 1], a = atr[i]; const stop = e - dir * a, tgt = e + dir * 1.5 * a; let exit = null, j = i + 1;
      for (; j <= i + 24; j++) { const hitStop = dir > 0 ? l[j] <= stop : h[j] >= stop; const hitTgt = dir > 0 ? h[j] >= tgt : l[j] <= tgt; if (hitStop) { exit = stop; break; } if (hitTgt) { exit = tgt; break; } }
      if (exit === null) { j = i + 24; exit = c[j]; }
      trades.push({ i, part: i < cut ? 'research' : 'holdout', g: dir * (exit - e) / e });
      busyUntil = j + 1;
    }
    const part = (p, cost) => { const t = trades.filter((x) => p === 'all' || x.part === p); const n = t.map((x) => x.g - 2 * cost); const w = n.filter((x) => x > 0), ls = n.filter((x) => x <= 0); const avg = (a) => (a.length ? a.reduce((s2, x) => s2 + x, 0) / a.length * 100 : 0); return { trades: t.length, win_pct: t.length ? +(100 * w.length / t.length).toFixed(1) : 0, avg_pct: +avg(n).toFixed(3), avg_win_pct: +avg(w).toFixed(3), avg_loss_pct: +avg(ls).toFixed(3), sum_pct: +(n.reduce((s2, x) => s2 + x, 0) * 100).toFixed(1) }; };
    const r = { from: new Date(B[firstI].t).toISOString().slice(0, 10), cut: new Date(B[cut].t).toISOString().slice(0, 10), to: new Date(B[N - 1].t).toISOString().slice(0, 10) };
    for (const [k, cost] of [['c015', 0.0015], ['c005', 0.0005], ['c0', 0]]) r[k] = { research: part('research', cost), holdout: part('holdout', cost) };
    r.pass_015 = r.c015.research.avg_pct > 0 && r.c015.holdout.avg_pct > 0 && r.c015.holdout.trades >= 100;
    r.pass_005_info = r.c005.research.avg_pct > 0 && r.c005.holdout.avg_pct > 0 && r.c005.holdout.trades >= 100;
    res[name] = r;
  }
  return res;
}
const out = { plan: 'PREREGISTRATION_ORDERFLOW_PATTERNS.md', data: 'Binance BTCUSDT perpetual 5m klines with taker buy volume and 5m open interest, data.binance.vision', bars_5m: kl.length, oi_rows: mt.length, tf: {} };
for (const [tf, step] of [['5m', M5], ['15m', 3 * M5]]) out.tf[tf] = analyse(bars(step), step);
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
for (const tf of Object.keys(out.tf)) { console.log('== ' + tf); for (const [name, r] of Object.entries(out.tf[tf])) { const f = (x) => `n${x.trades} win ${x.win_pct}% avg ${x.avg_pct}%`; console.log(name.padEnd(46), `| 0.15%: R ${f(r.c015.research)} H ${f(r.c015.holdout)} | 0.05%: R ${f(r.c005.research)} H ${f(r.c005.holdout)} | 0: H ${f(r.c0.holdout)} ${r.pass_015 ? 'PASS' : ''}${r.pass_005_info ? ' pass@0.05' : ''}`); } }
