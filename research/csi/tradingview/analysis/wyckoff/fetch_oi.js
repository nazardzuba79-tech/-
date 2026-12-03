// Step 3 of the Wyckoff dataset: hourly open interest from the daily "metrics" files of data.binance.vision
// (one zip per symbol per day, 5-minute snapshots, available from about 2021-12).
// Hourly value for the bar with open time ms = the last 5-minute snapshot with timestamp in (ms, ms+1h], i.e. at or
// before the hour close and inside that hour (an hour with no snapshot inside it stays missing; no forward fill).
// Rows with open interest <= 0 or empty are dropped as missing.
// Integrity: each zip's CRC-32 is checked (the .CHECKSUM files are not fetched here: that would double ~620k requests).
// Order: symbols with the most metrics day-files first. Stops starting new symbols after WY_OI_MINUTES (default 180).
// BTC/ETH/SOL are built from the existing exports/big/{btc,eth,sol}usdt_perp_metrics_5m_vision.csv (same source).
// Writes exports/big/wyckoff/oi1h/<SYMBOL>.csv.gz (ms,open_interest) and oi1h_stats/<SYMBOL>.json. Resumable.
// Usage (from research/csi/tradingview): node analysis/wyckoff/fetch_oi.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { BIG, DL, fetchRetry, pool, sleep } = require('./lib_vision');
const UM = 'data/futures/um';
const H = 3600000, END_DAY = '2026-11-30';
const OD = path.join(BIG, 'oi1h'), SD = path.join(BIG, 'oi1h_stats');
fs.mkdirSync(OD, { recursive: true }); fs.mkdirSync(SD, { recursive: true });
const U = JSON.parse(fs.readFileSync(path.join(BIG, 'universe.json'), 'utf8'));
const BUDGET = (+process.env.WY_OI_MINUTES || 180) * 60000, CONC = 8;
function unzipCrc(buf) {
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error('not a zip');
  const method = buf.readUInt16LE(8), nlen = buf.readUInt16LE(26), xlen = buf.readUInt16LE(28);
  let crc = buf.readUInt32LE(14), csize = buf.readUInt32LE(18); const start = 30 + nlen + xlen;
  if (csize === 0 || crc === 0) { const cd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); crc = buf.readUInt32LE(cd + 16); csize = buf.readUInt32LE(cd + 20); }
  const raw = method === 8 ? zlib.inflateRawSync(buf.subarray(start, start + csize)) : buf.subarray(start, start + csize);
  return { txt: raw.toString('utf8'), crcOk: (zlib.crc32(raw) >>> 0) === crc };
}
function toHourly(snaps) { // snaps: Map ts -> oi ; returns Map barOpen -> oi
  const out = new Map(); const ts = [...snaps.keys()].sort((a, b) => a - b);
  for (const t of ts) { const bar = Math.ceil(t / H) * H - H; out.set(bar, snaps.get(t)); } // t in (bar, bar+H]; later t overwrite earlier
  return out;
}
function finish(sym, snaps, extra) {
  const hr = toHourly(snaps); const keys = [...hr.keys()].sort((a, b) => a - b);
  if (keys.length) fs.writeFileSync(path.join(OD, sym + '.csv.gz'), zlib.gzipSync('ms,open_interest\n' + keys.map((k) => `${k},${hr.get(k)}`).join('\n') + '\n'));
  let gapH = 0, gapN = 0; for (let i = 1; i < keys.length; i++) { const d = (keys[i] - keys[i - 1]) / H - 1; if (d > 0) { gapH += d; gapN++; } }
  const st = Object.assign({ symbol: sym, hours: keys.length, first: keys.length ? new Date(keys[0]).toISOString() : null, last: keys.length ? new Date(keys[keys.length - 1]).toISOString() : null, missingHoursInside: gapH, holes: gapN }, extra);
  fs.writeFileSync(path.join(SD, sym + '.json'), JSON.stringify(st));
  return st;
}
(async () => {
  const t0 = Date.now();
  const syms = U.symbols.map((s) => ({ sym: s.symbol, days: s.metricsDaily.map((x) => (x.f.match(/-(\d{4}-\d{2}-\d{2})\.zip$/) || [])[1]).filter((d) => d && d <= END_DAY) }))
    .filter((s) => { const k = path.join(BIG, 'k1h_stats', s.sym + '.json'); return s.days.length && !(fs.existsSync(k) && JSON.parse(fs.readFileSync(k, 'utf8')).excluded); }) // skip symbols dropped by the 180-day rule
    .sort((a, b) => b.days.length - a.days.length || (a.sym < b.sym ? -1 : 1));
  console.log(`symbols with metrics files ${syms.length}, day files ${syms.reduce((a, s) => a + s.days.length, 0)}`);
  let n = 0;
  for (const s of syms) {
    if (fs.existsSync(path.join(SD, s.sym + '.json'))) continue;
    if (Date.now() - t0 > BUDGET) { console.log(`time budget reached before ${s.sym}`); break; }
    const snaps = new Map(); let dropped = 0, crcBad = [], missingFiles = [];
    const local = path.join(BIG, '..', `${s.sym.toLowerCase()}_perp_metrics_5m_vision.csv`);
    if (['BTCUSDT', 'ETHUSDT', 'SOLUSDT'].includes(s.sym) && fs.existsSync(local)) {
      for (const line of fs.readFileSync(local, 'utf8').split('\n').slice(1)) { const r = line.split(','); const ms = +r[0], oi = +r[1];
        if (!Number.isFinite(ms) || r[0] === '') continue; if (ms > Date.parse(END_DAY + 'T00:00:00Z') + 864e5) continue;
        if (!(oi > 0) || r[1] === '') { dropped++; continue; } snaps.set(ms, r[1]); }
      const st = finish(s.sym, snaps, { source: 'existing 5m csv', dayFiles: s.days.length, droppedNonPositive: dropped, crcBad: [] });
      console.log(`${++n} ${s.sym} ${st.hours}h (local)`); continue;
    }
    await pool(s.days, CONC, async (d) => {
      const f = `${s.sym}-metrics-${d}.zip`; let b = null, txt = null;
      for (let a = 0; a < 3; a++) { b = await fetchRetry(`${DL}/${UM}/daily/metrics/${s.sym}/${f}`); if (!b) break; const u = unzipCrc(b); if (u.crcOk) { txt = u.txt; break; } if (a === 2) { crcBad.push(d); txt = null; } await sleep(1000); }
      if (!b) { missingFiles.push(d); return; }
      if (!txt) return;
      for (const line of txt.split('\n')) { const r = line.split(','); if (r.length < 4 || !/^\d{4}-/.test(r[0])) continue;
        const ms = Date.parse(r[0].replace(' ', 'T') + 'Z'); if (!Number.isFinite(ms)) continue;
        const oi = +r[2]; if (r[2] === '' || !(oi > 0)) { dropped++; continue; } snaps.set(ms, r[2]); }
    });
    const st = finish(s.sym, snaps, { source: 'vision daily metrics', dayFiles: s.days.length, missingFiles, droppedNonPositive: dropped, crcBad });
    console.log(`${++n} ${s.sym} ${s.days.length} days -> ${st.hours}h, ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  }
  console.log('stopped/finished at', ((Date.now() - t0) / 60000).toFixed(1), 'min');
})().catch((e) => { console.error(e); process.exit(1); });
