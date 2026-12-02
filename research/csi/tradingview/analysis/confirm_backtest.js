// Confirmation filters on the leverage signal, per PREREGISTRATION_CONFIRM.md.
// Usage (from research/csi/tradingview): node analysis/confirm_backtest.js exports/big analysis/results_confirm.json
// Same engine as the leverage history check and the paper record (paper_leverage.js); a step enters only at the close of a
// 4-hour bar where its rule is in the market AND the filter holds; exits by its rule only.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const P = require('../paper_leverage/paper_leverage.js');
const [dir, outPath] = process.argv.slice(2);
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1;
const find = (re) => path.join(dir, fs.readdirSync(dir).find((x) => re.test(x)));
const rows = zlib.gunzipSync(fs.readFileSync(find(/^btcusdt_binance_perp_1h_.*\.csv\.gz$/))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4], +r[5], +r[6]]; });
const F = new Map(fs.readFileSync(find(/^btcusdt_binance_perp_funding_.*\.csv$/), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; }));

// 4-hour bars with volume and taker-buy volume, aggregated exactly like P.agg4 (same keys, same order)
const B = []; { let cur = -1; for (const r of rows) { const b = Math.floor(r[0] / H4) * H4; if (b !== cur) { cur = b; B.push({ t: b, o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], tb: r[6] }); } else { const k = B[B.length - 1]; if (r[2] > k.h) k.h = r[2]; if (r[3] < k.l) k.l = r[3]; k.c = r[4]; k.v += r[5]; k.tb += r[6]; } } }
const chk = P.agg4(rows); if (chk.length !== B.length || chk.some((x, i) => x[0] !== B[i].t || x[4] !== B[i].c)) throw new Error('4h bars differ from the engine');
const N = B.length, C = B.map((x) => x.c);
const wilder = (a, n) => { const o = new Array(a.length).fill(null); let s = 0, cnt = 0, prev = null; for (let i = 0; i < a.length; i++) { if (a[i] === null) continue; if (prev === null) { s += a[i]; cnt++; if (cnt === n) { prev = s / n; o[i] = prev; } } else { prev = (prev * (n - 1) + a[i]) / n; o[i] = prev; } } return o; };
// F1: daily close above its 200-day SMA, days complete at the close of the 20:00 bar
const days = [], dayOf = new Array(N);
for (let i = 0; i < N; i++) { const d = new Date(B[i].t).toISOString().slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, c: B[i].c }); days[days.length - 1].c = B[i].c; dayOf[i] = days.length - 1; }
const dc = days.map((x) => x.c), above = dc.map((c, i) => { if (i < 199) return false; let s = 0; for (let k = i - 199; k <= i; k++) s += dc[k]; return c > s / 200; });
const f1 = B.map((b, i) => { const k = new Date(b.t).toISOString().slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 && above[k]; });
// F2: ADX(14) > 20
const tr = B.map((b, i) => (i === 0 ? null : Math.max(b.h - b.l, Math.abs(b.h - B[i - 1].c), Math.abs(b.l - B[i - 1].c))));
const pdm = B.map((b, i) => { if (i === 0) return null; const u = b.h - B[i - 1].h, d = B[i - 1].l - b.l; return u > d && u > 0 ? u : 0; });
const ndm = B.map((b, i) => { if (i === 0) return null; const u = b.h - B[i - 1].h, d = B[i - 1].l - b.l; return d > u && d > 0 ? d : 0; });
const atr = wilder(tr, 14), sp = wilder(pdm, 14), sn = wilder(ndm, 14);
const dx = B.map((_, i) => { if (atr[i] === null || atr[i] === 0) return null; const p = 100 * sp[i] / atr[i], n = 100 * sn[i] / atr[i]; return p + n > 0 ? 100 * Math.abs(p - n) / (p + n) : 0; });
const adx = wilder(dx, 14); const f2 = adx.map((x) => x !== null && x > 20);
// F3: RSI(14) > 50
const up = C.map((c, i) => (i === 0 ? null : Math.max(c - C[i - 1], 0))), dn = C.map((c, i) => (i === 0 ? null : Math.max(C[i - 1] - c, 0)));
const au = wilder(up, 14), ad = wilder(dn, 14); const f3 = C.map((_, i) => au[i] !== null && (ad[i] === 0 ? true : 100 - 100 / (1 + au[i] / ad[i]) > 50));
// F4: volume above the mean of the previous 20 bars
const f4 = B.map((b, i) => { if (i < 20) return false; let s = 0; for (let k = i - 20; k < i; k++) s += B[k].v; return b.v > s / 20; });
// F5: positive delta (taker buy > taker sell)
const f5 = B.map((b) => b.tb > b.v - b.tb);
const FILTERS = { 'без підтвердження': null, 'F1 тренд дня (вище 200 днів)': f1, 'F2 сила тренду (ADX > 20)': f2, 'F3 імпульс (RSI > 50)': f3, 'F4 обсяг вище середнього': f4, 'F5 дельта додатна': f5 };

