#!/usr/bin/env node
// CSI Портфель: daily scan of altcoins on Binance spot and a paper (no real money) record of the rule P2
// from PREREGISTRATION_SPEC_PORTFOLIO.md. Frozen in frozen_rule.json. Usage: node portfolio_scan.js
//   - basket of the month: 30 coins with the largest median daily USDT volume over the previous 30 days (fixed on day 1);
//   - a coin is held (share 1 / number of basket coins) only while its own daily Donchian 20/10 is "in the market";
//   - decision at the close of a UTC day, paper trade at the open of the next day, cost 0.15% of the traded value.
// Writes STATUS_UA.md, state.json, ledger.jsonl. Public data only, no keys, no orders.
'use strict';
const fs = require('fs');
const path = require('path');
const DIR = __dirname, DAY = 864e5;
const RULE = JSON.parse(fs.readFileSync(path.join(DIR, 'frozen_rule.json'), 'utf8'));
const COST = RULE.cost_per_traded_value, TOP = RULE.basket_size, START = Date.parse(RULE.start_utc);
const NOT_COINS = new Set(RULE.not_coins), AUTO = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
async function get(url) { for (let a = 0; a < 6; a++) { try { const r = await fetch(url); if (r.status === 200) return await r.json(); await sleep(r.status === 429 || r.status === 418 ? 30000 : 2000); } catch (e) { await sleep(2000 * (a + 1)); } } throw new Error('Біржа не віддала дані. Спробуйте пізніше.'); }
async function bars(sym, limit) { const j = await get(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=1d&limit=${limit}`); const now = Date.now(); const m = new Map(); for (const k of j) if (k[0] + DAY <= now) m.set(k[0], { o: +k[1], h: +k[2], l: +k[3], c: +k[4], q: +k[7] }); return m; }
// state of Donchian 20/10 at the close of day d, computed from all loaded days of the coin
function donchAt(m, d) { const ks = [...m.keys()].filter((t) => t <= d).sort((a, b) => a - b); let on = 0, since = null; for (let i = 20; i < ks.length; i++) { let hh = -Infinity, ll = Infinity; for (let k = i - 20; k < i; k++) hh = Math.max(hh, m.get(ks[k]).h); for (let k = i - 10; k < i; k++) ll = Math.min(ll, m.get(ks[k]).l); const c = m.get(ks[i]).c; if (!on && c > hh) { on = 1; since = ks[i]; } else if (on && c < ll) { on = 0; since = ks[i]; } } const n = ks.length; let hh = -Infinity, ll = Infinity; for (let k = Math.max(0, n - 20); k < n; k++) hh = Math.max(hh, m.get(ks[k]).h); for (let k = Math.max(0, n - 10); k < n; k++) ll = Math.min(ll, m.get(ks[k]).l); return { on, since, enter_above: hh, exit_below: ll, close: n ? m.get(ks[n - 1]).c : null, known: n > 20 }; }

(async () => {
  const info = await get('https://api.binance.com/api/v3/exchangeInfo');
  const all = info.symbols.filter((s) => s.quoteAsset === 'USDT'); const baseSet = new Set(all.map((s) => s.baseAsset));
  const isCoin = (b) => { if (NOT_COINS.has(b) || AUTO.has(b)) return false; if (/(BULL|BEAR)$/.test(b)) return false; const m = b.match(/^(.+)(UP|DOWN)$/); return !(m && baseSet.has(m[1])); };
  const st = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'state.json'), 'utf8')); } catch (e) { return { last_day: null, basket: [], basket_month: null, accounts: { P2: { cash: RULE.start_equity_usd, units: {}, tgt: {}, peak: RULE.start_equity_usd, mdd: 0, trades: 0 }, EW: { cash: RULE.start_equity_usd, units: {}, tgt: {}, peak: RULE.start_equity_usd, mdd: 0, trades: 0 }, BTC: { cash: RULE.start_equity_usd, units: {}, tgt: {}, peak: RULE.start_equity_usd, mdd: 0, trades: 0 } }, equity: {} }; } })();
  const lastClosed = Math.floor(Date.now() / DAY) * DAY - DAY;
  // tokenised stocks (tickers ending in B, listed from June 2026) are not coins: remembered once seen as a fresh listing
  st.auto_not_coins = st.auto_not_coins || RULE.stock_tokens_seen.slice(); for (const x of st.auto_not_coins) AUTO.add(x);
  // 1. short history of every trading coin (volume ranking), long history of the basket and of everything held
  const short = new Map(); const trading = all.filter((s) => s.status === 'TRADING' && isCoin(s.baseAsset)).map((s) => s.symbol);
  for (const s of trading) { const m = await bars(s, 100); const base = s.replace(/USDT$/, ''); if (/B$/.test(base) && m.size < 95) { if (!AUTO.has(base)) { AUTO.add(base); st.auto_not_coins.push(base); } continue; } short.set(s, m); await sleep(35); }
  const long = new Map(); const need = (s) => long.has(s) ? null : bars(s, 420).then((m) => { long.set(s, m); });
  await need('BTCUSDT');
  function basketFor(d) { const cand = []; for (const [s, m] of short) { let n = 0; for (const t of m.keys()) if (t < d) n++; if (n < 60 || !m.has(d - DAY)) continue; const v = []; for (let k = d - 30 * DAY; k < d; k += DAY) v.push(m.has(k) ? m.get(k).q : 0); v.sort((a, b) => a - b); cand.push([s, (v[14] + v[15]) / 2]); } cand.sort((a, b) => b[1] - a[1]); return cand.slice(0, TOP).map((x) => x[0]); }
  // 2. replay every closed day that is not in the record yet
  const ledger = []; let firstDay = st.last_day === null ? Math.max(START, lastClosed) : st.last_day + DAY;
  if (lastClosed - firstDay > 30 * DAY) { console.error('Пропуск понад 30 днів: кошик за пропущені місяці відновити неможливо. Запис продовжено з сьогоднішнього дня.'); firstDay = lastClosed; }
  for (let d = firstDay; d <= lastClosed; d += DAY) {
    if (d < START) continue;
    const monthStart = new Date(d).getUTCDate() === 1 || !st.basket.length; let rebalance = false;
    if (monthStart) { st.basket = basketFor(d); st.basket_month = iso(d).slice(0, 7); rebalance = true; }
    for (const s of new Set([...st.basket, ...Object.keys(st.accounts.P2.units), ...Object.keys(st.accounts.EW.units)])) await need(s);
    const px = (s, t, f) => { const m = long.get(s); if (m && m.has(t)) return m.get(t)[f]; let best = null; if (m) for (const [k, v] of m) if (k <= t && (best === null || k > best[0])) best = [k, v.c]; return best ? best[1] : null; };
    const sig = {}; for (const s of st.basket) sig[s] = donchAt(long.get(s), d - DAY).on;
    const want = { P2: (s) => (sig[s] ? 1 / st.basket.length : 0), EW: () => 1 / st.basket.length, BTC: null };
    for (const name of ['P2', 'EW']) {
      const A = st.accounts[name]; const orders = [];
      if (rebalance) { for (const s of Object.keys(A.units)) if (!st.basket.includes(s)) orders.push([s, 0]); for (const s of st.basket) { A.tgt[s] = want[name](s); orders.push([s, A.tgt[s]]); } }
      else if (name === 'P2') for (const s of st.basket) { const w = want.P2(s), old = A.tgt[s] || 0; if ((w > 0) !== (old > 0)) { A.tgt[s] = w; orders.push([s, w]); } }
      for (const s of Object.keys(A.units)) { const m = long.get(s); if (m && !m.has(d) && !orders.some((o) => o[0] === s)) orders.push([s, 0]); }
      if (orders.length) { let eq = A.cash; for (const [s, u] of Object.entries(A.units)) eq += u * px(s, d, 'o'); const need = (o) => o[1] * eq - (A.units[o[0]] || 0) * (px(o[0], d, 'o') || 0); orders.sort((a, b) => need(a) - need(b)); /* sells and sell-downs first, so that buys are not starved of cash (defect D1 found by the independent validator, fixed before the record started) */ for (const [s, w] of orders) { const p = px(s, d, 'o'); if (!p) continue; const gone = !long.get(s).has(d); const have = (A.units[s] || 0) * p; let delta = (gone ? 0 : w * eq) - have; if (Math.abs(delta) < 1e-6) continue; if (delta > 0) delta = Math.min(delta, A.cash / (1 + COST)); if (delta <= 0 && have === 0) continue; A.cash -= delta + COST * Math.abs(delta); const u = (have + delta) / p; if (u < 1e-12) delete A.units[s]; else A.units[s] = u; A.trades++; if (name === 'P2') ledger.push({ day: iso(d), coin: s, step: delta > 0 ? (have === 0 ? 'НАБИРАТИ' : 'довирівняти') : (u < 1e-12 ? 'ВИЙТИ' : 'зменшити до частки'), price: p, value_usd: +Math.abs(delta).toFixed(2) }); } }
    }
    { const A = st.accounts.BTC; if (!A.units.BTCUSDT && A.cash > 0) { const p = px('BTCUSDT', d, 'o'); A.units.BTCUSDT = A.cash * (1 - COST) / p; A.cash = 0; A.trades++; } }
    st.equity = {}; for (const [name, A] of Object.entries(st.accounts)) { let eq = A.cash; for (const [s, u] of Object.entries(A.units)) eq += u * px(s, d, 'c'); if (eq > A.peak) A.peak = eq; const dd = (eq / A.peak - 1) * 100; if (dd < A.mdd) A.mdd = +dd.toFixed(2); st.equity[name] = +eq.toFixed(2); }
    st.last_day = d;
  }
  if (ledger.length) fs.appendFileSync(path.join(DIR, 'ledger.jsonl'), ledger.map((x) => JSON.stringify(x)).join('\n') + '\n');
  // 3. today's picture (works before the start too)
  const view = st.basket.length ? st.basket : basketFor(lastClosed + DAY); for (const s of view) await need(s);
  const rows = view.map((s) => ({ s, ...donchAt(long.get(s), lastClosed) }));
  const btc = long.get('BTCUSDT'); const bk = [...btc.keys()].filter((t) => t <= lastClosed).sort((a, b) => a - b); const bc = bk.map((t) => btc.get(t).c); const s200 = bc.length >= 200 ? bc.slice(-200).reduce((a, b) => a + b, 0) / 200 : null; const ath = Math.max(RULE.btc_ath_before_start, ...bc); const dd = (bc[bc.length - 1] / ath - 1) * 100;
  st.updated_utc = new Date().toISOString().slice(0, 19) + 'Z'; st.last_closed_day = iso(lastClosed);
  st.view = { in_market: rows.filter((r) => r.on).map((r) => r.s), out: rows.filter((r) => !r.on).map((r) => r.s), btc_above_200d: s200 !== null && bc[bc.length - 1] > s200, btc_from_ath_pct: +dd.toFixed(1) };
  fs.writeFileSync(path.join(DIR, 'state.json'), JSON.stringify(st, null, 1) + '\n');
  const nm = (s) => s.replace(/USDT$/, ''); const fmt = (v) => (v >= 100 ? v.toFixed(1) : v >= 1 ? v.toFixed(3) : v.toPrecision(4));
  const today = ledger.filter((x) => x.day === iso(lastClosed) && (x.step === 'НАБИРАТИ' || x.step === 'ВИЙТИ'));
  const started = lastClosed >= START; const acc = (n, ua) => `| ${ua} | ${(st.equity[n] || RULE.start_equity_usd).toFixed(2)} | ${(((st.equity[n] || RULE.start_equity_usd) / RULE.start_equity_usd - 1) * 100).toFixed(2)}% | ${st.accounts[n].mdd.toFixed(2)}% | ${st.accounts[n].trades} |`;
  const md = ['# CSI Портфель: альткоїни сьогодні', '', 'Це стан правила, а не порада купувати чи продавати. Справжніх грошей тут немає. Прибутку ніхто не обіцяє.', '',
    `- Оновлено: ${st.updated_utc.replace('T', ' ').replace('Z', ' UTC')}. Останній закритий день: ${st.last_closed_day}.`, `- Кошик місяця${st.basket_month ? ' ' + st.basket_month : ' (попередній, до старту)'}: ${view.length} монет з найбільшим обсягом на Binance.`, `- BTC: ${st.view.btc_above_200d ? 'вище' : 'нижче'} середньої за 200 днів; ${st.view.btc_from_ath_pct}% від історичного максимуму${st.view.btc_from_ath_pct <= -50 ? ' — **зона набору частинами** (див. інструкцію)' : ''}.`, '',
    '## Кроки за останній закритий день', '', today.length ? today.map((x) => `- **${x.step}** ${nm(x.coin)} (ціна відкриття ${fmt(x.price)})`).join('\n') : '- Нових кроків немає.', '',
    `## У ринку за правилом (${st.view.in_market.length} з ${view.length})`, '', st.view.in_market.length ? '| Монета | У ринку з | Ціна | Вихід, якщо день закриється нижче |\n|---|---|---|---|\n' + rows.filter((r) => r.on).map((r) => `| ${nm(r.s)} | ${iso(r.since)} | ${fmt(r.close)} | ${fmt(r.exit_below)} |`).join('\n') : 'Жодної монети. Правило зараз тримає гроші.', '',
    `## Поза ринком (${st.view.out.length})`, '', '| Монета | Ціна | Набирати, якщо день закриється вище |\n|---|---|---|\n' + rows.filter((r) => !r.on).map((r) => `| ${nm(r.s)} | ${fmt(r.close)} | ${fmt(r.enter_above)} |`).join('\n'), '',
    `## Паперовий рахунок (старт ${RULE.start_utc.slice(0, 10)}, по ${RULE.start_equity_usd} USD)`, '', started ? '| Рахунок | Зараз, USD | Зміна | Найбільше падіння | Угод |\n|---|---|---|---|---|\n' + [acc('P2', 'CSI Портфель (правило)'), acc('EW', 'Еталон: кошик без правила'), acc('BTC', 'Еталон: просто тримати BTC')].join('\n') : 'Рахунок ще не стартував.', '',
    '## Як читати', '', '- Частка однієї монети: 1/' + view.length + ' від суми, яку ви самі відвели під портфель альткоїнів.', '- «Набирати» означає: день закрився вище найвищої ціни 20 попередніх днів. «Вийти»: день закрився нижче найнижчої ціни 10 попередніх днів.', '- На історії 2018–2026 правило дало 22.8% на рік при просадці −57.5%; кошик без правила втратив 16% на рік. З 2022 року правило теж у мінусі: −5% на рік. Докладно: RESULTS_SPEC_PORTFOLIO_UA.md.', ''];
  fs.writeFileSync(path.join(DIR, 'STATUS_UA.md'), md.join('\n'));
  console.log(JSON.stringify({ last_closed_day: st.last_closed_day, basket: view.length, in_market: st.view.in_market, steps_today: today.length, equity: st.equity, btc: [st.view.btc_above_200d, st.view.btc_from_ath_pct] }));
})().catch((e) => { console.error(String(e.message || e)); process.exit(1); });
