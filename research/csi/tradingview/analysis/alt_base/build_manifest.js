// Alt-base dataset, step 3: manifest of the daily spot + perp data (exports/big/alt_base/manifest.json).
// Reads spot_universe.json, spot1d_stats/*.json, spot1d/*.csv.gz, perp1d_stats.json and, as an independent cross-check,
// the older API-based file exports/big/binance_spot_usdt_all_1d_20261130.json.gz (fetch_binance_spot_all_1d.js).
// Computes only data-quality facts; no returns, patterns or signal statistics.
// Usage (from research/csi/tradingview): node analysis/alt_base/build_manifest.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..', 'exports', 'big');
const BIG = path.join(ROOT, 'alt_base');
const DAY = 864e5;
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'spot_universe.json'), 'utf8'));
const P = JSON.parse(fs.readFileSync(path.join(BIG, 'perp1d_stats.json'), 'utf8'));
const yr = (d) => d.slice(0, 4);
const countBy = (arr, f) => { const o = {}; for (const x of arr) { const k = f(x); o[k] = (o[k] || 0) + 1; } return Object.fromEntries(Object.entries(o).sort()); };
const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };

// ---- spot ---------------------------------------------------------------------------------------------------------
const kept = U.symbols.filter((s) => !s.exclude);
const excluded = U.symbols.filter((s) => s.exclude).map((s) => ({ symbol: s.symbol, base: s.base, reason: s.exclude, exchangeStatus: s.exchangeStatus }));
const spot = []; const missingStats = [];
const ck = { verified: 0, noChecksum: 0, mismatch: [] };
let dailyFiles = 0, monthlyFiles = 0, rows = 0, innerZT = 0, innerZV = 0, trimL = 0, trimR = 0, tbGtV = 0, hiBad = 0, loBad = 0, badRows = { offgrid: 0, price: 0, dup: 0 };
for (const s of kept) {
  const f = path.join(BIG, 'spot1d_stats', s.symbol + '.json');
  if (!fs.existsSync(f)) { missingStats.push(s.symbol); continue; }
  const st = JSON.parse(fs.readFileSync(f, 'utf8'));
  ck.verified += st.klineChecksums.verified; ck.noChecksum += st.klineChecksums.noChecksum; ck.mismatch.push(...st.klineChecksums.mismatch);
  dailyFiles += st.dailyFilesUsed; monthlyFiles += st.monthlyFiles; rows += st.rows;
  for (const k of Object.keys(badRows)) badRows[k] += st.badRows[k];
  trimL += st.trimmedLeadingZeroTradeDays; trimR += st.trimmedTrailingZeroTradeDays;
  const e = { symbol: s.symbol, base: s.base, exchangeStatus: s.exchangeStatus, delisted: s.delisted, flag: s.flag, rows: st.rows };
  if (!st.empty) {
    innerZT += st.innerZeroTradeDays; innerZV += st.innerZeroVolumeDays; tbGtV += st.takerBuyGtVolumeDays; hiBad += st.highBelowOC; loBad += st.lowAboveOC;
    // closes for the stable-like scan and the cross-check
    const lines = zlib.gunzipSync(fs.readFileSync(path.join(BIG, 'spot1d', s.symbol + '.csv.gz'))).toString('utf8').trim().split('\n').slice(1);
    const closes = lines.map((x) => +x.split(',')[4]);
    const within = closes.filter((c) => c >= 0.9 && c <= 1.1).length / closes.length;
    Object.assign(e, { firstBar: st.firstBar, lastBar: st.lastBar, spanDays: st.spanDays, missingDays: st.missingDays, gapCount: st.gapCount,
      gap7d: st.gap7d, openJumps50pct: st.openJumps50pct, innerZeroTradeDays: st.innerZeroTradeDays, innerZeroTradeRuns: st.innerZeroTradeRuns.filter((r) => r.days >= 3),
      innerZeroVolumeDays: st.innerZeroVolumeDays, trimmedLeadingZeroTradeDays: st.trimmedLeadingZeroTradeDays, trimmedTrailingZeroTradeDays: st.trimmedTrailingZeroTradeDays,
      monthlyFiles: st.monthlyFiles, dailyFilesUsed: st.dailyFilesUsed, checksumMismatch: st.klineChecksums.mismatch.length,
      stableLike: within >= 0.95 && Math.abs(median(closes) - 1) < 0.05 });
    e._closes = new Map(lines.map((x) => { const r = x.split(','); return [+r[0], +r[4]]; }));
  } else e.empty = true;
  spot.push(e);
}
const nonEmpty = spot.filter((e) => !e.empty);
const WIN_END = '2026-11-30';
// cross-check against the API-based daily file (closes only; it fills exchange outages with the previous close, so only real days are compared)
const xc = { file: 'exports/big/binance_spot_usdt_all_1d_20261130.json.gz', symbolsInApiFile: 0, symbolsCompared: 0, daysCompared: 0, closeMismatches: 0,
  mismatchExamples: [], apiOnlySymbols: [], archiveOnlySymbols: [], firstBarDiffers: [] };
