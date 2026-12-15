#!/usr/bin/env node
// Whale / smart-money wallet watcher. INFORMATION ONLY: it never trades, never signs anything, uses no keys.
// Reads wallets.json, pulls ERC-20 Transfer logs to/from the watched wallets over the last N hours from free
// public JSON-RPC endpoints, prices them with free public price sources (Binance, Bybit, OKX, Coinbase spot, then
// CoinGecko), checks on which of those four exchanges each token trades, and writes:
//   watch_state.json  (machine-readable, for the bot)
//   WATCH_UA.md       (plain Ukrainian report for the owner)
// Caches (not committed): token_cache.json (symbol/decimals), coingecko_cache.json (contract -> coin id map).
// Usage: node watch.js [--hours=24] [--min-usd=50000] [--chains=ethereum,arbitrum,base] [--selftest]
// Exit code: 0 = report written (at least one chain returned data); 1 = nothing usable (no files written).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DIR = __dirname;
const F = {
  wallets: path.join(DIR, 'wallets.json'),
  state: path.join(DIR, 'watch_state.json'),
  md: path.join(DIR, 'WATCH_UA.md'),
  tokenCache: path.join(DIR, 'token_cache.json'),
  cgCache: path.join(DIR, 'coingecko_cache.json'),
};
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const CATEGORIES = ['fund', 'market maker', 'exchange', 'project treasury', 'public figure / politically connected'];
const UA = 'whale-watcher/1.0 (research, no trading)';

// Free public endpoints, tested 2026-12-02. publicnode refuses wallet-wide log queries ("specify an address")
// and historical state without a token, so it is used only for latest-state calls (eth_call, balances).
const CHAINS = {
  ethereum: {
    name: 'Ethereum', cgPlatform: 'ethereum', nativeSymbol: 'ETH', nativeCgId: 'ethereum', nativeBinance: 'ETHUSDT',
    blockTime: 12, confirmations: 2, delayMs: 120,
    endpoints: [
      { url: 'https://gateway.tenderly.co/public/mainnet', maxRange: 20000 },
      { url: 'https://rpc.mevblocker.io', maxRange: 10000 },
      { url: 'https://rpc.flashbots.net', maxRange: 2000 },
      { url: 'https://ethereum-rpc.publicnode.com', maxRange: 0, logs: false },
      // https://cloudflare-eth.com answered "Cannot fulfill request" on 2026-12-02, so it is not used.
    ],
  },
  arbitrum: {
    name: 'Arbitrum One', cgPlatform: 'arbitrum-one', nativeSymbol: 'ETH', nativeCgId: 'ethereum', nativeBinance: 'ETHUSDT',
    blockTime: 0.25, confirmations: 20, delayMs: 120,
    endpoints: [
      { url: 'https://gateway.tenderly.co/public/arbitrum', maxRange: 100000 },
      { url: 'https://arb1.arbitrum.io/rpc', maxRange: 30000 },
      { url: 'https://arbitrum-one-rpc.publicnode.com', maxRange: 0, logs: false },
    ],
  },
  base: {
    name: 'Base', cgPlatform: 'base', nativeSymbol: 'ETH', nativeCgId: 'ethereum', nativeBinance: 'ETHUSDT',
    blockTime: 0.2, confirmations: 25, delayMs: 150, // Base produced ~432,000 blocks per day on 2026-12-02
    endpoints: [
      { url: 'https://gateway.tenderly.co/public/base', maxRange: 1000 },
      { url: 'https://base.gateway.tenderly.co', maxRange: 1000 },
      { url: 'https://base.drpc.org', maxRange: 100 },
      { url: 'https://base-rpc.publicnode.com', maxRange: 0, logs: false },
    ],
  },
  bsc: {
    name: 'BNB Chain', unsupported: true,
    reason: 'no free keyless endpoint answers wallet-wide log queries (publicnode demands a token address, others allow 25-50 blocks per call against ~190,000 blocks per day)',
  },
};

// Fallback core tokens, used only when CoinGecko is unreachable (priced from the exchanges by symbol).
const CORE_TOKENS = {
  ethereum: {
    '0xdac17f958d2ee523a2206206994597c13d831ec7': { symbol: 'USDT', decimals: 6, cgId: 'tether' },
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': { symbol: 'USDC', decimals: 6, cgId: 'usd-coin' },
    '0x6b175474e89094c44da98b954eedeac495271d0f': { symbol: 'DAI', decimals: 18, cgId: 'dai' },
    '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2': { symbol: 'WETH', decimals: 18, cgId: 'weth' },
    '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599': { symbol: 'WBTC', decimals: 8, cgId: 'wrapped-bitcoin' },
    '0x514910771af9ca656af840dff83e8264ecf986ca': { symbol: 'LINK', decimals: 18, cgId: 'chainlink' },
    '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984': { symbol: 'UNI', decimals: 18, cgId: 'uniswap' },
    '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9': { symbol: 'AAVE', decimals: 18, cgId: 'aave' },
  },
  arbitrum: {
    '0xaf88d065e77c8cc2239327c5edb3a432268e5831': { symbol: 'USDC', decimals: 6, cgId: 'usd-coin' },
    '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9': { symbol: 'USDT', decimals: 6, cgId: 'tether' },
    '0x82af49447d8a07e3bd95bd0d56f35241523fbab1': { symbol: 'WETH', decimals: 18, cgId: 'weth' },
    '0x912ce59144191c1204e64559fe8253a0e49e6548': { symbol: 'ARB', decimals: 18, cgId: 'arbitrum' },
  },
  base: {
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': { symbol: 'USDC', decimals: 6, cgId: 'usd-coin' },
    '0x4200000000000000000000000000000000000006': { symbol: 'WETH', decimals: 18, cgId: 'weth' },
  },
};
// Binance quotes wrapped coins under the underlying ticker.
const BINANCE_ALIAS = { WETH: 'ETH', WBTC: 'BTC', CBBTC: 'BTC', WBNB: 'BNB' };

// Known transaction for --selftest: Jump Trading sends 24,377.29 USDT (Ethereum, block 0x194e2ea).
const SELFTEST_TX = {
  chain: 'ethereum',
  hash: '0xde0e8154427c5d2b3022112bddef43d8f30e4b0983462e9b2ea6f18898d5063e',
  token: '0xdac17f958d2ee523a2206206994597c13d831ec7',
  from: '0xf584f8728b874a6a5c7a8d4d387c9aae9172d621',
  to: '0x30f2864e7bf6e89a3955217c78c8689594228940',
  raw: '24377290000', symbol: 'USDT', decimals: 6,
};

