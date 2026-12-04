// Alt-base dataset, step 1: daily (1d) klines of every Binance SPOT pair quoted in USDT that ever had files in the public
// archive data.binance.vision (so delisted pairs are included), 2017-08-01 .. 2026-11-30 UTC (bar open time).
// Source: monthly zips data/spot/monthly/klines/<SYM>/1d/; daily zips data/spot/daily/klines/<SYM>/1d/ fill months
// without a monthly file and days missing inside a month. Every zip is checked against its .CHECKSUM (SHA-256).
// Symbol list: S3 listing of data/spot/monthly/klines/ and data/spot/daily/klines/ (delimiter '/'), names ending in USDT.
// Status: public api/v3/exchangeInfo (no key). delisted = status is not TRADING now, or the pair is absent from exchangeInfo.
// Excluded (not downloaded, listed in spot_universe.json with the reason): stablecoins / fiat / leveraged tokens.
// Output (exports/big/alt_base/, git-ignored):
//   spot1d/<SYM>.csv.gz  ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,taker_buy_quote_volume
//                        (ms = bar open time UTC, raw strings from the archive; leading/trailing zero-trade days removed)
//   spot1d_stats/<SYM>.json  per-symbol facts (files, checksums, gaps, zero-volume days, price jumps)
//   spot_universe.json   archive listing + exchangeInfo status + classification
// Raw zips are kept in memory only. At most 8 downloads in flight. Resumable: symbols with a stats file are skipped.
// Time cap: AB_MINUTES (default 170) - no new symbol is started after it. AB_REFRESH=1 rebuilds the universe listing.
// Usage (from research/csi/tradingview): node analysis/alt_base/fetch_spot1d.js
// Public data only; no keys, no trading endpoints.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { fetchRetry, s3List, unzipOne, getZipChecked, pool } = require('../wyckoff/lib_vision');

const BIG = path.join(__dirname, '..', '..', 'exports', 'big', 'alt_base');
const KD = path.join(BIG, 'spot1d'), SD = path.join(BIG, 'spot1d_stats');
fs.mkdirSync(KD, { recursive: true }); fs.mkdirSync(SD, { recursive: true });
const UFILE = path.join(BIG, 'spot_universe.json');
const LOG = path.join(BIG, 'log_spot.txt');
const DAY = 864e5;
const START = Date.UTC(2017, 7, 1), END = Date.UTC(2026, 11, 1); // open time in [START, END)
const LAST_MONTH = '2026-11';
const MINUTES = +(process.env.AB_MINUTES || 170);
const T_START = Date.now();
const log = (...a) => { const s = `[${new Date().toISOString()}] ${a.join(' ')}`; console.log(s); fs.appendFileSync(LOG, s + '\n'); };

// ---- classification -------------------------------------------------------------------------------------------
// Stablecoins (USD / EUR / gold-free pegged tokens) and fiat currencies traded as a "base" against USDT.
const STABLE = new Set(['USDC', 'BUSD', 'TUSD', 'PAX', 'USDP', 'DAI', 'FDUSD', 'USDS', 'USDSB', 'USDSOLD', 'SUSD', 'UST', 'USTC',
  'AEUR', 'EURI', 'XUSD', 'USD1', 'BFUSD', 'USDE', 'USDEB', 'RLUSD', 'RWUSD', 'PYUSD', 'GUSD', 'LUSD', 'USDD', 'USDJ', 'VAI', 'TUSDB', 'USDT',
  'KGST', 'U']);
const FIAT = new Set(['EUR', 'GBP', 'AUD', 'TRY', 'BRL', 'RUB', 'BIDR', 'IDRT', 'NGN', 'UAH', 'ZAR', 'PLN', 'RON', 'ARS', 'JPY', 'MXN',
  'COP', 'CZK', 'BKRW', 'KRW', 'CHF', 'CAD', 'NZD', 'SGD', 'HKD', 'INR', 'VND', 'IDR']);
