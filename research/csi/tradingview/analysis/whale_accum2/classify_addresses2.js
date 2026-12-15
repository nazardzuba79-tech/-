#!/usr/bin/env node
// Step 3: address classification INPUTS for the multi-wallet accumulation study. No prices, no returns, no outcomes.
//  a) curated known addresses (exchanges, bridges, DEX routers/vaults, burn) with a public source; every curated address
//     outside whales/wallets.json is checked against the public Etherscan address-page title (name tag) and kept only if the
//     tag matches the expected entity. If Etherscan shows a bot check ("Just a moment"), checking stops and those
//     addresses are kept with verified=false (they are NOT used as exchanges for the forwarder heuristic).
//  b) Uniswap V2 / SushiSwap / Uniswap V3 pools of each token vs WETH, USDC, USDT, read on-chain from the factories.
//  c) per token: mint recipients (from 0x0), deposit-forwarder heuristic (see DATA_NOTES.md), candidate exchange sinks.
//  d) contract vs EOA (eth_getCode at the latest block, cached) for the most relevant addresses of every token.
// Usage: node classify_addresses.js [--top=200] [--hours=3]
// Output: exports/big/whale_accum2/labels/* (v2 copy of analysis/whale_accum/classify_addresses.js: only the output folder
// and log file differ; caches code_cache.json, lp_pools.json, etherscan_title_cache.json are seeded from the v1 labels folder)
// v2 changes (2026-12-05): Etherscan is read from the cached titles only (no new page fetches, so no browser-like requests;
// sinks without a cached title get no tag, i.e. 'not checked'); pass --etherscan-fetch to restore the v1 behaviour.
// eth_getCode goes in JSON-RPC batches (polkachu 50 per call, MEV Blocker 10 per call) instead of one address per call.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const readline = require('node:readline');
const L = require('../whale_accum/lib');

