import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';
import ts from 'typescript';
import * as markets from '../testMarkets';
import { ORIGINAL_PROVENANCE, ORIGINAL_REGIMES } from '../../../../src/shared/originalSimulationRegimes';
import * as listingsOrder from '../listingsOrder';
import { customerErrorText } from '../customerError';
import { positionStatus, spotOrderStatus, spotOrderType, type SpotOrderRow } from '../../components/spotOrderPresentation';
import * as orderPresentation from '../../components/spotOrderPresentation';
import { LOCALES, readDictionaries } from '../../../test-utils/i18nSource';

const frontend = resolve(__dirname, '../../..');
const req = createRequire(resolve(frontend, 'package.json'));
const React = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
const dictionaries = readDictionaries();
const now = Date.parse('2026-10-07T12:00:00Z');
const awaitingLaunch = {
  ru: 'Ожидаем подтверждения запуска рынка',
  en: 'Waiting for confirmation of the market launch',
  zh: '等待确认市场启动',
  es: 'Esperando la confirmación del lanzamiento del mercado',
  hi: 'बाज़ार शुरू होने की पुष्टि की प्रतीक्षा है',
  ja: '市場の開始確認を待っています',
  ko: '시장 시작 확인을 기다리고 있습니다',
};
const fixture: markets.TestAsset = {
  pair: 'ZQNEW/USDT', symbol: 'ZQNEW', name: 'New listing', quote: 'USDT',
  isTestAsset: true, isTradable: false, managed: true, status: 'TEST · NOT TRADABLE',
  listingArmed: true, listingAt: '2026-10-11T15:00:00Z', initialPrice: 2,
  state: { phase: 'pre-listing', lastPrice: null, openPrice24h: null, change24hPercent: null,
    high24h: null, low24h: null, volume24h: null, quoteVolume24h: null, serverTime: now },
};
function translate(lang: typeof LOCALES[number]) {
  return (key: string) => dictionaries[lang][key] ?? key;
}
function component(file: string, lang: typeof LOCALES[number], assets = [fixture], error = false) {
  const output: Record<string, any> = {};
  const imports: Record<string, unknown> = {
    '../lib/i18n': { useLanguage: () => ({ t: translate(lang), lang }), localeOf: () => lang },
    '../lib/testMarkets': markets,
    '../lib/browserActivity': {},
    '../lib/testMarketStore': { refreshTestMarket: jest.fn() },
    '../lib/testMarketCandles': {},
    '../lib/nrxMarket': { nrxListingTime: (s: string) => s },
    './CryptoIcon': { CryptoIcon: () => null },
    '../../components/ListingReminder': { ListingReminder: () => null },
    './TerminalChart': { TerminalChart: () => React.createElement('div', { 'data-chart': true }) },
    './spotOrderPresentation': orderPresentation,
    '../../lib/i18n': { useLanguage: () => ({ t: translate(lang), lang }), localeOf: () => lang },
    '../../lib/testMarketStore': { useTestMarkets: () => ({ assets, error, clockOffsetMs: 0 }) },
    '../../lib/testMarkets': markets,
    '../../lib/nrxMarket': { nrxListingTime: (s: string) => s },
    '../../lib/listingsOrder': listingsOrder,
    '../../components/CryptoIcon': { CryptoIcon: () => null },
  };
  const source = readFileSync(resolve(frontend, 'src', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require', 'exports', code)((name: string) => name.endsWith('.css') ? {} : name === './ListingCountdown' ? component('components/ListingCountdown.tsx', lang) : imports[name] ?? req(name), output);
  return output;
}
function chart(asset: markets.TestAsset | null, lang: typeof LOCALES[number] = 'ru', error = false, loaded = true) {
  const { TestMarketChart } = component('components/TestMarketTerminal.tsx', lang);
  return renderToStaticMarkup(React.createElement(TestMarketChart, { pair: asset?.pair ?? fixture.pair, asset, loaded, error, clockOffsetMs: 0 }));
}

beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue(now));
afterEach(() => jest.restoreAllMocks());

/* Owner, 2026-10-22: «забороняю такі надписи … інтерфейс має бути чистий». The market notice
   («Учебный рынок · Торговля пока недоступна» / «Рынок открыт») is gone from every listing view;
   its former wording in each language must never reach the page again. */
const FORMER_NOTICE = [
  'Учебный рынок', 'Торговля пока недоступна', 'Рынок открыт',
  'Practice market', 'Trading is currently unavailable', 'Market open',
  'Mercado de práctica', 'Trading no disponible por ahora', 'Mercado abierto',
  'अभ्यास बाज़ार', 'ट्रेडिंग अभी उपलब्ध नहीं है', 'बाज़ार खुला है',
  '練習用市場', '現在取引できません', '市場は開始しています',
  '연습용 시장', '현재 거래할 수 없습니다', '시장 개장',
  '练习市场', '交易暂不可用', '市场已开放',
];
const expectNoNotice = (html: string) => { for (const text of FORMER_NOTICE) expect(html).not.toContain(text); };

test.each(['pre-listing', 'live'] as const)('model quotes keep the existing price caption without banners (%s)', phase => {
  const asset = { ...fixture, pair: 'AITH/USDT', symbol: 'AITH', provenanceLabel: 'DEMO · SIMULATED · NO REAL TRADING', state: { ...fixture.state, phase } };
  const strip = renderToStaticMarkup(React.createElement(
    component('pages/markets-bolt/TestMarketsStrip.tsx', 'en', [asset]).TestMarketsStrip,
    { search: '', favoritesOnly: false, favorites: new Set(), onToggleFavorite: () => {}, onOpen: () => {} }));
  expect(strip).toContain('>Price<');
  expect(strip + chart(asset)).not.toMatch(/data-private-provenance|data-demo-provenance|DEMO · SIMULATED|NO REAL TRADING|SIMULATION|Model price/i);
});

describe.each(ORIGINAL_REGIMES)('future listing $id never adds warning copy', regime => {
  test.each(LOCALES)('production parser, countdown/chart and Markets strip in %s', lang => {
    for (const phase of ['pre-listing', 'live'] as const) {
      const payload = { serverTime: now, assets: [{ ...fixture, name: regime.id, provenance: ORIGINAL_PROVENANCE,
        state: { ...fixture.state, phase } }] };
      const asset = markets.parseTestMarkets(payload)!.assets[0];
      expect(asset).toMatchObject({ isTradable: false, provenance: ORIGINAL_PROVENANCE });
      expect(asset.provenanceLabel).toBeUndefined();
      const html = chart(asset, lang) + renderToStaticMarkup(React.createElement(
        component('pages/markets-bolt/TestMarketsStrip.tsx', lang, [asset]).TestMarketsStrip,
        { search: '', favoritesOnly: false, favorites: new Set(), onToggleFavorite: () => {}, onOpen: () => {} }));
      expectNoNotice(html);
      expect(html.replace(/<[^>]*>/g, ' ')).not.toMatch(/DEMO|SIMULATED|NO REAL TRADING|симуляц|Модельные данные|Реальная торговля недоступна/i);
      expect(html).not.toMatch(/data-private-provenance|data-demo-provenance/);
      expect(html).toContain(phase === 'pre-listing' ? 'role="timer"' : 'data-chart');
    }
  });
});

describe.each(LOCALES)('listing customer states in %s', lang => {
  const t = translate(lang);
  test('awaits market launch confirmation without promising trading permission', () => {
    expect(t('listing.awaitingStart')).toBe(awaitingLaunch[lang]);
  });
  test('unknown ticker parses without special-casing; technical status is never rendered', () => {
    const parsed = markets.parseTestMarkets({ serverTime: now, assets: [fixture] })!.assets[0];
    expect(parsed).toMatchObject(fixture);
    const html = chart(parsed, lang);
    expectNoNotice(html);
    expect(html).not.toContain('managed-demo-status');
    expect(html).toContain(t('listing.scheduledAt'));
    expect(html).toContain('role="timer"');
    expect(html).not.toContain(fixture.status);
    expect(html).not.toContain('listing.');
    expect(parsed.initialPrice).toBe(2);
    expect(parsed.isTradable).toBe(false);
  });
  test.each([true, false])('a live market shows its chart with no notice above it, tradable=%s', isTradable => {
    const html = chart({ ...fixture, isTradable, status: 'Prisma SQL /internal/worker', state: { ...fixture.state, phase: 'live' } }, lang);
    expectNoNotice(html);
    expect(html).not.toContain('managed-demo-status');
    expect(html).toContain('data-chart');
    expect(html).not.toMatch(/Prisma|SQL|worker|role="timer"/);
  });
  test('unarmed listing never promises a date or start', () => {
    const html = chart({ ...fixture, listingArmed: false }, lang);
    expect(html).toContain(t('listing.dateUnconfirmed'));
    expect(html).not.toContain('role="timer"');
    expect(html).not.toContain('<dt>' + t('listing.scheduledAt') + '</dt>');
  });
  test('a paused timer keeps the date and the price, hides the countdown, and never says the launch is awaited', () => {
    expect(t('listing.countdownPaused')).not.toBe('listing.countdownPaused');
    for (const time of [now, Date.parse(fixture.listingAt), Date.parse(fixture.listingAt) + 86_400_000]) {
      jest.spyOn(Date, 'now').mockReturnValue(time);
      const raw = { ...fixture, listingArmed: false, countdown: 'paused' as const, state: { ...fixture.state, serverTime: time } };
      const parsed = markets.parseTestMarkets({ serverTime: time, assets: [raw] })!.assets[0];
      expect(parsed.countdown).toBe('paused');
      const html = chart(parsed, lang);
      expect(html).toContain(t('listing.countdownPaused'));
      expect(html).toContain('data-countdown="paused"');
      expect(html).toContain('<dt>' + t('listing.scheduledAt') + '</dt>');
      expect(html).toContain('<dt>' + t('listing.initialPrice') + '</dt>');
      expect(html).not.toContain('role="timer"');
      expect(html).not.toContain(t('listing.awaitingStart'));
      expect(html).not.toContain(t('listing.dateUnconfirmed'));
      expect(html).not.toContain('listing.');
    }
    // A running timer carries the marker too, so QA can tell the two cards apart.
    expect(chart(fixture, lang)).toContain('data-countdown="running"');
  });
  describe.each(['ZQNEW', 'AITH'])('countdown boundary for %s', symbol => {
    test.each([true, false])('server phase owns the transition; tradable=%s', isTradable => {
      for (const delta of [-1, 0, 1]) for (const phase of ['pre-listing', 'live'] as const) {
        const time = Date.parse(fixture.listingAt) + delta;
        jest.spyOn(Date, 'now').mockReturnValue(time);
        const raw: markets.TestAsset = {
          ...fixture, symbol, pair: `${symbol}/USDT`, isTradable, version: 2,
          readLease: { protocol: 'aith-prelisting-v1', generation: 2, issuedAt: time, expiresAt: time + 45_000 },
          state: { ...fixture.state, phase, serverTime: time },
        };
        const original = JSON.stringify(raw);
        const parsed = markets.parseTestMarkets({ serverTime: time, assets: [raw] })!.assets[0];
        if (symbol === 'AITH' && isTradable) {
          // The real AITH publication contract forbids a tradable payload,
          // even at/after its scheduled time or when the chart is live.
          expect(parsed).toBeUndefined();
          continue;
        }
        expect(parsed).toMatchObject({ initialPrice: 2, listingAt: fixture.listingAt, version: 2, isTradable, state: { phase } });
        if (symbol === 'AITH') expect(parsed.readLease).toEqual(raw.readLease);
        const html = chart(parsed, lang);
        const waiting = phase === 'pre-listing' && delta >= 0;
        expect(html.includes(t('listing.awaitingStart'))).toBe(waiting);
        expect(html.includes('role="timer"')).toBe(phase === 'pre-listing' && delta < 0);
        expect(html.includes('data-chart')).toBe(phase === 'live');
        expectNoNotice(html);
        expect(html).not.toContain(raw.status);
        expect(JSON.stringify(raw)).toBe(original);
      }
    });
  });
  test('missing data is an explicit failure, stale data stays marked', () => {
    expect(chart(null, lang)).toContain(t('listing.loadFailed'));
    expect(chart(null, lang)).toContain('role="alert"');
    expect(chart(null, lang, false, false)).toContain(t('trade.loading'));
    expect(chart(fixture, lang, true)).toContain(t('listing.dataStale'));
    // On a live chart the stale-data alert keeps its own row; nothing else is written there.
    const stale = chart({ ...fixture, state: { ...fixture.state, phase: 'live' } }, lang, true);
    expect(stale).toContain(`<div class="managed-demo-status" role="alert">${t('listing.dataStale')}</div>`);
    expectNoNotice(stale);
    // Without that row the chart is the only child and must get the whole area (CI 2026-10-22: with the
    // old two-row grid the chart fell into the `auto` row and stayed empty on a 390px phone).
    const css = require('fs').readFileSync(require('path').resolve(__dirname, '../../components/TestMarketTerminal.css'), 'utf8');
    expect(css).toMatch(/\.managed-demo-chart \{[^}]*grid-template-rows: minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.managed-demo-chart:has\(> \.managed-demo-status\) \{ grid-template-rows: auto minmax\(0, 1fr\); \}/);
  });
  test('Markets/search/favorites share the generic presentation', () => {
    const { TestMarketsStrip } = component('pages/markets-bolt/TestMarketsStrip.tsx', lang);
    const render = (search: string, favoritesOnly: boolean, favorites: Set<string>) => renderToStaticMarkup(React.createElement(TestMarketsStrip, {
      search, favoritesOnly, favorites, onToggleFavorite: () => {}, onOpen: () => {},
    }));
    const html = render('zqnew', true, new Set([fixture.pair]));
    expect(html).toContain(fixture.pair);
    expectNoNotice(html);
    expect(html).not.toContain(fixture.status);
    expect(render('absent', false, new Set())).toBe('');
    expect(render('', true, new Set())).toBe('');
  });
});


test.each(LOCALES)('customer listing UI never renders provenance notices in %s', lang => {
  const asset = markets.parseTestMarkets({ serverTime: now, assets: [{
    ...fixture,
    provenance: { mode: 'DEMO_MODEL', withdrawable: false },
  }] })!.assets[0];
  expect(asset.provenanceLabel).toBe('DEMO · SIMULATED · NO REAL TRADING');
  const html = chart(asset, lang) + renderToStaticMarkup(React.createElement(
    component('pages/markets-bolt/TestMarketsStrip.tsx', lang, [asset]).TestMarketsStrip,
    { search: '', favoritesOnly: false, favorites: new Set(), onToggleFavorite: () => {}, onOpen: () => {} },
  ));
  expect(html).not.toMatch(/DEMO|SIMULATED|NO REAL TRADING|data-demo-provenance|data-private-provenance/i);
});

describe.each(LOCALES)('failure messages in %s', lang => {
  const t = translate(lang);
  test('unknown order/position fields never echo machine text; known refusal states retain meaning', () => {
    for (const raw of ['PRIVATE_SECRET', 'Prisma SQL', '[object Object]']) {
      expect(spotOrderStatus(raw, t)).toBe(t('trade.statusUnavailable'));
      expect(positionStatus(raw, t)).toBe(t('trade.statusUnavailable'));
      expect(spotOrderType({ type: raw } as SpotOrderRow, t)).toBe(t('trade.orderTypeUnavailable'));
    }
    expect(spotOrderStatus('REJECTED', t)).toBe(t('trade.status.REJECTED'));
    expect(spotOrderStatus('EXPIRED', t)).toBe(t('trade.status.EXPIRED'));
    expect(positionStatus('LIQUIDATED', t)).toBe(t('futures.positionStatus.LIQUIDATED'));
    expect(positionStatus('CLOSED', t)).toBe(t('futures.positionStatus.CLOSED'));
  });
  test('Spot table tooltips localize types and withhold invalid raw date/decimal fields', () => {
    const { SpotOrdersView } = component('components/SpotOrdersView.tsx', lang);
    const order = { id: 'qa', pair: 'BTC/USDT', side: 'BUY', type: 'PRIVATE_SECRET', status: 'PRIVATE_SECRET',
      price: 'NaN', triggerPrice: 'undefined', originalQuantity: '[object Object]', remainingQuantity: '1',
      createdAt: '/srv/internal.ts:123', ocoGroupId: null };
    const html = renderToStaticMarkup(React.createElement(SpotOrdersView, { orders: [order], t, history: true, locale: lang, cancelling: false }));
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/PRIVATE_SECRET|NaN|undefined|object Object|internal.ts/);
    for (const match of html.matchAll(/title="([^"]*)"/g)) expect(match[1]).not.toMatch(/PRIVATE_SECRET|NaN|undefined|object Object|internal.ts/);
    expect(html).toContain(t('trade.statusUnavailable'));
  });
  test.each([
    [401, 'serverError.signInRequired'], [403, 'serverError.forbidden'],
    [429, 'serverError.tooManyAttempts'], [500, 'serverError.unavailable'], [504, 'serverError.timeout'],
  ])('HTTP %s keeps a visible refusal', (status, key) => {
    const report = jest.fn();
    const error = Object.assign(new Error('SQL Prisma user@example.test token=secret at /api/internal.ts:1'), { status, body: { code: 'PRIVATE_SECRET', error: 'do not show' } });
    expect(customerErrorText(error, t, 'fallback', { report })).toBe(t(String(key)));
    expect(JSON.stringify(report.mock.calls)).not.toMatch(/SQL|Prisma|user@example|secret|PRIVATE_SECRET|internal.ts/);
    expect(report).toHaveBeenCalledWith({ message: 'Unmapped server failure', status });
  });
  test('network, timeout, empty response and unknown rejection do not become success', () => {
    expect(customerErrorText(new TypeError('Failed to fetch'), t, 'fallback')).toBe(t('serverError.network'));
    expect(customerErrorText(Object.assign(new Error('private details'), { name: 'TimeoutError' }), t, 'fallback', { report: () => {} })).toBe(t('serverError.timeout'));
    for (const input of [null, undefined, {}, new Error(''), new Error('[object Object] fixture DEBUG'), { body: { code: 'UNKNOWN' } }]) {
      expect(customerErrorText(input, t, t('auth.genericError'), { report: () => {} })).toBe(t('auth.genericError'));
    }
  });
  test.each(['constructor', '__proto__', 'toString'])('unknown code %s cannot resolve an inherited property as a translation', code => {
    const error = Object.assign(new Error(code), { body: { code } });
    expect(customerErrorText(error, t, t('auth.genericError'), { report: () => {} })).toBe(t('auth.genericError'));
  });
});
