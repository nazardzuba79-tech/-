#!/usr/bin/env node
// Paper (no real money) forward record of "short as a hedge" (K1) and "funding carry" (K2). Plan: ../PREREGISTRATION_HEDGE_CARRY.md.
// Rules, start and evaluation are frozen in frozen_rule.json; this program replays public Binance data from the start.
// Usage: node paper_hedge.js [pretendStartISO]   (with a pretend start it only prints and writes nothing)
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../analysis/swing_backtest.js');
const RULE = JSON.parse(fs.readFileSync(path.join(__dirname, 'frozen_rule.json'), 'utf8'));
const PRETEND = process.argv[2] || null;
const START = Date.parse(PRETEND || RULE.start_utc), EQ0 = RULE.start_equity_usd, COST = RULE.cost_per_change, H4 = 4 * 3600e3, DAY = 864e5;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); await sleep(r.status === 429 || r.status === 418 ? 30000 : 2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('Біржа не віддала дані. Спробуйте пізніше.'); }
async function klines(base, fromMs) { const now = Date.now(), m = new Map(); let start = fromMs; for (;;) { const j = await get(`${base}?symbol=BTCUSDT&interval=4h&limit=1000&startTime=${start}`); if (!j.length) break; for (const k of j) if (k[0] + H4 <= now) m.set(k[0], [k[0], +k[1], +k[2], +k[3], +k[4]]); const last = j[j.length - 1][0]; if (j.length < 1000) break; start = last + H4; await sleep(120); } return [...m.values()].sort((a, b) => a[0] - b[0]); }
async function funding(fromMs) { const out = []; let start = fromMs; for (;;) { const j = await get(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=BTCUSDT&limit=1000&startTime=${start}`); if (!j.length) break; for (const f of j) out.push([f.fundingTime, +f.fundingRate]); const last = j[j.length - 1].fundingTime; if (last + 1 >= Date.now() || j.length < 2) break; start = last + 1; await sleep(700); } return out; }
(async () => {
  const S = await klines('https://api.binance.com/api/v3/klines', START - 760 * DAY), P = await klines('https://fapi.binance.com/fapi/v1/klines', START - 5 * DAY), F = await funding(Math.min(START, Date.now()) - 8 * DAY);
  const iso = (ms) => new Date(ms).toISOString().slice(0, 16) + 'Z';
  const H = { time: S.map((r) => iso(r[0])), high: S.map((r) => r[2]), low: S.map((r) => r[3]), close: S.map((r) => r[4]) };
  const N = S.length, days = [], dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const dPos = E.donchian({ high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) }, 20, 10);
  const c1 = H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; });
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20); const eAll = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
  const pm = new Map(P.map((r) => [r[0], r])); const idx = []; for (let i = 0; i < N; i++) if (pm.has(S[i][0])) idx.push(i);
  const ms = idx.map((i) => S[i][0]), so = idx.map((i) => S[i][1]), po = idx.map((i) => pm.get(S[i][0])[1]), e = idx.map((i) => eAll[i]);
  const acc = {}; const mk = (name) => (acc[name] = { eq: EQ0, peak: EQ0, mdd: 0, changes: 0, funding: 0, started: false });
  for (const n of ['S0', 'S1', 'K1', 'K2']) mk(n);
  let prevE = 0, prevH = 0, fi = 0, decided = 0, lastT = -1;
  for (let t = 0; t + 2 < ms.length; t++) {
    if (ms[t] < START) continue; decided++; lastT = t;
    while (fi < F.length && F[fi][0] <= ms[t + 1]) fi++; let f = 0, k = fi; while (k < F.length && F[k][0] <= ms[t + 2]) { f += F[k][1]; k++; }
    const rs = so[t + 2] / so[t + 1] - 1, rp = po[t + 2] / po[t + 1] - 1, x = e[t], h = 1 - x;
    const step = (a, ret, traded, init, fund) => { if (!a.started) { a.eq *= 1 - init; a.started = true; } if (traded > 1e-9) { a.eq *= 1 - COST * traded; a.changes++; } a.eq *= 1 + ret; a.funding += fund * EQ0; if (a.eq > a.peak) a.peak = a.eq; const dd = (a.eq / a.peak - 1) * 100; if (dd < a.mdd) a.mdd = dd; };
    step(acc.S0, rs, 0, COST, 0); step(acc.S1, x * rs, Math.abs(x - prevE), 0, 0); step(acc.K1, rs - h * rp + h * f, Math.abs(h - prevH), COST, h * f); step(acc.K2, rs - rp + f, 0, 2 * COST, f);
    prevE = x; prevH = h;
  }
  const L = N - 1, nDays = Math.max(0, Math.floor((Date.now() - START) / DAY)); const lastF = F.length ? F[F.length - 1] : null; const f7 = F.slice(-21).reduce((a, b) => a + b[1], 0);
  const out = { updated_utc: new Date().toISOString().slice(0, 19) + 'Z', start_utc: PRETEND || RULE.start_utc, days_since_start: nDays, decision_bars: decided, last_closed_4h_bar: H.time[L], spot_close: H.close[L], perp_close: P[P.length - 1][4], rule_now: { e3_exposure_pct: Math.round(eAll[L] * 100), hedge_short_pct: Math.round((1 - eAll[L]) * 100) }, funding_last_rate_pct: lastF ? +(lastF[1] * 100).toFixed(4) : null, funding_last_7_days_pct: +(f7 * 100).toFixed(3), funding_7_days_as_yearly_pct: +(f7 * 100 * 365 / 7).toFixed(1), accounts: Object.fromEntries(Object.entries(acc).map(([k, a]) => [k, { equity: +a.eq.toFixed(2), change_pct: +((a.eq / EQ0 - 1) * 100).toFixed(2), max_drawdown_pct: +a.mdd.toFixed(2), changes: a.changes, funding_received_usd: +a.funding.toFixed(2) }])), verdict: nDays >= RULE.evaluation.min_days ? 'час оцінювати: див. PREREGISTRATION_HEDGE_CARRY.md' : 'ще зарано' };
  if (PRETEND) { console.log(JSON.stringify(out, null, 1)); return; }
  fs.writeFileSync(path.join(__dirname, 'status.json'), JSON.stringify(out, null, 1) + '\n');
  const ua = { S0: 'Еталон: просто тримати BTC на споті', S1: 'Еталон: CSI Сигнал, вільна частина в грошах', K1: 'Спот завжди + шорт-страховка за CSI Сигнал', K2: 'Чистий заробіток на фінансуванні (спот + шорт 100%)' };
  const row = (k) => { const a = out.accounts[k]; return `| ${ua[k]} | ${a.equity.toFixed(2)} | ${a.change_pct.toFixed(2)}% | ${a.max_drawdown_pct.toFixed(2)}% | ${a.changes} | ${a.funding_received_usd.toFixed(2)} |`; };
  const md = ['# Паперова перевірка «шорт як страховка»: поточний стан', '', 'Це навчальні рахунки без справжніх грошей. Вони нічого не обіцяють і не є порадою.', '',
    `- Оновлено: ${out.updated_utc.replace('T', ' ').replace('Z', ' UTC')}.`, `- Старт: ${RULE.start_utc.replace('T', ' ').replace('Z', ' UTC')}. Днів від старту: ${nDays}.`, `- Останній закритий бар 4 годин: ${out.last_closed_4h_bar.replace('T', ' ').replace('Z', ' UTC')}. Спот ${out.spot_close}, контракт ${out.perp_close}.`, '',
    '## Що схема каже зараз (BTC, Binance)', '', `- Позиція за «CSI Сигнал»: **${out.rule_now.e3_exposure_pct}%**. Отже шорт-страховка має бути **${out.rule_now.hedge_short_pct}%** від BTC на споті.`, `- Фінансування за останні 7 діб: ${out.funding_last_7_days_pct}% (у перерахунку на рік ${out.funding_7_days_as_yearly_pct}%). Додатне число означає, що шорт отримує.`, '',
    `## Гроші на папері (старт: ${EQ0.toFixed(2)} USD на кожному рахунку)`, '', '| Рахунок | Зараз, USD | Зміна | Найбільше падіння | Змін шорта чи позиції | Отримано фінансування, USD |', '|---|---|---|---|---|---|', ...['S0', 'S1', 'K1', 'K2'].map(row), '',
    '## Оцінка', '', `Не раніше ніж через ${RULE.evaluation.min_days} днів. Стан: ${out.verdict}.`, '',
    '## Нагадування', '', '- У розрахунку немає застави й примусового закриття шорта, ризику біржі та прослизання.', '- Фінансування може бути від\'ємним: тоді шорт платить.', '- Оновити: двічі клацніть update.cmd у цій папці.', ''];
  fs.writeFileSync(path.join(__dirname, 'STATUS_UA.md'), md.join('\n'));
  console.log(JSON.stringify(out, null, 1));
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
