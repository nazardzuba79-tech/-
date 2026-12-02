// Shared selection code for R3 (used by R3_fetch.js and R3.js so both pick the same events).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const DAY = 864e5;
const START = Date.parse('2021-01-01T00:00:00Z');
const MAX_LAG_DAYS = 2; // "якщо ф'ючерсу немає 3 дні": perp must exist on the event day or one of the next two days (days 0,1,2)
const HOLD_DAYS = 7;
const DATA_END = Date.parse('2026-12-02T00:00:00Z'); // last daily close available when the data was fetched
// stablecoins and fiat-pegged tokens (USD / EUR / other fiat); gold tokens and staked/wrapped coins are NOT stablecoins here
const STABLE = new Set(['USDT', 'USDC', 'BUSD', 'TUSD', 'USDP', 'PAX', 'DAI', 'UST', 'FDUSD', 'AEUR', 'EURI', 'EUR', 'GBP', 'AUD', 'XUSD', 'USD1', 'BFUSD', 'USDE', 'RLUSD', 'USDS', 'KGST', 'U', 'RWUSD', 'PYUSD', 'SUSD', 'USDJ', 'IDRT', 'BIDR', 'BVND', 'FRXUSD', 'USDEB']);
const PREFIXES = ['', '1000', '10000', '100000', '1000000', '1M'];

function unzipOne(buf) { if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip'); const method = buf.readUInt16LE(8), csize = buf.readUInt32LE(18), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28); const start = 30 + nlen + xlen; let data; if (csize > 0) data = buf.subarray(start, start + csize); else { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); const cs = buf.readUInt32LE(cd + 20); data = buf.subarray(start, start + cs); } return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8'); }

function loadSpot(root) { return JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root, 'exports', 'big', 'binance_spot_usdt_all_1d_20261130.json.gz')))).symbols; }

// every spot USDT pair whose first daily bar is on/after 2021-01-01, with the reason for exclusion if any
function candidateEvents(spot, withExcluded = false) {
  const bases = new Set(Object.values(spot).map((s) => s.base)); const out = [];
  for (const [sym, s] of Object.entries(spot)) {
    if (s.t0 < START) continue;
    let excl = null;
    if (STABLE.has(s.base)) excl = 'stablecoin';
    const m = /^(.+)(UP|DOWN|BULL|BEAR)$/.exec(s.base); if (m && bases.has(m[1])) excl = 'leveraged token';
    if (excl && !withExcluded) continue;
    out.push({ spot: sym, base: s.base, status: s.status, spotT0: s.t0, excl });
  }
  return out.sort((a, b) => a.spotT0 - b.spotT0 || (a.spot < b.spot ? -1 : 1));
}

// USDT-margined crypto perpetuals ever listed (archives incl. removed ones + current exchangeInfo); TradFi (stock/commodity) and index contracts excluded
function perpUniverse(U, info) {
  const excl = new Set(info.symbols.filter((x) => x.contractType !== 'PERPETUAL' || x.underlyingType !== 'COIN').map((x) => x.symbol));
  const set = new Set();
  for (const s of [...U.um_monthly, ...U.um_daily, ...info.symbols.filter((x) => x.contractType === 'PERPETUAL' && x.underlyingType === 'COIN').map((x) => x.symbol)]) {
    if (!s.endsWith('USDT') || s.includes('_')) continue; if (excl.has(s) && !info.symbols.some((x) => x.symbol === s && x.contractType === 'PERPETUAL' && x.underlyingType === 'COIN')) continue; set.add(s);
  }
  return set;
}
function perpCandidates(base, universe) { const o = []; for (const p of PREFIXES) { if (p && /^\d/.test(base)) continue; const s = p + base + 'USDT'; if (universe.has(s)) o.push(s); } return o; }
const firstOf = (f) => { if (!f) return null; const v = [f.fapi, f.vision].filter((x) => x != null); return v.length ? Math.min(...v) : null; };
const dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);

function buildEvents(spot, universe, first) {
  const ev = [];
  for (const c of candidateEvents(spot)) {
    const cands = perpCandidates(c.base, universe).map((s) => ({ s, t: firstOf(first[s]) })).filter((x) => x.t != null).sort((a, b) => a.t - b.t);
    const e = { spot: c.spot, base: c.base, spotStatus: c.status, spotDay: dayStr(c.spotT0), perpCandidates: cands.map((x) => x.s + '@' + dayStr(x.t)) };
    if (!cands.length) { e.eventDay = e.spotDay; e.skip = 'no perpetual ever'; ev.push(e); continue; }
    const p = cands[0]; e.perp = p.s; e.perpDay = dayStr(p.t);
    const eventT = Math.min(c.spotT0, p.t); e.eventDay = dayStr(eventT);
    if (eventT < START) { e.skip = 'event day before 2021 (perpetual older than the spot pair)'; ev.push(e); continue; }
    const lag = Math.round((p.t - eventT) / DAY); e.lagDays = lag;
    if (lag > MAX_LAG_DAYS) { e.skip = 'no perpetual within 3 days'; ev.push(e); continue; }
    const entryT = Math.max(eventT, p.t); e.entryDay = dayStr(entryT);
    e.entryTime = entryT + DAY; e.exitTime = entryT + (1 + HOLD_DAYS) * DAY; // close of the entry day .. close 7 days later
    if (e.exitTime > DATA_END) { e.skip = 'exit after the end of data'; ev.push(e); continue; }
    e.spotAfterEntry = c.spotT0 >= e.entryTime; // the spot pair appeared only after the entry decision (perpetual-first listing)
    ev.push(e);
  }
  return ev;
}
module.exports = { DAY, START, MAX_LAG_DAYS, HOLD_DAYS, DATA_END, STABLE, unzipOne, loadSpot, candidateEvents, perpUniverse, perpCandidates, firstOf, buildEvents, dayStr };
