// Look-ahead test of the BUILDER's own condition code (combo_scan.js, functions build/conditions/tradeKit only; main is not run).
// For several cut points T, all data after the close of 4h bar T-1 is removed (bars, hourly opens, funding, OI); every
// condition value/defined flag on bars < T must be identical to the full-data run. Any difference = look-ahead.
// Usage: node analysis/combo/verify_B_lookahead.js
'use strict';
const fs = require('fs'); const path = require('path'); const Module = require('module');
const src = fs.readFileSync(path.join(__dirname, 'combo_scan.js'), 'utf8');
const cut = src.indexOf('// ---------------- main'); if (cut < 0) throw new Error('marker');
const req = Module.createRequire(path.join(__dirname, 'combo_scan.js'));
const lib = new Function('require', '__dirname', src.slice(0, cut) + '\nreturn { build, conditions, tradeKit };')(req, __dirname);
const H4 = 4 * 3600e3;
function truncate(D0, T) {
  const H = {}; for (const k of Object.keys(D0.H)) H[k] = Array.isArray(D0.H[k]) ? D0.H[k].slice(0, T) : D0.H[k];
  const lastClose = H.ms[T - 1] + H4;
  const hourOpen = new Map([...D0.hourOpen].filter(([m]) => m < lastClose));
  const funding = D0.funding.filter((f) => f.ms <= lastClose);
  const oimap = new Map([...D0.oi.map].filter(([m]) => m <= lastClose));
  return { H, hourOpen, funding, oi: { map: oimap, file: D0.oi.file } };
}
let totalDiff = 0;
for (const sym of ['btc', 'eth', 'sol']) {
  const D0 = lib.build(sym); const full = lib.conditions(D0); const N = D0.H.ms.length;
  const cuts = [0.35, 0.5, 0.62, 0.8, 0.97].map((x) => Math.floor(N * x)).concat([N - 7]);
  for (const T of cuts) {
    const tr = lib.conditions(truncate(D0, T)); let diff = 0; const where = [];
    for (let c = 0; c < 20; c++) for (let i = 0; i < T; i++) if (tr.val[c][i] !== full.val[c][i] || tr.def[c][i] !== full.def[c][i]) { diff++; if (where.length < 5) where.push(`C${c + 1}@${D0.H.time[i]}`); }
    totalDiff += diff; console.log(sym, 'cut at', D0.H.time[T - 1], 'differences on earlier bars:', diff, where.join(' '));
  }
}
console.log(totalDiff === 0 ? 'NO LOOK-AHEAD in builder conditions' : 'LOOK-AHEAD FOUND');