// ---------- small helpers ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (n) => '0x' + n.toString(16);
const pad32 = (addr) => '0x' + '0'.repeat(24) + addr.slice(2).toLowerCase();
const isAddr = (a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a);
const nowIso = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; } }
function writeJson(file, obj) { fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n', 'utf8'); }
function formatUnits(raw, decimals) {
  const neg = raw < 0n; let s = (neg ? -raw : raw).toString();
  if (decimals > 0) { s = s.padStart(decimals + 1, '0'); s = s.slice(0, -decimals) + '.' + s.slice(-decimals); }
  return parseFloat((neg ? '-' : '') + s);
}
// Token symbols come from arbitrary contracts (spam tokens put links and text there): keep it short and plain.
function cleanSymbol(s) { const c = String(s || '').replace(/[^A-Za-z0-9.+_-]/g, '').slice(0, 16); return c || '?'; }
function parseArgs(argv) {
  const o = {};
  for (const a of argv) { const m = a.match(/^--([a-z-]+)(?:=(.*))?$/); if (m) o[m[1]] = m[2] === undefined ? true : m[2]; }
  return o;
}

// ---------- JSON-RPC with fallback, pacing, retries and range splitting ----------
function classify(msg, status) {
  const m = String(msg || '');
  if (status === 429 || /rate.?limit|too many requests|request limit reached|capacity|throttl/i.test(m)) return 'rate';
  if (/fetch failed|timeout|aborted|ECONN|ENOTFOUND|socket|network|EAI_AGAIN/i.test(m)) return 'network';
  if (/archive|personal token|api key|unauthori|specify an address/i.test(m)) return 'other';
  if (/range|span|too large|exceed|more than|results|too many|max|limit|blocks/i.test(m)) return 'range';
  return 'other';
}
function learnedLimit(m) {
  if (/logs matched|results|response size|too many logs/i.test(m)) return null; // result-count limit, not a block limit
  const pats = [/maximum (?:block range )?(\d+) blocks?/i, /only (\d+) are/i, /limited to 0 - (\d+)/i, /range \d+ exceeds limit of (\d+)/i,
    /greater than (\d+) max/i, /ranges over (\d+)/i, /maximum block range (\d+)/i, /exceed maximum block range (\d+)/i];
  for (const p of pats) { const x = m.match(p); if (x) return Math.max(1, parseInt(x[1], 10)); }
  return null;
}
const rpcStats = { calls: 0, errors: 0, byEndpoint: {} };
async function rpcOnce(ep, method, params, chain) {
  const gap = (chain && chain.delayMs) || 100;
  const wait = (ep.lastCall || 0) + gap - Date.now(); if (wait > 0) await sleep(wait);
  ep.lastCall = Date.now(); rpcStats.calls++;
  const st = rpcStats.byEndpoint[ep.url] || (rpcStats.byEndpoint[ep.url] = { calls: 0, errors: 0 }); st.calls++;
  let res, text;
  try {
    res = await fetch(ep.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(45000) });
    text = await res.text();
  } catch (e) { st.errors++; rpcStats.errors++; const err = new Error(e.message); err.kind = 'network'; throw err; }
  let j; try { j = JSON.parse(text); } catch (e) {
    st.errors++; rpcStats.errors++; const err = new Error(`HTTP ${res.status} ${text.slice(0, 120)}`); err.kind = classify(err.message, res.status); throw err;
  }
  if (j.error) {
    st.errors++; rpcStats.errors++;
    const msg = `${j.error.message || ''} ${j.error.data ? JSON.stringify(j.error.data) : ''}`.trim();
    const err = new Error(msg); err.kind = classify(msg, res.status); throw err;
  }
  return j.result;
}
// Single calls (blocks, balances, eth_call): try endpoints in order, retry rate/network errors.
async function rpc(chain, method, params, opts = {}) {
  let last;
  for (const ep of chain.endpoints) {
    if (opts.logsOnly && ep.logs === false) continue;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { return await rpcOnce(ep, method, params, chain); } catch (e) {
        last = e;
        if (e.kind === 'rate' || e.kind === 'network') { await sleep(800 * 2 ** attempt); continue; }
        break; // hard error: next endpoint
      }
    }
  }
  throw last || new Error('no endpoint');
}
async function epLogs(ep, chain, a, b, topics, depth = 0) {
  if (b - a + 1 > ep.maxRange) { // split into this endpoint's known limit
    const out = []; for (let s = a; s <= b; s += ep.maxRange) out.push(...await epLogs(ep, chain, s, Math.min(b, s + ep.maxRange - 1), topics, depth));
    return out;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try { return await rpcOnce(ep, 'eth_getLogs', [{ fromBlock: hex(a), toBlock: hex(b), topics }], chain); } catch (e) {
      if (e.kind === 'range' && b > a && depth < 24) {
        const lim = learnedLimit(e.message);
        if (lim && lim < b - a + 1) { ep.maxRange = Math.min(ep.maxRange, lim); return epLogs(ep, chain, a, b, topics, depth + 1); }
        const mid = a + Math.floor((b - a) / 2);
        return [...await epLogs(ep, chain, a, mid, topics, depth + 1), ...await epLogs(ep, chain, mid + 1, b, topics, depth + 1)];
      }
      if (e.kind === 'rate' || e.kind === 'network') { await sleep(1000 * 2 ** attempt); continue; }
      throw e;
    }
  }
  throw new Error(`${ep.url}: retries exhausted for blocks ${a}-${b}`);
}
// Range [from,to] in slices of the best endpoint's limit; each slice falls back to the next endpoint on failure.
async function getLogs(chain, from, to, topics, usedSet) {
  const eps = chain.endpoints.filter((e) => e.logs !== false);
  const out = []; let cur = from;
  while (cur <= to) {
    const first = eps.find((e) => !e.dead);
    if (!first) throw new Error('all log endpoints failed');
    const size = Math.max(1, first.maxRange);
    const end = Math.min(to, cur + size - 1);
    let done = false, last;
    for (const ep of eps) {
      if (ep.dead) continue;
      try { out.push(...await epLogs(ep, chain, cur, end, topics)); usedSet.add(ep.url); done = true; break; } catch (e) {
        last = e; ep.failures = (ep.failures || 0) + 1; if (ep.failures >= 3) ep.dead = true;
      }
    }
    if (!done) throw new Error(`logs ${cur}-${end}: ${last ? last.message.slice(0, 200) : 'no endpoint'}`);
    cur = end + 1;
  }
  return out;
}
async function blockTs(chain, n) { const b = await rpc(chain, 'eth_getBlockByNumber', [hex(n), false]); if (!b) throw new Error('block ' + n + ' missing'); return parseInt(b.timestamp, 16); }
// First block with timestamp >= ts (binary search within a bracket estimated from the chain's block time).
async function blockAtTime(chain, ts, latest, latestTs) {
  let hi = latest; let dist = Math.ceil((latestTs - ts) / chain.blockTime);
  let lo = Math.max(1, latest - dist * 2);
  for (let i = 0; i < 6 && lo > 1 && (await blockTs(chain, lo)) > ts; i++) { dist *= 4; lo = Math.max(1, latest - dist * 2); }
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if ((await blockTs(chain, mid)) < ts) lo = mid + 1; else hi = mid; }
  return lo;
}

// ---------- token metadata ----------
function decodeString(h) {
  if (!h || h === '0x') return null;
  const s = h.slice(2);
  try {
    if (s.length >= 128) { const off = parseInt(s.slice(0, 64), 16) * 2; const len = parseInt(s.slice(off, off + 64), 16); if (len > 0 && len < 200) return Buffer.from(s.slice(off + 64, off + 64 + len * 2), 'hex').toString('utf8'); }
    if (s.length === 64) return Buffer.from(s, 'hex').toString('utf8').replace(/\0+$/, '');
  } catch (e) { /* fall through */ }
  return null;
}
async function tokenMeta(chainKey, contract, cache) {
  const c = (cache[chainKey] = cache[chainKey] || {});
  if (c[contract] && c[contract].decimals !== undefined) return c[contract];
  const chain = CHAINS[chainKey]; const meta = {};
  try { const d = await rpc(chain, 'eth_call', [{ to: contract, data: '0x313ce567' }, 'latest']); const v = d && d !== '0x' ? parseInt(d.slice(0, 66), 16) : NaN; meta.decimals = Number.isFinite(v) && v <= 36 ? v : null; } catch (e) { meta.decimals = null; }
  try { meta.symbol = cleanSymbol(decodeString(await rpc(chain, 'eth_call', [{ to: contract, data: '0x95d89b41' }, 'latest']))); } catch (e) { meta.symbol = '?'; }
  if (meta.decimals !== null) c[contract] = meta; // do not cache failures
  return meta;
}

// ---------- prices ----------
async function httpJson(url, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json', 'user-agent': UA }, signal: AbortSignal.timeout(60000) });
      if (r.status === 429) { last = new Error('HTTP 429'); await sleep(20000 * (i + 1)); continue; }
      if (!r.ok) { last = new Error(`HTTP ${r.status}`); await sleep(2000); continue; }
      return await r.json();
    } catch (e) { last = e; await sleep(2000 * (i + 1)); }
  }
  throw last;
}
// contract -> CoinGecko coin id, for the chains we read (one keyless call, cached for 24h).
async function loadCoinGeckoMap(log) {
  const cached = readJson(F.cgCache, null);
  if (cached && cached.fetched_at && Date.now() - Date.parse(cached.fetched_at) < 24 * 3600 * 1000) return { map: cached.platforms, source: 'cache ' + cached.fetched_at };
  try {
    const list = await httpJson('https://api.coingecko.com/api/v3/coins/list?include_platform=true');
    const want = Object.values(CHAINS).filter((c) => c.cgPlatform).map((c) => c.cgPlatform);
    const platforms = {}; for (const p of want) platforms[p] = {};
    for (const coin of list) for (const p of want) { const a = coin.platforms && coin.platforms[p]; if (a && isAddr(a)) platforms[p][a.toLowerCase()] = { id: coin.id, symbol: cleanSymbol(coin.symbol).toUpperCase() }; }
    writeJson(F.cgCache, { fetched_at: nowIso(), source: 'https://api.coingecko.com/api/v3/coins/list?include_platform=true', platforms });
    return { map: platforms, source: 'coingecko coins/list (fresh)' };
  } catch (e) {
    log('CoinGecko coins list unavailable: ' + e.message);
    if (cached && cached.platforms) return { map: cached.platforms, source: 'stale cache ' + cached.fetched_at };
    return { map: null, source: 'unavailable' };
  }
}
async function coinGeckoPrices(ids, log) {
  const out = {}; const list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += 150) {
    const chunk = list.slice(i, i + 150);
    try {
      const j = await httpJson(`https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(chunk.join(','))}&vs_currencies=usd&include_24hr_vol=true`);
      for (const [id, v] of Object.entries(j)) if (v && typeof v.usd === 'number') out[id] = { usd: v.usd, vol24h: v.usd_24h_vol ?? null };
    } catch (e) { log('CoinGecko price batch failed: ' + e.message); }
    if (i + 150 < list.length) await sleep(2500); // polite pacing for the keyless API
  }
  return out;
}
async function binanceTickers(log) {
  try {
    const arr = await httpJson('https://api.binance.com/api/v3/ticker/price');
    const m = {}; for (const t of arr) m[t.symbol] = parseFloat(t.price); return m;
  } catch (e) { log('Binance ticker unavailable: ' + e.message); return null; }
}

