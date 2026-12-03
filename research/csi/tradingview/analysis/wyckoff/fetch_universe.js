// Step 1 of the Wyckoff dataset: enumerate every Binance USDT-margined perpetual that ever had 1h kline files in the
// public archive data.binance.vision (delisted ones included), and list, per symbol, the 1h monthly + daily kline files,
// the monthly fundingRate files and the daily metrics (open interest) files with their sizes.
// Excludes non-USDT quote assets and dated (quarterly) contracts (names with '_').
// Also reads the live exchangeInfo to mark which symbols still trade.
// Writes exports/big/wyckoff/universe.json. Usage (from research/csi/tradingview): node analysis/wyckoff/fetch_universe.js
const fs = require('fs');
const path = require('path');
const { BIG, s3List, pool, fetchRetry } = require('./lib_vision');
fs.mkdirSync(BIG, { recursive: true });
const UM = 'data/futures/um';
(async () => {
  const top = await s3List(`${UM}/monthly/klines/`, '/');
  const all = top.prefixes.map((p) => p.split('/')[5]).filter(Boolean);
  const syms = all.filter((s) => /USDT$/.test(s) && !s.includes('_'));
  console.log(`archive symbols ${all.length}, USDT perpetual names ${syms.length}`);
  const ei = JSON.parse(await fetchRetry('https://fapi.binance.com/fapi/v1/exchangeInfo', 'text'));
  const live = {}; for (const s of ei.symbols) live[s.symbol] = { status: s.status, contractType: s.contractType, quote: s.quoteAsset, onboardDate: s.onboardDate, deliveryDate: s.deliveryDate };
  let n = 0;
  const rows = await pool(syms, 8, async (sym) => {
    const strip = (ks) => ks.map((k) => ({ f: k.key.split('/').pop(), size: k.size }));
    const [km, kd, fr, mt] = await Promise.all([
      s3List(`${UM}/monthly/klines/${sym}/1h/`), s3List(`${UM}/daily/klines/${sym}/1h/`),
      s3List(`${UM}/monthly/fundingRate/${sym}/`), s3List(`${UM}/daily/metrics/${sym}/`)]);
    if (++n % 50 === 0) console.log(`listed ${n}/${syms.length}`);
    return { symbol: sym, live: live[sym] || null, klinesMonthly: strip(km.keys), klinesDaily: strip(kd.keys), fundingMonthly: strip(fr.keys), metricsDaily: strip(mt.keys) };
  });
  fs.writeFileSync(path.join(BIG, 'universe.json'), JSON.stringify({ built: new Date().toISOString(), archiveSymbols: all.length, symbols: rows }));
  const sum = (k) => rows.reduce((a, r) => a + r[k].filter((x) => x.f.endsWith('.zip')).length, 0);
  const size = (k) => rows.reduce((a, r) => a + r[k].filter((x) => x.f.endsWith('.zip')).reduce((b, x) => b + x.size, 0), 0);
  for (const k of ['klinesMonthly', 'klinesDaily', 'fundingMonthly', 'metricsDaily']) console.log(`${k}: ${sum(k)} zips, ${(size(k) / 1e9).toFixed(2)} GB`);
  console.log(`live TRADING perpetual: ${rows.filter((r) => r.live && r.live.status === 'TRADING' && r.live.contractType === 'PERPETUAL').length}`);
})().catch((e) => { console.error(e); process.exit(1); });
