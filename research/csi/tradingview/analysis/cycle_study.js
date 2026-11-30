// Cycle tops and bottoms on BTC daily (Bitstamp): full DESCRIPTIVE study.
// Continues analysis/cycle_zones.js (first pass). Differences from the first pass, all deliberate:
//   * distances are in CALENDAR days (the export has 19 date gaps, most in 2011 and one in January 2015);
//   * a mark is attributed to the nearest extreme of ANY type, and separately every extreme lists ALL marks
//     within 45 calendar days of it;
//   * background columns whose only value is colour number 0 are read as "on" (the first pass skipped them);
//   * open tools get episode tables and run-up peaks, not only the value on the day of the extreme.
// This is a description of a handful of cycles. It is not a statistical test and proves nothing about the future.
// Usage: node cycle_study.js <btc_daily.csv> <out.json>
'use strict';
const fs = require('fs');
const [csvPath, outPath] = process.argv.slice(2);
const L = fs.readFileSync(csvPath, 'utf8').trim().split('\n');
const parseHeader = (l) => { const o = []; let c = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { o.push(c); c = ''; continue; } c += ch; } o.push(c); return o; };
const H = parseHeader(L[0]);
const R = L.slice(1, -1).map((l) => l.split(',')); // the last row is the unclosed bar of the collection day
const N = R.length, date = R.map((r) => r[0].slice(0, 10));
const raw = (j) => R.map((r) => (r[j] === undefined ? '' : r[j]));
const num = (j) => raw(j).map((x) => (x === '' ? null : +x));
const close = num(4);
const dayNo = date.map((d) => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5));
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : +x.toFixed(2));
const pct = (a, b) => r2((a / b - 1) * 100);
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let e = null, s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) { e = s / n; o[i] = e; } } else { e = a[i] * k + e * (1 - k); o[i] = e; } } return o; };

// ---------- 1. Cycle extremes: zigzag on daily closes. A top is confirmed by a close at or below 50% of the
// highest close; a bottom by a close at or above 200% of the lowest close. Nothing else is tuned.
const ext = [];
let dir = 1, pk = 0, tr = 0;
for (let i = 1; i < N; i++) {
  if (dir === 1) { if (close[i] > close[pk]) pk = i; else if (close[i] <= close[pk] * 0.5) { ext.push({ type: 'top', i: pk, confirmed_i: i }); dir = -1; tr = i; } }
  else { if (close[i] < close[tr]) tr = i; else if (close[i] >= close[tr] * 2) { ext.push({ type: 'bottom', i: tr, confirmed_i: i }); dir = 1; pk = i; } }
}
const tops = ext.filter((e) => e.type === 'top'), bottoms = ext.filter((e) => e.type === 'bottom');
const nearestOf = (i, list) => { let b = null; for (const e of list) if (b === null || Math.abs(dayNo[e.i] - dayNo[i]) < Math.abs(dayNo[b.i] - dayNo[i])) b = e; return b; }; // ties: the earlier extreme
const rel = (i, e) => (e ? { extreme: e.type, extreme_date: date[e.i], days: dayNo[i] - dayNo[e.i], price_vs_extreme_pct: pct(close[i], close[e.i]) } : null);

// ---------- 2. Open, well-known tools ----------
const s200 = sma(close, 200), s111 = sma(close, 111), s350 = sma(close, 350), s730 = sma(close, 730), s1400 = sma(close, 1400), s471 = sma(close, 471), e150 = ema(close, 150);
const T = {
  mayer: close.map((c, i) => (s200[i] === null ? null : c / s200[i])),                     // Mayer multiple: close / 200-day average
  pi_ratio: close.map((c, i) => (s350[i] === null ? null : s111[i] / (2 * s350[i]))),      // Pi Cycle Top: 111D / (2 x 350D); 1 or more = crossed
  to_2y: close.map((c, i) => (s730[i] === null ? null : c / s730[i])),                     // 2-Year MA Multiplier: close / 730-day average
  to_200w: close.map((c, i) => (s1400[i] === null ? null : c / s1400[i])),                 // close / 200-week (1400-day) average
  pi_bottom: close.map((c, i) => (s471[i] === null ? null : e150[i] / (0.745 * s471[i]))), // Pi Cycle Bottom: 150D EMA / (0.745 x 471D); 1 or less = crossed
};
const toolsAt = (i) => Object.fromEntries(Object.entries(T).map(([k, a]) => [k, r2(a[i])]));

