#!/usr/bin/env node
// CSI Bot v1.0 — executes the frozen rule "CSI Сигнал" (E3): position = share of three trend rules in market.
//   node csi_bot.js                 one pass (meant to run every 15 minutes; does nothing unless there is work)
//   node csi_bot.js status          rewrite STATUS_UA.md from the saved state, no trading
//   node csi_bot.js replay <ISO>    paper replay on history from <ISO> (self-check against the backtest), writes nothing
//   node csi_bot.js selftest        TESTNET ONLY: a small buy and sell round trip; unlocks the live mode
// Modes (config.json "mode"): "paper" (default, no exchange account), "testnet" (Bybit testnet keys), "live" (real money).
// Keys are read from keys.local.json next to this file or from the environment; they are never written to logs.
// Long only, spot, no leverage. One market order per change of the rule's position. Not advice, no profit promise.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const E = require('../analysis/swing_backtest.js');

const DIR = __dirname;
const CFG = JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8'));
const MODE = CFG.mode;
const CMD = process.argv[2] || 'pass';
const H4 = 4 * 3600 * 1000;
const STEP_UA = { buy: 'КУПИТИ', add: 'ДОКУПИТИ', reduce: 'ЗАФІКСУВАТИ ЧАСТИНУ', exit: 'ВИЙТИ' };
const stateFile = (m) => path.join(DIR, `state.${m}.json`);
const ledgerFile = (m) => path.join(DIR, `ledger.${m}.jsonl`);
const stamp = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function log(t) { try { const f = path.join(DIR, 'bot.log'); if (fs.existsSync(f) && fs.statSync(f).size > 2 * 1024 * 1024) fs.renameSync(f, f + '.old'); fs.appendFileSync(f, `${stamp()} [${MODE}] ${t}\n`, 'utf8'); } catch (e) { /* logging must never break a pass */ } }
function fail(msg) { log('ЗУПИНКА: ' + msg); console.error(msg); process.exit(1); }
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const writeJson = (f, o) => { const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(o, null, 1) + '\n'); fs.renameSync(tmp, f); };

// ---------- signal: closed 4h bars of the tested market (Bitstamp BTCUSD) ----------
async function getJson(url, opts) { let err; for (let a = 0; a < 4; a++) { try { const r = await fetch(url, opts); const j = await r.json(); return j; } catch (e) { err = e; await sleep(1500 * (a + 1)); } } throw new Error('немає відповіді: ' + (err && err.message)); }
async function signalBars(fromMs) {
  const now = Math.floor(Date.now() / 1000); let start = Math.floor(fromMs / 1000); const m = new Map();
  while (start < now) {
    const j = await getJson(`${CFG.signal.endpoint}?step=14400&limit=1000&start=${start}`);
    if (!j || !j.data || !j.data.ohlc) throw new Error('біржа сигналу не віддала бари');
    const o = j.data.ohlc; if (!o.length) break; let last = start;
    for (const b of o) { const t = +b.timestamp; if (t + 14400 <= now) m.set(t, [t * 1000, +b.open, +b.high, +b.low, +b.close]); if (t > last) last = t; }
    if (last + 14400 <= start) break; start = last + 14400; await sleep(250);
  }
  const all = [...m.values()].sort((a, b) => a[0] - b[0]);
  for (const b of all) if (!(b[3] > 0 && b[3] <= b[1] && b[3] <= b[4] && b[2] >= b[1] && b[2] >= b[4])) throw new Error('дивний бар у даних: ' + new Date(b[0]).toISOString());
  return { ms: all.map((b) => b[0]), time: all.map((b) => new Date(b[0]).toISOString().slice(0, 16) + 'Z'), open: all.map((b) => b[1]), high: all.map((b) => b[2]), low: all.map((b) => b[3]), close: all.map((b) => b[4]) };
}
// thirds[t] = number of the three rules in market, decided at the close of bar t (same construction as the backtest)
function decide(H) {
  const N = H.ms.length, days = [], dayOf = new Array(N);
  for (let i = 0; i < N; i++) { const d = H.time[i].slice(0, 10); if (!days.length || days[days.length - 1].d !== d) days.push({ d, high: H.high[i], low: H.low[i], close: H.close[i] }); const x = days[days.length - 1]; x.high = Math.max(x.high, H.high[i]); x.low = Math.min(x.low, H.low[i]); x.close = H.close[i]; dayOf[i] = days.length - 1; }
  const dPos = E.donchian({ high: days.map((x) => x.high), low: days.map((x) => x.low), close: days.map((x) => x.close) }, 20, 10);
  const c1 = H.time.map((t, i) => { const k = t.slice(11, 16) === '20:00' ? dayOf[i] : dayOf[i] - 1; return k >= 0 ? dPos[k] : 0; });
  const c2 = E.supertrend(H, 10, 3), c3 = E.donchian(H, 55, 20);
  return { c1, c2, c3, thirds: c1.map((_, i) => c1[i] + c2[i] + c3[i]) };
}
const stepName = (from, to) => (to > from ? (from === 0 ? 'buy' : 'add') : (to === 0 ? 'exit' : 'reduce'));

