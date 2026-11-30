// Descriptive study of cycle tops and bottoms on BTC daily (Bitstamp): where did the closed Pifagor_trade
// marks and lines stand at each cycle extreme, and where did open, well-known cycle tools stand.
// This is a DESCRIPTION, not a statistical test: there are only a handful of cycles.
// Usage: node cycle_zones.js <btc_daily.csv> <out.json>
const fs = require('fs');
const [csvPath, outPath] = process.argv.slice(2);
const L = fs.readFileSync(csvPath, 'utf8').trim().split('\n');
const parseHeader = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; continue; } c += ch; } o.push(c); return o; };
const H = parseHeader(L[0]);
const R = L.slice(1, -1).map((l) => l.split(','));
const N = R.length, date = R.map((r) => r[0]);
const num = (j) => R.map((r) => (r[j] === '' || r[j] === undefined ? null : +r[j]));
const close = num(4), high = num(2), low = num(3);
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let e = null, s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) { e = s / n; o[i] = e; } } else { e = a[i] * k + e * (1 - k); o[i] = e; } } return o; };
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : +x.toFixed(2));

// ---------- 1. Cycle extremes by a fixed zigzag on daily closes: a top is confirmed by a 50% fall,
// a bottom by a 100% rise. No other tuning.
const ext = []; { let dir = 1, pi = 0, ti = 0; for (let i = 1; i < N; i++) { if (dir === 1) { if (close[i] > close[pi]) pi = i; else if (close[i] <= close[pi] * 0.5) { ext.push({ type: 'top', i: pi }); dir = -1; ti = i; } } else { if (close[i] < close[ti]) ti = i; else if (close[i] >= close[ti] * 2) { ext.push({ type: 'bottom', i: ti }); dir = 1; pi = i; } } } var lastDir = dir, lastPeak = pi, lastTrough = ti; }
const tops = ext.filter((e) => e.type === 'top'), bottoms = ext.filter((e) => e.type === 'bottom');
const openLeg = lastDir === -1 ? { note: 'падіння після останньої вершини ще триває; дно не підтверджене', lowest_close_so_far: { date: date[lastTrough], close: close[lastTrough] } } : { note: 'зростання після останнього дна триває; вершина не підтверджена', highest_close_so_far: { date: date[lastPeak], close: close[lastPeak] } };
const nearest = (i, list) => { let b = null; for (const e of list) if (b === null || Math.abs(e.i - i) < Math.abs(b.i - i)) b = e; return b; };

// ---------- 2. Open, well-known cycle tools ----------
const s200 = sma(close, 200), s111 = sma(close, 111), s350 = sma(close, 350), s730 = sma(close, 730), s1400 = sma(close, 1400), e150 = ema(close, 150), s471 = sma(close, 471);
const tool = {
  mayer: (i) => (s200[i] ? close[i] / s200[i] : null),                    // price / 200-day average
  pi_ratio: (i) => (s350[i] ? s111[i] / (2 * s350[i]) : null),            // Pi Cycle Top: >= 1 means crossed
  to_2y: (i) => (s730[i] ? close[i] / s730[i] : null),                    // 2-Year MA Multiplier: below 1 = cheap, above 5 = hot
  to_200w: (i) => (s1400[i] ? close[i] / s1400[i] : null),                // price / 200-week average (1400 days)
  pi_bottom: (i) => (s471[i] ? e150[i] / (0.745 * s471[i]) : null),       // Pi Cycle Bottom: <= 1 means crossed
};
const at = (i) => Object.fromEntries(Object.entries(tool).map(([k, f]) => [k, r2(f(i))]));
const out = { meta: { csv: csvPath, days: N, first: date[0], last: date[N - 1], zigzag: 'top after a 50% fall of the daily close, bottom after a 100% rise' }, cycle_extremes: ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i], tools: at(e.i) })), open_leg: openLeg, today: { date: date[N - 1], close: close[N - 1], tools: at(N - 1) } };

