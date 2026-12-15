// CSI Cycle Zones: how the zones of pine/CSI_Cycle_Zones.pine (default settings) stood at every past cycle top
// and bottom, on BTC (Bitstamp) and on ten Binance spot coins. Definitions: CSI_ZONES_SPEC.md.
// Descriptive only. The flag belongs to the day whose close produced it; the indicator shows it from the next daily bar.
// Usage: node csi_zones.js <btc_daily.csv> <coins.json.gz> <out.json>
'use strict';
const fs = require('fs'), zlib = require('zlib');
const [csvPath, coinsPath, outPath] = process.argv.slice(2);
const r2 = (x) => (x === null || x === undefined || !isFinite(x) ? null : +x.toFixed(2));
const pct = (a, b) => r2((a / b - 1) * 100);
const sma = (a, n) => { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
const ema = (a, n) => { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let e = null, s = 0; for (let i = 0; i < a.length; i++) { if (i < n) { s += a[i]; if (i === n - 1) { e = s / n; o[i] = e; } } else { e = a[i] * k + e * (1 - k); o[i] = e; } } return o; };
const L = 1460, WIN = 45;
const rank = (t) => { const o = new Array(t.length).fill(null); let run = 0; for (let i = 0; i < t.length; i++) { run = t[i] === null ? 0 : run + 1; if (run > L) { let c = 0; for (let j = 1; j <= L; j++) if (t[i - j] <= t[i]) c++; o[i] = 100 * c / L; } } return o; };
const median = (a) => { if (!a.length) return null; const z = [...a].sort((x, y) => x - y); const m = z.length >> 1; return z.length % 2 ? z[m] : (z[m - 1] + z[m]) / 2; };
const VARIANTS = ['FIX1', 'FIX2', 'AD1', 'AD2', 'ANY'];

function study(date, close) {
  const N = close.length, dayNo = date.map((d) => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5));
  const s200 = sma(close, 200), s111 = sma(close, 111), s350 = sma(close, 350), s730 = sma(close, 730), s1400 = sma(close, 1400), s471 = sma(close, 471), e150 = ema(close, 150);
  const T = {
    mayer: close.map((c, i) => (s200[i] === null ? null : c / s200[i])),
    pi_top: close.map((c, i) => (s350[i] === null ? null : s111[i] / (2 * s350[i]))),
    to_2y: close.map((c, i) => (s730[i] === null ? null : c / s730[i])),
    to_200w: close.map((c, i) => (s1400[i] === null ? null : c / s1400[i])),
    pi_bottom: close.map((c, i) => (s471[i] === null ? null : e150[i] / (0.745 * s471[i]))),
  };
  T.rank_mayer = rank(T.mayer); T.rank_2y = rank(T.to_2y);
  const valuesAt = (i) => Object.fromEntries(Object.entries(T).map(([k, a]) => [k, r2(a[i])]));
  const b = (x) => (x ? 1 : 0), has = (x) => x !== null;
  const nFix = { acc: close.map((c, i) => b(has(T.to_2y[i]) && T.to_2y[i] < 1) + b(has(T.to_200w[i]) && T.to_200w[i] < 1) + b(has(T.mayer[i]) && T.mayer[i] < 0.8) + b(has(T.pi_bottom[i]) && T.pi_bottom[i] <= 1)), dis: close.map((c, i) => b(has(T.mayer[i]) && T.mayer[i] >= 2.4) + b(has(T.pi_top[i]) && T.pi_top[i] >= 1) + b(has(T.to_2y[i]) && T.to_2y[i] >= 5)) };
  const nAd = { acc: close.map((c, i) => b(has(T.rank_mayer[i]) && T.rank_mayer[i] <= 5) + b(has(T.rank_2y[i]) && T.rank_2y[i] <= 5)), dis: close.map((c, i) => b(has(T.rank_mayer[i]) && T.rank_mayer[i] >= 95) + b(has(T.rank_2y[i]) && T.rank_2y[i] >= 95)) };
  const flag = {};
  for (const side of ['acc', 'dis']) {
    flag[side] = {
      FIX1: close.map((c, i) => (has(T.mayer[i]) ? nFix[side][i] >= 1 : null)),
      FIX2: close.map((c, i) => (has(T.mayer[i]) ? nFix[side][i] >= 2 : null)),
      AD1: close.map((c, i) => (has(T.rank_mayer[i]) ? nAd[side][i] >= 1 : null)),
      AD2: close.map((c, i) => (has(T.rank_mayer[i]) ? nAd[side][i] >= 2 : null)),
    };
    flag[side].ANY = close.map((c, i) => (flag[side].FIX2[i] === null ? null : flag[side].FIX2[i] || flag[side].AD1[i] === true));
  }
  // zigzag
  const ext = []; let dir = 1, pk = 0, tr = 0;
  for (let i = 1; i < N; i++) {
    if (dir === 1) { if (close[i] > close[pk]) pk = i; else if (close[i] <= close[pk] * 0.5) { ext.push({ type: 'top', i: pk }); dir = -1; tr = i; } }
    else { if (close[i] < close[tr]) tr = i; else if (close[i] >= close[tr] * 2) { ext.push({ type: 'bottom', i: tr }); dir = 1; pk = i; } }
  }
  const sideOf = (t) => (t === 'top' ? 'dis' : 'acc');
  const nearestOf = (i, list) => { let q = null; for (const e of list) if (q === null || Math.abs(dayNo[e.i] - dayNo[i]) < Math.abs(dayNo[q.i] - dayNo[i])) q = e; return q; };
  const fwd = (i, d) => { let k = i; while (k < N && dayNo[k] - dayNo[i] < d) k++; return k < N ? pct(close[k], close[i]) : null; };

  const extremes = ext.map((e) => {
    const side = sideOf(e.type), cov = {};
    for (const v of VARIANTS) {
      const f = flag[side][v]; if (f[e.i] === null) { cov[v] = { defined: false }; continue; }
      let first = null; for (let i = 0; i < N; i++) if (Math.abs(dayNo[i] - dayNo[e.i]) <= WIN && f[i] === true) { first = i; break; }
      cov[v] = { defined: true, on_the_day: f[e.i] === true, within_45d: first !== null, first_days: first === null ? null : dayNo[first] - dayNo[e.i], first_pct: first === null ? null : pct(close[first], close[e.i]) };
    }
    return { type: e.type, date: date[e.i], close: close[e.i], values: valuesAt(e.i), n_fixed: has(T.mayer[e.i]) ? nFix[side][e.i] : null, n_adaptive: has(T.rank_mayer[e.i]) ? nAd[side][e.i] : null, coverage: cov };
  });

  const episodes = {}, share = {};
  for (const side of ['acc', 'dis']) for (const v of VARIANTS) {
    const f = flag[side][v], list = ext.filter((e) => sideOf(e.type) === side);
    const runs = []; let st = -1;
    for (let i = 0; i <= N; i++) { const on = i < N && f[i] === true; if (on && st < 0) st = i; if (!on && st >= 0) { runs.push([st, i - 1]); st = -1; } }
    const m = []; for (const e of runs) { const p = m[m.length - 1]; if (p && e[0] - p[1] <= 30) p[1] = e[1]; else m.push([...e]); }
    episodes[`${side}_${v}`] = m.map(([a, z]) => {
      const e = nearestOf(a, list); let w = 0; for (let i = a; i < N && dayNo[i] - dayNo[a] <= 365; i++) { const x = close[i] / close[a] - 1; if (side === 'acc' ? x < w : x > w) w = x; }
      return { from: date[a], to: date[z], calendar_days: dayNo[z] - dayNo[a] + 1, close_at_start: close[a], nearest: e ? date[e.i] : null, start_days_from_extreme: e ? dayNo[a] - dayNo[e.i] : null, start_price_vs_extreme_pct: e ? pct(close[a], close[e.i]) : null, hit: list.some((x) => dayNo[x.i] >= dayNo[a] - WIN && dayNo[x.i] <= dayNo[z] + WIN), after_180d_pct: fwd(a, 180), after_365d_pct: fwd(a, 365), worst_move_365d_pct: r2(w * 100), open_on_last_day: z === N - 1 };
    });
    const def = f.filter((x) => x !== null).length; share[`${side}_${v}`] = def ? r2(100 * f.filter((x) => x === true).length / def) : null;
  }
  const all365 = []; for (let i = 0; i < N; i++) { let k = i; while (k < N && dayNo[k] - dayNo[i] < 365) k++; if (k < N) all365.push((close[k] / close[i] - 1) * 100); }
  const i = N - 1;
  return { days: N, first: date[0], last: date[N - 1], extremes, episodes, days_share_pct: share, all_days_median_after_365d_pct: r2(median(all365)), last_day: { date: date[i], close: close[i], values: valuesAt(i), n_acc_fixed: nFix.acc[i], n_dis_fixed: nFix.dis[i], n_acc_adaptive: nAd.acc[i], n_dis_adaptive: nAd.dis[i] } };
}

