'use strict';
// Auditor helper library (independent of wb_A.js / wb_B.js). Local files only. Node v24, no packages.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..', '..');           // research/csi/tradingview
const BIG = path.join(ROOT, 'exports', 'big');
const WA = path.join(BIG, 'whale_accum'), WA2 = path.join(BIG, 'whale_accum2'), AB = path.join(BIG, 'alt_base');
const ANA = path.join(ROOT, 'analysis', 'whale_accum2');
const ZERO = '0x0000000000000000000000000000000000000000';
const DEAD = '0x000000000000000000000000000000000000dead';
const ONE = '0x0000000000000000000000000000000000000001';
const DAY0 = 18993, DAYN = 20787;
const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const dayOfIso = (s) => Date.parse(s + 'T00:00:00Z') / 86400000;
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const gunzipJson = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function tokens() {
  const s = readJson(path.join(WA2, 'inputs', 'summary.json'));
  const u = readJson(path.join(WA, 'universe.json'));
  const byC = new Map(u.tokens.filter((t) => t.contract).map((t) => [t.contract.toLowerCase(), t]));
  return s.tokens.map((t) => ({ base: t.base, contract: t.contract.toLowerCase(), file: t.file, sum: t, u: byC.get(t.contract.toLowerCase()) })).sort((a, b) => cmpStr(a.base, b.base));
}
const logPath = (tok) => path.join(WA, 'logs', tok.file + '.csv.gz');
function readLog(tok) { return zlib.gunzipSync(fs.readFileSync(logPath(tok))); }
// iterate rows of a decompressed log buffer: cb(ts, from, to, amountStr, tx) ; header skipped; all rows (zero amount and self transfers included)
function scanRows(buf, cb, wantTx) {
  const len = buf.length; let p = buf.indexOf(10) + 1;
  while (p < len) {
    let e = buf.indexOf(10, p); if (e < 0) e = len;
    let end = e; if (end > p && buf[end - 1] === 13) end--;
    if (end > p) {
      const c1 = buf.indexOf(44, p), c2 = buf.indexOf(44, c1 + 1), c3 = buf.indexOf(44, c2 + 1), c4 = buf.indexOf(44, c3 + 1), c5 = buf.indexOf(44, c4 + 1), c6 = buf.indexOf(44, c5 + 1);
      let ts = 0; for (let i = c1 + 1; i < c2; i++) ts = ts * 10 + (buf[i] - 48);
      cb(ts, buf.latin1Slice(c4 + 1, c5), buf.latin1Slice(c5 + 1, c6), buf.latin1Slice(c6 + 1, end), wantTx ? buf.latin1Slice(c3 + 1, c4) : null);
    }
    p = e + 1;
  }
}
function labels() {
  const known = readJson(path.join(WA2, 'labels', 'known_addresses.json')).addresses;
  const KN = new Map(Object.entries(known).map(([a, v]) => [a.toLowerCase(), v]));
  const lp = readJson(path.join(WA2, 'labels', 'lp_pools.json'));
  const POOL = new Map(); for (const arr of Object.values(lp)) for (const p of arr) POOL.set(p.pool.toLowerCase(), p.dex + '/' + p.quote);
  const fl = zlib.gunzipSync(fs.readFileSync(path.join(WA2, 'labels', 'address_flags.csv.gz'))).toString('latin1').split('\n');
  const fh = fl[0].trim().split(','); const ix = (k) => fh.indexOf(k);
  const iS = ix('candidate_exchange_sink'), iM = ix('top_receiver_tokens'), iT = ix('sink_etherscan_tag');
  const SINK = new Set(), MULTI = new Set(), SINKTAG = new Map(), FLAGROW = new Map();
  for (let i = 1; i < fl.length; i++) { const l = fl[i]; if (!l) continue; const q = l.trim().split(','); if (q[iS] === '1') { SINK.add(q[0]); if (q[iT]) SINKTAG.set(q[0], q[iT]); } if (Number(q[iM]) >= 10) MULTI.add(q[0]); }
  const code = new Map();
  for (const f of [path.join(WA, 'labels', 'code_cache_wa.json'), path.join(WA2, 'labels', 'code_cache.json'), path.join(WA2, 'code_cache_wb.json')]) { const j = readJson(f); for (const a in j) { const k = j[a] && j[a].k; if (k) code.set(a, k); } }
  return { KN, POOL, SINK, MULTI, SINKTAG, code, fh, flagLines: fl };
}
function perToken(tok) {
  const j = gunzipJson(path.join(WA2, 'labels', 'per_token', tok.file + '.json.gz'));
  return { FWD: new Set([...(j.forwardersToKnownExchange || []), ...(j.forwardersToCandidateSink || [])]), FWDK: new Set(j.forwardersToKnownExchange || []), MINTR: new Map((j.mintRecipients || []).map((m) => [m.address, m.shareOfMinted])), raw: j };
}
// run `node script part nParts ...args` in parallel; resolves when all exit 0
function runParts(script, nParts, args, opts) {
  return Promise.all(Array.from({ length: nParts }, (_, i) => new Promise((res, rej) => {
    const ch = cp.spawn(process.execPath, [...((opts && opts.nodeArgs) || ['--max-old-space-size=6000']), script, 'part', String(i), String(nParts), ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
    ch.on('exit', (c) => (c === 0 ? res() : rej(new Error('part ' + i + ' exit ' + c))));
  })));
}
// balanced split of tokens into nParts by row count (greedy), returns the part's tokens in base order
function partTokens(toks, part, nParts) {
  const order = toks.map((t, i) => i).sort((a, b) => toks[b].sum.rows - toks[a].sum.rows);
  const load = new Array(nParts).fill(0), asg = new Array(toks.length);
  for (const i of order) { let m = 0; for (let k = 1; k < nParts; k++) if (load[k] < load[m]) m = k; asg[i] = m; load[m] += toks[i].sum.rows + 20000; }
  return toks.filter((t, i) => asg[i] === part);
}
module.exports = { fs, path, zlib, ROOT, BIG, WA, WA2, AB, ANA, ZERO, DEAD, ONE, DAY0, DAYN, iso, dayOfIso, cmpStr, gunzipJson, readJson, tokens, logPath, readLog, scanRows, labels, perToken, runParts, partTokens };
