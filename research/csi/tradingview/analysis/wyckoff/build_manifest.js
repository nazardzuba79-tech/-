// Step 5 of the Wyckoff dataset: joins universe.json and the per-symbol stats of klines, OI and funding into
// exports/big/wyckoff/manifest.json, and prints totals and disk use. Run after fetch_klines, trim_klines, fetch_funding, fetch_oi.
// Usage (from research/csi/tradingview): node analysis/wyckoff/build_manifest.js
const fs = require('fs');
const path = require('path');
const { BIG } = require('./lib_vision');
const rd = (d, s) => { const p = path.join(BIG, d, s + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null; };
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'universe.json'), 'utf8'));
const H = 3600000;
const zlib = require('zlib');
// price discontinuities: bar open differs from the previous bar close by more than 50% (log ratio > 0.405);
// these happen at relistings of a reused ticker and at contract redenominations; tests must cut series there.
function jumps(sym) { const p = path.join(BIG, 'k1h', sym + '.csv.gz'); if (!fs.existsSync(p)) return [];
  const out = []; let pc = null; const L = zlib.gunzipSync(fs.readFileSync(p)).toString('utf8').trim().split(String.fromCharCode(10)); L.shift();
  for (const l of L) { const r = l.split(','); const o = +r[1]; if (pc && Math.abs(Math.log(o / pc)) > Math.log(1.5)) out.push({ at: new Date(+r[0]).toISOString().slice(0, 13), ratio: +(o / pc).toFixed(4) }); pc = +r[4]; }
  return out; }
