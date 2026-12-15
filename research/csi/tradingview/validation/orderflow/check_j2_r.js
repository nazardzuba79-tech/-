// Scratch: J2 fill-bar handling and R timing. Usage: node check_j2_r.js <dir>
'use strict';
const fs = require('fs'); const path = require('path');
const dir = process.argv[2]; const M5 = 300000, DAY = 864e5;
const kl = fs.readFileSync(path.join(dir, 'btcusdt_perp_5m_vision.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
// same profile as the main script (copied logic, used only to time R)
const profile = new Map(); { const byDay = new Map(); for (const r of kl) { const d = Math.floor(r[0] / DAY) * DAY; if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); }
  for (const [d, rows] of byDay) { if (rows.length < 288) continue; const step = rows[0][1] * 0.001; const bins = new Map(); for (const r of rows) { const b = Math.floor((r[2] + r[3] + r[4]) / 3 / step); bins.set(b, (bins.get(b) || 0) + r[5]); }
    const keys = [...bins.keys()].sort((a, b) => a - b); let poc = keys[0]; for (const k of keys) if (bins.get(k) > bins.get(poc)) poc = k; const total = keys.reduce((s, k) => s + bins.get(k), 0); let lo = poc, hi = poc, acc = bins.get(poc);
    while (acc < 0.7 * total) { const up = bins.get(hi + 1) || 0, dn = bins.get(lo - 1) || 0; if (up === 0 && dn === 0) { if (hi < keys[keys.length - 1]) hi++; else if (lo > keys[0]) lo--; else break; continue; } if (up >= dn) { hi++; acc += up; } else { lo--; acc += dn; } }
    profile.set(d + DAY, { val: lo * step, vah: (hi + 1) * step, accShare: acc / total }); } }
function agg(step) { const need = step / M5, out = []; for (let s = 0; s + need <= kl.length; s += need) { const rows = kl.slice(s, s + need); out.push({ t: rows[0][0], o: rows[0][1], h: Math.max(...rows.map((r) => r[2])), l: Math.min(...rows.map((r) => r[3])), c: rows[need - 1][4], v: rows.reduce((a, r) => a + r[5], 0), tb: rows.reduce((a, r) => a + r[6], 0) }); } return out; }
function rollingPct(x, w, q) { const out = new Array(x.length).fill(null); const win = []; const pos = (v) => { let lo = 0, hi = win.length; while (lo < hi) { const m = (lo + hi) >> 1; if (win[m] < v) lo = m + 1; else hi = m; } return lo; }; for (let i = 0; i < x.length; i++) { if (win.length === w) out[i] = win[Math.floor(q * w)]; win.splice(pos(x[i]), 0, x[i]); if (win.length > w) win.splice(pos(x[i - w]), 1); } return out; }
for (const [tf, step] of [['5m', M5], ['15m', 3 * M5]]) {
  const B = agg(step); const N = B.length; const o = B.map((b) => b.o), h = B.map((b) => b.h), l = B.map((b) => b.l), c = B.map((b) => b.c), v = B.map((b) => b.v);
  const delta = B.map((b) => 2 * b.tb - b.v), absD = delta.map(Math.abs), rng = B.map((b) => b.h - b.l);
  const pD = rollingPct(absD, 2000, 0.95), pV = rollingPct(v, 2000, 0.95);
  const jBar = (i, d) => pD[i] !== null && absD[i] > pD[i] && v[i] > pV[i] && Math.sign(delta[i]) === d && (d > 0 ? c[i] > o[i] : c[i] < o[i]) && rng[i] > rng[i - 1] && rng[i] > rng[i - 2];
  for (const d of [1, -1]) {
    const run = (mode) => { const g = []; let busy = -1, tgtInFill = 0, skippedRisk = 0, filled = 0; for (let i = 220; i + 25 < N; i++) { if (!jBar(i, d) || i < busy) continue; const lim = (h[i] + l[i]) / 2; let j0 = -1, e; for (let j = i + 1; j <= i + 6; j++) if (d > 0 ? l[j] <= lim : h[j] >= lim) { j0 = j; e = d > 0 ? Math.min(o[j], lim) : Math.max(o[j], lim); break; } if (j0 < 0) continue; filled++; const stop = d > 0 ? l[i] : h[i]; const risk = d * (e - stop); if (risk <= 0) { skippedRisk++; if (mode === 'as_coded') continue; } const tgt = e + d * 1.5 * Math.max(risk, 1e-9);
        let x = null, j = j0; if (risk <= 0) { x = e; } else for (; j <= i + 24; j++) { const hs = d > 0 ? l[j] <= stop : h[j] >= stop; let ht = d > 0 ? h[j] >= tgt : l[j] <= tgt; if (j === j0 && ht && mode !== 'as_coded' && e === lim) ht = d > 0 ? c[j] >= tgt : c[j] <= tgt; if (hs) { x = stop; break; } if (ht) { x = tgt; if (j === j0) tgtInFill++; break; } } if (x === null) { j = i + 24; x = c[j]; } g.push(d * (x - e) / e); busy = j + 1; }
      return { n: g.length, avg0_pct: +(g.reduce((a, x) => a + x, 0) / g.length * 100).toFixed(4), win: +(100 * g.filter((x) => x > 0).length / g.length).toFixed(1), tgtInFill, skippedRisk }; };
    console.log(tf, 'J2', d > 0 ? 'long' : 'short', 'as coded', run('as_coded'), '| fill-bar target only if close beyond it', run('cons'));
  }
  // R timing: in how many signals had the "false break" (wick above VAH and close back below) already happened on an earlier bar?
  let day = -1, was = false, done = false, sig = 0, late = 0, sameBarMissed = 0, prevClosedBelow = 0;
  for (let i = 220; i < N; i++) { const dd = Math.floor(B[i].t / DAY) * DAY; if (dd !== day) { day = dd; was = done = false; } const p = profile.get(dd); if (!p) continue;
    if (!done && !was && h[i] > p.vah && c[i] < p.vah) sameBarMissed++;
    if (!done && was && c[i] < p.vah) { sig++; done = true; if (c[i - 1] < p.vah && Math.floor(B[i - 1].t / DAY) * DAY === dd) prevClosedBelow++; }
    if (h[i] > p.vah) was = true; }
  console.log(tf, 'R short signals', sig, 'where the previous bar had already closed back below VAH (signal 1+ bar late)', prevClosedBelow, '| days whose first VAH probe was a same-bar wick-and-close-back (not signalled on that bar)', sameBarMissed);
}
let acc = []; for (const p of profile.values()) acc.push(p.accShare); acc.sort((a, b) => a - b); console.log('value-area volume share min/median/max', acc[0].toFixed(3), acc[acc.length >> 1].toFixed(3), acc[acc.length - 1].toFixed(3));
