// Trade statistics of the combined signal E3 ("CSI Сигнал") on the same data and engine as ensemble_backtest.js.
// Usage (from research/csi/tradingview): node analysis/e3_trade_stats.js exports/btcusd_bitstamp_4h_20261201.csv
// Descriptive only: no rule is chosen or changed here.
const E = require('./swing_backtest.js');
const H = E.loadCsv(process.argv[2], 1 / 6, false); const N = H.close.length; const COST = 0.0015;
const days = []; const dayOf = new Array(N);
for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
const toH4 = (p) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? p[k] : 0; });
const rules = { 'Donchian 1 день 20/10': toH4(E.donchian(D, 20, 10)), 'Supertrend 4 год 10/3': E.supertrend(H, 10, 3), 'Donchian 4 год 55/20': E.donchian(H, 55, 20) };
const e3 = H.time.map((_, i) => Object.values(rules).reduce((s, r) => s + r[i], 0) / 3);
const [from, to] = E.span(H, 2016, 2026);
const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const summ = (tr) => { const w = tr.filter((x) => x.r > 0), l = tr.filter((x) => x.r <= 0); const avg = (a) => (a.length ? a.reduce((s, x) => s + x.r, 0) / a.length : 0);
  return { trades: tr.length, win_pct: +(100 * w.length / tr.length).toFixed(0), avg_win_pct: +(100 * avg(w)).toFixed(1), avg_loss_pct: +(100 * avg(l)).toFixed(1), best_pct: +(100 * Math.max(...tr.map((x) => x.r))).toFixed(0), worst_pct: +(100 * Math.min(...tr.map((x) => x.r))).toFixed(0), median_days: +med(tr.map((x) => x.days)).toFixed(0) }; };
const out = {};
// one trade of a single rule: buy at the open after the entry signal, sell at the open after the exit signal, cost on both sides; r = price result of that trade
for (const [name, p] of Object.entries(rules)) {
  const tr = []; let inT = null;
  for (let t = from; t <= to && t + 2 < N; t++) { if (p[t] && !inT) inT = { i: t + 1 }; else if (!p[t] && inT) { tr.push({ r: H.open[t + 1] / H.open[inT.i] * (1 - COST) * (1 - COST) - 1, days: (t + 1 - inT.i) / 6 }); inT = null; } }
  out[name] = summ(tr);
}
// one episode of the combined signal: from the first buy (position above 0%) until the position is back at 0%; r = change of the whole account over the episode
{ const tr = []; let eq = 1, prev = 0, start = null, eq0 = 1, maxE = 0, sumE = 0, bars = 0, inBars = 0; const hist = { 33: 0, 67: 0, 100: 0 };
  for (let t = from; t <= to && t + 2 < N; t++) { const e = e3[t];
    if (Math.abs(e - prev) > 1e-12) { if (prev < 1e-12) { start = t; eq0 = eq; maxE = 0; } eq *= 1 - COST * Math.abs(e - prev); prev = e; if (e < 1e-12 && start !== null) { tr.push({ r: eq / eq0 - 1, days: (t - start) / 6, maxE }); start = null; } }
    eq *= 1 + e * (H.open[t + 2] / H.open[t + 1] - 1); if (e > maxE) maxE = e; sumE += e; bars++; if (e > 1e-12) { inBars++; hist[Math.round(e * 100)]++; } }
  out['E3: епізод від першої купівлі до повного виходу'] = Object.assign(summ(tr), { reached_100_pct: tr.filter((x) => x.maxE > 0.99).length, stayed_at_33_pct: tr.filter((x) => x.maxE < 0.34).length });
  out.exposure = { avg_pct_of_deposit: +(100 * sumE / bars).toFixed(0), time_in_market_pct: +(100 * inBars / bars).toFixed(0), share_of_time_at_33: +(100 * hist[33] / bars).toFixed(0), share_of_time_at_67: +(100 * hist[67] / bars).toFixed(0), share_of_time_at_100: +(100 * hist[100] / bars).toFixed(0), share_of_time_out: +(100 * (bars - inBars) / bars).toFixed(0) };
}
console.log(JSON.stringify(out, null, 1));
