import { useNativeDemo } from './private-trading/useNativeDemo';
import { useSwipeTabs } from '../lib/useSwipeTabs';
const FUTURES_TAB_ORDER = ['chart', 'trade', 'positions'] as const;
const SWIPE_SKIP_CHART = { skipFrom: ['chart'] as const };
import { NativeDemoDialogs } from './private-trading/NativeDemoControls';
import { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, API_BASE } from '../lib/api';
import { useLanguage } from '../lib/i18n';
import { useFuturesPanelHeight, maxPanelHeightFor, FUTURES_PANEL_MIN_HEIGHT, FUTURES_PANEL_MAX_HEIGHT_FALLBACK, FUTURES_PANEL_KEY_STEP, effectivePanelHeight, accountExtensionPx } from '../lib/useFuturesPanelHeight';
import { installPageFirstWheel } from '../lib/futuresPageFirstWheel';
import { Nav } from '../components/Nav';
import { loadFuturesProfile } from '../lib/resultCardProfile';
import { PrivateTradingEntry } from '../components/PrivateTradingEntry';
import { FuturesTickerBar, FuturesFundingLine } from '../components/FuturesTickerBar';
import { FuturesCalculator, type CalculatorDraft } from '../components/FuturesCalculator';
import { FuturesContractDetails } from '../components/FuturesContractDetails';
import { ArchiveAccountActivity } from '../components/ArchiveTerminalDetails';
import { Calculator, ArrowLeft, CandlestickChart, ClipboardList, ReceiptText } from 'lucide-react';
import { ArchiveTopAssets } from '../components/ArchiveTopAssets';
import { FuturesPairList, FuturesPairListHandle } from '../components/FuturesPairList';
import { TerminalChart as PriceChart } from '../components/TerminalChart';
import type { ChartPositionLine } from '../lib/chartTrading';
import { FuturesReferenceBook } from '../components/FuturesReferenceBook';
import { FuturesOrderForm } from '../components/FuturesOrderForm';
import { FuturesPositionsPanel } from '../components/FuturesPositionsPanel';
import { FuturesOrdersPanel } from '../components/FuturesOrdersPanel';
import { useFuturesAccount } from '../lib/useFuturesAccount';
import { createVisibleRead } from '../lib/visibleRead';
import { FuturesExecutionProvider, REAL_FUTURES_EXECUTION } from '../lib/futuresExecution';
import { FuturesAccountSourceContext } from '../lib/futuresAccountSource';
import { useNativeFuturesExecution } from '../lib/useNativeFuturesExecution';
import { nativeDemoApi } from '../lib/nativeDemoApi';
import { pairToNativeSymbol } from '../lib/nativeFuturesAdapter';
import type { FuturesContractRules } from '../lib/futuresMath';
import { ChartTradingMenu, type ChartMenuAnchor } from '../components/ChartTradingMenu';
import { FuturesTransferModal } from '../components/FuturesTransferModal';
import { AssetsPanel } from '../components/AssetsPanel';
import { AccountPanelToggle } from '../components/AccountPanelToggle';
import { useCompactAccountPanel } from '../lib/useCompactAccountPanel';
import { isVerifiedEmptyAccountResource } from '../lib/terminalAccountPanel';
import { subscribeFuturesDepth, setFuturesDepthFallbackBase, type FuturesTrade, type FuturesDepthStatus } from '../lib/futuresDepth';

import { useFuturesReference } from '../lib/useFuturesReference';
import { rememberTradingMode } from '../lib/tradingMode';
import { useFuturesConfig } from '../lib/futuresConfigStore';
import { discoverFuturesSymbols, type FuturesUniverse } from '../lib/futuresDiscovery';
import { readFuturesSymbolCache, writeFuturesSymbolCache } from '../lib/terminalWarmCache';
import { initialFuturesPair, resolveListedFuturesPair, writeLastFuturesPair } from '../lib/futuresPairRoute';
import { TerminalMarketSwitch } from '../components/TerminalMarketSwitch';
import { resolveSwitchedPair, switchedFrom } from '../lib/terminalMarketSwitch';
import { MOBILE_TERMINAL_QUERY, useMediaQuery } from '../lib/useMediaQuery';
import './trade-terminal/TradeTerminal.css';
import './trade-terminal/FuturesTerminal.css';
import './trade-terminal/ProfessionalTerminal.css';
import './trade-terminal/ApprovedFuturesTerminal.css';
import './trade-terminal/ReferenceFuturesTerminal.css';
import './trade-terminal/TerminalPresentationPolish.css';
import './trade-terminal/FuturesStudio.css';
import './trade-terminal/FuturesDesignVariants.css';
import './trade-terminal/TerminalStudio.css';
import './trade-terminal/TerminalAccountPanel.css';
import './trade-terminal/TerminalPremium.css';
import './trade-terminal/VoltexTerminalSystem.css';
import './trade-terminal/ArchiveTerminalPreview.css';
import './trade-terminal/FuturesMobile.css';
import './trade-terminal/FuturesOrderPanelRefinement.css';
import './trade-terminal/TerminalGraphite.css';
import './trade-terminal/TerminalCalm.css';
// The phone header and trading workspace; TerminalPanelTiles (desktop tiles,
// phone tone tokens only) stays the last sheet.
import './trade-terminal/TerminalMobileHeader.css';
import './trade-terminal/FuturesMobileCompact.css';
// Bybit 1:1 geometry, type and colour (owner, 2026-10-07); TerminalPanelTiles stays last.
import './trade-terminal/FuturesBybitParity.css';
import './trade-terminal/FuturesFigmaDesktop.css';
import './trade-terminal/FuturesMobileLargeText.css';
// The account panel's draggable top edge (owner, 2026-10-21); TerminalPanelTiles stays last.
import './trade-terminal/FuturesPanelResize.css';
// The phone layout after the owner's reference (2026-11-19); TerminalPanelTiles stays last.
import './trade-terminal/FuturesMobileReference.css';
// The phone trade screen tidied: price in the instrument row, Long | Short across the width (owner, 2026-12-12); TerminalPanelTiles stays last.
import './trade-terminal/FuturesMobileTidy.css';
import './trade-terminal/TerminalPanelTiles.css';

// Hard fallback only for a browser that has never loaded Futures before.
// Returning visitors paint the last real discovered universe immediately
// from localStorage and then reconcile it with the same network calls that
// already existed — no extra request is introduced.
const CORE_SYMBOLS = ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'];

/** The pair row's height inside the terminal grid (the account panel's ceiling leaves it alone). */
const tickerHeightOf = (terminal: HTMLElement) => terminal.querySelector<HTMLElement>('.ticker-bar')?.offsetHeight ?? 56;
/** The grid's own padding and its two row gaps: what the three tracks cannot use. */
const gridChromeOf = (terminal: HTMLElement) => {
  const cs = getComputedStyle(terminal);
  const px = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  return px(cs.paddingTop) + px(cs.paddingBottom) + 2 * px(cs.rowGap || cs.gap);
};
/** How far the account panel continues below the screen's edge (the Bybit page scroll, FuturesPanelResize.css); 0 when folded or empty. */
const accountExtensionOf = (terminal: HTMLElement) => accountExtensionPx(getComputedStyle(terminal).getPropertyValue('--futures-account-extension'));
/** The terminal's height above that edge: what the chart, the pair row and the panel's visible part share.
 *  Measured against the screen, not only the terminal's box: the box is no longer held to the screen (the page
 *  scrolls), so a tall panel remembered on a large screen would otherwise keep a small window's terminal tall
 *  and hold up its own ceiling. The screen's room is the height the terminal had when it was fixed to it: the
 *  window minus what sits above the terminal and what the root keeps below it. */