const assets = {};
{ const Ls = fs.readFileSync(csvPath, 'utf8').trim().split('\n').slice(1, -1).map((l) => l.split(',')); assets.BTC = study(Ls.map((r) => r[0].slice(0, 10)), Ls.map((r) => +r[4])); }
const coins = JSON.parse(zlib.gunzipSync(fs.readFileSync(coinsPath)).toString('utf8'));
for (const [k, v] of Object.entries(coins)) { const rows = v.rows.slice(0, -1); assets[k] = study(rows.map((r) => r[0]), rows.map((r) => +r[4])); }

// summary across assets
const summary = {};
for (const [k, a] of Object.entries(assets)) {
  const s = { days: a.days, first: a.first, tops: a.extremes.filter((e) => e.type === 'top').length, bottoms: a.extremes.filter((e) => e.type === 'bottom').length, all_days_median_after_365d_pct: a.all_days_median_after_365d_pct };
  for (const v of VARIANTS) for (const [type, side] of [['top', 'dis'], ['bottom', 'acc']]) {
    const ex = a.extremes.filter((e) => e.type === type && e.coverage[v].defined), ep = a.episodes[`${side}_${v}`];
    s[`${type}_${v}`] = { with_value: ex.length, on_the_day: ex.filter((e) => e.coverage[v].on_the_day).length, within_45d: ex.filter((e) => e.coverage[v].within_45d).length, episodes: ep.length, episodes_hit: ep.filter((e) => e.hit).length, median_after_365d_pct: r2(median(ep.map((e) => e.after_365d_pct).filter((x) => x !== null))), median_worst_move_365d_pct: r2(median(ep.map((e) => e.worst_move_365d_pct))), days_share_pct: a.days_share_pct[`${side}_${v}`] };
  }
  summary[k] = s;
}
fs.writeFileSync(outPath, JSON.stringify({ meta: { window_rank: L, window_near_days: WIN, note: 'descriptive; flags belong to the day whose close produced them' }, summary, assets }, null, 1) + '\n');

