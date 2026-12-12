import * as browserActivity from '../browserActivity';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';
import ts from 'typescript';
import * as indicators from '../indicators';
import * as drawings from '../chartDrawings';
import * as drawingGeometry from '../drawingGeometry';
import * as chartPriceFormat from '../spotChartPriceFormat';
import * as chartTrading from '../chartTrading';

/**
 * Conditional (SL/TP trigger) orders are a SPOT-ONLY feature, and the
 * futures chart must not fetch them.
 *
 * `/orders/me?status=PENDING_TRIGGER` is the SPOT order book. There is no
 * futures conditional-order contract behind it. Before this change the
 * poll's dependencies were `[pair]` alone, so the futures terminal issued
 * an authenticated spot order request every 4 seconds for lines describing
 * a different product's orders — PR #14's QA measured ~97 in one run.
 *
 * These tests drive the REAL PriceChart through the repo's hook-stub
 * harness. The chart-init effect early-returns on a null container ref, so
 * `lightweight-charts` never runs while every data effect still does —
 * which is precisely the layer under test.
 */

const frontend = resolve(__dirname, '../../..');
const req = createRequire(resolve(frontend, 'package.json'));
const React = req('react');
const source = readFileSync(resolve(frontend, 'src/components/PriceChart.tsx'), 'utf8');

