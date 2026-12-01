// Classic trend rules on 1D and 4H per PREREGISTRATION_SWING.md.
// Usage: node swing_backtest.js <btc_1d.csv> <btc_4h.csv> <coins.json.gz> <out.json>
// Mechanics: signal at the close of bar t, executed at the open of bar t+1, long/flat only,
// 0.15% cost per position change. Equity is marked open-to-open.
const fs = require('fs');
const zlib = require('zlib');
const [d1Path, h4Path, coinsPath, outPath] = process.argv.slice(2);
const COST = 0.0015;

const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
function atrWilder(h, l, c, n) { const tr = c.map((_, i) => (i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])))); const o = new Array(c.length).fill(null); let s = 0; for (let i = 0; i < c.length; i++) { if (i < n) { s += tr[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + tr[i]) / n; } return o; }
const maxPrev = (a, i, n) => { let m = -Infinity; for (let k = i - n; k < i; k++) if (a[k] > m) m = a[k]; return m; };
const minPrev = (a, i, n) => { let m = Infinity; for (let k = i - n; k < i; k++) if (a[k] < m) m = a[k]; return m; };

// ---------- rules: arrays of 0/1 decided at the close of each bar ----------
function donchian(S, nIn, nOut) { const { high, low, close } = S; const pos = new Array(close.length).fill(0); let on = 0; for (let i = 0; i < close.length; i++) { if (i >= nIn) { if (!on && close[i] > maxPrev(high, i, nIn)) on = 1; else if (on && close[i] < minPrev(low, i, nOut)) on = 0; } pos[i] = on; } return pos; }
function supertrend(S, n, mult) { const { high, low, close } = S; const atr = atrWilder(high, low, close, n); const pos = new Array(close.length).fill(0); let fu = null, fl = null, up = null; for (let i = 0; i < close.length; i++) { if (atr[i] === null) continue; const mid = (high[i] + low[i]) / 2, bu = mid + mult * atr[i], bl = mid - mult * atr[i]; if (fu === null) { fu = bu; fl = bl; up = false; /* TradingView's ta.supertrend starts in the down state */ } else { const nfu = bu < fu || close[i - 1] > fu ? bu : fu; const nfl = bl > fl || close[i - 1] < fl ? bl : fl; if (up) up = !(close[i] < nfl); else up = close[i] > nfu; fu = nfu; fl = nfl; } pos[i] = up ? 1 : 0; } return pos; }
function goldenCross(S) { const a = sma(S.close, 50), b = sma(S.close, 200); return S.close.map((_, i) => (b[i] !== null && a[i] > b[i] ? 1 : 0)); }
function momentum(S, n) { return S.close.map((c, i) => (i >= n && c > S.close[i - n] ? 1 : 0)); }
function chandelier200(S) { const { high, low, close } = S; const s200 = sma(close, 200), atr = atrWilder(high, low, close, 22); return close.map((c, i) => { if (s200[i] === null || atr[i] === null || i < 21) return 0; let hh = -Infinity; for (let k = i - 21; k <= i; k++) if (high[k] > hh) hh = high[k]; return c > s200[i] && c > hh - 3 * atr[i] ? 1 : 0; }); }
const above200 = (S) => { const s = sma(S.close, 200); return S.close.map((c, i) => (s[i] !== null && c > s[i] ? 1 : 0)); };