// ---------- exchange: Bybit v5, spot ----------
function keys() {
  const k = readJson(path.join(DIR, 'keys.local.json'), {});
  const p = MODE === 'live' ? 'live' : 'testnet';
  const key = (k[p] && k[p].key) || process.env[`CSI_BYBIT_${p.toUpperCase()}_KEY`], secret = (k[p] && k[p].secret) || process.env[`CSI_BYBIT_${p.toUpperCase()}_SECRET`];
  if (!key || !secret) fail(`Немає ключів для режиму ${MODE}. Впишіть їх самі у файл keys.local.json (зразок: keys.example.json).`);
  return { key, secret };
}
const BASE = () => (MODE === 'live' ? 'https://api.bybit.com' : 'https://api-testnet.bybit.com');
let timeOffset = null;
async function bybit(method, p, params, signed) {
  let url = BASE() + p, body, payload = '';
  if (method === 'GET') { payload = new URLSearchParams(params || {}).toString(); if (payload) url += '?' + payload; } else { body = JSON.stringify(params || {}); payload = body; }
  const headers = { 'Content-Type': 'application/json' };
  if (signed) {
    if (timeOffset === null) { const t = await getJson(BASE() + '/v5/market/time'); timeOffset = +t.time - Date.now(); }
    const { key, secret } = keys(); const ts = String(Date.now() + timeOffset), recv = '10000';
    headers['X-BAPI-API-KEY'] = key; headers['X-BAPI-TIMESTAMP'] = ts; headers['X-BAPI-RECV-WINDOW'] = recv;
    headers['X-BAPI-SIGN'] = crypto.createHmac('sha256', secret).update(ts + key + recv + payload).digest('hex');
  }
  const j = await getJson(url, { method, headers, body });
  if (j.retCode !== 0) throw new Error(`Bybit відмовив (${j.retCode}): ${j.retMsg}`);
  return j.result;
}
const X = CFG.exchange;
async function exPrice() { const r = await bybit('GET', '/v5/market/tickers', { category: X.category, symbol: X.symbol }); return +r.list[0].lastPrice; }
async function exRules() { const r = await bybit('GET', '/v5/market/instruments-info', { category: X.category, symbol: X.symbol }); const f = r.list[0].lotSizeFilter; return { baseStep: +f.basePrecision, minQty: +f.minOrderQty, minAmt: +f.minOrderAmt, base: r.list[0].baseCoin, quote: r.list[0].quoteCoin }; }
async function exWallet(rules) { const r = await bybit('GET', '/v5/account/wallet-balance', { accountType: 'UNIFIED' }, true); const coins = (r.list[0] && r.list[0].coin) || []; const get = (c) => { const x = coins.find((y) => y.coin === c); return x ? +x.walletBalance - +(x.locked || 0) : 0; }; return { quote: get(rules.quote), base: get(rules.base) }; }
const floorTo = (v, step) => Math.floor(v / step + 1e-9) * step;
// sends one market order and returns what was really filled; the link id makes a repeated call safe
async function exOrder(side, amount, linkId, rules) {
  const params = { category: X.category, symbol: X.symbol, side, orderType: 'Market', orderLinkId: linkId };
  if (side === 'Buy') { params.qty = amount.toFixed(2); params.marketUnit = 'quoteCoin'; } else { params.qty = floorTo(amount, rules.baseStep).toFixed(6); params.marketUnit = 'baseCoin'; }
  await bybit('POST', '/v5/order/create', params, true);
  return exFills(linkId, rules);
}
async function exFills(linkId, rules) {
  for (let a = 0; a < 10; a++) {
    await sleep(1500);
    const r = await bybit('GET', '/v5/execution/list', { category: X.category, symbol: X.symbol, orderLinkId: linkId }, true);
    if (r.list && r.list.length) {
      let qty = 0, val = 0, feeBase = 0, feeQuote = 0; let side = r.list[0].side;
      for (const e of r.list) { qty += +e.execQty; val += +e.execValue; const fc = e.feeCurrency || (e.side === 'Buy' ? rules.base : rules.quote); if (fc === rules.base) feeBase += +e.execFee; else feeQuote += +e.execFee; }
      return { side, qty, val, feeBase, feeQuote, price: val / qty };
    }
  }
  return null;
}
async function exFindOrder(linkId) { const r = await bybit('GET', '/v5/order/history', { category: X.category, symbol: X.symbol, orderLinkId: linkId }, true); return r.list && r.list.length ? r.list[0] : null; }

