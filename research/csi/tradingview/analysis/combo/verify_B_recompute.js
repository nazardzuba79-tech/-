// Independent verifier for PREREGISTRATION_COMBINATIONS.md part B (does NOT reuse combo_scan.js or swing_backtest.js).
// Rebuilds 4h bars, daily bars, all 20 conditions, trades, stats and BH from raw files, then compares every one of the
// 5400 BTC rules (research + holdout) and the ETH/SOL full-period rows with combo_rules_all.csv.
// Usage: node analysis/combo/verify_B_recompute.js   (from research/csi/tradingview)
'use strict';
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const BIG = path.join(__dirname, '..', '..', 'exports', 'big');
const HR = 3600e3, H4 = 4 * HR, DAY = 24 * HR;
const COST = 0.003, Q = 0.05, MINN = 30;
const R_FROM = Date.UTC(2020, 9, 1), H_FROM = Date.UTC(2024, 0, 1);

// ---------- raw data ----------
function read1h(sym) {
  const lines = zlib.gunzipSync(fs.readFileSync(path.join(BIG, `${sym}usdt_binance_perp_1h_20261130.csv.gz`))).toString().trim().split(/\r?\n/);
  const out = [];
  for (let i = 1; i < lines.length; i++) { const p = lines[i].split(','); out.push({ ms: Number(p[0]), o: Number(p[1]), h: Number(p[2]), l: Number(p[3]), c: Number(p[4]), v: Number(p[5]), tb: Number(p[6]) }); }
  out.sort((a, b) => a.ms - b.ms); return out;
}
function readFunding(sym) {
  const lines = fs.readFileSync(path.join(BIG, `${sym}usdt_binance_perp_funding_20261130.csv`), 'utf8').trim().split(/\r?\n/);
  const out = []; for (let i = 1; i < lines.length; i++) { const p = lines[i].split(','); out.push({ ms: Number(p[0]), rate: Number(p[1]) }); }
  out.sort((a, b) => a.ms - b.ms); return out;
}
function readOI(sym) {
  const f = sym === 'btc' ? path.join(BIG, 'btcusdt_perp_metrics_5m_vision.csv') : path.join(BIG, 'combo', `${sym}usdt_perp_metrics_5m_vision.csv`);
  const m = new Map(); const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  for (let i = 1; i < lines.length; i++) { if (!lines[i]) continue; const p = lines[i].split(','); const v = Number(p[1]); if (v > 0) m.set(Number(p[0]), v); }
  return m;
}