// ---------- engine ----------
function run(S, pos, from, to, carry) {
  const N = S.close.length; let eq = 1, peak = 1, mdd = 0, trades = 0, prev = carry ? carry.prev : 0, inMkt = 0, bars = 0;
  if (carry) { eq = carry.eq; peak = carry.peak; mdd = carry.mdd; }
  for (let t = from; t <= to && t + 2 < N; t++) { const p = pos[t] ? 1 : 0; if (p !== prev) { eq *= 1 - COST; trades++; prev = p; } if (p) { eq *= S.open[t + 2] / S.open[t + 1]; inMkt++; } bars++; if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
  return { eq, peak, mdd, trades, prev, inMkt, bars };
}
function stats(S, pos, from, to) {
  const r = run(S, pos, from, to); let eq = r.eq; if (r.prev) eq *= 1 - COST;
  const last = Math.min(to, S.close.length - 3); const yrs = (S.ms[last] - S.ms[from]) / (365.25 * 864e5) + S.barDays / 365.25;
  const cagr = yrs > 0 && eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : 0;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(r.mdd * 100).toFixed(1), ratio: r.mdd < 0 ? +(cagr / -r.mdd).toFixed(2) : null, changes: r.trades, changes_per_year: +(r.trades / yrs).toFixed(1), exposure_pct: +(100 * r.inMkt / Math.max(1, r.bars)).toFixed(0), years: +yrs.toFixed(2) };
}
const idxFrom = (S, iso) => S.time.findIndex((t) => t >= iso);
const idxTo = (S, iso) => { let k = -1; for (let i = 0; i < S.time.length; i++) { if (S.time[i] <= iso) k = i; else break; } return k; };
const span = (S, y0, y1) => [idxFrom(S, `${y0}-01-01`), idxTo(S, `${y1}-12-31T23:59Z`)];
function walkForward(S, cands, y0, y1) {
  const picks = []; let carry = null; let bars = 0, inMkt = 0, trades = 0; const first = idxFrom(S, `${y0}-01-01`); let lastIdx = first;
  for (let y = y0; y <= y1; y++) {
    const b0 = idxTo(S, `${y - 1}-12-31T23:59Z`); let best = null, bestScore = -Infinity;
    for (const [k, pos] of Object.entries(cands)) { const s = stats(S, pos, 0, b0); const score = s.ratio === null ? (s.cagr_pct > 0 ? 1e9 : -1e9) : s.ratio; if (score > bestScore) { bestScore = score; best = k; } }
    picks.push({ year: y, pick: best, past_ratio: +bestScore.toFixed(2) });
    const [a, b] = span(S, y, y); if (a < 0 || b < a) continue;
    const r = run(S, cands[best], a, b, carry); carry = { eq: r.eq, peak: r.peak, mdd: r.mdd, prev: r.prev }; bars += r.bars; inMkt += r.inMkt; trades += r.trades; lastIdx = Math.min(b, S.close.length - 3);
  }
  let eq = carry.eq; if (carry.prev) eq *= 1 - COST; const yrs = (S.ms[lastIdx] - S.ms[first]) / (365.25 * 864e5) + S.barDays / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { picks, result: { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(carry.mdd * 100).toFixed(1), ratio: carry.mdd < 0 ? +(cagr / -carry.mdd).toFixed(2) : null, changes: trades, exposure_pct: +(100 * inMkt / Math.max(1, bars)).toFixed(0) } };
}

if (require.main !== module) { module.exports = { sma, atrWilder, donchian, supertrend, goldenCross, momentum, chandelier200, above200, run, stats, span, idxFrom, idxTo, walkForward, loadCsv, COST }; return; }
// ---------- data ----------
function loadCsv(p, barDays, dropLast) { let L = fs.readFileSync(p, 'utf8').trim().split('\n').slice(1).map((l) => l.split(',')); if (dropLast) L = L.slice(0, -1); const time = L.map((r) => r[0]); return { time, ms: time.map((t) => Date.parse(t.length === 10 ? t + 'T00:00:00Z' : t.replace('Z', ':00Z'))), open: L.map((r) => +r[1]), high: L.map((r) => +r[2]), low: L.map((r) => +r[3]), close: L.map((r) => +r[4]), barDays }; }
const D = loadCsv(d1Path, 1, true);
const H = loadCsv(h4Path, 1 / 6, false);
// daily 200-day regime mapped onto 4h bars: the day is complete at the close of its 20:00 bar
function regime200On4h() { const days = []; const idxOfDay = new Map(); for (let i = 0; i < H.time.length; i++) { const d = H.time[i].slice(0, 10); if (!idxOfDay.has(d)) { idxOfDay.set(d, days.length); days.push({ d, close: H.close[i], done: false }); } const x = days[idxOfDay.get(d)]; x.close = H.close[i]; if (H.time[i].slice(11, 16) === '20:00') x.done = true; } const dc = days.map((x) => x.close); const s = sma(dc, 200); const pos = new Array(H.time.length).fill(0); for (let i = 0; i < H.time.length; i++) { const k = idxOfDay.get(H.time[i].slice(0, 10)); const use = H.time[i].slice(11, 16) === '20:00' ? k : k - 1; pos[i] = use >= 0 && s[use] !== null && dc[use] > s[use] ? 1 : 0; } return pos; }

