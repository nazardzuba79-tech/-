'use strict';
// per token: net (mint - burn) after each cut day, in ZERO-only mode and in self-issuer mode (contract treated like ZERO)
const L = require('C:/Users/nazar/VOLTEX-CSI/research/csi/tradingview/analysis/whale_accum2/audit/alib.js');
const { fs, path } = L;
const OUT = __dirname; const CUTS = [19538, 19904, 20269, 20543];
const toks = L.tokens();
if (process.argv[2] === 'part') {
  const part = Number(process.argv[3]), n = Number(process.argv[4]); const res = {};
  for (const tok of L.partTokens(toks, part, n)) {
    const buf = L.readLog(tok); const c = tok.contract;
    const z = CUTS.map(() => 0n), s = CUTS.map(() => 0n); let first = null, rows = 0;
    L.scanRows(buf, (ts, f, t, a) => {
      rows++; if (first === null) first = ts; if (f === t || a === '0') return; const day = Math.floor(ts / 86400);
      const fz = f === L.ZERO, tz = t === L.ZERO, fc = f === c, tc = t === c; if (!(fz || tz || fc || tc)) return;
      const A = BigInt(a);
      for (let k = 0; k < CUTS.length; k++) if (day > CUTS[k]) { if (fz) z[k] += A; if (tz) z[k] -= A; if (fz || fc) s[k] += A; if (tz || tc) s[k] -= A; }
    });
    res[tok.base] = { firstTs: first, firstDay: Math.floor(first / 86400), born: first >= 1641081600, rows, zero: Object.fromEntries(CUTS.map((K, k) => [K, z[k].toString()])), self: Object.fromEntries(CUTS.map((K, k) => [K, s[k].toString()])) };
  }
  fs.writeFileSync(path.join(OUT, `precut_part${part}.json`), JSON.stringify(res));
} else {
  const N = 12; const t0 = Date.now();
  L.runParts(__filename, N, []).then(() => {
    const all = {}; for (let i = 0; i < N; i++) { Object.assign(all, JSON.parse(fs.readFileSync(path.join(OUT, `precut_part${i}.json`)))); fs.unlinkSync(path.join(OUT, `precut_part${i}.json`)); }
    fs.writeFileSync(path.join(OUT, 'precut.json'), JSON.stringify({ cuts: CUTS, tokens: all }));
    console.log('done', Object.keys(all).length, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  });
}
