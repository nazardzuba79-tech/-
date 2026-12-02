#!/usr/bin/env node
// PART A step 2: token identity + historical daily closes.
// Reads the backfilled logs, finds the tokens that could enter a flow (watched non-exchange side, not stablecoin,
// not wrapped/staked ETH/BTC, not the wallet's own token, not an inflow to an "unsolicited_inflows" wallet), maps each
// contract to a CoinGecko coin id with whales/coingecko_cache.json (as watch.js does; tokens without an id are unpriced,
// as in watch.js), then downloads public daily candles 2025-05-25..now from Binance spot (USDT, USDC, FDUSD), Bybit spot
// (USDT, USDC), OKX spot (USDT, USDC, USD, bar 1Dutc) and Coinbase (USD, USDC, USDT, granularity 86400).
// Same-ticker check (watch.js rule, 10%): a pair is accepted for a token only if its latest close is within 10% of the
// CoinGecko price of that exact contract (current price if the pair still trades; for a pair whose candles stopped
// before 2026-12-01, the CoinGecko daily price on its last candle day, keyless market_chart, last 365 days only;
// older stops cannot be checked and the pair is refused).
// Output: exports/big/combo/prices_daily.json. Information only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'exports', 'big', 'combo');
const WALLETS = path.join(ROOT, 'whales', 'wallets.json');
const CG_MAP = path.join(ROOT, 'whales', 'coingecko_cache.json');
const TOKEN_CACHE = path.join(ROOT, 'whales', 'token_cache.json');
const PRICES = path.join(OUT, 'prices_daily.json');
const PRICE_CACHE_DIR = path.join(OUT, 'candles');
const START_MS = Date.parse('2025-05-25T00:00:00Z');
const UA = 'whale-research/1.0 (research, no trading)';
const CG_PLATFORM = { ethereum: 'ethereum', arbitrum: 'arbitrum-one' };
const EXCHANGES = ['binance', 'bybit', 'okx', 'coinbase'];
const EX_QUOTES = { binance: ['USDT', 'USDC', 'FDUSD'], bybit: ['USDT', 'USDC'], okx: ['USDT', 'USDC', 'USD'], coinbase: ['USD', 'USDC', 'USDT'] };
const TOL = 0.1;
// Wrapped / bridged / staked BTC symbols (the plan excludes wrapped or staked ETH and BTC; wallets.json lists only ETH ones).
const WRAPPED_BTC = ['WBTC', 'CBBTC', 'TBTC', 'LBTC', 'SOLVBTC', 'FBTC', 'EBTC', 'UNIBTC', 'PUMPBTC', 'BTCB', 'XSOLVBTC', 'KBTC', 'RENBTC', 'HBTC', 'SBTC', 'ENZOBTC', 'UBTC'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
function readJson(f, fb) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return fb; } }
const last = {};
async function httpJson(url, host, gapMs, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    const w = (last[host] || 0) + gapMs - Date.now(); if (w > 0) await sleep(w); last[host] = Date.now();
    try {
      const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.status === 429) { lastErr = new Error('HTTP 429'); await sleep(30000 * (i + 1)); continue; }
      const txt = await r.text();
      let j; try { j = JSON.parse(txt); } catch (e) { lastErr = new Error(`HTTP ${r.status} non-json`); await sleep(3000); continue; }
      if (r.status >= 500) { lastErr = new Error(`HTTP ${r.status}`); await sleep(3000 * (i + 1)); continue; }
      return { status: r.status, j };
    } catch (e) { lastErr = e; await sleep(3000 * (i + 1)); }
  }
  throw lastErr;
}