// ---------- major spot exchanges: which of them list a token (public endpoints, no keys) ----------
// Many traders avoid Binance, so listings are checked on Binance, Bybit, OKX and Coinbase. Each exchange is loaded once
// per run into a "book": { ok, error, pairs, bases: { BASE: { QUOTE: { pair, price } } } }. A token counts as listed only if
// the symbol matches AND the exchange price is within 10% of the CoinGecko price for that exact contract, so a
// same-ticker different-token pair is not taken for it.
const EXCHANGES = ['binance', 'bybit', 'okx', 'coinbase']; // also the price priority order
const EX_NAME = { binance: 'Binance', bybit: 'Bybit', okx: 'OKX', coinbase: 'Coinbase' };
const EX_QUOTES = { binance: ['USDT', 'USDC', 'FDUSD'], bybit: ['USDT', 'USDC'], okx: ['USDT', 'USDC', 'USD'], coinbase: ['USD', 'USDC', 'USDT'] };
const EX_URLS = {
  binance: ['https://api.binance.com/api/v3/exchangeInfo?permissions=SPOT&symbolStatus=TRADING', 'https://api.binance.com/api/v3/ticker/price'],
  bybit: ['https://api.bybit.com/v5/market/instruments-info?category=spot', 'https://api.bybit.com/v5/market/tickers?category=spot'],
  okx: ['https://www.okx.com/api/v5/public/instruments?instType=SPOT', 'https://www.okx.com/api/v5/market/tickers?instType=SPOT'],
  coinbase: ['https://api.exchange.coinbase.com/products', 'https://api.exchange.coinbase.com/products/stats', 'https://api.exchange.coinbase.com/products/{id}/ticker'],
};
const PRICE_TOLERANCE = 0.1;
function newBook() { return { ok: false, error: null, pairs: 0, bases: {}, note: null }; }
function addPair(book, key, base, quote, pair, price) {
  if (!base || !quote || !EX_QUOTES[key].includes(quote)) return;
  const b = (book.bases[String(base).toUpperCase()] = book.bases[String(base).toUpperCase()] || {});
  b[quote] = { pair, price: Number.isFinite(price) && price > 0 ? price : null }; book.pairs++;
}
async function loadBinanceBook(log, tickers) {
  const book = newBook();
  try {
    if (!tickers) throw new Error('ticker unavailable');
    let info = null;
    try { info = await httpJson(EX_URLS.binance[0], 2); } catch (e) { book.note = 'exchangeInfo unavailable, delisted pairs could not be filtered out'; log('Binance exchangeInfo unavailable: ' + e.message); }
    if (info && Array.isArray(info.symbols)) {
      for (const s of info.symbols) if (s.status === 'TRADING') addPair(book, 'binance', s.baseAsset, s.quoteAsset, s.symbol, tickers[s.symbol]);
    } else {
      // fallback: split ticker symbols by quote suffix (the ticker list also holds delisted pairs with stale prices)
      for (const [sym, p] of Object.entries(tickers)) for (const q of EX_QUOTES.binance) if (sym.endsWith(q) && sym.length > q.length) { addPair(book, 'binance', sym.slice(0, -q.length), q, sym, p); break; }
    }
    book.ok = book.pairs > 0; if (!book.ok) book.error = 'no USD pairs';
  } catch (e) { book.error = e.message; }
  return book;
}
async function loadBybitBook(log) {
  const book = newBook();
  try {
    const list = []; let cursor = '';
    for (let page = 0; page < 10; page++) {
      const j = await httpJson(EX_URLS.bybit[0] + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), 2);
      if (j.retCode !== 0 || !j.result) throw new Error('instruments retCode ' + j.retCode + ' ' + (j.retMsg || ''));
      list.push(...(j.result.list || [])); cursor = j.result.nextPageCursor || ''; if (!cursor) break;
    }
    const t = await httpJson(EX_URLS.bybit[1], 2);
    if (t.retCode !== 0 || !t.result) throw new Error('tickers retCode ' + t.retCode + ' ' + (t.retMsg || ''));
    const px = {}; for (const x of t.result.list || []) px[x.symbol] = parseFloat(x.lastPrice);
    for (const s of list) if (s.status === 'Trading') addPair(book, 'bybit', s.baseCoin, s.quoteCoin, s.symbol, px[s.symbol]);
    book.ok = book.pairs > 0; if (!book.ok) book.error = 'no USD pairs';
  } catch (e) { book.error = e.message; log('Bybit unavailable: ' + e.message); }
  return book;
}
async function loadOkxBook(log) {
  const book = newBook();
  try {
    const i = await httpJson(EX_URLS.okx[0], 2);
    if (String(i.code) !== '0' || !Array.isArray(i.data)) throw new Error('instruments code ' + i.code + ' ' + (i.msg || ''));
    const t = await httpJson(EX_URLS.okx[1], 2);
    if (String(t.code) !== '0' || !Array.isArray(t.data)) throw new Error('tickers code ' + t.code + ' ' + (t.msg || ''));
    const px = {}; for (const x of t.data) px[x.instId] = parseFloat(x.last);
    for (const s of i.data) if (s.state === 'live') addPair(book, 'okx', s.baseCcy, s.quoteCcy, s.instId, px[s.instId]);
    book.ok = book.pairs > 0; if (!book.ok) book.error = 'no USD pairs';
  } catch (e) { book.error = e.message; log('OKX unavailable: ' + e.message); }
  return book;
}
async function loadCoinbaseBook(log) {
  const book = newBook();
  try {
    const prods = await httpJson(EX_URLS.coinbase[0], 2);
    if (!Array.isArray(prods)) throw new Error('products: unexpected answer');
    let stats = {};
    try { stats = await httpJson(EX_URLS.coinbase[1], 2) || {}; } catch (e) { book.note = 'products/stats unavailable, prices fetched one by one'; log('Coinbase products/stats unavailable: ' + e.message); }
    for (const p of prods) {
      if (p.status !== 'online' || p.trading_disabled || p.cancel_only) continue;
      const st = stats[p.id] && stats[p.id].stats_24hour;
      addPair(book, 'coinbase', p.base_currency, p.quote_currency, p.id, st ? parseFloat(st.last) : NaN);
    }
    // a product without a bulk price gets its own ticker call, only when a token in the report needs it
    let calls = 0, last = 0;
    book.fetchPrice = async (id) => {
      if (calls >= 40) return null; calls++;
      const wait = last + 200 - Date.now(); if (wait > 0) await sleep(wait); last = Date.now();
      try { const j = await httpJson(EX_URLS.coinbase[2].replace('{id}', encodeURIComponent(id)), 1); const v = parseFloat(j.price); return v > 0 ? v : null; } catch (e) { return null; }
    };
    book.ok = book.pairs > 0; if (!book.ok) book.error = 'no USD pairs';
  } catch (e) { book.error = e.message; log('Coinbase unavailable: ' + e.message); }
  return book;
}
async function loadExchangeBooks(log, tickers) {
  const [binance, bybit, okx, coinbase] = await Promise.all([loadBinanceBook(log, tickers), loadBybitBook(log), loadOkxBook(log), loadCoinbaseBook(log)]);
  return { binance, bybit, okx, coinbase };
}
// Exact symbol first, then the underlying ticker of a wrapped coin (WETH -> ETH). refPrice null = trust the symbol
// (used only for the hard-coded core tokens when CoinGecko is down).
async function exchangeMatch(key, symbol, refPrice, book) {
  if (!book || !book.ok || !symbol) return null;
  for (const base of [...new Set([symbol, BINANCE_ALIAS[symbol]].filter(Boolean))]) {
    const qs = book.bases[base]; if (!qs) continue;
    for (const q of EX_QUOTES[key]) {
      const e = qs[q]; if (!e) continue;
      if (e.price == null && book.fetchPrice && !e.fetched) { e.fetched = true; e.price = await book.fetchPrice(e.pair); }
      const p = e.price;
      if (p && p > 0 && (refPrice == null || Math.abs(p / refPrice - 1) < PRICE_TOLERANCE)) return { exchange: key, pair: e.pair, price: p };
    }
  }
  return null;
}
function bookUsd(books, base) {
  for (const k of EXCHANGES) { const b = books[k]; const qs = b && b.ok && b.bases[base]; if (!qs) continue; for (const q of EX_QUOTES[k]) if (qs[q] && qs[q].price) return qs[q].price; }
  return null;
}