const OUT = L.OUT;
const OUT2 = path.join(L.ROOT, 'exports', 'big', 'whale_accum2');
const LBL = path.join(OUT2, 'labels'); // v2: labels written here; v1 labels in exports/big/whale_accum/labels stay untouched
fs.mkdirSync(path.join(LBL, 'per_token'), { recursive: true });
const log = L.mkLogger(path.join(OUT2, 'classify2.log'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const TOP = +arg('top', 200);
const HOURS = +arg('hours', 3);
const DEADLINE = Date.now() + HOURS * 3600e3;
const FWD_WINDOW = 48 * 3600, FWD_SHARE = 0.9, SINK_MIN_FORWARDERS = 100;

const ZERO = '0x0000000000000000000000000000000000000000';
const WETH = '0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2', USDC = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', USDT = '0xdac17f958d2ee523a2206206994597c13d831ec7';
const QUOTES = { WETH, USDC, USDT };
const FACTORIES = {
  uniswap_v2: { addr: '0x5c69bee701ef814a2b6a3edd4b1652cb9cc5aa6f', kind: 'v2', src: 'https://docs.uniswap.org/contracts/v2/reference/smart-contracts/v2-deployments' },
  sushiswap_v2: { addr: '0xc0aee478e3658e2610c5f7a4a2e1777ce9e4f2ac', kind: 'v2', src: 'https://docs.sushi.com/contracts/cpamm' },
  uniswap_v3: { addr: '0x1f98431c8ad98523631ae4a59f267346ea31f984', kind: 'v3', src: 'https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments' },
};
// expect = regex (case-insensitive) that must match the Etherscan name tag (title part before ' | ') in the Etherscan name tag (case-insensitive) for the address to be accepted
const CURATED = [
  ['burn', 'Null / mint-burn address', ZERO, null, 'ERC-20 convention: Transfer from 0x0 = mint, to 0x0 = burn'],
  ['burn', 'Dead address', '0x000000000000000000000000000000000000dead', null, 'Common burn address (no private key)'],
  ['burn', 'Burn 0x...0001', '0x0000000000000000000000000000000000000001', null, 'Precompile address used as a burn sink'],
  ['dex', 'Uniswap V2 Router 2', '0x7a250d5630b4cf539739df2c5dacb4c659f2488d', 'uniswap', 'https://docs.uniswap.org/contracts/v2/reference/smart-contracts/v2-deployments'],
  ['dex', 'Uniswap V3 SwapRouter', '0xe592427a0aece92de3edee1f18e0157c05861564', 'uniswap', 'https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments'],
  ['dex', 'Uniswap V3 SwapRouter02', '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45', 'uniswap', 'https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments'],
  ['dex', 'Uniswap Universal Router (old)', '0xef1c6e67703c7bd7107eed8303fbe6ec2554bf6b', 'uniswap', 'https://github.com/Uniswap/universal-router/tree/main/deploy-addresses'],
  ['dex', 'Uniswap Universal Router', '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad', 'uniswap', 'https://github.com/Uniswap/universal-router/tree/main/deploy-addresses'],
  ['dex', 'Uniswap V4 PoolManager (holds all V4 pool balances)', '0x000000000004444c5dc75cb358380d2e3de08a90', 'uniswap', 'https://docs.uniswap.org/contracts/v4/deployments'],
  ['dex', 'Uniswap Permit2', '0x000000000022d473030f116ddee9f6b43ac78ba3', 'permit2', 'https://docs.uniswap.org/contracts/v4/deployments'],
  ['dex', 'SushiSwap Router', '0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f', 'sushi', 'https://docs.sushi.com/contracts/cpamm'],
  ['dex', 'Balancer V2 Vault (holds all V2 pool balances)', '0xba12222222228d8ba445958a75a0704d566bf2c8', 'balancer', 'https://docs.balancer.fi/reference/contracts/deployment-addresses/mainnet.html'],
  ['dex', '1inch Aggregation Router V5', '0x1111111254eeb25477b68fb85ed929f73a960582', '1inch|aggregation router', 'https://portal.1inch.dev/documentation/contracts/aggregation-protocol/aggregation-introduction'],
  ['dex', '1inch Aggregation Router V6', '0x111111125421ca6dc452d289314280a0f8842a65', '1inch', 'https://portal.1inch.dev/documentation/contracts/aggregation-protocol/aggregation-introduction'],
  ['dex', '0x Exchange Proxy', '0xdef1c0ded9bec7f1a1670819833240f027b25eff', 'exchange proxy', 'https://0x.org/docs/developer-resources/core-concepts/contracts'],
  ['dex', 'CoW Protocol GPv2Settlement', '0x9008d19f58aabd9ed0d60971565aa8510560ab41', 'cow', 'https://docs.cow.fi/cow-protocol/reference/contracts/core'],
  ['bridge', 'Arbitrum L1 ERC20 Gateway', '0xa3a7b6f88361f48403514059f1f16c8e78d60eec', 'arbitrum', 'https://docs.arbitrum.io/build-decentralized-apps/reference/contract-addresses'],
  ['bridge', 'Arbitrum L1 Custom Gateway', '0xcee284f754e854890e311e3280b767f80797180d', 'arbitrum', 'https://docs.arbitrum.io/build-decentralized-apps/reference/contract-addresses'],
  ['bridge', 'Optimism L1 Standard Bridge', '0x99c9fc46f92e8a1c0dec1b1747d010903e884be1', 'optimism', 'https://docs.optimism.io/chain/addresses'],
  ['bridge', 'Base L1 Standard Bridge', '0x3154cf16ccdb4c6d922629664174b904d80f2c35', 'base', 'https://docs.base.org/base-chain/network-information/base-contracts'],
  ['bridge', 'Polygon ERC20 Predicate (PoS bridge)', '0x40ec5b33f54e0e8a33a975908c5ba1c14e5bbbdf', 'polygon', 'https://docs.polygon.technology/pos/reference/contracts/genesis-contracts/'],
  ['bridge', 'Wormhole Token Bridge', '0x3ee18b2214aff97000d974cf647e7c347e8fa585', 'wormhole', 'https://wormhole.com/docs/products/reference/contract-addresses/'],
  ['exchange', 'Binance 7 / Cold Wallet 7', '0xbe0eb53f46cd790cd13851d5eff43d12404d33e8', 'binance', 'https://etherscan.io/address/0xbe0eb53f46cd790cd13851d5eff43d12404d33e8'],
  ['exchange', 'Binance 15', '0x21a31ee1afc51d94c2efccaa2092ad1028285549', 'binance', 'https://etherscan.io/address/0x21a31ee1afc51d94c2efccaa2092ad1028285549'],
  ['exchange', 'Binance 16', '0xdfd5293d8e347dfe59e90efd55b2956a1343963d', 'binance', 'https://etherscan.io/address/0xdfd5293d8e347dfe59e90efd55b2956a1343963d'],
  ['exchange', 'Binance 28', '0x5a52e96bacdabb82fd05763e25335261b270efcb', 'binance', 'https://etherscan.io/address/0x5a52e96bacdabb82fd05763e25335261b270efcb'],
  ['exchange', 'Binance (old hot wallet 1)', '0x3f5ce5fbfe3e9af3971dd833d26ba9b5c936f0be', 'binance', 'https://etherscan.io/address/0x3f5ce5fbfe3e9af3971dd833d26ba9b5c936f0be'],
  ['exchange', 'Binance 2', '0xd551234ae421e3bcba99a0da6d736074f22192ff', 'binance', 'https://etherscan.io/address/0xd551234ae421e3bcba99a0da6d736074f22192ff'],
  ['exchange', 'Binance 3', '0x564286362092d8e7936f0549571a803b203aaced', 'binance', 'https://etherscan.io/address/0x564286362092d8e7936f0549571a803b203aaced'],
  ['exchange', 'Binance 4', '0x0681d8db095565fe8a346fa0277bffde9c0edbbf', 'binance', 'https://etherscan.io/address/0x0681d8db095565fe8a346fa0277bffde9c0edbbf'],
  ['exchange', 'Binance 5', '0xfe9e8709d3215310075d67e3ed32a380ccf451c8', 'binance', 'https://etherscan.io/address/0xfe9e8709d3215310075d67e3ed32a380ccf451c8'],
  ['exchange', 'Binance 6', '0x4e9ce36e442e55ecd9025b9a6e0d88485d628a67', 'binance', 'https://etherscan.io/address/0x4e9ce36e442e55ecd9025b9a6e0d88485d628a67'],
  ['exchange', 'Kraken (hot wallet 1)', '0x2910543af39aba0cd09dbb2d50200b3e800a63d2', 'kraken', 'https://etherscan.io/address/0x2910543af39aba0cd09dbb2d50200b3e800a63d2'],
  ['exchange', 'Kraken 13', '0xda9dfa130df4de4673b89022ee50ff26f6ea73cf', 'kraken', 'https://etherscan.io/address/0xda9dfa130df4de4673b89022ee50ff26f6ea73cf'],
  ['exchange', 'Coinbase 2', '0x503828976d22510aad0201ac7ec88293211d23da', 'coinbase', 'https://etherscan.io/address/0x503828976d22510aad0201ac7ec88293211d23da'],
  ['exchange', 'Coinbase 3', '0xddfabcdc4d8ffc6d5beaf154f18b778f892a0740', 'coinbase', 'https://etherscan.io/address/0xddfabcdc4d8ffc6d5beaf154f18b778f892a0740'],
  ['exchange', 'Coinbase 4', '0x3cd751e6b0078be393132286c442345e5dc49699', 'coinbase', 'https://etherscan.io/address/0x3cd751e6b0078be393132286c442345e5dc49699'],
  ['exchange', 'Coinbase 5', '0xb5d85cbf7cb3ee0d56b3bb207d5fc4b82f43f511', 'coinbase', 'https://etherscan.io/address/0xb5d85cbf7cb3ee0d56b3bb207d5fc4b82f43f511'],
  ['exchange', 'Coinbase 6', '0xeb2629a2734e272bcc07bda959863f316f4bd4cf', 'coinbase', 'https://etherscan.io/address/0xeb2629a2734e272bcc07bda959863f316f4bd4cf'],
  ['exchange', 'Gate.io', '0x0d0707963952f2fba59dd06f2b425ace40b492fe', 'gate', 'https://etherscan.io/address/0x0d0707963952f2fba59dd06f2b425ace40b492fe'],
  ['exchange', 'KuCoin', '0xd6216fc19db775df9774a6e33526131da7d19a2c', 'kucoin', 'https://etherscan.io/address/0xd6216fc19db775df9774a6e33526131da7d19a2c'],
  ['exchange', 'Crypto.com', '0x6262998ced04146fa42253a5c0af90ca02dfd2a3', 'crypto\\.com', 'https://etherscan.io/address/0x6262998ced04146fa42253a5c0af90ca02dfd2a3'],
  ['exchange', 'HTX / Huobi', '0xab5c66752a9e8167967685f1450532fb96d5d24f', 'huobi|htx', 'https://etherscan.io/address/0xab5c66752a9e8167967685f1450532fb96d5d24f'],
  ['exchange', 'Bitfinex', '0x77134cbc06cb00b66f4c7e623d5fdbf6777635ec', 'bitfinex', 'https://etherscan.io/address/0x77134cbc06cb00b66f4c7e623d5fdbf6777635ec'],
  ['exchange', 'OKX (OKEx 2)', '0x236f9f97e0e62388479bf9e5ba4889e46b0273c3', 'okx|okex', 'https://etherscan.io/address/0x236f9f97e0e62388479bf9e5ba4889e46b0273c3'],
  ['exchange', 'Bitget', '0x0639556f03714a74a5feeaf5736a4a64ff70d206', 'bitget', 'https://etherscan.io/address/0x0639556f03714a74a5feeaf5736a4a64ff70d206'],
  ['exchange', 'MEXC', '0x75e89d5979e4f6fba9f97c104c2f0afb3f1dcb88', 'mexc', 'https://etherscan.io/address/0x75e89d5979e4f6fba9f97c104c2f0afb3f1dcb88'],
];

// ---------- Etherscan name-tag check (public address page title only; stop on any bot check) ----------
const VERIFY_CACHE = path.join(LBL, 'etherscan_title_cache.json');
const SINK_TAG_TOP = +arg('sink-tags', 150);
const ETHERSCAN_FETCH = process.argv.includes('--etherscan-fetch');
const EXCHANGE_TAG = /binance|coinbase|kraken|okx|okex|bybit|kucoin|bitget|mexc|gate|htx|huobi|crypto\.com|bitfinex|bitstamp|gemini|upbit|bithumb|poloniex|bitmart|lbank|whitebit|bingx|bitvavo|robinhood|ftx|coinone|bitpanda|bitrue|indodax|hitbtc|mercado bitcoin|coinex|nexo|celsius|bittrex|btcturk|xt.com|coinspot|paribu|ourbit|changenow|simpleswap|voyager|cobo|korbit|bitflyer|ascendex|probit|phemex|hotbit|digifinex|latoken|bitkub|bitso|luno|swissborg|wazirx|zebpay|coinlist|bitbank|bitkub|deposit|exchange|hot wallet|cold wallet/i;
async function tagSinks(addrs) {
  const cache = L.readJson(VERIFY_CACHE, {});
  const out = {};
  for (const a of addrs) {
    if (!(cache[a] && cache[a].title != null)) {
      if (!ETHERSCAN_FETCH) continue; // v2: cache only, this sink stays untagged (not checked)
      await L.sleep(4000);
      try {
        const r = await fetch(`https://etherscan.io/address/${a}`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'text/html' }, signal: AbortSignal.timeout(30000) });
        const t = await r.text();
        const title = ((t.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/\s+/g, ' ').trim();
        if (r.status !== 200 || /just a moment|attention required|captcha/i.test(title)) { log(`Etherscan bot check / HTTP ${r.status}: stopping sink tag checks`); break; }
        cache[a] = { title, fetched_at: new Date().toISOString() }; L.writeJson(VERIFY_CACHE, cache);
      } catch (e) { log(`Etherscan fetch error ${a}: ${e.message}`); continue; }
    }
    const name = cache[a].title.split('|')[0].trim();
    const tag = /^address\b/i.test(name) ? '' : name;
    out[a] = { tag, exchange: !!tag && EXCHANGE_TAG.test(tag) };
  }
  const n = Object.values(out); log(`candidate sinks tagged: ${addrs.length} asked, ${n.length} with a cached/checked page title, ${n.filter((x) => x.tag).length} with a public name tag, ${n.filter((x) => x.exchange).length} exchange-like`);
  L.writeJson(path.join(LBL, 'candidate_sink_tags.json'), out);
  return out;
}
async function verifyCurated() {
  const cache = L.readJson(VERIFY_CACHE, {});
  let blocked = false;
  for (const [cat, label, addr, expect] of CURATED) {
    if (!expect || cat !== 'exchange' && cat !== 'bridge' && cat !== 'dex') continue;
    if (cache[addr] && cache[addr].title != null) continue;
    if (blocked || !ETHERSCAN_FETCH) continue;
    await L.sleep(3500);
    try {
      const r = await fetch(`https://etherscan.io/address/${addr}`, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'text/html' }, signal: AbortSignal.timeout(30000) });
      const t = await r.text();
      const title = ((t.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '').replace(/\s+/g, ' ').trim();
      if (r.status !== 200 || /just a moment|attention required|captcha/i.test(title)) { blocked = true; log(`Etherscan bot check / HTTP ${r.status}: stopping name-tag checks`); continue; }
      cache[addr] = { title, fetched_at: new Date().toISOString() };
      L.writeJson(VERIFY_CACHE, cache);
    } catch (e) { log(`Etherscan fetch error ${addr}: ${e.message}`); }
  }
  return { cache, blocked };
}

