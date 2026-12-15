#!/usr/bin/env node
// Paper (no real money) forward record of the three swing candidates. Plan: ../PREREGISTRATION_PAPER_SWING.md.
// The rules, the start and the evaluation are frozen in frozen_rule.json; this program only replays public
// Bitstamp bars from the start to now. Usage: node paper_swing.js   (writes STATUS_UA.md and status.json)
'use strict';
const fs = require('fs');
const path = require('path');
const E = require('../analysis/swing_backtest.js');
const RULE = JSON.parse(fs.readFileSync(path.join(__dirname, 'frozen_rule.json'), 'utf8'));
const COST = RULE.cost_per_position_change, START = Date.parse(RULE.start_utc), EQ0 = RULE.start_equity_usd;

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
// replay one account from the start: pos[t] decided at the close of bar t, held from open t+1 to open t+2
function account(S, pos) {
  let eq = EQ0, peak = EQ0, mdd = 0, prev = RULE.start_position, changes = 0, decided = 0, lastChange = null;
  for (let t = 0; t + 1 < S.ms.length; t++) {
    if (S.ms[t] < START) continue; decided++;
    const p = pos[t] ? 1 : 0; if (p !== prev) { eq *= 1 - COST; changes++; prev = p; lastChange = S.time[t + 1]; }
    if (p && t + 2 < S.ms.length) eq *= S.open[t + 2] / S.open[t + 1];
    if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  return { equity: +eq.toFixed(2), change_pct: +((eq / EQ0 - 1) * 100).toFixed(2), max_drawdown_pct: +(mdd * 100).toFixed(2), position: prev, position_changes: changes, decision_bars: decided, last_change_at: lastChange };
}
(async () => {
  const H = await bars(14400, START - 760 * 864e5), D = await bars(86400, START - 990 * 864e5);
  const s200 = E.sma(D.close, 200);
  const acc = {
    'D1 Donchian 20/10': account(D, E.donchian(D, 20, 10)),
    '4H Donchian 55/20': account(H, E.donchian(H, 55, 20)),
    '4H Supertrend 10/3': account(H, E.supertrend(H, 10, 3)),
    '200D only': account(D, D.close.map((c, i) => (s200[i] !== null && c > s200[i] ? 1 : 0))),
    'buy and hold': account(D, D.close.map(() => 1)),
  };
  const days = Math.max(0, Math.floor((Date.now() - START) / 864e5));
  const ev = RULE.evaluation, verdict = {};
  for (const k of ['D1 Donchian 20/10', '4H Donchian 55/20', '4H Supertrend 10/3']) verdict[k] = days >= ev.min_days && acc[k].position_changes >= ev.min_position_changes_per_rule ? 'час оцінювати: див. PREREGISTRATION_PAPER_SWING.md' : 'ще зарано';
  const out = { updated_utc: new Date().toISOString().slice(0, 19) + 'Z', start_utc: RULE.start_utc, days_since_start: days, last_closed_4h_bar: H.time[H.time.length - 1], last_closed_day: D.time[D.time.length - 1].slice(0, 10), last_close: D.close[D.close.length - 1], accounts: acc, verdict };
  fs.writeFileSync(path.join(__dirname, 'status.json'), JSON.stringify(out, null, 1) + '\n');
  const ua = { 'D1 Donchian 20/10': '1 день: Donchian 20/10', '4H Donchian 55/20': '4 години: Donchian 55/20', '4H Supertrend 10/3': '4 години: Supertrend 10/3', '200D only': 'Еталон: лише 200-денна середня', 'buy and hold': 'Еталон: просто тримати BTC' };
  const row = (k) => `| ${ua[k]} | ${acc[k].equity.toFixed(2)} | ${acc[k].change_pct.toFixed(2)}% | ${acc[k].max_drawdown_pct.toFixed(2)}% | ${acc[k].position ? 'у ринку' : 'поза ринком'} | ${acc[k].position_changes} |`;
  const md = ['# Паперова перевірка трендових правил: поточний стан', '', 'Це навчальні рахунки без справжніх грошей. Вони нічого не обіцяють і не є порадою купувати чи продавати.', '',
    `- Оновлено: ${out.updated_utc.replace('T', ' ').replace('Z', ' UTC')}.`, `- Старт: ${RULE.start_utc.replace('T', ' ').replace('Z', ' UTC')}. Днів від старту: ${days}.`, `- Останній закритий бар 4 годин: ${out.last_closed_4h_bar.replace('T', ' ').replace('Z', ' UTC')}. Останній закритий день: ${out.last_closed_day}, закриття ${out.last_close}.`, '',
    `## Гроші на папері (старт: ${EQ0.toFixed(2)} USD на кожному рахунку)`, '', '| Рахунок | Зараз, USD | Зміна від старту | Найбільше падіння від вершини | Позиція | Змін позиції |', '|---|---|---|---|---|---|', ...Object.keys(acc).map(row), '',
    '## Оцінка', '', `Оцінка можлива не раніше ніж через ${ev.min_days} днів і ${ev.min_position_changes_per_rule} змін позиції для кожного правила окремо. Правило підтверджується, якщо за ті самі дні має меншу просадку і краще відношення дохідності до просадки, ніж рахунок «лише 200-денна середня».`, '',
    ...Object.entries(verdict).map(([k, v]) => `- ${ua[k]}: ${v}.`), '', '## Нагадування', '', '- У розрахунку немає прослизання ціни і затримок виконання. Справжня торгівля дала б інші числа, найімовірніше гірші.', '- Запис щоразу перераховується з відкритих даних біржі від дня старту. Якщо біржа заднім числом змінить старі бари, зміняться й числа.', '- Оновити: двічі клацніть update.cmd у цій папці.', ''];
  fs.writeFileSync(path.join(__dirname, 'STATUS_UA.md'), md.join('\n'));
  console.log(JSON.stringify(out, null, 1));
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
