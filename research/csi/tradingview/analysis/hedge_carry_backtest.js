// Stage 1 of the deeper research (PREREGISTRATION_HEDGE_CARRY.md): short as a hedge, funding carry, volatility sizing.
// Usage: node hedge_carry_backtest.js <dir with *_binance_spot_1h_*, *_binance_perp_1h_*, *_perp_funding_*> <bitstamp_4h.csv> <out.json>
// Spot leg and signal on Binance spot bars; hedge leg on the Binance perpetual with its real funding history.
// Decision at the close of 4h bar t, held from open t+1 to open t+2. Shares are treated as constant between decisions.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const E = require('./swing_backtest.js');
const [dir, bitstampPath, outPath] = process.argv.slice(2);
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1, PER_YEAR = 2190;
const ASSETS = ['btcusdt', 'ethusdt', 'solusdt'];
const find = (re) => { const f = fs.readdirSync(dir).find((x) => re.test(x)); if (!f) throw new Error('no file ' + re); return path.join(dir, f); };
function loadGz(f) { const L = zlib.gunzipSync(fs.readFileSync(f)).toString().trim().split('\n').slice(1); return L.map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; }); }
function agg4(rows) { const o = []; let cur = -1; for (const r of rows) { const b = Math.floor(r[0] / H4) * H4; if (b !== cur) { cur = b; o.push([b, r[1], r[2], r[3], r[4]]); } else { const k = o[o.length - 1]; if (r[2] > k[2]) k[2] = r[2]; if (r[3] < k[3]) k[3] = r[3]; k[4] = r[4]; } } return o; }
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
// E3 exposure (0..1) on 4h bars given as {time, high, low, close}
function e3of(H) { const N = H.time.length, days = [], dayOf = new Array(N); for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; } const dPos = E.donchian({ high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) }, 20, 10); const c1 = H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; }); const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20); return c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3); }
// generic account: step(t) returns {ret, traded} for the holding interval t+1 -> t+2
function account(ms, from, to, stepFn, cost, initialCost) {
  let eq = 1 - (initialCost || 0), peak = 1, mdd = 0, turnover = 0, changes = 0, first = -1, last = -1; const rets = []; const byYear = {};
  for (let t = 0; t + 2 < ms.length; t++) { if (ms[t] < from) continue; if (ms[t] > to) break; if (first < 0) first = t; last = t; const s = stepFn(t); let r = (1 - cost * s.traded) * (1 + s.ret) - 1; if (s.traded > 1e-12) { turnover += s.traded; changes++; } eq *= 1 + r; rets.push(r); const y = new Date(ms[t + 1]).getUTCFullYear(); byYear[y] = (byYear[y] || 1) * (1 + r); if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
  const yrs = (ms[last] - ms[first]) / (365.25 * DAY), cagr = Math.pow(eq, 1 / yrs) - 1; const mean = rets.reduce((a, b) => a + b, 0) / rets.length; const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / rets.length); const dn = Math.sqrt(rets.reduce((a, b) => a + (b < 0 ? b * b : 0), 0) / rets.length);
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(mdd < 0 ? cagr / -mdd : 0).toFixed(2), sharpe: +(sd > 0 ? mean / sd * Math.sqrt(PER_YEAR) : 0).toFixed(2), sortino: +(dn > 0 ? mean / dn * Math.sqrt(PER_YEAR) : 0).toFixed(2), changes_per_year: +(changes / yrs).toFixed(0), turnover_per_year: +(turnover / yrs).toFixed(1), series: process.env.DUMP_SERIES ? rets.map((r, i) => [ms[first + i + 1], +r.toFixed(8)]) : undefined, by_year_pct: Object.fromEntries(Object.entries(byYear).map(([y, v]) => [y, +((v - 1) * 100).toFixed(1)])) };
}
const three = (ms, from, to, mk, cost, init) => { const mid = from + Math.floor((to - from) / 2); return { main: account(ms, from, to, mk(), cost, init), half1: account(ms, from, mid, mk(), cost, init), half2: account(ms, mid + 1, to, mk(), cost, init) }; };

