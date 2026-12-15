// Open top conditions per PREREGISTRATION_TOP.md. Descriptive: eight cycle tops since 2013.
// Usage: node top_candidates.js <prices.csv> <batchB.csv> <batchC.csv> <coins.json.gz> <out.json>
// (as a module it only exports conditionsTop)
const fs = require('fs');
const zlib = require('zlib');
const { events, zigzag, sma, rsiWilder, mondayOf, sundayOf, dayDiff, r2, parseHeader } = require('./bottom_candidates.js');

// conditions for one instrument; every value is known at the close of day i
function conditionsTop(date, close, volume) {
  const N = close.length; const s200 = sma(close, 200), s730 = sma(close, 730), s111 = sma(close, 111), s350 = sma(close, 350); const rsiD = rsiWilder(close, 14);
  // weekly bars (Monday-Sunday); a week is complete on day i if its Sunday <= date[i]
  const weeks = []; for (let i = 0; i < N; i++) { const m = mondayOf(date[i]); if (!weeks.length || weeks[weeks.length - 1].m !== m) weeks.push({ m, sun: sundayOf(date[i]), close: close[i] }); else weeks[weeks.length - 1].close = close[i]; }
  const wc = weeks.map((w) => w.close); const rsiW = rsiWilder(wc, 14); const wMean = sma(wc, 20);
  const wUpper = wc.map((_, k) => { if (k < 19) return null; let s = 0; for (let j = k - 19; j <= k; j++) s += (wc[j] - wMean[k]) ** 2; return wMean[k] + 2 * Math.sqrt(s / 20); });
  const T = { T1: [], T2: [], T3: [], T4: [], T5: [], T6: [], T7: [] }; let wk = -1; const vAvg = sma(volume, 30);
  for (let i = 0; i < N; i++) {
    while (wk + 1 < weeks.length && weeks[wk + 1].sun <= date[i]) wk++; // last complete week as of the close of day i
    T.T1.push(rsiD[i] !== null && s200[i] !== null && rsiD[i] > 70 && close[i] > s200[i]);
    T.T2.push(wk >= 0 && rsiW[wk] !== null && rsiW[wk] > 70);
    T.T3.push(s200[i] !== null && close[i] / s200[i] > 2.4);
    T.T4.push(s730[i] !== null && close[i] > 5 * s730[i]);
    T.T5.push(i >= 31 && vAvg[i - 1] !== null && volume[i] > 3 * vAvg[i - 1] && close[i] >= close[i - 1] * 1.1);
    T.T6.push(wk >= 0 && wUpper[wk] !== null && wc[wk] > wUpper[wk]);
    T.T7.push(s111[i] !== null && s350[i] !== null && s111[i] >= 2 * s350[i]);
  }
  const cnt = close.map((_, i) => Object.values(T).reduce((a, k) => a + (k[i] ? 1 : 0), 0));
  T.S2 = cnt.map((c) => c >= 2); T.S3 = cnt.map((c) => c >= 3); T.S4 = cnt.map((c) => c >= 4);
  return { T, cnt };
}
if (require.main !== module) { module.exports = { conditionsTop }; return; }

