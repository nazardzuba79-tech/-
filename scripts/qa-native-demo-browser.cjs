/** Original /futures owner flow. Disposable fixture server ONLY; never production QA.
 * Trade actions use the normal form/tables and the actual NativeDemoService.
 * Layout fixtures are explicitly synthetic and only intercept this local server.
 * A failed product invariant stays red; no legacy UI is restored or mocked in.
 */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { reviewHistoryPage } = require('./native-demo-review-repository.cjs');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const BigNumber = require('bignumber.js');
const root = path.resolve(__dirname, '..'), front = path.join(root, 'frontend');
const pnlOnly = process.env.NATIVE_QA_PNL_ONLY === '1';
const largeOnly = pnlOnly || process.env.NATIVE_QA_LARGE_ONLY === '1';
const out = process.env.NATIVE_CARD_QA_OUTPUT || path.join(root, 'docs/qa/native-demo', pnlOnly ? 'pnl-roi' : largeOnly ? 'large-numbers' : '');
fs.mkdirSync(out, { recursive: true });
const port = process.env.NATIVE_QA_PORT || '4178';
const origin = `http://127.0.0.1:${port}`;
const report = { fixtureOnly: true, productionVerified: false, scope: largeOnly ? 'original terminal / synthetic layout values' : 'original terminal / isolated native engine', checks: [], errors: [] };
let browser, server, activePage, shim;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const rows = page => page.locator('.futures-positions-table tbody tr');
const qty = page => page.locator('.fo-qtyInputRow input');
const price = page => page.locator('.fo-priceInputRow input');
const button = (page, side) => page.locator(`.fo-submitPair .${side === 'LONG' ? 'buy' : 'sell'}`);
// A row's side is its `data-side` (the reference's contract cell no longer spells «Long»/«Short»; the colour and the bar carry it).
const positionRow = (page, side) => page.locator(`.futures-positions-table tbody tr[data-side=${side}]`);
function realAccountRequest(request) {
  const p = new URL(request.url()).pathname;
  return p.startsWith('/api/v1/futures/') &&
    (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) || /^\/api\/v1\/futures\/(balances|positions|orders|trades|fills|account|funding-history|transfers)(?:\/|$)/.test(p));
}
async function check(name, fn) {
  try { const evidence = await fn(); report.checks.push({ name, passed: true, ...(evidence === undefined ? {} : { evidence }) }); return true; }
  catch (error) {
    report.checks.push({ name, passed: false, error: String(error.stack || error) });
    console.error(`[FAIL] ${name}: ${error.message}`);
    if (activePage && !activePage.isClosed()) await activePage.screenshot({ path: path.join(out, `${name.replace(/[^a-z0-9-]/gi, '-')}-failed.png`), fullPage: true }).catch(() => {});
    return false;
  }
}
async function startServer() {
  server = spawn(process.execPath, ['scripts/serve-native-demo-review.cjs'], { cwd: root, env: { ...process.env, PORT: port, NATIVE_PREVIEW_FIXTURE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  const log = fs.createWriteStream(path.join(out, 'server.log'), { flags: 'a' });
  server.stdout.pipe(log, { end: false }); server.stderr.pipe(log, { end: false });
  server.once('exit', () => log.end());
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error(`Fixture server exited: ${server.exitCode}`);
    try { const r = await fetch(origin + '/health'); const h = await r.json(); if (r.ok && h.fixtureMarket === true && h.kind === 'isolated-native-demo-preview') return; } catch {}
    await delay(500);
  }
  throw Error('Local isolated fixture server did not become healthy');
}
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const child = server;
  await new Promise(resolve => { const timer = setTimeout(() => child.kill('SIGKILL'), 5000); child.once('exit', () => { clearTimeout(timer); resolve(); }); child.kill('SIGTERM'); });
}
async function api(context, token, endpoint, body) {
  const options = { headers: { Authorization: 'Bearer ' + token }, ...(body === undefined ? {} : { data: body }) };
  const r = await context.request[body === undefined ? 'get' : 'post'](origin + '/api/v1/private-trading/native/' + endpoint, options);
  const data = await r.json(); assert(r.ok(), `${endpoint}: ${r.status()} ${JSON.stringify(data)}`); return data;
}
async function session(width, configure) {
  const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 }, acceptDownloads: true, locale: 'ru-RU', timezoneId: 'UTC' });
  // Provision a disposable, pre-existing owner fixture, not a second product account.
  // This deliberately does NOT claim to test production login or first-run initialization.
  const html = await (await context.request.get(origin + '/futures')).text();
  const match = /localStorage\.setItem\("exchange_token",("[a-f0-9]{48}")\)/.exec(html);
  assert(match, 'Isolated preview did not provide its fixture session');
  const token = JSON.parse(match[1]);
  let initial = await api(context, token, 'state');
  if (!initial.initialized) initial = await api(context, token, 'initialize', { acceptedModel: initial.model.version, idempotencyKey: 'qa-initialize-existing-fixture' });
  assert(initial.initialized && initial.account, 'Fixture initialization was not confirmed');
  await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  await context.routeWebSocket('**/*', socket => socket.close());
  const realRequests = [], drafts = [];
  const page = await context.newPage(); activePage = page; page.setDefaultTimeout(25000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  page.on('request', request => {
    if (realAccountRequest(request)) realRequests.push({ method: request.method(), path: new URL(request.url()).pathname });
    if (request.url().endsWith('/native/commands') && request.method() === 'POST') drafts.push(request.postDataJSON());
  });
  const s = { context, page, token, initial, realRequests, drafts };
  if (configure) await configure(s);
  // owner, 2026-10-04: phone opens on Trade — bring the chart forward first, where the phone used to open.
  if (width <= 900) { await page.goto(origin + '/futures'); await page.locator('#mobile-futures-chart').click(); await page.locator('.chart-surface').waitFor(); return s; }
  await page.goto(origin + '/futures'); await page.locator('.chart-surface').waitFor();
  return s;
}
// Follow the actual mobile workspace, without altering the engine assertions.
async function workspace(page, name) {
  const tab = page.locator(`#mobile-futures-${name}`);
  if (await tab.isVisible() && await tab.getAttribute('aria-selected') !== 'true') await tab.click();
}
async function accountTab(page, name) {
  await workspace(page, 'positions');
  await page.locator(`#futures-tab-${name}`).click();
}
async function ready(s) {
  // The permanent "Торговля с графика" strip is gone; the chart surface is
  // what tells us the terminal has composed. A blank order is deliberately
  // NOT actionable now, so readiness is the authoritative account plus the
  // auto-seeded LIMIT price — not an enabled submit button with no size.
  // owner, 2026-10-04: phone opens on Trade — there the composed terminal is the trade workspace.
  if (s.page.viewportSize().width <= 900) { await workspace(s.page, 'trade'); await s.page.locator('#mobile-futures-panel-trade').waitFor(); } else
  await s.page.locator('.chart-surface').waitFor();
  await s.page.waitForFunction(() => {
    const balance = document.querySelector('.futures-account-balance .mono')?.textContent?.trim();
    const limit = document.querySelector('.fo-priceInputRow input');
    return Boolean(balance && !balance.includes('—') && limit && Number(limit.value) > 0);
  });
  await workspace(s.page, 'trade');
}