// ---------- indicators (own implementations, TradingView semantics) ----------
function rma(src, n) { // seeded with SMA of first n defined values
  const o = new Array(src.length).fill(NaN); let s = 0, cnt = 0, prev = NaN;
  for (let i = 0; i < src.length; i++) { if (isNaN(prev)) { s += src[i]; cnt++; if (cnt === n) { prev = s / n; o[i] = prev; } } else { prev = (prev * (n - 1) + src[i]) / n; o[i] = prev; } }
  return o;
}
function trueRange(h, l, c) { return h.map((_, i) => (i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])))); }
function supertrendUp(h, l, c, n, f) {
  const atr = rma(trueRange(h, l, c), n); const N = c.length; const up = new Array(N).fill(NaN);
  let pUp = NaN, pLo = NaN, pST = NaN;
  for (let i = 0; i < N; i++) {
    if (isNaN(atr[i])) continue;
    const hl2 = (h[i] + l[i]) / 2; let ub = hl2 + f * atr[i], lb = hl2 - f * atr[i];
    const prevLo = isNaN(pLo) ? 0 : pLo, prevUp = isNaN(pUp) ? 0 : pUp;
    lb = lb > prevLo || c[i - 1] < prevLo ? lb : prevLo;
    ub = ub < prevUp || c[i - 1] > prevUp ? ub : prevUp;
    let dir; if (i === 0 || isNaN(atr[i - 1])) dir = 1; else if (pST === pUp) dir = c[i] > ub ? -1 : 1; else dir = c[i] < lb ? 1 : -1;
    const st = dir === -1 ? lb : ub; up[i] = dir === -1 ? 1 : 0; pUp = ub; pLo = lb; pST = st;
  }
  return up; // NaN = undefined
}
function donchianState(h, l, c, nIn, nOut) {
  const N = c.length; const o = new Array(N).fill(NaN); let on = 0;
  for (let i = nIn; i < N; i++) {
    let hh = -Infinity; for (let k = i - nIn; k < i; k++) hh = Math.max(hh, h[k]);
    let ll = Infinity; for (let k = Math.max(0, i - nOut); k < i; k++) ll = Math.min(ll, l[k]);
    if (!on) { if (c[i] > hh) on = 1; } else if (c[i] < ll) on = 0;
    o[i] = on;
  }
  return o;
}
function smaArr(a, n) { const o = new Array(a.length).fill(NaN); for (let i = n - 1; i < a.length; i++) { let s = 0; for (let k = i - n + 1; k <= i; k++) s += a[k]; o[i] = s / n; } return o; }
function zscore(x, n) { // population sd, window incl. current; NaN if any value in window undefined
  const o = new Array(x.length).fill(NaN);
  for (let i = n - 1; i < x.length; i++) { let s = 0, s2 = 0, bad = false; for (let k = i - n + 1; k <= i; k++) { if (!Number.isFinite(x[k])) { bad = true; break; } s += x[k]; } if (bad) continue; const m = s / n; for (let k = i - n + 1; k <= i; k++) s2 += (x[k] - m) * (x[k] - m); const sd = Math.sqrt(s2 / n); if (sd > 0) o[i] = (x[i] - m) / sd; }
  return o;
}
function rsi(c, n) {
  const g = [0], ls = [0]; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g.push(Math.max(d, 0)); ls.push(Math.max(-d, 0)); }
  const ag = rma(g.slice(1), n), al = rma(ls.slice(1), n); const o = new Array(c.length).fill(NaN);
  for (let i = 1; i < c.length; i++) { const a = ag[i - 1], b = al[i - 1]; if (isNaN(a)) continue; o[i] = b === 0 ? 100 : 100 - 100 / (1 + a / b); }
  return o;
}

