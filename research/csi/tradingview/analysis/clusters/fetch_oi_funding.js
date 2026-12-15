// Downloads Bybit v5 public open interest (15-minute) and funding history for BTCUSDT and ETHUSDT (linear perpetuals, no keys).
//   /v5/market/open-interest?category=linear&intervalTime=15min  (paged by explicit 50-hour time windows, 200 rows max each)
//   /v5/market/funding/history?category=linear                  (paged backwards by endTime, 200 rows max each)
// Writes exports/big/clusters/oi_15m_<COIN>.csv (ms,open_interest,single_open_interest) and funding_<COIN>.csv (ms,rate).
// open_interest = Bybit field "openInterest"; single_open_interest = Bybit field "singleOpenInterest" (exactly half; one side only).
// Usage (from research/csi/tradingview): node analysis/clusters/fetch_oi_funding.js <start YYYY-MM-DD> <end YYYY-MM-DD>
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, '..', '..', 'exports', 'big', 'clusters');
const API = 'https://api.bybit.com/v5/market';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let a = 0; a < 8; a++) {
    try { const r = await fetch(url); const j = await r.json(); if (j.retCode === 0) return j.result; console.log('retCode', j.retCode, j.retMsg); } catch (e) { console.log('err', e.message); }
    await sleep(2000 * (a + 1));
  }
  throw new Error('failed ' + url);
}
(async () => {
  const [start, end] = process.argv.slice(2);
  const t0 = Date.parse(start + 'T00:00:00Z'), t1 = Date.parse(end + 'T00:00:00Z') + 864e5; // inclusive of end day; t1 = next midnight
  const summary = {};
  for (const [coin, sym] of [['BTC', 'BTCUSDT'], ['ETH', 'ETHUSDT']]) {
    const oi = new Map(); const W = 200 * 900000;
    for (let s = t0; s <= t1; s += W) {
      const e = Math.min(s + W - 900000, t1);
      const r = await get(`${API}/open-interest?category=linear&symbol=${sym}&intervalTime=15min&startTime=${s}&endTime=${e}&limit=200`);
      for (const x of r.list) { const ms = +x.timestamp; if (ms >= t0 && ms <= t1) oi.set(ms, `${ms},${x.openInterest},${x.singleOpenInterest ?? ''}`); }
      await sleep(120);
    }
    const ok = [...oi.keys()].sort((a, b) => a - b);
    fs.writeFileSync(path.join(OUT, `oi_15m_${coin}.csv`), 'ms,open_interest,single_open_interest\n' + ok.map((k) => oi.get(k)).join('\n') + '\n');
    const expected = (t1 - t0) / 900000 + 1; const gaps = []; for (let i = 1; i < ok.length; i++) if (ok[i] - ok[i - 1] !== 900000) gaps.push([new Date(ok[i - 1]).toISOString(), new Date(ok[i]).toISOString()]);
    const fu = new Map(); let endT = t1;
    for (;;) {
      const r = await get(`${API}/funding/history?category=linear&symbol=${sym}&startTime=${t0}&endTime=${endT}&limit=200`);
      if (!r.list.length) break;
      let minT = Infinity; for (const x of r.list) { const ms = +x.fundingRateTimestamp; if (ms >= t0 && ms <= t1) fu.set(ms, `${ms},${x.fundingRate}`); minT = Math.min(minT, ms); }
      if (minT <= t0 || r.list.length < 200) break; endT = minT - 1; await sleep(150);
    }
    const fk = [...fu.keys()].sort((a, b) => a - b);
    fs.writeFileSync(path.join(OUT, `funding_${coin}.csv`), 'ms,rate\n' + fk.map((k) => fu.get(k)).join('\n') + '\n');
    summary[coin] = { oiRows: ok.length, oiExpected: expected, oiFirst: new Date(ok[0]).toISOString(), oiLast: new Date(ok[ok.length - 1]).toISOString(), oiGaps: gaps.slice(0, 20), oiGapCount: gaps.length, fundingRows: fk.length, fundingFirst: new Date(fk[0]).toISOString(), fundingLast: new Date(fk[fk.length - 1]).toISOString() };
    console.log(coin, JSON.stringify(summary[coin]));
  }
  fs.writeFileSync(path.join(OUT, 'oi_funding_summary.json'), JSON.stringify(summary, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