// The drawing layer is its own module. It is compiled the same way as the
// chart, against the same real drawing helpers, so the chart's imports are
// genuine; the layer component itself is never invoked by this harness.
// Its object toolbar and settings dialog are sibling components, compiled the same way.
function drawingLayer(file = 'ChartDrawingLayer') {
  const compiled = ts.transpileModule(readFileSync(resolve(frontend, `src/components/${file}.tsx`), 'utf8'), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const layer: any = {};
  new Function('require', 'exports', compiled)((name: string) => {
    if (name === '../lib/chartDrawings') return drawings;
    if (name === '../lib/drawingGeometry') return drawingGeometry;
    if (name === '../lib/drawingTemplates') return require('../drawingTemplates');
    if (name === './DrawingObjectToolbar' || name === './DrawingSettingsDialog') return drawingLayer(name.slice(2));
    return (name.endsWith('/browserActivity') ? browserActivity : req(name));
  }, layer);
  return layer;
}

const ORDER = [{
  id: 'o1', pair: 'BTC/USDT', side: 'SELL', type: 'STOP_LIMIT', status: 'PENDING_TRIGGER',
  triggerPrice: '99000.00000000', price: '98900.00000000', ocoGroupId: null,
}];
/** One URL for the chart and the open-orders panel, so the API can answer both pollers with one request. */
const OPEN_STATUSES = 'PENDING_TRIGGER,OPEN,PARTIALLY_FILLED';

function mount(props: Record<string, unknown>, overrides: Record<string, any> = {}) {
  let index = 0;
  const hooks: any[] = [];
  let effects: (() => void)[] = [];
  const cleanups: (() => void)[] = [];
  const chartOptions: any[] = [];
  const chartHarness: any = { series: [], hostEvents: new Map(), markers: [], priceLines: [], ranges: [], primitives: [], priceShift: 0, writes: 0 };

  const getMyOrders = overrides.getMyOrders ?? jest.fn().mockResolvedValue(ORDER);
  const updateOrderTrigger = overrides.updateOrderTrigger ?? jest.fn().mockResolvedValue({});
  const getExternalCandles = jest.fn().mockResolvedValue({ candles: [] });
  const api = { getMyOrders, updateOrderTrigger, getExternalCandles };

  const react = { ...React, memo: (fn: any) => fn,
    useState(initial: any) {
      const i = index++;
      if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
      return [hooks[i], (next: any) => { chartHarness.writes += 1; hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }];
    },
    useRef(initial: any) {
      const i = index++;
      if (!(i in hooks)) hooks[i] = { current: i === 0 ? containerStub(chartHarness) : initial };
      return hooks[i];
    },
    useMemo(fn: any) { return fn(); },
    useCallback(fn: any, deps: any[]) {
      const i = index++, previous = hooks[i];
      if (!previous || deps.some((v, n) => !Object.is(v, previous.deps[n]))) hooks[i] = { deps, fn };
      return hooks[i].fn;
    },
    useEffect(fn: any, deps: any[]) {
      const i = index++, previous = hooks[i];
      if (!previous || deps === undefined || deps.some((v, n) => !Object.is(v, previous.deps[n]))) {
        hooks[i] = { deps, cleanup: undefined };
        effects.push(() => { previous?.cleanup?.(); hooks[i].cleanup = fn(); cleanups[i] = hooks[i].cleanup; });
      }
    },
  };

  const compiled = ts.transpileModule(source, { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const output: any = {};
  new Function('require', 'exports', 'window', compiled)((name: string) => {
    if (name === 'react') return react;
    if (name === '../lib/api') return { api, ApiError: Error };
    if (name === '../lib/i18n') return { useLanguage: () => ({ t: (key: string) => key, lang: 'en' }) };
    // The chart library is never reached: the init effect early-returns on
    // a null container ref, which the stubbed useRef gives it.
    if (name === 'lightweight-charts') return fakeCharts(chartOptions, chartHarness);
    // The REAL modules, so drawing/indicator/format behaviour is genuine
    // rather than stubbed away: only the network and the chart library are
    // replaced.
    if (name === '../lib/indicators') return indicators;
    if (name === '../lib/chartDrawings') return drawings;
    if (name === '../lib/spotChartPriceFormat') return chartPriceFormat;
    if (name === '../lib/chartTrading') return chartTrading;
    if (name === './PrivatePositionLines') return { PrivatePositionLines: () => null };
    if (name === './ChartToolbarMenus') return { ChartToolbarMenus: () => null };
    if (name === './ChartSettingsDialog') return { ChartSettingsDialog: () => null };
    if (name === '../lib/chartSettings') return require('../chartSettings');
    if (name === '../lib/chartIndicators') return require('../chartIndicators');
    // Chart workspace (2026-10-13): the pure modules are real, the toolbar and panels are stubs.
    if (name === '../lib/chartTimeframes') return require('../chartTimeframes');
    if (name === '../lib/chartCandleSource') return require('../chartCandleSource');
    if (name === '../lib/chartWorkspace') return require('../chartWorkspace');
    if (name === '../lib/chartDerivedBars') return require('../chartDerivedBars');
    if (name === '../lib/chartCompare') return require('../chartCompare');
    if (name === '../lib/chartCandleStats') return require('../chartCandleStats');
    if (name === '../lib/chartSnapshot') return require('../chartSnapshot');
    if (name === '../lib/chartCapabilities') return require('../chartCapabilities');
    if (name === '../lib/chartViewport') return require('../chartViewport');
    if (name === '../lib/chartCandleLoaders') { const none = async () => ({ candles: [] }); return { CHART_CANDLE_LOADERS: { futures: none, spot: none, testMarket: none }, candleHistoryStart: () => undefined }; }
    if (name.startsWith('./chart-workspace/')) return new Proxy({}, { get: () => () => null });
    if (name === './ChartDrawingLayer') return drawingLayer();
    if (name === 'react-dom') return { createPortal: (children: unknown) => children };
    if (name.endsWith('.css')) return {};
    return (name.endsWith('/browserActivity') ? browserActivity : req(name));
  }, output, windowStub());

  const Component = output.PriceChart;
  let current = { ...props };
  const render = (next: Record<string, unknown> = {}) => {
    current = { ...current, ...next };
    index = 0;
    const tree = Component(current);
    const queued = effects; effects = [];
    queued.forEach((fn) => fn());
    return tree;
  };
  const unmount = () => cleanups.forEach((fn) => fn?.());
  return { render, unmount, getMyOrders, updateOrderTrigger, chartOptions, chartHarness };
}

/**
 * A fake `lightweight-charts` that is real enough for the chart to
 * initialise and for `priceToCoordinate` to answer.
 *
 * This matters: without it the SVG overlay renders no conditional-order
 * line for EITHER market (priceToY returns null with no series), and the
 * futures "no lines" assertion would pass for the wrong reason. With it,
 * spot genuinely draws lines and futures genuinely does not.
 */
function fakeCharts(chartOptions: any[] = [], harness: any) {
  const series = () => {
    const result = {
    applyOptions: () => {},
    options: () => ({ priceFormat: { type: 'price', precision: 2, minMove: 0.01 } }),
    setData: jest.fn(),
    priceScale: () => ({ applyOptions: () => {}, options: () => ({ scaleMargins: { top: 0.8, bottom: 0 } }) }),
    // A linear, invertible mapping is all the overlay needs. `priceShift`
    // stands for the chart rescaling on its own (axis drag, autoscale).
    priceToCoordinate: (price: number) => 500 + (harness.priceShift ?? 0) - price / 1000,
    coordinateToPrice: (y: number) => (500 + (harness.priceShift ?? 0) - y) * 1000,
    createPriceLine: (options: unknown) => { const line = { options, applyOptions: () => {} }; harness.priceLines.push(line); return line; },
    removePriceLine: (line: unknown) => { harness.priceLines = harness.priceLines.filter((item: unknown) => item !== line); },
  }; harness.series.push(result); return result; };
  const timeScale = {
    fitContent: () => {},
    setVisibleLogicalRange: (range: unknown) => { harness.ranges.push(range); },
    getVisibleLogicalRange: () => ({ from: 100, to: 200 }),
    options: () => ({ barSpacing: 10 }),
    subscribeVisibleTimeRangeChange: () => {},
    unsubscribeVisibleTimeRangeChange: () => {},
    // The chart subscribes more than once (the history pager and the price-scale clamp): every subscriber hears a range change.
    subscribeVisibleLogicalRangeChange: (callback: unknown) => { (harness.rangeSubscribers ||= new Set()).add(callback); harness.rangeChange = (range: unknown) => { for (const fn of [...harness.rangeSubscribers]) (fn as (r: unknown) => void)(range); }; },
    unsubscribeVisibleLogicalRangeChange: (callback: unknown) => { harness.rangeSubscribers?.delete(callback); if (!harness.rangeSubscribers?.size) harness.rangeChange = undefined; },
    coordinateToTime: () => 0,
    timeToCoordinate: () => 100,
    // The drawing layer's projection: logical bar ↔ x, and the plot width.
    coordinateToLogical: () => 0,
    logicalToCoordinate: () => 100,
    width: () => 1000,
    applyOptions: () => {},
  };
  const chart = {
    addSeries: () => series(),
    priceScale: () => ({ applyOptions: () => {} }),
    timeScale: () => timeScale,
    subscribeClick: (callback: unknown) => { harness.click = callback; },
    unsubscribeClick: () => {},
    subscribeCrosshairMove: () => {},
    unsubscribeCrosshairMove: () => {},
    resize: () => {},
    remove: () => {},
    applyOptions: () => {},
    paneSize: () => ({ width: 1100, height: 600 }),
    // The chart calls a pane primitive's `updateAllViews` on its own paints.
    panes: () => [{
      attachPrimitive: (primitive: unknown) => { harness.primitives.push(primitive); },
      detachPrimitive: (primitive: unknown) => { harness.primitives = harness.primitives.filter((item: unknown) => item !== primitive); },
    }],
  };
  return {
    createChart: (_host: unknown, options: unknown) => { chartOptions.push(options); return chart; },
    createSeriesMarkers: (_series: unknown, markers: unknown[]) => { harness.markers = markers; return { setMarkers: (next: unknown[]) => { harness.markers = next; }, detach: () => {} }; },
    ColorType: { Solid: 'solid' },
    LineStyle: { Solid: 0, Dotted: 1, Dashed: 2, LargeDashed: 3, SparseDotted: 4 },
    CrosshairMode: { Normal: 0, Magnet: 1 },
    CandlestickSeries: 'candlestick', LineSeries: 'line', AreaSeries: 'area', HistogramSeries: 'histogram',
  };
}

/** The container element the chart mounts into. */
function containerStub(harness?: any) {
  return {
    clientWidth: 1200, clientHeight: 600,
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 1200, height: 600, right: 1200, bottom: 600 }),
    addEventListener: (name: string, callback: unknown) => { harness?.hostEvents.set(name, callback); }, removeEventListener: (name: string) => { harness?.hostEvents.delete(name); },
    appendChild: () => {}, removeChild: () => {}, contains: () => false,
    querySelector: () => null, style: {},
  };
}

/** The browser surface PriceChart actually touches. Jest runs on `node`
 *  here (no jsdom), so it is provided explicitly rather than implied. */
/** Window listeners the drag gesture installs, so a test can complete it. */
const handlers = new Map<string, (e: any) => unknown>();

function windowStub() {
  const store = new Map<string, string>();
  return {
    addEventListener: (type: string, fn: any) => { handlers.set(type, fn); },
    removeEventListener: (type: string) => { handlers.delete(type); },
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
    clearInterval: (id: any) => clearInterval(id),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: any) => clearTimeout(id),
    confirm: () => false,
    prompt: () => null,
    innerWidth: 1440, innerHeight: 950,
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  };
}