const out = {
  meta: { csv: csvPath.split('/').pop(), closed_days: N, first: date[0], last: date[N - 1], zigzag: 'top: close falls to 50% of the highest close; bottom: close rises to 200% of the lowest close', distances: 'calendar days; negative = before the extreme', window_days: 45 },
  extremes: ext.map((e, k) => ({ type: e.type, date: date[e.i], close: close[e.i], confirmed_on: date[e.confirmed_i], confirmed_days_later: dayNo[e.confirmed_i] - dayNo[e.i], change_from_previous_extreme_pct: k ? pct(close[e.i], close[ext[k - 1].i]) : null, tools: toolsAt(e.i) })),
  open_leg: dir === -1 ? { state: 'falling after the last top; no bottom confirmed', lowest_close: { date: date[tr], close: close[tr] }, fall_from_top_pct: pct(close[tr], close[tops[tops.length - 1].i]) } : { state: 'rising after the last bottom; no top confirmed', highest_close: { date: date[pk], close: close[pk] } },
  last_day: { date: date[N - 1], close: close[N - 1], tools: toolsAt(N - 1) },
};

// ---------- 3. Closed Pifagor_trade marks ----------
const CLOSED = /^(Opportunity|Pi Pi|div|GLOBAL|Pifagor_ALTS|Trader 01|bottomline|Trap line)/;
const WIN = 45;
out.closed_marks = {}; out.closed_marks_not_rare = {};
const onsetsOf = {};
H.forEach((h, j) => {
  if (j < 6 || !CLOSED.test(h)) return;
  const type = (h.match(/\[(\w+)\]$/) || [])[1];
  if (!['shapes', 'alertcondition', 'bg_colorer'].includes(type)) return;
  const v = raw(j); const distinct = [...new Set(v.filter((x) => x !== ''))];
  // "on": a non-empty, non-zero value. Exception: a background column whose only value is 0 (colour number 0) is on whenever it is not empty.
  const zeroIsOn = type === 'bg_colorer' && distinct.length === 1 && +distinct[0] === 0;
  const on = v.map((x) => x !== '' && (zeroIsOn || +x !== 0));
  const ev = []; for (let i = 0; i < N; i++) if (on[i] && !(i > 0 && on[i - 1])) ev.push(i);
  const key = `c${j}`;
  if (!ev.length) return;
  if (ev.length > 30) { out.closed_marks_not_rare[key] = { name: h, onsets: ev.length, days_on: on.filter(Boolean).length }; return; }
  onsetsOf[key] = ev;
  const rows = ev.map((i) => { const e = nearestOf(i, ext); const f = (d) => { let k = i; while (k < N && dayNo[k] - dayNo[i] < d) k++; return k < N ? pct(close[k], close[i]) : null; }; return { date: date[i], close: close[i], nearest: e.type, nearest_date: date[e.i], days: dayNo[i] - dayNo[e.i], price_vs_extreme_pct: pct(close[i], close[e.i]), after_90d_pct: f(90), after_365d_pct: f(365) }; });
  const near = rows.filter((r) => Math.abs(r.days) <= WIN);
  out.closed_marks[key] = { name: h, zero_is_on: zeroIsOn, onsets: ev.length, days_on: on.filter(Boolean).length, near_top: near.filter((r) => r.nearest === 'top').length, near_bottom: near.filter((r) => r.nearest === 'bottom').length, far_from_any_extreme: rows.length - near.length, events: rows };
});
// every extreme: all rare marks within 45 calendar days (the closest onset of each column)
out.closed_coverage = ext.map((e) => {
  const marks = [];
  for (const [key, ev] of Object.entries(onsetsOf)) { let best = null; for (const i of ev) { const d = dayNo[i] - dayNo[e.i]; if (Math.abs(d) <= WIN && (best === null || Math.abs(d) < Math.abs(best.days))) best = { col: key, date: date[i], days: d, price_vs_extreme_pct: pct(close[i], close[e.i]) }; } if (best) marks.push(best); }
  marks.sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || +a.col.slice(1) - +b.col.slice(1));
  return { type: e.type, date: date[e.i], close: close[e.i], marks_within_45d: marks, count: marks.length };
});

// ---------- 4. Closed lines: close divided by the line on the day of each extreme ----------
const lineCols = { 'Opportunity c9': 9, 'Opportunity c10': 10, 'Opportunity c11': 11, 'Opportunity c12': 12, 'Opportunity c13': 13, 'ALTS upper c108': 108, 'ALTS lower c110': 110, 'ALTS average c115': 115, 'Trader 01 c117': 117, 'Trader 01 c118': 118, 'Trader 01 c119': 119, 'Trader 01 c120': 120, 'Trader 01 c121': 121, 'bottomline c122': 122, 'bottomline c123': 123, 'bottomline c124': 124, 'Trap line c125': 125, 'Trap line c126': 126, 'Trap line c127': 127, 'Trap line c128': 128, 'Trap line c129': 129, 'Trap line c130': 130 };
out.closed_lines = {};
for (const [k, j] of Object.entries(lineCols)) {
  const v = num(j); if (!v.some((x) => x !== null)) continue;
  const at = (i) => (v[i] ? r2(close[i] / v[i]) : null);
  out.closed_lines[k] = { first_value_on: date[v.findIndex((x) => x !== null)], at_extremes: ext.map((e) => ({ type: e.type, date: date[e.i], close_to_line: at(e.i) })), last_day: at(N - 1) };
}