const apiPath = path.join(ROOT, 'binance_spot_usdt_all_1d_20261130.json.gz');
if (fs.existsSync(apiPath)) {
  const A = JSON.parse(zlib.gunzipSync(fs.readFileSync(apiPath)).toString('utf8')).symbols;
  xc.symbolsInApiFile = Object.keys(A).length;
  const bySym = new Map(nonEmpty.map((e) => [e.symbol, e]));
  const keptSet = new Set(kept.map((s) => s.symbol)), exclSet = new Set(excluded.map((s) => s.symbol));
  for (const [sym, a] of Object.entries(A)) {
    if (exclSet.has(sym)) continue;
    const e = bySym.get(sym); if (!e) { if (keptSet.has(sym) || !exclSet.has(sym)) xc.apiOnlySymbols.push(sym); continue; }
    xc.symbolsCompared++;
    const apiFirst = new Date(a.t0).toISOString().slice(0, 10);
    if (apiFirst !== e.firstBar) xc.firstBarDiffers.push({ symbol: sym, api: apiFirst, archive: e.firstBar });
    for (let i = 0; i < a.c.length; i++) {
      if (a.q[i] === 0) continue; const t = a.t0 + i * DAY; if (!e._closes.has(t)) continue;
      xc.daysCompared++; const c = e._closes.get(t);
      if (Math.abs(c - a.c[i]) > 1e-9 * Math.max(1, Math.abs(c))) { xc.closeMismatches++; if (xc.mismatchExamples.length < 10) xc.mismatchExamples.push({ symbol: sym, day: new Date(t).toISOString().slice(0, 10), archive: c, api: a.c[i] }); }
    }
  }
  const apiSet = new Set(Object.keys(A));
  xc.archiveOnlySymbols = nonEmpty.filter((e) => !apiSet.has(e.symbol)).map((e) => e.symbol);
}
for (const e of spot) delete e._closes;
// renames / migrations / ticker reuse: pairs of bases that both exist (old ticker delisted, new ticker separate)
const RENAMES = [['BTT', 'BTTC'], ['LUNA', 'LUNC'], ['MATIC', 'POL'], ['FTM', 'S'], ['RNDR', 'RENDER'], ['EOS', 'A'], ['MKR', 'SKY'], ['FXS', 'FRAX'],
  ['BCHABC', 'BCH'], ['BCHSV', 'BSV'], ['BCC', 'BCH'], ['ERD', 'EGLD'], ['NPXS', 'PUNDIX'], ['KEEP', 'T'], ['NU', 'T'], ['AGIX', 'FET'], ['OCEAN', 'FET'],
  ['LEND', 'AAVE'], ['GAL', 'G'], ['VEN', 'VET'], ['STRAT', 'STRAX'], ['TOMO', 'VIC'], ['MC', 'BEAMX'], ['KLAY', 'KAIA'], ['BZRX', 'OOKI'], ['MFT', 'HIFI'],
  ['STORM', 'STMX'], ['HC', 'HC'], ['ELF', 'ELF']]
  .filter(([a, b]) => a !== b);
const baseRow = new Map(); for (const e of nonEmpty) if (!baseRow.has(e.base)) baseRow.set(e.base, e);
const renames = RENAMES.filter(([a, b]) => baseRow.has(a) && baseRow.has(b)).map(([a, b]) => ({ old: a + 'USDT', oldLastBar: baseRow.get(a).lastBar, oldStatus: baseRow.get(a).exchangeStatus,
  new: b + 'USDT', newFirstBar: baseRow.get(b).firstBar }));
