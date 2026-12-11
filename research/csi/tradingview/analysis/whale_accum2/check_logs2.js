#!/usr/bin/env node
// Local integrity check of every token file completed AFTER v1 (not "done" in the v1 snapshot of coverage.json).
// No network. For each logs/<file>.csv.gz: full gunzip (detects truncated/corrupt gzip), decompressed bytes == saved bytes in
// fetch_state.json, data rows == saved count, header correct, every row has 7 fields, blocks inside the window and
// non-decreasing, (block, logIndex) strictly increasing (no duplicate rows from restarts), ts non-decreasing and inside the
// window. Usage: node check_logs2.js   Output: exports/big/whale_accum2/logs_integrity2.json
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const ROOT = path.resolve(__dirname, '..', '..');
const WA = path.join(ROOT, 'exports', 'big', 'whale_accum');
const OUT2 = path.join(ROOT, 'exports', 'big', 'whale_accum2');
const st = JSON.parse(fs.readFileSync(path.join(WA, 'fetch_state.json'), 'utf8'));
const v1 = new Set(JSON.parse(fs.readFileSync(path.join(OUT2, 'v1_snapshot', 'coverage.json'), 'utf8')).tokens.filter((t) => t.status === 'done').map((t) => t.contract));
const W = st.window;
const res = { checked_at: new Date().toISOString(), tokens: 0, ok: 0, bad: [], rows: 0 };
for (const s of Object.values(st.tokens)) {
  if (s.status !== 'done' || v1.has(s.contract)) continue;
  res.tokens++;
  const errs = [];
  let buf = null;
  try { buf = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'logs', `${s.file}.csv.gz`))); } catch (e) { errs.push('gunzip: ' + e.message); }
  if (buf) {
    if (buf.length !== s.bytes) errs.push(`bytes ${buf.length} != state ${s.bytes}`);
    let p = buf.indexOf(10) + 1;
    if (buf.latin1Slice(0, p) !== 'block,ts,logIndex,tx,from,to,amount\n') errs.push('bad header');
    let n = 0, pb = -1, pl = -1, pts = -1;
    while (p < buf.length) {
      let e = buf.indexOf(10, p); if (e < 0) { errs.push('last row without newline'); e = buf.length; }
      const c = buf.latin1Slice(p, e).split(','); p = e + 1; n++;
      if (c.length !== 7) { errs.push(`row ${n}: ${c.length} fields`); break; }
      const b = +c[0], li = +c[2], ts = +c[1];
      if (b < W.startBlock || b > W.endBlock) { errs.push(`row ${n}: block ${b} outside window`); break; }
      if (b < pb || (b === pb && li <= pl)) { errs.push(`row ${n}: order/duplicate at block ${b} logIndex ${li}`); break; }
      if (ts < pts || ts < W.startTs || ts > W.endTs) { errs.push(`row ${n}: ts ${ts}`); break; }
      pb = b; pl = li; pts = ts;
    }
    if (n !== s.count) errs.push(`rows ${n} != state ${s.count}`);
    res.rows += n;
  }
  if (errs.length) res.bad.push({ base: s.base, errs }); else res.ok++;
}
fs.writeFileSync(path.join(OUT2, 'logs_integrity2.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, bad: res.bad.length ? res.bad : 0 }));
