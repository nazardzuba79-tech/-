// Step 4 of the Wyckoff dataset: funding history per symbol, 2020-01-01 .. 2026-11-30 UTC.
// Source 1: monthly fundingRate zips of data.binance.vision (checked against .CHECKSUM when present).
// Source 2 (fallback only): public API /fapi/v1/fundingRate for months inside the symbol's 1h kline range that have
// no monthly zip, and for any hole in the archive series longer than 2 funding intervals (paged, 1000 rows per call).
// Runs only for symbols kept by fetch_klines.js (stats file with excluded:false).
// Writes exports/big/wyckoff/funding/<SYMBOL>.csv (ms,funding_rate,interval_hours,source; ms is Binance's calc time,
// which can carry a few ms of jitter) and funding_stats/<SYMBOL>.json. Resumable.
// Usage (from research/csi/tradingview): node analysis/wyckoff/fetch_funding.js
const fs = require('fs');
const path = require('path');
const { BIG, getZipChecked, unzipOne, pool, fetchRetry, sleep } = require('./lib_vision');
const UM = 'data/futures/um';
const START = Date.UTC(2020, 0, 1), END = Date.UTC(2026, 11, 1);
const FD = path.join(BIG, 'funding'), SD = path.join(BIG, 'funding_stats'), KS = path.join(BIG, 'k1h_stats');
fs.mkdirSync(FD, { recursive: true }); fs.mkdirSync(SD, { recursive: true });
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'universe.json'), 'utf8'));
let apiChain = Promise.resolve();
function api(sym, a, b) { // serialised, ~2 calls per second at most
  const run = async () => { const out = []; let s = a;
    for (;;) { const t = await fetchRetry(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${sym}&startTime=${s}&endTime=${b}&limit=1000`, 'text'); await sleep(500);
      if (t === null) break; let j; try { j = JSON.parse(t); } catch (e) { break; } if (!Array.isArray(j) || !j.length) break;
      out.push(...j); const last = +j[j.length - 1].fundingTime; if (j.length < 1000 || last >= b) break; s = last + 1; }
    return out; };
  const p = apiChain.then(run); apiChain = p.catch(() => {}); return p;
}
(async () => {
  const kept = U.symbols.filter((s) => { const p = path.join(KS, s.symbol + '.json'); return fs.existsSync(p) && !JSON.parse(fs.readFileSync(p, 'utf8')).excluded; });
  const todo = kept.filter((s) => !fs.existsSync(path.join(SD, s.symbol + '.json')));
  console.log(`kept symbols ${kept.length}, to do ${todo.length}`);
  let done = 0; const t0 = Date.now();
  await pool(todo, 6, async (s) => {
    const sym = s.symbol; const ks = JSON.parse(fs.readFileSync(path.join(KS, sym + '.json'), 'utf8'));
    const rows = new Map(); const ck = { verified: 0, noChecksum: 0, mismatch: [] }; const months = new Set();
    for (const x of s.fundingMonthly) {
      const m = x.f.match(/-(\d{4})-(\d{2})\.zip$/); if (!m) continue; const t = Date.UTC(+m[1], +m[2] - 1, 1); if (t < START || t >= END) continue;
      const r = await getZipChecked(`${UM}/monthly/fundingRate/${sym}/${x.f}`, s.fundingMonthly.some((y) => y.f === x.f + '.CHECKSUM'));
      if (!r.buf) continue; if (r.checked) ck.verified++; else ck.noChecksum++; if (r.mismatch) ck.mismatch.push(x.f);
      months.add(`${m[1]}-${m[2]}`);
      for (const line of unzipOne(r.buf).split('\n')) { const c = line.trim().split(','); if (c.length < 3 || !/^\d/.test(c[0])) continue;
        const ms = +c[0]; if (ms < START || ms >= END || c[2] === '') continue; rows.set(ms, [c[2], c[1], 'vision']); }
    }
    // fallback ranges: months inside the kline range with no archive file, and long holes
    const kFirst = Date.parse(ks.first), kLast = Date.parse(ks.last) + 3600000; const ranges = [];
    for (let d = new Date(Date.UTC(new Date(kFirst).getUTCFullYear(), new Date(kFirst).getUTCMonth(), 1)); d.getTime() < kLast; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
      const key = d.toISOString().slice(0, 7); if (!months.has(key)) ranges.push([Math.max(d.getTime(), kFirst), Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1), kLast) - 1]); }
    let keys = [...rows.keys()].sort((a, b) => a - b);
    for (let i = 1; i < keys.length; i++) { const iv = (+rows.get(keys[i])[1] || 8) * 3600000; if (keys[i] - keys[i - 1] > 2 * iv) ranges.push([keys[i - 1] + 1, keys[i] - 1]); }
    let apiRows = 0;
    for (const [a, b] of ranges) { const got = await api(sym, a, b);
      for (const g of got) { const ms = +g.fundingTime; if (ms < START || ms >= END || rows.has(ms)) continue; rows.set(ms, [g.fundingRate, '', 'api']); apiRows++; } }
    keys = [...rows.keys()].sort((a, b) => a - b);
    fs.writeFileSync(path.join(FD, sym + '.csv'), 'ms,funding_rate,interval_hours,source\n' + keys.map((k) => `${k},${rows.get(k).join(',')}`).join('\n') + '\n');
    let holes = 0, holeHours = 0;
    for (let i = 1; i < keys.length; i++) { const iv = (+rows.get(keys[i])[1] || 8) * 3600000; const d = keys[i] - keys[i - 1]; if (d > 2 * iv) { holes++; holeHours += Math.round(d / 3600000); } }
    const intervals = {}; for (const k of keys) { const v = rows.get(k)[1] || '?'; intervals[v] = (intervals[v] || 0) + 1; }
    const st = { symbol: sym, rows: keys.length, first: keys.length ? new Date(keys[0]).toISOString() : null, last: keys.length ? new Date(keys[keys.length - 1]).toISOString() : null,
      monthlyFiles: months.size, apiRanges: ranges.length, apiRows, holes, holeHours, intervals, checksum: ck,
      startsAfterKlinesHours: keys.length ? Math.round((keys[0] - kFirst) / 3600000) : null, endsBeforeKlinesHours: keys.length ? Math.round((kLast - keys[keys.length - 1]) / 3600000) : null };
    fs.writeFileSync(path.join(SD, sym + '.json'), JSON.stringify(st));
    if (++done % 25 === 0) console.log(`${done}/${todo.length} ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  });
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