const p = console.log;
for (const [k, a] of Object.entries(assets)) {
  p(`\n=== ${k} ${a.first}..${a.last} (${a.days}d) typical year ${a.all_days_median_after_365d_pct}%`);
  for (const e of a.extremes) p(' ', e.type.padEnd(6), e.date, String(e.close).padStart(10), `fix ${e.n_fixed} ad ${e.n_adaptive}`, `rkM ${e.values.rank_mayer} rkY ${e.values.rank_2y}`, '|', VARIANTS.map((v) => { const c = e.coverage[v]; return `${v}:${!c.defined ? 'n/a' : c.on_the_day ? 'DAY' : c.within_45d ? `near(${c.first_days}d,${c.first_pct}%)` : 'no'}`; }).join(' '));
  if (k === 'BTC') for (const key of ['acc_FIX2', 'acc_AD1', 'acc_AD2', 'dis_FIX2', 'dis_AD1', 'dis_AD2', 'dis_FIX1']) { p(' ', key, `(${a.days_share_pct[key]}% of days)`); for (const e of a.episodes[key]) p('    ', e.from, '..', e.to, `${e.calendar_days}d`, 'start', e.close_at_start, '| nearest', e.nearest, `${e.start_days_from_extreme}d ${e.start_price_vs_extreme_pct}%`, e.hit ? 'HIT' : 'miss', '| +180d', e.after_180d_pct, '+365d', e.after_365d_pct, 'worst', e.worst_move_365d_pct, e.open_on_last_day ? 'OPEN' : ''); }
  p('  last day', JSON.stringify(a.last_day));
}
p('\nSUMMARY'); for (const [k, s] of Object.entries(summary)) { p(' ', k.padEnd(5), `tops ${s.tops} bottoms ${s.bottoms}`); for (const v of VARIANTS) p('     ', v.padEnd(5), 'tops', JSON.stringify(s[`top_${v}`]), '\n            bottoms', JSON.stringify(s[`bottom_${v}`])); }
