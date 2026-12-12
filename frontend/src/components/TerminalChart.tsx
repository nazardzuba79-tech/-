import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PriceChart } from './PriceChart';
import type { WorkspaceFeature } from './chart-workspace/ChartWorkspaceToolbar';
import { ICONS } from './chart-workspace/chartWorkspaceIcons';
import { TradingViewAdvancedChart } from './TradingViewAdvancedChart';
import { TradingViewRulerLayer } from './TradingViewRulerLayer';
import { ChartMultiLayout } from './chart-workspace/ChartMultiLayout';
import { ChartMiniPane } from './chart-workspace/ChartMiniPane';
import { useCompareInstruments } from './chart-workspace/useCompareInstruments';
import { chartCapabilities, type ChartMarket } from '../lib/chartCapabilities';
import { CHART_CANDLE_LOADERS } from '../lib/chartCandleLoaders';
import { useLanguage } from '../lib/i18n';
import { useMediaQuery } from '../lib/useMediaQuery';
import { createChartSyncBus } from '../lib/chartSyncBus';
import { getChartWorkspace, subscribeChartWorkspace, updateChartWorkspace, type ChartWorkspaceState, type WorkspaceView } from '../lib/chartWorkspace';
import type { ChartCandleLoader, ChartPositionLine, ChartTradingInteraction } from '../lib/chartTrading';
import './TerminalChart.css';