/** 2026-10-13 (chart workspace): the toolbar hands its menus, timeframe
 *  strip and end slots to ChartWorkspaceControls as props, so the walk
 *  follows those slots as well as `children`. */
const SLOTS = ['children', 'menus', 'start', 'end', 'settings'];
function nodes(tree: any): any[] {
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return tree && typeof tree === 'object' ? [tree, ...SLOTS.flatMap(slot => nodes(tree.props?.[slot]))] : [];
}
/** The conditional-order overlay is a dashed <line> stroked with the
 *  stop/take colours — nothing else on the chart uses those. */
const conditionalLines = (tree: any) =>
  nodes(tree).filter((n) => n.type === 'line' && (n.props?.stroke === '#ff4d6a' || n.props?.stroke === '#00d68f'));

const flush = async () => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };

const SPOT = { pair: 'BTC/USDT', chrome: 'terminal', drawingTools: true, market: 'spot' };
const FUTURES = { pair: 'BTC/USDT', chrome: 'terminal', drawingTools: true, market: 'futures' };

describe('private chart native interaction and history', () => {
  const time = Date.UTC(2026, 8, 1, 12) / 1000;
  const candle = { time, open: 72000, high: 75000, low: 68000, close: 73000, volume: 100 };
  const interaction = () => ({ enabled: true, selecting: 'entry', trades: [], onCandleSelect: jest.fn(), onCancelSelection: jest.fn(), onTradeSelect: jest.fn() });
  const event = (chart: ReturnType<typeof mount>, extra = {}) => ({ point: { x: 100, y: 428 }, time, paneIndex: 0, seriesData: new Map([[chart.chartHarness.series[0], candle]]), ...extra });

  test('selects actual completed OHLC with viewport anchor, the bottom of the price pane included; drag, empty, other-pane and off-bar clicks cannot select or fetch', async () => {
    jest.setSystemTime(new Date('2026-09-14T12:00:00Z'));
    const state = interaction();
    const loader = jest.fn().mockResolvedValue({ candles: [candle] });
    const chart = mount({ ...FUTURES, privateTrading: state, candleLoader: loader });
    chart.render(); await flush(); chart.render();
    // The volume has its own pane on the product (2026-09-30); series[3] is the volume histogram.
    Object.assign(chart.chartHarness.series[3], { getPane: () => ({ paneIndex: () => 1 }) });
    chart.chartHarness.click(event(chart));
    expect(state.onCandleSelect).toHaveBeenCalledWith(expect.objectContaining({ symbol: 'BTCUSDT', source: 'BYBIT_LINEAR', openTime: time * 1000, closeTime: time * 1000 + 3600000, close: 73000, x: 100, y: 428 }));
    // The bar spans y 425…432: below it, above it, over no bar at all, a series of ANOTHER pane under the pointer, a click in the volume pane.
    const invalid = [event(chart, { point: { x: 100, y: 580 } }), event(chart, { point: { x: 100, y: 100 } }), event(chart, { seriesData: new Map() }), event(chart, { hoveredSeries: chart.chartHarness.series[3] }), event(chart, { paneIndex: 1 })];
    invalid.forEach(item => chart.chartHarness.click(item));
    chart.chartHarness.hostEvents.get('pointerdown')({ clientX: 100, clientY: 428, isPrimary: true });
    chart.chartHarness.hostEvents.get('pointermove')({ clientX: 140, clientY: 428 });
    chart.chartHarness.click(event(chart));
    expect(state.onCandleSelect).toHaveBeenCalledTimes(1);
    // The regression (owner, 2026-10-21, IOST/USDT 1h): the same bar drawn in the bottom fifth of the
    // price pane — y 575…582 of 600 — is a bar, not a scale, and a price-pane overlay under the pointer
    // (the SMA along a flat run of old candles; series[1] stands in) does not take the pick from it.
    chart.chartHarness.hostEvents.get('pointerdown')({ clientX: 100, clientY: 578, isPrimary: true });
    chart.chartHarness.priceShift = 150;
    chart.chartHarness.click(event(chart, { point: { x: 100, y: 578 }, hoveredSeries: chart.chartHarness.series[1] }));
    expect(state.onCandleSelect).toHaveBeenCalledTimes(2);
    expect(state.onCandleSelect).toHaveBeenLastCalledWith(expect.objectContaining({ close: 73000, x: 100, y: 578 }));
    chart.chartHarness.priceShift = 0;
    expect(loader).toHaveBeenCalledTimes(1);
    chart.unmount();
  });

  test('persistent entry markers, distinct exit markers and readonly levels use selected contract only', async () => {
    const trade = { id: 'p1', symbol: 'BTCUSDT', side: 'LONG', status: 'OPEN', leverage: 10, entryPrice: 73000, quantity: 0.01, pnl: 5, entryTime: time * 1000 + 3600000, entryModel: 'CLOSE', takeProfit: 80000, stopLoss: 65000, liquidationPrice: 60000, exits: [{ time: time * 1000 + 1, price: 74000, kind: 'PARTIAL' }] };
    const state = { ...interaction(), selecting: null, selectedTradeId: 'p1', trades: [trade, { ...trade, id: 'wrong', symbol: 'ETHUSDT' }] };
    const chart = mount({ ...FUTURES, privateTrading: state, candleLoader: jest.fn().mockResolvedValue({ candles: [candle] }) });
    chart.render(); await flush(); chart.render();
    expect(chart.chartHarness.markers.map((marker: any) => marker.id)).toEqual(['private-trade:p1|entry', 'private-trade:p1|exit:0']);
    expect(chart.chartHarness.markers[0].time).toBe(time);
    expect(chart.chartHarness.priceLines.map((line: any) => line.options.title)).toEqual(['', 'TP', 'SL']);
    expect(chart.chartHarness.priceLines[0].options).toMatchObject({price:73000,color:'#13ad75',axisLabelVisible:true});
    chart.chartHarness.click(event(chart, { hoveredInfo: { objectId: 'private-trade:p1|entry' } }));
    expect(state.onTradeSelect).toHaveBeenCalledWith('p1');
    chart.chartHarness.click(event(chart, { hoveredObjectId: 'private-trade:wrong|entry' }));
    expect(state.onTradeSelect).toHaveBeenCalledTimes(1);
    chart.unmount();
  });

  test('scroll backfill requests before first real candle and preserves viewport when prepending', async () => {
    const prior = { ...candle, time: time - 3600 };
    const loader = jest.fn().mockResolvedValueOnce({ candles: [candle] }).mockResolvedValueOnce({ candles: [prior] });
    const chart = mount({ ...FUTURES, privateTrading: interaction(), candleLoader: loader });
    chart.render(); await flush(); chart.render();
    chart.chartHarness.rangeChange({ from: 10, to: 200 });
    jest.advanceTimersByTime(181); await flush(); chart.render();
    expect(loader).toHaveBeenLastCalledWith('BTC/USDT', '1h', 520, expect.any(AbortSignal), time * 1000 - 1);
    expect(chart.chartHarness.series[0].setData.mock.calls.at(-1)[0].map((item: any) => item.time)).toEqual([prior.time, candle.time]);
    expect(chart.chartHarness.ranges.at(-1)).toEqual({ from: 101, to: 201 });
    chart.unmount();
  });

  test('near-live overlay changes never rewrite historical candles; selecting and clearing still repaint the exact bar', async () => {
    const state = { ...interaction(), selecting: null, selectedCandle: null as any };
    const chart = mount({ ...FUTURES, privateTrading: state, candleLoader: jest.fn().mockResolvedValue({ candles: [candle] }) });
    chart.render(); await flush(); chart.render();
    const series = chart.chartHarness.series[0], count = series.setData.mock.calls.length;
    for (let i = 0; i < 100; i++) chart.render({ privateTrading: { ...state, trades: [{ id:'p',symbol:'BTCUSDT',side:'LONG',status:'OPEN',entryPrice:72000,leverage:10,entryTime:time*1000,pnl:i,exits:[] }] } });
    expect(series.setData).toHaveBeenCalledTimes(count);
    const selected = { ...state, selectedCandle: { symbol:'BTCUSDT',openTime:time*1000 } };
    chart.render({privateTrading:selected});
    expect(series.setData).toHaveBeenCalledTimes(count+1);
    expect(series.setData.mock.calls.at(-1)[0]).toEqual([expect.objectContaining({time,color:'#61b9ff',open:72000,close:73000})]);
    chart.render({privateTrading:{...selected}});
    expect(series.setData).toHaveBeenCalledTimes(count+1);
    chart.render({privateTrading:state});
    expect(series.setData).toHaveBeenCalledTimes(count+2);
    expect(series.setData.mock.calls.at(-1)[0][0]).not.toHaveProperty('color');
    chart.unmount();
  });

  test('late history from a replaced pair is aborted and cannot repaint new contract', async () => {
    let resolveHistory!: (value: unknown) => void;
    const loader = jest.fn().mockResolvedValueOnce({ candles: [candle] }).mockImplementationOnce(() => new Promise(resolve => { resolveHistory = resolve; })).mockResolvedValueOnce({ candles: [{ ...candle, close: 74000 }] });
    const chart = mount({ ...FUTURES, privateTrading: interaction(), candleLoader: loader });
    chart.render(); await flush(); chart.render();
    chart.chartHarness.rangeChange({ from: 10, to: 200 }); jest.advanceTimersByTime(181); await flush();
    const oldSignal = loader.mock.calls[1][3];
    chart.render({ pair: 'ETH/USDT' }); await flush();
    resolveHistory({ candles: [{ ...candle, time: time - 100000 }] }); await flush(); chart.render();
    expect(oldSignal.aborted).toBe(true);
    expect(chart.chartHarness.series[0].setData.mock.calls.at(-1)[0]).toEqual([expect.objectContaining({ time, close: 74000 })]);
    chart.unmount();
  });
});

