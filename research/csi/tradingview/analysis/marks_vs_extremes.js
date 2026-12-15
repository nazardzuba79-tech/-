// Descriptive check of ANY export file: which rare marks stood near BTC cycle tops and bottoms,
// and which lines the price touched at those extremes. Same zigzag as cycle_zones.js / cycle_study.js:
// a top is the highest close followed by a 50% fall, a bottom the lowest close followed by a 100% rise.
// A description of a handful of cycles, not a statistical test.
// Usage: node marks_vs_extremes.js <export.csv> <out.json> [window_days=45]
const fs = require('fs');
const [csvPath, outPath, winArg] = process.argv.slice(2);
const WIN = +(winArg || 45);
const L = fs.readFileSync(csvPath, 'utf8').trim().split('\n');
const parseHeader = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; continue; } c += ch; } o.push(c); return o; };
const H = parseHeader(L[0]);
const R = L.slice(1, -1).map((l) => l.split(',')); // drop the unclosed bar
const N = R.length, date = R.map((r) => r[0].slice(0, 10));
const num = (j) => R.map((r) => (r[j] === '' || r[j] === undefined ? null : +r[j]));
const close = num(4);
const dayDiff = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : +x.toFixed(2));
const ext = []; { let dir = 1, pi = 0, ti = 0; for (let i = 1; i < N; i++) { if (dir === 1) { if (close[i] > close[pi]) pi = i; else if (close[i] <= close[pi] * 0.5) { ext.push({ type: 'top', i: pi }); dir = -1; ti = i; } } else { if (close[i] < close[ti]) ti = i; else if (close[i] >= close[ti] * 2) { ext.push({ type: 'bottom', i: ti }); dir = 1; pi = i; } } } }
const major = ext.filter((e) => +date[e.i].slice(0, 4) >= 2013); // the 2011 points have no indicator history
const nearest = (i) => { let b = null; for (const e of ext) if (b === null || Math.abs(dayDiff(date[e.i], date[i])) < Math.abs(dayDiff(date[b.i], date[i]))) b = e; return b; };
const out = { meta: { csv: csvPath, bars: N, first: date[0], last: date[N - 1], window_days: WIN }, extremes: ext.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i] })), marks: {}, lines: {}, errors_or_empty: [] };
const seen = {};
H.forEach((h, j) => {
  if (j < 6 || /^Volume \|/.test(h)) return; seen[h] = (seen[h] || 0) + 1; const key = `c${j} ${h}`;
  const type = (h.match(/\[(\w+)\]$/) || [])[1]; const v = num(j); const n = v.filter((x) => x !== null).length;
  if (!n) { out.errors_or_empty.push(key); return; }
  if (type === 'line') {
    const ratio = (e) => (v[e.i] ? close[e.i] / v[e.i] : null); const bot = major.filter((e) => e.type === 'bottom').map(ratio).filter((x) => x !== null && isFinite(x) && x > 0); const top = major.filter((e) => e.type === 'top').map(ratio).filter((x) => x !== null && isFinite(x) && x > 0);
    if (!bot.length && !top.length) return; const pos = v.filter((x) => x !== null && x > 0).length; if (pos < n * 0.9) { out.lines[key] = { note: 'не цінова лінія (осцилятор або лічильник)', values: n }; return; }
    const within = (a) => a.filter((x) => x >= 0.85 && x <= 1.15).length; const todayRatio = v[N - 1] ? r2(close[N - 1] / v[N - 1]) : null;
    out.lines[key] = { bottoms_with_value: bot.length, bottoms_within_15pct: within(bot), close_to_line_at_bottoms: bot.map(r2), tops_with_value: top.length, tops_within_15pct: within(top), close_to_line_at_tops: top.map(r2), today: todayRatio };
    return;
  }
  if (!['shapes', 'alertcondition', 'bg_colorer', 'colorer', 'arrows', 'chars'].includes(type)) return;
  const distinct = new Set(v.filter((x) => x !== null)); const onlyZeroColour = (type === 'bg_colorer' || type === 'colorer') && distinct.size === 1;
  const ev = []; let prev = false; for (let i = 0; i < N; i++) { const on = v[i] !== null && (onlyZeroColour || v[i] !== 0); if (on && !prev) ev.push(i); prev = on; }
  if (!ev.length) return; if (ev.length > 40) { out.marks[key] = { events: ev.length, note: 'частий сигнал, не позначка вершин і дна' }; return; }
  const rows = ev.map((i) => { const e = nearest(i); const d = e ? dayDiff(date[e.i], date[i]) : null; const f = (k) => { const t = new Date(date[i]); t.setUTCDate(t.getUTCDate() + k); const iso = t.toISOString().slice(0, 10); const jx = date.findIndex((x) => x >= iso); return jx > 0 ? r2((close[jx] / close[i] - 1) * 100) : null; }; return { date: date[i], close: close[i], nearest: e ? e.type : null, nearest_date: e ? date[e.i] : null, days_from_extreme: d, price_vs_extreme_pct: e ? r2((close[i] / close[e.i] - 1) * 100) : null, after_365d_pct: f(365) }; });
  const near = rows.filter((r) => r.days_from_extreme !== null && Math.abs(r.days_from_extreme) <= WIN);
  out.marks[key] = { events: ev.length, near_extreme: near.length, near_tops: near.filter((r) => r.nearest === 'top').length, near_bottoms: near.filter((r) => r.nearest === 'bottom').length, extremes_hit: [...new Set(near.map((r) => r.nearest + ' ' + r.nearest_date))], last_event: rows[rows.length - 1].date, rows };
});
out.coverage = major.map((e) => ({ type: e.type, date: date[e.i], close: close[e.i], marks: Object.entries(out.marks).filter(([k, m]) => m.rows && m.rows.some((r) => r.nearest_date === date[e.i] && Math.abs(r.days_from_extreme) <= WIN)).map(([k, m]) => { const r = m.rows.filter((x) => x.nearest_date === date[e.i] && Math.abs(x.days_from_extreme) <= WIN).sort((a, b) => Math.abs(a.days_from_extreme) - Math.abs(b.days_from_extreme))[0]; return `${k.split(' | ')[0].replace(/^c\d+ /, '')}/${k.split(' ')[0]} (${r.days_from_extreme >= 0 ? '+' : ''}${r.days_from_extreme} дн.)`; }) }));
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
console.log('FILE', csvPath, '| bars', N, date[0], '..', date[N - 1], '| extremes since 2013:', major.length, '| empty columns:', out.errors_or_empty.length);
console.log('RARE MARKS (events | near extreme: tops/bottoms | last event)');
for (const [k, m] of Object.entries(out.marks)) { if (m.note) continue; console.log(' ', k.slice(0, 58).padEnd(58), String(m.events).padStart(3), '|', String(m.near_extreme).padStart(2), `(${m.near_tops}/${m.near_bottoms})`, '|', m.last_event); }
console.log('LINES NEAR EXTREMES (within 15% of the close: bottoms x/y, tops x/y | today close/line)');
for (const [k, l] of Object.entries(out.lines)) { if (l.note) continue; if (l.bottoms_within_15pct + l.tops_within_15pct === 0) continue; console.log(' ', k.slice(0, 58).padEnd(58), `bottoms ${l.bottoms_within_15pct}/${l.bottoms_with_value}`, `tops ${l.tops_within_15pct}/${l.tops_with_value}`, '| today', l.today); }
console.log('COVERAGE'); for (const c of out.coverage) console.log(' ', c.type.padEnd(6), c.date, '|', c.marks.length ? c.marks.slice(0, 8).join('; ') + (c.marks.length > 8 ? ` … ще ${c.marks.length - 8}` : '') : 'жодної позначки');