// Gold-backed tokens are kept (not stablecoins in USD terms) but flagged.
const COMMODITY = new Set(['PAXG', 'XAUT']);
// Tokenized stocks / ETFs (Binance 2026 "...B" listings such as NVDAB, SPYB): exchangeInfo has no explicit flag; they are
// recognised as live pairs whose permission sets contain neither TRD_GRP_015 nor TRD_GRP_016 and whose
// PERCENT_PRICE_BY_SIDE band is 1.1 / 0.9 (all crypto pairs carry TRD_GRP_015 or _016). Checked by eye: 121 names, all stock/ETF tickers + "B".
function classify(sym, base, allBases, L) {
  if (STABLE.has(base)) return { exclude: 'stablecoin' };
  if (L && L.stockSig) return { exclude: 'tokenized_stock_or_etf' };
  if (FIAT.has(base)) return { exclude: 'fiat' };
  if (base === 'BULL' || base === 'BEAR') return { exclude: 'leveraged_token' };
  const m = base.match(/^(.+)(UP|DOWN|BULL|BEAR)$/);
  if (m && allBases.has(m[1])) return { exclude: 'leveraged_token' };
  if (COMMODITY.has(base)) return { exclude: null, flag: 'commodity_backed' };
  return { exclude: null };
}

// ---- universe ---------------------------------------------------------------------------------------------------
async function buildUniverse() {
  log('listing archive prefixes');
  const mp = (await s3List('data/spot/monthly/klines/', '/')).prefixes.map((p) => p.split('/')[4]);
  const dp = (await s3List('data/spot/daily/klines/', '/')).prefixes.map((p) => p.split('/')[4]);
  const monthlySet = new Set(mp), dailySet = new Set(dp);
  const names = [...new Set([...mp, ...dp])].filter((s) => /USDT$/.test(s) && s.length > 4).sort();
  log(`archive spot names: monthly ${mp.length}, daily ${dp.length}; ending in USDT: ${names.length}`);
  const ei = JSON.parse(await fetchRetry('https://api.binance.com/api/v3/exchangeInfo', 'text'));
  const live = {}; for (const s of ei.symbols) {
    const p = (s.permissionSets || []).flat(); const f = (s.filters || []).find((x) => x.filterType === 'PERCENT_PRICE_BY_SIDE');
    const stockSig = s.status === 'TRADING' && !p.includes('TRD_GRP_015') && !p.includes('TRD_GRP_016') && !!f && +f.bidMultiplierUp === 1.1 && +f.askMultiplierDown === 0.9;
    live[s.symbol] = { status: s.status, base: s.baseAsset, quote: s.quoteAsset, stockSig };
  }
  const eiUsdt = ei.symbols.filter((s) => s.quoteAsset === 'USDT').map((s) => s.symbol);
  const quoteMismatch = names.filter((n) => live[n] && live[n].quote !== 'USDT');
  const syms = names.filter((n) => !quoteMismatch.includes(n));
  const baseOf = (n) => (live[n] ? live[n].base : n.slice(0, -4));
  const allBases = new Set(syms.map(baseOf));
  const out = [];
  await pool(syms, 8, async (sym) => {
    const base = baseOf(sym); const cl = classify(sym, base, allBases, live[sym]);
    const L = live[sym]; const status = L ? L.status : 'ABSENT';
    const e = { symbol: sym, base, exchangeStatus: status, delisted: status !== 'TRADING', exclude: cl.exclude, flag: cl.flag || null,
      inMonthlyArchive: monthlySet.has(sym), inDailyArchive: dailySet.has(sym), monthly: [] };
    if (!cl.exclude && e.inMonthlyArchive) {
      const keys = (await s3List(`data/spot/monthly/klines/${sym}/1d/`)).keys.map((k) => k.key.split('/').pop());
      e.monthly = keys.filter((f) => /\.zip$/.test(f)).map((f) => ({ f, ck: keys.includes(f + '.CHECKSUM') }));
    }
    out.push(e);
  });
  out.sort((a, b) => (a.symbol < b.symbol ? -1 : 1));
  const notInArchive = eiUsdt.filter((s) => !names.includes(s));
  const U = { built: new Date().toISOString(), archiveSpotNamesMonthly: mp.length, archiveSpotNamesDaily: dp.length,
    usdtNames: names.length, quoteMismatch, exchangeInfoUsdtSymbols: eiUsdt.length, exchangeInfoUsdtNotInArchive: notInArchive,
    symbols: out };
  fs.writeFileSync(UFILE, JSON.stringify(U));
  log(`universe: ${out.length} USDT names, excluded ${out.filter((x) => x.exclude).length}, exchangeInfo USDT not in archive ${notInArchive.length}`);
  return U;
}

