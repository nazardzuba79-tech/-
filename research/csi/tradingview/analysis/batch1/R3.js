// R3 (PREREGISTRATION_RESEARCH_BATCH1.md): short every new Binance USDT spot listing on the perpetual for 7 days.
// Data: spot daily bars (exports/big/binance_spot_usdt_all_1d_20261130.json.gz, incl. delisted pairs) + perpetual windows
// downloaded by analysis/batch1/R3_fetch.js into exports/big/batch1/R3/ (1h klines, real funding, first daily bar of each perpetual).
// Usage (from research/csi/tradingview): node analysis/batch1/R3_fetch.js && node analysis/batch1/R3.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('./R3_common.js');
const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'exports', 'big', 'batch1', 'R3');
const DAY = C.DAY, H1 = 36e5, COST = 0.0015;
const HOLDOUT_FROM = Date.parse('2024-01-01T00:00:00Z'), HOLDOUT_TO = Date.parse('2026-12-01T00:00:00Z');
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';

const U = JSON.parse(fs.readFileSync(path.join(DIR, 'universe_lists.json'), 'utf8'));
const info = JSON.parse(fs.readFileSync(path.join(DIR, 'fapi_exchangeInfo.json'), 'utf8'));
const first = JSON.parse(fs.readFileSync(path.join(DIR, 'perp_first_bar.json'), 'utf8'));
const spot = C.loadSpot(ROOT);
const universe = C.perpUniverse(U, info);

// spot survivorship check: USDT pairs that have a data.binance.vision archive but are absent from the spot file
const visionSpot = new Set([...U.spot_monthly, ...U.spot_daily].filter((s) => s.endsWith('USDT')));
const missingSpot = [...visionSpot].filter((s) => !spot[s]);

const events = C.buildEvents(spot, universe, first);
// BTCUSDT perpetual, for a same-window reference short (not part of the decision)
const btc = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'exports', 'big', 'btcusdt_binance_perp_1h_20261130.csv.gz'))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
const btcIdx = new Map(btc.map((r, i) => [r[0], i]));
const btcF = fs.readFileSync(path.join(ROOT, 'exports', 'big', 'btcusdt_binance_perp_funding_20261130.csv'), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; });

