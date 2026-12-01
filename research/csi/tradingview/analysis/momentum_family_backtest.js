// Momentum-family lead per PREREGISTRATION_MOMENTUM_FAMILY.md.
// Usage (from research/csi/tradingview): node analysis/momentum_family_backtest.js exports/btcusd_bitstamp_4h_20261201.csv analysis/results_momentum_family.json
// Same engine and conventions as ensemble_backtest.js: exposure decided at the close of 4h bar t, held from open t+1 to open t+2,
// cost 0.15% of the traded part. Daily rules are known at the close of the 20:00 bar.
const fs = require('fs');
const E = require('./swing_backtest.js');
const [h4Path, outPath] = process.argv.slice(2);
const COST = 0.0015;
const H = E.loadCsv(h4Path, 1 / 6, false);
const N = H.close.length;

const days = []; const dayOf = new Array(N);
for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
const toH4 = (dailyPos) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dailyPos[k] : 0; });
const M = D.close.length;

// --- textbook indicators on daily bars; null until defined ---
const ema = (a, n) => { const o = new Array(a.length).fill(null); const k = 2 / (n + 1); let s = 0, cnt = 0, prev = null; for (let i = 0; i < a.length; i++) { if (a[i] === null) continue; if (prev === null) { s += a[i]; cnt++; if (cnt === n) { prev = s / n; o[i] = prev; } } else { prev = a[i] * k + prev * (1 - k); o[i] = prev; } } return o; };
const wilder = (a, n) => { const o = new Array(a.length).fill(null); let s = 0, cnt = 0, prev = null; for (let i = 0; i < a.length; i++) { if (a[i] === null) continue; if (prev === null) { s += a[i]; cnt++; if (cnt === n) { prev = s / n; o[i] = prev; } } else { prev = (prev * (n - 1) + a[i]) / n; o[i] = prev; } } return o; };
const c = D.close;
const e12 = ema(c, 12), e26 = ema(c, 26);
const macd = c.map((_, i) => (e26[i] === null ? null : e12[i] - e26[i]));
const ppo = c.map((_, i) => (e26[i] === null ? null : (e12[i] - e26[i]) / e26[i] * 100));
const up = c.map((x, i) => (i === 0 ? null : Math.max(x - c[i - 1], 0))), dn = c.map((x, i) => (i === 0 ? null : Math.max(c[i - 1] - x, 0)));
const au = wilder(up, 14), ad = wilder(dn, 14);
const rsi = c.map((_, i) => (au[i] === null ? null : ad[i] === 0 ? 100 : 100 - 100 / (1 + au[i] / ad[i])));
const mom = c.map((x, i) => (i === 0 ? null : x - c[i - 1])), amom = mom.map((x) => (x === null ? null : Math.abs(x)));
const ds = ema(ema(mom, 25), 13), dsa = ema(ema(amom, 25), 13);
const tsi = c.map((_, i) => (ds[i] === null || dsa[i] === null || dsa[i] === 0 ? null : 100 * ds[i] / dsa[i]));
const tr = c.map((_, i) => (i === 0 ? null : Math.max(D.high[i] - D.low[i], Math.abs(D.high[i] - c[i - 1]), Math.abs(D.low[i] - c[i - 1]))));
const pdm = c.map((_, i) => { if (i === 0) return null; const u = D.high[i] - D.high[i - 1], d = D.low[i - 1] - D.low[i]; return u > d && u > 0 ? u : 0; });
const ndm = c.map((_, i) => { if (i === 0) return null; const u = D.high[i] - D.high[i - 1], d = D.low[i - 1] - D.low[i]; return d > u && d > 0 ? d : 0; });
const atr = wilder(tr, 14), sp = wilder(pdm, 14), sn = wilder(ndm, 14);
const dmi = c.map((_, i) => (atr[i] === null || atr[i] === 0 ? null : 100 * (sp[i] - sn[i]) / atr[i]));

// rule: value above its own simple average of the last 200 days (all 200 values must exist)
const aboveOwn200 = (v) => { const pos = new Array(M).fill(0); let s = 0, cnt = 0; for (let i = 0; i < M; i++) { if (v[i] !== null) { s += v[i]; cnt++; } if (i >= 200 && v[i - 200] !== null) { s -= v[i - 200]; cnt--; } pos[i] = cnt === 200 && v[i] > s / 200 ? 1 : 0; } return pos; };
const rulesD = { 'PPO(12,26)': aboveOwn200(ppo), 'MACD(12,26)': aboveOwn200(macd), 'RSI(14)': aboveOwn200(rsi), 'TSI(25,13)': aboveOwn200(tsi), 'DMI(14)': aboveOwn200(dmi) };
const rules = {}; for (const k of Object.keys(rulesD)) rules[k] = toH4(rulesD[k]);
const names = Object.keys(rules);
const mom5 = H.time.map((_, i) => names.reduce((s, k) => s + rules[k][i], 0) / names.length);

