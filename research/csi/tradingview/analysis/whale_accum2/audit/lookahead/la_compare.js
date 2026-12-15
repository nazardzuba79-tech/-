'use strict';
// compare a truncated (cut day K) builder-B run with a reference run on everything that must not depend on data after K
// usage: node la_compare.js <truncOutDir> <K> [refOutDir]   (default reference = the repo's final B outputs)
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [TR, Ks, REF] = process.argv.slice(2); const K = Number(Ks);
const R = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/';
const refF = (n) => (REF ? path.join(REF, n) : (n.endsWith('.json') ? R + 'analysis/whale_accum2/' + n : R + 'exports/big/whale_accum2/out/' + n));
const gz = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n');
const out = { K, iso: new Date(K * 86400000).toISOString().slice(0, 10), trunc: TR, ref: REF || 'repo final B outputs' };
const tokSet = new Set(JSON.parse(fs.readFileSync(path.join(TR, 'events_B.json'))).meta.universe.T2 || []);
function cmp(name, a, b, ex) { let onlyA = 0, onlyB = 0, diff = 0; const e = []; for (const [k, v] of a) { const w = b.get(k); if (w === undefined) { onlyA++; if (e.length < ex) e.push('only_ref ' + k + ' ' + v); } else if (w !== v) { diff++; if (e.length < ex) e.push('diff ' + k + ' ref=' + v + ' trunc=' + w); } } for (const [k, v] of b) if (!a.has(k)) { onlyB++; if (e.length < ex) e.push('only_trunc ' + k + ' ' + v); } out[name] = { ref: a.size, trunc: b.size, only_ref: onlyA, only_trunc: onlyB, different: diff, examples: e }; }
// acc
{ const rd = (f) => { const base = new Map(), conf = new Map(); const l = gz(f); for (let i = 1; i < l.length; i++) { if (!l[i]) continue; const r = l[i].split(','); const d = Number(r[3]); if (tokSet.size && !tokSet.has(r[2])) continue; const k = r.slice(0, 5).join(','); if (d <= K - 1) base.set(k, r.slice(5, 13).join(',')); if (d + 30 <= K) conf.set(k, r.slice(13).join(',')); } return { base, conf }; };
  const a = rd(refF('acc_B.csv.gz')), b = rd(path.join(TR, 'acc_B.csv.gz')); cmp('acc_rows_d_le_K-1 (family,NQ,BM,buy_days,L,cs,GT,GC)', a.base, b.base, 6); cmp('acc_conf_d+30_le_K (conf,conf_fail,owners)', a.conf, b.conf, 6); }
// signals
{ const rd = (f) => { const m = new Map(); const l = gz(f); for (let i = 1; i < l.length; i++) { if (!l[i]) continue; const r = l[i].split(','); if (Number(r[3]) <= K - 1 && (!tokSet.size || tokSet.has(r[2]))) m.set(r.slice(0, 4).join(','), r.slice(4).join(',')); } return m; };
  cmp('signals_c_le_K-1 (d_und,NO,agg_pct,exf_pct; all families and references)', rd(refF('signals_B.csv.gz')), rd(path.join(TR, 'signals_B.csv.gz')), 6); }
// events (e <= K) and control (b) picks
{ const rd = (f) => { const m = new Map(); const j = JSON.parse(fs.readFileSync(f)); for (const V of j.variants) for (const ev of V.events) { if (ev.e > K || (tokSet.size && !tokSet.has(ev.base))) continue; const { period, x30, x90, x180, net30, net90, net180, hit2_180, death180, stressed90, usable_a, usable_b, unmatched_a, ...rest } = ev; m.set(V.id + ',' + ev.base + ',' + ev.c, JSON.stringify(Object.fromEntries(Object.entries(rest).filter(([k]) => ['q', 'd_und', 'c', 'e', 'instrument', 'P0', 'NO', 'wallets', 'AGG', 'EXF', 'half', 'oldnew', 'price_context', 'unmatched_b'].includes(k))))); } return m; };
  cmp('events_entry_le_K (q,d_und,c,e,instrument,P0,NO,wallets,AGG,EXF,price_context)', rd(refF('events_B.json')), rd(path.join(TR, 'events_B.json')), 4); }
{ const rd = (f) => { const ev = new Map(), ctl = new Map(); const l = gz(f); const h = l[0].split(','); const ix = (k) => h.indexOf(k); for (let i = 1; i < l.length; i++) { if (!l[i]) continue; const r = l[i].split(','); const id = r[ix('id')], q = r[ix('q')], role = r[ix('role')]; if (role === 'event') ev.set(id + ',' + q, Number(r[ix('e')])); } for (let i = 1; i < l.length; i++) { if (!l[i]) continue; const r = l[i].split(','); if (r[ix('role')] !== 'ctl_b') continue; const k = r[ix('id')] + ',' + r[ix('q')]; if (!(ev.get(k) <= K)) continue; ctl.set(k, (ctl.get(k) || '') + '|' + r[ix('base')] + ':' + r[ix('d')] + ':' + r[ix('instrument')] + ':' + r[ix('P0')]); } return ctl; };
  cmp('control_b_picks_for_events_entry_le_K', rd(refF('events_B.csv.gz')), rd(path.join(TR, 'events_B.csv.gz')), 4); }
const tot = Object.values(out).filter((v) => v && typeof v === 'object').reduce((s, v) => s + v.only_ref + v.only_trunc + v.different, 0); out.total_mismatches = tot;
fs.writeFileSync(path.join(TR, '..', 'la_compare' + (REF ? '_vs_' + path.basename(path.dirname(REF)) : '') + '.json'), JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(out)) { if (v && typeof v === 'object') { const { examples, ...r } = v; console.log(k, JSON.stringify(r)); examples.forEach((x) => console.log('    ' + x.slice(0, 300))); } else console.log(k, v); }
