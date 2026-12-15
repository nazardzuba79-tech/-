// Scratch: independent re-implementation of a few rules to probe suspected bugs. Usage: node check_rules.js <dir>
'use strict';
const fs = require('fs'); const path = require('path');
const dir = process.argv[2]; const M5 = 300000, DAY = 864e5;
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
function agg(step) { const out = []; const need = step / M5; for (let s = 0; s + need <= kl.length; s += need) { const rows = kl.slice(s, s + need); if (rows[0][0] % step) { s -= need - 1; continue; } out.push({ t: rows[0][0], o: rows[0][1], h: Math.max(...rows.map((r) => r[2])), l: Math.min(...rows.map((r) => r[3])), c: rows[need - 1][4], v: rows.reduce((a, r) => a + r[5], 0), tb: rows.reduce((a, r) => a + r[6], 0) }); } return out; }
// zero-volume bars
const zv = kl.filter((r) => r[5] === 0); console.log('zero-volume 5m bars', zv.length, 'flat:', zv.filter((r) => r[1] === r[2] && r[2] === r[3] && r[3] === r[4]).length, 'first', zv.slice(0, 3).map((r) => new Date(r[0]).toISOString()));

for (const [tf, step] of [['5m', M5], ['15m', 3 * M5]]) {
  const B = agg(step); const N = B.length;
  const o = B.map((b) => b.o), h = B.map((b) => b.h), l = B.map((b) => b.l), c = B.map((b) => b.c), v = B.map((b) => b.v);
  const delta = B.map((b) => b.tb - (b.v - b.tb));
  const cvd = []; let s = 0; for (const d of delta) { s += d; cvd.push(s); }
  const atr = new Array(N).fill(null); { let a = null, sum = 0; for (let i = 1; i < N; i++) { const tr = Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])); if (i <= 14) { sum += tr; if (i === 14) { a = sum / 14; atr[i] = a; } } else { a = (a * 13 + tr) / 14; atr[i] = a; } } }
  const sim = (sig, opts = {}) => { const tr = []; let busy = -1; for (let i = 220; i + 25 < N; i++) { const d = sig[i]; if (!d || i < busy || !atr[i]) continue; const e = o[i + 1], st = e - d * atr[i], tg = e + d * 1.5 * atr[i]; let x = null, j = i + 1; for (; j <= i + 24; j++) { if (d > 0 ? l[j] <= st : h[j] >= st) { x = st; break; } if (d > 0 ? h[j] >= tg : l[j] <= tg) { x = tg; break; } } if (x === null) { j = i + 24; x = c[j]; } tr.push(d * (x - e) / e); busy = j + 1; } return { n: tr.length, avg0: tr.length ? +(tr.reduce((a, x) => a + x, 0) / tr.length * 100).toFixed(4) : 0 }; };
  // independent A long
  const A = new Int8Array(N); for (let i = 220; i < N; i++) { let ml = Infinity, mc = Infinity; for (let k = i - 20; k < i; k++) { ml = Math.min(ml, l[k]); mc = Math.min(mc, cvd[k]); } if (l[i] < ml && cvd[i] > mc) A[i] = 1; }
  console.log(tf, 'independent A long (all periods, cost 0):', sim(A));
  // ---- O as written vs O with the "first bar that entered AND closed above" reading
  for (const variant of ['as_coded', 'fixed']) {
    const aL = new Int8Array(N), aS = new Int8Array(N); const uL = new Set(), uS = new Set(); let blockedByNextBar = 0, cand = 0;
    for (let i = 220; i < N; i++) { let mx = i - 50, mn = i - 50; for (let k = i - 50; k < i - 1; k++) { if (delta[k] > delta[mx]) mx = k; if (delta[k] < delta[mn]) mn = k; }
      if (delta[mx] > 0 && !uL.has(mx) && l[i] <= h[mx] && c[i] > h[mx]) { cand++; let first = true; for (let k = mx + 1; k < i; k++) { const hit = variant === 'as_coded' ? l[k] <= h[mx] : l[k] <= h[mx] && c[k] > h[mx]; if (hit) { first = false; if (k === mx + 1) blockedByNextBar++; break; } } if (first) { aL[i] = 1; uL.add(mx); } }
      if (delta[mn] < 0 && !uS.has(mn) && h[i] >= l[mn] && c[i] < l[mn]) { let first = true; for (let k = mn + 1; k < i; k++) { const hit = variant === 'as_coded' ? h[k] >= l[mn] : h[k] >= l[mn] && c[k] < l[mn]; if (hit) { first = false; break; } } if (first) { aS[i] = -1; uS.add(mn); } } }
    let nL = 0, nS = 0; for (let i = 0; i < N; i++) { if (aL[i]) nL++; if (aS[i]) nS++; }
    console.log(tf, 'O', variant, 'signals L', nL, 'S', nS, '| L candidates', cand, 'blocked by bar mx+1', blockedByNextBar, '| sim L', sim(aL), 'S', sim(aS));
  }
  // share of bars whose low is <= previous bar's high (why the as-coded O never fires)
  let ov = 0; for (let i = 1; i < N; i++) if (l[i] <= h[i - 1]) ov++; console.log(tf, 'share of bars with low <= previous high', (ov / (N - 1)).toFixed(5));
}