const c1 = toH4(E.donchian(D, 20, 10)), c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20), c4 = toH4(E.above200(D));
const e3 = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
const e8 = e3.map((x, i) => (x + mom5[i]) / 2);
const hold = c1.map(() => 1);

function stats(exp, from, to) {
  let eq = 1, peak = 1, mdd = 0, prev = 0, changes = 0, sumE = 0, bars = 0;
  for (let t = from; t <= to && t + 2 < N; t++) {
    const e = exp[t];
    if (Math.abs(e - prev) > 1e-12) { eq *= 1 - COST * Math.abs(e - prev); changes++; prev = e; }
    eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); sumE += e; bars++;
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  eq *= 1 - COST * prev;
  const last = Math.min(to, N - 3); const yrs = (H.ms[last] - H.ms[from]) / (365.25 * 864e5) + 1 / 6 / 365.25; const cagr = Math.pow(eq, 1 / yrs) - 1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(cagr / -mdd).toFixed(2), changes_per_year: +(changes / yrs).toFixed(1), avg_exposure_pct: +(100 * sumE / bars).toFixed(0) };
}
const span = (y0, y1) => E.span(H, y0, y1);
const periods = { main: span(2016, 2026), half1: span(2016, 2020), half2: span(2021, 2026) };
const rows = { 'Просте утримання': hold, 'Правило 200 днів': c4, '1 день: Donchian 20/10': c1, 'E3 (CSI Сигнал)': e3 };
for (const k of names) rows[k + ' > свого середнього за 200 днів'] = rules[k];
rows['MOM5 (п\'ять імпульсних правил)'] = mom5; rows['E8 (E3 і MOM5 навпіл)'] = e8;
const out = { meta: { h4: h4Path, bars: N, first: H.time[0], last: H.time[N - 1], cost: COST, plan: 'PREREGISTRATION_MOMENTUM_FAMILY.md' }, results: {}, per_year: {} };
for (const k of Object.keys(rows)) { out.results[k] = {}; for (const p of Object.keys(periods)) out.results[k][p] = stats(rows[k], periods[p][0], periods[p][1]); }
for (let y = 2016; y <= 2026; y++) { const s = span(y, y); out.per_year[y] = { hold: stats(hold, s[0], s[1]).total_pct, e3: stats(e3, s[0], s[1]).total_pct, mom5: stats(mom5, s[0], s[1]).total_pct, e8: stats(e8, s[0], s[1]).total_pct }; }
const R = out.results, g = (k, p) => R[k][p];
const E3 = 'E3 (CSI Сигнал)', MOM = 'MOM5 (п\'ять імпульсних правил)', E8 = 'E8 (E3 і MOM5 навпіл)';
out.engine_check = { e3_main: g(E3, 'main'), expected: { cagr_pct: 57.9, maxdd_pct: -40.6, changes_per_year: 77.3 }, ok: g(E3, 'main').cagr_pct === 57.9 && g(E3, 'main').maxdd_pct === -40.6 && Math.abs(g(E3, 'main').changes_per_year - 77.3) < 0.05 };
out.verdict = {
  A_family_on_unseen_2016_2020: { mom5_ratio: g(MOM, 'half1').ratio, hold_ratio: g('Просте утримання', 'half1').ratio, rule200_ratio: g('Правило 200 днів', 'half1').ratio, pass: g(MOM, 'half1').ratio > g('Просте утримання', 'half1').ratio && g(MOM, 'half1').ratio > g('Правило 200 днів', 'half1').ratio },
  B_improves_e3: { main: [g(E8, 'main').ratio, g(E3, 'main').ratio], half1: [g(E8, 'half1').ratio, g(E3, 'half1').ratio], half2: [g(E8, 'half2').ratio, g(E3, 'half2').ratio], changes_per_year: g(E8, 'main').changes_per_year,
    pass: g(E8, 'main').ratio > g(E3, 'main').ratio && g(E8, 'half1').ratio >= g(E3, 'half1').ratio && g(E8, 'half2').ratio >= g(E3, 'half2').ratio && g(E8, 'main').changes_per_year <= 120 },
};
// correlation of daily position changes is not needed for the verdict; position overlap for information
let same = 0, cnt = 0; for (let t = periods.main[0]; t <= periods.main[1]; t++) { cnt++; if ((e3[t] > 0.5) === (mom5[t] > 0.5)) same++; }
out.info = { e3_mom5_same_side_pct: +(100 * same / cnt).toFixed(0) };
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
for (const k of Object.keys(R)) console.log(k.padEnd(48), ['main', 'half1', 'half2'].map((p) => `${p} ${g(k, p).cagr_pct}%/${g(k, p).maxdd_pct}%/${g(k, p).ratio}/${g(k, p).changes_per_year}`).join(' | '));
console.log('engine check', JSON.stringify(out.engine_check.ok), '| verdict', JSON.stringify(out.verdict));
console.log('per year', JSON.stringify(out.per_year));