const out = { plan: 'PREREGISTRATION_HEDGE_CARRY.md', cost: 0.0015, assets: {}, verdict: {} };
for (const a of ASSETS) {
  const S = agg4(loadGz(find(new RegExp('^' + a + '_binance_spot_1h_.*\\.csv\\.gz$')))), Pp = agg4(loadGz(find(new RegExp('^' + a + '_binance_perp_1h_.*\\.csv\\.gz$'))));
  const F = fs.readFileSync(find(new RegExp('^' + a + '_binance_perp_funding_.*\\.csv$')), 'utf8').trim().split('\n').slice(1).map((l) => l.split(',').map(Number));
  const pm = new Map(Pp.map((r) => [r[0], r]));
  // signal on the full spot history
  const Hs = { time: S.map((r) => iso(r[0])), high: S.map((r) => r[2]), low: S.map((r) => r[3]), close: S.map((r) => r[4]) }; const eAll = e3of(Hs);
  // aligned bars: both spot and perp exist
  const idx = []; for (let i = 0; i < S.length; i++) if (pm.has(S[i][0])) idx.push(i);
  const ms = idx.map((i) => S[i][0]), so = idx.map((i) => S[i][1]), po = idx.map((i) => pm.get(S[i][0])[1]), e = idx.map((i) => eAll[i]);
  const from = Pp[0][0] + 210 * DAY, to = ms[ms.length - 1];
  // funding inside (ms[t+1], ms[t+2]] and trailing mean of the last 21 rates known at the close of bar t
  const fIn = new Array(ms.length).fill(0), fAvg = new Array(ms.length).fill(null); { let fi = 0; for (let t = 0; t + 2 < ms.length; t++) { while (fi < F.length && F[fi][0] <= ms[t + 1]) fi++; let k = fi, s = 0; while (k < F.length && F[k][0] <= ms[t + 2]) { s += F[k][1]; k++; } fIn[t] = s; } let j = 0; for (let t = 0; t < ms.length; t++) { const close = ms[t] + H4; while (j < F.length && F[j][0] <= close) j++; if (j >= 21) { let s = 0; for (let k = j - 21; k < j; k++) s += F[k][1]; fAvg[t] = s / 21; } } }
  const rs = (t) => so[t + 2] / so[t + 1] - 1, rp = (t) => po[t + 2] / po[t + 1] - 1;
  const mkS0 = () => () => ((t) => ({ ret: rs(t), traded: 0 }));
  const mkS1 = () => { let prev = 0; return (t) => { const tr = Math.abs(e[t] - prev); prev = e[t]; return { ret: e[t] * rs(t), traded: tr }; }; };
  const mkK1 = () => { let prev = 0; return (t) => { const h = 1 - e[t]; const tr = Math.abs(h - prev); prev = h; return { ret: rs(t) - h * rp(t) + h * fIn[t], traded: tr }; }; };
  const mkK2 = () => (t) => ({ ret: rs(t) - rp(t) + fIn[t], traded: 0 });
  const mkK3 = () => { let prev = 0; return (t) => { const on = fAvg[t] !== null && fAvg[t] > 0 ? 1 : 0; const tr = 2 * Math.abs(on - prev); prev = on; return { ret: on ? rs(t) - rp(t) + fIn[t] : 0, traded: tr }; }; };
  const R = { S0: three(ms, from, to, mkS0(), 0, 0.0015), S1: three(ms, from, to, mkS1, 0.0015, 0), K1: three(ms, from, to, mkK1, 0.0015, 0.0015), K1_cost05: three(ms, from, to, mkK1, 0.0005, 0.0015), K2: three(ms, from, to, mkK2, 0, 0.003), K3: three(ms, from, to, mkK3, 0.0015, 0) };
  // optional dump for stage 7 (returns per 4h holding interval of the BTC sleeves); does not change any result
  if (process.env.DUMP_SERIES) { if (a === 'btcusdt') fs.writeFileSync(process.env.DUMP_SERIES, JSON.stringify({ note: 'pairs [ms of the start of the holding interval, return of the interval after costs]; BTC, whole evaluation period', S0: R.S0.main.series, S1: R.S1.main.series, K1: R.K1.main.series, K2: R.K2.main.series }) + '\n'); for (const k of Object.keys(R)) for (const p of Object.keys(R[k])) delete R[k][p].series; }
  let fsum = 0, n = 0, neg = 0; const fy = {}; for (const [m, r] of F) { if (m < from) continue; fsum += r; n++; if (r < 0) neg++; const y = new Date(m).getUTCFullYear(); fy[y] = (fy[y] || 0) + r; }
  out.assets[a] = { eval_from: iso(from), eval_to: iso(to), bars: ms.length, results: R, funding: { sum_pct: +(fsum * 100).toFixed(1), per_year_pct: Object.fromEntries(Object.entries(fy).map(([y, v]) => [y, +(v * 100).toFixed(1)])), share_negative_pct: +(100 * neg / n).toFixed(0) }, basis_now_pct: +((po[po.length - 1] / so[so.length - 1] - 1) * 100).toFixed(3) };
}
{ const b = out.assets.btcusdt.results; const better = (x) => out.assets[x].results.K1.main.cagr_pct > out.assets[x].results.S1.main.cagr_pct;
  const k1 = { cagr_higher_main: b.K1.main.cagr_pct > b.S1.main.cagr_pct, cagr_higher_both_halves: b.K1.half1.cagr_pct > b.S1.half1.cagr_pct && b.K1.half2.cagr_pct > b.S1.half2.cagr_pct, drawdown_not_worse_by_2pp: ['main', 'half1', 'half2'].every((p) => b.K1[p].maxdd_pct >= b.S1[p].maxdd_pct - 2), repeats: better('ethusdt') || better('solusdt') }; k1.passed = Object.values(k1).every(Boolean);
  const k2ok = (x) => { const r = out.assets[x].results.K2; return r.half1.total_pct > 0 && r.half2.total_pct > 0 && r.main.maxdd_pct > -10; }; const k2 = { btc: k2ok('btcusdt'), repeats: k2ok('ethusdt') || k2ok('solusdt') }; k2.passed = k2.btc && k2.repeats;
  const k3 = { ratio_better_main: b.K3.main.ratio > b.K2.main.ratio, ratio_better_both_halves: b.K3.half1.ratio > b.K2.half1.ratio && b.K3.half2.ratio > b.K2.half2.ratio }; k3.passed = Object.values(k3).every(Boolean);
  out.verdict = { K1: k1, K2: k2, K3: k3 }; }