/** Open the chart tool menu the way a trader does: a double click ON the chart. */
async function openChartMenu(p) {
  await workspace(p, 'chart');
  // Scroll first: at 390px the chart sits below the fold, and a viewport
  // coordinate taken from an off-screen box lands somewhere else entirely.
  await p.locator('.chart-surface').scrollIntoViewIfNeeded();
  const menu = p.locator('.chart-tools-menu');
  // A few points across the chart body. The menu deliberately does not open
  // from a control inside the chart (the drawing rail, the interval tabs),
  // and at 390px those occupy a much larger share of the width — so try
  // more than one spot rather than assume where the bare canvas is.
  for (const [fx, fy] of [[0.55, 0.55], [0.72, 0.45], [0.62, 0.72], [0.8, 0.6]]) {
    const box = await p.locator('.chart-surface').boundingBox();
    await p.mouse.dblclick(box.x + box.width * fx, box.y + box.height * fy);
    try { await menu.waitFor({ timeout: 3000 }); return; } catch {}
  }
  await menu.waitFor();
}
/** The switch alone. Closing is Esc in BOTH directions: the menu's primary
 *  action is "pick an entry on the chart", which also ARMS the picker, so
 *  using it to dismiss the menu armed a tool this caller never asked for —
 *  and left the next gesture racing that tool's own first click. */
async function setChartTools(p, on) {
  await openChartMenu(p);
  const input = p.locator('.chart-tools-menu .chart-tools-switch input');
  if (on) await input.check(); else await input.uncheck();
  await p.keyboard.press('Escape');
  await p.locator('.chart-tools-menu').waitFor({ state: 'detached' });
}
/** Turn the tools on AND arm the entry picker, the way the menu's primary
 *  action does — which is what a trader presses to choose a bar. */