// ---------- candle fetchers: return [{d:'YYYY-MM-DD', c:close}] ascending, [] if the pair does not exist ----------
async function binance(base, q) {
  const { status, j } = await httpJson(`https://api.binance.com/api/v3/klines?symbol=${base}${q}&interval=1d&startTime=${START_MS}&limit=1000`, 'binance', 250);
  if (status !== 200 || !Array.isArray(j)) return [];
  return j.map((k) => ({ d: day(k[0]), c: parseFloat(k[4]) }));
}
async function bybit(base, q) {
  const out = []; let end = Date.now();
  for (let p = 0; p < 4; p++) {
    const { j } = await httpJson(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${base}${q}&interval=D&start=${START_MS}&end=${end}&limit=1000`, 'bybit', 250);
    if (!j || j.retCode !== 0 || !j.result || !Array.isArray(j.result.list) || !j.result.list.length) break;
    const rows = j.result.list.map((k) => ({ t: +k[0], c: parseFloat(k[4]) }));
    out.push(...rows); const minT = Math.min(...rows.map((r) => r.t));
    if (rows.length < 1000 || minT <= START_MS) break; end = minT - 1;
  }
  const m = new Map(); for (const r of out) m.set(r.t, r.c);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, c]) => ({ d: day(t), c }));
}
async function okx(base, q) {
  const out = []; let after = '';
  for (let p = 0; p < 12; p++) {
    const { j } = await httpJson(`https://www.okx.com/api/v5/market/history-candles?instId=${base}-${q}&bar=1Dutc&limit=100${after ? '&after=' + after : ''}`, 'okx', 250);
    if (!j || String(j.code) !== '0' || !Array.isArray(j.data) || !j.data.length) break;
    const rows = j.data.map((k) => ({ t: +k[0], c: parseFloat(k[4]) }));
    out.push(...rows); const minT = Math.min(...rows.map((r) => r.t));
    if (minT <= START_MS) break; after = String(minT);
  }
  const m = new Map(); for (const r of out) if (r.t >= START_MS) m.set(r.t, r.c);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, c]) => ({ d: day(t), c }));
}
async function coinbase(base, q) {
  const out = []; const step = 300 * 86400000;
  for (let s = START_MS; s < Date.now(); s += step) {
    const e = Math.min(Date.now(), s + step - 86400000);
    const { status, j } = await httpJson(`https://api.exchange.coinbase.com/products/${base}-${q}/candles?granularity=86400&start=${new Date(s).toISOString()}&end=${new Date(e).toISOString()}`, 'coinbase', 350);
    if (status !== 200 || !Array.isArray(j)) { if (s === START_MS) return []; continue; }
    for (const k of j) out.push({ t: k[0] * 1000, c: +k[4] });
  }
  const m = new Map(); for (const r of out) m.set(r.t, r.c);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([t, c]) => ({ d: day(t), c }));
}
const FETCH = { binance, bybit, okx, coinbase };
async function candles(ex, base, q) {
  fs.mkdirSync(PRICE_CACHE_DIR, { recursive: true });
  const f = path.join(PRICE_CACHE_DIR, `${ex}_${base}_${q}.json`.replace(/[^A-Za-z0-9_.-]/g, '_'));
  const c = readJson(f, null); if (c) return c;
  const rows = await FETCH[ex](base, q);
  fs.writeFileSync(f, JSON.stringify(rows));
  return rows;
}

// ---------- CoinGecko reference prices for the same-ticker check ----------
async function cgCurrent(ids) {
  const out = {}; const list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    try { const { j } = await httpJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(chunk.join(','))}&vs_currencies=usd`, 'cg', 8000); for (const [id, v] of Object.entries(j || {})) if (v && typeof v.usd === 'number') out[id] = v.usd; } catch (e) { console.log('CoinGecko price batch failed: ' + e.message); }
  }
  return out;
}
async function cgOnDay(id, d) {
  if (Date.now() - Date.parse(d + 'T00:00:00Z') > 360 * 86400000) return null; // keyless history is limited to 365 days
  try {
    const { j } = await httpJson(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=365&interval=daily`, 'cg', 8000);
    if (!j || !Array.isArray(j.prices)) return null;
    let best = null; for (const [t, p] of j.prices) { if (day(t) === d || day(t - 86400000) === d) { best = p; break; } }
    return best;
  } catch (e) { return null; }
}