const out = [];
for (const s of U.symbols) {
  const k = rd('k1h_stats', s.symbol); const o = rd('oi1h_stats', s.symbol); const f = rd('funding_stats', s.symbol);
  const live = s.live; const delisted = !(live && live.status === 'TRADING');
  const r = { symbol: s.symbol, assetClass: live && live.contractType === 'TRADIFI_PERPETUAL' ? 'tradfi' : 'crypto',
    exchangeStatus: live ? live.status : 'absent from exchangeInfo', delisted,
    delistDate: live && live.status !== 'TRADING' && live.deliveryDate && live.deliveryDate < 4e12 ? new Date(live.deliveryDate).toISOString() : null,
    included: !!(k && !k.excluded), excludedReason: !k ? 'klines not built' : k.excluded ? (k.excludedReason || 'span < 180 days') : null };
  if (k) Object.assign(r, { firstBar: k.first, lastBar: k.last, rows: k.rows, spanDays: k.spanDays, gapCount: k.gapCount, gapHours: k.gapHours,
    gaps: k.gaps.length > 20 ? k.gaps.slice(0, 20).concat([{ more: k.gaps.length - 20 }]) : k.gaps,
    longGap7d: k.gaps.some((g) => g.hours >= 168), openJumps50pct: k.excluded ? [] : jumps(s.symbol), innerZeroTradeBars: k.innerZeroTradeBars || 0, removedZeroTradeRuns24h: k.removedZeroTradeRuns24h || [], trimmedTrailingZeroTradeBars: k.trimmedTrailingZeroTradeBars || 0,
    trimmedLeadingZeroTradeBars: k.trimmedLeadingZeroTradeBars || 0, klineChecksums: k.checksum, dailyFilesUsed: k.dailyFilesUsed });
  const metricsDays = s.metricsDaily.filter((x) => /-\d{4}-\d{2}-\d{2}\.zip$/.test(x.f) && x.f.slice(-14, -4) <= '2026-11-30').length;
  if (o) {
    let cov = null;
    if (k && o.first && k.first) { const a = Math.max(Date.parse(o.first), Date.parse(k.first)), b = Math.min(Date.parse(o.last), Date.parse(k.last)); const exp = b >= a ? (b - a) / H + 1 : 0; cov = exp ? +(Math.min(o.hours, exp) / exp).toFixed(4) : 0; }
    r.oi = { status: 'built', first: o.first, last: o.last, hours: o.hours, holes: o.holes, missingHoursInside: o.missingHoursInside, coverageInsideOwnRange: cov, dayFiles: o.dayFiles, missingDayFiles: (o.missingFiles || []).length, crcBad: (o.crcBad || []).length, droppedNonPositive: o.droppedNonPositive, source: o.source };
  } else r.oi = { status: metricsDays ? 'not fetched (time budget)' : 'no metrics files in archive', metricsDayFilesAvailable: metricsDays };
  if (f) r.funding = { first: f.first, last: f.last, rows: f.rows, holes: f.holes, holeHours: f.holeHours, apiRows: f.apiRows, intervals: f.intervals, checksums: f.checksum,
    startsAfterFirstBarHours: k && f.first ? Math.round((Date.parse(f.first) - Date.parse(k.first)) / H) : null, endsBeforeLastBarHours: k && f.last ? Math.round((Date.parse(k.last) - Date.parse(f.last)) / H) : null };
  else r.funding = null;
  out.push(r);
}
const inc = out.filter((r) => r.included);
const dirSize = (d) => { let t = 0; const p = path.join(BIG, d); if (!fs.existsSync(p)) return 0; for (const f of fs.readdirSync(p)) t += fs.statSync(path.join(p, f)).size; return t; };
const disk = {}; for (const d of ['k1h', 'k1h_stats', 'oi1h', 'oi1h_stats', 'funding', 'funding_stats']) disk[d] = dirSize(d);
disk.universe = fs.statSync(path.join(BIG, 'universe.json')).size;
const tot = { built: new Date().toISOString(), window: '2020-01-01T00 .. 2026-11-30T23 UTC (1h bars, ms = bar open time)',
  usdtPerpNamesInArchive: out.length, included: inc.length, includedActive: inc.filter((r) => !r.delisted).length, includedDelisted: inc.filter((r) => r.delisted).length,
  includedCrypto: inc.filter((r) => r.assetClass === 'crypto').length, includedTradfi: inc.filter((r) => r.assetClass === 'tradfi').length,
  excluded: out.length - inc.length, totalBars: inc.reduce((a, r) => a + r.rows, 0),
  firstBar: inc.map((r) => r.firstBar).sort()[0], lastBar: inc.map((r) => r.lastBar).sort().pop(),
  symbolsWithGaps: inc.filter((r) => r.gapCount > 0).length, symbolsWithGap7d: inc.filter((r) => r.longGap7d).map((r) => r.symbol),
  symbolsWithOpenJump50pct: inc.filter((r) => r.openJumps50pct.length).map((r) => r.symbol),
  trimmedTrailingZeroTradeSymbols: inc.filter((r) => r.trimmedTrailingZeroTradeBars > 0).length, totalGapHours: inc.reduce((a, r) => a + r.gapHours, 0),
  klineChecksumMismatches: inc.reduce((a, r) => a + r.klineChecksums.mismatch.length, 0), klineZipsVerified: inc.reduce((a, r) => a + r.klineChecksums.verified, 0), klineZipsNoChecksum: inc.reduce((a, r) => a + r.klineChecksums.noChecksum, 0),
  oiBuilt: inc.filter((r) => r.oi.status === 'built').length, oiNotFetched: inc.filter((r) => r.oi.status.startsWith('not fetched')).length, oiNoFiles: inc.filter((r) => r.oi.status.startsWith('no metrics')).length,
  oiHours: inc.reduce((a, r) => a + (r.oi.hours || 0), 0),
  fundingBuilt: inc.filter((r) => r.funding).length, fundingRows: inc.reduce((a, r) => a + (r.funding ? r.funding.rows : 0), 0),
  diskBytes: disk, diskTotalMB: +(Object.values(disk).reduce((a, b) => a + b, 0) / 1e6).toFixed(1) };
fs.writeFileSync(path.join(BIG, 'manifest.json'), JSON.stringify({ totals: tot, symbols: out }, null, 1));
console.log(JSON.stringify(tot, null, 1));
