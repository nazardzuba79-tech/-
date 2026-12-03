// Step 2 of the Wyckoff dataset: 1h klines (with taker buy volume) for every USDT perpetual in universe.json,
// 2020-01-01 .. 2026-11-30 UTC, from the monthly zips of data.binance.vision; daily zips fill months without a monthly
// file and any hours missing inside a month. Every zip is checked against its .CHECKSUM (SHA-256) when one exists.
// Writes exports/big/wyckoff/k1h/<SYMBOL>.csv.gz (ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume)
// and exports/big/wyckoff/k1h_stats/<SYMBOL>.json (rows, first/last bar, gaps, checksum results).
// Symbols with less than 180 days between first and last bar get only the stats file (excluded:true), no CSV.
// Raw zips are never written to disk (kept in memory). Resumable: symbols with a stats file are skipped.
// Usage (from research/csi/tradingview): node analysis/wyckoff/fetch_klines.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { BIG, getZipChecked, unzipOne, pool } = require('./lib_vision');
const UM = 'data/futures/um';
const START = Date.UTC(2020, 0, 1), END = Date.UTC(2026, 11, 1); // bars with open time in [START, END)
const H = 3600000, MIN_DAYS = 180;
const KD = path.join(BIG, 'k1h'), SD = path.join(BIG, 'k1h_stats');
fs.mkdirSync(KD, { recursive: true }); fs.mkdirSync(SD, { recursive: true });
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'universe.json'), 'utf8'));
function parse(txt, bars, bad) {
  for (const line of txt.split('\n')) {
    const r = line.trim().split(','); if (r.length < 11 || !/^\d/.test(r[0])) continue;
    let ms = +r[0]; if (ms > 1e14) ms = Math.floor(ms / 1000); // guard against microsecond timestamps
    if (ms < START || ms >= END) continue;
    if (ms % H !== 0) { bad.offgrid++; continue; }
    const o = +r[1], h = +r[2], l = +r[3], c = +r[4];
    if (!(o > 0 && h > 0 && l > 0 && c > 0) || h < l) { bad.price++; continue; }
    bars.set(ms, `${ms},${r[1]},${r[2]},${r[3]},${r[4]},${r[5]},${r[7]},${r[8]},${r[9]}`);
  }
}
function gapsOf(keys) {
  const g = []; for (let i = 1; i < keys.length; i++) { const d = (keys[i] - keys[i - 1]) / H - 1; if (d > 0) g.push({ from: new Date(keys[i - 1] + H).toISOString().slice(0, 13), hours: d }); }
  return g;
}
(async () => {
  const only = process.env.WY_ONLY ? process.env.WY_ONLY.split(',') : null; // optional test filter
  const todo = U.symbols.filter((s) => (!only || only.includes(s.symbol)) && !fs.existsSync(path.join(SD, s.symbol + '.json')));
  console.log(`symbols ${U.symbols.length}, to do ${todo.length}`);
  let done = 0; const t0 = Date.now();
  await pool(todo, 8, async (s) => {
    const sym = s.symbol; const bars = new Map(); const bad = { offgrid: 0, price: 0 };
    const ck = { verified: 0, noChecksum: 0, mismatch: [] };
    const hasCk = (list, f) => list.some((x) => x.f === f + '.CHECKSUM');
    const get = async (sub, list, f) => { const r = await getZipChecked(`${UM}/${sub}/${f}`, hasCk(list, f)); if (!r.buf) return null;
      if (r.checked) ck.verified++; else ck.noChecksum++; if (r.mismatch) ck.mismatch.push(f); return r.buf; };
    const months = new Set();
    for (const x of s.klinesMonthly) {
      const m = x.f.match(/-(\d{4})-(\d{2})\.zip$/); if (!m) continue;
      const t = Date.UTC(+m[1], +m[2] - 1, 1); if (t < START || t >= END) continue;
      const b = await get(`monthly/klines/${sym}/1h`, s.klinesMonthly, x.f); if (!b) continue;
      parse(unzipOne(b), bars, bad); months.add(`${m[1]}-${m[2]}`);
    }
    // daily files: months without a monthly file, plus days that still have missing hours
    const dailyUsed = [];
    const dailies = s.klinesDaily.filter((x) => /\.zip$/.test(x.f)).map((x) => ({ f: x.f, d: x.f.match(/-(\d{4}-\d{2}-\d{2})\.zip$/)[1] }))
      .filter((x) => { const t = Date.parse(x.d + 'T00:00:00Z'); return t >= START && t < END; });
    let keys0 = [...bars.keys()].sort((a, b) => a - b);
    const firstK = keys0.length ? keys0[0] : null, lastK = keys0.length ? keys0[keys0.length - 1] : null;
    for (const x of dailies) {
      const t = Date.parse(x.d + 'T00:00:00Z'); let need = !months.has(x.d.slice(0, 7));
      if (!need && firstK !== null) { for (let h = 0; h < 24; h++) { const ms = t + h * H; if (ms >= firstK && ms <= lastK && !bars.has(ms)) { need = true; break; } } }
      if (!need) continue;
      const b = await get(`daily/klines/${sym}/1h`, s.klinesDaily, x.f); if (!b) continue;
      const before = bars.size; parse(unzipOne(b), bars, bad); dailyUsed.push({ d: x.d, added: bars.size - before });
    }
    const keys = [...bars.keys()].sort((a, b) => a - b);
    const st = { symbol: sym, rows: keys.length, first: keys.length ? new Date(keys[0]).toISOString() : null, last: keys.length ? new Date(keys[keys.length - 1]).toISOString() : null,
      spanDays: keys.length ? +((keys[keys.length - 1] - keys[0]) / 864e5).toFixed(2) : 0, monthlyFiles: months.size, dailyFilesUsed: dailyUsed.length, dailyRowsAdded: dailyUsed.reduce((a, x) => a + x.added, 0),
      checksum: ck, badRows: bad };
    const g = gapsOf(keys); st.gapCount = g.length; st.gapHours = g.reduce((a, x) => a + x.hours, 0); st.gaps = g;
    st.excluded = st.spanDays < MIN_DAYS;
    if (!st.excluded) fs.writeFileSync(path.join(KD, sym + '.csv.gz'), zlib.gzipSync('ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume\n' + keys.map((k) => bars.get(k)).join('\n') + '\n'));
    fs.writeFileSync(path.join(SD, sym + '.json'), JSON.stringify(st));
    if (++done % 25 === 0) console.log(`${done}/${todo.length} ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  });
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
