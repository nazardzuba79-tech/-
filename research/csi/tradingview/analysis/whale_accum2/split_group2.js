#!/usr/bin/env node
// One-off helper (2026-12-05): split one running fetch group of analysis/whale_accum/fetch_logs.js so that several public
// endpoints work on it in parallel. fetch_logs.js groups tokens by identical `next` block and gives a running group only to
// its last endpoint, so one slow endpoint kept 22 tokens. For each token moved to another endpoint, `next` is moved back
// by `back` blocks (1 or 2): every row with block >= next-back is cut off the END of the partial file (byte-exact), `bytes`
// and `count` are reduced accordingly, and `lastEndpoint` is set to the new endpoint. Those blocks are then simply
// fetched again, so no row is lost or duplicated. Run ONLY while fetch_logs.js is stopped.
// Usage: node split_group2.js --polkachu=A,B --mevblocker=C,D     (log: exports/big/whale_accum2/split_group2.log)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('../whale_accum/lib');
const STATE = path.join(L.OUT, 'fetch_state.json');
const log = L.mkLogger(path.join(L.ROOT, 'exports', 'big', 'whale_accum2', 'split_group2.log'));
const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3).split(',') : []; };
const plan = [['polkachu', 1, arg('polkachu')], ['mevblocker', 2, arg('mevblocker')]];
const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
const byBase = new Map(Object.values(st.tokens).map((t) => [t.base, t]));
for (const [ep, back, bases] of plan) {
  for (const b of bases) {
    const t = byBase.get(b); if (!t || t.status !== 'running' || t.next == null) throw new Error(`${b}: not a running token`);
    const f = path.join(L.OUT, 'logs', `${t.file}.csv`);
    const size = fs.statSync(f).size; if (size < t.bytes) throw new Error(`${b}: file shorter than state`);
    if (size > t.bytes) fs.truncateSync(f, t.bytes); // same tail rule as fetch_logs.js
    const cut = t.next - back;
    // read the tail backwards until a row with block < cut is found
    const fd = fs.openSync(f, 'r'); let end = t.bytes; let removed = 0; let newEnd = end;
    const CH = 1 << 20; let carry = '';
    outer: for (let pos = end; pos > 0;) {
      const start = Math.max(0, pos - CH); const buf = Buffer.alloc(pos - start); fs.readSync(fd, buf, 0, buf.length, start);
      const s = buf.toString('latin1') + carry; const lines = s.split('\n');
      carry = lines.shift(); // possibly partial first line
      let off = start + Buffer.byteLength(carry, 'latin1') + 1;
      const offs = []; for (const l of lines) { offs.push(off); off += Buffer.byteLength(l, 'latin1') + 1; }
      for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i]; if (!l) continue;
        if (l.startsWith('block,')) break outer;
        if (+l.split(',')[0] >= cut) { removed++; newEnd = offs[i]; } else break outer;
      }
      pos = start; if (start === 0) break;
    }
    fs.closeSync(fd);
    if (removed) fs.truncateSync(f, newEnd);
    log(`${b}: next ${t.next} -> ${cut}, rows removed ${removed}, bytes ${t.bytes} -> ${newEnd}, count ${t.count} -> ${t.count - removed}, endpoint ${t.lastEndpoint} -> ${ep}`);
    t.bytes = newEnd; t.count -= removed; t.next = cut; t.lastEndpoint = ep; t.splitNote = `group split 2026-12-05: moved back ${back} block(s) to ${ep}`;
  }
}
L.writeJson(STATE, st);
log('state saved');
