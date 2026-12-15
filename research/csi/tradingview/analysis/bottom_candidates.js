// Open bottom conditions per PREREGISTRATION_BOTTOM.md. Descriptive: six major bottoms since 2013.
// Usage: node bottom_candidates.js <prices.csv> <benchmark_marks.csv> <coins.json.gz> <out.json>
const fs = require('fs');
const zlib = require('zlib');
const [pricePath, benchPath, coinsPath, outPath] = process.argv.slice(2);
const parseHeader = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; continue; } c += ch; } o.push(c); return o; };
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : +x.toFixed(2));
const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let e = null, s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) { e = s / n; o[i] = e; } } else { e = a[i] * k + e * (1 - k); o[i] = e; } } return o; };
function rsiWilder(c, n) { const o = new Array(c.length).fill(null); let au = 0, ad = 0; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(d, 0), dn = Math.max(-d, 0); if (i <= n) { au += u; ad += dn; if (i === n) { au /= n; ad /= n; o[i] = ad === 0 ? 100 : 100 - 100 / (1 + au / ad); } } else { au = (au * (n - 1) + u) / n; ad = (ad * (n - 1) + dn) / n; o[i] = ad === 0 ? 100 : 100 - 100 / (1 + au / ad); } } return o; }
const mondayOf = (iso) => { const t = new Date(iso + 'T00:00:00Z'); const wd = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - wd); return t.toISOString().slice(0, 10); };
const sundayOf = (iso) => { const t = new Date(mondayOf(iso) + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 6); return t.toISOString().slice(0, 10); };

function zigzag(close) { const ext = []; let dir = 1, pi = 0, ti = 0; for (let i = 1; i < close.length; i++) { if (dir === 1) { if (close[i] > close[pi]) pi = i; else if (close[i] <= close[pi] * 0.5) { ext.push({ type: 'top', i: pi }); dir = -1; ti = i; } } else { if (close[i] < close[ti]) ti = i; else if (close[i] >= close[ti] * 2) { ext.push({ type: 'bottom', i: ti }); dir = 1; pi = i; } } } return ext; }