// ---------- 5. Open tools: episodes of each threshold condition ----------
function episodes(flag, kind) {
  const runs = []; let st = -1;
  for (let i = 0; i <= N; i++) { const on = i < N && flag[i] === true; if (on && st < 0) st = i; if (!on && st >= 0) { runs.push([st, i - 1]); st = -1; } }
  const m = []; for (const e of runs) { const p = m[m.length - 1]; if (p && e[0] - p[1] <= 30) p[1] = e[1]; else m.push([...e]); } // runs less than 30 bars apart are one episode
  const list = kind === 'top' ? tops : bottoms;
  return m.map(([a, b]) => {
    const e = nearestOf(a, list); let inside = 0; for (let i = a; i <= b; i++) if (flag[i] === true) inside++;
    let ex = a; for (let i = a; i <= b; i++) if (kind === 'top' ? close[i] > close[ex] : close[i] < close[ex]) ex = i;
    return { from: date[a], to: date[b], calendar_days: dayNo[b] - dayNo[a] + 1, days_condition_true: inside, close_at_start: close[a], extreme_close_inside: close[ex], extreme_close_inside_date: date[ex], nearest: e ? date[e.i] : null, start_days_from_extreme: e ? dayNo[a] - dayNo[e.i] : null, start_price_vs_extreme_pct: e ? pct(close[a], close[e.i]) : null, extreme_inside_episode: e ? e.i >= a && e.i <= b : false, still_on_last_day: b === N - 1 };
  });
}
const cond = {
  top: {
    mayer_ge_2_4: T.mayer.map((x) => (x === null ? null : x >= 2.4)),
    pi_top_crossed: T.pi_ratio.map((x) => (x === null ? null : x >= 1)),
    to_2y_ge_5: T.to_2y.map((x) => (x === null ? null : x >= 5)),
  },
  bottom: {
    below_2y: T.to_2y.map((x) => (x === null ? null : x < 1)),
    below_200w: T.to_200w.map((x) => (x === null ? null : x < 1)),
    mayer_lt_0_8: T.mayer.map((x) => (x === null ? null : x < 0.8)),
    pi_bottom_crossed: T.pi_bottom.map((x) => (x === null ? null : x <= 1)),
  },
};
out.open_episodes = {};
for (const kind of ['top', 'bottom']) for (const [k, f] of Object.entries(cond[kind])) out.open_episodes[k] = { kind, days_true: f.filter((x) => x === true).length, days_with_value: f.filter((x) => x !== null).length, episodes: episodes(f, kind) };

// each extreme against each open condition: true on the day? true on any day within 45 days? first true day of the surrounding stretch
out.open_coverage = ext.map((e) => {
  const o = { type: e.type, date: date[e.i], close: close[e.i], conditions: {} };
  for (const [k, f] of Object.entries(cond[e.type])) {
    if (f[e.i] === null) { o.conditions[k] = { has_value: false }; continue; }
    let any = false, firstNear = null; for (let i = 0; i < N; i++) { const d = dayNo[i] - dayNo[e.i]; if (Math.abs(d) <= WIN && f[i] === true) { any = true; if (firstNear === null) firstNear = i; } }
    o.conditions[k] = { has_value: true, on_the_day: f[e.i] === true, within_45d: any, first_true_day_in_window: firstNear === null ? null : date[firstNear], first_true_days_from_extreme: firstNear === null ? null : dayNo[firstNear] - dayNo[e.i], first_true_price_vs_extreme_pct: firstNear === null ? null : pct(close[firstNear], close[e.i]) };
  }
  o.conditions_on_the_day = Object.values(o.conditions).filter((c) => c.on_the_day).length;
  o.conditions_within_45d = Object.values(o.conditions).filter((c) => c.within_45d).length;
  return o;
});

// ---------- 6. Run-up peaks: the highest (lowest) reading between the previous extreme and this one ----------
out.runup = ext.map((e, k) => {
  const a = k ? ext[k - 1].i : 0; const o = { type: e.type, date: date[e.i] };
  for (const [name, arr] of Object.entries(T)) {
    let b = null; for (let i = a; i <= e.i; i++) { if (arr[i] === null) continue; if (b === null || (e.type === 'top' ? arr[i] > arr[b] : arr[i] < arr[b])) b = i; }
    o[name] = b === null ? null : { value: r2(arr[b]), date: date[b], days_before_extreme: dayNo[e.i] - dayNo[b], price_vs_extreme_pct: pct(close[b], close[e.i]), reading_on_extreme_day: r2(arr[e.i]) };
  }
  return o;
});