// ---------- information only: the whale watcher (../whales/watch_state.json); it never changes a trade ----------
function whaleInfo() {
  let s; try { s = JSON.parse(fs.readFileSync(path.join(DIR, '..', 'whales', 'watch_state.json'), 'utf8')); } catch (e) { return ['## Великі гаманці (лише інформація)', '', '- Звіту ще немає.', '']; }
  const usd = (x) => (Math.abs(x) >= 1e6 ? (x / 1e6).toFixed(2) + ' млн $' : Math.round(x / 1e3) + ' тис. $');
  const L = ['## Великі гаманці (лише інформація, не сигнал)', '', `- Звіт від ${String(s.generated_at || '').replace('T', ' ').slice(0, 16)} UTC за останні ${s.window_hours} год. Бот на нього не торгує.`];
  const acc = s.accumulation || [], bl = s.exchange_listed_bought || s.binance_listed_bought || [];
  L.push(acc.length ? `- Набирають кілька організацій: ${acc.slice(0, 5).map((t) => `${t.symbol} (${usd(t.total_net_usd || 0)})`).join(', ')}.` : '- Токенів, які набирають кілька організацій одночасно, немає.');
  L.push(bl.length ? `- Отримали і торгуються на біржах: ${bl.slice(0, 5).map((t) => `${t.symbol} (${(t.exchanges || ['Binance']).join(', ')})`).join('; ')}.` : '- Покупок фондами монет, що торгуються на Binance, Bybit, OKX чи Coinbase, за добу немає.');
  L.push('- Докладно: ../whales/WATCH_UA.md.');
  // hourly whale alerts (../whales/alerts_last.json): only shown, never used for a trade
  const al = readJson(path.join(DIR, '..', 'whales', 'alerts_last.json'), null);
  if (!al) L.push('- Сповіщень про незвичні рухи ще немає (програма alerts.js ще не запускалась).');
  else {
    const day = (al.alerts || []).filter((a) => Date.now() - Date.parse(a.at) <= 24 * 3600 * 1000);
    // silence must not read as "nothing unusual" when the hourly check is not running or could not read any chain
    const lc = al.last_check || null; const ageH = lc ? (Date.now() - Date.parse(lc.at)) / 3600000 : Infinity;
    const anyOk = lc && lc.chains ? Object.values(lc.chains).some((c) => c && c.ok) : false;
    if (!(ageH <= 3)) L.push(`- УВАГА: сповіщення не перевірялись ${Number.isFinite(ageH) ? Math.floor(ageH) : '?'} год (перевірте завдання «CSI Whale Alerts»). Тиша тут не означає, що нічого незвичного не було.`);
    else if (!anyOk) L.push(`- УВАГА: остання перевірка сповіщень (${String(lc.at).replace('T', ' ').slice(0, 16)} UTC) не змогла прочитати жодну мережу (немає інтернету або сервери не відповідають). Тиша тут не означає, що нічого незвичного не було.`);
    else L.push(`- Сповіщення про незвичні рухи за добу: ${day.length} (остання перевірка ${String(lc.at).replace('T', ' ').slice(0, 16)} UTC). Це інформація, не сигнал; бот на них не торгує.`);
    if (!(ageH <= 3) || !anyOk) L.push(`- Сповіщень за добу у списку: ${day.length}. Це інформація, не сигнал; бот на них не торгує.`);
    for (const a of day.slice(0, 5)) L.push(`  - ${String(a.at).replace('T', ' ').slice(0, 16)} UTC, ${a.type}: ${a.text}`);
    L.push('- Усі сповіщення: ../whales/ALERTS_UA.md.');
  }
  L.push('');
  return L;
}

