#!/usr/bin/env node
// Paper (no real money) forward record of "CSI Сигнал" with leverage x5 and x10 on the BTCUSDT perpetual.
// Plan: ../PREREGISTRATION_LEVERAGE.md. Rules, start and evaluation are frozen in frozen_rule.json;
// this program replays public Binance data from the start every time it runs.
// Usage: node paper_leverage.js                      update STATUS_UA.md and status.json
//        node paper_leverage.js <pretendStartISO>    print only, write nothing
//        node paper_leverage.js --selfcheck <dir>    run the same engine on the local history files and compare with ../analysis/results_leverage.json
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const E = require('../analysis/swing_backtest.js');
const RULE = JSON.parse(fs.readFileSync(path.join(__dirname, 'frozen_rule.json'), 'utf8'));
const H1 = 3600e3, H4 = 4 * H1, DAY = 24 * H1, MM = RULE.maintenance_margin, COST = RULE.cost_per_trade;
const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the engine: the same code as in ../analysis/leverage_backtest.js (isolated-margin part), plus an event log and the "wait for a fresh entry" start
function agg4(rows) { const o = []; let cur = -1; for (const r of rows) { const b = Math.floor(r[0] / H4) * H4; if (b !== cur) { cur = b; o.push([b, r[1], r[2], r[3], r[4]]); } else { const k = o[o.length - 1]; if (r[2] > k[2]) k[2] = r[2]; if (r[3] < k[3]) k[3] = r[3]; k[4] = r[4]; } } return o; }
function rulesOf(B) {
  const H = { time: B.map((r) => iso(r[0])), open: B.map((r) => r[1]), high: B.map((r) => r[2]), low: B.map((r) => r[3]), close: B.map((r) => r[4]) }; const N = B.length;
  const days = []; const dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, open: H.open[i], high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const D = { time: days.map((x) => x.d), open: days.map((x) => x.open), high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const toH4 = (p) => H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? p[k] : 0; });
  return [toH4(E.donchian(D, 20, 10)), E.supertrend(H, 10, 3), E.donchian(H, 55, 20)];
}
const STEP_NAMES = ['Donchian 1 день', 'Supertrend 4 години', 'Donchian 4 години'];
// opts: { L, f, cost, waitFresh }
function run(rows, fundingAt, opts, from, to) {
  const B = agg4(rows); const R = rulesOf(B); const idx4 = new Map(B.map((r, i) => [r[0], i]));
  const { L, f, cost } = opts;
  let eq = 1, peak = 1, mdd = 0, cash = 1; const pos = [null, null, null], blocked = [false, false, false];
  let liquidations = 0, trades = 0, first = null, last = null, lastClose = null, started = false; const events = [];
  const equityIso = (p) => cash + pos.reduce((s, x) => s + (x ? Math.max(0, x.margin + x.q * (p - x.entry)) : 0), 0);
  for (const r of rows) {
    const [ms, o, , l, c] = r; if (ms < from) continue; if (ms > to) break;
    if (first === null) first = ms;
    last = ms; lastClose = c;
    const fr = fundingAt(ms); if (fr) for (const x of pos) if (x) { x.margin -= x.q * o * fr; x.funding += x.q * o * fr; }
    const k = idx4.get(ms);
    if (k !== undefined && k > 0) {
      const want = R.map((p) => p[k - 1]);
      if (!started) { started = true; if (opts.waitFresh) for (let i = 0; i < 3; i++) blocked[i] = !!want[i]; }
      for (let i = 0; i < 3; i++) {
        if (!want[i]) { if (pos[i]) { const x = pos[i]; const back = Math.max(0, x.margin + x.q * (o - x.entry) - cost * x.q * o); cash += back; events.push({ t: iso(ms), step: i, what: 'exit', price: o, result_of_account: +((back - x.margin0) / x.eqAtEntry).toFixed(5) }); pos[i] = null; trades++; } blocked[i] = false; }
        else if (!pos[i] && !blocked[i] && (!opts.gate || opts.gate(k - 1, i))) { const eqNow = equityIso(o); let m = f * eqNow; const fee = cost * L * m; if (m + fee > cash) m = Math.max(0, cash / (1 + cost * L)); if (m > 1e-9) { cash -= m + cost * L * m; pos[i] = { q: L * m / o, entry: o, margin: m, margin0: m + cost * L * m, eqAtEntry: eqNow, funding: 0, since: iso(ms) }; trades++; events.push({ t: iso(ms), step: i, what: 'entry', price: o, liq_price: +(o * (1 - 1 / L + MM)).toFixed(1) }); } }
      }
    }
    for (let i = 0; i < 3; i++) { const x = pos[i]; if (x && x.margin + x.q * (l - x.entry) <= MM * x.q * l) { events.push({ t: iso(ms), step: i, what: 'liquidation', price: l, result_of_account: +(-x.margin0 / x.eqAtEntry).toFixed(5) }); pos[i] = null; blocked[i] = true; liquidations++; } }
    const eqLow = equityIso(l); if (eqLow / peak - 1 < mdd) mdd = eqLow / peak - 1;
    eq = equityIso(c); if (eq > peak) peak = eq;
    if (opts.onBar) opts.onBar(ms, eq);
  }
  const yrs = first === null ? 0 : (last - first) / (365.25 * DAY); const cagr = yrs > 0 && eq > 0 ? Math.pow(eq, 1 / yrs) - 1 : 0;
  const B4 = B.length ? B[B.length - 1] : null;
  return { equity: eq, total_pct: +((eq - 1) * 100).toFixed(2), cagr_pct: +(cagr * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), trades, liquidations, last_bar: last === null ? null : iso(last), last_close: lastClose, blocked: blocked.slice(),
    open: pos.map((x, i) => (x ? { step: STEP_NAMES[i], since: x.since, entry: x.entry, liq_price: +(x.entry * (1 - 1 / L + MM)).toFixed(1), margin_pct_of_start: +(x.margin0 * 100).toFixed(2), position_pct_of_start: +(x.q * x.entry * 100).toFixed(1), unrealised_pct_of_start: +(x.q * (lastClose - x.entry) * 100).toFixed(2), funding_paid_pct_of_start: +(x.funding * 100).toFixed(3) } : null)).filter(Boolean),
    rules_now: B4 ? R.map((p) => p[p.length - 1]) : null, events };
}
const VARIANTS = { X1: { L: 1, f: 1 / 3 }, X5_M10: { L: 5, f: 0.10 }, X10_M5: { L: 10, f: 0.05 } };