/**
 * `ResizeObserver`, `document` and `localStorage` are referenced as BARE
 * globals inside the component, so the `window` argument above cannot
 * supply them — this suite runs on `testEnvironment: 'node'` with no DOM.
 * Installed and removed around each test rather than leaked into others.
 */
const savedGlobals: Record<string, unknown> = {};
beforeEach(() => {
  jest.useFakeTimers();
  handlers.clear();
  for (const key of ['ResizeObserver', 'document', 'localStorage']) {
    savedGlobals[key] = (globalThis as any)[key];
  }
  (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  (globalThis as any).document = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => containerStub(),
    body: containerStub(),
    documentElement: containerStub(),
  });
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
});
afterEach(() => {
  jest.useRealTimers();
  for (const [key, value] of Object.entries(savedGlobals)) {
    if (value === undefined) delete (globalThis as any)[key];
    else (globalThis as any)[key] = value;
  }
});

describe('drawings follow the chart when it rescales on its own (owner, 2026-10-04)', () => {
  test('a chart paint that moved the price scale repaints the overlay once; an unmoved paint does not', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    expect(conditionalLines(chart.render())[0].props.y1).toBe(401);
    const [watch] = chart.chartHarness.primitives;
    expect(typeof watch?.updateAllViews).toBe('function');

    // The chart paints a crosshair move: nothing moved, nothing renders.
    let writes = chart.chartHarness.writes;
    watch.updateAllViews();
    expect(chart.chartHarness.writes).toBe(writes);

    // The price axis is dragged: the chart rescales without React hearing of it.
    chart.chartHarness.priceShift = 80;
    writes = chart.chartHarness.writes;
    watch.updateAllViews();
    expect(chart.chartHarness.writes).toBe(writes + 1);
    // Further paints of the same change ask once, not once per frame.
    watch.updateAllViews();
    expect(chart.chartHarness.writes).toBe(writes + 1);

    // The repaint uses the new scale, and that scale is now the settled one.
    expect(conditionalLines(chart.render())[0].props.y1).toBe(481);
    writes = chart.chartHarness.writes;
    watch.updateAllViews();
    expect(chart.chartHarness.writes).toBe(writes);

    chart.unmount();
    expect(chart.chartHarness.primitives).toEqual([]);
  });
});