// ---------- state and status ----------
function loadState() { return readJson(stateFile(MODE), { mode: MODE, created_utc: stamp(), usdt: CFG.capital_usdt, btc: 0, start_capital: CFG.capital_usdt, target_done: 0, decision: null, pending: null, trades: 0, fees_usdt: 0, missed_bars: 0, last_action: null, last_price: null, peak_equity: CFG.capital_usdt, max_drawdown_pct: 0 }); }
function mark(st, price) { const eq = st.usdt + st.btc * price; st.last_price = price; if (eq > st.peak_equity) st.peak_equity = eq; const dd = (eq / st.peak_equity - 1) * 100; if (dd < st.max_drawdown_pct) st.max_drawdown_pct = +dd.toFixed(2); return eq; }
function writeStatus(st, note) {
  const price = st.last_price, eq = price ? st.usdt + st.btc * price : st.usdt, expo = eq > 0 && price ? (st.btc * price / eq) * 100 : 0, d = st.decision;
  const modeUa = { paper: 'ПАПЕРОВИЙ (без біржі й без грошей)', testnet: 'ТЕСТОВА МЕРЕЖА Bybit (несправжні гроші)', live: 'СПРАВЖНІ ГРОШІ, Bybit' }[MODE];
  const io = (v) => (v ? 'у ринку' : 'поза ринком');
  const md = ['# CSI Бот: поточний стан', '', `- Режим: **${modeUa}**.`, `- Оновлено: ${stamp().replace('T', ' ').replace('Z', ' UTC')}.`,
    d ? `- Останній закритий бар 4 годин: ${d.bar.replace('T', ' ').replace('Z', ' UTC')}.` : '- Правило ще не пораховано.', '',
    '## Що каже правило «CSI Сигнал»', '', d ? `- Позиція за правилом: **${Math.round(d.thirds * 100 / 3)}%**.` : '- —', d ? `- Donchian 20/10 на 1 дні: ${io(d.c1)}. Supertrend 10/3 на 4 годинах: ${io(d.c2)}. Donchian 55/20 на 4 годинах: ${io(d.c3)}.` : null, '',
    '## Що має бот', '', `- USDT: ${st.usdt.toFixed(2)}. BTC: ${st.btc.toFixed(6)}${price ? ` (за ціною ${price})` : ''}.`, `- Разом: ${eq.toFixed(2)} USDT; старт ${st.start_capital.toFixed(2)}; зміна ${((eq / st.start_capital - 1) * 100).toFixed(2)}%; найбільше падіння від вершини ${st.max_drawdown_pct.toFixed(2)}%.`, `- Частка в BTC зараз: ${expo.toFixed(0)}%. Виконана позиція за правилом: ${Math.round(st.target_done * 100 / 3)}%.`, `- Угод: ${st.trades}. Комісій: ${st.fees_usdt.toFixed(2)} USDT. Пропущено барів (комп'ютер був вимкнений): ${st.missed_bars}.`,
    st.last_action ? `- Остання дія: ${st.last_action}.` : '- Остання дія: ще не було.', st.pending ? `- УВАГА: є незавершена заявка ${st.pending.linkId}; бот розбереться з нею на наступному проході.` : null, note ? `- ${note}` : null, '',
    ...whaleInfo(),
    '## Нагадування', '', '- Бот виконує правило механічно. Він не знає новин і не прогнозує ціну. Прибутку ніхто не обіцяє.', '- Зупинити: створіть у цій теці порожній файл з назвою STOP. Продовжити: видаліть його.', '- Журнал: bot.log. Усі дії: ledger.' + MODE + '.jsonl.', ''].filter((l) => l !== null);
  fs.writeFileSync(path.join(DIR, 'STATUS_UA.md'), md.join('\n'));
}