// ---------- 3. Zone definitions built only from the open tools (fixed, public thresholds) ----------
// Loading (accumulation) conditions: price below the 2-year average; price below the 200-week average; Mayer below 0.8.
// Unloading (distribution) conditions: Mayer above 2.4; Pi Cycle Top crossed (111D above 2x350D); price above 5x the 2-year average.
const loadCnt = close.map((c, i) => (s730[i] && c < s730[i] ? 1 : 0) + (s1400[i] && c < s1400[i] ? 1 : 0) + (s200[i] && c / s200[i] < 0.8 ? 1 : 0));
const unloadCnt = close.map((c, i) => (s200[i] && c / s200[i] > 2.4 ? 1 : 0) + (s350[i] && s111[i] > 2 * s350[i] ? 1 : 0) + (s730[i] && c > 5 * s730[i] ? 1 : 0));
function episodes(flag, kind) {
  const eps = []; let st = -1;
  for (let i = 0; i <= N; i++) { const on = i < N && flag[i]; if (on && st < 0) st = i; if (!on && st >= 0) { eps.push([st, i - 1]); st = -1; } }
  // merge episodes separated by less than 30 days
  const m = []; for (const e of eps) { const p = m[m.length - 1]; if (p && e[0] - p[1] < 30) p[1] = e[1]; else m.push([...e]); }
  return m.map(([a, b]) => {
    const ref = nearest(a, kind === 'load' ? bottoms : tops); let best = a; for (let i = a; i <= b; i++) if (kind === 'load' ? close[i] < close[best] : close[i] > close[best]) best = i;
    const fwd = (d) => (a + d < N ? r2((close[a + d] / close[a] - 1) * 100) : null);
    let worst = 0, bestUp = 0; for (let i = a; i < Math.min(N, a + 365); i++) { worst = Math.min(worst, close[i] / close[a] - 1); bestUp = Math.max(bestUp, close[i] / close[a] - 1); }
    return { from: date[a], to: date[b], days_in_zone: b - a + 1, price_at_entry: close[a], extreme_price_inside: close[best], nearest_cycle_extreme: ref ? { type: ref.type, date: date[ref.i], close: close[ref.i], entry_days_before_extreme: ref.i - a, entry_price_vs_extreme_pct: r2((close[a] / close[ref.i] - 1) * 100) } : null, after_180d_pct: fwd(180), after_365d_pct: fwd(365), after_730d_pct: fwd(730), worst_within_1y_pct: r2(worst * 100), best_within_1y_pct: r2(bestUp * 100), still_open: b === N - 1 };
  });
}
out.zones = {
  definition: { loading: ['close below the 2-year average (730D)', 'close below the 200-week average (1400D)', 'Mayer multiple below 0.8'], unloading: ['Mayer multiple above 2.4', 'Pi Cycle Top: 111D above 2x350D', 'close above 5x the 2-year average'], rule: 'zone = at least two of three conditions; weak zone = at least one' },
  loading_2of3: episodes(loadCnt.map((v) => v >= 2), 'load'), loading_1of3: episodes(loadCnt.map((v) => v >= 1), 'load'),
  unloading_2of3: episodes(unloadCnt.map((v) => v >= 2), 'unload'), unloading_1of3: episodes(unloadCnt.map((v) => v >= 1), 'unload'),
  days_share_pct: { loading_2of3: r2(100 * loadCnt.filter((v) => v >= 2).length / N), unloading_2of3: r2(100 * unloadCnt.filter((v) => v >= 2).length / N) },
  today: { loading_conditions_met: loadCnt[N - 1], unloading_conditions_met: unloadCnt[N - 1] },
};
// did each cycle extreme fall inside a zone?
out.zones.coverage = ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i], conditions_met_that_day: e.type === 'top' ? unloadCnt[e.i] : loadCnt[e.i], max_conditions_within_60d: Math.max(...(e.type === 'top' ? unloadCnt : loadCnt).slice(Math.max(0, e.i - 60), e.i + 61)) }));

// ---------- 4. Closed Pifagor_trade marks: where did the rare marks fall relative to cycle extremes ----------
const CLOSED = /^(Opportunity|Pi Pi|div|GLOBAL|Pifagor_ALTS|Trader 01|bottomline|Trap line)/;
out.pifagor_marks = {};
H.forEach((h, j) => {
  if (j < 6 || !CLOSED.test(h)) return; const type = (h.match(/\[(\w+)\]$/) || [])[1]; if (!['shapes', 'alertcondition', 'bg_colorer'].includes(type)) return;
  const v = num(j); const ev = []; let prev = false; for (let i = 0; i < N; i++) { const on = v[i] !== null && v[i] !== 0; if (on && !prev) ev.push(i); prev = on; }
  if (!ev.length || ev.length > 30) return; // rare marks only: these are the ones a trader reads as tops and bottoms
  const rows = ev.map((i) => { const t = nearest(i, tops), b = nearest(i, bottoms); const pick = !b || (t && Math.abs(t.i - i) <= Math.abs(b.i - i)) ? t : b; const f = (d) => (i + d < N ? r2((close[i + d] / close[i] - 1) * 100) : null); return { date: date[i], close: close[i], nearest: pick ? pick.type : null, nearest_date: pick ? date[pick.i] : null, days_from_extreme: pick ? i - pick.i : null, price_vs_extreme_pct: pick ? r2((close[i] / close[pick.i] - 1) * 100) : null, after_90d_pct: f(90), after_365d_pct: f(365) }; });
  const near = rows.filter((r) => r.days_from_extreme !== null && Math.abs(r.days_from_extreme) <= 45);
  out.pifagor_marks[`c${j} ${h}`] = { events: ev.length, within_45d_of_a_cycle_extreme: near.length, near_tops: near.filter((r) => r.nearest === 'top').length, near_bottoms: near.filter((r) => r.nearest === 'bottom').length, median_after_365d_pct: (() => { const z = rows.map((r) => r.after_365d_pct).filter((x) => x !== null).sort((a, b) => a - b); return z.length ? z[Math.floor((z.length - 1) / 2)] : null; })(), rows };
});
// which cycle extremes were marked by at least one rare closed mark within 45 days
out.pifagor_coverage = ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i], marks_within_45d: Object.entries(out.pifagor_marks).filter(([k, m]) => m.rows.some((r) => r.nearest_date === date[e.i] && Math.abs(r.days_from_extreme) <= 45)).map(([k, m]) => { const r = m.rows.filter((x) => x.nearest_date === date[e.i] && Math.abs(x.days_from_extreme) <= 45).sort((a, b) => Math.abs(a.days_from_extreme) - Math.abs(b.days_from_extreme))[0]; return `${k.split(' ')[0]} (${r.days_from_extreme >= 0 ? '+' : ''}${r.days_from_extreme} дн., ${r.price_vs_extreme_pct}%)`; }) }));