// ---------- contract / EOA ----------
const CODE_CACHE = path.join(LBL, 'code_cache.json');
const codeCache = L.readJson(CODE_CACHE, {});
function kindOf(code) { if (!code || code === '0x') return 'eoa'; if (/^0xef0100/i.test(code)) return 'eoa_7702_delegated'; return 'contract'; }
async function fetchCodes(addrs) {
  const todo = [...new Set(addrs)].filter((a) => !codeCache[a]);
  log(`getCode: ${todo.length} new addresses (cache ${Object.keys(codeCache).length})`);
  let i = 0, done = 0, lastSave = Date.now(); const retry = new Map();
  const singles = L.ENDPOINTS.filter((e) => (process.argv.find((a) => a.startsWith('--code-eps=')) || '--code-eps=polkachu').slice(11).split(',').includes(e.name));
  const mev = L.ENDPOINTS.find((e) => e.name === 'mevblocker');
  const next = (n) => { const out = todo.slice(i, i + n); i += n; return out; };
  async function single(ep) {
    while (i < todo.length && Date.now() < DEADLINE) {
      const [a] = next(1); if (!a) break;
      for (let k = 0; k < 6; k++) {
        try { const c = await L.rpcOnce(ep, 'eth_getCode', [a, 'latest'], 30000); codeCache[a] = { k: kindOf(c), n: (c.length - 2) / 2 }; done++; break; }
        catch (e) { await L.sleep(1000 * (k + 1)); if (e.kind === 'rate') ep.minGapMs = Math.min(3000, ep.minGapMs + 100); }
      }
      if (Date.now() - lastSave > 60000) { L.writeJson(CODE_CACHE, codeCache, false); lastSave = Date.now(); log(`getCode ${done}/${todo.length}`); }
    }
  }
  async function batch(ep, size) {
    while (i < todo.length && Date.now() < DEADLINE) {
      const as = next(size); if (!as.length) break;
      let ok = false;
      for (let k = 0; k < 4 && !ok; k++) {
        try {
          const wait = (ep.lastCall || 0) + 600 - Date.now(); if (wait > 0) await L.sleep(wait); ep.lastCall = Date.now();
          const r = await fetch(ep.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': L.UA },
            body: JSON.stringify(as.map((a, j) => ({ jsonrpc: '2.0', id: j, method: 'eth_getCode', params: [a, 'latest'] }))), signal: AbortSignal.timeout(30000) });
          const j = JSON.parse(await r.text());
          if (!Array.isArray(j)) throw new Error('not array');
          for (const x of j) if (x && x.result != null && as[x.id]) { codeCache[as[x.id]] = { k: kindOf(x.result), n: (x.result.length - 2) / 2 }; done++; }
          ok = true;
        } catch (e) { await L.sleep(2000 * (k + 1)); }
      }
      for (const a of as) if (!codeCache[a] && (retry.set(a, (retry.get(a) || 0) + 1).get(a)) < 3) todo.push(a); // retry later
    }
  }
  const polk = L.ENDPOINTS.find((e) => e.name === 'polkachu');
  if (process.argv.some((a) => a.startsWith('--code-eps='))) await Promise.all([...singles.map(single), batch(mev, 10)]);
  else await Promise.all([batch(polk, 50), batch(mev, 10)]);
  L.writeJson(CODE_CACHE, codeCache, false);
  log(`getCode finished: ${done} fetched, ${todo.filter((a) => !codeCache[a]).length} missing`);
}

