#!/usr/bin/env node
// Independent spot check of build_inputs2.js outputs (local files only, no network). Information only: no prices, returns,
// outcomes or signals. Picks random addresses from the addr_day shards, re-reads every token's raw Transfer file with a
// plain line-by-line loop (separate code from build_inputs2.js) and recomputes for those addresses:
//   - addr_day: cumulative transfers, distinct counterparties, tokens, exchange-class in/out counts, at each listed day
//   - ex_flows: cumulative raw amounts from / to known exchanges, candidate sinks, forwarders (per token)
//   - first_funder: first inflow of each token (funder, block, logIndex, amount)
//   - edges_candidates: number of transfers between two non-infrastructure candidates, per token
// Usage: node --max-old-space-size=16000 verify_inputs2.js [--n=40] [--inputs=DIR] [--labels=DIR] [--seed=1]
// Output: <inputs>/verify_inputs2.json and a log line per address.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '..', '..');
const WA = path.join(ROOT, 'exports', 'big', 'whale_accum');
const OUT2 = path.join(ROOT, 'exports', 'big', 'whale_accum2');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const IN = arg('inputs', path.join(OUT2, 'inputs'));
const LBL = arg('labels', path.join(OUT2, 'labels'));
const N = +arg('n', 40);
let seed = +arg('seed', 1);
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const log = (s) => { const l = `${new Date().toISOString()} ${s}`; console.log(l); fs.appendFileSync(path.join(IN, 'verify_inputs2.log'), l + '\n'); };
const ZERO = '0x0000000000000000000000000000000000000000';
const gunzipLines = (f) => zlib.gunzipSync(fs.readFileSync(f)).toString('latin1').split('\n').filter(Boolean);

const summary = JSON.parse(fs.readFileSync(path.join(IN, 'summary.json'), 'utf8'));
const TOK = summary.tokens; // { base, contract, file, tokIdx, selfIssuer }
// labels (same definitions as build_inputs2.js: verified known exchanges; candidate sink flag; per-token forwarders)
const known = JSON.parse(fs.readFileSync(path.join(LBL, 'known_addresses.json'), 'utf8')).addresses;
const EXK = new Set(Object.entries(known).filter(([, k]) => k.verified && k.category === 'exchange').map(([a]) => a.toLowerCase()));
const SINK = new Set();
{ const fl = gunzipLines(path.join(LBL, 'address_flags.csv.gz')); const iS = fl[0].split(',').indexOf('candidate_exchange_sink'); for (let i = 1; i < fl.length; i++) { const p = fl[i].split(','); if (p[iS] === '1') SINK.add(p[0]); } }

// 1) pick random addresses from random shards
const shards = fs.readdirSync(path.join(IN, 'addr_day')).filter((f) => f.endsWith('.csv.gz'));
const pick = new Map(); // addr -> rows [{day, vals}]
while (pick.size < N) {
  const lines = gunzipLines(path.join(IN, 'addr_day', shards[Math.floor(rnd() * shards.length)]));
  const h = lines[0].split(',');
  const r = 1 + Math.floor(rnd() * (lines.length - 1)); const a = lines[r].split(',')[0];
  if (pick.has(a)) continue;
  const rows = lines.filter((l) => l.startsWith(a + ',')).map((l) => { const p = l.split(','); const o = {}; h.forEach((k, i) => { o[k] = p[i]; }); return o; });
  pick.set(a, rows);
}
log(`verify_inputs2: ${pick.size} random addresses, ${TOK.length} tokens`);