// ---------- per coin ----------
function prepare(sym) {
  const h1 = read1h(sym); const fund = readFunding(sym).map((f) => ({ ms: Math.round(f.ms / 60000) * 60000, rate: f.rate })); const oi = readOI(sym);
  // 4h bars
  const B = []; for (const r of h1) { const k = r.ms - (r.ms % H4); const last = B[B.length - 1]; if (last && last.ms === k) { last.h = Math.max(last.h, r.h); last.l = Math.min(last.l, r.l); last.c = r.c; last.v += r.v; last.tb += r.tb; } else B.push({ ms: k, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v, tb: r.tb }); }
  // daily bars straight from 1h data
  const Dd = []; for (const r of h1) { const k = r.ms - (r.ms % DAY); const last = Dd[Dd.length - 1]; if (last && last.ms === k) { last.h = Math.max(last.h, r.h); last.l = Math.min(last.l, r.l); last.c = r.c; } else Dd.push({ ms: k, o: r.o, h: r.h, l: r.l, c: r.c }); }
  const N = B.length; const ms = B.map((b) => b.ms), O = B.map((b) => b.o), Hh = B.map((b) => b.h), L = B.map((b) => b.l), C = B.map((b) => b.c), V = B.map((b) => b.v), TB = B.map((b) => b.tb);
  // daily index known at the close of each 4h bar: last day whose end <= close time
  const dayIdx = new Array(N); { let k = -1; for (let i = 0; i < N; i++) { const close = ms[i] + H4; while (k + 1 < Dd.length && Dd[k + 1].ms + DAY <= close) k++; dayIdx[i] = k; } }
  const dH = Dd.map((d) => d.h), dL = Dd.map((d) => d.l), dC = Dd.map((d) => d.c);
  const dDon = donchianState(dH, dL, dC, 20, 10), dSma = smaArr(dC, 200);
  const st = supertrendUp(Hh, L, C, 10, 3), d55 = donchianState(Hh, L, C, 55, 20);
  const cond = []; // each: {v: Uint8Array, d: Uint8Array}
  const mk = (fn) => { const v = new Uint8Array(N), d = new Uint8Array(N); for (let i = 0; i < N; i++) { const r = fn(i); if (r === null) continue; d[i] = 1; v[i] = r ? 1 : 0; } cond.push({ v, d }); };
  const dayVal = (arr, i) => { const k = dayIdx[i]; return k >= 0 && Number.isFinite(arr[k]) ? arr[k] : null; };
  mk((i) => { const a = dayVal(dDon, i), b = st[i], c = d55[i]; if (a === null || !Number.isFinite(b) || !Number.isFinite(c)) return null; return a || b || c; }); // C1
  mk((i) => { const s = dayVal(dSma, i); if (s === null) return null; return dC[dayIdx[i]] > s; }); // C2
  mk((i) => (Number.isFinite(st[i]) ? st[i] === 1 : null)); // C3
  mk((i) => { const a = dayVal(dDon, i); return a === null ? null : a === 1; }); // C4
  const ret = C.map((c, i) => (i ? c / C[i - 1] - 1 : NaN)); const zr = zscore(ret, 200);
  mk((i) => (Number.isFinite(zr[i]) ? zr[i] > 1 : null)); mk((i) => (Number.isFinite(zr[i]) ? zr[i] < -1 : null)); // C5 C6
  const rs = rsi(C, 14); mk((i) => (Number.isFinite(rs[i]) ? rs[i] > 70 : null)); mk((i) => (Number.isFinite(rs[i]) ? rs[i] < 30 : null)); // C7 C8
  const delta = TB.map((tb, i) => tb - (V[i] - tb)); const sh = delta.map((d, i) => (V[i] > 0 ? d / V[i] : NaN));
  mk((i) => (Number.isFinite(sh[i]) ? sh[i] > 0.1 : null)); mk((i) => (Number.isFinite(sh[i]) ? sh[i] < -0.1 : null)); // C9 C10
  const cvd = new Array(N).fill(NaN); for (let i = 5; i < N; i++) { let s = 0; for (let k = i - 5; k <= i; k++) s += delta[k]; cvd[i] = s; } const zc = zscore(cvd, 200);
  mk((i) => (Number.isFinite(zc[i]) ? zc[i] > 1 : null)); mk((i) => (Number.isFinite(zc[i]) ? zc[i] < -1 : null)); // C11 C12
  // funding percentile, window (close-180d, close]
  const fms = fund.map((f) => f.ms); const ub = (x) => { let lo = 0, hi = fms.length; while (lo < hi) { const m = (lo + hi) >> 1; if (fms[m] <= x) lo = m + 1; else hi = m; } return lo; }; // count of ms <= x
  const fpct = new Array(N).fill(null);
  for (let i = 0; i < N; i++) { const close = ms[i] + H4; if (!fms.length || fms[0] > close - 180 * DAY) continue; const hiI = ub(close) - 1, loI = ub(close - 180 * DAY); if (hiI < loI) continue; const cur = fund[hiI].rate; let le = 0, ge = 0; for (let k = loI; k <= hiI; k++) { if (fund[k].rate <= cur) le++; if (fund[k].rate >= cur) ge++; } const n = hiI - loI + 1; fpct[i] = [le / n, ge / n]; }
  mk((i) => (fpct[i] ? fpct[i][0] <= 0.1 : null)); mk((i) => (fpct[i] ? fpct[i][1] <= 0.1 : null)); // C13 C14
  const oiC = ms.map((m) => (oi.has(m + H4) ? oi.get(m + H4) : NaN)); const oi6 = new Array(N).fill(NaN); for (let i = 6; i < N; i++) if (ms[i] - ms[i - 6] === 6 * H4) oi6[i] = oiC[i] / oiC[i - 6] - 1; const zo = zscore(oi6, 200);
  mk((i) => (Number.isFinite(zo[i]) ? zo[i] > 1 : null)); mk((i) => (Number.isFinite(zo[i]) ? zo[i] < -1 : null)); // C15 C16
  const zv = zscore(V, 200); mk((i) => (Number.isFinite(zv[i]) ? zv[i] > 2 : null)); // C17
  const atr14 = rma(trueRange(Hh, L, C), 14); const ap = atr14.map((a, i) => a / C[i]); const W = 2190;
  const apct = new Array(N).fill(null); for (let i = W - 1; i < N; i++) { if (!Number.isFinite(ap[i - W + 1])) continue; let le = 0, ge = 0; for (let k = i - W + 1; k <= i; k++) { if (ap[k] <= ap[i]) le++; if (ap[k] >= ap[i]) ge++; } apct[i] = [le / W, ge / W]; }
  mk((i) => (apct[i] ? apct[i][0] <= 0.2 : null)); mk((i) => (apct[i] ? apct[i][1] <= 0.2 : null)); // C18 C19
  mk((i) => { const wd = new Date(ms[i]).getUTCDay(); return wd === 0 || wd === 6; }); // C20
  // funding cash flows: price at settlement = close of the 1h bar ending at the settlement (independent of builder's hour-open choice)
  const closeAt = new Map(); for (const r of h1) closeAt.set(r.ms + HR, r.c);
  const fpx = fund.map((f) => { const t = f.ms - (f.ms % HR); return closeAt.has(t) ? closeAt.get(t) : NaN; });
  const fundSum = (eMs, xMs, pe) => { let s = 0; for (let k = ub(eMs); k < fms.length && fms[k] <= xMs; k++) s += fund[k].rate * (Number.isFinite(fpx[k]) ? fpx[k] : pe) / pe; return s; };
  return { sym, N, ms, O, cond, fundSum, dayIdx, Dd };
}