// ---------- pools ----------
const POOLS = path.join(LBL, 'lp_pools.json');
async function findPools(tokens) {
  const pools = L.readJson(POOLS, {});
  const pad = (a) => a.slice(2).padStart(64, '0');
  for (const t of tokens) {
    if (pools[t.contract]) continue;
    const found = [];
    for (const [qn, q] of Object.entries(QUOTES)) {
      if (q === t.contract) continue;
      for (const [fn, f] of Object.entries(FACTORIES)) {
        const fees = f.kind === 'v3' ? [100, 500, 3000, 10000] : [null];
        for (const fee of fees) {
          const data = f.kind === 'v2' ? '0xe6a43905' + pad(t.contract) + pad(q) : '0x1698ee82' + pad(t.contract) + pad(q) + fee.toString(16).padStart(64, '0');
          let r = null; try { r = await L.rpc('eth_call', [{ to: f.addr, data }, 'latest']); } catch (e) { r = null; }
          if (r && r.length >= 66) { const a = '0x' + r.slice(26, 66); if (a !== ZERO) found.push({ pool: a, dex: fn, quote: qn, fee }); }
        }
      }
    }
    pools[t.contract] = found; L.writeJson(POOLS, pools);
  }
  return pools;
}

// ---------- per-token pass ----------
async function tokenPass(t, file, dec, exchanges, labelled) {
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  const A = new Map(); // address -> stats
  const get = (a) => { let s = A.get(a); if (!s) { s = { in: 0, out: 0, nIn: 0, nOut: 0, minted: 0, lots: [], lotHead: 0, fwdEx: 0, dest: null }; A.set(a, s); } return s; };
  const scale = 10 ** Math.min(dec, 300);
  let rows = 0, minted = 0, burned = 0, volume = 0;
  let header = true;
  for await (const line of rl) {
    if (header) { header = false; continue; }
    if (!line) continue;
    const c = line.split(',');
    const ts = +c[1], from = c[4], to = c[5], v = Number(c[6]) / scale;
    rows++;
    if (!(v > 0)) continue;
    volume += v;
    if (from === ZERO) { minted += v; get(to).minted += v; }
    if (to === ZERO || to === '0x000000000000000000000000000000000000dead') burned += v;
    const r = get(to); r.in += v; r.nIn++; r.lots.push([ts, v]);
    const s = get(from); s.out += v; s.nOut++;
    // consume lots FIFO; lots older than 48 h are dropped (they no longer count as "forwarded within 48 h")
    let rem = v, credit = 0;
    while (rem > 1e-18 && s.lotHead < s.lots.length) {
      const lot = s.lots[s.lotHead];
      if (ts - lot[0] > FWD_WINDOW) { s.lotHead++; continue; }
      const take = Math.min(rem, lot[1]); lot[1] -= take; rem -= take; credit += take;
      if (lot[1] <= 1e-18) s.lotHead++;
    }
    if (s.lotHead > 64 && s.lotHead > s.lots.length / 2) { s.lots = s.lots.slice(s.lotHead); s.lotHead = 0; }
    if (credit > 0) {
      if (exchanges.has(to)) s.fwdEx += credit;
      if (!s.dest) s.dest = new Map();
      if (s.dest.size < 8 || s.dest.has(to)) s.dest.set(to, (s.dest.get(to) || 0) + credit);
    }
  }
  // forwarders and sink candidates
  const fwdKnown = [], sinkCount = new Map(), fwdTo = new Map();
  for (const [a, s] of A) {
    if (a === ZERO || labelled.has(a) || !(s.in > 0)) continue;
    if (s.fwdEx / s.in >= FWD_SHARE) fwdKnown.push(a);
    if (s.dest) for (const [x, amt] of s.dest) if (amt / s.in >= FWD_SHARE && !labelled.has(x) && x !== ZERO) { sinkCount.set(x, (sinkCount.get(x) || 0) + 1); fwdTo.set(a, x); }
  }
  const arr = [...A.entries()].filter(([a]) => a !== ZERO);
  const topNet = arr.slice().sort((x, y) => (y[1].in - y[1].out) - (x[1].in - x[1].out)).slice(0, TOP).map(([a]) => a);
  const topIn = arr.slice().sort((x, y) => y[1].in - x[1].in).slice(0, Math.ceil(TOP / 4)).map(([a]) => a);
  const mintRecipients = arr.filter(([, s]) => s.minted > 0).sort((x, y) => y[1].minted - x[1].minted).slice(0, 200)
    .map(([a, s]) => ({ address: a, minted: s.minted, shareOfMinted: minted > 0 ? +(s.minted / minted).toFixed(6) : null }));
  const busyContractsCand = arr.filter(([, s]) => s.nIn + s.nOut >= 1000).map(([a]) => a);
  return { rows, addresses: A.size, volume, minted, burned, fwdKnown, sinkCount, fwdTo, topNet, topIn, mintRecipients, busyContractsCand,
    stat: (a) => { const s = A.get(a); return s ? { in: s.in, out: s.out, nIn: s.nIn, nOut: s.nOut } : null; } };
}

