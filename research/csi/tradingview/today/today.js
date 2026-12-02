#!/usr/bin/env node
// One page for the owner: what every CSI rule says today and how the paper accounts stand.
// It only reads the status files written by the other daily programs; no network, no orders. Usage: node today.js
'use strict';
const fs = require('fs');
const path = require('path');
const DIR = __dirname, TV = path.join(DIR, '..');
const rd = (p) => { try { return JSON.parse(fs.readFileSync(path.join(TV, p), 'utf8')); } catch (e) { return null; } };
const sig = rd('paper_signal/status.json'), hed = rd('paper_hedge/status.json'), pf = rd('portfolio/state.json'), bot = rd('bot/state.paper.json'), sw = rd('paper_swing/status.json');
const io = (v) => (v ? 'у ринку' : 'поза ринком'); const t = (s) => (s ? s.replace('T', ' ').replace('Z', ' UTC') : '—'); const nm = (s) => s.replace(/USDT$/, '');
const L = ['# CSI: стан на сьогодні', '', 'Одна сторінка з усіх правил і паперових рахунків. Це стан правил, а не порада купувати чи продавати. Справжніх грошей тут немає.', '', `- Складено: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.`, ''];
L.push('## 1. BTC: головний сигнал «CSI Сигнал»', '');
if (sig) { const r = sig.rule_now; L.push(`- Позиція за правилом: **${r.exposure_pct}%** (за закритим баром 4 годин ${t(sig.last_closed_4h_bar)}, Bitstamp).`, `- Donchian 20/10 на 1 дні: ${io(r.d1_donchian)}. Supertrend 10/3 на 4 годинах: ${io(r.h4_supertrend)}. Donchian 55/20 на 4 годинах: ${io(r.h4_donchian)}.`); if (sig.accounts && sig.accounts.E3 && sig.accounts.E3.last_step) L.push(`- Останній крок на паперовому рахунку: ${sig.accounts.E3.last_step} (${t(sig.accounts.E3.last_change_at)}).`); } else L.push('- Даних ще немає.');
L.push('', '## 2. BTC: шорт як страховка', '');
if (hed) L.push(`- Якщо тримати BTC на споті завжди, шорт-страховка на контракті має бути **${hed.rule_now.hedge_short_pct}%** від нього (Binance; на іншій біржі сигнал інколи відрізняється на бар).`, `- Фінансування за останні 7 діб: ${hed.funding_last_7_days_pct}% (у перерахунку на рік ${hed.funding_7_days_as_yearly_pct}%). Додатне число означає, що шорт отримує.`); else L.push('- Даних ще немає.');
L.push('', '## 3. Альткоїни: «CSI Портфель»', '');
if (pf && pf.view) { const v = pf.view; L.push(`- За закритим днем ${pf.last_closed_day}: у ринку **${v.in_market.length}** монет з ${v.in_market.length + v.out.length}.`, v.in_market.length ? `- У ринку: ${v.in_market.map(nm).join(', ')}.` : '- Правило зараз тримає гроші: жодна монета кошика не в тренді.', `- BTC ${v.btc_above_200d ? 'вище' : 'нижче'} середньої за 200 днів; ${v.btc_from_ath_pct}% від історичного максимуму${v.btc_from_ath_pct <= -50 ? ' (умова «набору частинами» виконується)' : ''}.`, '- Ціни входу й виходу для кожної монети: `portfolio/STATUS_UA.md`.'); } else L.push('- Даних ще немає.');
L.push('', '## 4. Паперові рахунки (старт 02.12.2026, по 10 000 USD)', '', '| Рахунок | Зараз, USD | Зміна | Найбільше падіння |', '|---|---|---|---|');
const row = (name, a) => { if (a) L.push(`| ${name} | ${Number(a.equity).toFixed(2)} | ${Number(a.change_pct).toFixed(2)}% | ${Number(a.max_drawdown_pct).toFixed(2)}% |`); };
if (sig && sig.accounts) { row('CSI Сигнал (BTC)', sig.accounts.E3); row('Еталон: правило 200 днів', sig.accounts['200D only']); row('Еталон: просто тримати BTC', sig.accounts['buy and hold']); }
if (hed && hed.accounts) { row('Спот + шорт-страховка', hed.accounts.K1); row('Чисте фінансування', hed.accounts.K2); }
if (pf && pf.equity && pf.accounts) for (const [k, n] of [['P2', 'CSI Портфель (альткоїни)'], ['EW', 'Еталон: кошик альткоїнів без правила']]) if (pf.equity[k] !== undefined) L.push(`| ${n} | ${pf.equity[k].toFixed(2)} | ${((pf.equity[k] / 10000 - 1) * 100).toFixed(2)}% | ${pf.accounts[k].mdd.toFixed(2)}% |`);
if (sw && sw.accounts) for (const [k, n] of [['D1 Donchian 20/10', 'Правило: Donchian 20/10, 1 день'], ['4H Supertrend 10/3', 'Правило: Supertrend 10/3, 4 години'], ['4H Donchian 55/20', 'Правило: Donchian 55/20, 4 години']]) row(n, sw.accounts[k]);
const lev = rd('paper_leverage/status.json');
if (lev && lev.accounts) for (const [k, n] of [['X5_M10', 'Сигнал з плечем Х5, застава 10% на крок'], ['X10_M5', 'Сигнал з плечем Х10, застава 5% на крок'], ['X1', 'Еталон: той самий сигнал на ф\'ючерсі без плеча']]) { const a = lev.accounts[k]; if (a) L.push(`| ${n} | ${a.equity_usd.toFixed(2)} | ${a.result_pct.toFixed(2)}% | ${a.maxdd_pct.toFixed(2)}% |`); }
if (lev && lev.accounts) { const o = lev.accounts.X5_M10.open.length; L.push('', `Плече: відкритих кроків ${o} з 3; ліквідацій кроків від старту: Х5 ${lev.accounts.X5_M10.liquidations}, Х10 ${lev.accounts.X10_M5.liquidations}. Докладно: \`paper_leverage/STATUS_UA.md\`.`); }
const f2 = rd('paper_forward2/status.json');
const fRow = (n, a) => { if (!a) return; const eq = a.equity_usd !== undefined ? a.equity_usd : a.equity; const r = a.result_pct !== undefined ? a.result_pct : (eq / 10000 - 1) * 100; const dd = a.maxdd_pct !== undefined ? a.maxdd_pct : a.max_drawdown_pct; if (eq === undefined) return; L.push(`| ${n} | ${Number(eq).toFixed(2)} | ${Number(r).toFixed(2)}% | ${dd === undefined ? '—' : Number(dd).toFixed(2) + '%'} |`); };
if (f2) { const fa = f2.F1 || (f2.records && f2.records.F1), fb = f2.F2 || (f2.records && f2.records.F2); fRow("F1: лонг BTC при від'ємному фінансуванні (з 03.12)", fa); fRow("F2: шорт нових ф'ючерсів Binance, 2% на подію (з 03.12)", fb); fRow("F3: шорт нових ф'ючерсів Bybit, 2% на подію (з 03.12)", f2.F3 || (f2.records && f2.records.F3)); }
const wh = rd('whales/watch_state.json');
L.push('', '## Великі гаманці (лише інформація, не сигнал)', '');
if (wh) { const acc = wh.accumulation || [], bl = wh.exchange_listed_bought || wh.binance_listed_bought || []; L.push(`- Звіт за останні ${wh.window_hours} год; гаманців з даними ${wh.summary ? wh.summary.wallets_with_data : '—'}.`, acc.length ? `- Набирають кілька організацій: ${acc.slice(0, 5).map((x) => x.symbol).join(', ')}.` : '- Токенів, які набирають кілька організацій одночасно, немає.', bl.length ? `- Отримали і торгуються на біржах: ${bl.slice(0, 5).map((x) => `${x.symbol} (${(x.exchanges || ['Binance']).join(', ')})`).join('; ')}.` : '- Покупок фондами монет, що торгуються на Binance, Bybit, OKX чи Coinbase, за добу немає.', '- Докладно: `whales/WATCH_UA.md`. Доказів, що повторювати за ними вигідно, немає.'); } else L.push('- Звіту ще немає.');
L.push('', '## 5. Бот (паперовий режим)', '');
if (bot) { const eq = bot.usdt + bot.btc * (bot.last_price || 0); L.push(`- Має: ${bot.usdt.toFixed(2)} USDT і ${bot.btc.toFixed(6)} BTC, разом ${eq.toFixed(2)} USDT (старт ${bot.start_capital}).`, `- Виконана позиція за правилом: ${Math.round(bot.target_done * 100 / 3)}%. Остання дія: ${bot.last_action || 'ще не було'}.`, `- Пропущено барів через вимкнений комп'ютер: ${bot.missed_bars}.`); } else L.push('- Стан бота лежить лише на цьому комп\'ютері; тут його не видно.');
L.push('', '## Де докладніше', '', '- Як читати сигнали і що про них відомо: `MANUAL_UA.md`.', '- Що перевірено і що не пройшло: `README_UA.md`, розділ «Головне, що відомо на сьогодні».', '');
fs.writeFileSync(path.join(DIR, 'TODAY_UA.md'), L.join('\n'));
fs.writeFileSync(path.join(DIR, 'status.json'), JSON.stringify({ updated_utc: new Date().toISOString().slice(0, 19) + 'Z', signal_exposure_pct: sig ? sig.rule_now.exposure_pct : null, hedge_short_pct: hed ? hed.rule_now.hedge_short_pct : null, alts_in_market: pf && pf.view ? pf.view.in_market.length : null }, null, 1) + '\n');
console.log('ok');