// ---------- wallets ----------
function loadWallets(log) {
  const cfg = readJson(F.wallets, null);
  if (!cfg || !Array.isArray(cfg.wallets)) throw new Error('wallets.json is missing or broken');
  const ok = [], rejected = [];
  const seenIds = new Set(), seenKeys = new Set();
  for (const w of cfg.wallets) {
    const id = w.id || `${w.chain}:${String(w.address).toLowerCase()}`;
    const key = isAddr(w.address) ? w.chain + ':' + w.address.toLowerCase() : null;
    const why = !isAddr(w.address) ? 'bad address' : !CHAINS[w.chain] ? 'unknown chain' : !CATEGORIES.includes(w.category) ? 'unknown category'
      : !(typeof w.source_url === 'string' && /^https:\/\//.test(w.source_url)) ? 'no source_url' : !w.label ? 'no label'
      : seenIds.has(id) ? 'duplicate id' : seenKeys.has(key) ? 'duplicate address on this chain' : null;
    if (why) { rejected.push({ id: w.id || w.address, reason: why }); log(`wallet skipped (${why}): ${w.id || w.address}`); continue; }
    seenIds.add(id); seenKeys.add(key);
    ok.push({ ...w, address: w.address.toLowerCase(), entity: w.entity || w.label, id,
      own: new Set((w.own_token_symbols || []).map((s) => String(s).toUpperCase())) });
  }
  return { settings: cfg.settings || {}, wallets: ok, rejected };
}

// ---------- main collection per chain ----------
// opts.native === false skips the per-wallet native balance change (alerts.js reads balances itself); default unchanged.
async function collectChain(chainKey, wallets, hours, log, opts = {}) {
  const chain = CHAINS[chainKey];
  const res = { chain: chainKey, ok: false, endpoints_used: [], logs: [], error: null, nonstandard_logs: 0 };
  const used = new Set(); const t0 = Date.now();
  try {
    const latestRaw = parseInt(await rpc(chain, 'eth_blockNumber', [], { logsOnly: true }), 16);
    const toBlock = latestRaw - chain.confirmations;
    const toTs = await blockTs(chain, toBlock);
    const fromTs = toTs - Math.round(hours * 3600);
    const fromBlock = await blockAtTime(chain, fromTs, toBlock, toTs);
    Object.assign(res, { from_block: fromBlock, to_block: toBlock, from_time: new Date(fromTs * 1000).toISOString(), to_time: new Date(toTs * 1000).toISOString() });
    const padded = wallets.map((w) => pad32(w.address));
    log(`${chain.name}: blocks ${fromBlock}-${toBlock} (${toBlock - fromBlock + 1}), ${wallets.length} wallets`);
    const outLogs = await getLogs(chain, fromBlock, toBlock, [TRANSFER_TOPIC, padded], used);
    const inLogs = await getLogs(chain, fromBlock, toBlock, [TRANSFER_TOPIC, null, padded], used);
    const seen = new Set();
    for (const l of [...outLogs, ...inLogs]) {
      const key = l.transactionHash + ':' + l.logIndex; if (seen.has(key)) continue; seen.add(key);
      if (!l.topics || l.topics.length !== 3 || !l.data || l.data.length !== 66) { res.nonstandard_logs++; continue; } // ERC-721 etc.
      res.logs.push({ token: l.address.toLowerCase(), from: '0x' + l.topics[1].slice(26).toLowerCase(), to: '0x' + l.topics[2].slice(26).toLowerCase(),
        raw: BigInt(l.data), tx: l.transactionHash, block: parseInt(l.blockNumber, 16), li: parseInt(l.logIndex, 16) });
    }
    // native balance change over the window (needs historical state; may be unavailable)
    res.native = {};
    if (opts.native !== false) for (const w of wallets) {
      try {
        const [a, b] = await Promise.all([rpc(chain, 'eth_getBalance', [w.address, hex(fromBlock - 1)]), rpc(chain, 'eth_getBalance', [w.address, hex(toBlock)])]);
        res.native[w.address] = { start: BigInt(a), end: BigInt(b) };
      } catch (e) { res.native[w.address] = null; }
    }
    res.ok = true;
    log(`${chain.name}: ${res.logs.length} transfers (${Math.round((Date.now() - t0) / 1000)} s)`);
  } catch (e) { res.error = e.message.slice(0, 300); log(`${chain.name}: FAILED ${res.error}`); }
  res.endpoints_used = [...used];
  return res;
}

// ---------- analysis ----------
function round(x, d = 2) { return x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d; }
async function run(opts) {
  const logLines = []; const log = (s) => { logLines.push(s); if (!opts.quiet) console.log(s); };
  const { settings, wallets, rejected } = loadWallets(log);
  const hours = Number(opts.hours ?? settings.hours ?? 24);
  const minUsd = Number(opts['min-usd'] ?? settings.min_usd ?? 50000);
  // a typo such as --min-usd=50k would give NaN, and "usd < NaN" is false, so every transfer would pass the filter
  if (!Number.isFinite(hours) || hours <= 0 || hours > 24 * 14) throw new Error(`--hours must be a number between 0 and 336, got "${opts.hours ?? settings.hours}"`);
  if (!Number.isFinite(minUsd) || minUsd < 0) throw new Error(`--min-usd must be a non-negative number, got "${opts['min-usd'] ?? settings.min_usd}"`);
  const minVol = Number(settings.min_token_volume_24h_usd ?? 100000);
  const accCats = settings.accumulation_categories || CATEGORIES.filter((c) => c !== 'exchange');
  const stableSet = new Set((settings.stablecoin_symbols || []).map((s) => s.toUpperCase()));
  const wrappedSet = new Set((settings.wrapped_native_symbols || []).map((s) => s.toUpperCase()));
  const chainFilter = opts.chains ? String(opts.chains).split(',') : null;

  const byChain = {};
  for (const w of wallets) { if (chainFilter && !chainFilter.includes(w.chain)) continue; (byChain[w.chain] = byChain[w.chain] || []).push(w); }
  const skippedChains = {};
  const jobs = [];
  for (const [ck, ws] of Object.entries(byChain)) {
    if (CHAINS[ck].unsupported) { skippedChains[ck] = CHAINS[ck].reason; continue; }
    jobs.push(collectChain(ck, ws, hours, log));
  }
  const chainRes = await Promise.all(jobs);
  const okChains = chainRes.filter((c) => c.ok);
  if (!okChains.length) return { ok: false, logLines, reason: 'no chain returned data' };

  // prices
  const cg = await loadCoinGeckoMap(log);
  const tickers = await binanceTickers(log);
  const books = await loadExchangeBooks(log, tickers);
  log('exchanges: ' + EXCHANGES.map((k) => `${EX_NAME[k]} ${books[k].ok ? books[k].pairs + ' USD pairs' : 'unavailable (' + String(books[k].error).slice(0, 80) + ')'}`).join(', '));
  const tokenCache = readJson(F.tokenCache, {});
  const tokens = {}; // chain:contract -> info
  for (const c of okChains) for (const l of c.logs) { const k = c.chain + ':' + l.token; (tokens[k] = tokens[k] || { chain: c.chain, contract: l.token, transfers: 0 }).transfers++; }
  for (const t of Object.values(tokens)) {
    const core = CORE_TOKENS[t.chain] && CORE_TOKENS[t.chain][t.contract];
    const cgE = cg.map && cg.map[CHAINS[t.chain].cgPlatform] ? cg.map[CHAINS[t.chain].cgPlatform][t.contract] : null;
    t.cgId = cgE ? cgE.id : core ? core.cgId : null;
    t.cgSymbol = cgE ? cgE.symbol : core ? core.symbol : null;
    t.core = !!core;
  }
  const ids = Object.values(tokens).filter((t) => t.cgId).map((t) => t.cgId).concat(['ethereum']);
  const cgPrices = await coinGeckoPrices(ids, log);
  const ethUsd = (tickers && tickers.ETHUSDT) || bookUsd(books, 'ETH') || (cgPrices.ethereum && cgPrices.ethereum.usd) || null;
  // metadata only for tokens we can price (others are unpriced anyway); plus the most frequent unpriced ones for the report
  const unpricedTop = Object.values(tokens).filter((t) => !t.cgId).sort((a, b) => b.transfers - a.transfers).slice(0, 10);
  for (const t of Object.values(tokens)) {
    if (!t.cgId && !unpricedTop.includes(t)) continue;
    const core = CORE_TOKENS[t.chain] && CORE_TOKENS[t.chain][t.contract];
    const m = core ? { symbol: core.symbol, decimals: core.decimals } : await tokenMeta(t.chain, t.contract, tokenCache);
    t.decimals = m.decimals; t.chainSymbol = m.symbol;
    t.symbol = (t.cgSymbol || m.symbol || '?').toUpperCase();
    const cgp = t.cgId ? cgPrices[t.cgId] : null;
    t.vol24h = cgp ? cgp.vol24h : null;
    // listings on the major exchanges (only for tokens we can sanity-check: CoinGecko price, or a hard-coded core token)
    t.exchanges = [];
    if (cgp || t.core) for (const k of EXCHANGES) { const m = await exchangeMatch(k, t.symbol, cgp ? cgp.usd : null, books[k]); if (m) t.exchanges.push(m); }
    const bin = t.exchanges.find((e) => e.exchange === 'binance') || null;
    t.binance = bin ? bin.pair : null;
    const best = t.exchanges[0] || null; // Binance first, then Bybit, OKX, Coinbase; CoinGecko only if none lists it
    if (cgp && best) { t.price = best.price; t.priceSource = best.exchange + ' ' + best.pair; t.priceFrom = best.exchange; }
    else if (cgp) { t.price = cgp.usd; t.priceSource = 'coingecko ' + t.cgId; t.priceFrom = 'coingecko'; }
    else if (t.core && best) { t.price = best.price; t.priceSource = best.exchange + ' ' + best.pair + ' (core token, CoinGecko down)'; t.priceFrom = best.exchange; }
    else if (t.core && stableSet.has(t.symbol)) { t.price = 1; t.priceSource = 'stablecoin assumed 1 USD (CoinGecko down)'; t.priceFrom = 'assumed'; }
    else { t.price = null; t.priceSource = null; t.priceFrom = null; }
    if (t.decimals == null) { t.price = null; t.priceSource = 'no decimals'; t.priceFrom = null; }
    t.stable = stableSet.has(t.symbol) || (/USD/.test(t.symbol) && t.price != null && t.price > 0.97 && t.price < 1.03);
    t.wrappedNative = wrappedSet.has(t.symbol);
    t.lowLiquidity = t.price != null && t.vol24h != null && t.vol24h < minVol;
  }
  writeJson(F.tokenCache, tokenCache);

  // per wallet aggregation
  const watchedByKey = {}; for (const w of wallets) watchedByKey[w.chain + ':' + w.address] = w;
  const W = {}; // id -> result
  for (const w of wallets) {
    const cr = chainRes.find((c) => c.chain === w.chain);
    W[w.id] = { id: w.id, entity: w.entity, label: w.label, chain: w.chain, address: w.address, category: w.category, confidence: w.confidence || null, uncertain: !!w.uncertain, unsolicited_inflows: !!w.unsolicited_inflows,
      status: skippedChains[w.chain] ? 'skipped_chain' : chainFilter && !chainFilter.includes(w.chain) ? 'not_requested' : cr && cr.ok ? 'ok' : 'error',
      transfers_seen: 0, transfers_counted: 0, transfers_below_min: 0, transfers_unpriced: 0, unpriced_tokens: new Set(), tokens: {}, native: null };
  }
  for (const c of okChains) for (const l of c.logs) {
    const t = tokens[c.chain + ':' + l.token];
    for (const [addr, dir] of [[l.from, 'out'], [l.to, 'in']]) {
      const w = watchedByKey[c.chain + ':' + addr]; if (!w) continue; if (l.from === l.to) continue;
      const r = W[w.id]; r.transfers_seen++;
      if (t.price == null || t.decimals == null) { r.transfers_unpriced++; r.unpriced_tokens.add(l.token); continue; }
      const amt = formatUnits(l.raw, t.decimals); const usd = amt * t.price;
      if (usd < minUsd) { r.transfers_below_min++; continue; }
      r.transfers_counted++;
      const e = r.tokens[l.token] || (r.tokens[l.token] = { contract: l.token, symbol: t.symbol, cg_id: t.cgId, in_usd: 0, out_usd: 0, in_amount: 0, out_amount: 0, transfers: 0, largest: [] });
      e[dir + '_usd'] += usd; e[dir + '_amount'] += amt; e.transfers++;
      const cp = dir === 'in' ? l.from : l.to; const cpw = watchedByKey[c.chain + ':' + cp];
      e.largest.push({ dir, usd: round(usd, 0), amount: round(amt, 4), counterparty: cp, counterparty_label: cpw ? cpw.label : null, tx: l.tx });
    }
  }
  for (const c of okChains) for (const [addr, n] of Object.entries(c.native || {})) {
    const w = watchedByKey[c.chain + ':' + addr]; if (!w) continue;
    if (!n) { W[w.id].native = { available: false }; continue; }
    const chg = formatUnits(n.end - n.start, 18);
    W[w.id].native = { available: true, symbol: CHAINS[c.chain].nativeSymbol, start: round(formatUnits(n.start, 18), 4), end: round(formatUnits(n.end, 18), 4), change: round(chg, 4), change_usd: ethUsd ? round(chg * ethUsd, 0) : null };
  }
  const walletsOut = Object.values(W).map((r) => {
    const own = wallets.find((w) => w.id === r.id).own;
    const toks = Object.values(r.tokens).map((e) => {
      const t = tokens[r.chain + ':' + e.contract];
      e.largest.sort((a, b) => b.usd - a.usd);
      const exs = t.exchanges || [];
      return { contract: e.contract, symbol: e.symbol, cg_id: e.cg_id, price_usd: t.price, price_source: t.priceSource, binance_pair: t.binance,
        exchanges: exs.map((x) => EX_NAME[x.exchange]), exchange_pairs: Object.fromEntries(exs.map((x) => [x.exchange, x.pair])),
        stablecoin: t.stable, wrapped_native: t.wrappedNative, low_liquidity: t.lowLiquidity, own_token: own.has(e.symbol),
        in_usd: round(e.in_usd, 0), out_usd: round(e.out_usd, 0), net_usd: round(e.in_usd - e.out_usd, 0), net_amount: round(e.in_amount - e.out_amount, 4), transfers: e.transfers, largest: e.largest.slice(0, 3) };
    }).sort((a, b) => Math.abs(b.net_usd) - Math.abs(a.net_usd));
    const nonStable = toks.filter((x) => !x.stablecoin);
    return { ...r, unpriced_tokens: r.unpriced_tokens.size, tokens: toks,
      net_usd_non_stable: round(nonStable.reduce((s, x) => s + x.net_usd, 0), 0), net_usd_stablecoins: round(toks.filter((x) => x.stablecoin).reduce((s, x) => s + x.net_usd, 0), 0) };
  });

  // cross-wallet views: group token across chains by CoinGecko id; count distinct entities (one organisation = one vote)
  // sign: +1 = net inflow entities, -1 = net outflow entities, 0 = both (|net| >= min)
  // Wallets marked unsolicited_inflows (famous public addresses that get airdrops/gifts) are left out of inflow views:
  // a token landing there is not a decision to buy it.
  function crossView(cats, sign) {
    const groups = {};
    for (const w of walletsOut) {
      if (w.status !== 'ok' || !cats.includes(w.category)) continue;
      if (sign > 0 && w.unsolicited_inflows) continue;
      for (const t of w.tokens) {
        if (t.stablecoin || t.wrapped_native || t.low_liquidity || t.own_token || t.price_usd == null) continue;
        const key = t.cg_id || w.chain + ':' + t.contract;
        const g = groups[key] || (groups[key] = { key, symbol: t.symbol, cg_id: t.cg_id, binance_pair: t.binance_pair, price_usd: t.price_usd, entities: {}, contracts: new Set(), exchange_pairs: {} });
        g.contracts.add(w.chain + ':' + t.contract); if (t.binance_pair) g.binance_pair = t.binance_pair;
        for (const [k, p] of Object.entries(t.exchange_pairs || {})) if (!g.exchange_pairs[k]) g.exchange_pairs[k] = p;
        const en = g.entities[w.entity] || (g.entities[w.entity] = { entity: w.entity, category: w.category, net_usd: 0, wallets: [] });
        en.net_usd += t.net_usd; en.wallets.push(w.label);
      }
    }
    return Object.values(groups).map((g) => {
      const ents = Object.values(g.entities).filter((e) => (sign > 0 ? e.net_usd >= minUsd : sign < 0 ? e.net_usd <= -minUsd : Math.abs(e.net_usd) >= minUsd)).map((e) => ({ ...e, net_usd: round(e.net_usd, 0), wallets: [...new Set(e.wallets)] }));
      const exKeys = EXCHANGES.filter((k) => g.exchange_pairs[k]);
      return { symbol: g.symbol, cg_id: g.cg_id, binance_pair: g.binance_pair, exchanges: exKeys.map((k) => EX_NAME[k]), exchange_pairs: Object.fromEntries(exKeys.map((k) => [k, g.exchange_pairs[k]])),
        price_usd: g.price_usd, contracts: [...g.contracts], entities: ents, total_net_usd: round(ents.reduce((s, e) => s + e.net_usd, 0), 0) };
    }).filter((g) => g.entities.length > 0).sort((a, b) => Math.abs(b.total_net_usd) - Math.abs(a.total_net_usd));
  }
  const inflows = crossView(accCats, +1);
  const outflows = crossView(accCats, -1);
  const accumulation = inflows.filter((g) => g.entities.length >= 2);
  const distribution = outflows.filter((g) => g.entities.length >= 2);
  // exchange_listed_bought: on at least one of Binance, Bybit, OKX, Coinbase (the main list).
  // binance_listed_bought: the Binance-only subset, kept under its old name and meaning for the bot and the daily page.
  const exchangeBought = inflows.filter((g) => g.exchanges.length > 0);
  const binanceBought = inflows.filter((g) => g.binance_pair);
  const exchangeFlows = crossView(['exchange'], 0).sort((a, b) => Math.abs(b.total_net_usd) - Math.abs(a.total_net_usd)).slice(0, 15);

  const withData = walletsOut.filter((w) => w.status === 'ok');
  const withTransfers = withData.filter((w) => w.transfers_seen > 0);
  const pricedTokens = Object.values(tokens).filter((t) => t.price != null);
  const unpricedList = unpricedTop.map((t) => ({ chain: t.chain, contract: t.contract, symbol_on_chain: t.chainSymbol || '?', transfers: t.transfers }));
  const state = {
    schema: 'whale-watch/1',
    is_trade_signal: false,
    disclaimer: 'Information only. Public research found no evidence that following large wallets is profitable after costs; reactions last minutes, wallet labels can be wrong or assigned with hindsight, and a transfer is not necessarily a purchase. Exchange listings (Binance, Bybit, OKX, Coinbase spot pairs against USD, USDT or USDC) are matched by symbol and accepted only when the exchange price is within 10% of the CoinGecko price; a listing is not a recommendation, and the watched exchange wallets are only a few of each exchange\'s addresses. Do not trade on this alone.',
    generated_at: nowIso(),
    window_hours: hours,
    settings: { min_usd_per_transfer: minUsd, min_token_volume_24h_usd: minVol, accumulation_categories: accCats, accumulation_rule: 'net inflow >= min_usd from 2+ distinct entities; stablecoins, wrapped native/liquid-staked ETH, a project\'s own token in its own treasury, unpriced and low-liquidity tokens excluded; inflows to wallets marked unsolicited_inflows (airdrop/gift magnets) are not counted as buying',
      listing_rule: 'a token is listed on an exchange when that exchange has a trading spot pair of the same symbol (or of the underlying coin for wrapped coins such as WETH) against USD, USDT or USDC (Binance also FDUSD) and its last price is within 10% of the CoinGecko price for this contract', exchanges_checked: EXCHANGES.map((k) => EX_NAME[k]) },
    chains: Object.fromEntries(chainRes.map((c) => [c.chain, { ok: c.ok, error: c.error, from_block: c.from_block ?? null, to_block: c.to_block ?? null, from_time: c.from_time ?? null, to_time: c.to_time ?? null, transfers: c.logs.length, nonstandard_logs_skipped: c.nonstandard_logs, endpoints_used: c.endpoints_used }]).concat(Object.entries(skippedChains).map(([k, v]) => [k, { ok: false, skipped: true, reason: v }]))),
    prices: { eth_usd: ethUsd, coingecko_map: cg.source, binance: tickers ? 'ok' : 'unavailable', tokens_seen: Object.keys(tokens).length, tokens_priced: pricedTokens.length,
      price_priority: 'Binance, then Bybit, OKX, Coinbase, then CoinGecko',
      price_sources: Object.fromEntries([...EXCHANGES, 'coingecko', 'assumed'].map((k) => [k, pricedTokens.filter((t) => t.priceFrom === k).length])),
      exchanges: Object.fromEntries(EXCHANGES.map((k) => [k, { name: EX_NAME[k], ok: books[k].ok, error: books[k].error ? String(books[k].error).slice(0, 200) : null, note: books[k].note, usd_pairs: books[k].pairs, tokens_listed: pricedTokens.filter((t) => (t.exchanges || []).some((x) => x.exchange === k)).length }])) },
    summary: { wallets_total: wallets.length, wallets_with_data: withData.length, wallets_with_transfers: withTransfers.length, wallets_with_counted_transfers: withData.filter((w) => w.transfers_counted > 0).length, accumulation_tokens: accumulation.length, distribution_tokens: distribution.length, exchange_listed_bought: exchangeBought.length, binance_listed_bought: binanceBought.length, wallets_rejected: rejected },
    accumulation, distribution, exchange_listed_bought: exchangeBought, binance_listed_bought: binanceBought, exchange_flows: exchangeFlows,
    wallets: walletsOut,
    unpriced_tokens_top: unpricedList,
    rpc: { calls: rpcStats.calls, errors: rpcStats.errors },
  };
  writeJson(F.state, state);
  fs.writeFileSync(F.md, renderMd(state), 'utf8');
  log(`written: watch_state.json, WATCH_UA.md (wallets with data ${withData.length}/${wallets.length}, with transfers ${withTransfers.length}, accumulation ${accumulation.length})`);
  return { ok: true, logLines, state };
}

// ---------- Ukrainian report ----------
function usd(x) {
  if (x == null) return '—';
  const a = Math.abs(x), s = x < 0 ? '−' : '';
  const f = (v, d) => v.toFixed(d).replace('.', ',');
  if (a >= 1e9) return `${s}${f(a / 1e9, 2)} млрд $`;
  if (a >= 1e6) return `${s}${f(a / 1e6, 2)} млн $`;
  if (a >= 1e3) return `${s}${f(a / 1e3, 0)} тис. $`;
  return `${s}${f(a, 0)} $`;
}
const CAT_UA = { fund: 'фонд', 'market maker': 'маркет-мейкер', exchange: 'біржа', 'project treasury': 'скарбниця проєкту', 'public figure / politically connected': 'публічна особа / політично пов’язані' };
const CHAIN_UA = { ethereum: 'Ethereum', arbitrum: 'Arbitrum', base: 'Base', bsc: 'BNB Chain' };
const kyiv = (iso) => { try { return new Date(iso).toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; } };
function renderMd(s) {
  const L = [];
  const ch = Object.values(s.chains).filter((c) => c.ok);
  const from = ch.map((c) => c.from_time).sort()[0], to = ch.map((c) => c.to_time).sort().slice(-1)[0];
  L.push('# Стеження за великими гаманцями');
  L.push('');
  L.push('> **Це інформація, а не сигнал для угоди.** Бот не повинен купувати чи продавати лише через цей звіт.');
  L.push('> Чому: дослідження не знайшли доказів, що повторювати за великими гаманцями вигідно після комісій. Ринок реагує за хвилини, а звіт приходить пізніше.');
  L.push('> Підписи гаманців беруться з публічних сайтів і можуть бути помилковими. Переказ не завжди означає купівлю: це може бути переміщення між своїми гаманцями, угода для клієнта, депозит на біржу або позика.');
  L.push('> Ми бачимо лише частину гаманців цих організацій. Використовуйте звіт лише як додаткове підтвердження.');
  L.push('> Де торгується токен, перевіряємо на чотирьох великих біржах: Binance, Bybit, OKX і Coinbase (пари до долара, USDT або USDC). Те, що токен є на біржі, не означає, що його варто купувати.');
  L.push('');
  L.push(`Оновлено: ${kyiv(s.generated_at)} (Київ). Період: останні ${s.window_hours} год (${from ? kyiv(from) : '—'} — ${to ? kyiv(to) : '—'}).`);
  L.push(`Враховано лише перекази від ${usd(s.settings.min_usd_per_transfer)} і більше. Ціна ETH: ${s.prices.eth_usd ? Math.round(s.prices.eth_usd) + ' $' : 'невідома'}.`);
  L.push('');
  L.push('## Коротко');
  L.push('');
  L.push(`- Гаманців у списку: ${s.summary.wallets_total}. Дані отримано по ${s.summary.wallets_with_data}. Перекази за період були у ${s.summary.wallets_with_transfers}, великі (від порогу) — у ${s.summary.wallets_with_counted_transfers}.`);
  L.push(`- Токенів, які набирають кілька організацій: ${s.accumulation.length}. Токенів, які віддають кілька організацій: ${s.distribution.length}.`);
  const exl = s.exchange_listed_bought || [];
  L.push(`- Токенів, які отримали відстежувані фонди, маркет-мейкери, скарбниці чи публічні особи і які торгуються хоча б на одній великій біржі (Binance, Bybit, OKX, Coinbase): ${exl.length}. З них на Binance: ${s.binance_listed_bought.length}.`);
  const skipped = Object.entries(s.chains).filter(([, c]) => c.skipped).map(([k]) => CHAIN_UA[k] || k);
  const failed = Object.entries(s.chains).filter(([, c]) => !c.ok && !c.skipped).map(([k]) => CHAIN_UA[k] || k);
  if (failed.length) L.push(`- Не вдалося прочитати мережі: ${failed.join(', ')}. Ці гаманці в цьому звіті відсутні.`);
  if (skipped.length) L.push(`- Мережа ${skipped.join(', ')} не читається без платного ключа, тому пропущена.`);
  L.push('');
  const ent = (g) => g.entities.map((e) => `${e.entity} (${usd(e.net_usd)})`).join('; ');
  const exList = (x) => (x.exchanges && x.exchanges.length ? x.exchanges.join(', ') : x.binance_pair ? 'Binance' : 'ні');
  L.push('## Токени, які набирають кілька відстежуваних гаманців');
  L.push('');
  L.push('Тут токен потрапляє, якщо щонайменше дві різні організації (фонди, маркет-мейкери, скарбниці, публічні особи) отримали його більше, ніж віддали, і кожна — на суму від порогу. Біржі сюди не входять: їхні рухи — це гроші клієнтів. Стейблкоїни (USDT, USDC тощо), обгорнутий або застейканий ETH (WETH, stETH тощо) і власний токен проєкту в його ж скарбниці (наприклад, WLFI у World Liberty) не враховуються. Надходження на дуже відомі адреси, куди всі шлють подарунки й рекламні токени (Віталік Бутерін, Дональд Трамп), теж не вважаються купівлею.');
  L.push('');
  if (!s.accumulation.length) L.push('За цей період таких токенів немає.');
  else { L.push('| Токен | Біржі | Разом отримали | Хто |'); L.push('|---|---|---|---|'); for (const g of s.accumulation) L.push(`| ${g.symbol} | ${exList(g)} | ${usd(g.total_net_usd)} | ${ent(g)} |`); }
  L.push('');
  L.push('## Що отримали відстежувані гаманці і що торгується на великих біржах');
  L.push('');
  L.push('Токени, яких у фондів, маркет-мейкерів, скарбниць або публічних осіб стало більше за період (навіть якщо це лише одна організація), і які мають пару хоча б на одній з бірж: Binance, Bybit, OKX, Coinbase. Біржа зараховується, лише якщо назва збігається і ціна там відрізняється від CoinGecko не більше ніж на 10%, щоб не сплутати різні токени з однаковою назвою. Подарунки на адреси Віталіка Бутеріна і Дональда Трампа сюди не входять.');
  L.push('');
  if (!exl.length) L.push('За цей період таких токенів немає.');
  else { L.push('| Токен | Біржі | Разом отримали | Хто |'); L.push('|---|---|---|---|'); for (const g of exl.slice(0, 25)) L.push(`| ${g.symbol} | ${exList(g)} | ${usd(g.total_net_usd)} | ${ent(g)} |`); }
  L.push('');
  L.push('## Токени, які віддають кілька відстежуваних гаманців');
  L.push('');
  if (!s.distribution.length) L.push('За цей період таких токенів немає.');
  else { L.push('| Токен | Біржі | Разом віддали | Хто |'); L.push('|---|---|---|---|'); for (const g of s.distribution) L.push(`| ${g.symbol} | ${exList(g)} | ${usd(g.total_net_usd)} | ${ent(g)} |`); }
  L.push('');
  L.push('## По кожному гаманцю');
  L.push('');
  L.push('«Різниця» = отримали мінус віддали (без стейблкоїнів). Стейблкоїни показані окремо. Зміна ETH — це зміна залишку ETH на гаманці за період.');
  L.push('');
  const active = s.wallets.filter((w) => w.status === 'ok' && (w.transfers_counted > 0 || (w.native && w.native.available && Math.abs(w.native.change_usd || 0) >= s.settings.min_usd_per_transfer)));
  const quiet = s.wallets.filter((w) => w.status === 'ok' && !active.includes(w));
  const bad = s.wallets.filter((w) => w.status !== 'ok' && w.status !== 'not_requested');
  for (const w of active) {
    L.push(`### ${w.label} — ${CAT_UA[w.category] || w.category}, ${CHAIN_UA[w.chain] || w.chain}${w.uncertain ? ' (підпис неточний)' : ''}`);
    L.push('');
    L.push(`Різниця без стейблкоїнів: **${usd(w.net_usd_non_stable)}**. Стейблкоїни: ${usd(w.net_usd_stablecoins)}.` + (w.native && w.native.available ? ` Зміна ETH: ${String(w.native.change).replace('.', ',')} ETH (${usd(w.native.change_usd)}).` : ''));
    if (w.tokens.length) {
      L.push(''); L.push('| Токен | Отримали | Віддали | Різниця | Біржі | Примітка |'); L.push('|---|---|---|---|---|---|');
      for (const t of w.tokens.slice(0, 10)) {
        const note = [t.stablecoin ? 'стейблкоїн' : '', t.wrapped_native ? 'обгорнутий/застейканий ETH' : '', t.own_token ? 'власний токен проєкту' : '', t.low_liquidity ? 'мало торгів' : ''].filter(Boolean).join(', ');
        L.push(`| ${t.symbol} | ${usd(t.in_usd)} | ${usd(t.out_usd)} | ${usd(t.net_usd)} | ${t.stablecoin ? '—' : exList(t)} | ${note} |`);
      }
      if (w.tokens.length > 10) L.push(`| … ще ${w.tokens.length - 10} | | | | | |`);
    }
    L.push('');
  }
  if (quiet.length) { L.push(`Без великих переказів за період (${quiet.length}): ${quiet.map((w) => w.label).join(', ')}.`); L.push(''); }
  if (bad.length) { L.push(`Немає даних (${bad.length}): ${bad.map((w) => `${w.label} (${w.status === 'skipped_chain' ? 'мережа не читається' : 'помилка мережі'})`).join(', ')}.`); L.push(''); }
  L.push('## Біржові гаманці (гроші клієнтів)');
  L.push('');
  L.push('Плюс = на біржу надійшло більше, ніж виведено (часто хтось готується продавати). Мінус = виведено більше (часто забирають собі). Це дуже грубий показник, бо ми бачимо лише кілька гаманців кожної біржі.');
  L.push('');
  if (!s.exchange_flows.length) L.push('Великих рухів не було.');
  else { L.push('| Токен | Надійшло мінус виведено | Гаманці якої біржі |'); L.push('|---|---|---|'); for (const g of s.exchange_flows) L.push(`| ${g.symbol} | ${usd(g.total_net_usd)} | ${ent(g)} |`); }
  L.push('');
  L.push('## Якість даних');
  L.push('');
  for (const [k, c] of Object.entries(s.chains)) {
    if (c.skipped) L.push(`- ${CHAIN_UA[k] || k}: пропущено.`);
    else if (!c.ok) L.push(`- ${CHAIN_UA[k] || k}: помилка, дані не отримано.`);
    else L.push(`- ${CHAIN_UA[k] || k}: блоки ${c.from_block}–${c.to_block}, переказів ${c.transfers}.`);
  }
  L.push(`- Різних токенів у переказах: ${s.prices.tokens_seen}, з ціною: ${s.prices.tokens_priced}. Токени без ціни (часто це спам, який розсилають на відомі гаманці) не враховуються.`);
  const exs = s.prices.exchanges || {};
  L.push(`- Біржі: ${EXCHANGES.map((k) => { const e = exs[k]; if (!e) return `${EX_NAME[k]} (не перевірялась)`; return e.ok ? `${e.name} (працює, пар до долара ${e.usd_pairs}, знайдено токенів зі звіту ${e.tokens_listed}${e.note ? '; частково: ' + (k === 'binance' ? 'не вдалося відсіяти зняті з торгів пари' : 'ціни довантажувались по одній') : ''})` : `${e.name} (недоступна)`; }).join(', ')}.`);
  const ps = s.prices.price_sources || {};
  L.push(`- Звідки ціни: Binance ${ps.binance ?? 0}, Bybit ${ps.bybit ?? 0}, OKX ${ps.okx ?? 0}, Coinbase ${ps.coinbase ?? 0}, CoinGecko ${ps.coingecko ?? 0} токенів. Спершу береться біржова ціна (Binance, далі Bybit, OKX, Coinbase), CoinGecko — лише якщо токена немає на жодній з них. Перелік контрактів CoinGecko: ${s.prices.coingecko_map}.`);
  L.push('');
  L.push('Машинна версія для бота: `watch_state.json`. Список гаманців і джерела: `wallets.json`.');
  L.push('');
  return L.join('\n');
}

// ---------- selftest ----------
async function selftest() {
  const lines = []; let critical = true;
  const say = (ok, text) => { lines.push(`${ok ? 'OK  ' : 'FAIL'} ${text}`); console.log(`${ok ? 'OK  ' : 'FAIL'} ${text}`); };
  console.log('Selftest: RPC connectivity, log decoding on a known transaction, price lookup, exchange listings (Binance, Bybit, OKX, Coinbase).');
  const { wallets } = loadWallets(() => {});
  for (const [ck, chain] of Object.entries(CHAINS)) {
    if (chain.unsupported) { console.log(`SKIP ${chain.name}: ${chain.reason}`); continue; }
    let anyLogs = false;
    const addrs = wallets.filter((w) => w.chain === ck).map((w) => pad32(w.address));
    for (const ep of chain.endpoints) {
      const t0 = Date.now();
      try {
        const n = parseInt(await rpcOnce(ep, 'eth_blockNumber', [], chain), 16);
        let logsTxt = 'logs not used';
        if (ep.logs !== false) {
          try { const r = await rpcOnce(ep, 'eth_getLogs', [{ fromBlock: hex(n - Math.min(50, ep.maxRange - 1)), toBlock: hex(n), topics: [TRANSFER_TOPIC, null, addrs.length ? addrs : null] }], chain); logsTxt = `logs ok (${r.length})`; anyLogs = true; } catch (e) { logsTxt = 'logs FAIL: ' + e.message.slice(0, 80); }
        }
        say(true, `${chain.name} ${ep.url}: block ${n}, ${Date.now() - t0} ms, ${logsTxt}`);
      } catch (e) { say(false, `${chain.name} ${ep.url}: ${e.message.slice(0, 100)}`); }
    }
    if (!anyLogs) { critical = false; say(false, `${chain.name}: no endpoint answered a log query`); }
  }
  // known transaction decode
  try {
    const chain = CHAINS[SELFTEST_TX.chain];
    const rc = await rpc(chain, 'eth_getTransactionReceipt', [SELFTEST_TX.hash]);
    const l = rc.logs.find((x) => x.topics[0] === TRANSFER_TOPIC && x.address.toLowerCase() === SELFTEST_TX.token);
    const from = '0x' + l.topics[1].slice(26), to = '0x' + l.topics[2].slice(26), raw = BigInt(l.data).toString();
    const meta = await tokenMeta(SELFTEST_TX.chain, SELFTEST_TX.token, {});
    const ok = from === SELFTEST_TX.from && to === SELFTEST_TX.to && raw === SELFTEST_TX.raw && meta.symbol === SELFTEST_TX.symbol && meta.decimals === SELFTEST_TX.decimals;
    if (!ok) critical = false;
    say(ok, `decode ${SELFTEST_TX.hash.slice(0, 12)}…: ${formatUnits(BigInt(raw), meta.decimals ?? 0)} ${meta.symbol} from ${from.slice(0, 10)}… (Jump Trading) to ${to.slice(0, 10)}…; symbol()/decimals() via eth_call = ${meta.symbol}/${meta.decimals}`);
  } catch (e) { critical = false; say(false, 'decode known transaction: ' + e.message.slice(0, 150)); }
  // prices
  let anyPrice = false;
  try { const t = await binanceTickers(() => {}); const ok = !!(t && t.ETHUSDT > 0); anyPrice = anyPrice || ok; say(ok, `Binance public ticker: ETHUSDT ${t && t.ETHUSDT}, BTCUSDT ${t && t.BTCUSDT}, pairs ${t ? Object.keys(t).length : 0}`); } catch (e) { say(false, 'Binance: ' + e.message); }
  try { const p = await coinGeckoPrices(['ethereum', 'tether'], () => {}); const ok = !!(p.ethereum && p.ethereum.usd > 0); anyPrice = anyPrice || ok; say(ok, `CoinGecko simple/price (keyless): ETH ${p.ethereum && p.ethereum.usd}, USDT ${p.tether && p.tether.usd}`); } catch (e) { say(false, 'CoinGecko price: ' + e.message); }
  try { const m = await loadCoinGeckoMap(() => {}); const e = m.map && m.map.ethereum && m.map.ethereum[SELFTEST_TX.token]; say(!!e, `CoinGecko contract map (${m.source}): USDT contract -> ${e ? e.id : 'not found'}; Ethereum tokens mapped ${m.map ? Object.keys(m.map.ethereum || {}).length : 0}`); } catch (e) { say(false, 'CoinGecko map: ' + e.message); }
  // major exchanges: instrument list + prices, and the 10% sanity check on a made-up same-ticker token
  try {
    const t = await binanceTickers(() => {});
    const books = await loadExchangeBooks(() => {}, t);
    let cgEth = null; try { const p = await coinGeckoPrices(['ethereum'], () => {}); cgEth = p.ethereum ? p.ethereum.usd : null; } catch (e) { /* stays null */ }
    for (const k of EXCHANGES) {
      const b = books[k];
      if (!b.ok) { say(false, `${EX_NAME[k]} (${EX_URLS[k].slice(0, 2).join(' + ')}): ${String(b.error).slice(0, 120)}`); continue; }
      const m = await exchangeMatch(k, 'WETH', cgEth, b); // exact WETH pair if any, else the ETH pair
      if (m) anyPrice = true;
      say(!!m, `${EX_NAME[k]} public instruments + prices: USD/USDT/USDC pairs ${b.pairs}${b.note ? ' (' + b.note + ')' : ''}; WETH -> ${m ? m.pair + ' ' + m.price : 'not matched'}${cgEth ? ` (CoinGecko ETH ${cgEth})` : ''}`);
    }
    // Coinbase single-product ticker endpoint (used when the bulk stats lack a product)
    try { const j = await httpJson(EX_URLS.coinbase[2].replace('{id}', 'ETH-USD'), 2); const ok = parseFloat(j.price) > 0; say(ok, `Coinbase products/ETH-USD/ticker: ${j.price}`); } catch (e) { say(false, 'Coinbase ticker: ' + e.message); }
    const fake = { ok: true, bases: { TESTX: { USDT: { pair: 'TESTXUSDT', price: 5 } } } };
    const rej = await exchangeMatch('bybit', 'TESTX', 1, fake), acc = await exchangeMatch('bybit', 'TESTX', 5.2, fake);
    say(!rej && !!acc, `same-ticker check: price 5 vs reference 1 -> ${rej ? 'accepted (WRONG)' : 'rejected'}; vs reference 5.2 -> ${acc ? 'accepted' : 'rejected (WRONG)'}`);
    if (rej || !acc) critical = false;
  } catch (e) { say(false, 'exchange listings: ' + e.message); }
  if (!anyPrice) critical = false;
  console.log(critical ? 'SELFTEST PASSED' : 'SELFTEST FAILED');
  return critical;
}

// ---------- entry ----------
// Reusable from other programs (alerts.js): require('./watch.js') gives the functions below and runs nothing.
if (require.main !== module) {
  module.exports = { CHAINS, CORE_TOKENS, BINANCE_ALIAS, TRANSFER_TOPIC, CATEGORIES, EXCHANGES, EX_NAME, EX_QUOTES, F, rpcStats,
    sleep, hex, pad32, isAddr, nowIso, readJson, writeJson, formatUnits, cleanSymbol, parseArgs, round, usd, CAT_UA, CHAIN_UA, kyiv,
    rpc, rpcOnce, getLogs, blockTs, blockAtTime, decodeString, tokenMeta, httpJson, loadCoinGeckoMap, coinGeckoPrices, binanceTickers,
    loadExchangeBooks, exchangeMatch, bookUsd, loadWallets, collectChain, run, renderMd, selftest };
  return;
}
(async () => {
  const opts = parseArgs(process.argv.slice(2));
  try {
    if (opts.selftest) { process.exit((await selftest()) ? 0 : 1); }
    const r = await run(opts);
    if (!r.ok) { console.error('No usable data: ' + r.reason + '. Files not changed.'); process.exit(1); }
    process.exit(0);
  } catch (e) { console.error('Fatal: ' + (e.stack || e.message)); process.exit(1); }
})();
