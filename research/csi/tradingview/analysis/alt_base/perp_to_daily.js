// Alt-base dataset, step 2: daily bars of Binance USDT perpetuals, built from the hourly Wyckoff dataset
// (exports/big/wyckoff/k1h, oi1h, funding; see analysis/wyckoff/DATA_NOTES.md). Nothing is downloaded.
// Universe = the crypto perps used by the Wyckoff/confluence tests: manifest included && (assetClass crypto || ANT/MDT/NU)
// minus index/stable contracts BTCDOM, DEFI, BLUEBIRD, FOOTBALL, USDC. For ANT/MDT/NU only the first segment (the old
// crypto coin) is kept: after the long gap the same ticker is a stock (TradFi) contract.
// Day = UTC calendar day. A day is written only if all 24 hourly bars are present and belong to one segment.
// Segment cut (same rule as wy_A.js / cf_A.js): hourly gap != 1 h, or open vs previous close jump >= 1.5x either way.
// Output exports/big/alt_base/perp1d/<SYM>.csv.gz:
//   ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,seg,oi_close,funding_sum,funding_n
//   ms = 00:00 UTC of the day; volume/quote_volume/trades/taker_buy_volume = sums of the 24 hours (no taker-buy quote
//   volume in the hourly source); seg = segment number; oi_close = open interest (coins) of the 23:00 hourly bar
//   (snapshot at or before 24:00), empty if not available (OI exists for 81 symbols in the source; 80 of them are in this universe, BTCDOM is dropped);
//   funding_sum = sum of funding rates settled in (00:00, 24:00] of the day (what a position held all day pays/gets),
//   funding_n = number of settlements; timestamps rounded to the nearest minute.
// Also writes exports/big/alt_base/perp1d_stats.json. Usage (from research/csi/tradingview): node analysis/alt_base/perp_to_daily.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const W = path.join(__dirname, '..', '..', 'exports', 'big', 'wyckoff');
const BIG = path.join(__dirname, '..', '..', 'exports', 'big', 'alt_base');
const OUT = path.join(BIG, 'perp1d');
fs.mkdirSync(OUT, { recursive: true });
const H = 36e5, DAY = 864e5;
const RELAB = new Set(['ANTUSDT', 'MDTUSDT', 'NUUSDT']);
const DROPIDX = new Set(['BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT', 'USDCUSDT']);
const MAN = JSON.parse(fs.readFileSync(path.join(W, 'manifest.json'), 'utf8'));
const cands = MAN.symbols.filter((s) => s.included === true && (s.assetClass === 'crypto' || RELAB.has(s.symbol)) && !DROPIDX.has(s.symbol));
const csvRows = (buf) => buf.toString('utf8').split('\n').slice(1).filter((x) => x.trim()).map((x) => x.trim().split(','));
const stats = []; const tot = { symbols: 0, hourRows: 0, days: 0, incompleteDays: 0, splitDays: 0, droppedLaterSegHours: 0, oiDays: 0, fundingDays: 0, zeroVolumeDays: 0 };
for (const m of cands) {
  const sym = m.symbol;
  const R = csvRows(zlib.gunzipSync(fs.readFileSync(path.join(W, 'k1h', sym + '.csv.gz'))));
  const n = R.length; const ms = new Array(n), seg = new Array(n);
  let s = 0;
  for (let i = 0; i < n; i++) {
    ms[i] = +R[i][0];
    if (i > 0 && (ms[i] - ms[i - 1] !== H || Math.max(+R[i][1] / +R[i - 1][4], +R[i - 1][4] / +R[i][1]) >= 1.5)) s++;
    seg[i] = s;
  }
  const nSeg = s + 1;
  // OI by hour
  const oi = new Map(); const oiFile = path.join(W, 'oi1h', sym + '.csv.gz');
  if (fs.existsSync(oiFile)) for (const r of csvRows(zlib.gunzipSync(fs.readFileSync(oiFile)))) oi.set(+r[0], r[1]);
  // funding by day: settlement time t (rounded to minute) belongs to the day d with d < t <= d + DAY
  const fund = new Map();
  for (const r of csvRows(fs.readFileSync(path.join(W, 'funding', sym + '.csv')))) {
    const t = Math.round(+r[0] / 6e4) * 6e4; const d = Math.ceil(t / DAY) * DAY - DAY;
    const f = fund.get(d) || { sum: 0, n: 0 }; f.sum += +r[1]; f.n++; fund.set(d, f);
  }
  const lines = ['ms,open,high,low,close,volume,quote_volume,trades,taker_buy_volume,seg,oi_close,funding_sum,funding_n'];
  const st = { symbol: sym, delisted: m.delisted === true || sym === 'ANTUSDT' || sym === 'MDTUSDT', exchangeStatus: m.exchangeStatus, delistDate: m.delistDate,
    hourRows: n, segments: nSeg, keptSegments: RELAB.has(sym) ? 1 : nSeg, days: 0, incompleteDays: 0, splitDays: 0, droppedLaterSegHours: 0,
    zeroVolumeDays: 0, oiDays: 0, fundingDays: 0, missingDaysInside: 0, gaps: [] };
  let i = 0, lastDay = null;
  while (i < n) {
    const d = Math.floor(ms[i] / DAY) * DAY; let j = i; while (j < n && ms[j] < d + DAY) j++;
    if (RELAB.has(sym) && seg[i] > 0) { st.droppedLaterSegHours += j - i; i = j; continue; }
    if (j - i !== 24) { st.incompleteDays++; i = j; continue; }
    if (seg[i] !== seg[j - 1]) { st.splitDays++; i = j; continue; }
    let o = R[i][1], hi = -Infinity, lo = Infinity, c = R[j - 1][4], v = 0, qv = 0, tr = 0, tb = 0;
    for (let k = i; k < j; k++) { hi = Math.max(hi, +R[k][2]); lo = Math.min(lo, +R[k][3]); v += +R[k][5]; qv += +R[k][6]; tr += +R[k][7]; tb += +R[k][8]; }
    const oc = oi.has(d + 23 * H) ? oi.get(d + 23 * H) : ''; if (oc !== '') st.oiDays++;
    const f = fund.get(d); if (f) st.fundingDays++;
    if (v === 0) st.zeroVolumeDays++;
    lines.push([d, o, hi, lo, c, +v.toPrecision(15), +qv.toPrecision(15), tr, +tb.toPrecision(15), seg[i], oc, f ? +f.sum.toPrecision(12) : '', f ? f.n : 0].join(','));
    if (lastDay !== null && d - lastDay > DAY) { const g = (d - lastDay) / DAY - 1; st.missingDaysInside += g; st.gaps.push({ from: new Date(lastDay + DAY).toISOString().slice(0, 10), days: g }); }
    if (st.days === 0) st.firstDay = new Date(d).toISOString().slice(0, 10);
    st.lastDay = new Date(d).toISOString().slice(0, 10); st.days++; lastDay = d; i = j;
  }
  fs.writeFileSync(path.join(OUT, sym + '.csv.gz'), zlib.gzipSync(lines.join('\n') + '\n'));
  stats.push(st); tot.symbols++; tot.hourRows += n;
  for (const k of ['days', 'incompleteDays', 'splitDays', 'droppedLaterSegHours', 'oiDays', 'fundingDays', 'zeroVolumeDays']) tot[k] += st[k];
}
tot.delisted = stats.filter((x) => x.delisted).length; tot.active = tot.symbols - tot.delisted;
tot.withOI = stats.filter((x) => x.oiDays > 0).length;
tot.withGaps = stats.filter((x) => x.gaps.length).map((x) => x.symbol);
tot.multiSegment = stats.filter((x) => x.keptSegments > 1).map((x) => x.symbol);
fs.writeFileSync(path.join(BIG, 'perp1d_stats.json'), JSON.stringify({ built: new Date().toISOString(), source: 'exports/big/wyckoff (manifest built ' + MAN.totals.built + ')', totals: tot, symbols: stats }, null, 1));
console.log(JSON.stringify(tot));