const rulesFor = (S, daily) => { const r = { 'S1 Donchian 55/20': donchian(S, 55, 20), 'S2 Donchian 20/10': donchian(S, 20, 10), 'S3 Supertrend 10/3': supertrend(S, 10, 3), 'S4 Золотий перетин 50/200': goldenCross(S) }; if (daily) r['S5 Імпульс 365 днів'] = momentum(S, 365); r['S6 200 + Chandelier 22/3'] = chandelier200(S); return r; };
function evaluate(S, rules, bench200, label, extraPeriods) {
  const hold = S.close.map(() => 1); const periods = { main: span(S, 2016, 2026), half1: span(S, 2016, 2020), half2: span(S, 2021, 2026), ...extraPeriods };
  const res = { label, bars: S.close.length, first: S.time[0], last: S.time[S.time.length - 1], benchmarks: {}, rules: {}, verdict: {} };
  for (const [pn, [a, b]] of Object.entries(periods)) res.benchmarks[pn] = { hold: stats(S, hold, a, b), trend200: stats(S, bench200, a, b) };
  for (const [k, pos] of Object.entries(rules)) { res.rules[k] = {}; for (const [pn, [a, b]] of Object.entries(periods)) res.rules[k][pn] = stats(S, pos, a, b); }
  for (const k of Object.keys(rules)) { const r = res.rules[k], B = res.benchmarks; const c1 = r.main.maxdd_pct > B.main.trend200.maxdd_pct; const c2 = r.main.ratio > B.main.trend200.ratio && r.main.ratio > B.main.hold.ratio; const c3 = r.half1.ratio > B.half1.trend200.ratio && r.half2.ratio > B.half2.trend200.ratio; res.verdict[k] = { smaller_drawdown_main: c1, better_ratio_than_both_main: c2, better_ratio_than_trend200_in_both_halves: c3, passed: c1 && c2 && c3 }; }
  const wf = walkForward(S, rules, 2016, 2026); const t = res.benchmarks.main.trend200; res.walk_forward = { ...wf, passed: wf.result.maxdd_pct > t.maxdd_pct && wf.result.ratio > t.ratio };
  return res;
}
const out = { meta: { cost_per_change: COST, d1: d1Path, h4: h4Path }, d1: evaluate(D, rulesFor(D, true), above200(D), 'BTC 1D Bitstamp', { long: span(D, 2012, 2026) }), h4: evaluate(H, rulesFor(H, false), regime200On4h(), 'BTC 4H Bitstamp', {}) };
out.passed = { d1: Object.keys(out.d1.verdict).filter((k) => out.d1.verdict[k].passed), h4: Object.keys(out.h4.verdict).filter((k) => out.h4.verdict[k].passed) };
// ---------- other coins, daily, only for rules that passed on BTC daily ----------
out.coins = {};
if (out.passed.d1.length) { const coins = JSON.parse(zlib.gunzipSync(fs.readFileSync(coinsPath)).toString('utf8')); for (const [name, c] of Object.entries(coins)) { const rows = c.rows.slice(0, -1); const S = { time: rows.map((r) => r[0]), ms: rows.map((r) => Date.parse(r[0] + 'T00:00:00Z')), open: rows.map((r) => +r[1]), high: rows.map((r) => +r[2]), low: rows.map((r) => +r[3]), close: rows.map((r) => +r[4]), barDays: 1 }; const a = 200, b = S.close.length - 1; const rules = rulesFor(S, true); const t = stats(S, above200(S), a, b); out.coins[name] = { trend200: t }; for (const k of out.passed.d1) { const s = stats(S, rules[k], a, b); out.coins[name][k] = { ...s, better_than_trend200: s.maxdd_pct > t.maxdd_pct && s.ratio > t.ratio }; } } }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const row = (n, s) => console.log('  ' + n.padEnd(28), String(s.cagr_pct).padStart(7) + '%', String(s.maxdd_pct).padStart(7) + '%', String(s.ratio).padStart(6), String(s.changes).padStart(5), String(s.changes_per_year).padStart(6) + '/рік', String(s.exposure_pct).padStart(4) + '%');
for (const key of ['d1', 'h4']) { const R = out[key]; console.log('==== ' + R.label, R.bars, R.first, R.last); for (const pn of Object.keys(R.benchmarks)) { console.log(' -- ' + pn + ' (дохідність за рік, просадка, відношення, змін позиції, на рік, час у ринку)'); row('Просте утримання', R.benchmarks[pn].hold); row('Правило 200 днів', R.benchmarks[pn].trend200); for (const k of Object.keys(R.rules)) row(k, R.rules[k][pn]); } console.log(' -- вердикт'); for (const [k, v] of Object.entries(R.verdict)) console.log('  ' + k.padEnd(28), 'просадка менша:', v.smaller_drawdown_main, '| відношення краще за обидва еталони:', v.better_ratio_than_both_main, '| краще в обох половинах:', v.better_ratio_than_trend200_in_both_halves, '| ПРОЙШЛО:', v.passed); console.log(' -- рік за роком:', JSON.stringify(R.walk_forward.result), 'пройшло:', R.walk_forward.passed, '| вибір:', R.walk_forward.picks.map((p) => p.year + ':' + p.pick.slice(0, 2)).join(' ')); }
console.log('passed:', JSON.stringify(out.passed)); for (const [n, c] of Object.entries(out.coins)) console.log(' ', n, JSON.stringify(c));
