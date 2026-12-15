#!/usr/bin/env node
// Step 1 of the multi-wallet accumulation dataset: which Binance coins (spot USDT or USDT perps, incl. delisted) are
// ERC-20 tokens on Ethereum mainnet, plus a causal liquidity rank from Binance daily quote volume.
// Inputs: exports/big/alt_base/manifest.json, spot1d/*.csv.gz, perp1d/*.csv.gz (Binance public archive).
// Public keyless sources: CoinGecko coins/list?include_platform=true, exchanges/binance/tickers, coins/markets;
// Ethereum JSON-RPC eth_getCode / eth_call symbol(), decimals(), totalSupply().
// No returns or outcomes are computed here. Information only, no keys, no orders.
// Output: exports/big/whale_accum/universe.json, liquidity_rank.json, cg_*.json caches, universe.log
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const L = require('./lib');

const AB = path.join(L.ROOT, 'exports', 'big', 'alt_base');
const OUT = L.OUT;
fs.mkdirSync(OUT, { recursive: true });
const log = L.mkLogger(path.join(OUT, 'universe.log'));
const CG = 'https://api.coingecko.com/api/v3';
const WHALE_CG_CACHE = path.join(L.ROOT, 'whales', 'coingecko_cache.json'); // read only

// --- exclusions (by CoinGecko id) ---
const STABLE_IDS = new Set(['tether', 'usd-coin', 'dai', 'first-digital-usd', 'true-usd', 'binance-usd', 'paxos-standard', 'paypal-usd',
  'ethena-usde', 'usds', 'eurc', 'tether-eurt', 'liquity-usd', 'frax', 'gemini-dollar', 'stasis-eurs', 'nusd', 'terrausd', 'usdd',
  'usd1-wlfi', 'ripple-usd', 'global-dollar', 'falcon-finance', 'resolv-usr', 'sky-dollar', 'agora-dollar', 'euro-coin', 'magic-internet-money',
  'origin-dollar', 'fei-usd', 'alchemix-usd', 'susd', 'nusd', 'husd', 'paxos-standard', 'usdb', 'anchored-coins-eur', 'savings-dai', 'ethena-staked-usde']);
const WRAPPED_IDS = new Set(['wrapped-bitcoin', 'weth', 'staked-ether', 'wrapped-steth', 'wrapped-beacon-eth', 'coinbase-wrapped-staked-eth',
  'rocket-pool-eth', 'binance-eth', 'renbtc', 'huobi-btc', 'tbtc', 'coinbase-wrapped-btc', 'frax-ether', 'staked-frax-ether', 'mantle-staked-ether',
  'wrapped-eeth', 'ether-fi-staked-eth', 'kelp-dao-restaked-eth', 'binance-peg-weth', 'pax-gold', 'tether-gold', 'wrapped-ether-mantle-bridge']);
const STABLE_SYMBOLS = new Set(['USDT', 'USDC', 'DAI', 'FDUSD', 'TUSD', 'BUSD', 'USDP', 'PYUSD', 'USDE', 'USDS', 'EURC', 'EURI', 'AEUR', 'USD1',
  'RLUSD', 'XUSD', 'BFUSD', 'SUSD', 'UST', 'USTC', 'PAX', 'USDSB', 'USDEB', 'RWUSD', 'KGST', 'U', 'USDD', 'LUSD', 'GUSD']);
const WRAPPED_SYMBOLS = new Set(['WBTC', 'WETH', 'STETH', 'WSTETH', 'WBETH', 'BETH', 'CBETH', 'RETH', 'PAXG', 'XAUT', 'TBTC', 'RENBTC', 'CBBTC', 'BTC', 'ETH']);