// ---------- one pass ----------
async function pass() {
  if (!['paper', 'testnet', 'live'].includes(MODE)) fail('Невідомий режим у config.json: ' + MODE);
  const st = loadState();
  if (fs.existsSync(path.join(DIR, 'STOP'))) { log('Є файл STOP: нічого не роблю.'); writeStatus(st, 'Бот зупинено файлом STOP.'); return; }
  if (MODE === 'live') {
    if (CFG.i_understand_real_money !== true) fail('Режим live не дозволено: у config.json немає "i_understand_real_money": true. Це вмикає лише власник.');
    if (!readJson(stateFile('testnet'), {}).selftest_ok) fail('Режим live не дозволено: спершу має пройти перевірка на тестовій мережі (node csi_bot.js selftest).');
  }
  // 1. a new closed bar? (no network call otherwise)
  const lastClosed = Math.floor(Date.now() / H4) * H4 - H4, lastIso = new Date(lastClosed).toISOString().slice(0, 16) + 'Z';
  if (!st.decision || st.decision.bar !== lastIso) {
    const H = await signalBars(lastClosed - 760 * 864e5), L = H.ms.length - 1;
    if (H.ms[L] !== lastClosed) { log(`Бар ${lastIso} ще не опубліковано біржею сигналу; спробую на наступному проході.`); return; }
    const D = decide(H);
    if (st.decision) { const gap = Math.round((lastClosed - Date.parse(st.decision.bar.replace('Z', ':00Z'))) / H4) - 1; if (gap > 0) { st.missed_bars += gap; log(`Пропущено барів: ${gap}.`); } }
    st.decision = { bar: lastIso, thirds: D.thirds[L], c1: D.c1[L], c2: D.c2[L], c3: D.c3[L], close: H.close[L] };
    log(`Новий бар ${lastIso}: правило каже ${st.decision.thirds}/3 (D1 ${D.c1[L]}, ST ${D.c2[L]}, D4 ${D.c3[L]}).`);
    writeJson(stateFile(MODE), st);
  }
  // 2. an order left unfinished by an interrupted pass
  let rules = null;
  if (MODE !== 'paper') rules = await exRules();
  if (st.pending && MODE !== 'paper') {
    const f = await exFills(st.pending.linkId, rules);
    if (f) { applyFill(st, f, st.pending, 'відновлено після збою'); }
    else { const o = await exFindOrder(st.pending.linkId); if (o) { log(`Заявка ${st.pending.linkId} є на біржі зі станом ${o.orderStatus}, але без виконань; чекаю.`); if (Date.now() - st.pending.at > 10 * 60 * 1000 && ['Cancelled', 'Rejected', 'Deactivated'].includes(o.orderStatus)) st.pending = null; } else if (Date.now() - st.pending.at > 2 * 60 * 1000) { log(`Заявки ${st.pending.linkId} на біржі немає; вважаю її невідправленою.`); st.pending = null; } }
    writeJson(stateFile(MODE), st);
    if (st.pending) { writeStatus(st); return; }
  }
  // 3. move the position when the rule's position differs from the executed one
  const want = st.decision.thirds;
  const price = MODE === 'paper' ? +(await getJson(CFG.signal.ticker)).last : await exPrice();
  const eq = mark(st, price);
  if (want !== st.target_done) {
    const step = stepName(st.target_done, want), targetVal = (want / 3) * eq, delta = targetVal - st.btc * price;
    const side = delta > 0 ? 'Buy' : 'Sell';
    let amountUsdt = Math.min(Math.abs(delta), side === 'Buy' ? st.usdt : st.btc * price);
    if (want === 0) amountUsdt = st.btc * price;
    const meta = { step, from: st.target_done, to: want, bar: st.decision.bar };
    if (amountUsdt < CFG.min_trade_usdt) { st.last_action = `${STEP_UA[step]} до ${Math.round(want * 100 / 3)}%: сума ${amountUsdt.toFixed(2)} USDT менша за мінімальну, угоди не було (${stamp()})`; st.target_done = want; log(st.last_action); }
    else if (MODE === 'paper') {
      const fee = amountUsdt * CFG.paper_cost, qty = amountUsdt / price;
      applyFill(st, side === 'Buy' ? { side, qty: (amountUsdt - fee) / price, val: amountUsdt - fee, feeBase: 0, feeQuote: fee, price } : { side, qty: want === 0 ? st.btc : qty, val: amountUsdt, feeBase: 0, feeQuote: fee, price }, meta, 'папір');
    } else {
      if (amountUsdt > CFG.max_order_usdt) fail(`Потрібна заявка на ${amountUsdt.toFixed(2)} USDT більша за дозволену max_order_usdt = ${CFG.max_order_usdt}. Нічого не відправлено.`);
      const w = await exWallet(rules);
      if (side === 'Buy' && w.quote < amountUsdt) fail(`На рахунку біржі ${w.quote.toFixed(2)} ${rules.quote}, а боту треба ${amountUsdt.toFixed(2)}. Нічого не відправлено.`);
      if (side === 'Sell' && w.base < amountUsdt / price * 0.999) fail(`На рахунку біржі ${w.base} ${rules.base}, а бот має продати ${(amountUsdt / price).toFixed(6)}. Нічого не відправлено.`);
      const linkId = `csi-${st.decision.bar.replace(/[^0-9]/g, '')}-${st.target_done}${want}-${Date.now().toString(36)}`;
      st.pending = { linkId, at: Date.now(), ...meta }; writeJson(stateFile(MODE), st); // saved BEFORE sending
      const amount = side === 'Buy' ? amountUsdt : (want === 0 ? Math.min(st.btc, w.base) : amountUsdt / price);
      const f = await exOrder(side, amount, linkId, rules);
      if (!f) { log(`Заявку ${linkId} відправлено, але виконань ще не видно; перевірю на наступному проході.`); writeStatus(st); return; }
      applyFill(st, f, st.pending, 'біржа');
    }
  }
  mark(st, price); writeJson(stateFile(MODE), st); writeStatus(st);
}
function applyFill(st, f, meta, how) {
  if (f.side === 'Buy') { st.usdt -= f.val + f.feeQuote; st.btc += f.qty - f.feeBase; } else { st.btc -= f.qty; st.usdt += f.val - f.feeQuote; }
  if (Math.abs(st.btc) < 1e-9) st.btc = 0; if (Math.abs(st.usdt) < 1e-9) st.usdt = 0;
  const feeUsdt = f.feeQuote + f.feeBase * f.price; st.fees_usdt += feeUsdt; st.trades++; st.target_done = meta.to; st.pending = null;
  st.last_action = `${STEP_UA[meta.step]} до ${Math.round(meta.to * 100 / 3)}%: ${f.side === 'Buy' ? 'куплено' : 'продано'} ${f.qty.toFixed(6)} BTC по ${f.price.toFixed(1)} (${stamp().replace('T', ' ').replace('Z', ' UTC')})`;
  fs.appendFileSync(ledgerFile(MODE), JSON.stringify({ at_utc: stamp(), mode: MODE, how, bar: meta.bar, step: meta.step, from_thirds: meta.from, to_thirds: meta.to, side: f.side, qty_btc: +f.qty.toFixed(8), price: +f.price.toFixed(2), value_usdt: +f.val.toFixed(2), fee_usdt: +feeUsdt.toFixed(4), usdt_after: +st.usdt.toFixed(2), btc_after: +st.btc.toFixed(8) }) + '\n');
  log(st.last_action);
}

