// Builds ../signals_atas_btc15.csv from mask_btc15_atas.txt.
// mask_btc15_atas.txt: "bar_index mask" rows read from the ATAS indicator
// "CSI Кластерні патерни" (series "Экспорт маска") on chart "CSI Кластери",
// BTCUSDT@Bybit 15m. Bit i = C(i+1) long, bit 20+i = C(i+1) short.
// Bar 0 opens 2026-08-06T00:00Z; bars are contiguous 15-minute bars.
// Expected checksums at the last closed bar (11453): 5715 rows, mask sum 121105357099781.
const fs = require('fs'), path = require('path');
const T0 = Date.UTC(2026, 7, 6, 0, 0, 0), STEP = 15 * 60 * 1000;
const rows = fs.readFileSync(path.join(__dirname, 'mask_btc15_atas.txt'), 'utf8').trim().split('\n')
  .map(l => l.split(' ')).map(([i, m]) => [Number(i), BigInt(m)]);
let n = 0n, s = 0n; for (const [, m] of rows) { n++; s += m; }
if (n !== 5715n || s !== 121105357099781n) throw new Error('checksum mismatch ' + n + ' ' + s);
const out = ['family_direction,bar_open_utc,bar_open_ms,bar_index'];
const counts = {};
for (let f = 1; f <= 20; f++) for (const d of ['long', 'short']) counts['C' + String(f).padStart(2, '0') + '_' + d] = 0;
const recs = [];
for (const [i, m] of rows) {
  const ms = T0 + i * STEP;
  for (let b = 0; b < 20; b++) {
    const fam = 'C' + String(b + 1).padStart(2, '0');
    if ((m >> BigInt(b)) & 1n) recs.push([fam + '_long', ms, i]);
    if ((m >> BigInt(20 + b)) & 1n) recs.push([fam + '_short', ms, i]);
  }
  if (m >> 40n) throw new Error('unexpected bits at ' + i);
}
recs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
for (const [fd, ms, i] of recs) { counts[fd]++; out.push([fd, new Date(ms).toISOString(), ms, i].join(',')); }
fs.writeFileSync(path.join(__dirname, '..', 'signals_atas_btc15.csv'), out.join('\n') + '\n');
console.log(JSON.stringify({ signals: recs.length, first: new Date(T0 + rows[0][0] * STEP).toISOString(),
  last: new Date(T0 + rows[rows.length - 1][0] * STEP).toISOString(), counts }));
