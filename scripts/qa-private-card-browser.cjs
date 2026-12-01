/** Isolated P&L dialog/PNG browser QA. Synthetic fixtures; no production requests.
 * This is not an end-to-end chart/replay or production-account certification.
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { createHash } = require('node:crypto');
const { chromium } = require(process.env.PRIVATE_CARD_QA_PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..');
const frontend = path.join(root, 'frontend');
const req = createRequire(path.join(frontend, 'package.json'));
const esbuild = req('esbuild');
const jsQR = req('jsqr');
const { PNG } = req('pngjs');
const out = process.env.PNL_CARD_QA_OUTPUT || path.join(root, 'docs/qa/private-trading/card-browser');
fs.mkdirSync(out, { recursive: true });
const fixture = Object.freeze({
  id: 'qa-fixture-not-an-account-result', symbol: 'BTCUSDT', side: 'LONG', leverage: '10',
  mode: 'HISTORICAL_REPLAY', status: 'CLOSED', label: 'Historical Test',
  roiPercent: '211.38', pnl: '24580.00', netPnl: '24580.00', unrealizedPnl: '0',
  entryPrice: '77736.200000', valuationPrice: '78526.700000', usdPnl: null,
  quantity: '2', pnlHistory: [{time: 1000, pnl: '-4'}, {time: 3000, pnl: '13000'}, {time: 6000, pnl: '24580.00'}],
  asOf: '2026-09-14T00:00:00Z',
});
// Deliberately independent frozen display fields: the frontend must not recompute them.
const bundle = esbuild.buildSync({
  stdin: {
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';
import {PrivateResultCardDialog} from './src/pages/private-trading/PrivateResultCardDialog';
import { ArchivePositionCard } from './src/components/ArchiveTerminalDialogs';
import * as renderer from './src/lib/privateResultCard';
import './src/pages/private-trading/privateTrading.css';
window.__cardRenderer=renderer;window.__qaErrors=[];
createRoot(document.getElementById('root')).render(window.__account ? <ArchivePositionCard position={window.__account} onClose={()=>{}}/> : <PrivateResultCardDialog snapshot={Object.freeze(window.__fixture)} onClose={()=>{}} onError={e=>window.__qaErrors.push({message:e.message,status:e.status})}/>);`,
    resolveDir: frontend, sourcefile: 'private-card-qa.tsx', loader: 'tsx',
  },
  loader: { '.svg': 'text', '.woff2': 'dataurl' }, bundle: true, jsx: 'automatic', write: false, outdir: path.join(out, 'bundle'), format: 'iife',
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api/v1'), 'import.meta.env': '{}' },
});
const javascript = bundle.outputFiles.find(file => file.path.endsWith('.js')).text;
const stylesheet = bundle.outputFiles.find(file => file.path.endsWith('.css'))?.text || '';
const account = { id: 'own-position', symbol: 'ETH/USDT', side: 'SHORT', leverage: 5,
  size: '1.25', entryPrice: '2000', markPrice: '2030', unrealizedPnl: '-37.50', roe: '-7.5' };
const token = 'isolated-private-card-browser-fixture';
let server, browser, reads = 0, denyAt = Infinity;
const report = { fixtureOnly: true, scope: 'isolated actual React P&L dialog and PNG; not chart E2E or production', checks: [] };
async function main() {
  server = http.createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET') { response.writeHead(403); response.end(); return; }
    if (request.url === '/' || request.url === '/account') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated card QA — synthetic fixture</title><link rel="stylesheet" href="/bundle.css"></head><body><p>QA fixture — not real account results</p><div id="root"></div><script>localStorage.setItem('exchange_token',${JSON.stringify(token)});window.__fixture=${JSON.stringify(fixture)};window.__account=${JSON.stringify(request.url === '/account' ? account : null)};</script><script src="/bundle.js"></script></body></html>`);
    } else if (request.url === '/bundle.js') {
      response.setHeader('Content-Type', 'application/javascript'); response.end(javascript);
    } else if (request.url === '/bundle.css') {
      response.setHeader('Content-Type', 'text/css'); response.end(stylesheet);
    } else if (request.url === '/api/v1/futures/positions' && request.headers.authorization === `Bearer ${token}`) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify([account]));
    } else if (request.url === '/api/v1/referral/me' && request.headers.authorization === `Bearer ${token}`) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ referralCode: 'Qa8pL4' }));
    } else if (request.url === `/api/v1/private-trading/cards/${fixture.id}`) {
      reads++;
      const allowed = request.headers.authorization === `Bearer ${token}` && reads < denyAt;
      response.writeHead(allowed ? 200 : 403, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(allowed ? fixture : { error: 'private_access_denied' }));
    } else { response.writeHead(403); response.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  for (const width of [1440, 390]) {
    reads = 0; denyAt = Infinity;
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 1000 }, acceptDownloads: true });
    await context.route('**/*', route => (route.request().url().startsWith(origin + '/') || route.request().url().startsWith('data:')) ? route.continue() : route.abort());
    const page = await context.newPage(); const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    const image = page.locator('dialog.private-card-dialog img');
    await image.waitFor(); await page.waitForFunction(() => document.querySelector('dialog img')?.complete);
    await page.waitForFunction(() => document.querySelector('dialog button.primary')?.disabled === false);
    await image.evaluate(img => img.decode());
    // ONE PLACE PINS THE SIZE. The renderer's own constants are the contract;
    // the preview and the downloaded file are then both checked against them,
    // so a future change to the card cannot leave a stale number behind here.
    const exportSize = await page.evaluate(() => [window.__cardRenderer.PRIVATE_RESULT_CARD_WIDTH, window.__cardRenderer.PRIVATE_RESULT_CARD_HEIGHT]);
    assert.deepEqual(exportSize, [1260, 1950], 'PNG is three times the 420×650 artwork');
    assert.deepEqual(await image.evaluate(img => [img.naturalWidth, img.naturalHeight]), [420, 650]);
    const geometry = await page.evaluate(() => {
      const dialog = document.querySelector('dialog'), image = dialog.querySelector('img'), footer = dialog.querySelector('footer');
      return { modal: dialog.matches(':modal'), dialog: dialog.getBoundingClientRect().toJSON(), image: image.getBoundingClientRect().toJSON(), footer: footer.getBoundingClientRect().toJSON(), width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth };
    });
    assert(geometry.modal);
    assert(geometry.dialog.left >= 0 && geometry.dialog.right <= width);
    assert(geometry.image.left >= geometry.dialog.left && geometry.image.right <= geometry.dialog.right);
    assert(geometry.footer.bottom <= geometry.height, 'PNG controls must remain inside the viewport');
    assert(geometry.scrollWidth <= width);
    await page.screenshot({ path: path.join(out, `dialog-${width}.png`), fullPage: true });
    // Measure actual SVG text layout; checking the attribute alone misses baseline/overflow regressions.
    const typography = await page.evaluate(() => {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-20000px;top:0;width:420px;pointer-events:none';
      document.body.append(host);
      const field = name => host.querySelector(`[data-field="${name}"]`);
      try {
        host.innerHTML = window.__cardRenderer.privateResultCardSvg(window.__fixture);
        const digits = field('roi-number'), unit = field('roi-unit');
        const result = {
          numberSize: getComputedStyle(digits).fontSize, unitSize: getComputedStyle(unit).fontSize,
          numberY: digits.getBBox().y, unitY: unit.getBBox().y,
          numberHeight: digits.getBBox().height, unitHeight: unit.getBBox().height,
          entry: field('entry-price').textContent, valuation: field('valuation-price').textContent,
          entryLabel: field('entry-label').textContent, closedLabel: field('valuation-label').textContent,
          profitGap: field('profit-unit').getBBox().x - (field('profit-number').getBBox().x + field('profit-number').getBBox().width),
        };
        host.innerHTML = window.__cardRenderer.privateResultCardSvg({...window.__fixture,mode:'DEMO_LIVE',status:'OPEN',label:'Симуляция'});
        result.openLabel = field('valuation-label').textContent;
        host.innerHTML = window.__cardRenderer.privateResultCardSvg({...window.__fixture,roiPercent:'-123456789123456789.99'});
        const long = field('roi-line').getBBox();
        result.longRoiRight = long.x + long.width;
        result.longNumberSize = getComputedStyle(field('roi-number')).fontSize;
        result.longUnitSize = getComputedStyle(field('roi-unit')).fontSize;
        return result;
      } finally { host.remove(); }
    });
    assert.equal(typography.numberSize, typography.unitSize);
    assert(Math.abs(typography.numberY - typography.unitY) < .1);
    assert(Math.abs(typography.numberHeight - typography.unitHeight) < .1);
    assert.equal(typography.entry, '77,736.20'); assert.equal(typography.valuation, '78,526.70');
    assert.equal(typography.entryLabel, 'Цена входа'); assert.equal(typography.openLabel, 'Рыночная цена');
    assert.equal(typography.closedLabel, 'Цена выхода');
    assert(typography.profitGap >= 5);
    assert(typography.longRoiRight <= 394, 'Long ROI and its equal-size percent must fit together');
    assert.equal(typography.longNumberSize, typography.longUnitSize);
    report.checks.push({ name: `equal-percent-two-decimal-prices-${width}`, passed: true, typography });
    // Independently rasterize the displayed, fully resolved artwork.
    const preview = Buffer.from(await image.evaluate(async img => {
      await img.decode();
      const svg = await (await fetch(img.src)).text();
      if (!svg.includes('Qa8pL4') || !svg.includes('data-field="pnl-history"')) throw Error('Missing frozen data or personalized footer');
      // Decode the preview source at the export size, independently of the
      // CSS/device scale used by Chromium for the small on-screen image.
      const full = new Image();
      full.src = img.src;
      await full.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1260; canvas.height = 1950;
      canvas.getContext('2d').drawImage(full, 0, 0, 1260, 1950);
      return canvas.toDataURL('image/png').split(',')[1];
    }), 'base64');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Сохранить PNG' }).click();
    const download = await downloadPromise;
    const target = path.join(out, `export-${width}.png`); await download.saveAs(target);
    const bytes = fs.readFileSync(target);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], exportSize,
      `downloaded PNG is ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`);
    const actualPixels = PNG.sync.read(bytes).data;
    const previewPixels = PNG.sync.read(preview).data;
    if (!actualPixels.equals(previewPixels)) fs.writeFileSync(path.join(out, 'expected-'+width+'.png'), preview);
    assert(actualPixels.equals(previewPixels), 'Every RGBA pixel of the download must match the 3× preview');
    function qrTarget(png) {
      const { width, height, data } = PNG.sync.read(png);
      assert.equal(data[3], 0, 'The rounded corner must be transparent');
      return jsQR(new Uint8ClampedArray(data), width, height)?.data;
    }
    assert.equal(qrTarget(bytes), 'https://voltextech.net/Qa8pL4');
    assert.equal(reads, 2, 'Actual export must authorize both rendering and delivery');
    assert.equal(download.suggestedFilename(), 'VOLTEX-BTCUSDT-historical.png');
    assert.deepEqual(errors, []);
    report.checks.push({ name: `actual-dialog-export-${width}`, passed: true, geometry, sha256: createHash('sha256').update(bytes).digest('hex') });
    await page.evaluate(() => {
      localStorage.setItem('exchange_referral_region', 'ru');
      window.dispatchEvent(new Event('voltex:referral-region'));
    });
    await image.evaluate(img => img.decode());
    const ruDownload = page.waitForEvent('download');
    await page.getByRole('button', {name: 'Сохранить PNG'}).click();
    const ruFile = await (await ruDownload).path();
    assert.equal(qrTarget(fs.readFileSync(ruFile)), 'https://ru.voltextech.net/Qa8pL4');
    report.checks.push({name: `decoded-both-referral-regions-${width}`, passed: true});
    // An additional clearly synthetic open-state example uses the real PNG renderer.
    const openImage = await page.evaluate(async () => window.__cardRenderer.privateResultCardDataUrl(
      await window.__cardRenderer.privateResultCardPng(Object.freeze({...window.__fixture,mode:'DEMO_LIVE',status:'OPEN',label:'Симуляция'})),
    ));
    fs.writeFileSync(path.join(out, `open-example-${width}.png`), Buffer.from(openImage.split(',')[1], 'base64'));
    // Revoke permission on the delivery check, after the authorized PNG has rendered.
    reads = 0; denyAt = 2;
    let leaked = false; const onDownload = () => { leaked = true; }; page.on('download', onDownload);
    await page.getByRole('button', { name: 'Сохранить PNG' }).click();
    await page.getByRole('alert').waitFor();
    await page.waitForFunction(() => window.__qaErrors.some(error => error.status === 403));
    assert.equal(reads, 2); assert.equal(leaked, false);
    report.checks.push({ name: `delivery-revocation-${width}`, passed: true });
    const matrix = await page.evaluate(() => {
      const cases = [['BTC', 'LONG', 'OPEN'], ['ETH', 'SHORT', 'CLOSED'], ['SOL', 'LONG', 'CLOSED'],
        ['XRP', 'SHORT', 'OPEN'], ['ADA', 'LONG', 'OPEN'], ['BNB', 'SHORT', 'CLOSED']];
      return cases.map(([base, side, status], i) => {
        const pnl = i % 2 ? '-123456789.12' : '123456789.12';
        const svg = window.__cardRenderer.privateResultCardSvg({...window.__fixture, symbol: base+'USDT', side, status, pnl});
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const field = name => doc.querySelector('[data-field="'+name+'"]').textContent;
        return { base, logo: !!doc.querySelector('g[aria-label="'+base+'"] svg'), side: field('side'),
          price: field('valuation-label'), sign: field('profit-number').charAt(0), bag: !!doc.querySelector('[data-artwork="money-bag"] #bag-body'),
          headerMarks: doc.querySelectorAll('[mask="url(#planet)"]').length };
      });
    });
    for (const [i, row] of matrix.entries()) {
      assert(row.logo && row.bag && row.headerMarks === 1);
      assert.equal(row.sign, i % 2 ? '-' : '+');
      assert.equal(row.side, i % 2 ? 'Short' : 'Long');
      assert.equal(row.price, [0, 3, 4].includes(i) ? 'Рыночная цена' : 'Цена выхода');
    }
    report.checks.push({name: `asset-position-matrix-${width}`, passed: true, matrix});
    await page.goto(origin+'/account');
    await page.waitForFunction(() => document.querySelector('dialog button.primary')?.disabled === false);
    const accountSvg = await image.evaluate(async img => (await fetch(img.src)).text());
    for (const value of ['ETHUSDT', 'Short', '-37.50', '-7.50', '1.250 ETH', 'История PnL недоступна']) assert(accountSvg.includes(value), value);
    assert(!/Учебная|Модельная позиция|Исторический расчёт|Расчёт по котировкам|data-field="source"/i.test(accountSvg));
    const accountDownload = page.waitForEvent('download');
    await page.getByRole('button', {name: 'Сохранить PNG'}).click();
    const accountPng = fs.readFileSync(await (await accountDownload).path());
    assert.equal(qrTarget(accountPng),'https://ru.voltextech.net/Qa8pL4');
    report.checks.push({name: `account-row-loss-open-${width}`, passed: true});
    await context.close();
  }
  report.rendererSha256 = createHash('sha256').update(fs.readFileSync(path.join(frontend, 'src/lib/privateResultCard.ts'))).digest('hex');
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  await browser?.close(); await new Promise(resolve => server ? server.close(resolve) : resolve());
});