async function armChartPicker(p) {
  await openChartMenu(p);
  await p.locator('.chart-tools-menu .chart-tools-switch input').check();
  await p.locator('.chart-tools-action').click();
  await p.locator('.chart-tools-menu').waitFor({ state: 'detached' });
  await p.locator('.chart-surface[data-chart-picking]').waitFor();
}
async function family(page, type) {
  await workspace(page, 'trade');
  // owner, 2026-10-04: order type is one select on a phone — the same family, by the same position as its tab.
  const select = page.locator('.fo-panel .order-family-select select');
  if (page.viewportSize().width <= 900) await select.selectOption(await select.locator('option').nth(type === 'MARKET' ? 1 : 0).getAttribute('value')); else
  await page.locator('.fo-panel .order-family-tabs [role=tab]').nth(type === 'MARKET' ? 1 : 0).click();
  await page.locator(type === 'MARKET' ? '.fo-markPrice' : '.fo-priceInputRow input').waitFor();
}
async function command(s, kind, action) {
  const waiting = s.page.waitForResponse(r => r.url().endsWith('/native/commands') && r.request().method() === 'POST' && r.request().postDataJSON()?.kind === kind);
  await action(); const response = await waiting; const state = await response.json();
  assert(response.ok(), `${kind}: ${response.status()} ${JSON.stringify(state)}`);
  assert(state.initialized && state.account, `${kind} did not return an authoritative account`);
  // A successful order intentionally clears Quantity, which disables the
  // next submit until the trader sizes it. Yield one UI turn instead of
  // treating an empty-but-enabled button as the definition of readiness.
  await s.page.waitForTimeout(80);
  return { state, draft: response.request().postDataJSON() };
}
async function open(s, side, quantity) {
  await family(s.page, 'MARKET'); await qty(s.page).fill(quantity);
  await button(s.page, side).waitFor({ state: 'visible' });
  await s.page.waitForFunction(side => {
    const b = document.querySelector(`.fo-submitPair .${side === 'LONG' ? 'buy' : 'sell'}`);
    return b && !b.disabled;
  }, side);
  const result = await command(s, 'OPEN', () => button(s.page, side).click());
  assert.equal(result.draft.side, side); assert.equal(result.draft.quantity, quantity); assert.equal(result.draft.type, 'MARKET'); return result.state;
}
async function geometry(page) {
  await workspace(page, 'trade');
  const g = await page.evaluate(() => {
    const rect = e => { const r = e.getBoundingClientRect(); return { width: r.width, height: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
    const p = document.querySelector('.fo-priceField'), q = document.querySelector('.fo-qtyInputRow').closest('.fo-field');
    return { price: rect(p), quantity: rect(q), long: rect(document.querySelector('.fo-submitPair .buy')), short: rect(document.querySelector('.fo-submitPair .sell')), trailing: [p, q].map(e => ({ outer: rect(e), inner: rect(e.querySelector('.fo-fieldTrailing')) })) };
  });
  for (const k of ['width', 'height', 'left', 'right']) assert(Math.abs(g.price[k] - g.quantity[k]) <= 0.1, `Price/Quantity ${k} differs: ${g.price[k]} vs ${g.quantity[k]}`);
  assert(Math.abs(g.long.width - g.short.width) <= 0.1, 'Long/Short widths differ');
  for (const { outer, inner } of g.trailing) assert(inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom, 'Trailing unit/button is outside field');
  return g;
}
async function tableLayout(page, width) {
  await workspace(page, 'positions');
  const g = await page.evaluate(() => {
    const panel = document.querySelector('.futures-positions-panel'), scroller = document.querySelector('.futures-positions-scroll') || panel?.querySelector('table')?.parentElement;
    const cells = [...(panel?.querySelectorAll('tbody td') || [])];
    const clipped = cells.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText);
    // Two cells overlap only when both are in the flow. A cell pinned to
    // the panel's edge (`position:sticky` — the contract on the left, the
    // close controls on the right, as on the reference) COVERS the cells
    // that scroll under it; that is the design, not a collision. Two pinned
    // cells meeting each other, or two flow cells sharing pixels, still is.
    const pinned = e => getComputedStyle(e).position === 'sticky';
    const overlap = [...(panel?.querySelectorAll('tbody tr') || [])].flatMap(tr => [...tr.children].flatMap((e, i) => [...tr.children].slice(i + 1).flatMap(other => {
      if (pinned(e) !== pinned(other)) return [];
      const a = e.getBoundingClientRect(), b = other.getBoundingClientRect();
      return Math.min(a.right,b.right) > Math.max(a.left,b.left) + 1 && Math.min(a.bottom,b.bottom) > Math.max(a.top,b.top) + 1 ? [i] : [];
    })));
    const old = document.querySelectorAll('.native-demo-controls,.native-demo-panel,.native-mode-switch').length;
    return { mobileCards: getComputedStyle(panel?.querySelector('.futures-position-row') ?? panel).display === 'grid', pageWidth: document.documentElement.scrollWidth, viewport: innerWidth, clipped, overlap, old, headers: [...(panel?.querySelectorAll('th') || [])].map(e => e.innerText), text: panel?.innerText || '', scroll: scroller ? { client: scroller.clientWidth, full: scroller.scrollWidth, overflow: getComputedStyle(scroller).overflowX } : null };
  });
  assert(g.pageWidth <= g.viewport + 1, `Page horizontal overflow: ${g.pageWidth} > ${g.viewport}`);
  assert.equal(g.old, 0, 'Legacy terminal UI was rendered'); assert.deepEqual(g.clipped, [], 'Table cell clipping'); assert.deepEqual(g.overlap, [], 'Table cell overlap');
  assert(!/NaN|Infinity|\d[eE][+-]?\d/.test(g.text), 'Invalid/scientific financial value');
  assert(g.scroll, 'No internal table scroller');
  if (g.scroll.full > g.scroll.client + 1) assert(['auto', 'scroll'].includes(g.scroll.overflow), 'Wide table is not internally scrollable');
  if (width <= 900 && g.mobileCards) assert(g.scroll.full <= g.scroll.client + 1, 'Mobile position cards require horizontal scrolling');
  return g;
}
async function card(page, filename, width) {
  const dialog = page.locator('.private-card-dialog'); await dialog.locator('img').waitFor();
  const g = await dialog.evaluate(d => { const i = d.querySelector('img'), r = i.getBoundingClientRect(), b = d.getBoundingClientRect(); return { width: r.width, height: r.height, top: b.top, bottom: b.bottom, dialogHeight: b.height, vh: innerHeight, clipped: d.scrollHeight > d.clientHeight + 1, text: d.innerText, alt: i.alt, href: d.querySelector('a')?.getAttribute('href') || '' }; });
  assert(!g.clipped && g.top >= 0 && g.bottom <= g.vh && g.dialogHeight <= g.vh * .9, 'P&L modal is clipped/outside viewport');
  if (width >= 1024) assert(Math.abs(g.width - Math.min(420, (g.vh * .88 - 110) * 420 / 650)) < 2, `P&L width ${g.width}`);
  assert(Math.abs(g.height / g.width - 650 / 420) < .02, 'P&L portrait aspect ratio changed');
  assert(!/Симуляция|Simulation|Demo|Historical Test|Preview|fixture/i.test(g.text + g.alt), 'P&L leaks fixture/mode wording');
  assert(!g.href.includes('privateTrading=1'), 'P&L uses legacy URL');
  const download = page.waitForEvent('download'); await dialog.getByRole('button', { name: 'Сохранить PNG', exact: true }).click();
  const saved = await download; const file = path.join(out, filename); await saved.saveAs(file);
  const png = fs.readFileSync(file); assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.equal(png.readUInt32BE(16), 1260); assert.equal(png.readUInt32BE(20), 1950);
  assert(!/simulation|preview|demo/i.test(saved.suggestedFilename()), 'PNG filename leaks mode wording');
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click(); return { ...g, exported: '1260x1950' };
}
/**
 * Every amount is rendered with group separators and a non-breaking space
 * before its unit. Those are display, not arithmetic, so the comparisons
 * below run on the digits: `56,405,024.03\u00a0USDT` -> `56405024.03 USDT`.
 * The separators themselves are asserted separately, right after.
 *
 * One rule across the terminal (owner, 2026-09-22): a comma between
 * thousands, a dot before the decimals — the spelling the header and the
 * order book already used. The account card grouped with a space before.
 */
const plainAmount = (text) => (text || '').replace(/\u00a0/g, ' ').replace(/(?<=\d)[ ,](?=\d)/g, '').trim();
const grouped = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

/**
 * What the card should print for a margin ratio.
 *
 * Two decimals, except that a KNOWN non-zero usage too small for them reads
 * `<0.01%` — a position that exists is a different fact from no position at
 * all. A real zero is still `0.00%`.
 */
function expectedUsagePercent(part, equity) {
  const value = (Number(part) / Number(equity)) * 100;
  if (value > 0 && value < 0.005) return '<0.01%';
  return value.toFixed(2) + '%';
}

async function accountSummary(page, commandState, s) {
  await workspace(page, 'trade');
  // The command response is authoritative, but React applies the matching
  // execution context on its next render. Order-book presentation can add
  // another paint before that render on slower/mobile CI. Wait for the exact
  // returned equity instead of asserting against a one-render-old card.
  // This does NOT relax the financial assertion: a wrong/stuck value still
  // fails after the short UI-settle window.
  const shownBalance = () => page.evaluate(() => (document.querySelector('.futures-account-balance .fa-amount')?.textContent ?? '').replace(/,/g, '').trim());
  const shows = (expected, timeout) => page.waitForFunction((value) => {
    const text = document.querySelector('.futures-account-balance .fa-amount')?.textContent ?? '';
    return text.replace(/,/g, '').trim() === value;
  }, expected, { timeout }).then(() => true, () => false);
  let state = commandState;
  if (!(await shows(Number(state.account.equity).toFixed(2), 8000))) {
    // The open positions keep the terminal polling /native/live every 30 s,
    // and each poll revalues the account at the current mark. The review
    // fixture moves its price at every minute, so a poll landing after the
    // command can legitimately replace the command's equity. The card must
    // then show EXACTLY what the server reports now: read that state and
    // check every figure below against it. A wrong or stuck card still fails.
    const seen = [shownBalance().catch(() => '')];
    for (let attempt = 1; ; attempt += 1) {
      state = await api(s.context, s.token, 'live');
      if (await shows(Number(state.account.equity).toFixed(2), 35_000)) break;
      seen.push(await shownBalance().catch(() => ''));
      if (attempt === 3) throw new Error(`Margin Balance never matched the server: command ${Number(commandState.account.equity).toFixed(2)}, last /native/live ${Number(state.account.equity).toFixed(2)}, card showed ${JSON.stringify(await Promise.all(seen))}`);
    }
  }
  const g = await page.locator('.futures-account-summary').evaluate(e => ({
    balance: e.querySelector('.futures-account-balance .fa-value')?.textContent,
    available: e.querySelector('.futures-account-available .fa-value')?.textContent,
    im: e.querySelector('.futures-account-im .fa-value')?.textContent,
    mm: e.querySelector('.futures-account-mm .fa-value')?.textContent,
    // The bottom card no longer repeats the margin mode — the owner asked
    // for that duplicate row to go. The mode lives on the working switcher
    // at the top of the same panel, so that is where it is read from now.
    modeRowInCard: e.querySelector('.futures-account-mode') !== null,
    units: [...e.querySelectorAll('.futures-account-stat .fa-unit')].map(x => x.textContent),
  }));
  g.checkedAgainst = state === commandState ? 'command' : 'native/live';
  g.mode = await page.locator('.fo-mlTriggerText').innerText();
  assert(/(?:Cross|Кросс)/i.test(g.mode || ''), 'Owner margin mode is not Cross: ' + JSON.stringify(g));
  assert.equal(g.modeRowInCard, false, 'The duplicate margin-mode row is back in the account card');
  assert.equal(plainAmount(g.balance), Number(state.account.equity).toFixed(2) + ' USDT', 'Margin Balance differs from native equity');
  assert.equal(plainAmount(g.available), Number(state.account.available).toFixed(2) + ' USDT', 'Available Balance differs from native state');
  assert.deepEqual(
    [g.im.trim(), g.mm.trim()],
    [expectedUsagePercent(state.account.initialMargin, state.account.equity), expectedUsagePercent(state.account.maintenanceMargin, state.account.equity)],
    'IM/MM summary differs from authoritative native account',
  );
  // The unit is its own element AND separated from the digits by a real
  // character, so a copied balance never reads `10250.00USDT`.
  assert(g.units.length >= 2 && g.units.every(u => /^\u00a0/.test(u || '')), 'Currency is not separated from the amount: ' + JSON.stringify(g.units));
  // Group separators are present on any amount long enough to need them.
  const grouped = (g.balance || '').replace(/\u00a0USDT$/, '');
  if (grouped.replace(/[^\d]/g, '').length > 5) assert(/\d,\d{3}/.test(grouped), 'Large balance is not grouped: ' + grouped);
  assert(!/[KMB]\b|\u2026/.test(grouped), 'Balance was abbreviated or truncated: ' + grouped);
  return g;
}
async function normalFlow(width) {
  const s = await session(width), p = s.page;
  try {
    await ready(s); await family(p, 'LIMIT'); await check(`fields-limit-${width}`, () => geometry(p));
    // VOLTEX funding V2, as the header states it: the fixed rates by side every position settles at.
    await check(`voltex-funding-rates-${width}`, async () => {
      const cell = p.locator('.ticker-bar .futures-funding-values .value[data-funding-rates="voltex"]');
      await cell.waitFor({ state: 'attached' });
      const text = (await cell.textContent()).replace(/\s+/g, ' ').trim();
      assert(text.includes('\u22120.01%') && text.includes('+0.04%'), `Header funding is not LONG −0.01% / SHORT +0.04%: ${text}`);
      return { header: text };
    });
    await check(`quantity-to-usdt-calculator-${width}`, async () => {
      const seeded = Number(await price(p).inputValue());
      assert(Number.isFinite(seeded) && seeded > 0, `LIMIT price was not seeded from the live last price: ${seeded}`);
      await qty(p).fill('5');
      await p.waitForFunction(() => { const row = document.querySelector('.fo-infoRow'); return row && !row.textContent.includes('—'); });
      // Grouped to cents, as the ticket spells money (lib/formatNumber).
      const expected = (seeded * 5).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const valueText = await p.locator('.fo-infoRow').first().innerText();
      assert(valueText.includes(expected), `Position value did not follow quantity × price: ${valueText}, expected ${expected}`);
      assert(!(await button(p, 'LONG').isDisabled()), 'Valid priced quantity still left Long disabled');
      assert(!(await button(p, 'SHORT').isDisabled()), 'Valid priced quantity still left Short disabled');
      await qty(p).fill('');
      return { price: seeded, quantity: 5, positionValue: expected };
    });
    await accountTab(p, 'positions');
    let state = await open(s, 'LONG', '5'); const longId = state.positions.find(x => x.side === 'LONG')?.id; assert(longId);
    state = await open(s, 'SHORT', '3'); assert.equal(state.positions.length, 2);
    state = await open(s, 'LONG', '2'); assert.equal(state.positions.find(x => x.id === longId).quantity, '7');
    await workspace(p, 'positions');
    await rows(p).first().waitFor();
    await check(`positions-reachable-${width}`, async () => { assert(await p.locator('#futures-bottom-content').isVisible(), 'Positions workspace did not reveal the lower panel'); assert.equal(await rows(p).count(), 2); });
    await check(`fields-market-${width}`, () => geometry(p));
    await check(`account-summary-${width}`, () => accountSummary(p, state, s));
    await check(`position-table-${width}`, () => tableLayout(p, width));
    const limit = (Number(state.positions[0].markPrice) * 2).toFixed(1);
    await family(p, 'LIMIT'); await price(p).fill(limit); await qty(p).fill('1');
    state = (await command(s, 'OPEN', () => button(p, 'SHORT').click())).state; assert(state.orders.some(x => x.status === 'OPEN'));
    await accountTab(p, 'orders');
    state = (await command(s, 'CANCEL', () => p.locator('#futures-bottom-content').getByRole('button', { name: 'Отменить', exact: true }).click())).state;
    assert(!state.orders.some(x => ['OPEN', 'PARTIALLY_FILLED'].includes(x.status)));
    await accountTab(p, 'positions');
    const row = positionRow(p, 'LONG'); await row.locator('.fut-tpslTrigger').click();
    await p.locator('.fut-tpslInput').nth(0).fill(limit);
    state = (await command(s, 'PROTECTION', () => p.locator('.fut-tpslSave').click())).state;
    // Compare the PRICE, not its spelling. The engine stores the trigger
    // exactly as submitted, so '99278.0' comes back '99278.0'; stripping a
    // trailing '.0' from the expected side assumed a normalization that does
    // not exist, and only failed when mark x 2 happened to land on a whole
    // tenth. A wrong trigger price still fails this.
    assert.equal(
      Number(state.positions.find(x => x.id === longId).protection.takeProfit),
      Number(limit),
      'Take-profit trigger differs from the price that was set',
    );
    await check(`limit-close-prefill-no-submit-${width}`, async () => {
      // «Лимитный» opens «Закрытие по лимиту» for THAT row (the reference's
      // dialog, 2026-09-22): the whole position prefilled, a price to type,
      // and nothing sent until OK.
      const before = s.drafts.filter(x => x.kind !== 'REFRESH').length;
      await row.locator('.futures-position-close').nth(0).click();
      const dialog = p.locator('[data-limit-close-dialog]'); await dialog.waitFor();
      assert.equal(await dialog.getAttribute('data-limit-close-side'), 'LONG');
      assert.equal(await dialog.locator('[data-limit-close-qty]').inputValue(), '7'); assert(await dialog.locator('[data-limit-close-price]').isVisible());
      await delay(200); assert.equal(s.drafts.filter(x => x.kind !== 'REFRESH').length, before, 'Limit-close dialog automatically sent a trade');
      await dialog.locator('[data-limit-close-cancel]').click();
      await p.waitForFunction(() => !document.querySelector('[data-limit-close-dialog]'));
    });
    // Partial close through the ORIGINAL reduce-only market form.
    await workspace(p, 'trade');
    await family(p, 'MARKET'); await p.locator('.fo-reduceOnlyRow input').check(); await qty(p).fill('2');
    state = (await command(s, 'CLOSE', () => button(p, 'SHORT').click())).state;
    assert.equal(state.positions.find(x => x.id === longId).quantity, '5');
    await workspace(p, 'positions');
    await row.locator('.futures-position-card, .archive-pnl-open').click(); await check(`pnl-card-${width}`, () => card(p, `card-${width}.png`, width));
    const before = await api(s.context, s.token, 'state'), identity = before.positions.map(x => [x.id, x.quantity]);
    await p.reload(); await ready(s); await accountTab(p, 'positions'); await rows(p).first().waitFor();
    const after = await api(s.context, s.token, 'state'); assert(after.revision >= before.revision); assert.deepEqual(after.positions.map(x => [x.id, x.quantity]), identity);
    // File-backed isolated repository persistence, NOT a PostgreSQL/re-login claim.
    if (width === 1440) { await stopServer(); await startServer(); await p.reload(); await ready(s); assert.deepEqual((await api(s.context, s.token, 'state')).positions.map(x => [x.id, x.quantity]), identity); }
    await accountTab(p, 'positions');
    state = (await command(s, 'CLOSE', () => positionRow(p, 'SHORT').locator('.futures-position-close').nth(1).click())).state;
    assert(!state.positions.some(x => x.side === 'SHORT')); assert(state.history.some(x => x.side === 'SHORT'));
    await check(`owner-no-real-account-requests-${width}`, () => { assert.deepEqual(s.realRequests, [], 'Owner requested real Futures account endpoints'); });
    await p.screenshot({ path: path.join(out, `terminal-${width}.png`), fullPage: true });
    return { openLongShort: true, add: true, cancel: true, protection: true, partialClose: true, fullClose: true, reload: true, fixtureRestart: width === 1440 };
  } finally { await s.context.close(); }
}
async function outage(width, endpoint) {
  const s = await session(width, async ({ context }) => {
    await context.route(`**/private-trading/${endpoint}`, route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'QA injected native outage' }) }));
  });
  try {
    await family(s.page, 'MARKET'); await qty(s.page).fill('1'); await s.page.locator('.fo-markPrice').waitFor(); await delay(1000);
    assert(await button(s.page, 'LONG').isDisabled() && await button(s.page, 'SHORT').isDisabled(), 'Native unavailable but normal order form can submit');
    assert.deepEqual(s.realRequests, [], 'Native failure fell back to real Futures account endpoints');
    assert.equal(s.drafts.filter(x => x.kind === 'OPEN').length, 0);
    assert((await s.page.locator('.futures-account-balance').innerText()).includes('—'), 'Unknown native balance was rendered as a number');
  } finally { await s.context.close(); }
}
async function limitCloseContract(width) {
  const s = await session(width);
  try {
    await ready(s); const state = await open(s, 'LONG', '1'); await accountTab(s.page, 'positions');
    await positionRow(s.page, 'LONG').locator('.futures-position-close').nth(0).click();
    const dialog = s.page.locator('[data-limit-close-dialog]'); await dialog.waitFor();
    const limit = (Number(state.positions[0].markPrice) * 2).toFixed(1); await dialog.locator('[data-limit-close-price]').fill(limit);
    const response = s.page.waitForResponse(r => r.url().endsWith('/native/commands') && r.request().method() === 'POST' && r.request().postDataJSON()?.kind !== 'REFRESH');
    await dialog.locator('[data-limit-close-submit]').click(); const r = await response; const draft = r.request().postDataJSON(); const next = await r.json();
    assert(r.ok(), JSON.stringify(next)); assert.equal(draft.type, 'LIMIT', `Reduce-only LIMIT silently changed execution: ${JSON.stringify(draft)}`);
    // The dialog names the position, closes on the opposite side, reduce-only, at the typed price.
    assert.equal(draft.reduceOnly, true); assert.equal(draft.positionId, state.positions[0].id); assert.equal(draft.side, 'SHORT'); assert.equal(draft.quantity, '1');
    assert.equal(Number(draft.price), Number(limit)); assert(next.positions.some(x => x.id === state.positions[0].id), 'Nonmarketable limit close filled immediately');
  } finally { await s.context.close(); }
}
async function chartFlow(width) {
  const s = await session(width), p = s.page;
  try {
    await ready(s); await family(p, 'MARKET'); await qty(p).fill('1');
    await armChartPicker(p);
    assert(await button(p,'LONG').isDisabled(),'Armed historical entry may fall through to LIVE without a candle');
    await p.waitForFunction(() => window.__nativeQaSeries?.data().length > 10); await p.locator('.chart-area').scrollIntoViewIfNeeded();
    const points = await p.evaluate(() => { const c = window.__nativeQaChart, series = window.__nativeQaSeries, r = c.chartElement().getBoundingClientRect(); return series.data().slice(0, -3).filter(x => typeof x.time === 'number' && x.open !== undefined).map(x => ({ ...x, x: c.timeScale().timeToCoordinate(x.time) })).filter(x => x.x > 35 && x.x < r.width - 90).filter((_, i) => i % 7 === 0).map(x => ({ x: r.left + x.x, y: r.top + series.priceToCoordinate((x.high + x.low) / 2) })); });
    let picked = false;
    for (const point of points) {
      await p.mouse.click(point.x, point.y); await delay(120);
      // The picker disarms itself once a bar is accepted; the menu is
      // closed by now, so ask the page rather than a visible control.
      if (await p.evaluate(() => !document.querySelector('[data-chart-picking]'))) { picked = true; break; }
    }
    assert(picked, 'Original chart did not accept a closed-candle pick');
    const reference=JSON.parse(await p.locator('[data-entry-reference]').getAttribute('data-entry-reference'));
    if(width===1440){
      // A transient access poll used to erase the candle, then re-enable LIVE
      // submit on recovery. Keep the actual UI selection through both polls.
      let failAccess=true;
      await s.context.route('**/private-trading/access',route=>failAccess
        ?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'QA access outage'})})
        :route.continue());
      // Drive an actual hidden -> visible lifecycle. A duplicate visible event
      // is intentionally a no-op now that wake/session validation is coalesced.
      const returnToTab = () => p.evaluate(() => {
        Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const failed=p.waitForResponse(r=>r.url().endsWith('/private-trading/access')&&r.status()===503);
      await returnToTab();
      await failed;
      await p.waitForFunction(()=>document.querySelector('.fo-submitPair .buy')?.disabled===true);
      assert.deepEqual(JSON.parse(await p.locator('[data-entry-reference]').getAttribute('data-entry-reference')),reference);
      failAccess=false;
      const wakeFailures=[];
      p.on('response',response=>{if(response.status()>=400)wakeFailures.push({path:new URL(response.url()).pathname,status:response.status()});});
      p.on('requestfailed',request=>wakeFailures.push({path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
      const recovered=p.waitForResponse(r=>r.url().endsWith('/private-trading/access')&&r.ok());
      await returnToTab();
      await recovered;
      await p.waitForFunction(()=>document.querySelector('.fo-submitPair .buy')?.disabled===false);
      await p.waitForFunction(()=>!document.querySelector('[data-browser-phase]')).catch(async error => {
        error.message += `; browser phase: ${await p.locator('[data-browser-phase]').getAttribute('data-browser-phase')}`;
        console.error('Wake transport failures',JSON.stringify(wakeFailures));
        throw error;
      });
    }
    await workspace(p, 'trade');
    const { state, draft } = await command(s, 'OPEN', () => button(p, 'LONG').click());
    assert.deepEqual(draft.candle,reference,'Displayed candle differs from actual HTTP payload');
    assert.equal(draft.executionMode,'HISTORICAL_DEMO');
    assert.equal(state.executionMode,'HISTORICAL_DEMO');
    assert(draft.candle && Number.isFinite(draft.candle.openTime), 'Selected candle did not reach native execution');
    assert.equal(state.positions.length, 1); assert(state.positions[0].historical); assert(state.entries.some(x => x.positionId === state.positions[0].id && x.candle.openTime === draft.candle.openTime));
    const before = state.positions.map(x => [x.id, x.quantity]);
    await setChartTools(p, false);
    assert.deepEqual((await api(s.context, s.token, 'state')).positions.map(x => [x.id, x.quantity]), before, 'Tool Off reset account positions');
    await setChartTools(p, true); await p.locator('[data-position-line]').first().waitFor();
    await setChartTools(p, false); await workspace(p, 'trade'); await qty(p).fill('1');
    const refusal=p.waitForResponse(r=>r.url().endsWith('/native/commands')&&r.request().method()==='POST'&&r.request().postDataJSON()?.kind==='OPEN');
    await button(p,'SHORT').click();const refused=await refusal;
    assert.equal(refused.request().postDataJSON().candle,undefined,'Tool Off retained the unsent historical selection');
    assert(!refused.ok(),'Historical account admitted a new MARKET without selected entry');
    assert.deepEqual((await api(s.context,s.token,'state')).positions.map(x=>[x.id,x.quantity]),before,'Refused entry changed exposure');
    // Turning drawing tools off does not turn a persisted historical account into LIVE_EXECUTION.
    await workspace(p, 'positions');
    const closed=await command(s,'CLOSE',()=>positionRow(p,'LONG').locator('.futures-position-close').nth(1).click());
    assert.equal(closed.draft.candle,undefined,'Current close reused the historical selection');
    assert.equal(closed.state.positions.length,0);assert.equal(closed.state.orders.filter(o=>['OPEN','PARTIALLY_FILLED'].includes(o.status)).length,0);
  } finally { await s.context.close(); }
}
// `pnl` is the price result (unrealized while open, realized gross once
// closed); `fees` is what was paid and `funding` what was settled (signed),
// so every case is one complete, self-consistent native row.
const CASES = [
  { id: 'profit-1_2m', pnl: '1200000', roi: '2400', fees: '1289.63', funding: '-25.18' },
  { id: 'profit-10m', pnl: '10000000', roi: '20000', fees: '10746.37', funding: '210.55' },
  { id: 'loss-1_2m', pnl: '-1200000', roi: '-2400', fees: '1289.63', funding: '-25.18' },
  { id: 'roi-20000', pnl: '250000', roi: '20000', fees: '137.5', funding: '0' },
  { id: 'roi-128450', pnl: '4820000.5', roi: '128450.75', fees: '2650.12', funding: '-48.2' },
  { id: 'roi-negative-99999', pnl: '-8750000.25', roi: '-99999.99', fees: '4812.5', funding: '96.25' },
  { id: 'real-zero', pnl: '0', roi: '0', fees: '0', funding: '0' },
];
const PNL_CASES = [
  { id: 'huge-profit', pnl: '16136162', roi: '33391.29', fees: '8875.89', funding: '-161.36' },
  { id: 'profit', pnl: '136.25', roi: '3.91', fees: '0.75', funding: '-0.02' },
  { id: 'loss', pnl: '-136.25', roi: '-3.91', fees: '0.75', funding: '0.02' },
  { id: 'zero', pnl: '0', roi: '0', fees: '0', funding: '0' },
  { id: 'tiny-profit', pnl: '0.0000012345', roi: '0.001', formatted: '+0.0000012345', fees: '0', funding: '0' },
  { id: 'huge-roi', pnl: '136.25', roi: '123456789.12', fees: '0.75', funding: '-0.02' },
];
/**
 * A synthetic native row whose P&L figures obey the engine's own equations
 * (engine.ts `demoPositionView`): realized = gross − fees + funding,
 * net = unrealized + realized, trading = unrealized + gross. The layout
 * fixture used to set only unrealized and realized, leaving the engine's
 * split (trading, fees, funding, net) at the seed position's values — a row
 * no engine could produce. Every figure now comes from one case, and the
 * equation is checked before anything is rendered.
 */
function consistentRow(position, example, closed) {
  const n = v => new BigNumber(v), fees = n(example.fees), funding = n(example.funding);
  const gross = closed ? n(example.pnl) : n(0), unrealized = closed ? n(0) : n(example.pnl);
  const realized = gross.minus(fees).plus(funding), net = unrealized.plus(realized), trading = unrealized.plus(gross);
  assert.equal(trading.minus(fees).plus(funding).toFixed(), net.toFixed(), `${example.id}: fixture breaks Net = Trading - Fees + Funding`);
  return { ...position, unrealizedPnl: unrealized.toFixed(), realizedGross: gross.toFixed(), openingFees: fees.toFixed(), closingFees: '0',
    feesPaid: fees.toFixed(), fundingNet: funding.toFixed(), realizedPnl: realized.toFixed(), netPnl: net.toFixed(), tradingPnl: trading.toFixed() };
}
const approxOf = value => `≈${grouped(Math.abs(Number(value)) < 0.005 ? 0 : value, 2)} USD`;
/** The four native P&L cells of the first row: the figure each shows, and its «≈ USD» line if any. */
const BREAKDOWN = { trading: 'Торговый P&L', funding: 'Фандинг', fees: 'Комиссии', net: 'Чистый P&L' };
async function breakdownCells(page, scope) {
  return page.locator(scope).first().evaluate((row, labels) => Object.fromEntries(Object.entries(labels).map(([key, label]) => {
    const td = row.querySelector(`td[data-mobile-label="${label}"]`);
    if (!td) return [key, null];
    const figure = td.querySelector('.futures-position-realized') ?? td;
    return [key, { figure: figure.firstChild?.textContent?.trim() ?? figure.textContent.trim(), approx: td.querySelector('.futures-position-approx')?.textContent.trim() ?? null }];
  })), BREAKDOWN);
}
/** The displayed breakdown equals the row, and the displayed figures still add up (each rounded to 2 places). */
function assertBreakdown(cells, row, { approxOnNet }) {
  const fees = new BigNumber(row.feesPaid).negated().plus(0);
  assert.deepEqual(Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, v?.figure ?? null])), {
    trading: grouped(row.tradingPnl, 2), funding: grouped(row.fundingNet, 2), fees: grouped(fees.toFixed(), 2), net: grouped(row.netPnl, 2),
  }, 'Native P&L breakdown cells do not show the row');
  const shown = key => new BigNumber(cells[key].figure.replaceAll(',', ''));
  assert(shown('trading').plus(shown('fees')).plus(shown('funding')).minus(shown('net')).abs().lte('0.015'), 'Displayed Trading + Fees + Funding ≠ Net');
  for (const key of ['trading', 'funding', 'fees']) assert.equal(cells[key].approx, null, `No «≈ USD» line belongs under ${key}`);
  assert.equal(cells.net.approx, approxOnNet ? approxOf(row.netPnl) : null, 'Net P&L «≈ USD» line');
}
const signed = value => Number(value) === 0 ? grouped(value, 2) : (Number(value) > 0 ? '+' : '') + grouped(value, 2);
function intersects(a, b) { return a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1; }
async function cardGlyphs(page, model) {
  const g = await page.evaluate(model => {
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-20000px;top:0;width:420px'; document.body.append(host);
    try {
      host.innerHTML = window.__nativeQaCardRenderer.privateResultCardSvg(model);
      const svg = host.querySelector('svg');
      const rect = e => { const b = e.getBBox(), m = e.getCTM(); const points = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m)); return { left: Math.min(...points.map(x => x.x)), right: Math.max(...points.map(x => x.x)), top: Math.min(...points.map(x => x.y)), bottom: Math.max(...points.map(x => x.y)) }; };
      return { fields: [...svg.querySelectorAll('[data-field]')].map(e => ({ name: e.dataset.field, text: e.textContent, ...rect(e) })), artwork: [...svg.querySelectorAll('[data-artwork="money-bag"]')].map(rect), text: svg.textContent };
    } finally { host.remove(); }
  }, model);
  assert(g.fields.length, 'Card renderer did not expose measurable fields'); assert(!/NaN|Infinity|\d[eE][+-]?\d/.test(g.text));
  assert.equal(g.artwork.length, 1);
  for (const b of [...g.fields, ...g.artwork]) assert(b.left >= 0 && b.right <= 420 && b.top >= 0 && b.bottom <= 650, `Card field/artwork outside canvas: ${JSON.stringify(b)}`);
  for (const f of g.fields) for (const b of g.artwork) assert(!intersects(f, b), `Card field ${f.name} overlaps artwork`);
  for (let i = 0; i < g.fields.length; i++) for (let j = i + 1; j < g.fields.length; j++) {
    const a = g.fields[i], b = g.fields[j];
    if ([a.name, b.name].some(x => ['roi-line', 'profit-line', 'side', 'leverage'].includes(x))) continue;
    if (['roi-', 'profit-'].some(prefix => a.name.startsWith(prefix) && b.name.startsWith(prefix))) continue;
    assert(!intersects(a, b), `Card text overlap: ${a.name}/${b.name}`);
  }
  return g;
}
async function largeValues(width) {
  let current, cardModel;
  const s = await session(width, async s => {
    const base = await api(s.context, s.token, 'commands', { kind: 'OPEN', symbol: 'BTCUSDT', side: 'LONG', type: 'MARKET', quantity: '1', leverage: '10', idempotencyKey: 'qa-layout-seed-position' });
    const baseCard = await api(s.context, s.token, 'cards', { positionId: base.positions[0].id });
    s.base = base; s.baseCard = baseCard; current = structuredClone(base); cardModel = structuredClone(baseCard);
    await s.context.route('**/native/live', route => route.fulfill({ json: {...current,history:[],events:[],entries:[],historyDeferred:true} }));
    await s.context.route('**/native/history?*', route => route.fulfill({json:reviewHistoryPage({revision:current.revision,commands:[],snapshot:{positions:[...current.positions,...current.history],orders:current.orders,events:current.events}},Object.fromEntries(new URL(route.request().url()).searchParams),{positionViews:true})}));
    await s.context.route('**/native/commands', route => route.request().postDataJSON()?.kind === 'REFRESH' ? route.fulfill({ json: current }) : route.fulfill({ status: 405, json: { error: 'Layout fixture cannot execute trades' } }));
    await s.context.route('**/native/cards', route => route.fulfill({ json: cardModel }));
  });
  try {
    for (const example of pnlOnly ? PNL_CASES : CASES) {
      current = structuredClone(s.base);
      current.positions[0] = consistentRow({ ...current.positions[0], quantity: '1250.5', entryPrice: '1875000.5', markPrice: '1999999.99', roiPercent: example.roi }, example, false);
      current.account.unrealizedPnl = example.pnl;
      cardModel = { ...s.baseCard, unrealizedPnl: example.pnl, roiPercent: example.roi, entryPrice: '1875000.5', valuationPrice: '1999999.99' };
      await s.page.reload(); await ready(s); await accountTab(s.page, 'positions'); await rows(s.page).first().waitFor();
      await check(`large-table-${example.id}-${width}`, async () => {
        // Signs, unit and ROI parentheses are accessible DOM text, not CSS content.
        assert.equal((await s.page.locator('.futures-position-money').first().innerText()).trim(), (example.formatted || signed(example.pnl)) + ' USDT');
        const roi = Number(grouped(example.roi, 2).replaceAll(',', '')) === 0 ? '0.00' : signed(example.roi);
        assert.equal((await s.page.locator('.futures-position-roi').innerText()).trim(), `(${roi}%)`);
        // Bybit's «≈… USD» line under the unrealized figure (owner, 2026-09-30)…
        assert.deepEqual((await s.page.locator('.futures-unrealized .futures-position-approx').allInnerTexts()).map(t => t.trim()), [approxOf(example.pnl)]);
        // …and under the native row's Net P&L, its total. Nowhere else: the
        // row has exactly these two lines, in this order.
        const row = current.positions[0];
        assert.deepEqual((await s.page.locator('.futures-position-approx').allInnerTexts()).map(t => t.trim()), [approxOf(example.pnl), approxOf(row.netPnl)]);
        // The native row shows its whole result apart, exactly as the row states it.
        assert.equal(await s.page.locator('.futures-positions-table td[data-mobile-label="Реализованный P&L"]').count(), 0, 'A native row keeps no separate realized column');
        const breakdown = await breakdownCells(s.page, '.futures-positions-table tbody tr');
        assertBreakdown(breakdown, row, { approxOnNet: true });
        const layout = await tableLayout(s.page, width);
        const cell = await s.page.locator('.futures-unrealized').evaluate(e => {
          const money = e.querySelector('.futures-position-money'), roi = e.querySelector('.futures-position-roi'), usd = e.querySelector('.futures-position-approx');
          const a = money.getBoundingClientRect(), b = roi.getBoundingClientRect(), c = usd.getBoundingClientRect(), td = e.closest('td').getBoundingClientRect();
          return { amount: { top:a.top,bottom:a.bottom,left:a.left,right:a.right }, roi: { top:b.top,bottom:b.bottom,left:b.left,right:b.right }, approx: { top:c.top,bottom:c.bottom,left:c.left,right:c.right }, td: {left:td.left,right:td.right}, tone:e.dataset.tone, color:getComputedStyle(e).color, profit:getComputedStyle(e).getPropertyValue('--buy').trim(), loss:getComputedStyle(e).getPropertyValue('--sell').trim() };
        });
        assert(cell.roi.top >= cell.amount.bottom - 1, 'ROI must be on its own line');
        assert(cell.approx.top >= cell.roi.bottom - 1, '«≈ USD» must be on its own line under the ROI');
        for (const line of [cell.amount, cell.roi, cell.approx]) assert(line.left >= cell.td.left && line.right <= cell.td.right + 1, 'P&L text escapes its cell');
        assert.equal(cell.tone, Number(example.pnl) === 0 ? 'neutral' : Number(example.pnl) > 0 ? 'profit' : 'loss');
        if (pnlOnly && example.id === 'huge-profit') {
          // Reveal the complete cell inside the existing horizontal scroller,
          // clear of its pinned action column, just as a user scrolls the row.
          if (width > 900) await s.page.locator('.futures-unrealized').evaluate(e => {
            const scroller = e.closest('.futures-positions-scroll'), last = e.closest('tr').lastElementChild;
            const end = last.getBoundingClientRect().left - 48, right = e.getBoundingClientRect().right;
            if (right > end) scroller.scrollLeft += right - end;
          });
          await s.page.locator('.futures-positions-panel').screenshot({ path: path.join(out, `positions-${width}.png`) });
        }
        return { ...layout, cell, breakdown };
      });
      if (pnlOnly) continue;
      await check(`large-card-glyphs-${example.id}-${width}`, () => cardGlyphs(s.page, cardModel));
      await check(`large-card-png-${example.id}-${width}`, async () => { await s.page.locator('.futures-position-card, .archive-pnl-open').click(); return card(s.page, `card-${example.id}-${width}.png`, width); });
      // Closed: the whole price result is realized, nothing is unrealized,
      // and the total the history shows is the row's Net P&L.
      const completed = consistentRow({ ...current.positions[0], status: 'CLOSED', closedAt: current.asOf, liquidationPrice: null }, example, true);
      current = { ...current, positions: [], history: [completed] };
      await s.page.reload(); await ready(s); await accountTab(s.page, 'positionHistory');
      await s.page.locator('.futures-positions-panel tbody tr').waitFor();
      await check(`large-history-${example.id}-${width}`, async () => {
        // The history tab follows the same rule as the open rows: full figures, the split, Net as the total.
        assert((await s.page.locator('.futures-positions-panel').innerText()).includes(grouped(example.pnl, 2)), 'Closed P&L not rendered in full');
        const breakdown = await breakdownCells(s.page, '.futures-history-table tbody tr');
        assertBreakdown(breakdown, completed, { approxOnNet: false });
        return { ...(await tableLayout(s.page, width)), breakdown };
      });
    }
    await s.page.screenshot({ path: path.join(out, `terminal-${width}.png`), fullPage: true });
  } finally { await s.context.close(); }
}
async function pendingDeadline(mode) {
  const s=await session(1440);let held,submits=0;
  try {
    await ready(s);await family(s.page,'MARKET');await qty(s.page).fill('0.002');
    await s.page.route('**/native/commands',async route=>{
      if(route.request().postDataJSON()?.kind!=='OPEN')return route.continue();
      submits++;
      if(mode==='refusal')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:'native_command_timeout',error:'Operation deadline expired'})});
      held=route; // Deliberately no response, and no request forwarded to the fixture engine.
    });
    await s.page.clock.install();
    await button(s.page,'LONG').click();
    if(mode==='unknown'){
      await s.page.waitForFunction(()=>document.querySelector('.fo-submitPair .buy')?.textContent.includes('Подожди'));
      await s.page.clock.runFor(45010);
    }
    await s.page.locator('.fo-error').filter({hasText:mode==='unknown'?'Результат не подтверждён':'время ожидания истекло'}).waitFor();
    assert(!await button(s.page,'LONG').isDisabled(),'Submit remained pending');assert.equal(submits,1,'Order automatically retried');
    const state=await api(s.context,s.token,'state');assert.deepEqual(state.positions,s.initial.positions);assert.equal(state.account.settleBalance,s.initial.account.settleBalance);
    return{singleSubmit:true,pendingCleared:true,serverStateUnchanged:true};
  }finally{await held?.abort().catch(()=>{});await s.context.close();}
}
// Browser regressions for the three defects reproduced during PR #159 review.
async function mobileTicketLayout(width, height) {
  const s = await session(width), p = s.page;
  try {
    await p.setViewportSize({ width, height });
    await ready(s); await family(p, 'LIMIT');
    // owner, 2026-10-04: order type is one select on a phone, and the Calculator is the instrument row's key (no heading over the narrow ticket).
    const sel = width <= 900 ? { tabs: '.order-family-select', heading: '.ticker-bar', launcher: '.ticker-bar [data-open-calculator]', entries: '[data-open-calculator]:visible' }
      : { tabs: '.order-family-tabs', heading: '.archive-trading-heading', launcher: '.archive-trading-heading .archive-calculator-trigger', entries: '.archive-calculator-trigger' };
    const g = await p.evaluate((sel) => {
      const rect = selector => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { left:r.left, right:r.right, top:r.top, bottom:r.bottom };
      };
      return {
        page:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth,
        brand:rect('.header-brand'), deposit:rect('.header-actions .deposit-button'),
        margin:rect('.fo-mlWrap'), tabs:rect(sel.tabs), price:rect('.fo-priceField'),
        info:rect('.fo-infoBox'), submit:rect('.fo-submitPair'), heading:rect(sel.heading),
        launcher:rect(sel.launcher),
        summaryBeforeSubmit:!!(document.querySelector('.fo-infoBox').compareDocumentPosition(document.querySelector('.fo-submitPair')) & Node.DOCUMENT_POSITION_FOLLOWING),
        submitPosition:getComputedStyle(document.querySelector('.fo-submitPair')).position,
      };
    }, sel);
    assert(g.scroll <= g.page + 1, 'Mobile ticket creates page-level horizontal overflow');
    assert(g.artwork.right <= g.deposit.left, 'Deposit obscures the brand');
    assert(g.margin.bottom <= g.tabs.top && g.tabs.bottom <= g.price.top, 'Margin/tabs overlap the price input');
    assert(g.summaryBeforeSubmit, 'Order actions precede the order summary in the form');
    // The existing mobile sticky actions follow the summary in document flow,
    // but may be drawn above it until the trader scrolls down.
    if (!['sticky', 'fixed'].includes(g.submitPosition)) {
      assert(g.info.bottom <= g.submit.top, 'Order actions overlap the order summary');
    }
    assert(g.launcher.left >= g.heading.left && g.launcher.right <= g.heading.right &&
      g.launcher.top >= g.heading.top && g.launcher.bottom <= g.heading.bottom, 'Calculator launcher leaves the heading');
    assert(g.launcher.left >= 0 && g.launcher.right <= g.page, 'Calculator launcher leaves viewport');
    const launcher = p.locator(sel.launcher);
    assert.equal(await p.locator(sel.entries).count(), 1, 'Calculator must have one entry point');
    assert(await launcher.getAttribute('title'), 'Calculator tooltip is missing');
    assert(await launcher.getAttribute('aria-label'), 'Calculator accessible name is missing');
    for (const side of ['buy', 'sell']) {
      const action = p.locator('.fo-submitPair .' + side);
      await action.scrollIntoViewIfNeeded();
      assert(await action.evaluate(e => {
        const r = e.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
          e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }), 'Order action is clipped or covered');
      if (!await action.isDisabled()) await action.click({ trial: true });
    }
    await launcher.click();
    assert(await p.locator('.fc-panel').isVisible(), 'Heading calculator cannot be opened');
    const input = p.locator('.fc-input').first();
    await input.fill('50000');
    // Cross a live account/quote refresh while the trader is entering a value.
    await p.waitForTimeout(5200);
    assert(await input.evaluate(e=>document.activeElement===e),'Live refresh stole calculator input focus');
    await input.press('End'); await input.press('1');
    assert.equal(await input.inputValue(),'500001','Typing was interrupted by a live refresh');
    await p.locator('.fc-close').click();
    assert.equal(s.drafts.length, 0, 'Layout/calculator inspection submitted a command');
    return g;
  } finally { await s.context.close(); }
}
// PR #161 removes archive Close All. Verify that sync retains per-position actions.
async function archivePositionActions(width, height) {
  const s = await session(width, async s => {
    for (const side of ['LONG', 'SHORT']) await api(s.context, s.token, 'commands', {
      kind:'OPEN', symbol:'BTCUSDT', side, type:'MARKET', quantity:'0.002', leverage:'10',
      idempotencyKey:'qa-position-actions-'+side,
    });
  });
  try {
    const p=s.page;
    await p.setViewportSize({width,height}); await ready(s); await accountTab(p,'positions');
    await rows(p).first().waitFor();
    assert.equal(await p.locator('.archive-close-all, .archive-close-all-dialog').count(),0,'Removed archive Close All returned');
    // Owner, 2026-11-19: the phone layout follows the reference terminal and carries «Закрыть все» again, in the «Все рынки»
    // row, behind its confirmation. The removed archive control above stays removed; this is the panel's own confirmed path.
    assert.equal(await p.getByRole('button',{name:'Закрыть все',exact:true}).count(),width<=900?1:0,'Phone bulk close must be the one confirmed control');
    assert.equal(await rows(p).count(),2,'Seeded positions are missing');
    for(const side of ['LONG','SHORT']) {
      const actions=positionRow(p,side).locator('.futures-position-close');
      assert.equal(await actions.count(),2,'Individual Limit/Market actions missing');
      for(let i=0;i<2;i++) assert(await actions.nth(i).isVisible(),'Individual close action hidden');
    }
    const g=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
    assert(g.scroll<=g.width+1,'Positions workspace creates horizontal page overflow');
    await p.screenshot({path:path.join(out,'sync-position-actions-'+width+'.png')});
    const state=(await command(s,'CLOSE',()=>positionRow(p,'SHORT').locator('.futures-position-close').nth(1).click())).state;
    assert.equal(state.positions.length,1,'Individual close affected the wrong number of positions');
    assert.equal(state.positions[0].side,'LONG','Individual close changed another position');
    assert.equal(s.drafts.filter(x=>x.kind==='CLOSE').length,1,'Individual close submitted multiple commands');
    assert.deepEqual(s.realRequests,[],'Regression touched real-account endpoints');
    return {...g,archiveCloseAllAbsent:true,individualActionsVisible:true,individualMarketClose:true};
  } finally {await s.context.close();}
}
async function main() {
  // Observation only: no components, layout, prices or routing are replaced by the build shim.
  const chartModule = path.join(front, 'node_modules/lightweight-charts/dist/lightweight-charts.production.mjs');
  shim = path.join(os.tmpdir(), `voltex-native-observer-${process.pid}.mjs`);
  fs.writeFileSync(shim, `export * from ${JSON.stringify(chartModule.split(path.sep).join('/'))};import{createChart as original,CandlestickSeries}from ${JSON.stringify(chartModule.split(path.sep).join('/'))};import * as renderer from ${JSON.stringify(path.join(front, 'src/lib/privateResultCard.ts').split(path.sep).join('/'))};window.__nativeQaCardRenderer=renderer;export function createChart(...args){const c=original(...args);window.__nativeQaChart=c;const add=c.addSeries.bind(c);c.addSeries=(type,...rest)=>{const s=add(type,...rest);/* first candlestick series = the data series; the chart workspace (2026-10-14) adds hidden display-only candlestick series for Hollow and Heikin-Ashi after it */if(type===CandlestickSeries&&!window.__nativeQaSeries)window.__nativeQaSeries=s;return s;};return c;}`);
  const { build } = await import(pathToFileURL(path.join(front, 'node_modules/vite/dist/node/index.js')).href);
  await build({ root: front, resolve: { alias: { 'lightweight-charts': shim } }, define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api/v1') } });
  await startServer(); const { chromium } = require(process.env.PRIVATE_CARD_QA_PLAYWRIGHT || 'playwright'); browser = await chromium.launch({ headless: true });
  if (!largeOnly) for (const [width, height] of [[320,700],[390,844],[393,852],[430,932],[768,1024]]) {
    await check(`mobile-ticket-layout-${width}`, () => mobileTicketLayout(width, height));
    await check(`mobile-position-actions-${width}`, () => archivePositionActions(width, height));
  }
  if (!largeOnly) for (const [width,height] of [[1366,768],[1440,900],[1920,1080]]) {
    await check(`desktop-position-actions-${width}`, () => archivePositionActions(width,height));
  }
  if (largeOnly && !pnlOnly) await check('large-values-320', () => largeValues(320));
  for (const width of pnlOnly ? [1920, 1440, 1280, 1024, 390, 320] : [1440, 390]) {
    if (largeOnly) { await check(`large-values-${width}`, () => largeValues(width)); continue; }
    await check(`normal-owner-flow-${width}`, () => normalFlow(width));
    await check(`access-outage-no-real-fallback-${width}`, () => outage(width, 'access'));
    await check(`state-outage-no-real-fallback-${width}`, () => outage(width, 'native/live'));
    await check(`reduce-only-limit-contract-${width}`, () => limitCloseContract(width));
    await check(`chart-tool-selection-${width}`, () => chartFlow(width));
  }
  if(!largeOnly){await check('server-deadline-refusal-clears-submit',()=>pendingDeadline('refusal'));await check('lost-response-clears-submit-without-retry',()=>pendingDeadline('unknown'));}
  assert.deepEqual(report.errors, [], 'Browser runtime errors');
  assert(report.checks.every(x => x.passed), `${report.checks.filter(x => !x.passed).length} QA checks failed; see report.json`);
  report.passed = true;
}
main().catch(error => { report.passed = false; report.failure = String(error.stack || error); console.error(error); process.exitCode = 1; })
  .finally(async () => { fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); await browser?.close(); await stopServer(); if (shim) fs.rmSync(shim, { force: true }); });
