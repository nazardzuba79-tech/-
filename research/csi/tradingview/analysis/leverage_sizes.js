// Descriptive table: the same signal and the same engine as in PREREGISTRATION_LEVERAGE.md, with smaller margins per step.
// Nothing is chosen or tuned here; it shows how the size of the margin changes the drawdown, the yearly results and the trade statistics.
// Usage (from research/csi/tradingview): node analysis/leverage_sizes.js exports/big analysis/results_leverage_sizes.json
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const P = require('../paper_leverage/paper_leverage.js');
const [dir, outPath] = process.argv.slice(2);
const H1 = 3600e3, DAY = 24 * H1;
const find = (re) => path.join(dir, fs.readdirSync(dir).find((x) => re.test(x)));
const rows = zlib.gunzipSync(fs.readFileSync(find(/^btcusdt_binance_perp_1h_.*\.csv\.gz$/))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
const F = new Map(fs.readFileSync(find(/^btcusdt_binance_perp_funding_.*\.csv$/), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; }));
const from = Date.parse('2019-12-01T00:00:00Z'), to = Date.parse('2026-11-30T00:00:00Z');
const out = { plan: 'PREREGISTRATION_LEVERAGE.md (descriptive addition: other margins per step)', data: 'Binance BTCUSDT perpetual 1h, real funding, 2019-12-01..2026-11-30', cost: 0.0015, rows: [] };
for (const [L, f] of [[5, 0.01], [5, 0.02], [5, 0.03], [5, 0.05], [5, 0.10], [10, 0.005], [10, 0.01], [10, 0.015], [10, 0.025], [10, 0.05]]) {
  const byYear = {}; let yStart = 1, curY = null, lastEq = 1, peak = 1, peakAt = from, longestUnder = 0;
  const r = P.run(rows, (ms) => F.get(ms) || 0, { L, f, cost: 0.0015, waitFresh: false, onBar: (ms, eq) => { const y = new Date(ms).getUTCFullYear(); if (curY === null) curY = y; if (y !== curY) { byYear[curY] = +((lastEq / yStart - 1) * 100).toFixed(1); yStart = lastEq; curY = y; } lastEq = eq; if (eq >= peak) { peak = eq; peakAt = ms; } else if ((ms - peakAt) / DAY > longestUnder) longestUnder = (ms - peakAt) / DAY; } }, from, to);
  byYear[curY] = +((lastEq / yStart - 1) * 100).toFixed(1);
  const closed = r.events.filter((e) => e.what !== 'entry'); const wins = closed.filter((e) => e.result_of_account > 0), losses = closed.filter((e) => e.result_of_account <= 0);
  const avg = (a) => (a.length ? a.reduce((s, e) => s + e.result_of_account, 0) / a.length * 100 : 0);
  let streak = 0, worstStreak = 0, streakLoss = 0, worstStreakLoss = 0; for (const e of closed) { if (e.result_of_account <= 0) { streak++; streakLoss += e.result_of_account * 100; if (streak > worstStreak) worstStreak = streak; if (streakLoss < worstStreakLoss) worstStreakLoss = streakLoss; } else { streak = 0; streakLoss = 0; } }
  out.rows.push({ leverage: L, margin_pct_per_step: f * 100, position_pct_per_step: L * f * 100, cagr_pct: r.cagr_pct, maxdd_pct: r.maxdd_pct, liquidations: r.liquidations, closed_steps: closed.length, win_pct: +(100 * wins.length / closed.length).toFixed(0), avg_win_pct_of_account: +avg(wins).toFixed(2), avg_loss_pct_of_account: +avg(losses).toFixed(2), best_pct: +(Math.max(...closed.map((e) => e.result_of_account)) * 100).toFixed(1), worst_pct: +(Math.min(...closed.map((e) => e.result_of_account)) * 100).toFixed(1), longest_losing_streak: worstStreak, worst_streak_loss_pct_sum: +worstStreakLoss.toFixed(1), longest_days_below_peak: Math.round(longestUnder), by_year: byYear });
}
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
for (const x of out.rows) console.log(`x${x.leverage} margin ${x.margin_pct_per_step}% (pos ${x.position_pct_per_step}%): ${x.cagr_pct}%/yr dd ${x.maxdd_pct}% liq ${x.liquidations} | steps ${x.closed_steps} win ${x.win_pct}% avgW ${x.avg_win_pct_of_account}% avgL ${x.avg_loss_pct_of_account}% best ${x.best_pct}% worst ${x.worst_pct}% | streak ${x.longest_losing_streak} (${x.worst_streak_loss_pct_sum}%) under ${x.longest_days_below_peak}d | ${JSON.stringify(x.by_year)}`);
