'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = __dirname; const BIGOUT = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/exports/big/whale_accum2/out/';
const MY = fs.readdirSync(OUT).filter((f) => f.startsWith('meta_')).map((f) => f.slice(5, -5)); const MYS = new Set(MY);
const res = { tokens: MY.length, token_list: MY.sort() };
for (const X of ['A', 'B']) {
  const ref = new Map(); const lines = zlib.gunzipSync(fs.readFileSync(BIGOUT + `acc_${X}.csv.gz`)).toString().split('\n');
  for (let i = 1; i < lines.length; i++) { if (!lines[i]) continue; const r = lines[i].split(','); if (!MYS.has(r[2])) continue; ref.set(r.slice(0, 5).join(','), r); }
  const mine = new Map(); for (const b of MY) for (const l of fs.readFileSync(path.join(OUT, `acc_${b}.csv`), 'utf8').split('\n')) { if (!l) continue; const r = l.split(','); mine.set(r.slice(0, 5).join(','), r); }
  const o = { ref_rows: ref.size, my_rows: mine.size, only_ref: 0, only_mine: 0, field_diffs: {}, examples: [] }; const names = ['family', 'NQ', 'BM', 'buy_days', 'L', 'cs', 'GT', 'GC', 'conf', 'conf_fail', 'owner_P'];
  for (const [k, r] of ref) { const m = mine.get(k); if (!m) { o.only_ref++; if (o.examples.length < 6) o.examples.push('only_ref ' + r.join(',')); continue; } for (let j = 0; j < names.length; j++) if (r[5 + j] !== m[5 + j]) { o.field_diffs[names[j]] = (o.field_diffs[names[j]] || 0) + 1; if (o.examples.length < 12) o.examples.push(`diff ${names[j]} ${k} ref=${r[5 + j]} mine=${m[5 + j]}`); } }
  for (const k of mine.keys()) if (!ref.has(k)) { o.only_mine++; if (o.examples.length < 12) o.examples.push('only_mine ' + mine.get(k).join(',')); }
  res['acc_vs_' + X] = o;
  const sref = new Map(); const sl = zlib.gunzipSync(fs.readFileSync(BIGOUT + `signals_${X}.csv.gz`)).toString().split('\n');
  for (let i = 1; i < sl.length; i++) { if (!sl[i]) continue; const r = sl[i].split(','); if (!MYS.has(r[2]) || !['P', 'D', 'C'].includes(r[0])) continue; sref.set(r[1] + ',' + r[2] + ',' + r[3], r); }
  const smine = new Map(); for (const b of MY) for (const l of fs.readFileSync(path.join(OUT, `sig_${b}.csv`), 'utf8').split('\n')) { if (!l) continue; const r = l.split(','); smine.set(r[1] + ',' + r[2] + ',' + r[3], r); }
  const s = { ref_rows: sref.size, my_rows: smine.size, only_ref: 0, only_mine: 0, d_und: 0, NO: 0, agg: 0, exf: 0, examples: [] };
  for (const [k, r] of sref) { const m = smine.get(k); if (!m) { s.only_ref++; if (s.examples.length < 6) s.examples.push('only_ref ' + r.join(',')); continue; } if (r[4] !== m[4]) s.d_und++; if (r[5] !== m[5]) { s.NO++; if (s.examples.length < 10) s.examples.push('NO ' + k + ' ref=' + r[5] + ' mine=' + m[5]); } if (Math.abs(Number(r[6]) - Number(m[6])) > 1.5e-8) { s.agg++; if (s.examples.length < 10) s.examples.push('agg ' + k + ' ref=' + r[6] + ' mine=' + m[6]); } if (Math.abs(Number(r[7]) - Number(m[7])) > 1.5e-8) { s.exf++; if (s.examples.length < 10) s.examples.push('exf ' + k + ' ref=' + r[7] + ' mine=' + m[7]); } }
  for (const k of smine.keys()) if (!sref.has(k)) { s.only_mine++; if (s.examples.length < 10) s.examples.push('only_mine ' + smine.get(k).join(',')); }
  res['signals_PDC_vs_' + X] = s;
}
fs.writeFileSync(path.join(OUT, 'compare.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1));
