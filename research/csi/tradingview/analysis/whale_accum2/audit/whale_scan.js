'use strict';
// Auditor step 1: list the deduplicated primary (P) events with their confirmed accumulator wallets ("nodes"),
// then scan all 255 token logs once and collect every transfer of those wallets (in the event token: raw rows;
// in other tokens: summary). Local files only. Output: <tmpdir>/p_events_nodes.json, <tmpdir>/scan_merged.json
// Usage: node analysis/whale_accum2/audit/whale_scan.js <tmpdir>
const L = require('./alib.js'); const { fs, path, zlib } = L;
const isPart = process.argv[2] === 'part';
const TMP = isPart ? process.argv[5] : process.argv[2];
if (!TMP) throw new Error('tmpdir');
const toks = L.tokens(); const tokBy = new Map(toks.map((t) => [t.base, t]));
function priceClose(tok) { // day -> close (spot preferred, else perp); descriptive USD scaling only
  const m = new Map();
  const rd = (kind, sym) => { const f = path.join(L.AB, kind, sym + '.csv.gz'); if (!fs.existsSync(f)) return; const ls = zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n'); const h = ls[0].trim().split(','); const im = h.indexOf('ms'), ic = h.indexOf('close'); for (let i = 1; i < ls.length; i++) { if (!ls[i]) continue; const q = ls[i].split(','); const d = Number(q[im]) / 86400000; if (!m.has(d)) m.set(d, Number(q[ic])); } };
  if (tok.u.spot) rd('spot1d', tok.u.spot.symbol); if (tok.u.perp && tok.u.perp.length) rd('perp1d', tok.u.perp[0].symbol);
  return m;
}
if (!isPart) {
  fs.mkdirSync(TMP, { recursive: true });
  const E = L.readJson(path.join(L.ANA, 'events_A.json'));
  const acc = zlib.gunzipSync(fs.readFileSync(path.join(L.WA2, 'out', 'acc_A.csv.gz'))).toString().split('\n'); const ah = acc[0].split(',');
  const idx = new Map(); // W|tier|base|d -> rows conf=1
  const accTokens = new Map();
  for (let i = 1; i < acc.length; i++) { if (!acc[i]) continue; const r = acc[i].split(','); if (!accTokens.has(r[4])) accTokens.set(r[4], new Set()); accTokens.get(r[4]).add(r[2]); if (r[13] !== '1') continue; const k = r[0] + '|' + r[1] + '|' + r[2] + '|' + r[3]; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(r); }
  const ded = new Map();
  for (const V of E.families.P) { const W = Number(V.id.slice(3, 5)), tier = V.id[6]; for (const ev of V.events) { const k = ev.base + '|' + ev.c; if (ded.has(k)) { ded.get(k).variants.push(V.id); continue; } ded.set(k, { base: ev.base, c: ev.c, d_und: ev.d_und, e: ev.e, date_c: L.iso(ev.c), W, tier, variant: V.id, variants: [V.id], NO: ev.NO, wallets: ev.wallets, P0: ev.P0, AGG: ev.AGG, EXF: ev.EXF, period: ev.period, oldnew: ev.oldnew }); } }
  const events = [...ded.values()].sort((a, b) => (a.c - b.c) || L.cmpStr(a.base, b.base));
  const px = new Map(); let mism = 0;
  for (const ev of events) {
    const tok = tokBy.get(ev.base); if (!px.has(ev.base)) px.set(ev.base, priceClose(tok)); const cd = px.get(ev.base).get(ev.d_und); const dec = tok.u.chain_check.decimals;
    const rows = idx.get(ev.W + '|' + ev.tier + '|' + ev.base + '|' + ev.d_und) || []; if (rows.length !== ev.wallets) mism++;
    ev.contract = tok.contract; ev.close_d = cd === undefined ? null : cd; ev.dec = dec;
    ev.nodes = rows.map((r) => ({ a: r[4], fam: r[5], NQ: r[6], BM: r[7], buy_days: Number(r[8]), L: r[9], cs: r[10], GT_d: Number(r[11]), GC_d: Number(r[12]), owner: r[15], NQ_pct: 100 * Number(r[6]) / Number(r[10]), L_pct: 100 * Number(r[9]) / Number(r[10]), NQ_usd: cd === undefined ? null : Number(r[6]) / 10 ** dec * cd }));
    ev.sumNQ_usd = ev.nodes.reduce((s, n) => s + (n.NQ_usd || 0), 0); ev.sumNQ_pct = ev.nodes.reduce((s, n) => s + n.NQ_pct, 0);
  }
  console.log('dedup P events', events.length, 'entry<=20698', events.filter((e) => e.e <= 20698).length, 'wallet-count mismatches vs events_A.json', mism);
  const nodeSet = new Set(); const nodeTok = new Set(); for (const ev of events) for (const n of ev.nodes) { nodeSet.add(n.a); nodeTok.add(ev.base + '|' + n.a); }
  console.log('distinct node wallets', nodeSet.size, 'wallet-token pairs', nodeTok.size);
  fs.writeFileSync(path.join(TMP, 'p_events_nodes.json'), JSON.stringify({ events, accTokens: Object.fromEntries([...nodeSet].map((a) => [a, [...(accTokens.get(a) || [])]])) }));
  fs.writeFileSync(path.join(TMP, 'nodeset.json'), JSON.stringify({ nodes: [...nodeSet], nodeTok: [...nodeTok] }));
  const N = 12; const t0 = Date.now();
  L.runParts(__filename, N, [TMP]).then(() => {
    const raw = {}, cross = {}, hubDays = {};
    for (let i = 0; i < N; i++) { const f = path.join(TMP, `scan_part${i}.json`); const j = JSON.parse(fs.readFileSync(f)); Object.assign(raw, j.raw); Object.assign(hubDays, j.hubDays); for (const [a, o] of Object.entries(j.cross)) { if (!cross[a]) cross[a] = {}; Object.assign(cross[a], o); } fs.unlinkSync(f); }
    fs.writeFileSync(path.join(TMP, 'scan_merged.json'), JSON.stringify({ raw, cross, hubDays }));
    console.log('scan done', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'raw wallet-token series', Object.keys(raw).length);
  });
} else {
  const part = Number(process.argv[3]), n = Number(process.argv[4]);
  const NS = L.readJson(path.join(TMP, 'nodeset.json')); const nodeSet = new Set(NS.nodes), nodeTok = new Set(NS.nodeTok);
  const LB = L.labels();
  const raw = {}, cross = {}, hubDays = {};
  for (const tok of L.partTokens(toks, part, n)) {
    const PT = L.perToken(tok); const buf = L.readLog(tok); const base = tok.base;
    const cnt = new Map(), hubDay = new Map();
    const cpInfo = new Map(); // counterparties of node wallets in this token
    L.scanRows(buf, (ts, f, t, a) => {
      if (f === t || a === '0') return; const day = Math.floor(ts / 86400);
      let c = (cnt.get(f) || 0) + 1; cnt.set(f, c); if (c === 1000) hubDay.set(f, day);
      c = (cnt.get(t) || 0) + 1; cnt.set(t, c); if (c === 1000) hubDay.set(t, day);
      const nf = nodeSet.has(f), nt = nodeSet.has(t); if (!nf && !nt) return;
      for (const [x, y, dir] of nf && nt ? [[f, t, -1], [t, f, 1]] : nf ? [[f, t, -1]] : [[t, f, 1]]) {
        const exc = (LB.KN.get(y) && LB.KN.get(y).category === 'exchange') || LB.SINK.has(y) || PT.FWD.has(y);
        let cr = cross[x]; if (!cr) cr = cross[x] = {}; let s = cr[base]; if (!s) s = cr[base] = { rin: 0, rout: 0, first: day, last: day, inExc: 0, outExc: 0, cps: [] };
        if (dir > 0) { s.rin++; if (exc) s.inExc++; } else { s.rout++; if (exc) s.outExc++; } s.last = day; if (s.cps.length < 150 && !s.cps.includes(y)) s.cps.push(y);
        if (nodeTok.has(base + '|' + x)) { const k = base + '|' + x; if (!raw[k]) raw[k] = []; const hd = hubDay.get(y); raw[k].push([day, dir, y, a, hd !== undefined && hd <= day - 1 ? 1 : 0]); cpInfo.set(y, 1); }
      }
    });
    // final hub day of every counterparty and node in this token
    const hd = {}; for (const [a, d] of hubDay) if (cpInfo.has(a) || nodeSet.has(a)) hd[a] = d; hubDays[base] = hd;
  }
  fs.writeFileSync(path.join(TMP, `scan_part${part}.json`), JSON.stringify({ raw, cross, hubDays }));
}
