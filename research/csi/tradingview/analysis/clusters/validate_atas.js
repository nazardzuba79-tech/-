// Compares the Bybit-archive footprint dataset (exports/big/clusters/fp15/BTC) with footprint bars read from ATAS
// (analysis/clusters/atas_footprint_sample.json, chart BTCUSDT@Bybit 15m in tab "CSI Кластери", read-only).
// Checks: bar time convention (open time UTC vs offsets), volume, bid/ask (= taker sell / taker buy), delta, trade count,
// OHLC after rounding to ATAS's 10-USD price step (floor / nearest / ceil), and per-level bid/ask volumes after aggregating
// the 1-USD levels to 10 USD (ceil vs floor vs nearest bucket). Writes analysis/clusters/validation_atas_vs_bybit.json.
// Usage (from research/csi/tradingview): node analysis/clusters/validate_atas.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const FP = path.join(__dirname, '..', '..', 'exports', 'big', 'clusters', 'fp15', 'BTC');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, 'atas_footprint_sample.json'), 'utf8'));
const STEP = 10, EPS = 0.0005;
const cache = new Map();
function dayBars(date) { if (!cache.has(date)) { const f = path.join(FP, date + '.json.gz'); cache.set(date, fs.existsSync(f) ? new Map(JSON.parse(zlib.gunzipSync(fs.readFileSync(f))).map((b) => [b.t, b])) : null); } return cache.get(date); }
function myBar(ms) { const m = dayBars(new Date(ms).toISOString().slice(0, 10)); return m ? m.get(ms) || null : null; }
const near = (a, b) => Math.abs(a - b) <= EPS;
const rel = (a, b) => (Math.abs(a - b) <= EPS ? 0 : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9));
const round = { floor: (p) => Math.floor(p / STEP) * STEP, nearest: (p) => Math.floor(p / STEP + 0.5) * STEP, ceil: (p) => Math.ceil(p / STEP) * STEP };
// Dataset v2 levels: [p, sell, buy, sellAtP?, buyAtP?], level p covers (p-1, p] (ceil). Variants compared with ATAS's 10-USD levels:
//   ceil10:    from the ceil levels directly, bucket k = (k-10, k]  (exact if ATAS uses ceil)
//   floor10:   floor 1-USD levels [q, q+1) rebuilt exactly with the at-price volumes, bucket k = [k, k+10)
//   nearest10: same floor levels, bucket k = [k-5, k+5)
const variants = ['ceil10', 'floor10', 'nearest10'];
function aggregate(L, variant) { const agg = new Map(); const add = (k, s, b) => { const a = agg.get(k) || [0, 0]; a[0] += s; a[1] += b; agg.set(k, a); };
  for (const [p, s, b, sa = 0, ba = 0] of L) {
    if (variant === 'ceil10') { add(Math.ceil(p / STEP) * STEP, s, b); continue; }
    const fb = variant === 'floor10' ? (q) => Math.floor(q / STEP) * STEP : (q) => Math.floor((q + STEP / 2) / STEP) * STEP;
    add(fb(p - 1), s - sa, b - ba); add(fb(p), sa, ba); }
  for (const [k, a] of agg) if (Math.abs(a[0]) < 1e-9 && Math.abs(a[1]) < 1e-9) agg.delete(k);
  return agg; }