// ---------- trades ----------
function trades(P, sig, def, hold, dir, entryFrom, exitTo) {
  const out = []; let busyUntil = -1; // index of exit bar of open trade
  for (let t = 1; t + 1 < P.N; t++) {
    if (t < busyUntil) continue; // decision must be made after the open trade has exited
    if (!(sig[t] && !sig[t - 1] && def[t - 1])) continue;
    const e = t + 1, x = e + hold; if (P.ms[e] < entryFrom) continue; if (x >= P.N || P.ms[x] > exitTo) break;
    const pe = P.O[e], px = P.O[x]; const F = P.fundSum(P.ms[e], P.ms[x], pe);
    const r = dir === 'long' ? px / pe - 1 - COST - F : pe / pe - px / pe - COST + F;
    out.push(r); busyUntil = x;
  }
  return out;
}
// Student t upper tail via numerical integration of the density (independent of the builder's incomplete beta)
function lgam(z) { const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgam(1 - z); z -= 1; let x = c[0]; for (let i = 1; i < g + 2; i++) x += c[i] / (z + i); const t = z + g + 0.5; return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x); }
function tSF(t, df) {
  if (!Number.isFinite(t)) return t > 0 ? 0 : 1;
  const lc = lgam((df + 1) / 2) - lgam(df / 2) - 0.5 * Math.log(df * Math.PI);
  const pdf = (x) => Math.exp(lc - ((df + 1) / 2) * Math.log(1 + (x * x) / df));
  // integrate from 0 to |t| with Simpson, then P(T>|t|) = 0.5 - integral
  const a = Math.abs(t); const n = 4000; const h = a / n; let s = pdf(0) + pdf(a); for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * pdf(i * h); const I = (s * h) / 3;
  const upper = Math.max(0, 0.5 - I); return t >= 0 ? upper : 1 - upper;
}
function stat(r) { const n = r.length; if (n < 2) return { n, mean: n ? r[0] : NaN, t: NaN, p: 1 }; const m = r.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); const t = m / (sd / Math.sqrt(n)); return { n, mean: m, t, p: tSF(t, n - 1) }; }