/** Switch only the chart subtree: tickets, order families and books keep their state. */
export function TerminalChart({ pair, market='spot', compactTools=false, privateTrading, positionLines, candleLoader, isolated=false, tradingView=true, priceScaleMode, priceFormatter, pairFormatter, chartSettings=false, foldHeading=false, onSelectPair }: {
  pair:string; market?:ChartMarket; chrome?:'default'|'terminal'; drawingTools?:boolean;
  compactTools?:boolean;
  privateTrading?:ChartTradingInteraction;
  /** Open positions to draw on the price scale. See PriceChart. */
  positionLines?:ChartPositionLine[];
  candleLoader?:ChartCandleLoader;
  isolated?:boolean;
  /** False for a market TradingView does not carry (a VOLTEX test asset):
   *  its embed would show some other venue's symbol under this name. */
  tradingView?:boolean;
  /** See PriceChart. */
  priceScaleMode?:'normal'|'logarithmic';
  priceFormatter?:(price:number)=>string;
  /** The price format of ANOTHER instrument (a second pane's), where one
   *  market's instruments differ in precision (CFD: gold 2, EURUSD 5
   *  decimals). Must return a stable function per pair. */
  pairFormatter?:(pair:string)=>((price:number)=>string)|undefined;
  /** The viewer's chart settings and their gear (see PriceChart). */
  chartSettings?:boolean;
  /** Fold the «График» heading into the chart's own toolbar: one row, with
   *  the VOLTEX / TradingView switch at its right end. The heading row comes
   *  back while TradingView is shown, since that chart has no VOLTEX toolbar
   *  to carry the switch. */
  foldHeading?:boolean;
  /** The terminal's instrument switch (2026-10-13, chart workspace): a
   *  second pane's «Торговать …» hands its pair here, so the whole terminal
   *  — ticker, book, ticket — moves together and visibly. */
  onSelectPair?:(pair:string)=>void;
}) {
  const [mode,setMode]=useState<'voltex'|'tradingview'>('voltex');
  const { t }=useLanguage();
  useEffect(() => { if (privateTrading?.enabled && privateTrading.selecting) setMode('voltex'); }, [privateTrading?.enabled, privateTrading?.selecting]);
  useEffect(() => { if (privateTrading?.enabled && privateTrading.focus) setMode('voltex'); }, [privateTrading?.enabled, privateTrading?.focus?.sequence]);
  /**
   * Still read by the TradingView switch below: leaving a chart while a bar
   * is being chosen must cancel that choice rather than strand it.
   */
  const choosing = privateTrading?.enabled && privateTrading.selecting;
  const voltexShown = mode==='voltex' || !tradingView;

  // ── Chart workspace (2026-10-13) ─────────────────────────────────────────
  // The view tabs («График | Данные | Аналитика»), the pane layout, the
  // cursor / time sync bus and full screen live here, around the chart.
  const [workspace, setWorkspace] = useState<ChartWorkspaceState>(() => getChartWorkspace(market));
  useEffect(() => { setWorkspace(getChartWorkspace(market)); return subscribeChartWorkspace(market, setWorkspace); }, [market]);
  const compact = useMediaQuery('(max-width: 900px)');
  const wide = useMediaQuery('(min-width: 1200px)');
  const syncBus = useMemo(() => createChartSyncBus(), []);
  // What the main chart can do for its instrument (lib/chartCapabilities, 2026-10-14): its
  // source, its loader and its intervals. Each extra pane and each compared instrument asks
  // the same function for its own pair, so a BTC pane beside a listing reads Spot, not the listing.
  const mainCaps = useMemo(() => chartCapabilities({ market, pair, loaders: CHART_CANDLE_LOADERS, loader: candleLoader ?? null }), [market, pair, candleLoader]);
  const instruments = useCompareInstruments(market, [pair]);
  /** A pane nobody has set yet opens on another liquid instrument, so a 2- or 4-chart layout is useful at once; a choice in the pane overrides it. */
  const paneDefaults = useMemo(() => {
    // CFD: one of each kind first — the other benchmark metal, the most traded pair, oil.
    const liquid = market === 'cfd' ? ['XAGUSD', 'EURUSD', 'WTIUSD', 'XAUUSD', 'GBPUSD', 'USDJPY'] : ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'XRP/USDT', 'BNB/USDT', 'DOGE/USDT'];
    const preferred = liquid.filter(p => p !== pair && instruments.includes(p));
    return [...preferred, ...instruments.filter(p => p !== pair && !preferred.includes(p))];
  }, [instruments, pair, market]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  /**
   * Full screen is the chart shell pinned over the viewport, not the
   * browser's Fullscreen API: every chart menu and dialog is a portal into
   * document.body, and the native API would hide all of them behind the
   * fullscreen element. The ticket, the book and the page stay mounted
   * underneath; the chart keeps its state; Escape and the button leave.
   */
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false);
  const fullscreen = pseudoFullscreen;
  useEffect(() => {
    if (!pseudoFullscreen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setPseudoFullscreen(false); };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [pseudoFullscreen]);
  const toggleFullscreen = useCallback(() => setPseudoFullscreen(value => !value), []);
  const layout = voltexShown ? (wide || compact || workspace.layout <= 2 ? workspace.layout : 2) : 1;
  const effectiveLayout = (compact ? Math.min(layout, 4) : layout) as 1 | 2 | 4;
  const setView = (view: WorkspaceView) => updateChartWorkspace(market, { view });
  const viewTabs = <nav className="cw-views" role="tablist" aria-label={t('futures.chart')} data-cw-views>
    {(['chart', 'data', 'analytics'] as const).map(view => (
      <button key={view} type="button" role="tab" className="cw-view-tab" aria-selected={workspace.view === view} data-cw-view={view}
        disabled={!voltexShown && view !== 'chart'} title={!voltexShown && view !== 'chart' ? t('chart.ws.view.tvOnly') : undefined}
        onClick={() => setView(view)}>{t(`chart.ws.view.${view}`)}</button>
    ))}
  </nav>;
  const switcher = <div role="group" aria-label={t('futures.chart')} className="terminal-chart-source">
        <button type="button" aria-pressed={mode==='voltex'} onClick={()=>setMode('voltex')}>VOLTEX</button>
        {tradingView && <button type="button" aria-pressed={mode==='tradingview'} onClick={()=>{ if (choosing) privateTrading?.onCancelSelection(); setMode('tradingview'); }}>TradingView</button>}
      </div>;
  const folded = foldHeading && voltexShown;
  // Phone (owner, 2026-11-03): the heading row is not drawn over the VOLTEX
  // chart — seven rows of keys sat above the candles. Its two controls move
  // into the chart's own «•••» sheet: the view (chart / data / analytics) and
  // the source. TradingView has no VOLTEX toolbar, so while it is shown the
  // heading comes back with the switch, exactly as `foldHeading` does.
  const phoneFolded = compact && voltexShown && !folded;
  const selectTradingView = () => { if (choosing) privateTrading?.onCancelSelection(); setMode('tradingview'); };
  const sheetFeatures = useMemo<WorkspaceFeature[] | undefined>(() => {
    if (!phoneFolded) return undefined;
    const radio = (checked: boolean, label: string, testId: string, onPick: () => void, close: () => void) => (
      <button key={testId} type="button" role="menuitemradio" aria-checked={checked} className={`cw-item${checked ? ' active' : ''}`} data-cw-option={testId}
        onClick={() => { onPick(); close(); }}>
        <span className="cw-item-label">{label}</span><span className="cw-item-tick" aria-hidden="true">{checked ? ICONS.check : null}</span>
      </button>
    );
    const features: WorkspaceFeature[] = [{
      id: 'view', label: t('chart.ws.view'), icon: ICONS.chart, priority: 0, menuWidth: 260, testId: 'view',
      active: workspace.view !== 'chart', badge: workspace.view !== 'chart' ? t(`chart.ws.view.${workspace.view}`) : undefined,
      body: close => <div data-cw-view-menu>{(['chart', 'data', 'analytics'] as const).map(view => radio(workspace.view === view, t(`chart.ws.view.${view}`), `view-${view}`, () => setView(view), close))}</div>,
    }];
    if (tradingView) features.push({
      id: 'source', label: t('chart.ws.source'), priority: 0, menuWidth: 260, testId: 'source',
      body: close => <div data-cw-source-menu>{[
        radio(true, 'VOLTEX', 'source-voltex', () => setMode('voltex'), close),
        radio(false, 'TradingView', 'source-tradingview', selectTradingView, close),
      ]}</div>,
    });
    return features;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneFolded, workspace.view, tradingView, choosing, market, t]);
  const parked = compact && effectiveLayout > 1 && workspace.activePane !== 0;
  const main = <TradingViewRulerLayer>
    <PriceChart key={`${market}:${pair}`} pair={pair} chrome="terminal" drawingTools market={market} compactTools={compactTools}
      privateTrading={privateTrading} positionLines={positionLines} priceScaleMode={priceScaleMode} priceFormatter={priceFormatter}
      chartSettings={chartSettings} toolbarEnd={folded ? <>{viewTabs}{switcher}</> : undefined} sheetFeatures={sheetFeatures}
      isolated={isolated} candleLoader={mainCaps.loader} candleSource={mainCaps.source} onSelectPair={onSelectPair} syncBus={syncBus} syncId="main"
      compactLayout={compact} fullscreen={fullscreen} onFullscreen={toggleFullscreen} paused={parked || (expanded !== null && expanded !== 0)} />
  </TradingViewRulerLayer>;
  const panes = effectiveLayout > 1 ? workspace.panes.slice(0, effectiveLayout - 1).map((pane, i) => (
    <ChartMiniPane key={`pane-${i}`} index={i + 1} market={market}
      pair={pane.pair ?? paneDefaults[i] ?? null} timeframe={workspace.syncTimeframe ? workspace.timeframe : (pane.timeframe ?? workspace.timeframe)} instruments={instruments}
      // «Синхронизировать таймфрейм» (2026-10-14): one interval for every chart — a pane's pick moves the main chart, and the panes follow it.
      onChange={patch => (patch.timeframe && workspace.syncTimeframe
        ? updateChartWorkspace(market, { timeframe: patch.timeframe })
        : updateChartWorkspace(market, s => ({ panes: s.panes.map((p, k) => (k === i ? { ...p, ...patch } : p)) })))}
      onTrade={onSelectPair ? p => { onSelectPair(p); updateChartWorkspace(market, s => ({ panes: s.panes.map((x, k) => (k === i ? { ...x, pair } : x)), activePane: 0 })); setExpanded(null); } : undefined}
      syncBus={syncBus} sync={{ cursor: workspace.syncCursor, time: workspace.syncTime }}
      expanded={expanded === i + 1} onExpand={value => setExpanded(value ? i + 1 : null)} t={t}
      formatPrice={pairFormatter?.(pane.pair ?? paneDefaults[i] ?? pair) ?? priceFormatter} />
  )) : [];
  return <div ref={shellRef} className={`terminal-chart-shell${folded ? ' is-heading-folded' : ''}${phoneFolded ? ' is-heading-phone' : ''}${pseudoFullscreen ? ' is-pseudo-fullscreen' : ''}`} data-cw-fullscreen={fullscreen || undefined}>
    {!folded && !phoneFolded && <div className="terminal-chart-heading">
      {viewTabs}
      <div role="group" aria-label={t('futures.chart')}>
        {/* The "Сделка с графика" button used to sit here. It is gone from
            the UI on purpose: it duplicated a control the chart already
            offers, and it was the widest thing in this heading. Nothing
            below it changed — the picker is still armed from the chart's
            own tool menu, the two effects above still bring the VOLTEX
            chart forward while a bar is being chosen, and the TradingView
            switch still cancels an unfinished choice. */}
        <button type="button" aria-pressed={mode==='voltex'} onClick={()=>setMode('voltex')}>VOLTEX</button>
        {tradingView && <button type="button" aria-pressed={mode==='tradingview'} onClick={()=>{ if (choosing) privateTrading?.onCancelSelection(); setMode('tradingview'); }}>TradingView</button>}
      </div>
    </div>}
    {voltexShown
      ? <ChartMultiLayout layout={effectiveLayout} compact={compact} activePane={workspace.activePane} onActivePane={index => updateChartWorkspace(market, { activePane: index })}
          expanded={expanded} main={main} panes={panes} paneLabels={workspace.panes.map(p => p.pair ?? '')} mainPair={pair} t={t} />
      : <TradingViewAdvancedChart key={`${market}:${pair}`} pair={pair} market={market} />}
  </div>;
}