// Manual review of the weaker mapping methods (symbol_unique, mcap_dominant) on 2026-12-04: these map to a different coin
// than the one Binance listed (CoinGecko symbol of the real coin changed or the real coin left CoinGecko).
const MANUAL_REJECT = {
  TCT: 'wrong_mapping: Binance TCT = TokenClub (delisted 2022); CoinGecko symbol TCT now = tectum-cash-token',
  IRIS: 'wrong_mapping: Binance IRIS = IRISnet (Cosmos chain); picked i-r-i-s',
  BURGER: 'wrong_mapping: Binance BURGER = BurgerCities (BNB chain); picked crypto-burger',
  PNT: 'wrong_mapping: Binance PNT = pNetwork; picked pheasant-network',
  TON: 'wrong_mapping: Binance TON = Toncoin (own chain, CoinGecko symbol now TONCOIN); picked tokamak-network',
  BEAM: 'wrong_mapping: Binance BEAM (2019-2024) = Beam privacy coin (own chain); picked beam-2 (Merit Circle, listed as BEAMX)',
  QUICK: 'activity_mainly_other_chain: QuickSwap trades on Polygon; the Ethereum contract is the legacy/bridge side',
};

let cgLast = 0;
async function cgGet(url, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const wait = cgLast + 7000 - Date.now(); if (wait > 0) await L.sleep(wait);
    cgLast = Date.now();
    let res, text;
    try { res = await fetch(url, { headers: { 'user-agent': L.UA, accept: 'application/json' }, signal: AbortSignal.timeout(60000) }); text = await res.text(); }
    catch (e) { log(`CG network error ${e.message}, retry`); await L.sleep(15000); continue; }
    if (res.status === 429) { log('CG 429, waiting 70 s'); await L.sleep(70000); continue; }
    if (res.status >= 500) { log(`CG HTTP ${res.status}, retry`); await L.sleep(20000); continue; }
    if (res.status !== 200) throw new Error(`CG HTTP ${res.status} ${text.slice(0, 200)}`);
    return JSON.parse(text);
  }
  throw new Error('CG retries exhausted ' + url);
}
function cached(file, maxAgeH) {
  try { const st = fs.statSync(file); if ((Date.now() - st.mtimeMs) / 3600e3 < maxAgeH) return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { /* none */ }
  return null;
}

function readCsvGz(f) {
  const t = zlib.gunzipSync(fs.readFileSync(f)).toString('utf8').trim().split('\n');
  const h = t[0].split(','); const iMs = h.indexOf('ms'), iQ = h.indexOf('quote_volume'), iC = h.indexOf('close');
  return t.slice(1).map((l) => { const c = l.split(','); return { ms: +c[iMs], qv: +c[iQ], close: +c[iC] }; });
}
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

(async () => {
  const man = JSON.parse(fs.readFileSync(path.join(AB, 'manifest.json'), 'utf8'));
  // ---------- 1. Binance bases ----------
  const bases = {}; // canonical base -> info
  for (const s of man.spotSymbols) {
    if (!s.rows) continue;
    bases[s.base] = bases[s.base] || { base: s.base, spot: null, perp: [] };
    bases[s.base].spot = { symbol: s.symbol, delisted: s.delisted, firstBar: s.firstBar, lastBar: s.lastBar, flag: s.flag || null };
  }
  for (const p of man.perpSymbols) {
    let base, mult = 1;
    if (p.spot) base = p.spot.replace(/USDT$/, '');
    else {
      base = p.symbol.replace(/USDT$/, '');
    }
    const m = p.symbol.replace(/USDT$/, '').match(/^(1000000|1000|1M)(.+)$/);
    if (m && (!p.spot || p.spot !== p.symbol)) { mult = m[1] === '1000000' || m[1] === '1M' ? 1e6 : 1e3; if (!p.spot) base = m[2]; }
    bases[base] = bases[base] || { base, spot: null, perp: [] };
    bases[base].perp.push({ symbol: p.symbol, delisted: p.delisted, firstDay: p.firstDay, lastDay: p.lastDay, mult });
  }
  log(`Binance bases: ${Object.keys(bases).length} (spot symbols ${man.spotSymbols.length}, perp symbols ${man.perpSymbols.length})`);

  // ---------- 2. daily quote volume per base and causal monthly liquidity rank ----------
  const dayQV = {}; const lastClose = {};
  for (const b of Object.values(bases)) {
    const m = new Map();
    const files = [];
    if (b.spot) files.push({ f: path.join(AB, 'spot1d', b.spot.symbol + '.csv.gz'), mult: 1 });
    for (const p of b.perp) files.push({ f: path.join(AB, 'perp1d', p.symbol + '.csv.gz'), mult: p.mult });
    for (const { f, mult } of files) {
      if (!fs.existsSync(f)) continue;
      for (const r of readCsvGz(f)) {
        if (!(r.qv >= 0)) continue;
        const d = ymd(r.ms); m.set(d, (m.get(d) || 0) + r.qv);
        if (d === '2026-11-30') lastClose[b.base] = r.close / mult; // price per one token
      }
    }
    dayQV[b.base] = m;
  }
  const months = [];
  for (let y = 2021; y <= 2026; y++) for (let mo = 1; mo <= 12; mo++) months.push(`${y}-${String(mo).padStart(2, '0')}`);
  const liq = { method: 'For each calendar month M: median of daily Binance quote volume (spot USDT + USDT-perp, USDT) over the 30 UTC days ending the day before M starts (needs >= 15 days with data). pct = percentile rank (0 = least liquid, 1 = most liquid) among all Binance bases with a value for M. Uses only data before M (causal).',
    months: {}, byBase: {} };
  for (const M of months) {
    const start = Date.parse(M + '-01T00:00:00Z');
    const vals = [];
    for (const [base, m] of Object.entries(dayQV)) {
      const arr = [];
      for (let k = 1; k <= 30; k++) { const v = m.get(ymd(start - k * 86400e3)); if (v != null) arr.push(v); }
      if (arr.length < 15) continue;
      arr.sort((a, b) => a - b); const med = arr[Math.floor(arr.length / 2)];
      vals.push([base, med]);
    }
    vals.sort((a, b) => a[1] - b[1]);
    liq.months[M] = vals.length;
    vals.forEach(([base, med], i) => {
      (liq.byBase[base] = liq.byBase[base] || {})[M] = { medQV: Math.round(med), pct: vals.length > 1 ? +(i / (vals.length - 1)).toFixed(4) : 0.5 };
    });
  }
  // summary over 2022-01 .. 2026-11 (study window) - descriptive ordering only
  const summary = {};
  for (const [base, mm] of Object.entries(liq.byBase)) {
    const ps = Object.entries(mm).filter(([M]) => M >= '2022-01' && M <= '2026-11').map(([, v]) => v.pct).sort((a, b) => a - b);
    const qs = Object.entries(mm).filter(([M]) => M >= '2022-01' && M <= '2026-11').map(([, v]) => v.medQV).sort((a, b) => a - b);
    if (ps.length) summary[base] = { months: ps.length, medianPct: ps[Math.floor(ps.length / 2)], medianQV: qs[Math.floor(qs.length / 2)] };
  }
  liq.summary = summary;
  L.writeJson(path.join(OUT, 'liquidity_rank.json'), liq, false);
  log(`liquidity rank: ${Object.keys(liq.byBase).length} bases with >= 1 month, ${Object.keys(summary).length} inside 2022-01..2026-11`);

  // ---------- 3. CoinGecko mapping ----------
  let list = cached(path.join(OUT, 'cg_coins_list.json'), 24 * 7);
  if (!list) { log('fetch CoinGecko coins/list?include_platform=true'); list = await cgGet(`${CG}/coins/list?include_platform=true`); L.writeJson(path.join(OUT, 'cg_coins_list.json'), list, false); }
  log(`CoinGecko coins: ${list.length}`);
  const byId = new Map(list.map((c) => [c.id, c]));
  const bySym = new Map();
  for (const c of list) { const k = String(c.symbol || '').toUpperCase(); if (!bySym.has(k)) bySym.set(k, []); bySym.get(k).push(c); }

  let tick = cached(path.join(OUT, 'cg_binance_tickers.json'), 24 * 7);
  if (!tick) {
    tick = [];
    for (let page = 1; page < 60; page++) {
      const j = await cgGet(`${CG}/exchanges/binance/tickers?page=${page}&depth=false`);
      if (!j.tickers || !j.tickers.length) break;
      for (const t of j.tickers) tick.push({ base: t.base, target: t.target, coin_id: t.coin_id, target_coin_id: t.target_coin_id, last: t.last, usd: t.converted_last && t.converted_last.usd });
      log(`binance tickers page ${page}: ${j.tickers.length}`);
    }
    L.writeJson(path.join(OUT, 'cg_binance_tickers.json'), tick, false);
  }
  const tickerIds = new Map();
  for (const t of tick) { const k = String(t.base).toUpperCase(); if (!tickerIds.has(k)) tickerIds.set(k, new Set()); if (t.coin_id) tickerIds.get(k).add(t.coin_id); }
  log(`Binance tickers on CoinGecko: ${tick.length}, bases ${tickerIds.size}`);

  // candidate CG ids per base
  const mapping = {};
  const needMarkets = new Set();

  for (const b of Object.values(bases)) {
    const B = b.base.toUpperCase();
    const ids = tickerIds.get(B);
    if (ids && ids.size === 1) { mapping[b.base] = { method: 'binance_ticker', id: [...ids][0] }; continue; }
    if (ids && ids.size > 1) { mapping[b.base] = { method: 'ambiguous_ticker', candidates: [...ids] }; ids.forEach((x) => needMarkets.add(x)); continue; }
    const c = bySym.get(B) || [];
    if (c.length === 0) { mapping[b.base] = { method: 'unmapped', candidates: [] }; continue; }
    if (c.length === 1) { mapping[b.base] = { method: 'symbol_unique', id: c[0].id }; continue; }
    mapping[b.base] = { method: 'symbol_ambiguous', candidates: c.map((x) => x.id) };
    if (c.length <= 60) c.forEach((x) => needMarkets.add(x.id));
  }
  // markets (price, supply) for mapped ids with an ethereum contract and for price-match candidates
  for (const [base, mp] of Object.entries(mapping)) if (mp.id && byId.get(mp.id) && byId.get(mp.id).platforms && byId.get(mp.id).platforms.ethereum) needMarkets.add(mp.id);
  let markets = cached(path.join(OUT, 'cg_markets.json'), 24 * 3) || {};
  const missing = [...needMarkets].filter((id) => !(id in markets));
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    const j = await cgGet(`${CG}/coins/markets?vs_currency=usd&ids=${chunk.join(',')}&per_page=250&page=1`);
    for (const id of chunk) markets[id] = null;
    for (const r of j) markets[r.id] = { price: r.current_price, mcap: r.market_cap, vol: r.total_volume, total_supply: r.total_supply, circulating_supply: r.circulating_supply, max_supply: r.max_supply, last_updated: r.last_updated };
    log(`markets ${Math.min(i + 100, missing.length)}/${missing.length}`);
    L.writeJson(path.join(OUT, 'cg_markets.json'), markets, false);
  }
  // resolve ambiguous symbols by price match (only coins still trading on Binance on 2026-11-30)
  for (const [base, mp] of Object.entries(mapping)) {
    if (!['symbol_ambiguous', 'ambiguous_ticker'].includes(mp.method) || lastClose[base] == null) continue;
    const px = lastClose[base];
    const ok = mp.candidates.filter((id) => markets[id] && markets[id].price > 0 && Math.abs(Math.log(markets[id].price / px)) < Math.log(1.25));
    mp.binanceClose = px;
    if (ok.length === 1) { mp.method = 'price_match'; mp.id = ok[0]; mp.cgPrice = markets[ok[0]].price; }
    else mp.priceMatches = ok;
  }
  // still ambiguous: accept the candidate whose CoinGecko market cap (fallback 24h volume) is >= 20x every other candidate
  // (flag mcap_dominant; the on-chain symbol must still match). Others stay ambiguous and are dropped.
  for (const [base, mp] of Object.entries(mapping)) {
    if (!['symbol_ambiguous', 'ambiguous_ticker'].includes(mp.method) || mp.candidates.length > 60) continue;
    const sc = mp.candidates.map((id) => [id, markets[id] ? (markets[id].mcap || markets[id].vol || 0) : 0]).sort((a, b) => b[1] - a[1]);
    if (sc.length >= 2 && sc[0][1] > 0 && sc[0][1] >= 20 * sc[1][1]) { mp.method = 'mcap_dominant'; mp.id = sc[0][0]; mp.dominance = sc[1][1] > 0 ? +(sc[0][1] / sc[1][1]).toFixed(1) : null; }
  }

  // ---------- 4. Ethereum contract checks ----------
  const universe = [];
  const prev = L.readJson(path.join(OUT, 'universe.json'), null);
  const prevChk = new Map(((prev && prev.tokens) || []).filter((t) => t.chain_check).map((t) => [t.contract, t.chain_check]));
  for (const b of Object.values(bases)) {
    const mp = mapping[b.base];
    const e = { base: b.base, spot: b.spot, perp: b.perp, delisted: !((b.spot && !b.spot.delisted) || b.perp.some((p) => !p.delisted)),
      cg_method: mp.method, cg_id: mp.id || null, cg_candidates: mp.candidates || undefined, include: false, reason: null, flags: [] };
    if (b.spot && b.spot.flag) e.flags.push(b.spot.flag);
    const lastTrade = [b.spot && b.spot.lastBar, ...b.perp.map((p) => p.lastDay)].filter(Boolean).sort().pop();
    const firstTrade = [b.spot && b.spot.firstBar, ...b.perp.map((p) => p.firstDay)].filter(Boolean).sort()[0];
    e.binanceFirst = firstTrade; e.binanceLast = lastTrade;
    e.liquidity = summary[b.base] || null;
    universe.push(e);
    if (!mp.id) { e.reason = mp.method === 'unmapped' ? 'no_coingecko_symbol' : 'ambiguous_mapping'; continue; }
    if (MANUAL_REJECT[b.base]) { e.reason = 'manual_reject'; e.manual = MANUAL_REJECT[b.base]; continue; }
    const coin = byId.get(mp.id);
    e.cg_symbol = coin.symbol; e.cg_name = coin.name;
    e.platforms = Object.keys(coin.platforms || {}).filter((k) => coin.platforms[k]);
    const contract = coin.platforms && coin.platforms.ethereum ? coin.platforms.ethereum.toLowerCase() : null;
    if (STABLE_IDS.has(mp.id) || STABLE_SYMBOLS.has(b.base.toUpperCase())) { e.reason = 'stablecoin'; e.contract = contract; continue; }
    if (WRAPPED_IDS.has(mp.id) || WRAPPED_SYMBOLS.has(b.base.toUpperCase())) { e.reason = 'wrapped_major_or_commodity'; e.contract = contract; continue; }
    if (!contract || !/^0x[0-9a-f]{40}$/.test(contract)) { e.reason = 'no_ethereum_contract'; continue; }
    e.contract = contract;
    if (lastTrade && lastTrade < '2022-01-01') { e.reason = 'binance_trading_ended_before_2022'; continue; }
    // on-chain verification
    let chk = prevChk.get(contract);
    if (!chk) {
      chk = {};
      try {
        const code = await L.rpc('eth_getCode', [contract, 'latest']); chk.codeBytes = (code.length - 2) / 2;
        if (chk.codeBytes > 0) {
          const call = async (data) => { try { return await L.rpc('eth_call', [{ to: contract, data }, 'latest']); } catch (er) { return null; } };
          chk.symbol = L.decodeString(await call('0x95d89b41'));
          const d = await call('0x313ce567'); chk.decimals = d && d.length >= 66 ? Number(BigInt(d.slice(0, 66))) : null;
          const ts = await call('0x18160ddd'); chk.totalSupplyRaw = ts && ts.length >= 66 ? BigInt(ts.slice(0, 66)).toString() : null;
        }
      } catch (er) { chk.error = er.message.slice(0, 160); }
      chk.checked_at = new Date().toISOString();
    }
    e.chain_check = chk;
    if (!chk.codeBytes) { e.reason = chk.error ? 'rpc_error' : 'no_code_at_contract'; continue; }
    if (chk.decimals == null || chk.decimals > 36) { e.reason = 'not_erc20_decimals'; continue; }
    const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const symOk = [norm(b.base), norm(coin.symbol)].some((x) => x && (norm(chk.symbol) === x || norm(chk.symbol) === x + 'V2'));
    if (!symOk) e.flags.push(`onchain_symbol_${chk.symbol}`);
    if (!symOk && mp.method !== 'binance_ticker') { e.reason = 'onchain_symbol_mismatch'; continue; }
    // supply on Ethereum vs CoinGecko total supply (main supply on another chain?)
    const mk = markets[mp.id];
    const ethSupply = chk.totalSupplyRaw ? Number(BigInt(chk.totalSupplyRaw)) / 10 ** chk.decimals : null;
    const cgSupply = mk ? (mk.total_supply || mk.max_supply || mk.circulating_supply) : null;
    e.supply = { ethereum: ethSupply, coingecko_total: cgSupply, ratio: ethSupply != null && cgSupply ? +(ethSupply / cgSupply).toFixed(4) : null };
    if (e.supply.ratio != null && e.supply.ratio < 0.5) { e.reason = 'main_supply_other_chain'; continue; }
    if (e.supply.ratio == null) e.flags.push('supply_ratio_unknown');
    if (!e.liquidity) { e.reason = 'no_binance_volume_in_window'; continue; }
    e.include = true;
  }
  // order: ascending liquidity within quartiles, interleaved so the low end comes first but all quartiles are covered
  const inc = universe.filter((e) => e.include).sort((a, b) => a.liquidity.medianPct - b.liquidity.medianPct);
  const qn = 4; const qs = Array.from({ length: qn }, () => []);
  inc.forEach((e, i) => { e.liqQuartile = Math.min(qn, 1 + Math.floor((i * qn) / inc.length)); qs[e.liqQuartile - 1].push(e); });
  const pattern = [1, 1, 2, 1, 2, 3, 1, 2, 3, 4];
  const order = []; let guard = 0;
  while (order.length < inc.length && guard++ < 100000) for (const q of pattern) { const e = qs[q - 1].shift(); if (e) order.push(e); }
  order.forEach((e, i) => { e.fetchOrder = i + 1; });
  const reasons = {}; universe.forEach((e) => { const k = e.include ? 'included' : e.reason; reasons[k] = (reasons[k] || 0) + 1; });
  const methods = {}; universe.filter((e) => e.include).forEach((e) => { methods[e.cg_method] = (methods[e.cg_method] || 0) + 1; });
  L.writeJson(path.join(OUT, 'universe.json'), { built: new Date().toISOString(), counts: reasons, includedByMethod: methods,
    quartilePattern: pattern, tokens: universe.sort((a, b) => (a.fetchOrder || 1e9) - (b.fetchOrder || 1e9) || a.base.localeCompare(b.base)) });
  log(`universe: ${JSON.stringify(reasons)}; included by method ${JSON.stringify(methods)}`);
  log(`rpc calls ${L.stats.calls}, errors ${L.stats.errors}`);
})().catch((e) => { log('FATAL ' + (e.stack || e.message)); process.exit(1); });