// conditions for one instrument; every value is known at the close of day i
function conditions(date, close, volume) {
  const N = close.length; const s200 = sma(close, 200), e150 = ema(close, 150), s471 = sma(close, 471); const rsiD = rsiWilder(close, 14);
  // weekly bars (Monday-Sunday); a week is complete on day i if its Sunday <= date[i]
  const weeks = []; for (let i = 0; i < N; i++) { const m = mondayOf(date[i]); if (!weeks.length || weeks[weeks.length - 1].m !== m) weeks.push({ m, sun: sundayOf(date[i]), close: close[i], lastIdx: i }); else { weeks[weeks.length - 1].close = close[i]; weeks[weeks.length - 1].lastIdx = i; } }
  const wc = weeks.map((w) => w.close); const rsiW = rsiWilder(wc, 14); const wMean = sma(wc, 20);
  const wLower = wc.map((_, k) => { if (k < 19) return null; let s = 0; for (let j = k - 19; j <= k; j++) s += (wc[j] - wMean[k]) ** 2; return wMean[k] - 2 * Math.sqrt(s / 20); });
  const K = { K1: [], K2: [], K3: [], K4: [], K5: [], K6: [], K7: [] }; let wk = -1, ath = -Infinity; const vAvg = sma(volume, 30);
  for (let i = 0; i < N; i++) {
    while (wk + 1 < weeks.length && weeks[wk + 1].sun <= date[i]) wk++; // last complete week as of the close of day i
    ath = Math.max(ath, close[i]);
    K.K1.push(rsiD[i] !== null && s200[i] !== null && rsiD[i] < 30 && close[i] < s200[i]);
    K.K2.push(wk >= 0 && rsiW[wk] !== null && rsiW[wk] < 30);
    K.K3.push(s200[i] !== null && close[i] / s200[i] < 0.6);
    K.K4.push(i >= 365 && close[i] <= ath * 0.3);
    K.K5.push(i >= 31 && vAvg[i - 1] !== null && volume[i] > 3 * vAvg[i - 1] && close[i] <= close[i - 1] * 0.9);
    K.K6.push(wk >= 0 && wLower[wk] !== null && wc[wk] < wLower[wk]);
    K.K7.push(s471[i] !== null && e150[i] <= 0.745 * s471[i]);
  }
  const cnt = close.map((_, i) => Object.values(K).reduce((a, k) => a + (k[i] ? 1 : 0), 0));
  K.S2 = cnt.map((c) => c >= 2); K.S3 = cnt.map((c) => c >= 3);
  return { K, cnt };
}
function events(flag) { const ev = []; let lastOn = -1e9; let prev = false; for (let i = 0; i < flag.length; i++) { if (flag[i] && !prev && i - lastOn >= 30) ev.push(i); if (flag[i]) lastOn = i; prev = flag[i]; } return ev; }
function describe(ev, date, close, ext, sinceYear) {
  const bottoms = ext.filter((e) => e.type === 'bottom' && +date[e.i].slice(0, 4) >= sinceYear), tops = ext.filter((e) => e.type === 'top' && +date[e.i].slice(0, 4) >= sinceYear);
  const nearAny = (i, list) => list.find((e) => Math.abs(dayDiff(date[e.i], date[i])) <= 45);
  const rows = ev.map((i) => { const b = nearAny(i, bottoms), t = nearAny(i, tops); let worst = 0; const end = date.findIndex((d) => dayDiff(date[i], d) >= 365); const lim = end < 0 ? close.length - 1 : end; for (let k = i; k <= lim; k++) worst = Math.min(worst, close[k] / close[i] - 1); return { date: date[i], close: close[i], near_bottom: b ? date[b.i] : null, days_from_bottom: b ? dayDiff(date[b.i], date[i]) : null, near_top: t ? date[t.i] : null, after_365d_pct: end < 0 ? null : r2((close[end] / close[i] - 1) * 100), worst_within_1y_pct: r2(worst * 100) }; });
  const covered = bottoms.filter((b) => ev.some((i) => Math.abs(dayDiff(date[b.i], date[i])) <= 45)).map((b) => date[b.i]);
  const fw = rows.map((r) => r.after_365d_pct).filter((x) => x !== null).sort((a, b) => a - b); const ws = rows.map((r) => r.worst_within_1y_pct).sort((a, b) => a - b);
  return { events: ev.length, near_bottom: rows.filter((r) => r.near_bottom).length, near_top: rows.filter((r) => r.near_top && !r.near_bottom).length, share_near_bottom_pct: ev.length ? r2(100 * rows.filter((r) => r.near_bottom).length / ev.length) : null, bottoms_total: bottoms.length, bottoms_covered: covered.length, covered, missed: bottoms.map((b) => date[b.i]).filter((d) => !covered.includes(d)), median_after_365d_pct: fw.length ? fw[Math.floor((fw.length - 1) / 2)] : null, median_worst_within_1y_pct: ws.length ? ws[Math.floor((ws.length - 1) / 2)] : null, last_event: rows.length ? rows[rows.length - 1].date : null, rows };
}

// ---------------- BTC ----------------
if (require.main !== module) { module.exports = { conditions, events, zigzag, sma, ema, rsiWilder, mondayOf, sundayOf, dayDiff, r2, parseHeader }; return; }
const L =fs.readFileSync(pricePath, 'utf8').trim().split('\n'); const R = L.slice(1, -1).map((l) => l.split(','));
const date = R.map((r) => r[0]), close = R.map((r) => +r[4]), volume = R.map((r) => +r[5]);
const ext = zigzag(close); const { K, cnt } = conditions(date, close, volume);
const out = { meta: { prices: pricePath, days: date.length, first: date[0], last: date[date.length - 1] }, extremes: ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i] })), btc: {}, benchmark: {}, coins: {} };
for (const k of Object.keys(K)) out.btc[k] = describe(events(K[k]), date, close, ext, 2013);
// benchmark: closed marks from the second export (same dates)
{ const BL = fs.readFileSync(benchPath, 'utf8').trim().split('\n'); const BH = parseHeader(BL[0]); const BR = new Map(BL.slice(1, -1).map((l) => { const r = l.split(','); return [r[0], r]; }));
  const want = { 'Warm buy (звичайний сигнал)': 'Pifagor_Warm buy | Warm buy signal [alertcondition]', 'Warm buy (сильний сигнал)': 'Pifagor_Warm buy | Warm STRONG buy signal [alertcondition]', 'DCA (сильний сигнал)': 'DCA pifagor 4.2 | Сильный сигнал DCA [alertcondition]' };
  for (const [name, h] of Object.entries(want)) { const j = BH.indexOf(h); if (j < 0) { out.benchmark[name] = { error: 'column not found' }; continue; } const flag = date.map((d) => { const r = BR.get(d); return !!(r && r[j] !== '' && +r[j] !== 0); }); out.benchmark[name] = describe(events(flag), date, close, ext, 2013); } }