(async () => {
  const cfg = JSON.parse(fs.readFileSync(WALLETS, 'utf8'));
  const stable = new Set(cfg.settings.stablecoin_symbols.map((s) => s.toUpperCase()));
  const wrapped = new Set([...cfg.settings.wrapped_native_symbols.map((s) => s.toUpperCase()), ...WRAPPED_BTC]);
  const ws = cfg.wallets.filter((w) => w.category !== 'exchange' && CG_PLATFORM[w.chain]);
  const byKey = {}; for (const w of ws) byKey[w.chain + ':' + w.address.toLowerCase()] = w;
  const cg = readJson(CG_MAP, null); if (!cg) throw new Error('coingecko_cache.json missing');
  const tokenCache = readJson(TOKEN_CACHE, {});

  // tokens on countable sides
  const tok = {}; let nLogs = 0;
  for (const ck of Object.keys(CG_PLATFORM)) {
    const f = path.join(OUT, `logs_${ck}.ndjson`); if (!fs.existsSync(f)) continue;
    const rl = readline.createInterface({ input: fs.createReadStream(f) });
    for await (const line of rl) {
      if (!line) continue; const l = JSON.parse(line); nLogs++;
      if (l.f === l.o) continue;
      const sides = [];
      const wf = byKey[ck + ':' + l.f]; if (wf) sides.push(wf);
      const wo = byKey[ck + ':' + l.o]; if (wo && !wo.unsolicited_inflows) sides.push(wo);
      if (!sides.length) continue;
      const k = ck + ':' + l.t; const e = tok[k] || (tok[k] = { chain: ck, contract: l.t, transfers: 0 }); e.transfers++;
    }
  }
  const summary = { logs_read: nLogs, contracts_on_countable_sides: Object.keys(tok).length, no_coingecko_id: 0, excluded_stable: 0, excluded_wrapped: 0, coins: 0, coins_priced: 0, coins_unpriced: 0, pairs_refused_same_ticker: [] };
  const coins = {}; // cgId -> {symbol, contracts:[]}
  for (const t of Object.values(tok)) {
    const e = cg.platforms[CG_PLATFORM[t.chain]] && cg.platforms[CG_PLATFORM[t.chain]][t.contract];
    if (!e) { summary.no_coingecko_id++; t.status = 'no_coingecko_id'; continue; }
    t.cgId = e.id; t.symbol = e.symbol.toUpperCase();
    if (stable.has(t.symbol)) { summary.excluded_stable++; t.status = 'stablecoin'; continue; }
    if (wrapped.has(t.symbol) || /^(W|ST|WST|CB|R|S)ETH$/.test(t.symbol)) { summary.excluded_wrapped++; t.status = 'wrapped_or_staked'; continue; }
    const c = coins[e.id] || (coins[e.id] = { cgId: e.id, symbol: t.symbol, contracts: [], transfers: 0 }); c.contracts.push(t.chain + ':' + t.contract); c.transfers += t.transfers;
  }
  summary.coins = Object.keys(coins).length;
  console.log(`logs ${nLogs}; contracts ${summary.contracts_on_countable_sides}; without CoinGecko id ${summary.no_coingecko_id}; coins to price ${summary.coins}`);

  const cgNow = await cgCurrent(Object.keys(coins).concat(['bitcoin']));
  const todayD = day(Date.now() - 86400000 * 1);
  let i = 0;
  for (const c of Object.values(coins)) {
    i++;
    c.series = {}; c.pairs = [];
    for (const ex of EXCHANGES) {
      for (const q of EX_QUOTES[ex]) {
        if (q === c.symbol) continue;
        let rows; try { rows = await candles(ex, c.symbol, q); } catch (e) { console.log(`${ex} ${c.symbol}${q}: ${e.message}`); continue; }
        rows = rows.filter((r) => Number.isFinite(r.c) && r.c > 0);
        if (!rows.length) continue;
        const lastRow = rows[rows.length - 1];
        let ref = null, refKind = null;
        if (lastRow.d >= todayD) { ref = cgNow[c.cgId] ?? null; refKind = 'coingecko current'; }
        else { ref = await cgOnDay(c.cgId, lastRow.d); refKind = 'coingecko on ' + lastRow.d; }
        const ok = ref != null && Math.abs(lastRow.c / ref - 1) < TOL;
        if (!ok) { summary.pairs_refused_same_ticker.push({ coin: c.cgId, symbol: c.symbol, pair: `${ex} ${c.symbol}/${q}`, last_close: lastRow.c, last_day: lastRow.d, reference: ref, reference_kind: refKind }); continue; }
        c.pairs.push({ ex, q, first: rows[0].d, last: lastRow.d, check: `${refKind} ${ref}` });
        c.series[`${ex}:${q}`] = Object.fromEntries(rows.map((r) => [r.d, r.c]));
      }
    }
    if (c.pairs.length) summary.coins_priced++; else summary.coins_unpriced++;
    if (i % 20 === 0) console.log(`${i}/${summary.coins} coins, priced ${summary.coins_priced}`);
  }
  // BTC benchmark
  const btc = await candles('binance', 'BTC', 'USDT');
  const eth = await candles('binance', 'ETH', 'USDT');
  const out = { generated_at: new Date().toISOString(), summary, btc: Object.fromEntries(btc.map((r) => [r.d, r.c])), eth: Object.fromEntries(eth.map((r) => [r.d, r.c])),
    priority: 'per day: Binance USDT, USDC, FDUSD; Bybit USDT, USDC; OKX USDT, USDC, USD; Coinbase USD, USDC, USDT (first verified pair with a candle that day)',
    coins, tokens: tok };
  fs.writeFileSync(PRICES, JSON.stringify(out));
  console.log(JSON.stringify({ ...summary, pairs_refused_same_ticker: summary.pairs_refused_same_ticker.length }, null, 1));
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
