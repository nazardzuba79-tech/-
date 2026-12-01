// "CSI Сигнал" (E3) with leverage on the perpetual, per PREREGISTRATION_LEVERAGE.md.
// Usage (from research/csi/tradingview): node analysis/leverage_backtest.js exports/big exports/btcusd_bitstamp_4h_20261201.csv analysis/results_leverage.json
// Engine works on "fine" rows [ms, open, high, low, close] (1h for the real contract, 4h for the Bitstamp approximation);
// the signal is computed on 4h bars built from them. Decision at the close of a 4h bar, action at the open of the next one.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const E = require('./swing_backtest.js');
const [dir, bitstampPath, outPath] = process.argv.slice(2);
const H1 = 3600e3, H4 = 4 * H1, H8 = 8 * H1, DAY = 24 * H1, MM = 0.005;
const find = (re) => { const f = fs.readdirSync(dir).find((x) => re.test(x)); if (!f) throw new Error('no file ' + re); return path.join(dir, f); };
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';

function agg4(rows) { const o = []; let cur = -1; for (const r of rows) { const b = Math.floor(r[0] / H4) * H4; if (b !== cur) { cur = b; o.push([b, r[1], r[2], r[3], r[4]]); } else { const k = o[o.length - 1]; if (r[2] > k[2]) k[2] = r[2]; if (r[3] < k[3]) k[3] = r[3]; k[4] = r[4]; } } return o; }
// the three E3 rules on 4h bars; returns arrays of 0/1 per 4h bar
function rulesOf(B) {
  const H = { time: B.map((r) => iso(r[0])), open: B.map((r) => r[1]), high: B.map((r) => r[2]), low: B.map((r) => r[3]), close: B.map((r) => r[4]) }; const N = B.length;
  const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const toH4 = (p) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? p[k] : 0; });
  return [toH4(E.donchian(D, 20, 10)), E.supertrend(H, 10, 3), E.donchian(H, 55, 20)];
}

// opts: { mode: 'cross' | 'iso', L, f (iso only), cost }
function run(rows, fundingAt, opts, from, to) {
  const B = agg4(rows); const R = rulesOf(B); const idx4 = new Map(B.map((r, i) => [r[0], i]));
  const { mode, L, cost } = opts; const f = opts.f || 0;
  let eq = 1, peak = 1, mdd = 0, px = null, q = 0, prevE = 0, cash = 1; const pos = [null, null, null], blocked = [false, false, false];
  let liquidations = 0, wipedAt = null, trades = 0, first = null, last = null; const byYear = {}; let yearStartEq = 1, curYear = null; let worstEpisode = 0, epStart = null;
  const equityIso = (p) => cash + pos.reduce((s, x) => s + (x ? Math.max(0, x.margin + x.q * (p - x.entry)) : 0), 0);
  for (const r of rows) {
    const [ms, o, , l, c] = r; if (ms < from) continue; if (ms > to) break;
    if (first === null) { first = ms; px = o; curYear = new Date(ms).getUTCFullYear(); }
    const y = new Date(ms).getUTCFullYear(); if (y !== curYear) { byYear[curYear] = +((eq / yearStartEq - 1) * 100).toFixed(1); yearStartEq = eq; curYear = y; }
    last = ms;
    // mark to the open
    if (mode === 'cross') { eq += q * (o - px); } px = o;
    // funding at this moment on what is held
    const fr = fundingAt(ms);
    if (fr) { if (mode === 'cross') eq -= q * o * fr; else for (const x of pos) if (x) x.margin -= x.q * o * fr; }
    // decisions of the 4h bar that has just closed
    const k = idx4.get(ms);
    if (k !== undefined && k > 0) {
      const want = R.map((p) => p[k - 1]);
      if (mode === 'cross') {
        const e = (want[0] + want[1] + want[2]) / 3;
        if (Math.abs(e - prevE) > 1e-12) { const qNew = eq > 0 ? L * e * eq / o : 0; eq -= cost * Math.abs(qNew - q) * o; q = qNew; trades++; if (prevE < 1e-12) epStart = eq; if (e < 1e-12 && epStart) { const ep = eq / epStart - 1; if (ep < worstEpisode) worstEpisode = ep; epStart = null; } prevE = e; }
      } else {
        for (let i = 0; i < 3; i++) {
          if (!want[i]) { if (pos[i]) { const x = pos[i]; cash += Math.max(0, x.margin + x.q * (o - x.entry) - cost * x.q * o); pos[i] = null; trades++; } blocked[i] = false; }
          else if (!pos[i] && !blocked[i]) { const eqNow = equityIso(o); let m = f * eqNow; const fee = cost * L * m; if (m + fee > cash) m = Math.max(0, cash / (1 + cost * L)); if (m > 1e-9) { cash -= m + cost * L * m; pos[i] = { q: L * m / o, entry: o, margin: m }; trades++; } }
        }
      }
    }
    // worst point inside the bar
    let eqLow;
    if (mode === 'cross') { eqLow = eq + q * (l - o); if (q > 0 && eqLow <= MM * q * l) { eq = 0; wipedAt = iso(ms); liquidations++; mdd = -1; break; } }
    else { for (let i = 0; i < 3; i++) { const x = pos[i]; if (x && x.margin + x.q * (l - x.entry) <= MM * x.q * l) { pos[i] = null; blocked[i] = true; liquidations++; } } eqLow = equityIso(l); }
    if (eqLow / peak - 1 < mdd) mdd = eqLow / peak - 1;
    // mark to the close
    if (mode === 'cross') { eq += q * (c - o); px = c; } else { eq = equityIso(c); px = c; }
    if (eq > peak) peak = eq;
  }
  if (curYear !== null) byYear[curYear] = +((eq / yearStartEq - 1) * 100).toFixed(1);
  const yrs = (last - first) / (365.25 * DAY); const cagr = eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : -1;
  return { total_pct: +((eq - 1) * 100).toFixed(1), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), ratio: +(mdd < 0 ? cagr / -mdd : 0).toFixed(2), trades_per_year: +(trades / yrs).toFixed(0), liquidations, wiped_at: wipedAt, worst_episode_pct: mode === 'cross' ? +(worstEpisode * 100).toFixed(1) : undefined, by_year: byYear };
}