// ── Futures: no spot conditional-order traffic at all ────────────────

describe('clean terminal chart presentation preserves chart behavior', () => {
  test.each([SPOT, FUTURES])('$market disables background grid while retaining the crosshair and default MA', props => {
    const chart = mount(props);
    const tree = chart.render();
    expect(chart.chartOptions[0].grid).toEqual({ vertLines: { visible: false }, horzLines: { visible: false } });
    expect(chart.chartOptions[0].crosshair.horzLine.color).toBe('#f0b90b');
    // Both terminals reach the state through the «Индикаторы» menu
    // (ChartToolbarMenus), which receives it as a prop; the chart workspace
    // (2026-10-13) gave Spot the same menus as Futures.
    const ma = nodes(tree).find(node => node.type === 'button' && node.key === 'ma');
    const menus = nodes(tree).find(node => Array.isArray(node.props?.indicators));
    const maOn = ma ? ma.props['aria-pressed'] : menus.props.indicators.find((i: any) => i.key === 'ma').active;
    expect(maOn).toBe(true);
    expect(Boolean(menus)).toBe(true);
    chart.unmount();
  });
  test('collapsing the rail leaves conditional order lines and indicator settings intact and exits the active drawing tool', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    const toolbar = (tree: any) => nodes(tree).find(node => node.type?.name === 'DrawToolbar');
    toolbar(chart.render()).props.onSelect('ruler');
    expect(toolbar(chart.render()).props.tool).toBe('ruler');
    toolbar(chart.render()).props.onCollapse();
    const tree = chart.render();
    expect(toolbar(tree).props.tool).toBe('cursor');
    expect(conditionalLines(tree)).toHaveLength(1);
    expect(nodes(tree).find(node => Array.isArray(node.props?.indicators)).props.indicators.find((i: any) => i.key === 'ma').active).toBe(true);
    expect(chart.updateOrderTrigger).not.toHaveBeenCalled();
    chart.unmount();
  });
});

