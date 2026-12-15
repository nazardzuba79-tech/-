// Reader for the footprint dataset exports/big/clusters/fp15/<COIN>/<date>.json.gz (format: exports/big/clusters/FORMAT.md).
//   const fp = require('./fp_lib');
//   fp.load('BTC', '2026-02-18', '2026-12-02')            -> 15m bars (UTC open time t, ms), oldest first
//   fp.toHour(bars15)                                      -> 1h bars (UTC hour boundaries) aggregated from 15m
//   fp.levelsAtStep(bar, 10)                               -> [[price, sellVol, buyVol], ...] at an ATAS-style step (ceil buckets)
//   fp.levelsAtStep(bar, 10, 'floor', 1)                    -> same, floor buckets [k, k+step) rebuilt exactly from the at-price volumes
//   fp.loadOI('BTC'), fp.loadFunding('BTC')                -> Map(ms -> value)
// 1h bars are built only from complete hours (all four 15m bars present); a missing 15m bar drops that hour.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..', 'exports', 'big', 'clusters');

function load(coin, from, to) {
  const out = [];
  for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 864e5) {
    const f = path.join(ROOT, 'fp15', coin, new Date(t).toISOString().slice(0, 10) + '.json.gz');
    if (!fs.existsSync(f)) continue;
    for (const b of JSON.parse(zlib.gunzipSync(fs.readFileSync(f)))) out.push(b);
  }
  return out;
}

function mergeLevels(list) { // list of level arrays (same step) -> merged, ascending
  const m = new Map();
  for (const L of list) for (const [p, s, b, sa = 0, ba = 0] of L) { const a = m.get(p) || [0, 0, 0, 0]; a[0] += s; a[1] += b; a[2] += sa; a[3] += ba; m.set(p, a); }
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  return [...m.entries()].sort((x, y) => x[0] - y[0]).map(([p, a]) => (a[2] || a[3] ? [p, r6(a[0]), r6(a[1]), r6(a[2]), r6(a[3])] : [p, r6(a[0]), r6(a[1])]));
}

function aggregate(group, t) {
  const r6 = (x) => Math.round(x * 1e6) / 1e6; const sum = (k) => r6(group.reduce((s, b) => s + b[k], 0));
  return { t, o: group[0].o, h: Math.max(...group.map((b) => b.h)), l: Math.min(...group.map((b) => b.l)), c: group[group.length - 1].c,
    v: sum('v'), bv: sum('bv'), sv: sum('sv'), d: sum('d'), n: group.reduce((s, b) => s + b.n, 0), nb: group.reduce((s, b) => s + b.nb, 0), rv: sum('rv'), rd: sum('rd'), L: mergeLevels(group.map((b) => b.L)) };
}

function toHour(bars15) {
  const byH = new Map();
  for (const b of bars15) { const h = Math.floor(b.t / 3600000) * 3600000; (byH.get(h) || byH.set(h, []).get(h)).push(b); }
  const out = [];
  for (const [h, g] of [...byH.entries()].sort((a, b) => a[0] - b[0])) { if (g.length !== 4) continue; g.sort((a, b) => a.t - b.t); out.push(aggregate(g, h)); }
  return out;
}

// step in USD (a multiple of the stored step: BTC 1, ETH 0.1). mode 'ceil' (ATAS) or 'floor'.
function levelsAtStep(bar, step, mode = 'ceil', storedStep = null) { // storedStep: 1 for BTC, 0.1 for ETH (guessed if omitted)
  const m = new Map(); const k = (x) => +x.toFixed(6);
  const add = (p, s, b) => { const a = m.get(p) || [0, 0]; a[0] += s; a[1] += b; m.set(p, a); };
  const base = storedStep || (bar.L.every((r) => Number.isInteger(r[0])) ? 1 : 0.1);
  for (const [p, s, b, sa = 0, ba = 0] of bar.L) {
    if (mode === 'ceil') add(k(Math.ceil(k(p / step)) * step), s, b);
    else { add(k(Math.floor(k((p - base) / step)) * step), s - sa, b - ba); add(k(Math.floor(k(p / step)) * step), sa, ba); }
  }
  const r6 = (x) => Math.round(x * 1e6) / 1e6;
  return [...m.entries()].filter(([, a]) => r6(a[0]) || r6(a[1])).sort((x, y) => x[0] - y[0]).map(([p, a]) => [p, r6(a[0]), r6(a[1])]);
}

function loadCsvMap(file) { const m = new Map(); for (const line of fs.readFileSync(file, 'utf8').split('\n').slice(1)) { const r = line.split(','); if (r.length >= 2 && r[0]) m.set(+r[0], +r[1]); } return m; }
const loadOI = (coin) => loadCsvMap(path.join(ROOT, `oi_15m_${coin}.csv`));
const loadFunding = (coin) => loadCsvMap(path.join(ROOT, `funding_${coin}.csv`));

module.exports = { ROOT, load, toHour, levelsAtStep, mergeLevels, loadOI, loadFunding };