// ---------- part V: volatility sizing of E3 on the tested Bitstamp data ----------
{ const H = E.loadCsv(bitstampPath, 1 / 6, false); const e = e3of(H); const N = H.close.length; const lr = H.close.map((c, i) => (i ? Math.log(c / H.close[i - 1]) : 0)); const vol = new Array(N).fill(null); let s = 0, s2 = 0; for (let i = 1; i < N; i++) { s += lr[i]; s2 += lr[i] * lr[i]; if (i > 180) { s -= lr[i - 180]; s2 -= lr[i - 180] * lr[i - 180]; } if (i >= 180) { const m = s / 180; vol[i] = Math.sqrt(Math.max(0, s2 / 180 - m * m)) * Math.sqrt(PER_YEAR); } }
  const mkE = () => { let prev = 0; return (t) => { const tr = Math.abs(e[t] - prev); prev = e[t]; return { ret: e[t] * (H.open[t + 2] / H.open[t + 1] - 1), traded: tr }; }; };
  const mkV = () => { let pos = 0; return (t) => { const target = vol[t] ? e[t] * Math.min(1, 0.5 / vol[t]) : e[t]; let tr = 0; if (Math.abs(target - pos) >= 0.1 - 1e-12) { tr = Math.abs(target - pos); pos = target; } return { ret: pos * (H.open[t + 2] / H.open[t + 1] - 1), traded: tr }; }; };
  const from = Date.parse('2016-01-01T00:00:00Z'), to = H.ms[N - 1]; const mid = Date.parse('2021-01-01T00:00:00Z') - 1;
  const run = (mk) => ({ main: account(H.ms, from, to, mk(), 0.0015, 0), half1: account(H.ms, from, mid, mk(), 0.0015, 0), half2: account(H.ms, mid + 1, to, mk(), 0.0015, 0) });
  const R = { E3: run(mkE), V1: run(mkV) }; const v = { drawdown_smaller: R.V1.main.maxdd_pct > R.E3.main.maxdd_pct, ratio_better_main: R.V1.main.ratio > R.E3.main.ratio, ratio_better_both_halves: R.V1.half1.ratio > R.E3.half1.ratio && R.V1.half2.ratio > R.E3.half2.ratio }; v.passed = Object.values(v).every(Boolean);
  out.vol_sizing = { data: bitstampPath, results: R, vol_now: vol[N - 1] && +vol[N - 1].toFixed(2), vol_median: (() => { const a = vol.filter((x) => x !== null).sort((x, y) => x - y); return +a[Math.floor(a.length / 2)].toFixed(2); })() }; out.verdict.V1 = v; }
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const row = (n, r) => '  ' + n.padEnd(9) + ['main', 'half1', 'half2'].map((p) => (r[p].cagr_pct + '%').padStart(8) + (r[p].maxdd_pct + '%').padStart(8) + String(r[p].ratio).padStart(7)).join(' |') + '  sharpe ' + r.main.sharpe + ' chg/yr ' + r.main.changes_per_year;
for (const a of ASSETS) { const A = out.assets[a]; console.log('== ' + a, A.eval_from.slice(0, 10), '..', A.eval_to.slice(0, 10), '| funding sum', A.funding.sum_pct + '%', 'negative', A.funding.share_negative_pct + '% of payments', JSON.stringify(A.funding.per_year_pct)); for (const k of Object.keys(A.results)) console.log(row(k, A.results[k])); console.log('   K1 by year', JSON.stringify(A.results.K1.main.by_year_pct), '| S1', JSON.stringify(A.results.S1.main.by_year_pct)); console.log('   K2 by year', JSON.stringify(A.results.K2.main.by_year_pct)); }
console.log('== vol sizing (Bitstamp 2016-2026), vol now', out.vol_sizing.vol_now, 'median', out.vol_sizing.vol_median); for (const k of ['E3', 'V1']) console.log(row(k, out.vol_sizing.results[k]));
console.log('verdict', JSON.stringify(out.verdict));
