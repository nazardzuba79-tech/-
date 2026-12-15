#!/usr/bin/env node
// Optional cross-check of plan section 13 (PREREGISTRATION_WHALE_ACCUM_2.md): builders' GT / GC and first funders
// against the shared inputs/ files (built by build_inputs2.js, a third, independent code path).
// - GT, GC: a seeded random sample of 40 distinct addresses of acc_<X>.csv.gz; every acc row of these addresses is
//   compared with cum_transfers / cum_counterparties of inputs/addr_day at the last row with day <= d (plan 2.3).
// - first funders: every (token, address) of watch_A.json and watch_B.json against inputs/first_funder (plan 2.8).
// IN / OX are not in any builder output per address-day, so they are not cross-checked here.
// Usage: node analysis/whale_accum2/cross_check_inputs.js [dir with acc files]   (cwd = research/csi/tradingview)
'use strict';
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const AN = path.join(ROOT, 'analysis', 'whale_accum2');
const W2 = path.join(ROOT, 'exports', 'big', 'whale_accum2');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : path.join(W2, 'out');
const INP = path.join(W2, 'inputs');
const gzLines = f => zlib.gunzipSync(fs.readFileSync(f)).toString('latin1').split('\n').filter(Boolean);
const isoDay = d => new Date(d * 86400000).toISOString().slice(0, 10);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const res = { seed: 20261211, acc: {}, first_funder: {} };
for (const X of ['A', 'B']) {
  const rows = gzLines(path.join(OUT, `acc_${X}.csv.gz`)); const h = rows[0].split(',');
  const iA = h.indexOf('address'), iD = h.indexOf('d'), iGT = h.indexOf('GT'), iGC = h.indexOf('GC'), iB = h.indexOf('base');
  const byAddr = new Map();
  for (let i = 1; i < rows.length; i++) { const p = rows[i].split(','); if (!byAddr.has(p[iA])) byAddr.set(p[iA], []); byAddr.get(p[iA]).push(p); }
  const all = [...byAddr.keys()].sort(); const rng = mulberry32(res.seed); const pick = new Set();
  while (pick.size < 40) pick.add(all[Math.floor(rng() * all.length)]);
  const shards = new Map(); for (const a of pick) { const s = parseInt(a.slice(2, 5), 16) % 128; if (!shards.has(s)) shards.set(s, []); shards.get(s).push(a); }
  let checked = 0, bad = 0; const examples = []; let noRow = 0;
  for (const [s, addrs] of shards) {
    const set = new Set(addrs); const series = new Map(addrs.map(a => [a, []]));
    for (const l of gzLines(path.join(INP, 'addr_day', `shard_${String(s).padStart(3, '0')}.csv.gz`))) { const a = l.slice(0, 42); if (!set.has(a)) continue; const p = l.split(','); series.get(a).push([+p[1], +p[2], +p[3]]); }
    for (const a of addrs) {
      const ser = series.get(a).sort((x, y) => x[0] - y[0]);
      for (const p of byAddr.get(a)) {
        const d = +p[iD]; let gt = 0, gc = 0, found = false; for (const r of ser) { if (r[0] <= d) { gt = r[1]; gc = r[2]; found = true; } else break; }
        checked++; if (!found) noRow++;
        if (gt !== +p[iGT] || gc !== +p[iGC]) { bad++; if (examples.length < 5) examples.push({ address: a, base: p[iB], d, builder: [+p[iGT], +p[iGC]], inputs: [gt, gc] }); }
      }
    }
  }
  res.acc[X] = { distinct_addresses_in_acc: all.length, sampled_addresses: pick.size, acc_rows_checked: checked, rows_without_addr_day_row: noRow, GT_or_GC_mismatches: bad, examples };
}
// first funders of watch addresses
const summary = JSON.parse(fs.readFileSync(path.join(INP, 'summary.json'), 'utf8'));
const fileOf = Object.fromEntries(summary.tokens.map(t => [t.base, t.file]));
const want = { A: new Map(), B: new Map() };
const WA = JSON.parse(fs.readFileSync(path.join(AN, 'watch_A.json'), 'utf8')), WB = JSON.parse(fs.readFileSync(path.join(AN, 'watch_B.json'), 'utf8'));
for (const e of [...WA.confirmed, ...WA.pending_confirmation]) for (const w of e.whales) want.A.set(e.base + '|' + w.address, w.first_funder ? [w.first_funder.address, w.first_funder.day] : null);
for (const t of WB.tokens) for (const v of t.variants) for (const w of v.addresses) want.B.set(t.base + '|' + w.address, w.first_funder ? [w.first_funder, w.first_funder_day] : null);
const ffCache = new Map();
const ffOf = (base) => { if (!ffCache.has(base)) { const m = new Map(); const f = fileOf[base].replace(/\.csv\.gz$/, ''); for (const l of gzLines(path.join(INP, 'first_funder', f + '.csv.gz')).slice(1)) { const p = l.split(','); m.set(p[0], [p[5], isoDay(+p[1])]); } ffCache.set(base, m); } return ffCache.get(base); };
for (const X of ['A', 'B']) {
  let n = 0, bad = 0; const examples = [];
  for (const [k, v] of want[X]) { const [base, a] = k.split('|'); const ref = ffOf(base).get(a) || null; n++; if (JSON.stringify(ref) !== JSON.stringify(v)) { bad++; if (examples.length < 5) examples.push({ k, builder: v, inputs: ref }); } }
  res.first_funder[X] = { token_address_pairs_checked: n, mismatches: bad, examples };
}
res.ok = ['A', 'B'].every(X => res.acc[X].GT_or_GC_mismatches === 0 && res.first_funder[X].mismatches === 0);
console.log(JSON.stringify(res, null, 1));
fs.writeFileSync(path.join(AN, 'cross_check_inputs.json'), JSON.stringify(res, null, 1));