// ---- per symbol -------------------------------------------------------------------------------------------------
const ym = (t) => new Date(t).toISOString().slice(0, 7);
function parse(txt, bars, bad) {
  for (const line of txt.split('\n')) {
    const r = line.trim().split(','); if (r.length < 11 || !/^\d/.test(r[0])) continue;
    let ms = +r[0]; if (ms > 1e14) ms = Math.floor(ms / 1000); // archive switched to microseconds in 2025
    if (ms < START || ms >= END) continue;
    if (ms % DAY !== 0) { bad.offgrid++; continue; }
    const o = +r[1], h = +r[2], l = +r[3], c = +r[4];
    if (!(o > 0 && h > 0 && l > 0 && c > 0) || h < l) { bad.price++; continue; }
    if (bars.has(ms)) bad.dup++;
    bars.set(ms, [ms, r[1], r[2], r[3], r[4], r[5], r[7], r[8], r[9], r[10]]);
  }
}
async function doSymbol(s) {
  const sym = s.symbol; const bars = new Map(); const bad = { offgrid: 0, price: 0, dup: 0 };
  const ck = { verified: 0, noChecksum: 0, mismatch: [] };
  const get = async (key, hasCk) => { const r = await getZipChecked(key, hasCk); if (!r.buf) return null;
    if (r.checked) ck.verified++; else ck.noChecksum++; if (r.mismatch) ck.mismatch.push(key.split('/').pop()); return r.buf; };
  const months = new Set();
  for (const x of s.monthly) {
    const m = x.f.match(/-(\d{4})-(\d{2})\.zip$/); if (!m) continue;
    const t = Date.UTC(+m[1], +m[2] - 1, 1); if (t < START || t >= END) continue;
    const b = await get(`data/spot/monthly/klines/${sym}/1d/${x.f}`, x.ck); if (!b) continue;
    parse(unzipOne(b), bars, bad); months.add(`${m[1]}-${m[2]}`);
  }
  // months that need daily files
  const need = new Set();
  let keys = [...bars.keys()].sort((a, b) => a - b);
  if (!keys.length) { if (s.inDailyArchive) need.add('*'); }
  else {
    const f = keys[0], l = keys[keys.length - 1];
    for (let t = f; t <= l; t += DAY) if (!bars.has(t)) need.add(ym(t)); // missing days inside the range
    if (!s.delisted) { // a live pair: months after the last monthly file up to the last month of the window
      for (let t = Date.UTC(new Date(l).getUTCFullYear(), new Date(l).getUTCMonth() + 1, 1); t < END; t = Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1)) need.add(ym(t));
      if (ym(l) === LAST_MONTH && l < END - DAY) need.add(LAST_MONTH);
    }
  }
  const dailyUsed = [];
  for (const mo of [...need].sort()) {
    if (mo !== '*' && !s.inDailyArchive) break;
    const prefix = mo === '*' ? `data/spot/daily/klines/${sym}/1d/` : `data/spot/daily/klines/${sym}/1d/${sym}-1d-${mo}`;
    const ks = (await s3List(prefix)).keys.map((k) => k.key.split('/').pop());
    for (const f of ks.filter((x) => /\.zip$/.test(x))) {
      const d = f.match(/-(\d{4}-\d{2}-\d{2})\.zip$/); if (!d) continue;
      const t = Date.parse(d[1] + 'T00:00:00Z'); if (t < START || t >= END || bars.has(t)) continue;
      const b = await get(`data/spot/daily/klines/${sym}/1d/${f}`, ks.includes(f + '.CHECKSUM')); if (!b) continue;
      parse(unzipOne(b), bars, bad); dailyUsed.push(d[1]);
    }
  }
  keys = [...bars.keys()].sort((a, b) => a - b);
  const rawRows = keys.length;
  // trim leading / trailing days without a single trade (pair halted or not yet open)
  let a = 0, z = keys.length - 1;
  while (a <= z && +bars.get(keys[a])[7] === 0) a++;
  while (z >= a && +bars.get(keys[z])[7] === 0) z--;
  const trimmedLeading = a, trimmedTrailing = keys.length - 1 - z;
  keys = keys.slice(a, z + 1);
  const st = { symbol: sym, base: s.base, exchangeStatus: s.exchangeStatus, delisted: s.delisted, flag: s.flag,
    monthlyFiles: months.size, dailyFilesUsed: dailyUsed.length, klineChecksums: ck, badRows: bad, rawRows,
    trimmedLeadingZeroTradeDays: trimmedLeading, trimmedTrailingZeroTradeDays: trimmedTrailing, rows: keys.length };
  if (!keys.length) { st.empty = true; fs.writeFileSync(path.join(SD, sym + '.json'), JSON.stringify(st, null, 1)); return st; }
  const gaps = [], zeroTradeDays = [], zeroVolDays = [], jumps = [];
  const lines = ['ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,taker_buy_quote_volume'];
  let hEqL = 0, tbGtV = 0, hiBad = 0, loBad = 0;
  for (let i = 0; i < keys.length; i++) {
    const r = bars.get(keys[i]); lines.push(r.join(','));
    const o = +r[1], h = +r[2], l = +r[3], c = +r[4], v = +r[5];
    if (+r[7] === 0) zeroTradeDays.push(keys[i]); if (v === 0) zeroVolDays.push(keys[i]);
    if (h === l) hEqL++; if (+r[8] > v * (1 + 1e-9)) tbGtV++;
    if (h < Math.max(o, c) * (1 - 1e-12)) hiBad++; if (l > Math.min(o, c) * (1 + 1e-12)) loBad++;
    if (i > 0) {
      const d = (keys[i] - keys[i - 1]) / DAY - 1;
      if (d > 0) gaps.push({ from: new Date(keys[i - 1] + DAY).toISOString().slice(0, 10), days: d });
      const pc = +bars.get(keys[i - 1])[4];
      if (Math.max(o / pc, pc / o) >= 1.5) jumps.push({ date: new Date(keys[i]).toISOString().slice(0, 10), prevClose: pc, open: o, gapDaysBefore: d });
    }
  }
  const runs = []; // runs of consecutive zero-trade days inside the series
  for (let i = 0; i < zeroTradeDays.length; i++) {
    if (i === 0 || zeroTradeDays[i] - zeroTradeDays[i - 1] !== DAY) runs.push({ from: new Date(zeroTradeDays[i]).toISOString().slice(0, 10), days: 1 });
    else runs[runs.length - 1].days++;
  }
  Object.assign(st, {
    firstBar: new Date(keys[0]).toISOString().slice(0, 10), lastBar: new Date(keys[keys.length - 1]).toISOString().slice(0, 10),
    spanDays: (keys[keys.length - 1] - keys[0]) / DAY + 1, missingDays: gaps.reduce((x, g) => x + g.days, 0), gapCount: gaps.length,
    gaps, gap7d: gaps.filter((g) => g.days >= 7), openJumps50pct: jumps,
    innerZeroTradeDays: zeroTradeDays.length, innerZeroTradeRuns: runs, innerZeroVolumeDays: zeroVolDays.length,
    highEqLowDays: hEqL, takerBuyGtVolumeDays: tbGtV, highBelowOC: hiBad, lowAboveOC: loBad,
    dailyFilesUsedList: dailyUsed.length <= 40 ? dailyUsed : dailyUsed.slice(0, 40).concat(['...']),
  });
  fs.writeFileSync(path.join(KD, sym + '.csv.gz'), zlib.gzipSync(lines.join('\n') + '\n'));
  fs.writeFileSync(path.join(SD, sym + '.json'), JSON.stringify(st, null, 1));
  return st;
}