// other programs may use the engine without starting an update
if (require.main !== module) { module.exports = { run, agg4, rulesOf, VARIANTS, STEP_NAMES }; return; }

// ---- self-check against the history result
if (process.argv[2] === '--selfcheck') {
  const dir = process.argv[3]; const find = (re) => path.join(dir, fs.readdirSync(dir).find((x) => re.test(x)));
  const rows = zlib.gunzipSync(fs.readFileSync(find(/^btcusdt_binance_perp_1h_.*\.csv\.gz$/))).toString().trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [+r[0], +r[1], +r[2], +r[3], +r[4]]; });
  const F = new Map(fs.readFileSync(find(/^btcusdt_binance_perp_funding_.*\.csv$/), 'utf8').trim().split('\n').slice(1).map((l) => { const r = l.split(','); return [Math.round(+r[0] / H1) * H1, +r[1]]; }));
  const from = Date.parse('2019-12-01T00:00:00Z'), to = Date.parse('2026-11-30T00:00:00Z');
  const ref = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'analysis', 'results_leverage.json'), 'utf8')).perp.cost_0_15.iso; let ok = true;
  for (const [k, refKey] of [['X5_M10', 'x5_margin10'], ['X10_M5', 'x10_margin5']]) { const r = run(rows, (ms) => F.get(ms) || 0, { ...VARIANTS[k], cost: 0.0015, waitFresh: false }, from, to); const e = ref[refKey].main; const same = r.cagr_pct === e.cagr_pct && r.maxdd_pct === e.maxdd_pct && r.liquidations === e.liquidations; if (!same) ok = false; console.log(k, 'engine', r.cagr_pct, r.maxdd_pct, r.liquidations, '| history file', e.cagr_pct, e.maxdd_pct, e.liquidations, same ? 'SAME' : 'DIFFERENT'); }
  process.exit(ok ? 0 : 1);
}