const scaled = nonEmpty.filter((e) => /^(1000|1M|1MBABY|10000|1000000)/.test(e.base)).map((e) => e.symbol);
const nonAscii = nonEmpty.filter((e) => /[^\x20-\x7e]/.test(e.symbol)).map((e) => e.symbol);
const spotTotals = {
  window: '2017-08-01 .. 2026-11-30 UTC (1d bars, ms = bar open time); the archive starts 2017-08-17',
  archiveSpotNamesMonthly: U.archiveSpotNamesMonthly, archiveSpotNamesDaily: U.archiveSpotNamesDaily, usdtNamesInArchive: U.usdtNames,
  exchangeInfoUsdtSymbols: U.exchangeInfoUsdtSymbols, exchangeInfoUsdtNotInArchive: U.exchangeInfoUsdtNotInArchive,
  excluded: excluded.length, excludedByReason: countBy(excluded, (x) => x.reason), kept: kept.length,
  statsMissing: missingStats, withData: nonEmpty.length, emptyAfterTrim: spot.filter((e) => e.empty).map((e) => e.symbol),
  active: nonEmpty.filter((e) => !e.delisted).length, delisted: nonEmpty.filter((e) => e.delisted).length,
  delistedStatus: countBy(nonEmpty.filter((e) => e.delisted), (e) => e.exchangeStatus),
  activeButLastBarBeforeWindowEnd: nonEmpty.filter((e) => !e.delisted && e.lastBar !== WIN_END).map((e) => ({ symbol: e.symbol, lastBar: e.lastBar })),
  delistedButLastBarAtWindowEnd: nonEmpty.filter((e) => e.delisted && e.lastBar === WIN_END).map((e) => e.symbol),
  totalDailyBars: rows, firstBarByYear: countBy(nonEmpty, (e) => yr(e.firstBar)), firstBarIsArchiveStart20170817: nonEmpty.filter((e) => e.firstBar === '2017-08-17').map((e) => e.symbol),
  delistedLastBarByYear: countBy(nonEmpty.filter((e) => e.delisted), (e) => yr(e.lastBar)),
  historyDays: { lt90: nonEmpty.filter((e) => e.spanDays < 90).length, d90_365: nonEmpty.filter((e) => e.spanDays >= 90 && e.spanDays < 365).length,
    d365_730: nonEmpty.filter((e) => e.spanDays >= 365 && e.spanDays < 730).length, ge730: nonEmpty.filter((e) => e.spanDays >= 730).length },
  monthlyZips: monthlyFiles, dailyZipsUsed: dailyFiles, checksumsVerified: ck.verified, checksumsMissing: ck.noChecksum, checksumMismatches: ck.mismatch,
  badRowsDropped: badRows, trimmedLeadingZeroTradeDays: trimL, trimmedTrailingZeroTradeDays: trimR,
  symbolsWithGaps: nonEmpty.filter((e) => e.gapCount > 0).length, totalMissingDays: nonEmpty.reduce((x, e) => x + e.missingDays, 0),
  symbolsWithGap7d: nonEmpty.filter((e) => e.gap7d.length).map((e) => ({ symbol: e.symbol, gaps: e.gap7d })),
  symbolsWithOpenJump50pct: nonEmpty.filter((e) => e.openJumps50pct.length).map((e) => ({ symbol: e.symbol, jumps: e.openJumps50pct })),
  innerZeroTradeDays: innerZT, innerZeroVolumeDays: innerZV, symbolsWithInnerZeroTradeDays: nonEmpty.filter((e) => e.innerZeroTradeDays > 0).length,
  takerBuyGtVolumeDays: tbGtV, highBelowOpenClose: hiBad, lowAboveOpenClose: loBad,
  stableLikeByPriceScan: nonEmpty.filter((e) => e.stableLike).map((e) => e.symbol), commodityBacked: nonEmpty.filter((e) => e.flag === 'commodity_backed').map((e) => e.symbol),
  scaledTickers: scaled, nonAsciiTickers: nonAscii, renameOrMigrationPairsPresent: renames, crossCheckVsApiFile: xc,
};

// earliest bar in any quote currency (listing_any_quote.js), if it has been run
const LQ_PATH = path.join(BIG, 'listing_any_quote.json');
if (fs.existsSync(LQ_PATH)) {
  const LQ = JSON.parse(fs.readFileSync(LQ_PATH, 'utf8')); const by = new Map(LQ.bySymbol.map((x) => [x.symbol, x]));
  for (const e of nonEmpty) { const x = by.get(e.symbol); if (x) { e.anyQuoteFirstBar = x.anyQuoteFirstBar; e.anyQuoteFirstPair = x.anyQuoteFirstPair; e.usdtLagDays = x.usdtLagDays; } }
  spotTotals.listingAnyQuote = { file: 'exports/big/alt_base/listing_any_quote.json', built: LQ.built, symbols: LQ.symbols, usdtLagDays: LQ.usdtLagDays,
    checksums: { verified: LQ.checksums.verified, noChecksum: LQ.checksums.noChecksum, mismatch: LQ.checksums.mismatch.length },
    archiveNamesNotInExchangeInfo: LQ.archiveNamesNotInExchangeInfo, anyQuoteFirstBarByYear: countBy(LQ.bySymbol, (x) => yr(x.anyQuoteFirstBar)),
    lagOver365: LQ.bySymbol.filter((x) => x.usdtLagDays > 365).map((x) => ({ symbol: x.symbol, usdt: x.usdtFirstBar, any: x.anyQuoteFirstBar, pair: x.anyQuoteFirstPair })) };
}