// ---------- 5. Closed lines at each cycle extreme: how far was the close from each line ----------
const lineCols = { 'Opportunity нижня (c9)': 9, 'Opportunity верхня (c13)': 13, 'Trader01 верхня 1 (c117)': 117, 'Trader01 верхня 2 (c118)': 118, 'Trader01 нижня 1 (c119)': 119, 'Trader01 нижня 2 (c120)': 120, 'Trader01 нижня 3 (c121)': 121, 'bottomline 1 (c122)': 122, 'bottomline 2 (c123)': 123, 'bottomline 3 (c124)': 124, 'ALTS upper (c108)': 108, 'ALTS lower (c110)': 110 };
out.pifagor_lines_at_extremes = {};
for (const [k, j] of Object.entries(lineCols)) { const v = num(j); out.pifagor_lines_at_extremes[k] = ext.map((e) => ({ type: e.type, date: date[e.i], close_to_line: v[e.i] ? r2(close[e.i] / v[e.i]) : null })).concat([{ type: 'today', date: date[N - 1], close_to_line: v[N - 1] ? r2(close[N - 1] / v[N - 1]) : null }]); }

fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
// ---------- console summary ----------
console.log('EXTREMES'); for (const e of out.cycle_extremes) console.log(' ', e.type.padEnd(6), e.date, String(e.close).padStart(9), JSON.stringify(e.tools));
console.log('OPEN LEG', JSON.stringify(out.open_leg)); console.log('TODAY', JSON.stringify(out.today), JSON.stringify(out.zones.today));
console.log('ZONE COVERAGE'); for (const c of out.zones.coverage) console.log(' ', c.type.padEnd(6), c.date, 'conditions that day', c.conditions_met_that_day, '| max within 60d', c.max_conditions_within_60d);
for (const k of ['loading_2of3', 'unloading_2of3']) { console.log(k.toUpperCase(), `(${out.zones.days_share_pct[k]}% of days)`); for (const e of out.zones[k]) console.log(' ', e.from, '..', e.to, `${e.days_in_zone}d`, 'entry', e.price_at_entry, '| nearest', e.nearest_cycle_extreme ? `${e.nearest_cycle_extreme.type} ${e.nearest_cycle_extreme.date} (entry ${e.nearest_cycle_extreme.entry_days_before_extreme}d before, ${e.nearest_cycle_extreme.entry_price_vs_extreme_pct}%)` : '-', '| +180d', e.after_180d_pct, '+365d', e.after_365d_pct, '+730d', e.after_730d_pct, '| worst 1y', e.worst_within_1y_pct, e.still_open ? 'OPEN' : ''); }
console.log('PIFAGOR RARE MARKS'); for (const [k, m] of Object.entries(out.pifagor_marks)) console.log(' ', k.slice(0, 46).padEnd(46), 'ev', String(m.events).padStart(2), '| within 45d of extreme', m.within_45d_of_a_cycle_extreme, `(tops ${m.near_tops}, bottoms ${m.near_bottoms})`, '| median +365d', m.median_after_365d_pct);
console.log('PIFAGOR COVERAGE'); for (const c of out.pifagor_coverage) console.log(' ', c.type.padEnd(6), c.date, '|', c.marks_within_45d.join('; ') || 'жодної позначки');
console.log('LINES AT EXTREMES (close / line)'); for (const [k, rows] of Object.entries(out.pifagor_lines_at_extremes)) console.log(' ', k.padEnd(28), rows.map((r) => `${r.type[0]}${r.date.slice(2, 7)}:${r.close_to_line}`).join(' '));
