// Step 2b of the Wyckoff dataset: after fetch_klines.js. Binance keeps printing flat bars with zero trades after a
// contract is delisted (and sometimes before trading starts). This script removes leading and trailing runs of bars
// with trades == 0 from every k1h/<SYMBOL>.csv.gz, re-applies the 180-day minimum span, and records inside stats
// (k1h_stats/<SYMBOL>.json): rows/first/last after trimming, trimmed counts, inner zero-trade bars.
// Inner runs of >= 24 consecutive zero-trade bars (contract suspended / delisted and later relisted under the same name)
// are removed too, so they become gaps; they are listed in removedZeroTradeRuns24h. Shorter zero-trade runs are kept.
// Idempotent. Usage (from research/csi/tradingview): node analysis/wyckoff/trim_klines.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { BIG } = require('./lib_vision');
const KD = path.join(BIG, 'k1h'), SD = path.join(BIG, 'k1h_stats');
const H = 3600000, MIN_DAYS = 180;
let changed = 0, newlyExcluded = 0;
for (const f of fs.readdirSync(SD)) {
  const st = JSON.parse(fs.readFileSync(path.join(SD, f), 'utf8')); const sym = st.symbol; const p = path.join(KD, sym + '.csv.gz');
  if (st.excluded || !fs.existsSync(p)) continue;
  const lines = zlib.gunzipSync(fs.readFileSync(p)).toString('utf8').trim().split('\n'); const head = lines.shift();
  const tr = (l) => +l.split(',')[7];
  let a = 0, b = lines.length - 1; while (a <= b && tr(lines[a]) === 0) a++; while (b >= a && tr(lines[b]) === 0) b--;
  const mid = lines.slice(a, b + 1); const keep = []; const runs = []; let zero = 0;
  for (let i = 0; i < mid.length;) { if (tr(mid[i]) !== 0) { keep.push(mid[i++]); continue; }
    let j = i; while (j < mid.length && tr(mid[j]) === 0) j++;
    if (j - i >= 24) runs.push({ from: new Date(+mid[i].split(',')[0]).toISOString().slice(0, 13), hours: j - i }); else { for (let q = i; q < j; q++) keep.push(mid[q]); zero += j - i; }
    i = j; }
  const removedRuns = (st.removedZeroTradeRuns24h || []).concat(runs);
  const first = keep.length ? +keep[0].split(',')[0] : null, last = keep.length ? +keep[keep.length - 1].split(',')[0] : null;
  const gaps = []; for (let i = 1; i < keep.length; i++) { const d = (+keep[i].split(',')[0] - +keep[i - 1].split(',')[0]) / H - 1; if (d > 0) gaps.push({ from: new Date(+keep[i - 1].split(',')[0] + H).toISOString().slice(0, 13), hours: d }); }
  const trimmedLead = (st.trimmedLeadingZeroTradeBars || 0) + a, trimmedTrail = (st.trimmedTrailingZeroTradeBars || 0) + (lines.length - 1 - b);
  Object.assign(st, { rows: keep.length, first: first !== null ? new Date(first).toISOString() : null, last: last !== null ? new Date(last).toISOString() : null,
    spanDays: keep.length ? +((last - first) / 864e5).toFixed(2) : 0, trimmedLeadingZeroTradeBars: trimmedLead, trimmedTrailingZeroTradeBars: trimmedTrail,
    innerZeroTradeBars: zero, removedZeroTradeRuns24h: removedRuns, gapCount: gaps.length, gapHours: gaps.reduce((s, x) => s + x.hours, 0), gaps });
  if (keep.length !== lines.length) { changed++; if (st.spanDays < MIN_DAYS) { st.excluded = true; st.excludedReason = 'span < 180 days after removing zero-trade bars'; fs.unlinkSync(p); newlyExcluded++; }
    else fs.writeFileSync(p, zlib.gzipSync(head + '\n' + keep.join('\n') + '\n')); }
  delete st.innerZeroTradeRuns24h; // field name used by an earlier version of this script
  fs.writeFileSync(path.join(SD, f), JSON.stringify(st));
}
console.log(`trimmed ${changed} symbols, newly excluded ${newlyExcluded}`);