// ---- perp ---------------------------------------------------------------------------------------------------------
const PS = P.symbols;
// perp -> spot name mapping: exact name, else strip a scale prefix (1000PEPEUSDT -> PEPEUSDT, 1000000MOGUSDT -> MOGUSDT, 1MBABYDOGE kept)
const spotNames = new Set(nonEmpty.map((e) => e.symbol));
const perpSpot = PS.map((x) => { if (spotNames.has(x.symbol)) return { perp: x.symbol, spot: x.symbol, how: 'exact' };
  const m = x.symbol.match(/^(1000000|100000|10000|1000|1M)(.+)$/); if (m && spotNames.has(m[2])) return { perp: x.symbol, spot: m[2], how: 'prefix_' + m[1] };
  return { perp: x.symbol, spot: null, how: 'none' }; });
const perpTotals = Object.assign({}, P.totals, {
  window: '2020-01-01 .. 2026-11-30 UTC (complete UTC days only)', source: P.source,
  firstDayByYear: countBy(PS.filter((x) => x.days), (x) => yr(x.firstDay)), delistedLastDayByYear: countBy(PS.filter((x) => x.delisted && x.days), (x) => yr(x.lastDay)),
  firstDayIs20200101: PS.filter((x) => x.firstDay === '2020-01-01').length,
  spotPairExistsFor: PS.filter((x) => nonEmpty.some((e) => e.symbol === x.symbol)).length,
  spotMapping: countBy(perpSpot, (x) => x.how), spotMappedByPrefix: perpSpot.filter((x) => x.how.startsWith('prefix')).map((x) => x.perp + '->' + x.spot),
  confluenceUniverseNote: '650 = the 649 symbols of the Wyckoff/confluence tests + NUUSDT (dropped there: first segment < 4320 hourly rows)',
});

const manifest = {
  built: new Date().toISOString(),
  note: 'Daily data for the alt-base study. Data-quality facts only: no returns, patterns or signal statistics are computed here.',
  files: {
    spot1d: 'exports/big/alt_base/spot1d/<SYMBOL>.csv.gz  ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,taker_buy_quote_volume',
    spot1d_stats: 'exports/big/alt_base/spot1d_stats/<SYMBOL>.json',
    spot_universe: 'exports/big/alt_base/spot_universe.json (archive listing, exchangeInfo status, exclusion reason)',
    perp1d: 'exports/big/alt_base/perp1d/<SYMBOL>.csv.gz  ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,seg,oi_close,funding_sum,funding_n',
    perp1d_stats: 'exports/big/alt_base/perp1d_stats.json',
    listing_any_quote: 'exports/big/alt_base/listing_any_quote.json (earliest spot bar of the base in any quote vs first USDT bar)',
    scripts: 'analysis/alt_base/fetch_spot1d.js, listing_any_quote.js, perp_to_daily.js, build_manifest.js; notes analysis/alt_base/DATA_NOTES.md',
  },
  spot: spotTotals, perp: perpTotals, spotExcluded: excluded, spotSymbols: spot,
  perpSymbols: PS.map((x) => ({ symbol: x.symbol, delisted: x.delisted, exchangeStatus: x.exchangeStatus, firstDay: x.firstDay, lastDay: x.lastDay, days: x.days,
    missingDaysInside: x.missingDaysInside, keptSegments: x.keptSegments, incompleteDays: x.incompleteDays, oiDays: x.oiDays,
    spot: (perpSpot.find((p) => p.perp === x.symbol) || {}).spot || null })),
};
fs.writeFileSync(path.join(BIG, 'manifest.json'), JSON.stringify(manifest, null, 1));
const brief = { ...spotTotals }; for (const k of ['symbolsWithGap7d', 'symbolsWithOpenJump50pct', 'firstBarIsArchiveStart20170817', 'activeButLastBarBeforeWindowEnd']) brief[k] = Array.isArray(spotTotals[k]) ? spotTotals[k].length : spotTotals[k];
console.log(JSON.stringify(brief, null, 1));
console.log(JSON.stringify(perpTotals));