// ---------- replay: the same decisions and the same "trade only when the rule's position changes" on history ----------
async function replay(startIso) {
  const start = Date.parse(startIso); const csv = process.argv[4];
  const H = csv ? E.loadCsv(csv, 1 / 6, false) : await signalBars(start - 760 * 864e5); const D = decide(H); const N = H.ms.length;
  let usdt = 10000, btc = 0, done = 0, trades = 0, peak = 10000, mdd = 0, first = null, last = null;
  for (let t = 0; t + 1 < N; t++) {
    if (H.ms[t] < start) continue; if (first === null) first = t; last = t;
    const px = H.open[t + 1], want = D.thirds[t];
    if (want !== done) { const eq = usdt + btc * px, delta = (want / 3) * eq - btc * px; if (want === 0) { usdt += btc * px * (1 - CFG.paper_cost); btc = 0; } else if (delta > 0) { const a = Math.min(delta, usdt); usdt -= a; btc += a * (1 - CFG.paper_cost) / px; } else { const a = -delta; btc -= a / px; usdt += a * (1 - CFG.paper_cost); } done = want; trades++; }
    const eq = usdt + btc * px; if (eq > peak) peak = eq; const dd = eq / peak - 1; if (dd < mdd) mdd = dd;
  }
  const eq = usdt + btc * H.close[N - 1], yrs = (H.ms[last] - H.ms[first]) / (365.25 * 864e5);
  console.log(JSON.stringify({ from: H.time[first], to: H.time[last], total_pct: +((eq / 10000 - 1) * 100).toFixed(1), cagr_pct: +((Math.pow(eq / 10000, 1 / yrs) - 1) * 100).toFixed(1), maxdd_pct: +(mdd * 100).toFixed(1), trades, trades_per_year: +(trades / yrs).toFixed(1), now_thirds: D.thirds[N - 1] }));
}