(async () => {
  const uni = L.readJson(path.join(OUT, 'universe.json'), null);
  const fst = L.readJson(path.join(OUT, 'fetch_state.json'), null);
  if (!uni || !fst) throw new Error('run fetch_universe.js and fetch_logs.js first');
  const uniBy = new Map(uni.tokens.filter((t) => t.contract).map((t) => [t.contract, t]));
  const done = Object.values(fst.tokens).filter((s) => s.status === 'done' && uniBy.get(s.contract) && uniBy.get(s.contract).include);
  log(`classify start: ${done.length} tokens with complete logs, top=${TOP}`);

  // known addresses
  const wallets = L.readJson(path.join(L.ROOT, 'whales', 'wallets.json'), { wallets: [] }).wallets.filter((w) => w.chain === 'ethereum');
  const { cache: titles, blocked } = await verifyCurated();
  const known = {};
  for (const w of wallets) known[w.address.toLowerCase()] = { category: w.category === 'exchange' ? 'exchange' : w.category, label: w.label, entity: w.entity,
    source: 'whales/wallets.json -> ' + w.source_url, verified: true, verification: 'whales/wallets.json (checked 2026-12-02 by the whale watcher)' };
  for (const [cat, label0, addr, expect, src] of CURATED) {
    let label = label0;
    if (known[addr]) continue;
    let verified = !expect, verification = expect ? 'not checked' : 'convention (no private key / ERC-20 standard)';
    const tt = titles[addr];
    if (expect && tt) { const name = tt.title.split('|')[0]; verified = !/^\s*address\b/i.test(name) && new RegExp(expect, 'i').test(name); verification = `Etherscan page title: "${tt.title.slice(0, 120)}"`; if (verified) label = name.trim(); }
    known[addr] = { category: cat, label, source: src, verified, verification };
  }
  L.writeJson(path.join(LBL, 'known_addresses.json'), { built: new Date().toISOString(), etherscanBlocked: blocked, addresses: known });
  const exchanges = new Set(Object.entries(known).filter(([, k]) => k.category === 'exchange' && k.verified).map(([a]) => a));
  log(`known addresses: ${Object.keys(known).length}, verified exchanges ${exchanges.size}, unverified ${Object.values(known).filter((k) => !k.verified).map((k) => k.label).join('; ') || 'none'}`);

  // pools
  const toks = done.map((s) => ({ ...s, ...uniBy.get(s.contract) }));
  const pools = await findPools(toks);
  const poolSet = new Set(); Object.values(pools).forEach((ps) => ps.forEach((p) => poolSet.add(p.pool)));
  log(`pools: ${poolSet.size} Uniswap V2 / Sushi / Uniswap V3 pools for ${toks.length} tokens`);

  const labelledBase = new Set([...Object.entries(known).filter(([, k]) => k.verified).map(([a]) => a), ...poolSet]);
  const global = new Map(); // address -> {fwdKnown: n tokens, fwdCand: n, sinkTokens: n, mintTokens: n}
  const g = (a) => { let x = global.get(a); if (!x) { x = { fwdKnownTokens: 0, fwdCandTokens: 0, sinkTokens: 0, sinkForwarders: 0, mintTokens: 0, topTokens: 0, busyTokens: 0 }; global.set(a, x); } return x; };
  const sinkByToken = {};
  const perTokenSummary = [];
  for (const t of toks) {
    const outF = path.join(LBL, 'per_token', `${t.file}.json.gz`);
    const file = path.join(OUT, 'logs', `${t.file}.csv.gz`);
    const labelled = new Set([...labelledBase, t.contract]);
    const r = await tokenPass(t, file, t.chain_check.decimals, exchanges, labelled);
    for (const a of r.fwdKnown) g(a).fwdKnownTokens++;
    for (const [x, n] of r.sinkCount) { g(x).sinkForwarders += n; if (n >= 5) (sinkByToken[t.contract] = sinkByToken[t.contract] || {})[x] = n; }
    for (const m of r.mintRecipients) g(m.address).mintTokens++;
    for (const a of new Set([...r.topNet, ...r.topIn])) g(a).topTokens++;
    for (const a of r.busyContractsCand) g(a).busyTokens++;
    const obj = { token: t.base, contract: t.contract, decimals: t.chain_check.decimals, rows: r.rows, addresses: r.addresses,
      volumeTokens: r.volume, mintedTokens: r.minted, burnedTokens: r.burned, pools: pools[t.contract] || [],
      forwardersToKnownExchange: r.fwdKnown, forwarderOf: Object.fromEntries(r.fwdTo), sinkCounts: Object.fromEntries([...r.sinkCount].filter(([, n]) => n >= 5)),
      mintRecipients: r.mintRecipients, topNetReceivers: r.topNet.map((a) => ({ address: a, ...r.stat(a) })), topGrossReceivers: r.topIn };
    fs.writeFileSync(outF, zlib.gzipSync(JSON.stringify(obj)));
    perTokenSummary.push({ token: t.base, contract: t.contract, rows: r.rows, addresses: r.addresses, forwardersToKnownExchange: r.fwdKnown.length, pools: (pools[t.contract] || []).length });
    log(`${t.base}: rows ${r.rows}, addresses ${r.addresses}, forwarders to known exchanges ${r.fwdKnown.length}, pools ${(pools[t.contract] || []).length}`);
  }
  // candidate exchange sinks: unlabelled addresses receiving >= 90 % forwards (48 h) from >= SINK_MIN_FORWARDERS distinct addresses (summed over tokens)
  const candSinks = [...global.entries()].filter(([a, x]) => x.sinkForwarders >= SINK_MIN_FORWARDERS && !labelledBase.has(a)).map(([a]) => a);
  const candSinkSet = new Set(candSinks);
  // contract / EOA for: top receivers, candidate sinks, mint recipients, busy addresses
  const want = [...global.entries()].filter(([a, x]) => x.topTokens || x.mintTokens || x.busyTokens || candSinkSet.has(a)).map(([a]) => a);
  await fetchCodes([...want, ...Object.keys(known), ...poolSet]);
  const candSinkEoa = new Set(candSinks.filter((a) => codeCache[a] && codeCache[a].k !== 'contract'));
  // check the public Etherscan name tag of the top candidate sinks (same polite title fetch, stops on any bot check)
  const sinkTags = await tagSinks([...candSinkEoa].sort((x, y) => global.get(y).sinkForwarders - global.get(x).sinkForwarders).slice(0, SINK_TAG_TOP));
  // second pass on per-token files: forwarders to candidate (EOA) sinks
  for (const t of toks) {
    const f = path.join(LBL, 'per_token', `${t.file}.json.gz`);
    const o = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
    o.forwardersToCandidateSink = Object.entries(o.forwarderOf).filter(([, x]) => candSinkEoa.has(x)).map(([a]) => a);
    for (const a of o.forwardersToCandidateSink) g(a).fwdCandTokens++;
    delete o.forwarderOf;
    fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(o)));
  }
  // global flags table
  const lines = ['address,code_kind,code_bytes,known_category,known_label,known_verified,lp_pool,candidate_exchange_sink,sink_etherscan_tag,sink_tag_is_exchange,sink_forwarders,fwd_known_exchange_tokens,fwd_candidate_sink_tokens,mint_recipient_tokens,top_receiver_tokens,busy_tokens'];
  for (const [a, x] of global) {
    const k = known[a]; const c = codeCache[a];
    if (!(k || poolSet.has(a) || x.fwdKnownTokens || x.fwdCandTokens || x.mintTokens || x.topTokens || candSinkEoa.has(a))) continue;
    lines.push([a, c ? c.k : '', c ? c.n : '', k ? k.category : '', k ? `"${k.label.replace(/"/g, "'")}"` : '', k ? k.verified : '', poolSet.has(a) ? 1 : 0,
      candSinkEoa.has(a) ? 1 : 0, sinkTags[a] ? `"${sinkTags[a].tag.replace(/"/g, "'")}"` : '', sinkTags[a] ? (sinkTags[a].exchange ? 1 : 0) : '', x.sinkForwarders, x.fwdKnownTokens, x.fwdCandTokens, x.mintTokens, x.topTokens, x.busyTokens].join(','));
  }
  fs.writeFileSync(path.join(LBL, 'address_flags.csv.gz'), zlib.gzipSync(lines.join('\n') + '\n'));
  const summary = { built: new Date().toISOString(), tokens: toks.length, knownAddresses: Object.keys(known).length, verifiedExchanges: exchanges.size,
    pools: poolSet.size, candidateSinksAll: candSinks.length, candidateSinksEoa: candSinkEoa.size, flaggedAddresses: lines.length - 1,
    forwardersKnownExchange: [...global.values()].filter((x) => x.fwdKnownTokens).length, forwardersCandidateSink: [...global.values()].filter((x) => x.fwdCandTokens).length,
    codeChecked: Object.keys(codeCache).length, codeKinds: Object.values(codeCache).reduce((m, c) => { m[c.k] = (m[c.k] || 0) + 1; return m; }, {}),
    params: { FWD_WINDOW_H: FWD_WINDOW / 3600, FWD_SHARE, SINK_MIN_FORWARDERS, TOP }, perToken: perTokenSummary };
  L.writeJson(path.join(LBL, 'classify_summary.json'), summary);
  log(`classify done: ${JSON.stringify({ ...summary, perToken: undefined })}`);
  log(`rpc calls ${L.stats.calls}, errors ${L.stats.errors}`);
})().catch((e) => { log('FATAL ' + (e.stack || e.message)); process.exit(1); });