function suite(rows, fundingAt, from, to, cost) {
  const mid = from + Math.floor((to - from) / 2); const o = { cross: {}, iso: {} };
  for (const L of [1, 2, 3, 5, 10]) o.cross['x' + L] = { main: run(rows, fundingAt, { mode: 'cross', L, cost }, from, to), half1: run(rows, fundingAt, { mode: 'cross', L, cost }, from, mid), half2: run(rows, fundingAt, { mode: 'cross', L, cost }, mid + 1, to) };
  for (const L of [5, 10]) for (const f of [0.05, 0.10, 0.20, 0.33]) o.iso['x' + L + '_margin' + Math.round(f * 100)] = { main: run(rows, fundingAt, { mode: 'iso', L, f, cost }, from, to), half1: run(rows, fundingAt, { mode: 'iso', L, f, cost }, from, mid), half2: run(rows, fundingAt, { mode: 'iso', L, f, cost }, mid + 1, to) };
  return o;
}

const out = { plan: 'PREREGISTRATION_LEVERAGE.md', maintenance_margin: MM };
// 1) the real contract
{
  const rows = zlib.gunzipSync(fs.readFileSync(find(/^btcusdt_binance_perp_1h_.*\.csv\.gz$/))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
  const F = new Map(fs.readFileSync(find(/^btcusdt_binance_perp_funding_.*\.csv$/), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; }));
  const fundingAt = (ms) => F.get(ms) || 0;
  const from = Date.parse('2019-12-01T00:00:00Z'), to = Date.parse('2026-11-30T00:00:00Z');
  out.perp = { data: 'Binance BTCUSDT perpetual, 1h bars, real funding', from: iso(from), to: iso(to), cost_0_15: suite(rows, fundingAt, from, to, 0.0015), cost_0_05: suite(rows, fundingAt, from, to, 0.0005) };
  // buy and hold of the contract without leverage, for scale
  const a = rows.find((r) => r[0] >= from), b = rows.filter((r) => r[0] <= to).pop(); out.perp.price_change_pct = +((b[4] / a[1] - 1) * 100).toFixed(1);
}
// 2) Bitstamp, ten years, approximation: constant funding 0.01% per 8h, 4h bars
{
  const rows = fs.readFileSync(bitstampPath, 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Date.parse(r[0].replace('Z', ':00Z')), +r[1], +r[2], +r[3], +r[4]]; });
  const fundingAt = (ms) => (ms % H8 === 0 ? 0.0001 : 0);
  const from = Date.parse('2016-01-01T00:00:00Z'), to = Date.parse('2026-11-30T00:00:00Z');
  out.bitstamp_approx = { data: 'Bitstamp BTCUSD 4h bars, assumed funding 0.01% per 8h, liquidation checked on 4h lows', from: iso(from), to: iso(to), cost_0_15: suite(rows, fundingAt, from, to, 0.0015) };
}
fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
const line = (k, x) => `${k.padEnd(16)} main ${String(x.main.cagr_pct).padStart(6)}%/yr dd ${String(x.main.maxdd_pct).padStart(6)}% ratio ${x.main.ratio} liq ${x.main.liquidations}${x.main.wiped_at ? ' WIPED ' + x.main.wiped_at : ''} | h1 ${x.half1.cagr_pct}%/${x.half1.maxdd_pct}%${x.half1.wiped_at ? ' WIPED' : ''} | h2 ${x.half2.cagr_pct}%/${x.half2.maxdd_pct}%${x.half2.wiped_at ? ' WIPED' : ''}`;
for (const [name, s] of [['PERP 2019-12..2026-11, cost 0.15%', out.perp.cost_0_15], ['PERP, cost 0.05%', out.perp.cost_0_05], ['BITSTAMP approx 2016..2026, cost 0.15%', out.bitstamp_approx.cost_0_15]]) {
  console.log('== ' + name); for (const k of Object.keys(s.cross)) console.log('cross ' + line(k, s.cross[k])); for (const k of Object.keys(s.iso)) console.log('iso   ' + line(k, s.iso[k]));
}
console.log('by year, perp cost 0.15%: cross x1', JSON.stringify(out.perp.cost_0_15.cross.x1.main.by_year), '| iso x5 m20', JSON.stringify(out.perp.cost_0_15.iso.x5_margin20.main.by_year), '| iso x10 m10', JSON.stringify(out.perp.cost_0_15.iso.x10_margin10.main.by_year));