const [pricePath, benchBPath, benchCPath, coinsPath, outPath] = process.argv.slice(2);
function describe(ev, date, close, ext, sinceYear) {
  const tops = ext.filter((e) => e.type === 'top' && +date[e.i].slice(0, 4) >= sinceYear), bottoms = ext.filter((e) => e.type === 'bottom' && +date[e.i].slice(0, 4) >= sinceYear);
  const nearAny = (i, list) => { let best = null; for (const e of list) { const d = Math.abs(dayDiff(date[e.i], date[i])); if (d <= 45 && (!best || d < best.d)) best = { e, d }; } return best ? best.e : null; };
  const rows = ev.map((i) => { const t = nearAny(i, tops), b = nearAny(i, bottoms); let worst = 0, best = 0; const end = date.findIndex((d) => dayDiff(date[i], d) >= 365); const lim = end < 0 ? close.length - 1 : end; for (let k = i; k <= lim; k++) { worst = Math.min(worst, close[k] / close[i] - 1); best = Math.max(best, close[k] / close[i] - 1); } return { date: date[i], close: close[i], near_top: t ? date[t.i] : null, days_from_top: t ? dayDiff(date[t.i], date[i]) : null, price_vs_top_pct: t ? r2((close[i] / close[t.i] - 1) * 100) : null, near_bottom: b ? date[b.i] : null, after_365d_pct: end < 0 ? null : r2((close[end] / close[i] - 1) * 100), worst_within_1y_pct: r2(worst * 100), best_within_1y_pct: r2(best * 100) }; });
  const covered = tops.filter((t) => ev.some((i) => Math.abs(dayDiff(date[t.i], date[i])) <= 45)).map((t) => date[t.i]);
  const med = (a) => { const s = a.filter((x) => x !== null).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
  return { events: ev.length, near_top: rows.filter((r) => r.near_top).length, near_bottom: rows.filter((r) => r.near_bottom && !r.near_top).length, share_near_top_pct: ev.length ? r2(100 * rows.filter((r) => r.near_top).length / ev.length) : null, tops_total: tops.length, tops_covered: covered.length, covered, missed: tops.map((t) => date[t.i]).filter((d) => !covered.includes(d)), median_after_365d_pct: med(rows.map((r) => r.after_365d_pct)), median_worst_within_1y_pct: med(rows.map((r) => r.worst_within_1y_pct)), median_best_within_1y_pct: med(rows.map((r) => r.best_within_1y_pct)), last_event: rows.length ? rows[rows.length - 1].date : null, rows };
}

// ---------------- BTC ----------------
const L = fs.readFileSync(pricePath, 'utf8').trim().split('\n'); const H = parseHeader(L[0]); const R = L.slice(1, -1).map((l) => l.split(','));
const date = R.map((r) => r[0]), close = R.map((r) => +r[4]), volume = R.map((r) => +r[5]);
const ext = zigzag(close); const { T, cnt } = conditionsTop(date, close, volume);
const out = { meta: { prices: pricePath, days: date.length, first: date[0], last: date[date.length - 1] }, extremes: ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i] })), btc: {}, benchmark: {}, coins: {} };
for (const k of Object.keys(T)) out.btc[k] = describe(events(T[k]), date, close, ext, 2013);
// benchmark: closed sell marks
{ const load = (p) => { const BL = fs.readFileSync(p, 'utf8').trim().split('\n'); return { h: parseHeader(BL[0]), m: new Map(BL.slice(1, -1).map((l) => { const r = l.split(','); return [r[0], r]; })) }; };
  const src = { A: { h: H, m: new Map(R.map((r) => [r[0], r])) }, B: load(benchBPath), C: load(benchCPath) };
  const want = [['Pi Pi SHORT', 'A', 'Pi Pi | SHORT [alertcondition]'], ['ALTS «сигнал выхода»', 'A', 'Pifagor_ALTS 3.7 strategy | ALTS — сигнал выхода [alertcondition]'], ['4h radar «Сигнал на продажу»', 'B', '4h radar | Сигнал на продажу [alertcondition]'], ['Global mini+ «Strong Short»', 'C', 'Global mini+ | Strong Short [alertcondition]'], ['Global mini+ «red dot»', 'C', 'Global mini+ | red dot [alertcondition]'], ['Big guy «Sell»', 'C', 'Pifagor_Big guy ()()() | Sell [alertcondition]']];
  for (const [name, s, h] of want) { const j = src[s].h.indexOf(h); if (j < 0) { out.benchmark[name] = { error: 'column not found' }; continue; } const flag = date.map((d) => { const r = src[s].m.get(d); return !!(r && r[j] !== '' && +r[j] !== 0); }); out.benchmark[name] = describe(events(flag), date, close, ext, 2013); } }
