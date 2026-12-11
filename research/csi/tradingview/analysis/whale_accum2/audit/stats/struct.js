'use strict';
// Auditor: (1) rebuild episodes / cooldown / events from the SIG* day lists and compare with the builders' event lists;
// (2) structural checks of the portfolio position lists; (3) T* from the events.
const fs = require('fs'), zlib = require('zlib');
const R = 'C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/'; const A = R + 'analysis/whale_accum2/', O = R + 'exports/big/whale_accum2/out/';
const gz = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n');
const out = {};
for (const X of ['A', 'B']) {
  const sig = new Map(); const sl = gz(O + `signals_${X}.csv.gz`);
  for (let i = 1; i < sl.length; i++) { if (!sl[i]) continue; const r = sl[i].split(','); const k = r[1] + '|' + r[2]; if (!sig.has(k)) sig.set(k, []); sig.get(k).push(Number(r[3])); }
  const mine = new Map(); let episodes = 0, skipped = 0;
  for (const [k, days] of sig) { days.sort((a, b) => a - b); let prev = null, lastEv = null; for (const d of days) { const newEp = prev === null || d - prev > 30; prev = d; if (!newEp) continue; episodes++; if (lastEv !== null && d - lastEv <= 89) { skipped++; continue; } lastEv = d; const id = k.split('|')[0]; if (!mine.has(id)) mine.set(id, []); mine.get(id).push([d, k.split('|')[1]]); } }
  const el = gz(O + `events_${X}.csv.gz`); const h = el[0].split(','); const ix = Object.fromEntries(h.map((k, i) => [k, i])); const rep = new Map(); const evBy = new Map();
  for (let i = 1; i < el.length; i++) { if (!el[i]) continue; const r = el[i].split(','); if (r[ix.role] !== 'event') continue; const id = r[ix.id]; if (!rep.has(id)) rep.set(id, []); rep.get(id).push([Number(r[ix.d]), r[ix.base], Number(r[ix.q]), Number(r[ix.e]), r[ix.P0], r[ix.period], r[ix.oldnew], r[ix.half]]); evBy.set(id + '|' + r[ix.base] + '|' + r[ix.e], r); }
  let ids = 0, evMine = 0, evRep = 0, mism = 0, qMism = 0, eMism = 0; const ex = [];
  for (const id of new Set([...mine.keys(), ...rep.keys()])) { ids++; const a = (mine.get(id) || []).sort((x, y) => (x[0] - y[0]) || (x[1] < y[1] ? -1 : 1)); const b = (rep.get(id) || []).sort((x, y) => x[2] - y[2]); evMine += a.length; evRep += b.length; if (a.length !== b.length) { mism++; if (ex.length < 5) ex.push(id + ' mine ' + a.length + ' reported ' + b.length); continue; } for (let q = 0; q < a.length; q++) { if (a[q][0] !== b[q][0] || a[q][1] !== b[q][1]) { qMism++; if (ex.length < 5) ex.push(id + ' q' + q + ' mine ' + a[q] + ' rep ' + b[q].slice(0, 2)); } if (b[q][3] !== b[q][0] + 1) eMism++; } }
  // T*
  const set = new Map(); for (const [id, arr] of rep) if (id.startsWith('P_') && !id.includes('_M1_')) for (const r of arr) if (r[3] <= 20698) set.set(r[1] + '|' + r[0], r[3]); const ent = [...set.values()]; let T = null; const qs = [];
  for (let y = 2022; y <= 2027; y++) for (const m of [0, 3, 6, 9]) { const dq = Date.UTC(y, m, 1) / 86400000; if (dq < 19083) continue; const sh = ent.filter((x) => x < dq).length / ent.length; if (T === null && sh >= 0.5) T = dq; }
  const lo = Date.UTC(2023, 6, 1) / 86400000, hi = Date.UTC(2025, 0, 1) / 86400000; const Tc = Math.min(hi, Math.max(lo, T)); let perMism = 0; for (const arr of rep.values()) for (const r of arr) if ((r[3] < Tc ? 'R' : 'H') !== r[5]) perMism++;
  // positions
  const pl = gz(O + `positions_${X}.csv.gz`); const ph = pl[0].split(','); const pi = Object.fromEntries(ph.map((k, i) => [k, i])); const byKey = new Map(); let nPos = 0, noEvent = 0, pxMism = 0, shortHold = 0;
  for (let i = 1; i < pl.length; i++) { if (!pl[i]) continue; const r = pl[i].split(','); nPos++; const k = r[pi.id] + '|' + r[pi.cell]; if (!byKey.has(k)) byKey.set(k, []); const p = { base: r[pi.base], en: Number(r[pi.entry_day]), ex: Number(r[pi.exit_day]), reason: r[pi.reason] }; byKey.get(k).push(p); const ev = evBy.get(r[pi.id] + '|' + p.base + '|' + p.en); if (!ev) noEvent++; else if (Number(ev[ix.P0]) !== Number(r[pi.entry_px])) pxMism++; if (p.reason === 'hold' && p.ex - p.en < 90) shortHold++; }
  let maxOpen = 0, overlapSameToken = 0; for (const arr of byKey.values()) { const days = new Map(); for (const p of arr) { for (const q of arr) if (q !== p && q.base === p.base && q.en >= p.en && q.en < p.ex) overlapSameToken++; days.set(p.en, 0); } for (const d of days.keys()) { const open = arr.filter((p) => p.en <= d && (p.ex > d || p.reason === 'period_end')).length; if (open > maxOpen) maxOpen = open; } }
  out[X] = { variant_ids: ids, sig_token_series: sig.size, episodes, cooldown_skipped: skipped, events_rebuilt: evMine, events_reported: evRep, ids_with_count_mismatch: mism, event_day_or_token_mismatch: qMism, entry_not_c_plus_1: eMism, examples: ex, T_star_recomputed: new Date(Tc * 86400000).toISOString().slice(0, 10), union_P_events_entry_le_20698: ent.length, period_label_mismatch: perMism, positions: { n: nPos, without_matching_event: noEvent, entry_px_not_event_P0: pxMism, hold_exit_before_90_days: shortHold, max_open_at_any_entry_day: maxOpen, overlapping_positions_same_token: overlapSameToken } };
}
fs.writeFileSync(__dirname + '/struct.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out));
