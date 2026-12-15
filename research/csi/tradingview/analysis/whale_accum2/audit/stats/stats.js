'use strict';
// Auditor: recompute statistics, BH, PASS rules, null p-values and portfolio end values from the builders' output files.
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const R = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/'; const A = R + 'analysis/whale_accum2/', O = R + 'exports/big/whale_accum2/out/';
const gz = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n');
// t distribution: one-sided p = P(T > t) via own regularized incomplete beta (modified Lentz) 
function lgam(x) { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (let j = 0; j < 6; j++) s += c[j] / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgam(a + b) - lgam(a) - lgam(b) + a * Math.log(x) + b * Math.log(1 - x)); const cf = (a, b, x) => { let c = 1, d = 1 - (a + b) * x / (a + 1); if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; let h = d; for (let m = 1; m < 5000; m++) { let aa = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c; aa = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const de = d * c; h *= de; if (Math.abs(de - 1) < 1e-14) break; } return h; }; return x < (a + 1) / (a + b + 2) ? bt * cf(a, b, x) / a : 1 - bt * cf(b, a, 1 - x) / b; }
const pT = (t, df) => { const ib = ibeta(df / 2, 0.5, df / (df + t * t)); return t > 0 ? 0.5 * ib : 1 - 0.5 * ib; };
// numeric cross-check of pT by Simpson integration of the t density
function pTnum(t, df) { const c = Math.exp(lgam((df + 1) / 2) - lgam(df / 2)) / Math.sqrt(df * Math.PI); const f = (x) => c * Math.pow(1 + x * x / df, -(df + 1) / 2); const n = 200000, a = t, b = t + 400; const h = (b - a) / n; let s = f(a) + f(b); for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2); return s * h / 3; }
function clusterT(items) { // items: {d, tok, mon}
  const n = items.length; const toksS = [...new Set(items.map((x) => x.tok))].sort(), mons = [...new Set(items.map((x) => x.mon))].sort((a, b) => a - b);
  if (!n) return { n: 0, G_tok: 0, G_mon: 0, m: null, t: null, p: 1 };
  let m = 0; for (const x of items) m += x.d; m /= n;
  const VK = (keyf, keys) => { const S = new Map(), N = new Map(); for (const x of items) { const k = keyf(x); S.set(k, (S.get(k) || 0) + x.d); N.set(k, (N.get(k) || 0) + 1); } const G = S.size; let a = 0, b = 0, c = 0; for (const k of keys) { a += S.get(k) ** 2; b += S.get(k) * N.get(k); c += N.get(k) ** 2; } return G > 1 ? G / (G - 1) * (a - 2 * m * b + m * m * c) / (n * n) : NaN; };
  const tmKeys = [...new Set(items.map((x) => x.tok + '|' + x.mon))].sort();
  const Vt = VK((x) => x.tok, toksS), Vm = VK((x) => x.mon, mons), Vtm = VK((x) => x.tok + '|' + x.mon, tmKeys); const V = Math.max(Vt, Vm, Vt + Vm - Vtm);
  const o = { n, G_tok: toksS.length, G_mon: mons.length, m };
  if (n < 30 || o.G_tok < 10 || o.G_mon < 10 || !(V > 0)) { o.t = null; o.p = 1; o.flagged = true; } else { o.t = m / Math.sqrt(V); o.df = Math.min(o.G_tok, o.G_mon) - 1; o.p = pT(o.t, o.df); }
  return o;
}
const monKey = (d) => { const x = new Date(d * 86400000); return 12 * x.getUTCFullYear() + x.getUTCMonth() + 1; };
const num = (s) => (s === '' || s === undefined ? null : Number(s));
const report = { t_dist_check: [[1.0474, 44], [2.5, 15], [-0.7, 9]].map(([t, df]) => ({ t, df, p_beta: pT(t, df), p_numeric: pTnum(t, df) })) };
const summ = JSON.parse(fs.readFileSync(R + 'exports/big/whale_accum2/inputs/summary.json')); const MY = new Map(summ.tokens.map((t) => [t.base, 20786 - (Math.max(18993, t.firstDay) + 90) + 1]));
for (const X of ['A', 'B']) {
  const l = gz(O + `events_${X}.csv.gz`); const h = l[0].split(','); const ix = Object.fromEntries(h.map((k, i) => [k, i]));
  const V = new Map();
  for (let i = 1; i < l.length; i++) { if (!l[i]) continue; const r = l[i].split(','); const id = r[ix.id]; if (!V.has(id)) V.set(id, { family: r[ix.family], ev: new Map(), ca: new Map(), cb: new Map() }); const v = V.get(id); const q = r[ix.q]; const rec = { base: r[ix.base], d: Number(r[ix.d]), e: Number(r[ix.e]), x90: num(r[ix.x90]), period: r[ix.period], half: r[ix.half], oldnew: r[ix.oldnew] }; if (r[ix.role] === 'event') v.ev.set(q, rec); else { const m = r[ix.role] === 'ctl_a' ? v.ca : v.cb; if (!m.has(q)) m.set(q, []); m.get(q).push(rec); } }
  const res = JSON.parse(fs.readFileSync(A + `results_${X}.json`)); const nul = JSON.parse(fs.readFileSync(A + `null_${X}.json`)); let port = JSON.parse(fs.readFileSync(A + `portfolio_${X}.json`)); if (X === 'B') { const nz = (o) => ({ CAGR: o.cagr, maxDD: o.maxdd, final_equity: o.end_equity }); port = { bench: Object.fromEntries(Object.entries(port.cells).map(([c, v]) => [c, { start: v.start, end: v.end, EW: nz(v.EW), BTC: nz(v.BTC) }])), variants: Object.fromEntries(port.variants.map((v) => [v.id, Object.fromEntries(Object.entries(v.cells).map(([c, x]) => [c, { main: nz(x.main), stressed: nz(x.stressed), EW_x: nz(x.EW_x) }]))])) }; }
  const resBy = new Map(); for (const f of ['P', 'D', 'C', 'E']) for (const v of res.families[f]) resBy.set(v.id, v); for (const k of Object.keys(res.references || {})) for (const v of (Array.isArray(res.references[k]) ? res.references[k] : [])) resBy.set(v.id, v);
  const nulBy = new Map(); if (X === 'A') { for (const f of ['P', 'D', 'C', 'E']) for (const v of nul[f]) nulBy.set(v.id, { T_real: v.T_real, p_null: v.p_null, reps: v.reps.map((r) => (typeof r === 'object' && r !== null ? r.T : r)), newOnly: v.new_only ? { T_real: v.new_only.T_real, p_null: v.new_only.p_null, reps: v.new_only.reps.map((r) => (typeof r === 'object' && r !== null ? r.T : r)) } : null }); } else for (const v of nul.variants) nulBy.set(v.id, { T_real: v.T_real, p_null: v.p_null, reps: v.replicates.map((r) => (typeof r === 'object' && r !== null ? (r.T !== undefined ? r.T : r.T_r) : r)), newOnly: v.new_only ? { T_real: v.new_only.T_real, p_null: v.new_only.p_null, reps: v.new_only.replicates.map((r) => (typeof r === 'object' && r !== null ? (r.T !== undefined ? r.T : r.T_r) : r)) } : null });
  const out = { variants_checked: 0, max_abs_diff: { m_b: 0, t: 0, p: 0, m_a: 0, t_a: 0, p_a: 0 }, count_mismatch: [], BH: {}, pass_recomputed: [], pass_reported: null, null_check: { variants: 0, p_null_mismatch: [], T_real_max_abs_diff: 0, p_null_new_mismatch: [] }, rule_fail_counts: {} };
  const pvals = { P: [], D: [], C: [], E: [] }; const stat = new Map();
  for (const [id, v] of V) {
    const mk = (ctl) => { const items = []; for (const [q, ev] of v.ev) { if (ev.x90 === null) continue; const cs = (ctl.get(q) || []).filter((c) => c.x90 !== null); if (!cs.length) continue; let s = 0; for (const c of cs) s += c.x90; items.push({ d: ev.x90 - s / cs.length, tok: ev.base, mon: monKey(ev.d), period: ev.period, half: ev.half, oldnew: ev.oldnew }); } return items; };
    const ib = mk(v.cb), ia = mk(v.ca); const sb = clusterT(ib), sa = clusterT(ia); stat.set(id, { ib, ia, sb, sa });
    const r = resBy.get(id); if (!r) continue; out.variants_checked++;
    if (r.n !== sb.n || r.G_tok !== sb.G_tok || r.G_mon !== sb.G_mon) out.count_mismatch.push({ id, reported: [r.n, r.G_tok, r.G_mon], mine: [sb.n, sb.G_tok, sb.G_mon] });
    const D = out.max_abs_diff; const up = (k, a, b) => { if (a === null && b === null) return; if (a === null || b === null) { D[k] = Infinity; return; } D[k] = Math.max(D[k], Math.abs(a - b)); };
    up('m_b', r.m_b, sb.m); up('t', r.t, sb.t === null ? null : sb.t); up('p', r.p, sb.p); up('m_a', r.m_a, sa.m); up('t_a', r.t_a, sa.t === null ? null : sa.t); up('p_a', r.p_a, sa.p);
    if (pvals[v.family]) pvals[v.family].push({ id, v: r.v, p: sb.p, m: sb.m });
  }
  for (const f of ['P', 'D', 'C', 'E']) { const o = pvals[f].slice().sort((a, b) => (a.p - b.p) || (a.v - b.v)); let k = 0; o.forEach((x, i) => { if (x.p <= 0.05 * (i + 1) / 16) k = i + 1; }); out.BH[f] = { tests: o.length, k_star_recomputed: k, k_star_reported: res.BH[f].k_star, smallest_p: o[0] && +o[0].p.toFixed(8), smallest_id: o[0] && o[0].id, bh_threshold_for_rank1: 0.05 / 16 }; pvals[f].sigSet = new Set(o.slice(0, k).map((x) => x.id)); }
  // null
  for (const [id, nv] of nulBy) { out.null_check.variants++; const reps = nv.reps; const v = V.get(id) || { ev: new Map() }; let s = 0, n = 0; for (const ev of v.ev.values()) if (ev.x90 !== null && MY.get(ev.base) >= 360) { s += ev.x90; n++; } const Tr = n ? s / n : null; if (Tr !== null && nv.T_real !== null) out.null_check.T_real_max_abs_diff = Math.max(out.null_check.T_real_max_abs_diff, Math.abs(Tr - nv.T_real)); else if (Tr !== nv.T_real) out.null_check.T_real_max_abs_diff = Infinity;
    const p = Tr === null ? 1 : (1 + reps.filter((x) => x !== null && x >= Tr).length) / 101; if (Math.abs(p - nv.p_null) > 1e-8 || reps.length !== 100) out.null_check.p_null_mismatch.push({ id, reported: nv.p_null, mine: p, reps: reps.length }); nv.p_mine = p;
    if (nv.newOnly) { let s2 = 0, n2 = 0; for (const ev of v.ev.values()) if (ev.x90 !== null && MY.get(ev.base) >= 360 && ev.oldnew === 'NEW') { s2 += ev.x90; n2++; } const T2 = n2 ? s2 / n2 : null; const p2 = T2 === null ? 1 : (1 + nv.newOnly.reps.filter((x) => x !== null && x >= T2).length) / 101; if (Math.abs(p2 - nv.newOnly.p_null) > 1e-8 || (T2 !== null && Math.abs(T2 - nv.newOnly.T_real) > 1e-7)) out.null_check.p_null_new_mismatch.push({ id, reported: [nv.newOnly.T_real, nv.newOnly.p_null], mine: [T2, p2] }); } }
  // PASS rules for P
  const cagr = (id, cell, run) => { const c = port.variants[id][cell]; return (run === 'EW_x' ? c.EW_x : c[run || 'main']).CAGR; };
  const fc = out.rule_fail_counts;
  for (const x of pvals.P) { const { ib, ia, sb, sa } = stat.get(x.id); const fails = []; const sub = (items, f) => { const s = items.filter(f); return { n: s.length, m: s.length ? s.reduce((a, b) => a + b.d, 0) / s.length : null }; };
    if (!(sb.m > 0 && pvals.P.sigSet.has(x.id))) fails.push(1);
    if (![(i) => i.period === 'R', (i) => i.period === 'H', (i) => i.half === 'K1', (i) => i.half === 'K2'].every((f) => { const s = sub(ib, f); return s.n >= 15 && s.m > 0; })) fails.push(2);
    { const sH = sub(ia, (i) => i.period === 'H'); if (!(sa.m > 0 && sH.n >= 15 && sH.m > 0)) fails.push(3); }
    if (!(nulBy.get(x.id).p_mine <= 0.05)) fails.push(4);
    { const H = ib.filter((i) => i.period === 'H'); const byT = new Map(); for (const i of H) byT.set(i.tok, (byT.get(i.tok) || 0) + i.d); const ord = [...byT.entries()].sort((a, b) => (b[1] - a[1]) || (a[0] < b[0] ? -1 : 1)); const drop = new Set(ord.slice(0, 3).map((e) => e[0])); const rest = H.filter((i) => !drop.has(i.tok)); if (!(byT.size >= 4 && rest.length && rest.reduce((a, b) => a + b.d, 0) / rest.length > 0)) fails.push(5); }
    { const ew = (c) => port.bench[c].EW.CAGR; if (!(['R', 'H', 'K1', 'K2'].every((c) => cagr(x.id, c) > ew(c)) && cagr(x.id, 'H') > 0 && cagr(x.id, 'H', 'stressed') > ew('H') && cagr(x.id, 'H') > cagr(x.id, 'H', 'EW_x'))) fails.push(6); }
    if (!(sb.n >= 30 && sb.G_tok >= 10)) fails.push(7);
    for (const f of fails) fc[f] = (fc[f] || 0) + 1; if (!fails.length) out.pass_recomputed.push(x.id); x.fails = fails; }
  out.per_P_variant_failed_rules = Object.fromEntries(pvals.P.map((x) => [x.id.slice(2), x.fails.join('')]));
  out.pass_reported = X === 'A' ? res.pass_list : res.pass;
  out.P_table = pvals.P.sort((a, b) => a.v - b.v).map((x) => { const s = stat.get(x.id); return { id: x.id, n: s.sb.n, m_b: +s.sb.m.toFixed(4), p: +s.sb.p.toFixed(4), m_a: +s.sa.m.toFixed(4), p_null: +nulBy.get(x.id).p_mine.toFixed(4) }; });
  // portfolio: final equity from the position list; CAGR from final equity
  { const pl = gz(O + `positions_${X}.csv.gz`); const ph = pl[0].split(','); const pi = Object.fromEntries(ph.map((k, i) => [k, i])); const sum = new Map(); let nPos = 0, retDev = 0, retChecked = 0;
    for (let i = 1; i < pl.length; i++) { if (!pl[i]) continue; const r = pl[i].split(','); const k = r[pi.id] + '|' + r[pi.cell]; sum.set(k, (sum.get(k) || 0) + Number(r[pi.pnl])); nPos++; if (r[pi.reason] === 'hold') { retChecked++; const exp = (1 - 0.0015) ** 2 * Number(r[pi.exit_px]) / Number(r[pi.entry_px]) - 1; if (Math.abs(exp - Number(r[pi.net_ret])) > 1e-6) retDev++; } }
    let maxEq = 0, maxC = 0, n = 0; const dayOf = (s) => Date.parse(s + 'T00:00:00Z') / 86400000;
    for (const id of Object.keys(port.variants)) for (const cell of ['R', 'H', 'K1', 'K2', 'NEW']) { const c = port.variants[id][cell]; if (!c || !c.main) continue; const eq = 1 + (sum.get(id + '|' + cell) || 0); maxEq = Math.max(maxEq, Math.abs(eq - c.main.final_equity)); const N = dayOf(port.bench[cell].end) - dayOf(port.bench[cell].start) + 1; const cg = Math.pow(c.main.final_equity, 365.25 / N) - 1; maxC = Math.max(maxC, Math.abs(cg - c.main.CAGR)); n++; }
    out.portfolio_check = { positions: nPos, variant_cells: n, max_abs_diff_final_equity_vs_1_plus_sum_pnl: maxEq, max_abs_diff_CAGR_from_final_equity: maxC, hold_exits_checked: retChecked, hold_exits_where_net_ret_differs_from_fee_formula_without_funding: retDev }; }
  report[X] = out;
}
fs.writeFileSync(path.join(__dirname, 'stats_recompute.json'), JSON.stringify(report, null, 1));
for (const X of ['A', 'B']) { const { P_table, per_P_variant_failed_rules, ...r } = report[X]; console.log(X, JSON.stringify(r)); if (X === 'A') { console.log(JSON.stringify(per_P_variant_failed_rules)); P_table.forEach((x) => console.log('  ', JSON.stringify(x))); } }
console.log(JSON.stringify(report.t_dist_check));