const terminalRoomOf = (terminal: HTMLElement) => {
  const box = terminal.getBoundingClientRect();
  const root = terminal.parentElement?.closest<HTMLElement>('#archive-terminal-preview');
  const below = root ? Math.max(0, root.getBoundingClientRect().bottom - box.bottom) : 0;
  const screenRoom = Math.floor(window.innerHeight - (box.top + window.scrollY) - below);
  return Math.min(terminal.clientHeight - accountExtensionOf(terminal), screenRoom);
};

// Orders and their history share /futures/orders/me with different filters.
type BottomTab = 'orders' | 'positions' | 'orderHistory' | 'positionHistory' | 'assets';
const BOTTOM_TABS: { id: BottomTab; labelKey: 'trade.tabOpenOrders' | 'trade.tabOrderHistory' | 'futures.positions' | 'futures.positionHistory' | 'trade.tabAssets' }[] = [
  { id: 'orders', labelKey: 'trade.tabOpenOrders' },
  { id: 'positions', labelKey: 'futures.positions' },
  { id: 'orderHistory', labelKey: 'trade.tabOrderHistory' },
  { id: 'positionHistory', labelKey: 'futures.positionHistory' },
  { id: 'assets', labelKey: 'trade.tabAssets' },
];

/**
 * The futures terminal. Same shell as the spot terminal — `.trade-terminal`
 * and its grid, surfaces, typography and densities — with futures business
 * logic inside it: mark/index price, funding, leverage, margin mode,
 * positions. Switching Торговля <-> Фьючерсы should feel like changing
 * instrument, not application, which is why this page no longer carries the
 * separate cyan/purple palette and rounded cards it used to.
 *
 * Public reference depth follows the selected linear perpetual. Our own
 * matching engine remains the authority for order execution.
 */
