// R7. Turn of the month on BTC (PREREGISTRATION_RESEARCH_BATCH1.md, section R7).
// Long BTC from the daily close of the second-to-last calendar day of a month to the daily close
// of the 3rd day of the next month; flat otherwise. Test only on 09.2021 - 11.2026 (Bitstamp).
// Pass: mean window result after 0.30% costs > 0 AND it exceeds the mean of randomly placed
// 5-day windows on the same data with p < 0.05.
// Node built-ins only. Run: node R7.js
'use strict';
const fs = require('fs');
const path = require('path');

const CSV = path.join(__dirname, '..', '..', 'exports', 'btcusd_bitstamp_4h_20261201.csv');
const OUT = path.join(__dirname, 'results_R7.json');
const COST = 0.003;              // 0.30% per window (entry + exit), subtracted from the window return
const RAND_LEN = 5;              // random windows: 5 daily returns (close d -> close d+5)
const B = 200000;                // Monte Carlo draws
const SEED = 20261202;

// ---------- data: UTC days from 4h bars (same construction as ensemble_backtest.js) ----------
const lines = fs.readFileSync(CSV, 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const H = { time: lines.map((r) => r[0]), close: lines.map((r) => +r[4]) };
const days = [];
for (let i = 0; i < H.time.length; i++) {
  const d = H.time[i].slice(0, 10), hh = H.time[i].slice(11, 16);
  if (!days.length || days[days.length - 1].d !== d) days.push({ d, close: H.close[i], bars: 0, has20: false });
  const x = days[days.length - 1]; x.close = H.close[i]; x.bars++; if (hh === '20:00') x.has20 = true;
}
// a day is complete only once its 20:00 bar has closed; drop an incomplete last day (2026-12-01)
while (days.length && !days[days.length - 1].has20) days.pop();
const dayIdx = new Map(days.map((x, i) => [x.d, i]));
const iso = (y, m, dd) => new Date(Date.UTC(y, m - 1, dd)).toISOString().slice(0, 10);
const lastDom = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

// data quality inside the test period
const inRange = (d, a, b) => d >= a && d <= b;
const TEST_A = '2021-09-01', TEST_B = '2026-11-30';
const gaps = []; // calendar days missing, or days without full 6 bars
{
  let prev = null;
  for (const x of days) {
    if (prev && inRange(x.d, '2021-08-01', TEST_B)) {
      const exp = new Date(Date.parse(prev + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
      if (exp !== x.d) gaps.push({ type: 'missing_day_before', d: x.d });
    }
    if (inRange(x.d, '2021-08-01', TEST_B) && x.bars !== 6) gaps.push({ type: 'bars_' + x.bars, d: x.d });
    prev = x.d;
  }
}

// ---------- turn-of-month windows ----------
// window for month (y,m): entry at close of day lastDom-1 of (y,m); exit at close of day 3 of next month.
// Only windows whose whole holding period lies in [periodStart, periodEnd] are used.
function tomWindows(periodStartDay, periodEndDay) {
  const res = [];
  const y0 = +periodStartDay.slice(0, 4) - 1, y1 = +periodEndDay.slice(0, 4) + 1;
  for (let y = y0; y <= y1; y++) for (let m = 1; m <= 12; m++) {
    const entryDay = iso(y, m, lastDom(y, m) - 1);
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    const exitDay = iso(ny, nm, 3);
    const firstHeld = iso(y, m, lastDom(y, m)); // first day whose return is held
    if (firstHeld < periodStartDay || exitDay > periodEndDay) continue;
    const a = dayIdx.get(entryDay), b = dayIdx.get(exitDay);
    if (a === undefined || b === undefined) { res.push({ month: `${y}-${String(m).padStart(2, '0')}`, missing: true, entryDay, exitDay }); continue; }
    const gross = days[b].close / days[a].close - 1;
    res.push({ month: `${y}-${String(m).padStart(2, '0')}`, entryDay, exitDay, nDays: b - a, entry: days[a].close, exit: days[b].close, gross, net: gross - COST });
  }
  return res;
}

// ---------- helpers ----------
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
const pct = (v, k = 3) => +(v * 100).toFixed(k);
// Student t upper-tail p (one-sided) via regularized incomplete beta
function betacf(a, b, x) { let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d; for (let m = 1; m <= 300; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; } return h; }
function lgamma(x) { const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]; let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015; for (const c of g) s += c / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
function ibeta(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
const tUpperP = (t, df) => { const x = df / (df + t * t); const p2 = ibeta(df / 2, 0.5, x); return t > 0 ? p2 / 2 : 1 - p2 / 2; };
// deterministic RNG (mulberry32)
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// equity of the strategy (flat outside windows; non-overlapping windows), compounding net results
function equityStats(ws, aDay, bDay) {
  let eq = 1, peak = 1, mdd = 0;
  for (const w of ws) { eq *= 1 + w.net; peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); }
  // intra-window drawdown is ignored here; we also compute a daily-marked version below
  const years = (Date.parse(bDay) - Date.parse(aDay) + 86400000) / (365.25 * 86400000);
  return { final: eq, cagr: eq ** (1 / years) - 1, mddWindowEnd: mdd, years };
}
function dailyMarked(ws, aDay, bDay) {
  // mark-to-market on daily closes; costs 0.15% at entry close and 0.15% at exit close
  const a = dayIdx.get(aDay), b = dayIdx.get(bDay);
  const inPos = new Array(days.length).fill(false), entryAt = new Set(), exitAt = new Set();
  for (const w of ws) { const i = dayIdx.get(w.entryDay), j = dayIdx.get(w.exitDay); for (let k = i + 1; k <= j; k++) inPos[k] = true; entryAt.add(i); exitAt.add(j); }
  let eq = 1, peak = 1, mdd = 0, exposure = 0, n = 0;
  for (let k = a; k <= b; k++) {
    if (k > 0 && inPos[k]) { eq *= days[k].close / days[k - 1].close; exposure++; }
    if (entryAt.has(k)) eq *= 1 - COST / 2;
    if (exitAt.has(k)) eq *= 1 - COST / 2;
    peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); n++;
  }
  const years = n / 365.25;
  return { final: eq, cagr_pct: pct(eq ** (1 / years) - 1, 2), maxdd_pct: pct(mdd, 2), exposure_pct: pct(exposure / n, 1), days: n };
}
function holdStats(aDay, bDay) {
  const a = dayIdx.get(aDay), b = dayIdx.get(bDay); let peak = days[a].close, mdd = 0;
  for (let k = a; k <= b; k++) { peak = Math.max(peak, days[k].close); mdd = Math.min(mdd, days[k].close / peak - 1); }
  const n = b - a, years = n / 365.25, f = days[b].close / days[a].close;
  return { final: f, cagr_pct: pct(f ** (1 / years) - 1, 2), maxdd_pct: pct(mdd, 2) };
}

function analyse(label, periodStartDay, periodEndDay, withMC) {
  const ws = tomWindows(periodStartDay, periodEndDay);
  const missing = ws.filter((w) => w.missing); const ok = ws.filter((w) => !w.missing);
  const net = ok.map((w) => w.net), gross = ok.map((w) => w.gross);
  // random 5-day windows on the same data: entry at close of day d, exit at close of d+5, whole
  // holding period inside [periodStartDay, periodEndDay] -> entry index from (start-1) to (end-5)
  const a0 = dayIdx.get(periodStartDay) - 1, aEnd = dayIdx.get(periodEndDay) - RAND_LEN;
  const randGross = []; for (let i = a0; i <= aEnd; i++) randGross.push(days[i + RAND_LEN].close / days[i].close - 1);
  const r = {
    label, period: [periodStartDay, periodEndDay], windows: ok.length, windows_missing_data: missing.map((w) => w.month),
    tom_gross_mean_pct: pct(mean(gross)), tom_net_mean_pct: pct(mean(net)), tom_net_median_pct: pct(median(net)),
    tom_net_sd_pct: pct(sd(net)), tom_net_hit_rate_pct: pct(net.filter((v) => v > 0).length / net.length, 1),
    tom_net_t: +(mean(net) / (sd(net) / Math.sqrt(net.length))).toFixed(3),
    tom_net_t_p_one_sided_gt0: +tUpperP(mean(net) / (sd(net) / Math.sqrt(net.length)), net.length - 1).toFixed(4),
    tom_holding_days: [...new Set(ok.map((w) => w.nDays))],
    random5_all_starts: randGross.length, random5_gross_mean_pct: pct(mean(randGross)), random5_gross_median_pct: pct(median(randGross)),
    random5_net_mean_pct: pct(mean(randGross) - COST),
    strategy_daily_marked: dailyMarked(ok, days[dayIdx.get(periodStartDay) - 1].d, periodEndDay),
    buy_and_hold: holdStats(days[dayIdx.get(periodStartDay) - 1].d, periodEndDay),
  };
  if (withMC) {
    // Monte Carlo: B sets of N random 5-day windows (start uniform over all allowed starts, with replacement).
    // Decision reading: TOM mean AFTER 0.30% costs vs random windows WITHOUT costs (stricter of the two readings).
    const N = ok.length, R = randGross.length, u = rng(SEED);
    const obsNet = mean(net), obsGross = mean(gross);
    let geNet = 0, geGrossVsGross = 0; const means = new Float64Array(B);
    for (let b = 0; b < B; b++) { let s = 0; for (let k = 0; k < N; k++) s += randGross[Math.floor(u() * R)]; const m = s / N; means[b] = m; if (m >= obsNet) geNet++; if (m >= obsGross) geGrossVsGross++; }
    const sorted = Array.from(means).sort((x, y) => x - y);
    r.monte_carlo = {
      draws: B, seed: SEED, windows_per_draw: N,
      random_set_mean_pct_quantiles: { p5: pct(sorted[Math.floor(0.05 * B)]), p50: pct(sorted[Math.floor(0.5 * B)]), p95: pct(sorted[Math.floor(0.95 * B)]), p99: pct(sorted[Math.floor(0.99 * B)]) },
      p_decision_tomNet_vs_randomGross: +((geNet + 1) / (B + 1)).toFixed(5),
      p_info_tomNet_vs_randomNet_equivalent_tomGross_vs_randomGross: +((geGrossVsGross + 1) / (B + 1)).toFixed(5),
    };
    // info only: same Monte Carlo with 4-day random windows (equal length to the TOM window)
    const r4 = []; for (let i = a0; i <= dayIdx.get(periodEndDay) - 4; i++) r4.push(days[i + 4].close / days[i].close - 1);
    const u4 = rng(SEED + 1); let ge4 = 0;
    for (let b = 0; b < B; b++) { let s = 0; for (let k = 0; k < N; k++) s += r4[Math.floor(u4() * r4.length)]; if (s / N >= obsNet) ge4++; }
    r.info_only_random4 = { random4_gross_mean_pct: pct(mean(r4)), p_tomNet_vs_random4Gross: +((ge4 + 1) / (B + 1)).toFixed(5) };
    r.by_year = {};
    for (const w of ok) { const y = w.exitDay.slice(0, 4); (r.by_year[y] = r.by_year[y] || []).push(w.net); }
    for (const y of Object.keys(r.by_year)) { const v = r.by_year[y]; r.by_year[y] = { n: v.length, net_mean_pct: pct(mean(v)), net_sum_pct: pct(v.reduce((s, x) => s + x, 0)), hit_pct: pct(v.filter((x) => x > 0).length / v.length, 1) }; }
    r.windows_detail = ok.map((w) => ({ month: w.month, entry_close_of: w.entryDay, exit_close_of: w.exitDay, gross_pct: pct(w.gross), net_pct: pct(w.net) }));
    const sn = [...net].sort((x, y) => x - y); r.worst3_net_pct = sn.slice(0, 3).map((v) => pct(v)); r.best3_net_pct = sn.slice(-3).map((v) => pct(v));
  }
  return r;
}

const test = analyse('TEST 09.2021-11.2026 (decision)', TEST_A, TEST_B, true);
// reference only (not for the decision): earlier "article period" years on the same Bitstamp data
const ref = analyse('REFERENCE 2014-01 - 08.2021 (article period, not for decision)', '2014-01-01', '2021-08-31', true);
delete ref.windows_detail;

const c1 = test.tom_net_mean_pct > 0;
const c2 = test.tom_net_mean_pct > test.random5_gross_mean_pct && test.monte_carlo.p_decision_tomNet_vs_randomGross < 0.05;
const out = {
  test: 'R7 turn of the month on BTC',
  plan: 'research/csi/tradingview/PREREGISTRATION_RESEARCH_BATCH1.md, section R7',
  data: { file: 'exports/btcusd_bitstamp_4h_20261201.csv', first_day: days[0].d, last_complete_day: days[days.length - 1].d, data_quality_issues_since_2021_08: gaps },
  readings: {
    daily_close: 'close of the 20:00 UTC 4h bar (UTC day, as in ensemble_backtest.js); incomplete last day 2026-12-01 dropped',
    window: 'entry at close of day (last day of month - 1), exit at close of day 3 of next month: 4 daily returns held (last day, 1st, 2nd, 3rd)',
    costs: '0.30% subtracted from each window gross return (0.15% entry + 0.15% exit)',
    windows_used: 'only windows whose whole holding period lies inside 2021-09-01 .. 2026-11-30: first = Sep 2021 (entry close 2021-09-29), last = Oct 2026 (exit close 2026-11-03); Aug->Sep 2021 (starts in Aug) and Nov->Dec 2026 (data ends) excluded',
    random_windows: '5 daily returns (close d -> close d+5) as the plan literally says, entry at any daily close such that the holding period is inside the test period; TOM days not excluded; drawn with replacement',
    comparison: 'TOM mean AFTER 0.30% costs vs random windows WITHOUT costs (the stricter reading); p = one-sided Monte Carlo share of random sets (same N as TOM windows) whose mean >= TOM net mean, B=' + B,
    positivity: 'condition 1 = point estimate of TOM net mean > 0 (no separate significance required by the plan)',
  },
  decision: { tom_net_mean_positive: c1, beats_random5_p_lt_0_05: c2, passed: c1 && c2 },
  result_test: test,
  reference_article_period: ref,
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify({ decision: out.decision, test: { ...test, windows_detail: undefined } , ref }, null, 1));