// choice of the composite by the pre-registered rule: more tops covered; tie -> fewer events not near a top
{ const off = (x) => x.events - x.near_top; let best = 'S2'; for (const k of ['S3', 'S4']) { const a = out.btc[best], b = out.btc[k]; if (b.tops_covered > a.tops_covered || (b.tops_covered === a.tops_covered && off(b) < off(a))) best = k; } out.choice = best; }
out.today = { date: date[date.length - 1], conditions_met: cnt[cnt.length - 1], which: Object.keys(T).filter((k) => /^T/.test(k) && T[k][T[k].length - 1]) };
out.max_count_before_each_top = ext.filter((e) => e.type === 'top' && +date[e.i].slice(0, 4) >= 2013).map((e) => { let mx = 0, at = null; for (let i = 0; i < date.length; i++) { const d = dayDiff(date[e.i], date[i]); if (d >= -45 && d <= 45 && cnt[i] > mx) { mx = cnt[i]; at = date[i]; } } return { top: date[e.i], max_conditions_within_45d: mx, first_day_of_max: at, on_top_day: cnt[e.i], which_on_top_day: Object.keys(T).filter((k) => /^T/.test(k) && T[k][e.i]) }; });
// ---------------- other coins (chosen composite only, unchanged) ----------------
{ const coins = JSON.parse(zlib.gunzipSync(fs.readFileSync(coinsPath)).toString('utf8')); for (const [name, c] of Object.entries(coins)) { const rows = c.rows.slice(0, -1); const d = rows.map((r) => r[0]), cl = rows.map((r) => +r[4]), vo = rows.map((r) => +r[5]); const ex = zigzag(cl); const cc = conditionsTop(d, cl, vo); const ds = describe(events(cc.T[out.choice]), d, cl, ex, 2013); out.coins[name] = { first: d[0], events: ds.events, near_top: ds.near_top, near_bottom: ds.near_bottom, tops_total: ds.tops_total, tops_covered: ds.tops_covered, median_after_365d_pct: ds.median_after_365d_pct, median_worst_within_1y_pct: ds.median_worst_within_1y_pct, last_event: ds.last_event }; } }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const line = (n, x) => console.log(n.padEnd(30), 'події', String(x.events).padStart(3), '| біля вершини', String(x.near_top).padStart(2), `(${x.share_near_top_pct}%)`, '| біля дна', x.near_bottom, '| вершини', `${x.tops_covered}/${x.tops_total}`, '| пропущені', x.missed.join(',') || '-', '| медіана +365д', x.median_after_365d_pct, '| мед. найгіршого', x.median_worst_within_1y_pct, '| мед. найкращого', x.median_best_within_1y_pct, '| остання', x.last_event);
console.log('TOPS since 2013:', ext.filter((e) => e.type === 'top' && +date[e.i].slice(0, 4) >= 2013).map((e) => date[e.i]).join(', '));
for (const [k, x] of Object.entries(out.btc)) line(k, x);
console.log('--- benchmark'); for (const [k, x] of Object.entries(out.benchmark)) if (!x.error) line(k, x); else console.log(k, x.error);
console.log('choice:', out.choice, '| today', JSON.stringify(out.today));
console.log('--- chosen composite events on BTC'); for (const r of out.btc[out.choice].rows) console.log(' ', r.date, String(r.close).padStart(9), r.near_top ? `вершина ${r.near_top} (${r.days_from_top >= 0 ? '+' : ''}${r.days_from_top} дн., ${r.price_vs_top_pct}%)` : r.near_bottom ? `ДНО ${r.near_bottom}` : 'не біля вершини', '| +365д', r.after_365d_pct, '| найгірше', r.worst_within_1y_pct, '| найкраще', r.best_within_1y_pct);
console.log('--- per top'); for (const x of out.max_count_before_each_top) console.log(' ', x.top, 'макс. ознак у межах 45 днів:', x.max_conditions_within_45d, '(' + x.first_day_of_max + ')', '| у день вершини:', x.on_top_day, x.which_on_top_day.join('+'));
console.log('--- coins'); for (const [k, x] of Object.entries(out.coins)) console.log(' ', k.padEnd(5), 'події', x.events, '| біля вершини', x.near_top, '| біля дна', x.near_bottom, '| вершини', `${x.tops_covered}/${x.tops_total}`, '| медіана +365д', x.median_after_365d_pct, '| найгірше', x.median_worst_within_1y_pct, '| остання', x.last_event);