function shortResult(kl, funding, entryT, exitT) {
  // kl: [ms, open, high, low, close, quoteVol] 1h; entry at the close of the day ending at entryT, exit at the close of the day ending at exitT
  const lastBefore = (t) => { let r = null; for (const k of kl) { if (k[0] < t) r = k; else break; } return r; };
  const eBar = lastBefore(entryT); if (!eBar || eBar[0] < entryT - DAY) return { error: 'no bar on the entry day' };
  const E = eBar[4]; const xBar = lastBefore(exitT); const X = xBar[4];
  const exitStale = xBar[0] < exitT - H1; // perpetual stopped trading before the planned exit (last close used)
  const entryStale = eBar[0] < entryT - H1;
  const price = (p) => p / E - 1;
  let maxHigh = -Infinity, minLow = Infinity; for (const k of kl) if (k[0] >= entryT && k[0] < exitT) { if (k[2] > maxHigh) maxHigh = k[2]; if (k[3] < minLow) minLow = k[3]; }
  // funding: settlements in (entry, exit]; the short receives rate * notional at that moment (notional = qty * price at that hour)
  let fund = 0, nF = 0; const byT = new Map(kl.map((k) => [k[0], k]));
  for (const [t, rate] of funding) { const tr = Math.round(t / H1) * H1; if (tr <= entryT || tr > exitT) continue; const k = byT.get(tr); const p = k ? k[1] : (lastBefore(tr) || eBar)[4]; fund += rate * p / E; nF++; }
  const priceRet = 1 - X / E; const costs = COST * (1 + X / E);
  return { entry: E, exit: X, price_pct: priceRet * 100, funding_pct: fund * 100, costs_pct: costs * 100, result_pct: (priceRet - costs + fund) * 100, n_funding: nF, max_up_pct: price(maxHigh) * 100, max_down_pct: price(minLow) * 100, close_move_pct: price(X) * 100, exit_stale: exitStale, entry_stale: entryStale };
}
function btcShort(entryT, exitT) {
  const i = btcIdx.get(entryT), j = btcIdx.get(exitT); if (i === undefined || j === undefined) return null;
  const E = btc[i][1], X = btc[j][1]; let f = 0; for (const [t, r] of btcF) if (t > entryT && t <= exitT) { const k = btcIdx.get(t); f += r * (k !== undefined ? btc[k][1] : E) / E; }
  return (1 - X / E - COST * (1 + X / E) + f) * 100;
}
function quant(sorted, q) { if (!sorted.length) return null; const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h); return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo); }
const r2 = (x) => (x == null || !isFinite(x) ? x : +x.toFixed(2));
function stats(list, key = 'result_pct') {
  const v = list.map((e) => e.r[key]).sort((a, b) => a - b); const n = v.length; if (!n) return { n: 0 };
  const mean = v.reduce((s, x) => s + x, 0) / n; const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  const tail = (q) => { const k = Math.max(1, Math.ceil(n * q)); const w = v.slice(0, k); return { count: k, mean: r2(w.reduce((s, x) => s + x, 0) / k), quantile: r2(quant(v, q)) }; };
  return { n, mean: r2(mean), median: r2(quant(v, 0.5)), t_stat: r2(mean / (sd / Math.sqrt(n))), sd: r2(sd), share_positive_pct: r2(100 * v.filter((x) => x > 0).length / n), worst_5pct: tail(0.05), worst_1pct: tail(0.01), min: r2(v[0]), max: r2(v[n - 1]) };
}
function block(list) {
  const s = stats(list);
  if (!s.n) return s;
  s.components_mean_pct = { price: r2(stats(list, 'price_pct').mean), funding: r2(stats(list, 'funding_pct').mean), costs: r2(-stats(list, 'costs_pct').mean) };
  s.median_funding_pct = stats(list, 'funding_pct').median;
  s.jump_over_50pct_intrawindow_high_share_pct = r2(100 * list.filter((e) => e.r.max_up_pct > 50).length / s.n);
  s.jump_over_50pct_at_exit_close_share_pct = r2(100 * list.filter((e) => e.r.close_move_pct > 50).length / s.n);
  s.intrawindow_high_100pct_or_more_count = list.filter((e) => e.r.max_up_pct >= 100).length; // where a 1x isolated short would have been liquidated
  const b = list.map((e) => e.btc).filter((x) => x != null); s.btc_short_same_windows = { n: b.length, mean: r2(b.reduce((a, x) => a + x, 0) / b.length), median: r2(quant([...b].sort((x, y) => x - y), 0.5)) };
  const by = {}; for (const e of list) (by[e.eventDay.slice(0, 4)] ||= []).push(e);
  s.by_year = Object.fromEntries(Object.entries(by).map(([y, l]) => { const t = stats(l); return [y, { n: t.n, mean: t.mean, median: t.median, share_positive_pct: t.share_positive_pct, jump50_share_pct: r2(100 * l.filter((e) => e.r.max_up_pct > 50).length / t.n), btc_short_mean: r2(l.reduce((a, e) => a + (e.btc ?? 0), 0) / l.length) }]; }));
  const worst = [...list].sort((a, b) => a.r.result_pct - b.r.result_pct);
  s.worst_events = worst.slice(0, Math.max(1, Math.ceil(s.n * 0.05))).map((e) => `${e.perp} ${e.entryDay} ${r2(e.r.result_pct)}% (high +${r2(e.r.max_up_pct)}%)`);
  s.best_events = worst.slice(-5).reverse().map((e) => `${e.perp} ${e.entryDay} ${r2(e.r.result_pct)}%`);
  return s;
}