const from = Date.parse('2019-12-01T00:00:00Z'), to = Date.parse('2026-11-30T00:00:00Z'), mid = from + Math.floor((to - from) / 2);
function stats(gate, L, f, a, b) {
  const r = P.run(rows, (ms) => F.get(ms) || 0, { L, f, cost: 0.0015, waitFresh: false, gate: gate ? (k) => !!gate[k] : null }, a, b);
  const closed = r.events.filter((e) => e.what !== 'entry'); const w = closed.filter((e) => e.result_of_account > 0), l = closed.filter((e) => e.result_of_account <= 0);
  const avg = (x) => (x.length ? x.reduce((s, e) => s + e.result_of_account, 0) / x.length * 100 : 0);
  return { cagr_pct: r.cagr_pct, maxdd_pct: r.maxdd_pct, ratio: r.maxdd_pct < 0 ? +(r.cagr_pct / -r.maxdd_pct).toFixed(2) : 0, steps: closed.length, win_pct: closed.length ? +(100 * w.length / closed.length).toFixed(1) : 0, avg_win: +avg(w).toFixed(2), avg_loss: +avg(l).toFixed(2), liquidations: r.liquidations };
}
const out = { plan: 'PREREGISTRATION_CONFIRM.md', data: 'Binance BTCUSDT perpetual 1h with taker-buy volume, real funding, 2019-12-01..2026-11-30, cost 0.15%, isolated margin', results: {}, verdict: {} };
for (const [name, g] of Object.entries(FILTERS)) out.results[name] = { x5_m2: { main: stats(g, 5, 0.02, from, to), half1: stats(g, 5, 0.02, from, mid), half2: stats(g, 5, 0.02, mid + 1, to) }, x5_m10_main: stats(g, 5, 0.10, from, to) };
const base = out.results['без підтвердження'].x5_m2;
for (const name of Object.keys(FILTERS).slice(1)) { const x = out.results[name].x5_m2; out.verdict[name] = ['half1', 'half2'].every((h) => x[h].win_pct > base[h].win_pct && x[h].ratio >= base[h].ratio) ? 'PASS' : 'FAIL'; }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
for (const [name, v] of Object.entries(out.results)) { const s = (x) => `${x.cagr_pct}%/${x.maxdd_pct}% r${x.ratio} win ${x.win_pct}% (${x.steps}) +${x.avg_win}/${x.avg_loss}`; console.log(name.padEnd(30), '| all', s(v.x5_m2.main), '| h1', s(v.x5_m2.half1), '| h2', s(v.x5_m2.half2), '| m10', `${v.x5_m10_main.cagr_pct}%/${v.x5_m10_main.maxdd_pct}% win ${v.x5_m10_main.win_pct}%`, out.verdict[name] ? '=> ' + out.verdict[name] : ''); }