describe('futures never touches the spot conditional-order endpoint', () => {
  test('A. getMyOrders(PENDING_TRIGGER) is never called on mount', async () => {
    const chart = mount(FUTURES);
    chart.render();
    await flush();
    expect(chart.getMyOrders).not.toHaveBeenCalled();
  });

  test('B. 60 seconds of fake timers cause zero conditional-order requests', async () => {
    const chart = mount(FUTURES);
    chart.render();
    await flush();
    for (let elapsed = 0; elapsed < 60_000; elapsed += 1000) {
      jest.advanceTimersByTime(1000);
      await flush();
    }
    // At the old 4s cadence this would have been 15 requests a minute.
    expect(chart.getMyOrders).not.toHaveBeenCalled();
  });

  test('B2. five minutes is still zero, and no timer exists to fire', async () => {
    const chart = mount(FUTURES);
    chart.render();
    await flush();
    jest.advanceTimersByTime(300_000);
    await flush();
    expect(chart.getMyOrders).not.toHaveBeenCalled();
  });

  test('B3. changing contract several times still issues nothing', async () => {
    const chart = mount(FUTURES);
    chart.render();
    await flush();
    for (const pair of ['ETH/USDT', 'SOL/USDT', 'XRP/USDT', 'BTC/USDT']) {
      chart.render({ pair });
      jest.advanceTimersByTime(5000);
      await flush();
    }
    expect(chart.getMyOrders).not.toHaveBeenCalled();
  });

  test('C. no spot conditional price lines are drawn', async () => {
    const chart = mount(FUTURES);
    const tree = chart.render();
    await flush();
    expect(conditionalLines(tree)).toHaveLength(0);
    expect(conditionalLines(chart.render())).toHaveLength(0);
  });

  test('D. updateOrderTrigger cannot be reached — the drag refuses to start', async () => {
    const chart = mount(FUTURES);
    chart.render();
    await flush();
    // There is no line to grab, and even if a caller invoked the handler
    // directly it must not arm the drag or call the endpoint.
    expect(chart.updateOrderTrigger).not.toHaveBeenCalled();
    const source2 = source;
    // The guard is the first statement of startDrag, before preventDefault.
    expect(source2).toContain('if (!spotConditionalOrders || isBrowserInactive()) return;\n      cancelOrderDragRef.current?.();\n      e.preventDefault();');
  });
});

// ── Spot: functionally identical ─────────────────────────────────────