const atas = A.bars.map((r) => ({ time: r[0], ms: Date.parse(r[0] + 'Z'), o: r[1], h: r[2], l: r[3], c: r[4], v: r[5], bid: r[6], ask: r[7], d: r[8], ticks: r[9], L: r[10] }));
// 0) transcription / internal consistency of the ATAS sample
const selfCheck = atas.map((b) => ({ time: b.time, deltaOk: near(b.ask - b.bid, b.d), volOk: near(b.bid + b.ask, b.v), levelsSumOk: b.L ? near(b.L.reduce((s, x) => s + x[3], 0), b.v) : null, levelRowsOk: b.L ? b.L.every((x) => near(x[1] + x[2], x[3])) : null, levelBidSumOk: b.L ? near(b.L.reduce((s, x) => s + x[1], 0), b.bid) : null }));
// 1) time convention: which offset makes volume + delta + ticks agree
const offsets = { 'open time UTC (0)': 0, '-15m': -900000, '+15m': 900000, '+2h (chart tz)': 7200000, '-2h': -7200000 };
const offsetScore = {};
for (const [name, off] of Object.entries(offsets)) { let m = 0, n = 0; for (const b of atas) { const x = myBar(b.ms + off); if (!x) continue; n++; if (near(x.v, b.v) && x.n === b.ticks) m++; } offsetScore[name] = { compared: n, volumeAndTicksExact: m }; }
// 2) bar fields at offset 0
const fields = { volume: [], bidVsSell: [], askVsBuy: [], delta: [], ticksVsTrades: [], bidVsBuy_swapped: [] };
const ohlc = { floor: { o: 0, h: 0, l: 0, c: 0 }, nearest: { o: 0, h: 0, l: 0, c: 0 }, ceil: { o: 0, h: 0, l: 0, c: 0 } };
const lv = Object.fromEntries(variants.map((k) => [k, { cells: 0, bidExact: 0, askExact: 0, bidWithin01: 0, askWithin01: 0, levelsSetEqual: 0, absDiffSum: 0, volSum: 0, bars: 0 }]));
const perBar = []; let compared = 0; const missing = [];
for (const b of atas) {
  const x = myBar(b.ms); if (!x) { missing.push(b.time); continue; } compared++;
  fields.volume.push(rel(x.v, b.v)); fields.bidVsSell.push(rel(x.sv, b.bid)); fields.askVsBuy.push(rel(x.bv, b.ask)); fields.delta.push(Math.abs(x.d - b.d) <= EPS ? 0 : Math.abs(x.d - b.d)); fields.ticksVsTrades.push(x.n === b.ticks ? 0 : 1); fields.bidVsBuy_swapped.push(rel(x.bv, b.bid));
  for (const k of Object.keys(ohlc)) { const f = round[k]; if (f(x.o) === b.o) ohlc[k].o++; if (f(x.h) === b.h) ohlc[k].h++; if (f(x.l) === b.l) ohlc[k].l++; if (f(x.c) === b.c) ohlc[k].c++; }
  const pb = { time: b.time, my: { o: x.o, h: x.h, l: x.l, c: x.c, v: x.v, sell: x.sv, buy: x.bv, d: x.d, n: x.n, rpiVol: x.rv }, atas: { o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, bid: b.bid, ask: b.ask, d: b.d, ticks: b.ticks } };
  if (b.L) {
    for (const k of variants) {
      const agg = aggregate(x.L, k);
      const S = lv[k]; S.bars++; const am = new Map(b.L.map((r) => [r[0], r]));
      const keys = new Set([...agg.keys(), ...am.keys()]); let setEq = agg.size === am.size && [...am.keys()].every((p) => agg.has(p)); if (setEq) S.levelsSetEqual++;
      let barMis = 0;
      for (const p of keys) { const mine = agg.get(p) || [0, 0], at = am.get(p) || [p, 0, 0, 0]; S.cells++;
        const bOk = near(mine[0], at[1]), aOk = near(mine[1], at[2]); if (bOk) S.bidExact++; if (aOk) S.askExact++; if (rel(mine[0], at[1]) <= 0.001) S.bidWithin01++; if (rel(mine[1], at[2]) <= 0.001) S.askWithin01++;
        const dd = Math.abs(mine[0] - at[1]) + Math.abs(mine[1] - at[2]); S.absDiffSum += dd; barMis += dd; S.volSum += at[3] || 0; }
      pb['levelMismatchVolume_' + k] = +barMis.toFixed(3); pb['levels_' + k] = { mine: agg.size, atas: am.size };
    }
  }
  perBar.push(pb);
}
const stat = (arr) => ({ n: arr.length, exact: arr.filter((r) => r === 0).length, within0_1pct: arr.filter((r) => r <= 0.001).length, maxDiff: arr.length ? Math.max(...arr) : null });
const summary = {
  generated: new Date().toISOString(),
  atasSource: A.source,
  barsRead: atas.length, barsWithLevels: atas.filter((b) => b.L).length, barsCompared: compared, barsMissingInDataset: missing,
  sampleSpan: [atas[0].time, atas[atas.length - 1].time],
  atasSampleSelfConsistency: { allOk: selfCheck.every((s) => s.deltaOk && s.volOk && s.levelsSumOk !== false && s.levelRowsOk !== false && s.levelBidSumOk !== false), problems: selfCheck.filter((s) => !(s.deltaOk && s.volOk && s.levelsSumOk !== false && s.levelRowsOk !== false && s.levelBidSumOk !== false)) },
  timeConvention: offsetScore,
  barFields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, stat(v)])),
  ohlcRoundedTo10: ohlc,
  levels10usd: Object.fromEntries(Object.entries(lv).map(([k, S]) => [k, { bars: S.bars, levelCells: S.cells, bidExact: S.bidExact, askExact: S.askExact, bidWithin0_1pct: S.bidWithin01, askWithin0_1pct: S.askWithin01, barsWithSameLevelSet: S.levelsSetEqual, mismatchVolumeShare: S.volSum ? +(S.absDiffSum / (2 * S.volSum)).toFixed(6) : null }])),
  conclusions: [
    'Time: ATAS bar time = bar OPEN time in UTC (timesAreUtc true); offsets -15m/+15m/+-2h match 0 bars.',
    'Sides: ATAS bidVolume = Bybit taker Sell volume, askVolume = taker Buy volume, delta = buy - sell, ticks = number of trades. Swapped sides match 0 bars.',
    'Prices: ATAS shows OHLC and levels at a 10 USD step using CEIL (price rounded UP): 45/45 bars for all four OHLC fields; nearest and floor fail.',
    'Levels: dataset ceil levels aggregated to 10 USD match ATAS bid and ask exactly in all cells except those of one bar; floor/nearest buckets do not (30% / 19% of volume misplaced).',
    'One bar differs: 2026-08-16 02:00 UTC, ATAS has 2035 trades / 72.203 BTC vs Bybit archive 2451 / 91.916 BTC (ATAS is short of 19.713 BTC in that bar; its other fields are consistent with a partial bar). Treated as an ATAS history gap.',
    'ETH was not compared with ATAS (only the BTC chart was read). RPI-flagged volume is 0 in the whole dataset.',
  ],
  firstRunOnFloorDatasetV1: { note: 'builder v1 stored floor 1-USD levels; against the same 43 ATAS bars the 10-USD level mismatch share was floor 30.3%, nearest 18.6%, ceil-approximation 7.3% (only 128/906 bid cells exact); OHLC rounded to 10 matched ceil 45/45 vs nearest ~20-28/45. Raw trades of 2026-11-26 bucketed with pure ceil matched all 82 ATAS levels of 4 bars exactly; trades exactly at a multiple of 10 were 10-32% of bar volume. Hence v2 (ceil levels + at-price volumes) was built.' },
  perBar,
};
fs.writeFileSync(path.join(__dirname, 'validation_atas_vs_bybit.json'), JSON.stringify(summary, null, 1));
const { perBar: _, ...short } = summary; console.log(JSON.stringify(short, null, 1));
