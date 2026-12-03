// HEAD-checks the size of every daily Bybit public trade archive (BTCUSDT, ETHUSDT) from 2024-01-01 to 2026-12-02
// and picks the latest common start date so that BTC+ETH total download stays within the cap (default 40 GB).
// Writes analysis/clusters/survey_sizes.json. Usage (from research/csi/tradingview): node analysis/clusters/survey_sizes.js [capGB]
const fs = require('fs');
const path = require('path');
const CAP = (+process.argv[2] || 40) * 1e9;
const START = Date.UTC(2024, 0, 1), END = Date.UTC(2026, 11, 2);
const COINS = ['BTCUSDT', 'ETHUSDT'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function head(url) {
  for (let a = 0; a < 5; a++) {
    try { const r = await fetch(url, { method: 'HEAD' }); if (r.status === 404) return 0; if (r.ok) return +r.headers.get('content-length'); } catch (e) { /* retry */ }
    await sleep(1000 * (a + 1));
  }
  return -1;
}
(async () => {
  const days = []; for (let t = START; t <= END; t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const jobs = []; for (const d of days) for (const c of COINS) jobs.push({ d, c });
  const sizes = {}; let i = 0;
  async function worker() { while (i < jobs.length) { const j = jobs[i++]; const s = await head(`https://public.bybit.com/trading/${j.c}/${j.c}${j.d}.csv.gz`); (sizes[j.d] ||= {})[j.c] = s; } }
  await Promise.all(Array.from({ length: 8 }, worker));
  // latest start that fits: accumulate from the end backwards
  let tot = 0, start = days[days.length - 1];
  for (let k = days.length - 1; k >= 0; k--) { const s = (sizes[days[k]].BTCUSDT > 0 ? sizes[days[k]].BTCUSDT : 0) + (sizes[days[k]].ETHUSDT > 0 ? sizes[days[k]].ETHUSDT : 0); if (tot + s > CAP) break; tot += s; start = days[k]; }
  const all = days.reduce((a, d) => a + Math.max(0, sizes[d].BTCUSDT) + Math.max(0, sizes[d].ETHUSDT), 0);
  const missing = days.flatMap((d) => COINS.filter((c) => sizes[d][c] <= 0).map((c) => `${c} ${d} ${sizes[d][c]}`));
  const byYear = {}; for (const d of days) { const y = d.slice(0, 4); byYear[y] ||= { BTCUSDT: 0, ETHUSDT: 0 }; for (const c of COINS) byYear[y][c] += Math.max(0, sizes[d][c]); }
  const out = { generated: new Date().toISOString(), capBytes: CAP, totalFrom2024Bytes: all, chosenStart: start, chosenEnd: days[days.length - 1], chosenBytes: tot, byYear, missing, sizes };
  fs.writeFileSync(path.join(__dirname, 'survey_sizes.json'), JSON.stringify(out));
  console.log(JSON.stringify({ totalFrom2024GB: (all / 1e9).toFixed(1), chosenStart: start, chosenGB: (tot / 1e9).toFixed(2), byYearGB: Object.fromEntries(Object.entries(byYear).map(([y, v]) => [y, { BTC: (v.BTCUSDT / 1e9).toFixed(1), ETH: (v.ETHUSDT / 1e9).toFixed(1) }])), missing }));
})();
