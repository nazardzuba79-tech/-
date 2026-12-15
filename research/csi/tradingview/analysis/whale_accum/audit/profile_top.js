'use strict';
// profile the accumulating wallets of the 10 largest signal episodes (local files only)
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const [BIG, TOPF, OUTF] = process.argv.slice(2);
const WA = path.join(BIG, 'whale_accum');
const top = JSON.parse(fs.readFileSync(TOPF));
const uni = JSON.parse(fs.readFileSync(path.join(WA, 'universe.json'))); const cov = JSON.parse(fs.readFileSync(path.join(WA, 'coverage.json')));
const known = JSON.parse(fs.readFileSync(path.join(WA, 'labels/known_addresses.json'))).addresses;
const KN = new Map(Object.entries(known).map(([a, v]) => [a.toLowerCase(), v]));
const lp = JSON.parse(fs.readFileSync(path.join(WA, 'labels/lp_pools.json'))); const POOL = new Map(); for (const [tk, arr] of Object.entries(lp)) for (const p of arr) POOL.set(p.pool.toLowerCase(), p.dex + '/' + p.quote);
const cc1 = JSON.parse(fs.readFileSync(path.join(WA, 'labels/code_cache.json'))), cc2 = JSON.parse(fs.readFileSync(path.join(WA, 'labels/code_cache_wa.json')));
const flagsTxt = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'labels/address_flags.csv.gz'))).toString('latin1').split('\n'); const fh = flagsTxt[0].split(',');
const FLAGS = new Map(); for (let i = 1; i < flagsTxt.length; i++) { const l = flagsTxt[i]; if (!l) continue; const p = l.split(','); FLAGS.set(p[0], Object.fromEntries(fh.map((h, k) => [h, p[k]]))); }
const SINK = new Set([...FLAGS.values()].filter(f => f.candidate_exchange_sink === '1').map(f => f.address));
const acc = zlib.gunzipSync(fs.readFileSync(path.join(WA, 'out/acc_A.csv.gz'))).toString().split('\n').slice(1).filter(Boolean).map(l => l.split(','));
const accTokens = new Map(); for (const r of acc) { if (!accTokens.has(r[4])) accTokens.set(r[4], new Set()); accTokens.get(r[4]).add(r[2]); }
const ZERO = '0x0000000000000000000000000000000000000000';
const res = [];
for (const ev of top) {
  const u = uni.tokens.find(t => t.base === ev.base); const c = cov.tokens.find(t => t.base === ev.base); const dec = u.chain_check.decimals; const contract = u.contract.toLowerCase();
  const lab = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WA, 'labels/per_token', ev.base + '__' + contract + '.json.gz'))).toString());
  const FWD = new Set([...lab.forwardersToKnownExchange, ...lab.forwardersToCandidateSink]);
  const targets = new Set(ev.addrs.map(a => a.a));
  const buf = zlib.gunzipSync(fs.readFileSync(path.join(WA, c.file)));
  const cnt = new Map(); const st = new Map(ev.addrs.map(a => [a.a, { first: null, last: null, rows: 0, inWin: new Map(), outAfter: new Map(), outAfterTot: 0, inWinTot: 0, bal: 0, balAtEv: null, maxBal: 0, inTot: 0, outTot: 0 }]));
  const W = Number(ev.variant.slice(1, 3)); const d0 = ev.d - W + 1;
  const hubDay = new Map();
  const cls = (y, day) => { if (y === ZERO) return 'MINT'; const k = KN.get(y); if (k) return 'KNOWN:' + k.category + ':' + k.label; if (POOL.has(y)) return 'POOL:' + POOL.get(y); if (SINK.has(y)) return 'SINK'; if (FWD.has(y)) return 'DEPOSIT_FWD'; const hd = hubDay.get(y); if (hd !== undefined && hd <= day - 1) return 'HUB'; const ck = (cc1[y] || cc2[y] || {}).k; return 'OTHER:' + (ck || '?'); };
  let p = buf.indexOf(10) + 1;
  while (p < buf.length) {
    let e = buf.indexOf(10, p); if (e < 0) e = buf.length; const l = buf.latin1Slice(p, e).replace(/\r$/, ''); p = e + 1; if (!l) continue;
    const q = l.split(','); const f = q[4], t = q[5]; if (f === t) continue; const a = Number(q[6]) / 10 ** dec; if (!(a > 0)) continue; const day = Math.floor(Number(q[1]) / 86400);
    for (const x of [f, t]) { const n = (cnt.get(x) || 0) + 1; cnt.set(x, n); if (n === 1000) hubDay.set(x, day); }
    for (const [x, y, sgn] of [[t, f, 1], [f, t, -1]]) {
      if (!targets.has(x)) continue; const s = st.get(x); s.rows++; if (s.first === null) s.first = day; s.last = day; s.bal += sgn * a; if (sgn > 0) s.inTot += a; else s.outTot += a; s.maxBal = Math.max(s.maxBal, s.bal);
      if (sgn > 0 && day >= d0 && day <= ev.d) { const k = cls(y, day) + (cls(y, day).startsWith('OTHER') || cls(y, day) === 'HUB' ? ' ' + y : ''); s.inWin.set(k, (s.inWin.get(k) || 0) + a); s.inWinTot += a; }
      if (sgn < 0 && day > ev.d && day <= ev.d + 90) { const k = cls(y, day) + (cls(y, day).startsWith('OTHER') || cls(y, day) === 'HUB' ? ' ' + y : ''); s.outAfter.set(k, (s.outAfter.get(k) || 0) + a); s.outAfterTot += a; }
    }
    // snapshot at event day end handled below
    if (day > ev.d) for (const s of st.values()) if (s.balAtEv === null) s.balAtEv = s.bal - 0; // approximate: first row after event day
  }
  const iso = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
  const wh = ev.addrs.map(a => {
    const s = st.get(a.a); const fl = FLAGS.get(a.a) || {}; const k1 = cc1[a.a] && cc1[a.a].k, k2 = cc2[a.a] && cc2[a.a].k;
    const top3 = (m, tot) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => k + ' ' + (100 * v / tot).toFixed(0) + '%');
    return { address: a.a, NQ_usd: Math.round(a.NQusd), NQ_pct: +a.NQpct.toFixed(2), L_pct: +a.Lpct.toFixed(2), BM_pct: +a.BMpct.toFixed(2), buy_days: a.days, code: k1 || k2, known: KN.get(a.a) ? KN.get(a.a).label : null,
      flags: { fwd_known_exchange_tokens: fl.fwd_known_exchange_tokens, fwd_candidate_sink_tokens: fl.fwd_candidate_sink_tokens, mint_recipient_tokens: fl.mint_recipient_tokens, top_receiver_tokens: fl.top_receiver_tokens, busy_tokens: fl.busy_tokens, sink_forwarders: fl.sink_forwarders },
      acc_in_tokens: accTokens.has(a.a) ? [...accTokens.get(a.a)].join(' ') : '', rows_in_token: s.rows, first: iso(s.first), last: iso(s.last), transfers_total_in_token: cnt.get(a.a),
      in_window_sources: top3(s.inWin, s.inWinTot), out_next_90d_pct_of_window_in: s.inWinTot ? +(100 * s.outAfterTot / s.inWinTot).toFixed(0) : null, out_next_90d_to: top3(s.outAfter, s.outAfterTot || 1),
      final_balance_pct_of_maxbal: s.maxBal ? +(100 * s.bal / s.maxBal).toFixed(0) : null };
  });
  res.push({ base: ev.base, date: ev.date, variant: ev.variant, NE: ev.NE, usd: Math.round(ev.usd), x90: ev.out && ev.out.x90, net90: ev.out && ev.out.net90, whales: wh });
  process.stderr.write(ev.base + ' ');
}
fs.writeFileSync(OUTF, JSON.stringify(res, null, 1));