// ---------- 7. Do the rarest closed marks coincide with an open formula? ----------
// Raw first days (no merging) of the two public Pi Cycle conditions, compared day for day with the Pi Pi marks.
const firstDays = (f) => { const o = []; for (let i = 0; i < N; i++) if (f[i] === true && !(i > 0 && f[i - 1] === true)) o.push(date[i]); return o; };
const piTopDays = firstDays(cond.top.pi_top_crossed), piBotDays = firstDays(cond.bottom.pi_bottom_crossed);
const sameDays = (a, b) => a.length === b.length && a.every((x, k) => x === b[k]);
out.coincidence = {
  pi_cycle_top_first_days: piTopDays, pi_cycle_bottom_first_days: piBotDays,
  closed: Object.fromEntries(['c46', 'c50', 'c47', 'c53', 'c51', 'c52'].filter((k) => out.closed_marks[k]).map((k) => { const d = out.closed_marks[k].events.map((e) => e.date); return [k, { name: out.closed_marks[k].name, onset_days: d, identical_to_pi_cycle_top: sameDays(d, piTopDays), identical_to_pi_cycle_bottom: sameDays(d, piBotDays) }]; })),
};

fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');

// ---------- console summary ----------
const p = console.log;
p('EXTREMES'); for (const e of out.extremes) p(' ', e.type.padEnd(6), e.date, String(e.close).padStart(9), 'confirmed', e.confirmed_on, `(+${e.confirmed_days_later}d)`, 'chg', e.change_from_previous_extreme_pct, JSON.stringify(e.tools));
p('OPEN LEG', JSON.stringify(out.open_leg)); p('LAST DAY', JSON.stringify(out.last_day));
p('CLOSED RARE MARKS'); for (const [k, m] of Object.entries(out.closed_marks)) p(' ', k.padEnd(5), m.name.slice(0, 44).padEnd(44), 'onsets', String(m.onsets).padStart(2), '| near top', m.near_top, '| near bottom', m.near_bottom, '| far', m.far_from_any_extreme, m.zero_is_on ? '(colour 0 read as on)' : '');
p('NOT RARE (more than 30 onsets)'); for (const [k, m] of Object.entries(out.closed_marks_not_rare)) p(' ', k, m.name, m.onsets);
p('CLOSED COVERAGE'); for (const c of out.closed_coverage) p(' ', c.type.padEnd(6), c.date, '|', c.marks_within_45d.map((m) => `${m.col} ${m.days >= 0 ? '+' : ''}${m.days}d ${m.price_vs_extreme_pct}%`).join('; ') || 'nothing');
p('CLOSED LINES (close / line)'); for (const [k, v] of Object.entries(out.closed_lines)) p(' ', k.padEnd(20), v.at_extremes.map((r) => `${r.type[0]}${r.date.slice(2, 7)}:${r.close_to_line}`).join(' '), '| last', v.last_day);
p('OPEN EPISODES'); for (const [k, v] of Object.entries(out.open_episodes)) { p(' ', k, `(${v.days_true} of ${v.days_with_value} days)`); for (const e of v.episodes) p('    ', e.from, '..', e.to, `${e.calendar_days}d`, 'start', e.close_at_start, '| nearest', v.kind, e.nearest, `start ${e.start_days_from_extreme}d, ${e.start_price_vs_extreme_pct}%`, e.extreme_inside_episode ? 'EXTREME INSIDE' : '', e.still_on_last_day ? 'OPEN' : ''); }
p('OPEN COVERAGE'); for (const c of out.open_coverage) p(' ', c.type.padEnd(6), c.date, 'on the day', c.conditions_on_the_day, '| within 45d', c.conditions_within_45d, '|', Object.entries(c.conditions).map(([k, v]) => `${k}:${!v.has_value ? 'n/a' : v.on_the_day ? 'DAY' : v.within_45d ? `near(${v.first_true_days_from_extreme}d)` : 'no'}`).join(' '));
p('COINCIDENCE', JSON.stringify(out.coincidence));
p('RUN-UP PEAKS'); for (const r of out.runup) p(' ', r.type.padEnd(6), r.date, ['mayer', 'to_2y', 'to_200w', 'pi_ratio', 'pi_bottom'].map((k) => (r[k] ? `${k} ${r[k].value} (${r[k].days_before_extreme}d before, ${r[k].price_vs_extreme_pct}%; on day ${r[k].reading_on_extreme_day})` : `${k} n/a`)).join(' | '));
