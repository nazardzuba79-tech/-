'use strict';
// classify accumulating wallets at all test-variant events (descriptive audit, local files only)
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [BIG, EVJ, OUTF] = process.argv.slice(2);
const WA = path.join(BIG, 'whale_accum');
const E = JSON.parse(fs.readFileSync(EVJ));
const uni = JSON.parse(fs.readFileSync(path.join(WA, 'universe.json'))); const cov = JSON.parse(fs.readFileSync(path.join(WA, 'coverage.json')));
const known = JSON.parse(fs.readFileSync(path.join(WA, 'labels/known_addresses.json'))).addresses; const KN = new Map(Object.entries(known).map(([a, v]) => [a.toLowerCase(), v.category]));
const lp = JSON.parse(fs.readFileSync(path.join(WA, 'labels/lp_pools.json'))); const POOL = new Set(); for (const arr of Object.values(lp)) for (const p of arr) POOL.add(p.pool.toLowerCase());
const fl = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'labels/address_flags.csv.gz'))).toString('latin1').split('\n'); const fh = fl[0].split(','); const iS = fh.indexOf('candidate_exchange_sink');
const SINK = new Set(); for (let i = 1; i < fl.length; i++) { const p = fl[i].split(','); if (p[iS] === '1') SINK.add(p[0]); }
const acc = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'out/acc_A.csv.gz'))).toString().split('\n').slice(1).filter(Boolean).map(l => l.split(','));
const accIdx = new Map(); for (const r of acc) { const k = r[2] + '|' + r[3] + '|' + r[0] + '|' + r[1]; if (!accIdx.has(k)) accIdx.set(k, []); accIdx.get(k).push(r); }
const evc = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'out/events_A.csv.gz'))).toString().split('\n').slice(1).filter(Boolean).map(l => l.split(','));
const x90 = new Map(); for (const r of evc) if (r[2] === 'event' && r[0] === 'test') x90.set(r[4] + '|' + r[5], r[10]);
// union of test events by (base, d, W, tier)
const U = new Map();
for (const t of E.tests) { const W = Number(t.id.slice(1, 3)), T = t.id[4]; for (const ev of t.events) { const k = ev.base + '|' + ev.d + '|' + W + '|' + T; if (!U.has(k)) U.set(k, { base: ev.base, d: ev.d, W, T, vars: [] }); U.get(k).vars.push(t.id); } }
const byTok = new Map(); for (const u of U.values()) { if (!byTok.has(u.base)) byTok.set(u.base, []); byTok.get(u.base).push(u); }
const out = [];
for (const [base, list] of byTok) {
  const u = uni.tokens.find(t => t.base === base), c = cov.tokens.find(t => t.base === base); const contract = u.contract.toLowerCase(); const dec = u.chain_check.decimals;
  const lab = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WA, 'labels/per_token', base + '__' + contract + '.json.gz'))).toString());
  const FWD = new Set([...lab.forwardersToKnownExchange, ...lab.forwardersToCandidateSink]);
  const whales = new Map(); // addr -> list of {ev, NQ}
  for (const ev of list) { ev.acc = accIdx.get(base + '|' + ev.d + '|' + ev.W + '|' + ev.T) || []; for (const r of ev.acc) { if (!whales.has(r[4])) whales.set(r[4], []); whales.get(r[4]).push(ev); } }
  // pass over rows: counts (for hub day), and per whale daily inflow by class, outflow by class
  const cnt = new Map(), hubDay = new Map(); const inC = new Map(), outC = new Map(); const firstDay = new Map();
  const cls = (y, day) => { if (y === '0x0000000000000000000000000000000000000000' || y === contract) return 'mint'; const k = KN.get(y); if (k === 'exchange') return 'cex'; if (k === 'dex' || POOL.has(y)) return 'dex'; if (k === 'market maker') return 'mm'; if (SINK.has(y)) return 'sink'; if (FWD.has(y)) return 'fwd'; const h = hubDay.get(y); if (h !== undefined && h <= day - 1) return 'hub'; return 'other'; };
  const buf = zlib.gunzipSync(fs.readFileSync(path.join(WA, c.file))); let p = buf.indexOf(10) + 1;
  while (p < buf.length) {
    let e = buf.indexOf(10, p); if (e < 0) e = buf.length; const l = buf.latin1Slice(p, e).replace(/\r$/, ''); p = e + 1; if (!l) continue;
    const q = l.split(','); const f = q[4], t = q[5]; if (f === t) continue; const a = Number(q[6]); if (!(a > 0)) continue; const day = Math.floor(Number(q[1]) / 86400);
    for (const x of [f, t]) { const n = (cnt.get(x) || 0) + 1; cnt.set(x, n); if (n === 1000) hubDay.set(x, day); }
    if (whales.has(t)) { if (!firstDay.has(t)) firstDay.set(t, day); const k = t + '|' + day + '|' + cls(f, day); inC.set(k, (inC.get(k) || 0) + a); }
    if (whales.has(f)) { if (!firstDay.has(f)) firstDay.set(f, day); const k = f + '|' + day + '|' + cls(t, day); outC.set(k, (outC.get(k) || 0) + a); }
  }
  const sumRange = (M, x, d0, d1, classes) => { let s = 0; for (let d = d0; d <= d1; d++) for (const cl of classes) s += M.get(x + '|' + d + '|' + cl) || 0; return s; };
  const ALLC = ['mint', 'cex', 'dex', 'mm', 'sink', 'fwd', 'hub', 'other'];
  for (const ev of list) {
    const rows = ev.acc; const c0 = null; let tot = 0; const kinds = { later_hub: 0, pass_through_90d: 0, fresh_cex_withdrawal: 0, dex_buyer: 0, from_sink_or_cex_ge90: 0 };
    for (const r of rows) {
      const x = r[4]; const nq = Number(r[6]); tot += nq; const d0 = ev.d - ev.W + 1;
      const inAll = sumRange(inC, x, d0, ev.d, ALLC), inCexSink = sumRange(inC, x, d0, ev.d, ['cex', 'sink']), inDex = sumRange(inC, x, d0, ev.d, ['dex', 'hub']);
      const out90 = sumRange(outC, x, ev.d + 1, ev.d + 90, ['cex', 'sink', 'fwd']);
      if (hubDay.has(x)) kinds.later_hub += nq;
      if (out90 >= 0.8 * nq) kinds.pass_through_90d += nq;
      if (inAll > 0 && inCexSink / inAll >= 0.9) { kinds.from_sink_or_cex_ge90 += nq; if (firstDay.get(x) >= d0) kinds.fresh_cex_withdrawal += nq; }
      if (inAll > 0 && inDex / inAll >= 0.5) kinds.dex_buyer += nq;
    }
    const sh = Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, tot ? v / tot : null]));
    out.push({ base, d: ev.d, W: ev.W, T: ev.T, vars: ev.vars.length, nAcc: rows.length, x90: x90.get(base + '|' + ev.d), share: sh });
  }
  process.stderr.write(base + ' ');
}
fs.writeFileSync(OUTF, JSON.stringify(out));
// summary
const ded = new Map(); for (const o of out) { const k = o.base + '|' + o.d; if (!ded.has(k)) ded.set(k, o); }
const L = [...ded.values()]; const m = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
const S = {}; for (const k of ['later_hub', 'pass_through_90d', 'fresh_cex_withdrawal', 'dex_buyer', 'from_sink_or_cex_ge90']) { const maj = L.filter(o => o.share[k] >= 0.5); S[k] = { events_majority: maj.length, of: L.length, mean_x90_majority: m(maj.map(o => Number(o.x90)).filter(Number.isFinite)), mean_x90_rest: m(L.filter(o => !(o.share[k] >= 0.5)).map(o => Number(o.x90)).filter(Number.isFinite)) }; }
console.log('\n' + JSON.stringify(S, null, 1));