(async () => {
  const st = new Map([...pick.keys()].map((a) => [a, { ev: [] }])); // events: {day, tok, cp, recv, cls, amt}
  const ff = new Map(); // `${tok}|${addr}` -> first inflow
  const exAgg = new Map(); // `${tok}|${addr}` -> [6 BigInt]
  const exByDay = new Map(); // `${tok}|${addr}` -> Map(day -> snapshot string)
  const C = new Set(); const candByTok = new Map();
  for (const l of gunzipLines(path.join(IN, 'candidates.csv.gz')).slice(1)) { const p = l.split(','); if (!p[3]) C.add(p[1]); }
  const edgeCount = {};
  for (const t of TOK) {
    const pt = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(LBL, 'per_token', `${t.file}.json.gz`))).toString('utf8'));
    const FWD = new Set([...(pt.forwardersToKnownExchange || []), ...(pt.forwardersToCandidateSink || [])]);
    const cls = (a) => (EXK.has(a) ? 1 : SINK.has(a) ? 2 : FWD.has(a) ? 3 : 0);
    const src = new Set([ZERO]); if (t.selfIssuer) src.add(t.contract);
    const rl = readline.createInterface({ input: fs.createReadStream(path.join(WA, 'logs', `${t.file}.csv.gz`)).pipe(zlib.createGunzip()), crlfDelay: Infinity });
    let first = true; let ne = 0;
    for await (const line of rl) {
      if (first) { first = false; continue; }
      if (!line) continue;
      const c = line.split(',');
      const from = c[4], to = c[5], am = c[6];
      if (from === to || am === '0') continue;
      const day = Math.floor(+c[1] / 86400);
      if (C.has(from) && C.has(to)) ne++;
      const sf = st.get(from), stt = st.get(to);
      if (sf && from !== ZERO) sf.ev.push({ day, tok: t.tokIdx, cp: to, recv: false, cls: cls(to) });
      if (stt && to !== ZERO) stt.ev.push({ day, tok: t.tokIdx, cp: from, recv: true, cls: cls(from) });
      if (stt && !src.has(to)) { const k = `${t.tokIdx}|${to}`; if (!ff.has(k)) ff.set(k, { day, block: c[0], logIndex: c[2], funder: from, amount: am }); }
      const upd = (a, slot) => { const k = `${t.tokIdx}|${a}`; let e = exAgg.get(k); if (!e) { e = [0n, 0n, 0n, 0n, 0n, 0n]; exAgg.set(k, e); } e[slot] += BigInt(am); let m = exByDay.get(k); if (!m) { m = new Map(); exByDay.set(k, m); } m.set(day, e.join(',')); };
      if (stt) { const k = cls(from); if (k) upd(to, k - 1); }
      if (sf) { const k = cls(to); if (k) upd(from, 2 + k); }
    }
    edgeCount[t.base] = ne;
  }
  const res = { checked_at: new Date().toISOString(), addresses: pick.size, addrDayRowsChecked: 0, addrDayMismatches: 0, exFlowRowsChecked: 0, exFlowMismatches: 0,
    firstFunderChecked: 0, firstFunderMismatches: 0, edgeTokensChecked: 0, edgeMismatches: 0, examples: [] };
  for (const [a, rows] of pick) {
    const ev = st.get(a).ev.sort((x, y) => x.day - y.day);
    let j = 0; let n = 0; const cps = new Set(), toks = new Set(); const cnt = [0, 0, 0, 0, 0, 0, 0];
    let bad = 0;
    for (const r of rows) {
      const d = +r.day;
      while (j < ev.length && ev[j].day <= d) { const e = ev[j++]; n++; if (e.cp !== ZERO) cps.add(e.cp); toks.add(e.tok); if (e.cls) cnt[e.recv ? e.cls : 3 + e.cls]++; }
      const exp = [n, cps.size, toks.size, cnt[1], cnt[2], cnt[3], cnt[4], cnt[5], cnt[6]].join(',');
      const got = [r.cum_transfers, r.cum_counterparties, r.cum_tokens, r.cum_in_exchange_n, r.cum_in_sink_n, r.cum_in_forwarder_n, r.cum_out_exchange_n, r.cum_out_sink_n, r.cum_out_forwarder_n].join(',');
      res.addrDayRowsChecked++; if (exp !== got) { bad++; res.addrDayMismatches++; if (res.examples.length < 20) res.examples.push({ kind: 'addr_day', a, day: d, exp, got }); }
    }
    // every day with an event must be present in addr_day
    const days = new Set(ev.map((e) => e.day)); const listed = new Set(rows.map((r) => +r.day));
    for (const d of days) if (!listed.has(d)) { bad++; res.addrDayMismatches++; if (res.examples.length < 20) res.examples.push({ kind: 'addr_day_missing_day', a, day: d }); }
    log(`${a}: ${rows.length} addr_day rows, ${ev.length} transfers, ${bad ? 'MISMATCH ' + bad : 'identical'}`);
  }
  // ex_flows and first_funder for the picked addresses
  for (const t of TOK) {
    const exL = gunzipLines(path.join(IN, 'ex_flows', `${t.file}.csv.gz`)).slice(1);
    for (const l of exL) {
      const p = l.split(','); if (!pick.has(p[0])) continue;
      const m = exByDay.get(`${t.tokIdx}|${p[0]}`); const exp = m ? m.get(+p[1]) : undefined;
      res.exFlowRowsChecked++; if (exp !== p.slice(2).join(',')) { res.exFlowMismatches++; if (res.examples.length < 30) res.examples.push({ kind: 'ex_flows', token: t.base, a: p[0], day: +p[1], exp, got: p.slice(2).join(',') }); }
    }
    let nEx = 0; for (const l of exL) if (pick.has(l.slice(0, 42))) nEx++;
    let nExp = 0; for (const [k, m] of exByDay) if (k.startsWith(`${t.tokIdx}|`)) nExp += m.size;
    if (nEx !== nExp) { res.exFlowMismatches++; if (res.examples.length < 30) res.examples.push({ kind: 'ex_flows_rowcount', token: t.base, exp: nExp, got: nEx }); }
    const ffL = gunzipLines(path.join(IN, 'first_funder', `${t.file}.csv.gz`)).slice(1);
    const gotFF = new Map(); for (const l of ffL) { const p = l.split(','); if (pick.has(p[0])) gotFF.set(p[0], p); }
    for (const a of pick.keys()) {
      const e = ff.get(`${t.tokIdx}|${a}`); const g = gotFF.get(a);
      if (!e && !g) continue;
      res.firstFunderChecked++;
      const ok = e && g && +g[1] === e.day && g[2] === e.block && g[3] === e.logIndex && g[5] === e.funder && g[6] === e.amount;
      if (!ok) { res.firstFunderMismatches++; if (res.examples.length < 30) res.examples.push({ kind: 'first_funder', token: t.base, a, exp: e || null, got: g || null }); }
    }
    const st2 = summary.tokens.find((x) => x.base === t.base);
    res.edgeTokensChecked++; if (st2.edgesBetweenCandidates !== edgeCount[t.base]) { res.edgeMismatches++; if (res.examples.length < 30) res.examples.push({ kind: 'edges', token: t.base, exp: edgeCount[t.base], got: st2.edgesBetweenCandidates }); }
  }
  fs.writeFileSync(path.join(IN, 'verify_inputs2.json'), JSON.stringify(res, null, 1));
  log(`verify_inputs2 done: ${JSON.stringify({ ...res, examples: res.examples.length })}`);
})().catch((e) => { log('FATAL ' + (e.stack || e.message)); process.exit(1); });
