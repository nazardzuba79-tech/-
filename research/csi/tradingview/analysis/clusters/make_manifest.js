// Collects the per-day meta files of exports/big/clusters/fp15/<COIN>/ into exports/big/clusters/manifest.json
// (raw size + sha256 of every processed Bybit archive, checks, totals, missing days) and compares sha256 with the first (v1) pass
// in exports/big/clusters/fp15_v1_floor/ where it exists. Usage: node analysis/clusters/make_manifest.js <start> <end>
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'exports', 'big', 'clusters');
const [start, end] = process.argv.slice(2);
const out = { generated: new Date().toISOString(), period: [start, end], coins: {} };
for (const coin of ['BTC', 'ETH']) {
  const days = []; let raw = 0, out1 = 0, trades = 0, okN = 0, sameSha = 0, diffSha = [], v1 = 0; const missing = [], notOk = [];
  for (let t = Date.parse(start + 'T00:00:00Z'); t <= Date.parse(end + 'T00:00:00Z'); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10); const mf = path.join(ROOT, 'fp15', coin, d + '.meta.json');
    if (!fs.existsSync(mf) || !fs.existsSync(path.join(ROOT, 'fp15', coin, d + '.json.gz'))) { missing.push(d); continue; }
    const m = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const row = { date: d, rawBytes: m.rawBytes, rawSha256: m.rawSha256, trades: m.trades, bars: m.bars, ok: m.ok, outBytes: m.outBytes, builderVersion: m.builderVersion || 1 };
    const v1f = path.join(ROOT, 'fp15_v1_floor', coin, d + '.meta.json');
    if (fs.existsSync(v1f)) { v1++; const o = JSON.parse(fs.readFileSync(v1f, 'utf8')); row.sameShaAsV1 = o.rawSha256 === m.rawSha256; if (row.sameShaAsV1) sameSha++; else diffSha.push(d); }
    days.push(row); raw += m.rawBytes; out1 += m.outBytes; trades += m.trades; if (m.ok) okN++; else notOk.push(d);
  }
  out.coins[coin] = { days: days.length, okDays: okN, notOk, missing, rawBytes: raw, outBytes: out1, trades, barsTotal: days.reduce((s, r) => s + r.bars, 0), daysNot96Bars: days.filter((r) => r.bars !== 96).map((r) => [r.date, r.bars]), v1Compared: v1, v1SameSha: sameSha, v1DifferentSha: diffSha, list: days };
}
out.totalRawBytes = out.coins.BTC.rawBytes + out.coins.ETH.rawBytes;
fs.writeFileSync(path.join(ROOT, 'manifest.json'), JSON.stringify(out, null, 1));
for (const c of ['BTC', 'ETH']) { const { list, ...s } = out.coins[c]; console.log(c, JSON.stringify(s)); }
console.log('totalRawGB', (out.totalRawBytes / 1e9).toFixed(2));