describe('spot behaviour is unchanged', () => {
  test('E. the initial conditional-order load still happens', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    expect(chart.getMyOrders).toHaveBeenCalledTimes(1);
    expect(chart.getMyOrders).toHaveBeenCalledWith(OPEN_STATUSES);
  });

  test('F. the 4-second cadence is unchanged', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    chart.getMyOrders.mockClear();

    for (let elapsed = 0; elapsed < 60_000; elapsed += 1000) {
      jest.advanceTimersByTime(1000);
      await flush();
    }
    // 60s / 4s = 15, exactly as before.
    expect(chart.getMyOrders).toHaveBeenCalledTimes(15);
  });

  test('G. pair filtering is unchanged — only this pair draws a line', async () => {
    const getMyOrders = jest.fn().mockResolvedValue([
      ...ORDER,
      { id: 'o2', pair: 'ETH/USDT', side: 'BUY', type: 'TAKE_PROFIT_LIMIT', status: 'PENDING_TRIGGER', triggerPrice: '4000', price: '4010', ocoGroupId: null },
    ]);
    const chart = mount(SPOT, { getMyOrders });
    chart.render();
    await flush();
    // Two orders came back, one pair matches: one line.
    expect(conditionalLines(chart.render())).toHaveLength(1);
  });

  test('G2. changing pair re-requests and re-filters', async () => {
    const getMyOrders = jest.fn().mockResolvedValue([
      ...ORDER,
      { id: 'o2', pair: 'ETH/USDT', side: 'BUY', type: 'TAKE_PROFIT_LIMIT', status: 'PENDING_TRIGGER', triggerPrice: '4000', price: '4010', ocoGroupId: null },
    ]);
    const chart = mount(SPOT, { getMyOrders });
    chart.render();
    await flush();
    getMyOrders.mockClear();

    chart.render({ pair: 'ETH/USDT' });
    await flush();
    expect(getMyOrders).toHaveBeenCalledTimes(1);
    expect(conditionalLines(chart.render({ pair: 'ETH/USDT' }))).toHaveLength(1);
  });

  test('H. drag still calls updateOrderTrigger with the same payload shape', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    const tree = chart.render();
    expect(conditionalLines(tree).length).toBeGreaterThan(0);

    // The draggable label group carries the mousedown that starts the drag.
    const draggable = nodes(tree).find((n) => n.type === 'g' && typeof n.props?.onMouseDown === 'function');
    expect(draggable).toBeDefined();

    const preventDefault = jest.fn();
    draggable.props.onMouseDown({ preventDefault });
    // Spot arms the drag — futures refuses before this point (test D).
    expect(preventDefault).toHaveBeenCalled();

    // Completing the gesture calls the SAME endpoint with the same payload
    // shape: the new trigger, and the execution price moved by the original
    // trigger-to-execution gap. Both come from the untouched handler.
    const move = handlers.get('mousemove'); const up = handlers.get('mouseup');
    expect(move).toBeDefined(); expect(up).toBeDefined();
    move!({ clientY: 120 });
    await up!({ clientY: 120 });
    await flush();

    expect(chart.updateOrderTrigger).toHaveBeenCalledTimes(1);
    const [id, payload] = chart.updateOrderTrigger.mock.calls[0];
    expect(id).toBe('o1');
    // coordinateToPrice(120) = (500 - 120) * 1000 = 380000
    expect(payload.triggerPrice).toBe('380000.00000000');
    // gap = 98900 - 99000 = -100, so price = 380000 - 100
    expect(payload.price).toBe('379900.00000000');
  });

  test('H2. the drag refetches through the same spot endpoint afterwards', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    const tree = chart.render();
    chart.getMyOrders.mockClear();

    const draggable = nodes(tree).find((n) => n.type === 'g' && typeof n.props?.onMouseDown === 'function');
    draggable.props.onMouseDown({ preventDefault: jest.fn() });
    await handlers.get('mouseup')!({ clientY: 200 });
    await flush();

    // A read after the trader's own change must see the server's state, never a sibling poller's in-flight answer.
    expect(chart.getMyOrders).toHaveBeenCalledWith(OPEN_STATUSES, { fresh: true });
  });

  test('G3. the chart draws trigger orders only — an OPEN limit in the same payload is the panel\'s, not a line', async () => {
    const getMyOrders = jest.fn().mockResolvedValue([
      ...ORDER,
      { id: 'o3', pair: 'BTC/USDT', side: 'BUY', type: 'LIMIT', status: 'OPEN', triggerPrice: null, price: '90000', ocoGroupId: null },
      { id: 'o4', pair: 'BTC/USDT', side: 'BUY', type: 'STOP_LIMIT', status: 'PARTIALLY_FILLED', triggerPrice: '95000', price: '95100', ocoGroupId: null },
    ]);
    const chart = mount(SPOT, { getMyOrders });
    chart.render();
    await flush();
    expect(conditionalLines(chart.render())).toHaveLength(1);
  });

  test.each(['sleep', 'unmount', 'pair-change'])('an unfinished conditional-order drag is cancelled on %s without a later PATCH', async boundary => {
    const chart = mount(SPOT);
    chart.render(); await flush();
    const draggable = nodes(chart.render()).find(n => n.type === 'g' && typeof n.props?.onMouseDown === 'function');
    draggable.props.onMouseDown({ preventDefault: jest.fn() });
    const oldRelease = handlers.get('mouseup')!;
    expect(oldRelease).toBeDefined();
    if (boundary === 'sleep') {
      (document as any).hidden = true; document.dispatchEvent(new Event('visibilitychange'));
      expect(handlers.has('mouseup')).toBe(false);
      (document as any).hidden = false; document.dispatchEvent(new Event('visibilitychange'));
    } else if (boundary === 'unmount') chart.unmount();
    else chart.render({ pair: 'ETH/USDT' });
    // Even a release already queued by the browser cannot commit the cancelled drag.
    await oldRelease({ clientY: 120 }); await flush();
    expect(chart.updateOrderTrigger).not.toHaveBeenCalled();
    chart.unmount();
  });

  test('spot still renders lines for a real order', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    expect(conditionalLines(chart.render())).toHaveLength(1);
  });
});