export function FuturesPage() {
  const { t } = useLanguage();
  const reference = useFuturesReference();
  const [initialParams] = useSearchParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedDesign = searchParams.get('terminalDesign');
  const archivePreview = requestedDesign === null || requestedDesign === 'archive';
  const [onlyCurrentPair, setOnlyCurrentPair] = useState(false);
  const design = ['studio', 'graphite', 'focus'].includes(requestedDesign ?? '') ? requestedDesign : 'studio';
  const studio = design !== null;
  // Discover all real USDT perpetuals; execution remains restricted by config.
  // A warm symbol list is display-only and cannot grant execution permission.
  const [symbols, setSymbols] = useState<string[]>(() => readFuturesSymbolCache() ?? CORE_SYMBOLS);
  const [universe, setUniverse] = useState<FuturesUniverse | null>(null);
  // The address is what survives F5, so the address is where the selected
  // contract lives — falling back to this browser's last one, and only then
  // to BTC/USDT. See lib/futuresPairRoute.
  const [symbol, setSymbol] = useState(() => initialFuturesPair(searchParams.get('pair')));
  /**
   * Selecting a contract, everywhere. Every caller that used to call
   * `setSymbol` calls this instead, so there is ONE place that keeps the
   * three copies of "which contract" in step: React state, `?pair=` in the
   * address, and the browser's remembered last pair.
   *
   * The history entry is REPLACED rather than pushed: switching contracts
   * inside the terminal is not navigation, and pushing would turn the back
   * button into an undo list of every symbol glanced at.
   */
  const selectSymbol = useCallback((next: string) => {
    setSymbol(next);
    writeLastFuturesPair(next);
    setSearchParams((current) => {
      if (current.get('pair') === next && !current.has('from')) return current;
      const params = new URLSearchParams(current);
      params.set('pair', next);
      // A pending «Фьючерсы» hand-over (`?from=`) is answered by any selection.
      params.delete('from');
      return params;
    }, { replace: true });
  }, [setSearchParams]);
  // The catalogue reconcile below must read the CURRENT contract without
  // re-running every time it changes — the reconcile is about the venue's
  // list, not about the selection.
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  const native = useNativeDemo(symbol,selectSymbol);
  /**
   * The selected contract's quantity rules, from the engine that will
   * enforce them. Loaded once per symbol — they are static instrument
   * metadata, not a quote — and left null for a contract that has not
   * answered, which makes the order form fall back to nothing rather than
   * to a guessed step.
   */
  const [nativeContract, setNativeContract] = useState<FuturesContractRules | null>(null);
  useEffect(() => {
    if (!native.allowed) { setNativeContract(null); return; }
    let cancelled = false;
    const controller = new AbortController();
    setNativeContract(null);
    nativeDemoApi.contract(pairToNativeSymbol(symbol), controller.signal)
      .then(rules => { if (!cancelled) setNativeContract(rules); })
      .catch(() => { if (!cancelled) setNativeContract(null); });
    return () => { cancelled = true; controller.abort(); };
  }, [symbol, native.allowed]);
  /**
   * THE TERMINAL DOES NOT CHANGE — ITS ENGINE DOES.
   *
   * There is one order form, one positions table, one orders table and one
   * assets table on this page, and they are the same components for every
   * account. For the owner whose access verdict pins them to the
   * simulation engine, `useNativeFuturesExecution` supplies the account
   * state those components read and the commands their buttons send; for
   * everybody else it is null and the real execution is used, which is the
   * `api` call each component used to make inline. See lib/futuresExecution.
   */
  const nativeExecution = useNativeFuturesExecution(native, nativeContract);
  const execution = nativeExecution ?? REAL_FUTURES_EXECUTION;
  // The simulation account polls its own authoritative state, so the real
  // futures account store must not poll for it. What decides that is the
  // ENGINE SEAM itself, not a query parameter and not a second flag:
  // `nativeExecution` is non-null exactly while this account is bound to the
  // simulation engine — including while the server's verdict is still
  // 'unknown', which is deliberately fail-closed. An ordinary user's binding
  // resolves to 'ordinary', the seam goes null, and the unchanged intervals
  // resume.
  const account = useFuturesAccount(nativeExecution?{}:{ orders: 15_000, positions: 10_000 });
  /**
   * The tab strip sits in this component, one level ABOVE the replacement
   * account provider rendered below. Hooks in this component therefore see
   * the ordinary shared store even when the child terminal is native. That
   * is why the screenshot could show a real position row while the tab said
   * `Позиции (—)`: two different sources were being read on one screen.
   *
   * Use the engine's replacement account here when it exists; ordinary
   * accounts keep the exact shared-store object they used before.
   */
  const visibleAccount = nativeExecution?.account ?? account;
  const [positionsRefreshKey, setPositionsRefreshKey] = useState(0);
  const [showTransfer, setShowTransfer] = useState(false);
  // A phone opens on the trading workspace — book, ticket, then positions —
  // not on a full-screen chart the trader has to scroll past (owner,
  // 2026-10-04). The chart stays one tab away and keeps its state.
  const [mobileTab, setMobileTab] = useState<'chart' | 'trade' | 'positions'>('trade');
  const compact = useMediaQuery(MOBILE_TERMINAL_QUERY);
  /** Phone only: the account block and contract facts sit under the positions. */
  const [accountSlot, setAccountSlot] = useState<HTMLDivElement | null>(null);
  const [mobileChartTab, setMobileChartTab] = useState<'chart' | 'book'>('chart');
  const mobileScroll = useRef<Record<string, number>>({});
  const mobileTabsRef = useRef<HTMLDivElement>(null);
  const [mobileViewport, setMobileViewport] = useState<{ height: number; inset: number } | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      if (!window.matchMedia('(max-width: 900px)').matches) { setMobileViewport(null); return; }
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setMobileViewport({ height: viewport.height, inset: inset > 140 ? inset : 0 });
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  const selectMobileTab = useCallback((next: 'chart' | 'trade' | 'positions', resetScroll = false) => {
    if (!window.matchMedia('(max-width: 900px)').matches || (next === mobileTab && !resetScroll)) return;
    mobileScroll.current[mobileTab] = window.scrollY;
    setMobileTab(next);
    window.requestAnimationFrame(() => window.scrollTo({ top: resetScroll ? 0 : mobileScroll.current[next] ?? 0, behavior: 'instant' }));
  }, [mobileTab]);
  const [bottomTab, setBottomTab] = useState<BottomTab>('positions');
  /* The account panel's height on desktop: the trader drags its top edge
     (Bybit), the arrow keys move it, a double-click gives the stylesheet's
     height back. `null` = the stylesheet's own geometry. The measured values
     feed the handle's ARIA range and the drag's start/ceiling; nothing else
     reads them. */
  const panelHeight = useFuturesPanelHeight();
  const terminalRef = useRef<HTMLDivElement | null>(null);
  const bottomPanelRef = useRef<HTMLDivElement | null>(null);
  const [panelMeasured, setPanelMeasured] = useState<number>(FUTURES_PANEL_MIN_HEIGHT);
  const [panelMax, setPanelMax] = useState<number>(FUTURES_PANEL_MAX_HEIGHT_FALLBACK);
  const [panelDragging, setPanelDragging] = useState(false);
  /* The ceiling is measured BEFORE the first paint (layout effect), so a
     height remembered on a large screen is already held inside a small
     window's room when the grid first appears — never a frame of a chart
     squeezed under its 300px — and re-measured on every terminal resize.
     Heights here are the panel's part above the screen's edge: the part
     that continues below it (the Bybit page scroll) is not the trader's. */
  useLayoutEffect(() => {
    const terminal = terminalRef.current, panel = bottomPanelRef.current;
    if (!terminal || !panel || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      setPanelMeasured(Math.round(panel.getBoundingClientRect().height) - accountExtensionOf(terminal));
      setPanelMax(maxPanelHeightFor(terminalRoomOf(terminal), tickerHeightOf(terminal), gridChromeOf(terminal)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(terminal); observer.observe(panel);
    // A window that shrinks under a tall terminal need not resize the terminal itself any more.
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  /* Bybit's page scrolls as one piece: the wheel over the order column moves
     the page first, then the column's own rest (futuresPageFirstWheel.ts).
     Desktop only — on a phone the column is a tab of the page itself. */
  const orderColumnRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const column = orderColumnRef.current;
    if (!column || typeof window.matchMedia !== 'function') return;
    const desktop = window.matchMedia('(min-width: 901px)');
    return installPageFirstWheel(column, () => desktop.matches);
  }, []);
  /* What the grid gets: the remembered preference, held inside today's
     ceiling. The preference itself stays (localStorage) while a small
     window limits it, so the large screen gets its height back. */
  const panelShown = effectivePanelHeight(panelHeight.height, panelMax);
  const panelLimited = panelShown !== null && panelHeight.height !== null && panelShown < panelHeight.height;
  const resizePanelBy = useCallback((delta: number) => {
    panelHeight.set((panelShown ?? panelMeasured) + delta, panelMax);
  }, [panelHeight, panelShown, panelMeasured, panelMax]);
  const startPanelResize = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const terminal = terminalRef.current, panel = bottomPanelRef.current;
    const startY = event.clientY;
    const startHeight = panelShown ?? (panel && terminal ? Math.round(panel.getBoundingClientRect().height) - accountExtensionOf(terminal) : panelMeasured);
    const max = terminal ? maxPanelHeightFor(terminalRoomOf(terminal), tickerHeightOf(terminal), gridChromeOf(terminal)) : panelMax;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPanelDragging(true);
    const move = (e: PointerEvent) => panelHeight.set(startHeight + startY - e.clientY, max);
    const stop = () => {
      setPanelDragging(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }, [panelHeight, panelShown, panelMeasured, panelMax]);
  const accountPanel = useCompactAccountPanel(
    (bottomTab === 'orders' || bottomTab === 'positions')
      && isVerifiedEmptyAccountResource(visibleAccount.orders)
      && isVerifiedEmptyAccountResource(visibleAccount.positions),
    `futures:${bottomTab}`,
  );
  // A sideways swipe on the ticket or the positions tab moves to the neighbouring tab (2026-11-04); the chart keeps its own gestures.
  const swipeTo = useCallback((next: 'chart' | 'trade' | 'positions') => { selectMobileTab(next); if (next === 'positions') accountPanel.reveal(); }, [selectMobileTab, accountPanel]);
  useSwipeTabs(terminalRef, FUTURES_TAB_ORDER, mobileTab, swipeTo, SWIPE_SKIP_CHART);
  // `status` rides with the levels so the panel can tell "this is the book"
  // from "this WAS the book" from "we do not know" — three different things
  // that all used to render as an empty table.
  // `asOf` rides along with them: it is the LOCAL arrival time of the
  // newest accepted frame, which is the only honest way to say how old the
  // numbers on screen are. The status line reads it; the book does not.
  const [book, setBook] = useState<{ symbol: string; bids: any[]; asks: any[]; status: FuturesDepthStatus; asOf: number | null }>(
    { symbol, bids: [], asks: [], status: 'connecting', asOf: null });
  const [tape, setTape] = useState<{symbol:string;rows:FuturesTrade[]}>({symbol,rows:[]});
  /**
   * "Торговля с графика" — a CHART TOOL switch, not an account switch.
   *
   * On: a bar can be picked and the pick prices the ordinary order form.
   * Off: the pickers are hidden and any unsent pick is dropped. Nothing
   * about the account, its positions, its orders or its history depends on
   * it, and it is not persisted anywhere — it is the state of a toolbar.
   */
  const [chartTrading, setChartTrading] = useState(false);
  // A «Позиция закрыта» card on the Positions tab reads its result from the
  // closed row, so the native history is wanted while it is shown, too.
  const [closeCardHistory, setCloseCardHistory] = useState(false);
  useEffect(()=>{native.setHistoryDemand({positions:bottomTab==='positionHistory'||closeCardHistory,orders:bottomTab==='orderHistory',chart:chartTrading});},[bottomTab,chartTrading,closeCardHistory,native.setHistoryDemand]);
  /**
   * Where the chart tool menu is open, or `null` for closed.
   *
   * It used to be a checkbox pinned above the chart in every session. A
   * double click on the chart opens the same controls at the pointer and
   * costs no vertical space when they are not wanted.
   */
  const [chartMenu, setChartMenu] = useState<ChartMenuAnchor | null>(null);
  const closeChartMenu = useCallback(() => setChartMenu(null), []);
  /**
   * Was the entry picker armed when the current pointer gesture began?
   *
   * A ref, not state: it must be true at the instant the second click of a
   * double click is handled, and a state update scheduled by the first
   * click is not guaranteed to have been rendered by then.
   */
  const pickingAtGestureStart = useRef(false);
  // A menu anchored to a point on one contract's chart means nothing on
  // another's, and must not survive leaving the page either.
  useEffect(() => { setChartMenu(null); }, [symbol]);
  useEffect(() => () => setChartMenu(null), []);
  /**
   * The calculator is a panel over the terminal, not a route: it is opened
   * to answer a question about the market already on screen, and closing it
   * must leave that market exactly as it was.
   */
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  /** The last hand-over from the calculator. An UNSENT draft — see the order form. */
  const [calculatorDraft, setCalculatorDraft] = useState<(CalculatorDraft & { seq: number }) | null>(null);
  const [pickedPrice, setPickedPrice] = useState<{ symbol: string; value: string; seq: number } | null>(null);
  const pickedSeq = useRef(0);
  useEffect(() => {
    setPickedPrice(null);
  }, [symbol]);
  const pairListRef = useRef<FuturesPairListHandle>(null);
  const marketDialogRef = useRef<HTMLDialogElement>(null);
  const [desktopMarkets, setDesktopMarkets] = useState(() => window.matchMedia('(min-width: 1025px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1025px)');
    const update = () => setDesktopMarkets(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  /**
   * The market chooser: one state, one handler, two buttons.
   *
   * Both entry points in the instrument row — the list glyph and the caret
   * on BTC/USDT — call this and nothing else, so there is no second code
   * path that could drift. On desktop it toggles a chooser anchored under
   * the pair selector; below 1025px there is no rail to anchor to and the
   * existing market dialog is used instead.
   *
   * Opening does no work. No request is made, nothing is fetched, no timer
   * or animation frame is waited on: the symbol universe is already in
   * memory, the chooser mounts with the list and its field, and the field's
   * `autoFocus` puts the caret there in the SAME React commit. Click and
   * the search is already typing-ready.
   */
  const [chooserOpen, setChooserOpen] = useState(false);
  const chooserRef = useRef<HTMLDivElement>(null);
  const openMarkets = useCallback(() => {
    if (desktopMarkets) { setChooserOpen(open => !open); return; }
    marketDialogRef.current?.showModal();
    // The mobile list is mounted with the dialog long before it is shown,
    // so its autoFocus has already fired and cannot fire again.
    pairListRef.current?.focusSearch();
  }, [desktopMarkets]);

  // Crossing the breakpoint with the chooser open would leave a desktop
  // layer over a mobile layout, and the dialog and the chooser each
  // thinking they own the same "markets are open". Only one exists at a
  // time, and the desktop one is dropped the moment desktop is.
  useEffect(() => { if (!desktopMarkets) setChooserOpen(false); }, [desktopMarkets]);

  useEffect(() => {
    if (!chooserOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setChooserOpen(false); };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (chooserRef.current?.contains(target as Node)) return;
      // The entry buttons are their own toggle. Without this the outside
      // handler closed the chooser on pointerdown and the button's own
      // click re-opened it a moment later, so it could never be closed
      // from the control that opened it.
      if (target?.closest?.('[data-market-entry]')) return;
      setChooserOpen(false);
    };
    // Attached from an effect, which runs after the click that opened the
    // chooser has finished dispatching — so that click cannot close what it
    // just opened, and no first click is ever swallowed.
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [chooserOpen]);

  // One shared read of /futures/config for the whole tab — this page, the
  // order form and the ticker bar used to fetch it independently on mount,
  // three requests for one static answer. See lib/futuresConfigStore.
  const { config: futuresConfig } = useFuturesConfig();

  useEffect(() => {
    let cancelled = false;
    // Listings change on the scale of minutes/days, not ticks. Keep the
    // cached catalogue warm without downloading ~10 KB from Render every
    // minute in a terminal tab left open all day.
    const reader = createVisibleRead(async () => {
      await api.getFuturesUniverse().then(result => {
        if (!cancelled && result.available) setUniverse(result);
      });
    }, 5 * 60_000, true);
    return () => {
      cancelled = true;
      reader.stop();
    };
  }, []);

  useEffect(() => {
    const executable = futuresConfig?.symbols ?? CORE_SYMBOLS;

    if (!universe?.available) {
      // Do not replace a warm full catalogue with CORE_SYMBOLS while the
      // existing universe request is still in flight. If config arrives
      // first, only merge its executable symbols into what is already on
      // screen. Execution is STILL checked separately by FuturesOrderForm.
      if (futuresConfig) setSymbols(current => [...new Set([...executable, ...current])]);
      return;
    }

    const listed = discoverFuturesSymbols(executable, universe);
    setSymbols(listed);
    writeFuturesSymbolCache(listed);
    // Only a successfully loaded catalogue can invalidate a discovery deep
    // link. A pair it still lists is kept exactly as restored; one it no
    // longer carries falls back to BTC/USDT — and goes through
    // `selectSymbol`, so the address stops pointing at a contract that is
    // gone instead of restoring it again on the next refresh.
    // The updater itself stays PURE — React may run it twice — so the
    // address is corrected outside it, and only when the pair really moved.
    const resolved = resolveListedFuturesPair(symbolRef.current, listed);
    if (resolved !== symbolRef.current) selectSymbol(resolved);
  }, [futuresConfig, universe, selectSymbol]);

  // Same reason as the spot terminal: this page is not remounted when only
  // the query string changes, so without this a second deep-link into
  // /futures would leave the previous contract selected.
  useEffect(() => {
    const next = searchParams.get('pair');
    if (next) { setSymbol(next); writeLastFuturesPair(next); }
  }, [searchParams]);

  // Arriving at a bare `/futures` — the header link, the post-login
  // redirect — restores the remembered contract into React state above but
  // leaves the address without it. Writing it back once is what makes the
  // NEXT refresh keep that contract too, and it is a replace, so no history
  // entry is added for simply opening the terminal.
  // A pending «Фьючерсы» hand-over (`?from=`) is left for its resolver below,
  // which writes the contract back itself — seeding here would answer it
  // with the remembered contract before the venue's list is read.
  useEffect(() => {
    if (!searchParams.get('pair') && !searchParams.has('from')) selectSymbol(symbol);
    // Mount only: afterwards `selectSymbol` is the one that keeps them in step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * «Фьючерсы» from a Spot pair this browser could not vouch for arrives as
   * `?from=PAIR`. The contract on screen stays what it was until the venue's
   * own list answers: a listed pair is then selected, an unlisted one opens
   * the market chooser with a note — a Spot-only coin never becomes an
   * invented perpetual. See lib/terminalMarketSwitch.
   */
  const switchedFromSpot = switchedFrom(searchParams.get('from'));
  const [switchNote, setSwitchNote] = useState<string | null>(null);
  // Declared before the resolver so a note set in the same pass survives.
  useEffect(() => { setSwitchNote(null); }, [symbol]);
  useEffect(() => {
    if (!switchedFromSpot) return;
    const settled = Boolean(universe?.available);
    const listed = settled ? discoverFuturesSymbols(futuresConfig?.symbols ?? CORE_SYMBOLS, universe!) : symbols;
    const verdict = resolveSwitchedPair(switchedFromSpot, new Set(listed), settled);
    if (verdict === 'wait') return;
    if (verdict === 'select') { selectSymbol(switchedFromSpot); return; }
    setSearchParams(current => {
      const params = new URLSearchParams(current);
      params.delete('from');
      if (!params.get('pair')) params.set('pair', symbolRef.current);
      return params;
    }, { replace: true });
    setSwitchNote(switchedFromSpot);
    if (window.matchMedia('(min-width: 1025px)').matches) setChooserOpen(true);
    else if (marketDialogRef.current && !marketDialogRef.current.open) { marketDialogRef.current.showModal(); pairListRef.current?.focusSearch(); }
  }, [switchedFromSpot, symbols, universe, futuresConfig, setSearchParams, selectSymbol]);

  // Landing here is itself the signal that futures is this user's current
  // trading mode — see lib/tradingMode.
  useEffect(() => rememberTradingMode('futures'), []);

  // The depth module stays free of `import.meta` so it can be tested outside
  // the bundler; the page hands it the API origin the rest of the app uses.
  useEffect(() => { setFuturesDepthFallbackBase(API_BASE, false, 'https://market.voltextech.net'); }, []);

  useEffect(() => subscribeFuturesDepth(symbol, snapshot => setBook({ symbol, ...snapshot }), incoming => {
    setTape(previous => ({symbol,rows:incoming.length ? [...incoming,...(previous.symbol===symbol?previous.rows:[])]
      .filter((row,index,all)=>all.findIndex(other=>other.id===row.id)===index)
      .sort((a,b)=>b.time-a.time).slice(0,40) : []}));
  }), [symbol]);

  /** Newest execution on the selected contract, or null while unknown. */
  const tapeLastPrice = useMemo(() => {
    if (tape.symbol !== symbol) return null;
    const value = Number(tape.rows[0]?.price);
    return Number.isFinite(value) && value > 0 ? value : null;
  }, [tape, symbol]);

  /**
   * The same price the ticker prints, as a string, for surfaces that hand
   * numbers back to the engine. Kept as text on purpose: the engine parses
   * decimal strings, and a round trip through a JS number is exactly where a
   * tick-sized figure loses its last digit.
   */
  const livePrice = useMemo(() => {
    const value = tapeLastPrice ?? reference.get(symbol)?.lastPrice ?? null;
    return value === null ? null : String(value);
  }, [tapeLastPrice, reference, symbol]);

  /**
   * The open positions the chart draws, and ONLY when the chart is not
   * already drawing them from somewhere else.
   *
   * `privateTrading` gives the chart the simulation transcript, which
   * already puts an entry line on every open trade and TP/SL on the
   * selected one. LIQ is displayed only in the positions table. Handing it this list as well would draw a second entry
   * line over the first for the same position — the duplicate the brief
   * explicitly rules out. So this is the REAL engine's equivalent of that
   * path, not a second copy of it.
   *
   * Every figure travels through untouched, as the server's own string:
   * parsing it here would round it once before the chart rounds it again.
   *
   * No status filtering is needed on the protection legs. /futures/positions
   * builds them with `activeProtectionByPosition`, which selects only the
   * ARMED statuses (PENDING, FAILED — which is re-armed — and TRIGGERING).
   * An executed or cancelled trigger never reaches this list, so a TP line
   * on the chart is always a trigger that is still standing.
   */
  const chartPositionLines = useMemo<ChartPositionLine[] | undefined>(() => {
    if (nativeExecution) return undefined;
    const rows = visibleAccount.positions.data;
    if (!rows?.length) return undefined;
    return rows.map(row => ({
      id: row.id,
      symbol: row.symbol,
      side: row.side,
      entryPrice: row.entryPrice,
      liquidationPrice: row.liquidationPrice,
      takeProfit: row.protection?.takeProfit?.triggerPrice ?? null,
      stopLoss: row.protection?.stopLoss?.triggerPrice ?? null,
    }));
  }, [nativeExecution, chartTrading, visibleAccount.positions.data]);

  const handleOrderPlaced = useCallback(() => {
    setPositionsRefreshKey((k) => k + 1);
  }, []);

  // A position can only ever be opened on a listed contract (the
  // order-placement route rejects anything else outright). Clicking a symbol
  // the strip shows but futures doesn't list sends the trader to spot
  // instead of pretending a futures market exists for it.
  function handleTickerSelect(pair: string) {
    if (symbols.includes(pair)) selectSymbol(pair);
    else navigate(`/trade?pair=${encodeURIComponent(pair)}`);
  }

  return (
    <div id={archivePreview ? 'archive-terminal-preview' : undefined} className={`trade-terminal futures-terminal futures-reference terminal-studio${studio ? ' futures-studio' : ''}`} data-mobile-keyboard={Boolean(mobileViewport?.inset)}
      style={mobileViewport ? { '--mobile-viewport-height': `${mobileViewport.height}px`, '--mobile-keyboard-inset': `${mobileViewport.inset}px` } as React.CSSProperties : undefined}
      data-terminal-design={archivePreview ? 'archive' : design ?? undefined}>
      {requestedDesign && !archivePreview && <div className="terminal-design-review" role="group" aria-label="Вариант дизайна">
        {([['studio', 'A · Studio'], ['graphite', 'B · Graphite'], ['focus', 'C · Focus']] as const).map(([id, label]) =>
          <button key={id} type="button" aria-pressed={design === id} onClick={() => {
            const next = new URLSearchParams(searchParams); next.set('terminalDesign', id);
            navigate({ pathname: '/futures', search: next.toString() }, { replace: true });
          }}>{label}</button>)}
      </div>}
      {/* The strip carries this terminal's own listed perpetuals, held
          still, trimmed to what fits — and each one selects that contract
          in place through handleTickerSelect, the same path the market
          panel uses. The wallet-transfer button that used to sit in
          `rightExtra` is gone from the shared header: transfer is still
          reachable from the futures account summary in the order panel and
          from the Wallet page, neither of which costs permanent header
          space on every page of the site. */}
      <Nav
        active="/futures"
        loadProfile={loadFuturesProfile}
        rightExtra={archivePreview ? <>{!nativeExecution && <PrivateTradingEntry/>}<ArchiveAccountActivity positions={visibleAccount.positions.data?.length ?? null} orders={visibleAccount.orders.data?.length ?? null} /></> : nativeExecution ? undefined : <PrivateTradingEntry/>}
        quoteAsset={archivePreview ? symbol.split('/')[1] : undefined}
        terminalSwitch={<TerminalMarketSwitch current="futures" pair={symbol} />}
        onTickerSelect={handleTickerSelect}
        staticTicker
        tickerSymbols={symbols}
        tickerFitToWidth
        futuresReference={reference}
      />

      <FuturesExecutionProvider value={execution}>
      <FuturesAccountSourceContext.Provider value={execution.account}>
      <div className="terminal" ref={terminalRef} data-account-compact={accountPanel.compact} data-mobile-tab={mobileTab} data-mobile-chart={mobileChartTab}
        data-account-height={panelHeight.height !== null ? 'user' : undefined}
        data-account-height-limited={panelLimited ? 'true' : undefined}
        style={panelShown !== null ? ({ '--futures-account-height': `${panelShown}px` } as React.CSSProperties) : undefined}>
        {/* On a phone the calculator rides in the instrument row: the
            ticket's own heading row is not drawn there (see below). */}
        <FuturesTickerBar archive={archivePreview} symbol={symbol} onSelectSymbol={openMarkets} marketsOpen={chooserOpen} onOpenCalculator={archivePreview && !compact ? undefined : () => setCalculatorOpen(true)} />

        <div className="futures-mobile-tabs" ref={mobileTabsRef} role="tablist" aria-label={t('nav.futures')}>
          {([['chart', 'futures.chart'], ['trade', 'nav.trade'], ['positions', 'futures.positions']] as const).map(([id, label]) =>
            <button type="button" role="tab" key={id} id={`mobile-futures-${id}`}
              aria-selected={mobileTab === id} aria-controls={`mobile-futures-panel-${id}`}
              tabIndex={mobileTab === id ? 0 : -1}
              onKeyDown={event => {
                const tabs = ['chart', 'trade', 'positions'] as const;
                const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (!offset && event.key !== 'Home' && event.key !== 'End') return;
                event.preventDefault();
                const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (tabs.indexOf(id) + offset + 3) % 3];
                selectMobileTab(next);
                if (next === 'positions') accountPanel.reveal();
                mobileTabsRef.current?.querySelector<HTMLButtonElement>(`#mobile-futures-${next}`)?.focus();
              }}
              onClick={() => { selectMobileTab(id); if (id === 'positions') accountPanel.reveal(); }}>
              {/* Phone (owner reference, 2026-11-19): the three workspaces are an
                  icon switch in the instrument row. The words stay in the
                  button for a screen reader; the sheet hides them from sight. */}
              {id === 'chart' ? <CandlestickChart size={18} aria-hidden="true" /> : id === 'trade' ? <ReceiptText size={18} aria-hidden="true" /> : <ClipboardList size={18} aria-hidden="true" />}
              <b className="futures-mobile-tab-label">{t(label)}</b>{id === 'positions' && <span>{visibleAccount.positions.data?.length ?? '—'}</span>}
            </button>)}
        </div>
        <div className="futures-mobile-chart-tabs" role="group" aria-label={t('futures.chart')}>
          <button type="button" aria-pressed={mobileChartTab === 'chart'} onClick={() => setMobileChartTab('chart')}>{t('futures.chart')}</button>
          <button type="button" aria-pressed={mobileChartTab === 'book'} onClick={() => setMobileChartTab('book')}>{t('trade.orderBook')}</button>
        </div>

        <div className="main-grid">
          {/* NO PERMANENT MARKET RAIL.

              There were two ways to reach the same market list on this page:
              a 212px column standing open all day, and the chooser the two
              entry points in the instrument row open on demand. The column
              was the worse of the two — it showed a dozen of 771 markets,
              truncated their names to fit, and charged the chart 212px for
              the privilege — so it is gone and the chart has the width.

              The list glyph and the pair caret are now the only way in,
              which is why they are drawn to be seen (see .pair-markets-btn
              and .pair-arrow); losing the rail must not mean losing search.

              A LAYER, not a panel. The chooser keeps the far-left cell the
              rail used to hold, so it still opens directly under the
              instrument row and overlaps the chart rather than displacing
              it — nothing below it moves while it is open. */}
          {desktopMarkets && chooserOpen && (
            <div className="futures-market-chooser" ref={chooserRef} role="dialog" aria-modal="false" aria-label={t('nav.markets')}>
              {switchNote && <p className="terminal-switch-note" role="status">{t('terminal.noFuturesContract', { pair: switchNote })}</p>}
              <FuturesPairList
                searchable
                onDismiss={() => setChooserOpen(false)}
                symbols={symbols}
                symbol={symbol}
                onChange={next => { selectSymbol(next); setChooserOpen(false); }}
              />
            </div>
          )}
          <div id="mobile-futures-panel-chart" className="chart-area" role="region" aria-label={t('futures.chart')}>
            {/* The double click is captured on this wrapper rather than on
                the chart itself: the chart owns no dblclick handler, so
                nothing is being overridden, and stopping it here keeps a
                stray second click from reaching a drawing tool. It opens a
                menu and does nothing else — no drawing, no zoom, no pick,
                and certainly no order. */}
            <div
              className="chart-surface"
              /* The picking state, readable from the DOM. The control that
                 arms it lives in a menu that is closed by the time a bar is
                 picked, so this is how anything outside the chart — a
                 cursor rule, a QA run — can tell that a click on the chart
                 is currently a selection rather than a pan. */
              data-chart-picking={nativeExecution && native.interaction.selecting !== null ? native.interaction.selecting : undefined}
              /* THE GESTURE IS JUDGED BY THE STATE IT STARTED IN.
                 Recorded on the first press, in capture, so a control
                 inside the chart that stops the event still cannot hide
                 the gesture from this guard. */
              onPointerDownCapture={nativeExecution ? (event) => {
                if (event.detail > 1) return;
                pickingAtGestureStart.current = native.interaction.selecting !== null;
              } : undefined}
              onDoubleClick={nativeExecution ? (event) => {
                // Controls inside the chart (the drawing rail, the interval
                // and indicator buttons) keep their own double-click
                // behaviour; only the chart surface opens the menu.
                if ((event.target as HTMLElement).closest('button,select,input,a,[role=button]')) return;
                // While a bar is being chosen, the chart owns the pointer.
                // A double click's FIRST click already reaches the chart and
                // picks — so opening the menu on the second one would both
                // steal the gesture and report a state that had just
                // changed underneath it. The control stays reachable: the
                // compact trigger appears for exactly as long as the picker
                // is armed (see .chart-tools-trigger), and Esc still cancels.
                //
                // This reads the state the GESTURE began in rather than
                // `selecting` as it stands now, because by now the
                // gesture's own first click has already picked a bar and
                // disarmed the picker. Deciding on the live value made the
                // same double click open the menu or not depending on
                // whether React had re-rendered between the two clicks —
                // under load it had not, and the gesture silently did
                // nothing.
                if (pickingAtGestureStart.current) return;
                event.preventDefault();
                event.stopPropagation();
                setChartMenu({ x: event.clientX, y: event.clientY });
              } : undefined}
            >
              <PriceChart pair={symbol} chrome="terminal" drawingTools market="futures" compactTools={studio} onSelectPair={selectSymbol}
                privateTrading={nativeExecution ? native.interaction : undefined}
                positionLines={chartPositionLines} chartSettings foldHeading={false} />
              {nativeExecution && <button
                type="button"
                /* Touch has no double click. This is a compact control that
                   floats in the chart's own corner rather than a strip
                   above it, and CSS shows it only where the gesture is
                   unavailable. */
                className="chart-tools-trigger"
                aria-label={t('futures.chartTools')}
                aria-haspopup="menu"
                aria-expanded={chartMenu !== null}
                onClick={(event) => {
                  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
                  setChartMenu((open) => (open ? null : { x: box.left, y: box.bottom + 4 }));
                }}
              >
                <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <path d="M2 11.5 6 7l3 2.5L14 4" /><path d="M2 14h12" />
                </svg>
              </button>}
              {nativeExecution && <ChartTradingMenu
                anchor={chartMenu}
                enabled={chartTrading}
                picking={native.interaction.selecting !== null}
                onToggle={next => {
                  setChartTrading(next);
                  // Turning the tools off discards an UNSENT historical
                  // selection, so the next ordinary order cannot silently
                  // open in the past. Positions, orders, balance and history
                  // are account state and are not touched.
                  if (!next) native.interaction.onCancelSelection();
                }}
                onPick={native.pickEntry}
                onCancelPicking={native.interaction.onCancelSelection}
                onClose={closeChartMenu}
              />}
            </div>
          </div>

          <div className="orderbook-area repaired-futures-book">
            {/* Phone: the funding rate and its countdown head the book column,
                where the reference keeps them; the instrument row no longer
                carries a «24h +» drawer in the trade view. */}
            {compact && <FuturesFundingLine />}
            {/* No `key` here on purpose. Remounting on every contract switch
                threw away the trader's own choices — the Trades tab, the
                bids-only view, the grouping step — and forced a fresh DOM
                tree for a panel that already handles a pair change itself. */}
            <FuturesReferenceBook
              lastPrice={reference.get(symbol)?.lastPrice ?? null}
              trades={tape.symbol===symbol?tape.rows:[]}
              status={book.symbol === symbol ? book.status : 'connecting'}
              bids={book.symbol === symbol ? book.bids : []}
              asks={book.symbol === symbol ? book.asks : []}
              pair={symbol}
              /* The archive terminal draws the reference's book: the mark
                 price beside the last, the 28px pitch, and the figures held
                 to one repaint a second so they pull the eye less. The
                 feed, the tape and the order form are not held. */
              archive={archivePreview}
              markPrice={archivePreview ? reference.get(symbol)?.markPrice ?? null : undefined}
              onPickPrice={(value) => {
                pickedSeq.current += 1;
                setPickedPrice({ symbol, value, seq: pickedSeq.current });
                // The book sits beside the ticket on a phone now: picking a
                // level must not throw the trader back to the top.
                selectMobileTab('trade');
              }}
            />
          </div>

          <div id="mobile-futures-panel-trade" className="order-form-area" ref={orderColumnRef}>
            {compact ? null : archivePreview ? <div className="archive-trading-heading">
              <h2 className="reference-order-heading">{t('nav.trade')}</h2>
              <button type="button" className="archive-calculator-trigger" data-open-calculator="true" title={t('calc.title')} aria-label={t('calc.title')} onClick={() => setCalculatorOpen(true)}><Calculator size={19} /></button>
            </div> : <h2 className="reference-order-heading">{t('nav.trade')}</h2>}
            <FuturesOrderForm
              key={symbol}
              archive={archivePreview}
              symbol={symbol}
              /* The simulation engine lists every contract the terminal
                 discovers, so its universe is not the real engine's
                 execution whitelist. */
              executionEnabled={nativeExecution ? true : (futuresConfig?.symbols.includes(symbol) ?? false)}
              onPlaced={handleOrderPlaced}
              onOpenTransfer={nativeExecution ? undefined : () => setShowTransfer(true)}
              pickedPrice={pickedPrice?.symbol === symbol ? pickedPrice.value : undefined}
              pickedPriceSequence={pickedPrice?.symbol === symbol ? pickedPrice.seq : undefined}
              /* The LAST TRADED price, which is what the button beside the
                 Limit field says it fills. Mark price stays where it
                 belongs — valuing the position, not seeding an order.
                 The execution tape for THIS contract is preferred over the
                 shared ticker stream: it is the same quantity, arrives on
                 the connection the book is already using, and so is
                 available whenever the book is. */
              lastPrice={tapeLastPrice ?? reference.get(symbol)?.lastPrice ?? null}
              calculatorDraft={calculatorDraft ?? undefined}
              onOpenCalculator={() => setCalculatorOpen(true)}
              compact={compact}
              accountSlot={compact ? accountSlot : null}
            />
            {/* The contract's facts under the ticket, on the design the owner
               looks at. Read-only; the ticket above is untouched. A phone
               shows the same block under the positions instead. */}
            {archivePreview && !compact && <FuturesContractDetails symbol={symbol} />}
          </div>
        </div>

        <div id="mobile-futures-panel-positions" className="bottom-panel" ref={bottomPanelRef} data-account-compact={accountPanel.compact}>
          <div className="orders-resize-handle" role="separator" tabIndex={0} aria-label={t('futures.panelHeight')} title={t('futures.panelHeight')}
            aria-orientation="horizontal" aria-valuemin={FUTURES_PANEL_MIN_HEIGHT} aria-valuemax={panelMax} aria-valuenow={panelShown ?? panelMeasured}
            data-dragging={panelDragging || undefined} data-user-height={panelHeight.height ?? undefined} data-shown-height={panelShown ?? undefined}
            onPointerDown={startPanelResize} onDoubleClick={panelHeight.reset}
            onKeyDown={event => {
              if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); resizePanelBy(event.key === 'ArrowUp' ? FUTURES_PANEL_KEY_STEP : -FUTURES_PANEL_KEY_STEP); }
              else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); panelHeight.set(event.key === 'End' ? panelMax : FUTURES_PANEL_MIN_HEIGHT, panelMax); }
              else if (event.key === 'Escape') { event.preventDefault(); panelHeight.reset(); }
            }} />
          {/* Phone, «Ордера» screen: its own title row with the way back to the ticket. */}
          {compact && <div className="futures-mobile-orders-bar">
            <button type="button" aria-label={t('nav.trade')} onClick={() => selectMobileTab('trade', true)}><ArrowLeft size={22} aria-hidden="true" /></button>
            <strong>{t('trade.mobileTabOrders')}</strong>
          </div>}
          <div className="terminal-account-header">
          <div className="bottom-tabs" role="tablist" aria-label={t('futures.positions')}>
            {BOTTOM_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`futures-tab-${tab.id}`}
                aria-selected={bottomTab === tab.id}
                aria-controls="futures-bottom-content"
                className={`bottom-tab ${bottomTab === tab.id ? 'active' : ''}`}
                onClick={() => { setBottomTab(tab.id); accountPanel.reveal(); }}
              >
                {/* A phone names the open-orders tab «Ордера», as the Spot terminal's phone tab does. */}
                {t(compact && tab.id === 'orders' ? 'trade.mobileTabOrders' : tab.labelKey)}
                {tab.id === 'positions' && <span className="reference-tab-count">{`(${visibleAccount.positions.data?.length ?? '—'})`}</span>}
                {tab.id === 'orders' && <span className="reference-tab-count">{`(${visibleAccount.orders.data?.length ?? '—'})`}</span>}
              </button>
            ))}
          </div>
          {/* Phone: the list glyph at the end of the tab row opens the «Ордера» screen — every tab, full height. */}
          {compact && <button type="button" className="futures-mobile-orders-open" aria-label={t('trade.mobileTabOrders')} title={t('trade.mobileTabOrders')}
            onClick={() => { selectMobileTab('positions', true); accountPanel.reveal(); }}><ClipboardList size={18} aria-hidden="true" /></button>}
          {archivePreview && <label className="archive-pair-filter"><input type="checkbox" checked={!onlyCurrentPair} onChange={e => setOnlyCurrentPair(!e.target.checked)} />{t('futures.allMarkets')}</label>}
          {accountPanel.canCompact && <AccountPanelToggle compact={accountPanel.compact} onToggle={accountPanel.toggle} controls="futures-bottom-content" />}
          </div>

          <div className="bottom-content" id="futures-bottom-content" role="tabpanel" aria-labelledby={`futures-tab-${bottomTab}`} hidden={accountPanel.compact}>
            {nativeExecution&&native.historyHasMore&&<button type="button" className="bottom-tab" onClick={native.loadMoreHistory}>{t('catalogue.nextPage')}</button>}
            {bottomTab === 'positions' && (
              <FuturesPositionsPanel
                archive={archivePreview}
                mobile={compact}
                symbolFilter={archivePreview && onlyCurrentPair ? symbol : undefined}
                refreshKey={positionsRefreshKey}
                tab="open"
                leverageBusy={native.busy}
                /* The contract name in a position row selects that contract
                   in the terminal — chart, book and order form follow it,
                   the same path the market list uses. The POSITION is not
                   touched: this changes what is on screen, never what is
                   open. On mobile the chart is a separate tab, so it is
                   brought forward; `selectMobileTab` is a no-op on desktop,
                   where the chart is already visible. */
                onSelectSymbol={(next) => { selectSymbol(next); selectMobileTab('chart', true); }}
                /* «История позиций →» on the «Позиция закрыта» card opens
                   this page's own Position History tab. */
                onShowHistory={() => { setBottomTab('positionHistory'); accountPanel.reveal(); }}
                onHistoryWanted={setCloseCardHistory}
                onEditLeverage={nativeExecution?.ready ? (positionId) => {
                  const position = native.getState()?.positions.find(p => p.id === positionId && p.status === 'OPEN');
                  if (position && !native.busy) native.setDialog({ kind: 'leverage', position });
                } : undefined}
                /* «Лимитный» opens the panel's own «Закрытие по лимиту»
                   dialog for that row. The page lends it the last traded
                   price of each contract and says which contract's rules
                   `execution.contract` describes. */
                lastPrice={(pair) => (pair === symbol ? tapeLastPrice : null) ?? reference.get(pair)?.lastPrice ?? null}
                currentSymbol={symbol}
              />
            )}
            {bottomTab === 'positionHistory' && <FuturesPositionsPanel refreshKey={positionsRefreshKey} tab="history" />}
            {bottomTab === 'orders' && <FuturesOrdersPanel refreshKey={positionsRefreshKey} />}
            {bottomTab === 'orderHistory' && <FuturesOrdersPanel history refreshKey={positionsRefreshKey} />}
            {bottomTab === 'assets' && <AssetsPanel wallet="futures" refreshKey={positionsRefreshKey} />}
          </div>
        </div>
        {/* Phone: what used to follow the ticket — the account block, the
            leverage tiers and the contract facts — follows the positions,
            so the trade buttons lead straight into the trader's positions. */}
        {/* Phone, chart screen: Long and Short under the chart carry the last
            price and open the ticket. They submit nothing — the order is
            still placed with the ticket's own buttons. */}
        {compact && <div className="futures-mobile-quick" role="group" aria-label={t('nav.trade')}>
          {(['long', 'short'] as const).map(side => <button type="button" key={side} className={side} data-quick-side={side} onClick={() => selectMobileTab('trade', true)}>
            <b>{t(side === 'long' ? 'futures.long' : 'futures.short')}</b>
            <span>{livePrice ?? '—'}</span>
          </button>)}
        </div>}
        {compact && <div className="futures-mobile-extras">
          <div className="futures-mobile-account-slot" ref={setAccountSlot} />
          {archivePreview && <FuturesContractDetails symbol={symbol} />}
        </div>}
      </div>
      </FuturesAccountSourceContext.Provider>
      </FuturesExecutionProvider>
      {archivePreview && <ArchiveTopAssets symbols={symbols} onSelect={selectSymbol} />}

      {!desktopMarkets && <dialog className="reference-market-dialog" ref={marketDialogRef} aria-label={t('nav.markets')}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="reference-market-heading"><strong>{t('nav.markets')}</strong>
          <button type="button" aria-label={t('deposit.close')} onClick={() => marketDialogRef.current?.close()}>×</button>
        </div>
        {switchNote && <p className="terminal-switch-note" role="status">{t('terminal.noFuturesContract', { pair: switchNote })}</p>}
        <div className="left-panel">
          <FuturesPairList ref={pairListRef} searchable onDismiss={() => marketDialogRef.current?.close()}
            symbols={symbols} symbol={symbol} onChange={next => {
              // The same pair closes the list too, and either way the trader
              // lands on the trading workspace, not wherever the list was opened.
              selectSymbol(next); marketDialogRef.current?.close(); selectMobileTab('trade');
            }} />
        </div>
      </dialog>}
      {nativeExecution&&<NativeDemoDialogs controller={native}/>}
      {showTransfer && <FuturesTransferModal onClose={() => setShowTransfer(false)} />}
      {/* The calculator sits at the page level, not inside the ticket, because
          it is the one surface that is allowed to know the whole terminal:
          the symbol on screen, the price the trader last clicked, the tape's
          last print. It hands back a DRAFT — `setCalculatorDraft` fills the
          order form's fields and nothing else; the trader still presses the
          order button. */}
      <FuturesCalculator
        open={calculatorOpen}
        onClose={() => setCalculatorOpen(false)}
        symbol={symbol}
        initial={{
          price: (pickedPrice?.symbol === symbol ? pickedPrice.value : undefined)
            ?? livePrice ?? undefined,
          markPrice: reference.get(symbol)?.markPrice?.toString() ?? null,
        }}
        onUseValues={draft => {
          pickedSeq.current += 1;
          setCalculatorDraft({ ...draft, seq: pickedSeq.current });
          setCalculatorOpen(false);
          selectMobileTab('trade', true);
        }}
      />
    </div>
  );
}