// ---------- testnet self-test: a small round trip that proves keys, signing, orders and fills work ----------
async function selftest() {
  if (MODE !== 'testnet') fail('Самоперевірка працює лише в режимі testnet.');
  const rules = await exRules(), w0 = await exWallet(rules), amount = Math.max(20, rules.minAmt * 2);
  if (w0.quote < amount) fail(`На тестовому рахунку ${w0.quote.toFixed(2)} ${rules.quote}; для перевірки треба щонайменше ${amount}.`);
  const id = 'csi-self-' + Date.now().toString(36);
  const b = await exOrder('Buy', amount, id + 'b', rules); if (!b) fail('Купівлю відправлено, але виконань не видно.');
  const s = await exOrder('Sell', b.qty - b.feeBase, id + 's', rules); if (!s) fail('Продаж відправлено, але виконань не видно.');
  const st = loadState(); st.selftest_ok = true; st.selftest_at = stamp(); st.selftest = { bought_btc: b.qty, buy_price: b.price, sold_btc: s.qty, sell_price: s.price }; writeJson(stateFile('testnet'), st);
  log(`Самоперевірка пройдена: куплено ${b.qty} BTC по ${b.price.toFixed(1)}, продано ${s.qty} по ${s.price.toFixed(1)}.`);
  console.log('Самоперевірка пройдена.');
}

(async () => {
  if (CMD === 'replay') return replay(process.argv[3] || '2016-01-01T00:00:00Z');
  if (CMD === 'selftest') return selftest();
  if (CMD === 'status') { const st = loadState(); writeStatus(st); console.log(JSON.stringify(st, null, 1)); return; }
  await pass();
})().catch((e) => { log('ПОМИЛКА: ' + String(e.message || e)); console.error(String(e.message || e)); process.exit(1); });