// ---------- run ----------
const t0 = Date.now();
const P = { btc: prepare('btc'), eth: prepare('eth'), sol: prepare('sol') };
const lastOpen = (p) => p.ms[p.N - 1];
const combos = []; for (let k = 1; k <= 3; k++) { const rec = (start, acc) => { if (acc.length === k) { combos.push(acc.slice()); return; } for (let c = start; c < 20; c++) { acc.push(c); rec(c + 1, acc); acc.pop(); } }; rec(0, []); }
const sigOf = (p, cb) => { const v = new Uint8Array(p.N), d = new Uint8Array(p.N); for (let i = 0; i < p.N; i++) { let ok = 1, all = 1; for (const c of cb) { if (!p.cond[c].d[i]) { all = 0; ok = 0; break; } if (!p.cond[c].v[i]) ok = 0; } v[i] = ok; d[i] = all; } return { v, d }; };
const rows = [];
for (const cb of combos) {
  const id0 = cb.map((c) => 'C' + (c + 1)).join('+'); const S = { btc: sigOf(P.btc, cb), eth: sigOf(P.eth, cb), sol: sigOf(P.sol, cb) };
  for (const hold of [6, 30]) for (const dir of ['long', 'short']) {
    rows.push({ id: `${id0}|${dir}|${hold}`, dir, hold,
      res: stat(trades(P.btc, S.btc.v, S.btc.d, hold, dir, R_FROM, H_FROM)),
      ho: stat(trades(P.btc, S.btc.v, S.btc.d, hold, dir, H_FROM, lastOpen(P.btc))),
      eth: stat(trades(P.eth, S.eth.v, S.eth.d, hold, dir, R_FROM, lastOpen(P.eth))),
      sol: stat(trades(P.sol, S.sol.v, S.sol.d, hold, dir, R_FROM, lastOpen(P.sol))),
      ethRes: stat(trades(P.eth, S.eth.v, S.eth.d, hold, dir, R_FROM, H_FROM)),
      solRes: stat(trades(P.sol, S.sol.v, S.sol.d, hold, dir, R_FROM, H_FROM)) });
  }
}
// BH (m = 5400; rules with < 30 research trades get p = 1)
function BH(ps, q) { const m = ps.length; const s = ps.slice().sort((a, b) => a - b); let k = 0; for (let i = 0; i < m; i++) if (s[i] <= ((i + 1) / m) * q) k = i + 1; return { k, minP: s[0], firstThr: q / m, cut: k ? (k / m) * q : 0 }; }
const pBtc = rows.map((r) => (r.res.n >= MINN ? r.res.p : 1)); const bh = BH(pBtc, Q);
const pBtc2 = rows.map((r) => (r.res.n >= MINN ? Math.min(1, 2 * Math.min(r.res.p, 1 - r.res.p)) : 1)); const bh2 = BH(pBtc2, Q);
const eligible = rows.filter((r) => r.res.n >= MINN);
const unc = eligible.filter((r) => r.res.p < Q && r.res.mean > 0);
const passH = (s) => s.n >= MINN && s.mean > 0 && s.t > 2;
const cnt = (key) => { const ps = rows.map((r) => (r[key].n >= MINN ? r[key].p : 1)); return { eligible: rows.filter((r) => r[key].n >= MINN).length, unc: rows.filter((r) => r[key].n >= MINN && r[key].p < Q && r[key].mean > 0).length, bh: BH(ps, Q).k }; };