// ---- live data
const PRETEND = process.argv[2] || null;
const START = Date.parse(PRETEND || RULE.start_utc), EQ0 = RULE.start_equity_usd;
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); await sleep(r.status === 429 || r.status === 418 ? 30000 : 2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('Біржа не віддала дані. Спробуйте пізніше.'); }
async function klines1h(fromMs) { const now = Date.now(), m = new Map(); let start = fromMs; for (;;) { const j = await get(`https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT&interval=1h&limit=1500&startTime=${start}`); if (!j.length) break; for (const k of j) if (k[0] + H1 <= now) m.set(k[0], [k[0], +k[1], +k[2], +k[3], +k[4]]); const last = j[j.length - 1][0]; if (j.length < 1500) break; start = last + H1; await sleep(150); } return [...m.values()].sort((a, b) => a[0] - b[0]); }
async function funding(fromMs) { const out = []; let start = fromMs; for (;;) { const j = await get(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=${start}`); if (!j.length) break; for (const f of j) out.push([Math.round(f.fundingTime / H1) * H1, +f.fundingRate]); const last = j[j.length - 1].fundingTime; if (last + 1 >= Date.now() || j.length < 2) break; start = last + 1; await sleep(700); } return out; }

(async () => {
  const rows = await klines1h(START - 240 * DAY); const F = new Map(await funding(Math.min(START, Date.now()) - 2 * DAY));
  if (!rows.length) throw new Error('Немає барів.');
  // only complete 4-hour bars take part: cut the tail to the last hour that closes a 4-hour bar
  let end = rows.length; while (end > 0 && (rows[end - 1][0] + H1) % H4 !== 0) end--; const use = rows.slice(0, end);
  const to = use[use.length - 1][0];
  const days = Math.max(0, (to + H1 - START) / DAY);
  const acc = {}; for (const [k, v] of Object.entries(VARIANTS)) acc[k] = run(use, (ms) => F.get(ms) || 0, { ...v, cost: COST, waitFresh: true }, START, to);
  const started = to >= START;
  const verdict = (k, worst) => (days < RULE.evaluation.min_days ? 'too early' : acc[k].total_pct > acc.X1.total_pct && acc[k].maxdd_pct >= worst ? 'confirmed on new days' : 'not confirmed');
  const status = { updated_utc: new Date().toISOString().slice(0, 19) + 'Z', start_utc: RULE.start_utc, pretend_start: PRETEND, last_closed_4h_bar: iso(to - 3 * H1), days_since_start: +days.toFixed(1), price: use[use.length - 1][4], rules_now: acc.X1.rules_now,
    accounts: Object.fromEntries(Object.entries(acc).map(([k, r]) => [k, { equity_usd: +(EQ0 * r.equity).toFixed(2), result_pct: r.total_pct, maxdd_pct: r.maxdd_pct, trades: r.trades, liquidations: r.liquidations, waiting_for_fresh_entry: r.blocked.map((b, i) => (b ? STEP_NAMES[i] : null)).filter(Boolean), open: r.open }])),
    last_events: Object.fromEntries(Object.entries(acc).map(([k, r]) => [k, r.events.slice(-6)])),
    verdicts: { X5_M10: verdict('X5_M10', -70.4), X10_M5: verdict('X10_M5', -63.3) } };
  const ua = { 'too early': 'ще рано', 'confirmed on new days': 'підтверджено на нових днях', 'not confirmed': 'не підтверджено' };
  const nm = { X1: 'Без плеча (третина депозиту на крок)', X5_M10: 'Плече Х5, застава 10% на крок', X10_M5: 'Плече Х10, застава 5% на крок' };
  const fmt = (x) => (x > 0 ? '+' : '') + x.toFixed(2) + '%';
  const L = [];
  L.push('# Паперовий рахунок з плечем: стан', '');
  L.push(`Оновлено ${status.updated_utc.replace('T', ' ').replace('Z', '')} за Гринвічем. Справжніх грошей тут немає: це запис того, що дав би «CSI Сигнал» з плечем на ф'ючерсі BTCUSDT (Binance) від ${RULE.start_utc.slice(0, 10)}.`, '');
  if (!started) L.push('Запис ще не почався: перший бар після старту ще не закрився.', '');
  L.push(`Останній закритий бар 4 годин: ${status.last_closed_4h_bar}. Ціна: ${status.price}. Днів від старту: ${status.days_since_start}.`, '');
  L.push(`Кроки сигналу зараз: ${STEP_NAMES.map((n, i) => `${n} — ${status.rules_now && status.rules_now[i] ? 'у ринку' : 'поза ринком'}`).join('; ')}.`, '');
  L.push('| Рахунок | Зараз, USD | Результат | Найбільша просадка | Угод | Ліквідацій кроків |', '|---|---|---|---|---|---|');
  for (const k of Object.keys(acc)) { const a = status.accounts[k]; L.push(`| ${nm[k]} | ${a.equity_usd.toFixed(2)} | ${fmt(a.result_pct)} | ${a.maxdd_pct.toFixed(1)}% | ${a.trades} | ${a.liquidations} |`); }
  L.push('', `Старт кожного рахунку: ${EQ0} USD. Комісія 0.15% від вартості кожної угоди, фінансування за справжньою ставкою.`, '');
  for (const k of ['X5_M10', 'X10_M5']) { const a = status.accounts[k]; L.push(`## ${nm[k]}`, ''); if (a.open.length) { L.push('| Відкритий крок | Вхід | Ціна ліквідації | Позиція, % стартового рахунку | Результат кроку зараз |', '|---|---|---|---|---|'); for (const o of a.open) L.push(`| ${o.step} (з ${o.since}) | ${o.entry} | ${o.liq_price} | ${o.position_pct_of_start}% | ${fmt(o.unrealised_pct_of_start)} |`); } else L.push('Відкритих кроків немає.'); if (a.waiting_for_fresh_entry.length) L.push('', `Чекають нового входу (на старті правило вже було в ринку або крок вибило по ліквідації): ${a.waiting_for_fresh_entry.join(', ')}.`); const ev = status.last_events[k]; if (ev.length) { L.push('', 'Останні події:', ''); for (const e of ev) L.push(`- ${e.t}: ${STEP_NAMES[e.step]} — ${e.what === 'entry' ? `BUY за ${e.price}, ліквідація на ${e.liq_price}` : e.what === 'exit' ? `TAKE за ${e.price}, результат ${fmt(e.result_of_account * 100)} рахунку` : `ЛІКВІДАЦІЯ на ${e.price}, втрата ${fmt(e.result_of_account * 100)} рахунку`}`); } L.push('', `Оцінка: ${ua[status.verdicts[k]]} (оцінюється не раніше ніж через ${RULE.evaluation.min_days} днів).`, ''); }
  L.push('## Як це читати', '', '- На старті рахунок не входив у вже відкриті кроки сигналу: кожен крок чекає першого нового BUY, як чекав би той, хто починає сьогодні.', '- Три кроки рахуються як три окремі позиції з ізольованою маржею. На біржі в одному напрямку вони зливаються в одну.', '- Ціна ліквідації наближена: вхід × (1 − 1/плече + 0.5%).', '- Це запис на нових днях, а не порада й не обіцянка. Історія: `../RESULTS_LEVERAGE_UA.md`.', '');
  if (PRETEND) { console.log(L.join('\n')); return; }
  fs.writeFileSync(path.join(__dirname, 'status.json'), JSON.stringify(status, null, 1) + '\n');
  fs.writeFileSync(path.join(__dirname, 'STATUS_UA.md'), L.join('\n'));
  console.log(`Оновлено: бар ${status.last_closed_4h_bar}, днів ${status.days_since_start}; X1 ${fmt(acc.X1.total_pct)}, X5 ${fmt(acc.X5_M10.total_pct)}, X10 ${fmt(acc.X10_M5.total_pct)}`);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