// ── Stale responses ──────────────────────────────────────────────────

describe('a stale spot response cannot populate a non-spot chart', () => {
  test('I. a response in flight when the chart leaves spot is dropped', async () => {
    let resolveOrders!: (value: unknown) => void;
    const getMyOrders = jest.fn(() => new Promise((res) => { resolveOrders = res; }));
    const chart = mount(SPOT, { getMyOrders });
    chart.render();
    expect(getMyOrders).toHaveBeenCalledTimes(1);

    // Leave spot while the request is still in the air.
    chart.render({ market: 'futures' });
    await flush();

    // Now the old spot response finally lands.
    resolveOrders(ORDER);
    await flush();

    expect(conditionalLines(chart.render({ market: 'futures' }))).toHaveLength(0);
    // And nothing restarted the poll.
    getMyOrders.mockClear();
    jest.advanceTimersByTime(60_000);
    await flush();
    expect(getMyOrders).not.toHaveBeenCalled();
  });

  test('unmounting while a request is in flight commits nothing', async () => {
    let resolveOrders!: (value: unknown) => void;
    const getMyOrders = jest.fn(() => new Promise((res) => { resolveOrders = res; }));
    const chart = mount(SPOT, { getMyOrders });
    chart.render();
    chart.unmount();
    resolveOrders(ORDER);
    await flush();
    // The cleanup's `cancelled` flag is what makes this safe without
    // relying on the router remounting the component.
    expect(conditionalLines(chart.render())).toHaveLength(0);
  });

  test('leaving spot clears lines a previous spot context had drawn', async () => {
    const chart = mount(SPOT);
    chart.render();
    await flush();
    expect(conditionalLines(chart.render())).toHaveLength(1);

    chart.render({ market: 'futures' });
    await flush();
    expect(conditionalLines(chart.render({ market: 'futures' }))).toHaveLength(0);
  });
});

// ── The gate itself, and that no substitute was invented ─────────────

describe('the change is a removal, not a replacement', () => {
  test('no futures conditional-order endpoint was invented', () => {
    expect(source).not.toContain('getMyFuturesOrders');
    expect(source).not.toContain('futures/orders');
    // The only conditional-order reads are the spot ones, both gated — the
    // poll, and the fresh read after a drag — on the status set the panel
    // shares, filtered to the trigger orders.
    expect(source.match(/getMyOrders\('PENDING_TRIGGER,OPEN,PARTIALLY_FILLED'\)/g)).toHaveLength(1);
    expect(source.match(/getMyOrders\('PENDING_TRIGGER,OPEN,PARTIALLY_FILLED', \{ fresh: true \}\)/g)).toHaveLength(1);
    expect(source.match(/o\.pair === pair && o\.status === 'PENDING_TRIGGER'/g)).toHaveLength(2);
  });

  test('both call sites still pass an explicit market', () => {
    const futures = readFileSync(resolve(frontend, 'src/pages/FuturesPage.tsx'), 'utf8');
    const trade = readFileSync(resolve(frontend, 'src/pages/TradePage.tsx'), 'utf8');
    expect(futures).toContain('market="futures"');
    expect(trade).toContain('market="spot"');
  });

  test('isolated queue charts never poll account orders', async () => {
    const chart = mount({ ...FUTURES, market: 'spot', pair: 'MRVE/SIMUSDT', isolated: true });
    chart.render();
    await flush();
    jest.advanceTimersByTime(12_000);
    expect(chart.getMyOrders).not.toHaveBeenCalled();
    chart.unmount();
  });

  test('the poll effect depends on the market gate, not on pair alone', () => {
    expect(source).toContain('}, [pair, spotConditionalOrders]);');
    expect(source).toContain("const spotConditionalOrders = market === 'spot' && !isolated;");
  });
});