// choice of the composite by the pre-registered rule
{ const a = out.btc.S2, b = out.btc.S3; const off = (x) => x.events - x.near_bottom; out.choice = a.bottoms_covered > b.bottoms_covered ? 'S2' : b.bottoms_covered > a.bottoms_covered ? 'S3' : off(a) <= off(b) ? 'S2' : 'S3'; }
out.today = { date: date[date.length - 1], conditions_met: cnt[cnt.length - 1], which: Object.keys(K).filter((k) => /^K/.test(k) && K[k][K[k].length - 1]) };
// ---------------- other coins (chosen composite only, unchanged) ----------------
{ const coins = JSON.parse(zlib.gunzipSync(fs.readFileSync(coinsPath)).toString('utf8')); for (const [name, c] of Object.entries(coins)) { const rows = c.rows.slice(0, -1); const d = rows.map((r) => r[0]), cl = rows.map((r) => +r[4]), vo = rows.map((r) => +r[5]); const ex = zigzag(cl); const cc = conditions(d, cl, vo); const ds = describe(events(cc.K[out.choice]), d, cl, ex, 2013); out.coins[name] = { first: d[0], events: ds.events, near_bottom: ds.near_bottom, near_top: ds.near_top, bottoms_total: ds.bottoms_total, bottoms_covered: ds.bottoms_covered, median_after_365d_pct: ds.median_after_365d_pct, median_worst_within_1y_pct: ds.median_worst_within_1y_pct, last_event: ds.last_event }; } }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const line = (n, x) => console.log(n.padEnd(30), 'події', String(x.events).padStart(3), '| біля дна', String(x.near_bottom).padStart(2), `(${x.share_near_bottom_pct}%)`, '| біля вершин', x.near_top, '| дна', `${x.bottoms_covered}/${x.bottoms_total}`, '| пропущені', x.missed.join(',') || '-', '| медіана +365д', x.median_after_365d_pct, '| медіана найгіршого за рік', x.median_worst_within_1y_pct, '| остання', x.last_event);
console.log('BOTTOMS since 2013:', ext.filter((e) => e.type === 'bottom' && +date[e.i].slice(0, 4) >= 2013).map((e) => date[e.i]).join(', '));
for (const [k, x] of Object.entries(out.btc)) line(k, x);
console.log('--- benchmark'); for (const [k, x] of Object.entries(out.benchmark)) if (!x.error) line(k, x); else console.log(k, x.error);
console.log('choice:', out.choice, '| today', JSON.stringify(out.today));
console.log('--- chosen composite events on BTC'); for (const r of out.btc[out.choice].rows) console.log(' ', r.date, String(r.close).padStart(9), r.near_bottom ? `дно ${r.near_bottom} (${r.days_from_bottom >= 0 ? '+' : ''}${r.days_from_bottom} дн.)` : r.near_top ? `ВЕРШИНА ${r.near_top}` : 'не біля дна', '| +365д', r.after_365d_pct, '| найгірше за рік', r.worst_within_1y_pct);
console.log('--- coins'); for (const [k, x] of Object.entries(out.coins)) console.log(' ', k.padEnd(5), 'події', x.events, '| біля дна', x.near_bottom, '| біля вершин', x.near_top, '| дна', `${x.bottoms_covered}/${x.bottoms_total}`, '| медіана +365д', x.median_after_365d_pct, '| найгірше', x.median_worst_within_1y_pct, '| остання', x.last_event);
