'use strict';
// Auditor's independent re-implementation of PREREGISTRATION_WHALE_ACCUM_2.md sections 1.3-1.5, 2, 3, 4 (ACC*, CONF, owners, LH/AGG/EXF, UND, SIG*)
// for a subset of tokens. Written from the plan text only (uses audit/alib.js for file reading; no builder code).
// node reimpl.js cand | g1 | g2 | main | (internal: part ...)
const L = require('C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/analysis/whale_accum2/audit/alib.js');
const { fs, path, zlib, ZERO, DEAD, ONE, DAY0, DAYN } = L;
const OUT = __dirname; const ND = DAYN - DAY0 + 1;
const MY = 'ACH AGLD ALCX AUCTION BNT COMP ILV LRC METIS OCEAN SKL SUSHI ANKR ARKM CTSI HFT INJ JASMY NKN PYR RLC SUPER SYRUP TRB TURBO ZRO'.split(' ');
const toks = L.tokens(); const tokBy = new Map(toks.map((t) => [t.base, t]));
const mode = process.argv[2];
let LB = null; const lab = () => (LB || (LB = L.labels()));
const knownCat = (a) => { const k = lab().KN.get(a); return k ? k.category : null; };
// static exclusion rules 1-7 for token (returns rule number or 0)
function ruleX(tok, PT, a) {
  if (a === ZERO || a === DEAD || a === ONE || a === tok.contract) return 1;
  const c = knownCat(a); if (c && c !== 'fund' && c !== 'public figure / politically connected') return 2;
  if (lab().POOL.has(a)) return 3; if (lab().SINK.has(a)) return 4; if (PT.FWD.has(a)) return 5;
  const ms = PT.MINTR.get(a); if (ms !== undefined && ms >= 0.001) return 6; if (lab().MULTI.has(a)) return 7; return 0;
}
const kindOK = (a) => { const k = lab().code.get(a); return k === 'eoa' || k === 'eoa_7702_delegated'; };
// ---- pass A: supply, CS per day (and optionally SL, self-issuer detection with full address tracking)
function passSupply(tok, buf, self, full) {
  const c = tok.contract; const isSrc = (a) => a === ZERO || (self && a === c);
  const mintDay = new Array(ND).fill(0n); const born = tok.sum.born; let firstTs = null;
  const st = new Map(); let sumM = 0n; const sumMDay = full ? new Array(ND).fill(null) : null; const dead = { F: 0n, m: 0n }, one = { F: 0n, m: 0n }; const Ld = new Array(ND).fill(null), Lo = new Array(ND).fill(null);
  let cur = -1; const flush = (upto) => { for (let d = Math.max(cur, 0); d < upto; d++) { Ld[d] = dead.F - dead.m; Lo[d] = one.F - one.m; if (full) sumMDay[d] = sumM; } };
  L.scanRows(buf, (ts, f, t, a) => {
    if (firstTs === null) firstTs = ts; if (f === t || a === '0') return; const dd = Math.floor(ts / 86400) - DAY0; if (dd > cur) { flush(dd); cur = dd; }
    const A = BigInt(a); const fs_ = isSrc(f), ts_ = isSrc(t);
    if (fs_) mintDay[dd] += A; if (ts_) mintDay[dd] -= A;
    if (!fs_) { if (full) { let s = st.get(f); if (!s) { s = { F: 0n, m: 0n }; st.set(f, s); } s.F -= A; if (s.F < s.m) { sumM += s.F - s.m; s.m = s.F; } } if (f === DEAD) { dead.F -= A; if (dead.F < dead.m) dead.m = dead.F; } else if (f === ONE) { one.F -= A; if (one.F < one.m) one.m = one.F; } }
    if (!ts_) { if (full) { let s = st.get(t); if (!s) { s = { F: 0n, m: 0n }; st.set(t, s); } s.F += A; } if (t === DEAD) dead.F += A; else if (t === ONE) one.F += A; }
  });
  flush(ND);
  const netCum = new Array(ND); let acc = 0n; for (let d = 0; d < ND; d++) { acc += mintDay[d]; netCum[d] = acc; }
  const TS = BigInt(tok.u.chain_check.totalSupplyRaw); const S = new Array(ND), CS = new Array(ND), CSn = new Float64Array(ND); let bad = 0; const SLok = new Uint8Array(ND).fill(1);
  for (let d = 0; d < ND; d++) { S[d] = born ? netCum[d] : TS - (acc - netCum[d]); CS[d] = S[d] - (Ld[d] || 0n) - (Lo[d] || 0n); CSn[d] = Number(CS[d]); if (full) { const SL = netCum[d] - sumMDay[d]; if (SL > S[d]) { bad++; SLok[d] = 0; } } }
  return { S, CS, CSn, bad, SLok, firstDay: Math.floor(firstTs / 86400), born };
}
function supplyFor(tok, buf, full) { // applies the self-issuer rule
  if (!full) return { ...passSupply(tok, buf, !!tok.sum.selfIssuer, false), self: !!tok.sum.selfIssuer };
  let r = passSupply(tok, buf, false, true); const badZero = r.bad; let self = false; if (badZero > 0) { self = true; r = passSupply(tok, buf, true, true); }
  return { ...r, self, badZero };
}
// range-min of positive CS
function sparseMin(CSn) { const n = CSn.length; const T = [Float64Array.from(CSn, (x) => (x > 0 ? x : Infinity))]; for (let k = 1; (1 << k) <= n; k++) { const p = T[k - 1], q = new Float64Array(n - (1 << k) + 1); for (let i = 0; i < q.length; i++) q[i] = Math.min(p[i], p[i + (1 << (k - 1))]); T.push(q); } return (a, b) => { const k = 31 - Math.clz32(b - a + 1); return Math.min(T[k][a], T[k][b - (1 << k) + 1]); }; }
// ---- pass B: hub days for all addresses + candidates (L/CS >= 0.001 on some day, exact run-minimum)
function passCand(tok, buf, sup) {
  const isSrc = (a) => a === ZERO || (sup.self && a === tok.contract); const rmin = sparseMin(sup.CSn);
  const st = new Map(); const hubDay = new Map(); const cand = new Set();
  const check = (a, s, upto) => { if (s.c || s.last < 0) return; const L_ = Number(s.F - s.m); if (L_ <= 0) return; const mn = rmin(s.last, upto); if (mn !== Infinity && L_ / mn >= 0.001) { s.c = true; cand.add(a); } };
  L.scanRows(buf, (ts, f, t, a) => {
    if (f === t || a === '0') return; const dd = Math.floor(ts / 86400) - DAY0; const A = BigInt(a);
    for (let k = 0; k < 2; k++) { const x = k ? t : f; if (isSrc(x)) continue; let s = st.get(x); if (!s) { s = { F: 0n, m: 0n, n: 0, last: -1, c: false }; st.set(x, s); }
      if (dd > s.last) { if (s.last >= 0) check(x, s, dd - 1); s.last = dd; }
      if (k) s.F += A; else { s.F -= A; if (s.F < s.m) s.m = s.F; } s.n++; if (s.n === 1000) hubDay.set(x, dd); }
  });
  for (const [a, s] of st) check(a, s, ND - 1);
  return { cand, hubDay };
}
const partOf = (list, part, n) => L.partTokens(list, part, n);
const myToks = MY.map((b) => tokBy.get(b));
if (mode === 'cand') {
  L.runParts(__filename, 9, ['cand']).then(() => { const C = new Set(); for (const b of MY) for (const a of JSON.parse(fs.readFileSync(path.join(OUT, `cand_${b}.json`))).cand) C.add(a); fs.writeFileSync(path.join(OUT, 'C.json'), JSON.stringify([...C])); console.log('candidates (not excluded by rules 1-8), union', C.size); });
} else if (mode === 'part' && process.argv[5] === 'cand') {
  for (const tok of partOf(myToks, Number(process.argv[3]), Number(process.argv[4]))) { const buf = L.readLog(tok); const PT = L.perToken(tok); const sup = supplyFor(tok, buf, true); const { cand } = passCand(tok, buf, sup);
    const keep = [...cand].filter((a) => ruleX(tok, PT, a) === 0 && kindOK(a)); fs.writeFileSync(path.join(OUT, `cand_${tok.base}.json`), JSON.stringify({ base: tok.base, self: sup.self, badZero: sup.badZero, badFinal: sup.bad, sizeCand: cand.size, cand: keep })); }
} else if (mode === 'g1' || mode === 'g2') {
  const N = 12; const t0 = Date.now();
  L.runParts(__filename, N, [mode]).then(() => {
    if (mode === 'g1') { const F = new Set(); const all = { ff: [], l1: [], ss: {}, gt: {}, gc: {} };
      for (let i = 0; i < N; i++) { const j = JSON.parse(fs.readFileSync(path.join(OUT, `g1_part${i}.json`))); for (const r of j.ff) { all.ff.push(r); if (r.stat) F.add(r.f); } for (const r of j.l1) all.l1.push(r); for (const [a, o] of Object.entries(j.ss)) { if (!all.ss[a]) all.ss[a] = {}; Object.assign(all.ss[a], o); } for (const [a, o] of Object.entries(j.gt)) { if (!all.gt[a]) all.gt[a] = []; for (const e of o) all.gt[a].push(e); } for (const [a, o] of Object.entries(j.gc)) { if (!all.gc[a]) all.gc[a] = []; for (const e of o) all.gc[a].push(e); } fs.unlinkSync(path.join(OUT, `g1_part${i}.json`)); }
      fs.writeFileSync(path.join(OUT, 'g1.json'), JSON.stringify(all)); fs.writeFileSync(path.join(OUT, 'F.json'), JSON.stringify([...F])); console.log('g1 done', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'ff', all.ff.length, 'l1', all.l1.length, 'funders to check', F.size);
    } else { const gt = {}, gc = {}; for (let i = 0; i < N; i++) { const j = JSON.parse(fs.readFileSync(path.join(OUT, `g2_part${i}.json`))); for (const [a, o] of Object.entries(j.gt)) { if (!gt[a]) gt[a] = []; for (const e of o) gt[a].push(e); } for (const [a, o] of Object.entries(j.gc)) { if (!gc[a]) gc[a] = []; for (const e of o) gc[a].push(e); } fs.unlinkSync(path.join(OUT, `g2_part${i}.json`)); }
      fs.writeFileSync(path.join(OUT, 'g2.json'), JSON.stringify({ gt, gc })); console.log('g2 done', ((Date.now() - t0) / 1000).toFixed(0) + 's'); }
  });
} else if (mode === 'part' && (process.argv[5] === 'g1' || process.argv[5] === 'g2')) {
  const g1 = process.argv[5] === 'g1'; const SET = new Set(JSON.parse(fs.readFileSync(path.join(OUT, g1 ? 'C.json' : 'F.json'))));
  const ff = [], l1 = [], ss = {}, gt = {}, gc = {};
  for (const tok of partOf(toks, Number(process.argv[3]), Number(process.argv[4]))) {
    const buf = L.readLog(tok); const base = tok.base; const PT = g1 ? L.perToken(tok) : null; const sup = g1 ? supplyFor(tok, buf, false) : null; const self = !!tok.sum.selfIssuer; const isSrc = (a) => a === ZERO || (self && a === tok.contract);
    const cnt = new Map(), hubDay = new Map(); const gtT = new Map(), gcT = new Map(); const ssT = new Map(); const ffT = new Map(); const l1T = new Map();
    const isEXC = g1 ? (y) => knownCat(y) === 'exchange' || lab().SINK.has(y) || PT.FWD.has(y) : null;
    L.scanRows(buf, (ts, f, t, a) => {
      if (f === t || a === '0') return; const day = Math.floor(ts / 86400); const dd = day - DAY0;
      if (g1) { if (!isSrc(f)) { const c = (cnt.get(f) || 0) + 1; cnt.set(f, c); if (c === 1000) hubDay.set(f, day); } if (!isSrc(t)) { const c = (cnt.get(t) || 0) + 1; cnt.set(t, c); if (c === 1000) hubDay.set(t, day); } }
      const inF = SET.has(f), inT = SET.has(t); if (!inF && !inT) return;
      for (let k = 0; k < 2; k++) { const x = k ? t : f, y = k ? f : t; if (!(k ? inT : inF)) continue;
        let g = gtT.get(x); if (!g) { g = new Map(); gtT.set(x, g); } g.set(day, (g.get(day) || 0) + 1);
        if (y !== ZERO) { let m = gcT.get(x); if (!m) { m = new Map(); gcT.set(x, m); } if (!m.has(y) && m.size < 101) m.set(y, day); }
        if (g1) { const cs = sup.CSn[dd]; if (cs > 0) { const exOut = !k && isEXC(t) && !isSrc(t); if (k || exOut) { let s = ssT.get(x); if (!s) { s = { d: [], i: [], o: [], ci: 0, co: 0 }; ssT.set(x, s); } const sh = Number(a) / cs; if (k) s.ci += sh; else s.co += sh; if (s.d.length && s.d[s.d.length - 1] === day) { s.i[s.i.length - 1] = s.ci; s.o[s.o.length - 1] = s.co; } else { s.d.push(day); s.i.push(s.ci); s.o.push(s.co); } } }
          if (k && !ffT.has(x)) ffT.set(x, { f, day, a, ok: cs > 0 && Number(a) / cs >= 0.0002 }); }
      }
      if (g1 && inF && inT) { const cs = sup.CSn[dd]; if (cs > 0 && Number(a) / cs >= 0.0002) { const key = f < t ? f + '|' + t : t + '|' + f; if (!l1T.has(key)) l1T.set(key, day); } }
    });
    for (const [x, g] of gtT) { if (!gt[x]) gt[x] = []; for (const [d, n] of g) gt[x].push([d, n]); }
    for (const [x, m] of gcT) { if (!gc[x]) gc[x] = []; for (const [y, d] of m) gc[x].push([y, d]); }
    if (g1) { for (const [x, s] of ssT) { if (!ss[x]) ss[x] = {}; ss[x][base] = { d: s.d, i: s.i, o: s.o }; }
      for (const [x, r] of ffT) { const f = r.f; const src = isSrc(f); const stat = !src && ruleX(tok, PT, f) === 0 && kindOK(f); const hd = hubDay.get(f); ff.push({ z: base, x, f, t0: r.day, ok: r.ok, src, stat, hubF: hd === undefined ? null : hd, exSink: knownCat(f) === 'exchange' || lab().SINK.has(f) }); }
      for (const [k, d] of l1T) l1.push([k, d]); }
  }
  fs.writeFileSync(path.join(OUT, `${process.argv[5]}_part${process.argv[3]}.json`), JSON.stringify(g1 ? { ff, l1, ss, gt, gc } : { gt, gc }));
} else if (mode === 'main') {
  L.runParts(__filename, 9, ['main'], { nodeArgs: ['--max-old-space-size=12000'] }).then(() => console.log('main done'));
} else if (mode === 'part' && process.argv[5] === 'main') {
  const G1 = JSON.parse(fs.readFileSync(path.join(OUT, 'g1.json'))); const G2 = JSON.parse(fs.readFileSync(path.join(OUT, 'g2.json')));
  const ghubDay = (gtArr, gcArr) => { let day = Infinity; if (gtArr) { const m = new Map(); for (const [d, n] of gtArr) m.set(d, (m.get(d) || 0) + n); let c = 0; for (const d of [...m.keys()].sort((a, b) => a - b)) { c += m.get(d); if (c > 1000) { day = d; break; } } } if (gcArr) { const m = new Map(); for (const [y, d] of gcArr) { const p = m.get(y); if (p === undefined || d < p) m.set(y, d); } const ds = [...m.values()].sort((a, b) => a - b); if (ds.length >= 101 && ds[100] < day) day = ds[100]; } return day; };
  const series = (gtArr, gcArr) => { const m = new Map(); for (const [d, n] of (gtArr || [])) m.set(d, (m.get(d) || 0) + n); const gtD = [...m.keys()].sort((a, b) => a - b); let c = 0; const gtC = gtD.map((d) => (c += m.get(d))); const m2 = new Map(); for (const [y, d] of (gcArr || [])) { const p = m2.get(y); if (p === undefined || d < p) m2.set(y, d); } const gcD = [...m2.values()].sort((a, b) => a - b); return { gtAt: (d) => { let r = 0; for (let i = 0; i < gtD.length && gtD[i] <= d; i++) r = gtC[i]; return r; }, gcAt: (d) => { let r = 0; for (let i = 0; i < gcD.length && gcD[i] <= d; i++) r = i + 1; return r; } }; };
  const ghF = new Map(); const funderGH = (f) => { if (!ghF.has(f)) ghF.set(f, ghubDay(G2.gt[f], G2.gc[f])); return ghF.get(f); };
  const ffByX = new Map(); for (const r of G1.ff) { if (!ffByX.has(r.x)) ffByX.set(r.x, []); r.priv = r.stat && !(r.hubF !== null && r.hubF <= r.t0) && !(funderGH(r.f) <= r.t0); ffByX.get(r.x).push(r); }
  const l1 = new Map(G1.l1.reduce((m, [k, d]) => { const p = m.get(k); if (p === undefined || d < p) m.set(k, d); return m; }, new Map()));
  const sortedBases = toks.map((t) => t.base);
  for (const tok of partOf(myToks, Number(process.argv[3]), Number(process.argv[4]))) {
    const base = tok.base; const buf = L.readLog(tok); const PT = L.perToken(tok); const sup = supplyFor(tok, buf, true); const { hubDay } = passCand(tok, buf, sup);
    const cands = JSON.parse(fs.readFileSync(path.join(OUT, `cand_${base}.json`))).cand; const cidx = new Map(cands.map((a, i) => [a, i])); const NC = cands.length;
    const isSrc = (a) => a === ZERO || (sup.self && a === tok.contract); const dec = tok.u.chain_check.decimals;
    const statMkt = (y) => { const c = knownCat(y); return c === 'exchange' || c === 'dex' || c === 'market maker' || lab().SINK.has(y) || PT.FWD.has(y) || lab().POOL.has(y); };
    const isEXC = (y) => !isSrc(y) && (knownCat(y) === 'exchange' || lab().SINK.has(y) || PT.FWD.has(y));
    // dense per-candidate arrays
    const Z = () => new Array(ND).fill(0n); const F = [], M = [], IN = [], OX = [], BUY = [], GD = [], GC = [], NR = [], GD2 = [];
    for (let i = 0; i < NC; i++) { F.push(Z()); M.push(Z()); IN.push(Z()); OX.push(Z()); BUY.push(new Map()); GD.push(new Map()); GC.push(new Map()); GD2.push(new Map()); NR.push(new Int32Array(ND)); }
    const cur = cands.map(() => ({ F: 0n, m: 0n, IN: 0n, OX: 0n, n: 0, last: -1 })); const exNet = new Array(ND).fill(0n);
    const fill = (i, upto) => { const s = cur[i]; for (let d = Math.max(s.last, 0); d < upto; d++) { F[i][d] = s.F; M[i][d] = s.m; IN[i][d] = s.IN; OX[i][d] = s.OX; NR[i][d] = s.n; } };
    L.scanRows(buf, (ts, f, t, a) => {
      if (f === t || a === '0') return; const day = Math.floor(ts / 86400), dd = day - DAY0; const A = BigInt(a);
      if (isEXC(t)) exNet[dd] += A; if (isEXC(f)) exNet[dd] -= A;
      const iF = cidx.get(f), iT = cidx.get(t); if (iF === undefined && iT === undefined) return;
      for (let k = 0; k < 2; k++) { const i = k ? iT : iF; if (i === undefined) continue; const y = k ? f : t; const s = cur[i]; if (dd > s.last) { if (s.last >= 0) fill(i, dd); s.last = dd; }
        const hubY = !isSrc(y) && hubDay.has(y) && hubDay.get(y) <= dd - 1; const mkt = !isSrc(y) && (statMkt(y) || hubY);
        const dex = mkt && (lab().POOL.has(y) || knownCat(y) === 'dex' || (hubY && lab().code.get(y) === 'contract'));
        s.n++;
        const dex2 = dex && !(knownCat(y) === 'exchange' || knownCat(y) === 'market maker' || lab().SINK.has(y) || PT.FWD.has(y));
        if (k && dex2) GD2[i].set(dd, (GD2[i].get(dd) || 0n) + A);
        if (k) { s.F += A; s.IN += A; if (mkt) { BUY[i].set(dd, (BUY[i].get(dd) || 0n) + A); (dex ? GD[i] : GC[i]).set(dd, ((dex ? GD[i] : GC[i]).get(dd) || 0n) + A); } }
        else { s.F -= A; if (s.F < s.m) s.m = s.F; if (isEXC(y)) s.OX += A; if (mkt) BUY[i].set(dd, (BUY[i].get(dd) || 0n) - A); }
      }
    });
    for (let i = 0; i < NC; i++) fill(i, ND);
    // prices (alt-base 1.2 / 1.3)
    const loadP = (kind, sym) => { const f = path.join(L.AB, kind, sym + '.csv.gz'); const ls = zlib.gunzipSync(fs.readFileSync(f)).toString().split('\n'); const h = ls[0].trim().split(','); const im = h.indexOf('ms'), io = h.indexOf('open'), ic = h.indexOf('close'), is = h.indexOf('seg'); const raw = []; for (let i = 1; i < ls.length; i++) { if (!ls[i].trim()) continue; const q = ls[i].trim().split(','); raw.push({ day: Number(q[im]) / 86400000, o: Number(q[io]), c: Number(q[ic]), seg: is >= 0 ? q[is] : null }); }
      const rows = new Map(); let seg = 0; for (let k = 0; k < raw.length; k++) { let first = k === 0; if (k > 0) { const a = raw[k - 1], b = raw[k]; const cut = kind === 'spot1d' ? (b.day - a.day !== 1 || Math.max(b.o / a.c, a.c / b.o) >= 1.5) : (b.seg !== a.seg); if (cut) { seg++; first = true; } } if (!first) rows.set(raw[k].day, { seg, c: raw[k].c }); } return rows; };
    const spot = tok.u.spot ? loadP('spot1d', tok.u.spot.symbol) : null, perp = tok.u.perp && tok.u.perp.length ? loadP('perp1d', tok.u.perp[0].symbol) : null;
    const closeOf = (day) => { for (const P of [spot, perp]) { if (!P) continue; const a = P.get(day), b = P.get(day + 1); if (a && b && a.seg === b.seg) return a.c; } return null; };
    const aY = Math.max(DAY0, sup.firstDay) + 90; const evalD = new Uint8Array(ND), cd = new Float64Array(ND);
    for (let day = aY; day <= 20786; day++) { const dd = day - DAY0; const c = closeOf(day); if (c === null) continue; if (!(sup.CS[dd] > 0n) || !sup.SLok[dd]) continue; evalD[dd] = 1; cd[dd] = c; }
    // strict eligibility per candidate per day
    const SE = []; const gser = [];
    for (let i = 0; i < NC; i++) { const x = cands[i]; const se = new Uint8Array(ND); const gh = ghubDay(G1.gt[x], G1.gc[x]); const hd = hubDay.has(x) ? hubDay.get(x) : Infinity; gser.push(series(G1.gt[x], G1.gc[x]));
      const sin = new Float64Array(ND), sox = new Float64Array(ND); const sx = G1.ss[x] || {}; for (const b of sortedBases) { const s = sx[b]; if (!s) continue; let p = 0, ci = 0, co = 0; for (let dd = 0; dd < ND; dd++) { while (p < s.d.length && s.d[p] - DAY0 <= dd) { ci = s.i[p]; co = s.o[p]; p++; } sin[dd] += ci; sox[dd] += co; } }
      for (let dd = 0; dd < ND; dd++) { const day = dd + DAY0; if (hd <= dd) continue; if (gh <= day) continue; if (IN[i][dd] > 0n && 2n * OX[i][dd] >= IN[i][dd]) continue; if (sin[dd] > 0 && sox[dd] >= 0.5 * sin[dd]) continue; const cs = sup.CSn[dd]; if (!(cs > 0)) continue; if (Number(F[i][dd] - M[i][dd]) / cs > 0.05) continue; se[dd] = 1; } SE.push(se); }
    const Lof = (i, dd) => F[i][dd] - M[i][dd];
    const accOut = [], sigOut = [], sig2 = []; const TIERS = [['S', 0.001, 100000], ['L', 0.0025, 250000]];
    const und = {}; // key fam|W|tier|M|X -> Map dd -> {NO, agg, exf}
    for (const W of [30, 60]) { const kNeed = W === 30 ? 4 : 6;
      // AGG and EXF per day
      const AGG = new Array(ND).fill(null), EXF = new Array(ND).fill(null);
      for (let dd = 0; dd < ND; dd++) { if (!evalD[dd]) continue; const p = dd - W; const cs = sup.CSn[dd]; let agg = 0n; for (let i = 0; i < NC; i++) { let inLH = SE[i][dd] && Number(Lof(i, dd)) / cs >= 0.0025; if (!inLH && p >= 0 && p + DAY0 >= sup.firstDay && sup.CSn[p] > 0 && SE[i][p] && Number(Lof(i, p)) / sup.CSn[p] >= 0.0025) inLH = true; if (inLH) agg += F[i][dd] - (p >= 0 ? F[i][p] : 0n); } AGG[dd] = agg; let ex = 0n; for (let t = dd - W + 1; t <= dd; t++) if (t >= 0) ex += exNet[t]; EXF[dd] = ex; }
      for (const [tier, pth, U] of TIERS) {
        const nodesByDay = new Map();
        for (let dd = 0; dd < ND; dd++) { if (!evalD[dd]) continue; const cs = sup.CSn[dd]; const c = cd[dd]; const p = dd - W; const day = dd + DAY0;
          for (let i = 0; i < NC; i++) { if (!SE[i][dd]) continue; const Lx = Lof(i, dd); if (!(Number(Lx) / cs >= 0.0025 || (Number(Lx) / 10 ** dec) * c >= 250000)) continue;
            const F0 = p >= 0 ? F[i][p] : 0n; const NQ = F[i][dd] - F0; if (!(Number(NQ) / cs >= pth && (Number(NQ) / 10 ** dec) * c >= U)) continue;
            let BM = 0n, mx = null, pos = 0n, bd = 0, gd = 0n, gc = 0n, gd2 = 0n; for (let t = dd - W + 1; t <= dd; t++) { const b = t >= 0 ? (BUY[i].get(t) || 0n) : 0n; BM += b; if (mx === null || b > mx) mx = b; if (b > 0n) pos += b; if (Number(b) / cs >= 0.05 * pth) bd++; if (t >= 0) { gd += GD[i].get(t) || 0n; gc += GC[i].get(t) || 0n; gd2 += GD2[i].get(t) || 0n; } }
            if (!(Number(BM) / cs >= pth)) continue; if (bd < kNeed) continue; if (!(2n * mx <= pos)) continue;
            const fam = gd >= gc ? 'DEX' : 'CEX'; const fam2 = gd2 >= (gd + gc - gd2) ? 'DEX' : 'CEX'; const cc = dd + 30; let conf = 1, fail = '';
            if (cc + DAY0 > 20787) { conf = 0; fail = '1'; } else { for (let t = dd + 1; t <= cc; t++) if (!(5n * (F[i][t] - F0) >= 4n * NQ)) { conf = 0; fail = '2'; break; } if (conf && !(5n * (OX[i][cc] - OX[i][dd]) <= NQ)) { conf = 0; fail = '3'; } if (conf && !SE[i][cc]) { conf = 0; fail = '4'; } }
            const rec = { W, tier, d: day, a: cands[i], i, fam, fam2, NQ, BM, bd, L: Lx, cs: sup.CS[dd], GT: gser[i].gtAt(day), GC: gser[i].gcAt(day), conf, fail, owner: '' }; accOut.push(rec);
            if (conf) { if (!nodesByDay.has(dd)) nodesByDay.set(dd, []); nodesByDay.get(dd).push(rec); } } }
        // owners + UND
        for (const [dd, nodes] of nodesByDay) { const day = dd + DAY0, c = day + 30; const cs = sup.CSn[dd];
          const comps = (ns) => { const par = ns.map((_, k) => k); const find = (k) => { while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; }; const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[Math.max(a, b)] = Math.min(a, b); };
            for (let a = 0; a < ns.length; a++) for (let b = a + 1; b < ns.length; b++) { const x = ns[a].a, y = ns[b].a; let link = false; const k = x < y ? x + '|' + y : y + '|' + x; const ld = l1.get(k); if (ld !== undefined && ld <= c) link = true;
              const fx = ffByX.get(x) || [], fy = ffByX.get(y) || [];
              if (!link) for (const r of fy) if (r.f === x && r.t0 <= c) { link = true; break; } if (!link) for (const r of fx) if (r.f === y && r.t0 <= c) { link = true; break; }
              if (!link) { const pf = new Set(fx.filter((r) => r.priv && r.t0 <= c).map((r) => r.f)); for (const r of fy) if (r.priv && r.t0 <= c && pf.has(r.f)) { link = true; break; } }
              if (!link) { const rx = fx.find((r) => r.z === base), ry = fy.find((r) => r.z === base); if (rx && ry && rx.f === ry.f && rx.exSink && rx.t0 === ry.t0 && rx.t0 >= day - W + 1 && rx.t0 <= day && rx.ok && ry.ok) link = true; }
              if (link) uni(a, b); }
            const roots = new Map(); ns.forEach((n, k) => { const r = find(k); if (!roots.has(r)) roots.set(r, []); roots.get(r).push(n); }); return [...roots.values()]; };
          const cP = comps(nodes); for (const g of cP) { const o = g.map((n) => n.a).sort()[0]; for (const n of g) n.owner = o; }
          const NO = { P: cP.length, D: comps(nodes.filter((n) => n.fam === 'DEX')).length, C: comps(nodes.filter((n) => n.fam === 'CEX')).length };
          const NO2 = { D: comps(nodes.filter((n) => n.fam2 === 'DEX')).length, C: comps(nodes.filter((n) => n.fam2 === 'CEX')).length };
          for (const fam of ['D', 'C']) for (const Mv of [2, 3]) for (const X of [0, 1]) { if (NO2[fam] < Mv) continue; if (!(Number(AGG[dd]) / cs >= 0.5 * Mv * pth)) continue; if (X && !(Number(EXF[dd]) / cs <= -0.5 * Mv * pth)) continue; const cc = dd + 30; if (cc >= ND || !evalD[cc]) continue; sig2.push(`${fam}_W${W}_${tier}_M${Mv}_X${X},${day + 30}`); }
          for (const fam of ['P', 'D', 'C']) for (const Mv of [2, 3]) for (const X of [0, 1]) { if (NO[fam] < Mv) continue; if (!(Number(AGG[dd]) / cs >= 0.5 * Mv * pth)) continue; if (X && !(Number(EXF[dd]) / cs <= -0.5 * Mv * pth)) continue; const cc = dd + 30; if (cc >= ND || !evalD[cc]) continue; sigOut.push([fam, `${fam}_W${W}_${tier}_M${Mv}_X${X}`, base, day + 30, day, NO[fam], Math.round(1e10 * Number(AGG[dd]) / cs) / 1e8, Math.round(1e10 * Number(EXF[dd]) / cs) / 1e8].join(',')); } }
      } }
    fs.writeFileSync(path.join(OUT, `acc_${base}.csv`), accOut.map((r) => [r.W, r.tier, base, r.d, r.a, r.fam, r.NQ, r.BM, r.bd, r.L, r.cs, r.GT, r.GC, r.conf, r.fail, r.owner].join(',')).join('\n') + '\n');
    fs.writeFileSync(path.join(OUT, `sig_${base}.csv`), sigOut.join('\n') + '\n');
    { const ev = (days) => { days.sort((a, b) => a - b); let prev = null, last = null, n = 0; for (const d of days) { const ne = prev === null || d - prev > 30; prev = d; if (!ne) continue; if (last !== null && d - last <= 89) continue; last = d; n++; } return n; }; const grp = (arr) => { const m = new Map(); for (const [id, c] of arr) { if (!m.has(id)) m.set(id, []); m.get(id).push(c); } return m; };
      const g1 = grp(sigOut.map((l) => l.split(',')).filter((r) => r[0] !== 'P').map((r) => [r[1], Number(r[3])])), g2 = grp(sig2.map((l) => l.split(',')).map((r) => [r[0], Number(r[1])])); const o = { base, conf_rows: accOut.filter((r) => r.conf).length, conf_DEX_plan: accOut.filter((r) => r.conf && r.fam === 'DEX').length, conf_DEX_alt: accOut.filter((r) => r.conf && r.fam2 === 'DEX').length, events_plan: {}, events_alt: {}, sigdays_plan: {}, sigdays_alt: {} }; for (const [id, d] of g1) { o.events_plan[id] = ev(d); o.sigdays_plan[id] = d.length; } for (const [id, d] of g2) { o.events_alt[id] = ev(d); o.sigdays_alt[id] = d.length; } fs.writeFileSync(path.join(OUT, `alt_${base}.json`), JSON.stringify(o)); }
    fs.writeFileSync(path.join(OUT, `meta_${base}.json`), JSON.stringify({ base, self: sup.self, badZero: sup.badZero, badFinal: sup.bad, firstDay: sup.firstDay, aY, evalDays: evalD.reduce((s, x) => s + x, 0), cands: NC, acc: accOut.length, sig: sigOut.length }));
    console.log(JSON.stringify({ base, self: sup.self, evalDays: evalD.reduce((s, x) => s + x, 0), cands: NC, acc: accOut.length, sig: sigOut.length }));
  }
}