(async () => {
  const U = fs.existsSync(UFILE) && !process.env.AB_REFRESH ? JSON.parse(fs.readFileSync(UFILE, 'utf8')) : await buildUniverse();
  const only = process.env.AB_ONLY ? process.env.AB_ONLY.split(',') : null;
  const todo = U.symbols.filter((s) => !s.exclude && (!only || only.includes(s.symbol)) && !fs.existsSync(path.join(SD, s.symbol + '.json')));
  log(`kept ${U.symbols.filter((s) => !s.exclude).length}, to do ${todo.length}`);
  let done = 0, stopped = 0;
  await pool(todo, 8, async (s) => {
    if ((Date.now() - T_START) / 6e4 > MINUTES) { stopped++; return; }
    try { const st = await doSymbol(s); done++;
      if (done % 25 === 0 || done === todo.length) log(`done ${done}/${todo.length} last ${s.symbol} rows ${st.rows} ck ${st.klineChecksums.verified}/${st.klineChecksums.mismatch.length} elapsed ${((Date.now() - T_START) / 6e4).toFixed(1)} min`);
    } catch (e) { log('ERROR', s.symbol, e.message); }
  });
  log(`finished: done ${done}, not started (time cap) ${stopped}`);
})().catch((e) => { log('FATAL', e.stack || e.message); process.exit(1); });