// ---------- compare with builder CSV ----------
const csv = fs.readFileSync(path.join(__dirname, 'combo_rules_all.csv'), 'utf8').trim().split(/\r?\n/); const hdr = csv[0].split(','); const ix = Object.fromEntries(hdr.map((h, i) => [h, i]));
const bmap = new Map(); for (const l of csv.slice(1)) { const p = l.split(','); bmap.set(p[0], p); }
const cmp = { n_mismatch: { res: 0, ho: 0, eth: 0, sol: 0 }, maxAbsMeanDiff: { res: 0, ho: 0, eth: 0, sol: 0 }, maxAbsTDiff: { res: 0, ho: 0, eth: 0, sol: 0 }, examples: [] };
for (const r of rows) {
  const b = bmap.get(r.id); if (!b) { cmp.examples.push('missing ' + r.id); continue; }
  for (const [key, pre] of [['res', 'btc_res'], ['ho', 'btc_hold'], ['eth', 'eth_full'], ['sol', 'sol_full']]) {
    const bn = Number(b[ix[pre + '_n']]); if (bn !== r[key].n) { cmp.n_mismatch[key]++; if (cmp.examples.length < 25) cmp.examples.push(`${r.id} ${key} n mine ${r[key].n} builder ${bn}`); continue; }
    if (bn >= 2) { const bm = Number(b[ix[pre + '_mean']]), bt = Number(b[ix[pre + '_t']]); cmp.maxAbsMeanDiff[key] = Math.max(cmp.maxAbsMeanDiff[key], Math.abs(bm - r[key].mean)); if (Number.isFinite(bt) && Number.isFinite(r[key].t)) cmp.maxAbsTDiff[key] = Math.max(cmp.maxAbsTDiff[key], Math.abs(bt - r[key].t)); }
  }
}
// holdout distribution by group, BH over eligible-only (sensitivity), Spearman research t vs holdout t
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2 + 0.5)] : null; };
const grp = {}; for (const g of ['long|6', 'long|30', 'short|6', 'short|30']) { for (const [nm, set] of [['all', eligible], ['unc', unc]]) { const h = set.filter((r) => `${r.dir}|${r.hold}` === g && r.ho.n >= MINN); grp[g + ' ' + nm] = { n: h.length, pos_pct: h.length ? +(100 * h.filter((r) => r.ho.mean > 0).length / h.length).toFixed(1) : null, median_pct: h.length ? +(100 * med(h.map((r) => r.ho.mean))).toFixed(3) : null, pass: h.filter((r) => passH(r.ho)).length, t_gt_2: h.filter((r) => r.ho.t > 2).length }; } }
const rank = (v) => { const ix2 = v.map((_, i) => i).sort((a, b) => v[a] - v[b]); const r = new Array(v.length); let i = 0; while (i < ix2.length) { let j = i; while (j + 1 < ix2.length && v[ix2[j + 1]] === v[ix2[i]]) j++; for (let k = i; k <= j; k++) r[ix2[k]] = (i + j) / 2; i = j + 1; } return r; };
const pear = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n; let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return num / Math.sqrt(da * db); };
const both = eligible.filter((r) => r.ho.n >= MINN && Number.isFinite(r.res.t) && Number.isFinite(r.ho.t)); const sp = (s) => +pear(rank(s.map((r) => r.res.t)), rank(s.map((r) => r.ho.t))).toFixed(3);
console.log('groups', JSON.stringify(grp)); console.log('spearman all', both.length, sp(both), ['long|6', 'long|30', 'short|6', 'short|30'].map((g) => g + ' ' + sp(both.filter((r) => `${r.dir}|${r.hold}` === g))).join('; '));
const pElig = eligible.map((r) => r.res.p); console.log('BH sensitivity, m = eligible only (' + pElig.length + '):', JSON.stringify(BH(pElig, Q)));
console.log('chance scale: 5% of eligible =', (0.05 * eligible.length).toFixed(1));
const f = (s) => `n=${s.n} mean=${(100 * s.mean).toFixed(3)}% t=${Number.isFinite(s.t) ? s.t.toFixed(2) : s.t}`;
const top = eligible.slice().sort((a, b) => b.res.t - a.res.t).slice(0, 12);
const extra = rows.filter((r) => r.id === 'C2+C11+C20|long|6' || r.id === 'C20|long|6');
const out = {
  runtime_s: (Date.now() - t0) / 1000,
  bars: { btc: P.btc.N, eth: P.eth.N, sol: P.sol.N },
  btc: { total: rows.length, eligible: eligible.length, uncorrected: unc.length, unc_by_group: ['long|6', 'long|30', 'short|6', 'short|30'].map((g) => g + ':' + unc.filter((r) => `${r.dir}|${r.hold}` === g).length).join(' '),
    bh_one_sided: bh, bh_two_sided: bh2, selected: 0, unc_passing_holdout: unc.filter((r) => passH(r.ho)).length,
    all_eligible_meeting_holdout_criteria: eligible.filter((r) => r.ho.n >= MINN && passH(r.ho)).map((r) => r.id),
    any_rule_meeting_holdout_criteria: rows.filter((r) => passH(r.ho)).map((r) => r.id) },
  eth_research: cnt('ethRes'), sol_research: cnt('solRes'),
  compare_with_builder: cmp,
};
console.log(JSON.stringify(out, null, 1));
console.log('\nTop 12 BTC research rules by t (mine):');
for (const r of top.concat(extra)) console.log(r.id.padEnd(22), '| res', f(r.res), 'p=' + r.res.p.toExponential(3), '| hold', f(r.ho), '| ETH', f(r.eth), '| SOL', f(r.sol));
