#!/usr/bin/env node
// Independent verifier (PART A of PREREGISTRATION_COMBINATIONS.md): recompute the 60/40 split, holdout mean and t
// for A1-A4 from the builder's saved event list (events_partA.csv: per-event close-to-close returns r_h and rbtc_h),
// NOT from his aggregates. Trade result recomputed from r and rbtc here: long = (r - rbtc) - 0.003,
// short = -(r - rbtc) - 0.003. Split re-derived here: events with a 7-day result ordered by event day, then coin id;
// first floor(0.6 n) = selection, rest = holdout. Information only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const CSV = path.join(__dirname, 'events_partA.csv');
const COST = 0.003;
function parseCsv(txt) {
  const lines = txt.trim().split(/\r?\n/); const head = lines[0].split(',');
  return lines.slice(1).map((ln) => { const out = []; let cur = '', q = false; for (const ch of ln) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return Object.fromEntries(head.map((h, i) => [h, out[i]])); });
}
function st(xs) {
  const n = xs.length; if (!n) return { n: 0 };
  const m = xs.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  return { n, mean: +(m * 100).toFixed(3), t: +(m / (sd / Math.sqrt(n))).toFixed(3), win: +(xs.filter((x) => x > 0).length / n).toFixed(3) };
}
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 86400000).toISOString().slice(0, 10);
const ev = parseCsv(fs.readFileSync(CSV, 'utf8'));
const SIDE = { A1: 1, A2: 1, A3: -1, A4: -1 };
const out = {};
let mism = 0;
for (const rule of ['A1', 'A2', 'A3', 'A4']) {
  const e = ev.filter((x) => x.rule === rule);
  const res = (x, h) => (x['r_' + h] === '' ? null : SIDE[rule] * (+x['r_' + h] - +x['rbtc_' + h]) - COST);
  const absr = (x, h) => (x['r_' + h] === '' ? null : SIDE[rule] * +x['r_' + h] - COST);
  // check builder's excess_net column against own formula
  for (const x of e) for (const h of [1, 3, 7, 30]) if (x['r_' + h] !== '' && Math.abs(res(x, h) - +x['excess_net_' + h]) > 2e-5) mism++;
  const d7 = e.filter((x) => res(x, 7) != null).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.coin < b.coin ? -1 : 1));
  const nSel = Math.floor(d7.length * 0.6);
  const sel = d7.slice(0, nSel), hold = d7.slice(nSel);
  const splitAgrees = sel.every((x) => x.split === 'selection') && hold.every((x) => x.split === 'holdout');
  // conservative alternative split: whole boundary day goes to selection (no same-day cluster straddling)
  const bday = hold.length ? hold[0].day : null;
  const holdStrict = hold.filter((x) => x.day > bday || sel.every((s) => s.day !== bday));
  // non-overlap (per coin, entry >= 7 days after previous kept entry)
  const last = {}; const no = [];
  for (const x of [...hold].sort((a, b) => (a.entry_day < b.entry_day ? -1 : a.entry_day > b.entry_day ? 1 : 0))) { if (last[x.coin] && x.entry_day < addDays(last[x.coin], 7)) continue; last[x.coin] = x.entry_day; no.push(x); }
  // one event per day (average same-day events into one observation) -> clustering robustness
  const byDay = {}; for (const x of hold) (byDay[x.day] = byDay[x.day] || []).push(res(x, 7));
  const dayAvg = Object.values(byDay).map((v) => v.reduce((a, b) => a + b, 0) / v.length);
  const exPAXG_LSETH = hold.filter((x) => !['pax-gold', 'liquid-staked-ethereum'].includes(x.coin));
  out[rule] = {
    events: e.length, with7d: d7.length, n_selection: sel.length, boundary_day: bday, split_matches_builder: splitAgrees,
    selection_7d_excess_net: st(sel.map((x) => res(x, 7))),
    holdout_7d_excess_net: st(hold.map((x) => res(x, 7))),
    holdout_7d_abs_net: st(hold.map((x) => absr(x, 7))),
    holdout_other_h_excess_net: Object.fromEntries([1, 3, 30].map((h) => [h, st(hold.filter((x) => res(x, h) != null).map((x) => res(x, h)))])),
    holdout_non_overlap_7d: st(no.map((x) => res(x, 7))),
    holdout_boundary_day_to_selection_7d: st(holdStrict.map((x) => res(x, 7))),
    holdout_one_obs_per_day_7d: st(dayAvg),
    holdout_without_PAXG_LsETH_7d: st(exPAXG_LSETH.map((x) => res(x, 7))),
    PASS_plan: (() => { const s = st(hold.map((x) => res(x, 7))); return s.n >= 30 && s.mean > 0 && s.t > 2; })(),
  };
}
out.excess_net_column_mismatches = mism;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(__dirname, 'verify_A_stats.json'), JSON.stringify(out, null, 1));