const done = [], problems = [];
for (const e of events) {
  if (e.skip) continue;
  const f = path.join(DIR, 'perp', `${e.perp}_${e.entryDay}.json`);
  if (!fs.existsSync(f)) { e.skip = 'window data missing'; problems.push(e.perp + ' ' + e.entryDay + ' no window file'); continue; }
  const w = JSON.parse(fs.readFileSync(f, 'utf8'));
  const r = shortResult(w.kl, w.funding, e.entryTime, e.exitTime);
  if (r.error) { e.skip = r.error; problems.push(e.perp + ' ' + e.entryDay + ' ' + r.error); continue; }
  if (!w.funding.length) problems.push(e.perp + ' ' + e.entryDay + ' no funding records in window');
  if (r.exit_stale) problems.push(e.perp + ' ' + e.entryDay + ' perpetual stopped before the exit; last close used');
  // diagnostic only: a 1x ISOLATED short (margin = notional, maintenance 0.5%) is liquidated when price reaches 2/(1+0.005) of entry; loss = whole margin + entry fee
  r.iso1x_pct = r.max_up_pct >= (2 / 1.005 - 1) * 100 ? -100 - COST * 100 : r.result_pct;
  e.r = r; e.btc = btcShort(e.entryTime, e.exitTime); e.dataSrc = w.src + '/' + w.fsrc; done.push(e);
}
const entryStale = done.filter((e) => e.r.entry_stale).map((e) => e.perp + ' ' + e.entryDay);
const dev = done.filter((e) => Date.parse(e.eventDay) < HOLDOUT_FROM);
const hold = done.filter((e) => Date.parse(e.eventDay) >= HOLDOUT_FROM && Date.parse(e.eventDay) < HOLDOUT_TO);
const H = block(hold), Dv = block(dev);
const passed = H.n >= 50 && H.mean > 0 && H.median > 0;
const skipCount = {}; for (const e of events) if (e.skip) skipCount[e.skip] = (skipCount[e.skip] || 0) + 1;
const excluded = C.candidateEvents(spot, true).filter((c) => c.excl).map((c) => `${c.spot} (${c.excl})`);
// diagnostic only (not the decision): events whose spot pair existed by the entry decision (removes perpetual-first listings,
// where knowing that a spot pair will appear later is information from the future)
const noLA = (l) => block(l.filter((e) => !e.spotAfterEntry));
const out = {
  test: 'R3', plan: 'PREREGISTRATION_RESEARCH_BATCH1.md, section R3',
  rule: 'Short the USDT-M perpetual at the first daily close (00:00 UTC) on/after the event day once the perpetual exists; event day = earlier of first spot daily bar and first perpetual daily bar; skip if no perpetual on event day or the next 2 days; exit at the daily close 7 days later; equal size per event, 1x notional; 0.15% fee on entry and exit notional; real funding settlements in (entry, exit], short receives positive funding.',
  periods: { development: 'event day 2021-01-01 .. 2023-12-31', holdout: 'event day 2024-01-01 .. 2026-11-30 (events whose 7-day exit falls after 2026-12-02 00:00 UTC cannot be measured)' },
  criterion: 'holdout: mean > 0 and median > 0 after costs, and n >= 50',
  passed,
  holdout: H, development: Dv,
  diagnostic_isolated_1x_liquidation: { note: 'not for the decision; per-event loss capped at the margin when the intrawindow high reaches the 1x isolated liquidation price', holdout: (() => { const s = stats(hold, 'iso1x_pct'); return { n: s.n, mean: s.mean, median: s.median }; })(), development: (() => { const s = stats(dev, 'iso1x_pct'); return { n: s.n, mean: s.mean, median: s.median }; })() },
  entry_day_last_bar_not_23h: entryStale,
  measured_events_with_delisted_spot_pair: done.filter((e) => e.spotStatus !== 'TRADING').map((e) => e.spot),
  diagnostic_without_perp_first_listings: { note: 'not for the decision; drops events where the spot pair appeared after the entry decision', holdout: noLA(hold), development: noLA(dev) },
  counts: { candidate_spot_pairs_since_2021: C.candidateEvents(spot).length, excluded_stable_or_leveraged: excluded, skipped: skipCount, measured: done.length, development: dev.length, holdout: hold.length, perp_first_events_measured: done.filter((e) => e.spotAfterEntry).length, lag_days_distribution: done.reduce((o, e) => { o[e.lagDays] = (o[e.lagDays] || 0) + 1; return o; }, {}) },
  spot_coverage_check: { vision_usdt_pairs: visionSpot.size, missing_from_spot_file: missingSpot, note: 'NBTUSDT (spot since 2022-03-11) has no perpetual in the archives, so it would be skipped; the three tokenized-stock pairs appear on 2026-12-01, after the period.' },
  data_problems: problems,
  events: events.map((e) => ({ spot: e.spot, perp: e.perp || null, spotDay: e.spotDay, perpDay: e.perpDay || null, eventDay: e.eventDay, entryDay: e.entryDay || null, lagDays: e.lagDays ?? null, skip: e.skip || null, spotAfterEntry: e.spotAfterEntry ?? null, candidates: e.perpCandidates, entry: e.r ? e.r.entry : null, exit: e.r ? e.r.exit : null, result_pct: e.r ? r2(e.r.result_pct) : null, price_pct: e.r ? r2(e.r.price_pct) : null, funding_pct: e.r ? r2(e.r.funding_pct) : null, n_funding: e.r ? e.r.n_funding : null, max_up_pct: e.r ? r2(e.r.max_up_pct) : null, btc_short_pct: e.btc != null ? r2(e.btc) : null, src: e.dataSrc || null })),
};
fs.writeFileSync(path.join(__dirname, 'results_R3.json'), JSON.stringify(out, null, 1) + '\n');
const line = (k, s) => `${k.padEnd(12)} n ${String(s.n).padStart(4)} mean ${String(s.mean).padStart(7)}% median ${String(s.median).padStart(7)}% t ${s.t_stat} pos ${s.share_positive_pct}% | p5 ${s.worst_5pct.quantile}% (mean worst5 ${s.worst_5pct.mean}%) p1 ${s.worst_1pct.quantile}% (mean worst1 ${s.worst_1pct.mean}%) | jump>50% ${s.jump_over_50pct_intrawindow_high_share_pct}% | comp ${JSON.stringify(s.components_mean_pct)} | BTC short ${s.btc_short_same_windows.mean}%`;
console.log(line('development', Dv)); console.log(line('holdout', H));
console.log('by year dev', JSON.stringify(Dv.by_year)); console.log('by year hold', JSON.stringify(H.by_year));
console.log('skips', JSON.stringify(skipCount)); console.log('problems', problems.length, problems.slice(0, 20));
console.log('diag no perp-first: dev', noLA(dev).n, noLA(dev).mean, noLA(dev).median, '| hold', noLA(hold).n, noLA(hold).mean, noLA(hold).median);
console.log('PASSED', passed);
