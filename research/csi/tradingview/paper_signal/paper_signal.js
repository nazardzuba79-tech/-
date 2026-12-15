#!/usr/bin/env node
// Paper (no real money) forward record of the combined signal E3 ("CSI Сигнал"). Plan: ../PREREGISTRATION_PAPER_SIGNAL.md.
// The rule, the start and the evaluation are frozen in frozen_rule.json; this program only replays public
// Bitstamp bars from the start to now. Usage: node paper_signal.js [pretendStartISO]
//   without arguments it writes STATUS_UA.md and status.json;
//   with a pretend start it only prints the numbers (self-check against the backtest) and writes nothing.
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../analysis/swing_backtest.js');
const RULE = JSON.parse(fs.readFileSync(path.join(__dirname, 'frozen_rule.json'), 'utf8'));
const PRETEND = process.argv[2] || null;
const COST = RULE.cost_per_traded_share, START = Date.parse(PRETEND || RULE.start_utc), EQ0 = RULE.start_equity_usd;

async function bars(step, fromMs) {
  const now = Math.floor(Date.now() / 1000); let start = Math.floor(fromMs / 1000); const m = new Map();
  while (start < now) {
    let j = null;
    for (let a = 0; a < 4 && !j; a++) { try { const r = await fetch(`${RULE.data_endpoint}?step=${step}&limit=1000&start=${start}`); if (r.status === 200) j = await r.json(); else await new Promise((k) => setTimeout(k, 1500 * (a + 1))); } catch (e) { await new Promise((k) => setTimeout(k, 1500 * (a + 1))); } }
    if (!j || !j.data || !j.data.ohlc) throw new Error('Біржа не віддала дані. Спробуйте пізніше.');
    const o = j.data.ohlc; if (!o.length) break; let last = start;
    for (const b of o) { const t = +b.timestamp; if (t + step <= now) m.set(t, [t * 1000, +b.open, +b.high, +b.low, +b.close]); if (t > last) last = t; }
    if (last + step <= start) break; start = last + step; await new Promise((k) => setTimeout(k, 250));
  }
  const all = [...m.values()].sort((a, b) => a[0] - b[0]);
  for (const b of all) if (!(b[3] > 0 && b[3] <= b[1] && b[3] <= b[4] && b[2] >= b[1] && b[2] >= b[4])) throw new Error('Дивний бар у даних біржі: ' + new Date(b[0]).toISOString());
  return { ms: all.map((b) => b[0]), time: all.map((b) => new Date(b[0]).toISOString().slice(0, 16) + 'Z'), open: all.map((b) => b[1]), high: all.map((b) => b[2]), low: all.map((b) => b[3]), close: all.map((b) => b[4]) };
}
// exposure e[t] (0..1) decided at the close of bar t, held from open t+1 to open t+2; cost on the traded share
function account(S, exp) {
  let eq = EQ0, peak = EQ0, mdd = 0, prev = RULE.start_exposure, changes = 0, decided = 0, lastChange = null, lastStep = null;
  for (let t = 0; t + 1 < S.ms.length; t++) {
    if (S.ms[t] < START) continue; decided++;
    const e = exp[t];
    if (Math.abs(e - prev) > 1e-9) { eq *= 1 - COST * Math.abs(e - prev); changes++; lastStep = e > prev ? (prev < 1e-9 ? 'КУПИТИ' : 'ДОКУПИТИ') : (e < 1e-9 ? 'ВИЙТИ' : 'ЗАФІКСУВАТИ ЧАСТИНУ'); prev = e; lastChange = S.time[t + 1]; }
    if (e > 0 && t + 2 < S.ms.length) eq *= 1 + e * (S.open[t + 2] / S.open[t + 1] - 1);
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  return { equity: +eq.toFixed(2), change_pct: +((eq / EQ0 - 1) * 100).toFixed(2), max_drawdown_pct: +(mdd * 100).toFixed(2), exposure_pct: Math.round(prev * 100), exposure_changes: changes, decision_bars: decided, last_change_at: lastChange, last_step: lastStep };
}
(async () => {
  const H = await bars(14400, START - 760 * 864e5), D = await bars(86400, START - 990 * 864e5);
  // days from the 4h bars, as in analysis/ensemble_backtest.js
  const N = H.ms.length, days = [], dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const DD = { high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) };
  const dPos = E.donchian(DD, 20, 10);
  const c1 = H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; });
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  const e3 = c1.map((_, i) => (c1[i] + c2[i] + c3[i]) / 3);
  const s200 = E.sma(D.close, 200);
  const acc = {
    'E3': account(H, e3),
    '200D only': account(D, D.close.map((c, i) => (s200[i] !== null && c > s200[i] ? 1 : 0))),
    'buy and hold': account(D, D.close.map(() => 1)),
  };
  const nDays = Math.max(0, Math.floor((Date.now() - START) / 864e5));
  const ev = RULE.evaluation;
  const verdict = nDays >= ev.min_days && acc.E3.exposure_changes >= ev.min_exposure_changes ? 'час оцінювати: див. PREREGISTRATION_PAPER_SIGNAL.md' : 'ще зарано';
  const L = N - 1;
  const out = { updated_utc: new Date().toISOString().slice(0, 19) + 'Z', start_utc: PRETEND || RULE.start_utc, days_since_start: nDays, last_closed_4h_bar: H.time[L], last_close: H.close[L], rule_now: { d1_donchian: c1[L], h4_supertrend: c2[L], h4_donchian: c3[L], exposure_pct: Math.round(e3[L] * 100) }, accounts: acc, verdict };
  if (PRETEND) { console.log(JSON.stringify(out, null, 1)); return; }
  fs.writeFileSync(path.join(__dirname, 'status.json'), JSON.stringify(out, null, 1) + '\n');
  const ua = { 'E3': 'CSI Сигнал (зведений)', '200D only': 'Еталон: лише 200-денна середня', 'buy and hold': 'Еталон: просто тримати BTC' };
  const pos = (k) => (k === 'E3' ? acc[k].exposure_pct + '%' : acc[k].exposure_pct ? 'у ринку' : 'поза ринком');
  const row = (k) => `| ${ua[k]} | ${acc[k].equity.toFixed(2)} | ${acc[k].change_pct.toFixed(2)}% | ${acc[k].max_drawdown_pct.toFixed(2)}% | ${pos(k)} | ${acc[k].exposure_changes} |`;
  const inOut = (v) => (v ? 'у ринку' : 'поза ринком');
  const md = ['# Паперова перевірка «CSI Сигнал»: поточний стан', '', 'Це навчальні рахунки без справжніх грошей. Вони нічого не обіцяють і не є порадою купувати чи продавати.', '',
    `- Оновлено: ${out.updated_utc.replace('T', ' ').replace('Z', ' UTC')}.`, `- Старт: ${RULE.start_utc.replace('T', ' ').replace('Z', ' UTC')}. Днів від старту: ${nDays}.`, `- Останній закритий бар 4 годин: ${out.last_closed_4h_bar.replace('T', ' ').replace('Z', ' UTC')}, закриття ${out.last_close}.`, '',
    '## Що правило каже зараз (BTC/USD, Bitstamp)', '', `- Позиція за правилом: **${out.rule_now.exposure_pct}%**.`, `- Donchian 20/10 на 1 дні: ${inOut(c1[L])}. Supertrend 10/3 на 4 годинах: ${inOut(c2[L])}. Donchian 55/20 на 4 годинах: ${inOut(c3[L])}.`, `- Останній крок на паперовому рахунку: ${acc.E3.last_step ? acc.E3.last_step + ' (' + acc.E3.last_change_at.replace('T', ' ').replace('Z', ' UTC') + ')' : 'ще не було (рахунок стартує ' + RULE.start_utc.slice(0, 10) + ')'}.`, '',
    `## Гроші на папері (старт: ${EQ0.toFixed(2)} USD на кожному рахунку)`, '', '| Рахунок | Зараз, USD | Зміна від старту | Найбільше падіння від вершини | Позиція | Змін позиції |', '|---|---|---|---|---|---|', ...Object.keys(acc).map(row), '',
    '## Оцінка', '', `Оцінка можлива не раніше ніж через ${ev.min_days} днів і ${ev.min_exposure_changes} змін позиції. Сигнал підтверджується, якщо за ті самі дні має меншу просадку і краще відношення дохідності до просадки, ніж рахунок «лише 200-денна середня».`, '', `- Стан: ${verdict}.`, '',
    '## Нагадування', '', '- У розрахунку немає прослизання ціни, затримок виконання і плати за фінансування. Справжня торгівля дала б інші числа, найімовірніше гірші.', '- Запис щоразу перераховується з відкритих даних біржі від дня старту.', '- Оновити: двічі клацніть update.cmd у цій папці.', ''];
  fs.writeFileSync(path.join(__dirname, 'STATUS_UA.md'), md.join('\n'));
  console.log(JSON.stringify(out, null, 1));
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
