const NL = String.fromCharCode(92) + 'n';
const MARK = '// ---------------------------------------------------------------- events, T*';
module.exports = [
  {"file":"wb_B.js","name":"LEAK pass-through uses final exchange outflow","find":"if (IN > 0n && 2n * OXa[i] >= IN) { sc[dd] = SEC.PTY; continue; }","replace":"if (IN > 0n && 2n * OXa[OXa.length - 1] >= IN) { sc[dd] = SEC.PTY; continue; }"},
  { file: 'wb_B.js', name: 'early signals dump (harness only)', find: MARK,
    replace: "{ const sl = []; for (const V of ALLV) for (const tk of TK) { const s = tk.sig[V.gi]; for (let dd = 0; dd < ND; dd++) if (s[dd] && tk.evalMask[dd]) { const c = DAY0 + dd; sl.push(V.fam + ',' + V.id + ',' + tk.base + ',' + c); } } fs.writeFileSync(path.join(OUT_O, 'signals_early_B.csv'), sl.join('" + NL + "') + '" + NL + "'); log('early signals dump', sl.length); }\n" + MARK },
];
