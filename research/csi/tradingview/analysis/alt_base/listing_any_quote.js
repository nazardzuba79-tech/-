// Alt-base dataset, step 1b: earliest Binance SPOT bar of each kept base asset in ANY quote currency (BTC, ETH, BNB, BUSD,
// FDUSD, TRY, ...), to compare with the first USDT bar. Many coins were listed against BTC/BNB first and got a USDT pair
// months later, so "first USDT bar" is not always the coin's Binance listing date.
// Source: S3 listing of data.binance.vision data/spot/{monthly,daily}/klines/ + public api/v3/exchangeInfo (baseAsset of each
// pair, any status). Only pairs whose baseAsset (per exchangeInfo) equals the kept USDT pair's base are used; archive names
// absent from exchangeInfo cannot be mapped to a base and are skipped (counted). Only the earliest 1d zip of a pair is
// downloaded (checksum-verified), and only when its month is not later than the USDT pair's first bar.
// First bar of a pair = first 1d bar with trades > 0 in that earliest file.
// Output: exports/big/alt_base/listing_any_quote.json. No returns or signal statistics.
// Usage (from research/csi/tradingview): node analysis/alt_base/listing_any_quote.js
const fs = require('fs');
const path = require('path');
const { fetchRetry, s3List, unzipOne, getZipChecked, pool } = require('../wyckoff/lib_vision');
const BIG = path.join(__dirname, '..', '..', 'exports', 'big', 'alt_base');
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'spot_universe.json'), 'utf8'));
const DAY = 864e5;
const t0 = Date.now();

(async () => {
  const mp = (await s3List('data/spot/monthly/klines/', '/')).prefixes.map((p) => p.split('/')[4]);
  const dp = (await s3List('data/spot/daily/klines/', '/')).prefixes.map((p) => p.split('/')[4]);
  const mSet = new Set(mp), dSet = new Set(dp);
  const names = [...new Set([...mp, ...dp])];
  const ei = JSON.parse(await fetchRetry('https://api.binance.com/api/v3/exchangeInfo', 'text'));
  const info = new Map(ei.symbols.map((s) => [s.symbol, { base: s.baseAsset, quote: s.quoteAsset, status: s.status }]));
  const unmapped = names.filter((n) => !info.has(n));
  const byBase = new Map();
  for (const n of names) { const I = info.get(n); if (!I || I.quote === 'USDT') continue; if (!byBase.has(I.base)) byBase.set(I.base, []); byBase.get(I.base).push(n); }
  const kept = [];
  for (const s of U.symbols.filter((x) => !x.exclude)) {
    const st = JSON.parse(fs.readFileSync(path.join(BIG, 'spot1d_stats', s.symbol + '.json'), 'utf8'));
    if (!st.empty) kept.push({ symbol: s.symbol, base: s.base, usdtFirstBar: st.firstBar });
  }
  const ck = { verified: 0, noChecksum: 0, mismatch: [] };
  let lists = 0, downloads = 0;
  const firstOfPair = async (pair, limitMonth) => {
    let kind = 'monthly', keys = [];
    if (mSet.has(pair)) { keys = (await s3List(`data/spot/monthly/klines/${pair}/1d/`)).keys.map((k) => k.key.split('/').pop()); lists++; }
    let zips = keys.filter((f) => /\.zip$/.test(f)).sort();
    if (!zips.length && dSet.has(pair)) { kind = 'daily'; keys = (await s3List(`data/spot/daily/klines/${pair}/1d/`)).keys.map((k) => k.key.split('/').pop()); lists++; zips = keys.filter((f) => /\.zip$/.test(f)).sort(); }
    if (!zips.length) return { pair, none: true };
    for (const f of zips) { // normally the first file decides; continue only if it has no traded bar
      const mo = (f.match(/-(\d{4}-\d{2})(-\d{2})?\.zip$/) || [])[1]; if (!mo) continue;
      if (mo > limitMonth) return { pair, firstMonth: mo, laterThanUsdt: true };
      const r = await getZipChecked(`data/spot/${kind}/klines/${pair}/1d/${f}`, keys.includes(f + '.CHECKSUM')); downloads++;
      if (!r.buf) continue;
      if (r.checked) ck.verified++; else ck.noChecksum++; if (r.mismatch) ck.mismatch.push(f);
      for (const line of unzipOne(r.buf).split('\n')) {
        const x = line.trim().split(','); if (x.length < 9 || !/^\d/.test(x[0])) continue;
        let ms = +x[0]; if (ms > 1e14) ms = Math.floor(ms / 1000);
        if (+x[8] > 0) return { pair, firstBar: new Date(ms).toISOString().slice(0, 10) };
      }
    }
    return { pair, noTradedBar: true };
  };
  const out = [];
  await pool(kept, 8, async (k) => {
    const pairs = byBase.get(k.base) || [];
    const res = [];
    for (const p of pairs) res.push(await firstOfPair(p, k.usdtFirstBar.slice(0, 7)));
    const dated = res.filter((r) => r.firstBar).sort((a, b) => (a.firstBar < b.firstBar ? -1 : 1));
    const e = { symbol: k.symbol, base: k.base, usdtFirstBar: k.usdtFirstBar, otherPairs: pairs.length };
    if (dated.length && dated[0].firstBar < k.usdtFirstBar) {
      e.anyQuoteFirstBar = dated[0].firstBar; e.anyQuoteFirstPair = dated[0].pair;
      e.usdtLagDays = (Date.parse(k.usdtFirstBar) - Date.parse(dated[0].firstBar)) / DAY;
    } else { e.anyQuoteFirstBar = k.usdtFirstBar; e.anyQuoteFirstPair = k.symbol; e.usdtLagDays = 0; }
    out.push(e);
  });
  out.sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
  const lag = out.map((e) => e.usdtLagDays);
  const res = {
    built: new Date().toISOString(),
    note: 'Earliest Binance spot 1d bar of the base asset in any quote vs first USDT bar. Same-ticker reuse (e.g. old LUNA) can make anyQuoteFirstBar belong to a different coin; check usdtLagDays outliers by hand.',
    archiveSpotNames: names.length, archiveNamesNotInExchangeInfo: unmapped.length, archiveNamesNotInExchangeInfoList: unmapped.sort(),
    symbols: out.length, s3Lists: lists, zipDownloads: downloads, checksums: ck,
    usdtLagDays: { zero: lag.filter((x) => x === 0).length, d1_30: lag.filter((x) => x > 0 && x <= 30).length, d31_180: lag.filter((x) => x > 30 && x <= 180).length,
      d181_365: lag.filter((x) => x > 180 && x <= 365).length, gt365: lag.filter((x) => x > 365).length },
    minutes: +((Date.now() - t0) / 6e4).toFixed(1),
    bySymbol: out,
  };
  fs.writeFileSync(path.join(BIG, 'listing_any_quote.json'), JSON.stringify(res, null, 1));
  console.log(JSON.stringify({ ...res, bySymbol: undefined, archiveNamesNotInExchangeInfoList: undefined }));
})().catch((e) => { console.error(e); process.exit(1); });
