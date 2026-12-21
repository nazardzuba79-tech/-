import { isRetiredMarketPair } from '../lib/testMarkets';
import { VtaSpotPanels } from '../components/VtaSpotPanels';
import { DemoSpotAssets, DemoSpotOrders } from '../components/DemoSpotPanels';
import { isDemoSpotPair, useDemoSpotMode } from '../lib/demoSpot';
import { NrxBookTabs } from '../components/NrxBookTabs';
import { isBrowserInactive, browserSetInterval, browserClearInterval, addBrowserActivityListener, removeBrowserActivityListener } from '../lib/browserActivity';

/** The market list starts folded on desktops narrower than 1366px, where the
 *  four-column grid cannot give the chart a readable plot. */
const NARROW_DESKTOP_QUERY = '(min-width: 1025px) and (max-width: 1365px)';
function startsWithMarketListFolded(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(NARROW_DESKTOP_QUERY).matches;
}

import { readSpotPublicBook } from '../lib/spotPublicMarket';
import { SampledDataNote } from '../components/SampledDataNote';
import { lazy, Suspense, useState, useEffect, useCallback, useRef } from 'react';
import type { TrainingQueue, TrainingSlot, TrainingSnapshot } from './markets-bolt/trainingSession';
import { SpotOrdersView } from '../components/SpotOrdersView';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { localeOf, useLanguage } from '../lib/i18n';
import { Nav } from '../components/Nav';
import { TickerBar } from '../components/TickerBar';
import { PairListSidebar, PairListHandle } from '../components/PairListSidebar';
import { useTrainingQueue } from './markets-bolt/useTrainingQueue';
import { useSwipeTabs } from '../lib/useSwipeTabs';

const MOBILE_TAB_ORDER = ['chart', 'trade', 'account'] as const;
const SWIPE_SKIP_CHART = { skipFrom: ['chart'] as const };
import { OrderBookPanel } from '../components/OrderBookPanel';
import { OrderForm, PickedPrice } from '../components/OrderForm';
import { TerminalChart as PriceChart } from '../components/TerminalChart';
import { OpenOrdersPanel, OpenOrdersHandle } from '../components/OpenOrdersPanel';
import { OrderHistoryPanel } from '../components/OrderHistoryPanel';
import { AssetsPanel } from '../components/AssetsPanel';
import { AccountPanelToggle } from '../components/AccountPanelToggle';
import { useCompactAccountPanel } from '../lib/useCompactAccountPanel';
import { ConnectionBanner } from '../components/ConnectionBanner';
import { CfdInstrumentList } from '../components/CfdInstrumentList';
import { CfdTickerBar } from '../components/CfdTickerBar';
import { cfdChartPriceFormatter, resolveCfdSymbol } from '../lib/cfdPresentation';
import './trade-terminal/CfdTerminal.css';
import { CfdOrderForm } from '../components/CfdOrderForm';
import { CfdPositionsPanel } from '../components/CfdPositionsPanel';
import { useCfdTickers } from '../lib/useCfdTickers';
import { useCfdPracticePositionLines } from '../lib/useCfdPracticePositions';
import { rememberTradingMode } from '../lib/tradingMode';
import { PanelLeftOpen, PanelRightOpen, ArrowLeft, CandlestickChart, ClipboardList, ReceiptText } from 'lucide-react';
import './trade-terminal/TradeTerminal.css';
import './trade-terminal/ProfessionalTerminal.css';
import './trade-terminal/MarketReferenceTerminal.css';
import './trade-terminal/TerminalPresentationPolish.css';
import './trade-terminal/TerminalStudio.css';
import './trade-terminal/TerminalAccountPanel.css';
import './trade-terminal/TerminalPremium.css';
// The one VOLTEX terminal design system, shared with the approved Futures
// composition. Imported last so its tokens win over the older market-reference
// sheets this page has carried, which is exactly the drift it exists to end.
import './trade-terminal/VoltexTerminalSystem.css';
import './trade-terminal/TerminalMobileParity.css';
import './trade-terminal/TerminalPreviewPolish.css';
import './trade-terminal/SpotCfdGraphite.css';
// The released Futures look (PR #469) on the Spot and CFD DOM: geometry, type
// and palette only, scoped to .spot-terminal / .cfd-terminal (owner, 2026-10-07).
import './trade-terminal/SpotCfdParity.css';
// CFD workspace (2026-10-15): instrument bar figures, grouped market list, market-only ticket, positions.
import './trade-terminal/CfdWorkspace.css';
import './trade-terminal/SpotMobileCompact.css';
import './trade-terminal/SpotMobilePhone.css';
import './trade-terminal/TerminalMobileHeader.css';
// Spot and CFD on a phone in the Futures phone layout (owner, 2026-11-19).
import './trade-terminal/SpotMobileReference.css';
import { BOOK_REFRESH_MS } from '../lib/bookFreshness';
import { isKnownPrivateTestMarket, isLaunchedModelPair, isManagedListingPair, isPrivateTestPair, isTestMarketPair } from '../lib/testMarkets';
import { isEdgeMarketPair } from '../lib/nrxMarket';
import { useManagedListingDiscovery, usePrivateTestMarketDiscovery, useTestMarket, TEST_MARKET_TERMINAL_INTERVAL_MS } from '../lib/testMarketStore';
import { useMarketData } from '../lib/useMarketData';
import { TestMarketChart } from '../components/TestMarketTerminal';
import { TerminalMarketSwitch } from '../components/TerminalMarketSwitch';
import { resolveSwitchedPair, switchedFrom } from '../lib/terminalMarketSwitch';

// 'tradeHistory' ("История сделок") was dropped from this bottom-tab set
// on request — it duplicated the account's own fills, which the Wallet
// page already surfaces (via the same api.getMyTrades backend endpoint,
// untouched here), and cluttered this terminal. Open Orders/Order
// History/Assets are unaffected.
type BottomTab = 'open' | 'orderHistory' | 'assets';
type MarketType = 'spot' | 'cfd';
// The book's cadence and its staleness rules live in one place, shared
// with the futures depth store and the connection banner. See bookFreshness.
const PAIR_PATTERN = /^[A-Z0-9]+\/[A-Z0-9]+$/;

const BOTTOM_TABS: { id: BottomTab; labelKey: 'trade.tabOpenOrders' | 'trade.tabOrderHistory' | 'trade.tabAssets' }[] = [
  { id: 'open', labelKey: 'trade.tabOpenOrders' },
  { id: 'orderHistory', labelKey: 'trade.tabOrderHistory' },
  { id: 'assets', labelKey: 'trade.tabAssets' },
];

const TrainingSpot = lazy(() => import('./markets-bolt/TrainingListingView').then(m => ({ default: m.TrainingListingView })));

/** Guard at the route boundary: no account/venue/market hooks run for retired NRX. */
export function RetiredMarketTradeRoute() {
  const [params] = useSearchParams();
  const pair = (params.get('pair') ?? '').trim().toUpperCase().replace(/[-_]/g, '/');
  const legacyRetired = isRetiredMarketPair(pair);
  const { archivedPairs } = useManagedListingDiscovery(!!pair && !legacyRetired && params.get('market') !== 'cfd' && !isPrivateTestPair(pair));
  if (legacyRetired || archivedPairs?.includes(pair)) return <div className="trade-terminal"><Nav active="/trade" staticTicker /><main style={{padding: '48px 20px', textAlign: 'center'}}><h1>{legacyRetired ? 'NRX/USDT' : pair}</h1><p role="status">Этот рынок удалён. Новые ордера недоступны.</p><a href="/markets">Рынки</a></main></div>;
  const listing = params.get('listing');
  if (!pair && listing && /^LQ-(?:0[1-9]|1[0-9]|20)$/.test(listing))
    return <Suspense fallback={null}><TrainingSpot id={listing} /></Suspense>;
  return <TradePage />;
}

type TrainingTerminal = { snapshot?: TrainingSnapshot | null; slot: TrainingSlot; queue: TrainingQueue; live: boolean; price: number | null; content: React.ReactNode };

export function TradePage({ training }: { training?: TrainingTerminal }) {
  const { t, lang } = useLanguage();
  const navigate = useNavigate();
  const isolated = !!training;
  const demoMode = useDemoSpotMode();
  const [searchParams, setSearchParams] = useSearchParams();
  // Lets other pages (e.g. the Wallet page's "Buy" action on a zero-balance
  // asset) deep-link straight into a specific pair via ?pair=SOL/USDT —
  // validated so a malformed value just falls back to the default instead
  // of rendering a broken pair.
  const requestedPair = isolated ? null : searchParams.get('pair');
  const [selectedPair, setPair] = useState(requestedPair && PAIR_PATTERN.test(requestedPair) ? requestedPair : 'BTC/USDT');
  const pair = training?.slot.pair ?? selectedPair;
  // Same reason as marketType below: this page is not remounted when only
  // the query string changes, so the initializer alone would leave the
  // previously selected pair active on a second deep-link into /trade (and
  // on browser back/forward between two ?pair URLs). This only fires when
  // the URL itself changes, so picking a pair in the sidebar — which
  // doesn't touch the URL — is never clobbered by it.
  useEffect(() => {
    if (requestedPair && PAIR_PATTERN.test(requestedPair)) setPair(requestedPair);
  }, [requestedPair]);
  const [book, setBook] = useState<{ pair: string; bids: any[]; asks: any[]; asOf?: number | null }>({ pair, bids: [], asks: [] });
  const [bookFeed, setBookFeed] = useState({ pair, healthy: false });
  // An upcoming listing (VOLTORA): the ordinary terminal — ticker bar, book,
  // order form — with the listing card and countdown in the chart area. Its
  // book has no depth to fetch, and the order form declines to submit until
  // trading opens. An ordinary pair subscribes to nothing here.
  // A pair not built into the code may be a managed listing (Admin → Listings):
  // one catalogue read from the market edge tells this tab. Built-in test
  // pairs and a loaded catalogue need nothing more.
  const managedCatalogue = useManagedListingDiscovery(searchParams.get('market') !== 'cfd' && !isTestMarketPair(pair) && !isPrivateTestPair(pair));
  // A History20 private test pair (VHX…/SIMUSDT) is asked of the authenticated private list only.
  const privateCatalogue = usePrivateTestMarketDiscovery(searchParams.get('market') !== 'cfd' && isPrivateTestPair(pair) && !isTestMarketPair(pair));
  const testPair = !isolated && (isTestMarketPair(pair) || (managedCatalogue.loaded && isManagedListingPair(pair)) || (privateCatalogue.loaded && isKnownPrivateTestMarket(pair)));
  // A deep link to a pair this tab cannot place yet (neither in the venue snapshot nor a built-in test
  // market) waits for whichever answers first — the shared venue snapshot (same store and cadence as the
  // ticker bar) or the listings catalogue — so a managed listing never fetches venue candles or depth.
  const venueSnapshot = useMarketData(3000);
  // A private pair this session may not open never resolves to a venue chart or book.
  const pairResolving = !isTestMarketPair(pair) && (isPrivateTestPair(pair) || (!managedCatalogue.loaded && !venueSnapshot.tickers.has(pair.toUpperCase())));
  const testMarket = useTestMarket(testPair && searchParams.get('market') !== 'cfd' ? pair : null, TEST_MARKET_TERMINAL_INTERVAL_MS);
  const [bottomTab, setBottomTab] = useState<BottomTab>('open');
  // A phone opens a tradable pair on the trading workspace — book beside
  // the ticket, open orders underneath — not on a full-screen chart (owner,
  // 2026-10-04). An upcoming listing still opens on its chart, where its
  // countdown card lives; CFD keeps its chart-first workspace. `null` means
  // "not chosen yet": the default follows the pair until the trader picks.
  const [mobileTabChoice, setMobileTab] = useState<'chart' | 'trade' | 'account' | null>(null);
  const modelPair = isLaunchedModelPair(pair);
  const modelReadable = !modelPair || (!testMarket.error && testMarket.asset?.state.phase === 'live');
  const visibleBook = book.pair === pair && modelReadable ? book : { bids: [], asks: [] };
  const displayBook = training?.live && training.snapshot ? training.snapshot : visibleBook;
  const [mobilePane, setMobilePane] = useState<'chart' | 'book' | 'markets'>('chart');
  const [sideRequest, setSideRequest] = useState<{ side: 'BUY' | 'SELL'; seq: number } | null>(null);
  const mobileTabsRef = useRef<HTMLDivElement>(null);
  const [ordersRefreshKey, setOrdersRefreshKey] = useState(0);
  // Reference chrome: the tab badge and the Cancel All action both need the
  // open-order count, which only the panel knows; the panel reports it up.
  const [openOrderCount, setOpenOrderCount] = useState<number | null>(null);
  const [accountOpenOrderCount, setAccountOpenOrderCount] = useState<number | null>(null);
  const accountPanel = useCompactAccountPanel(bottomTab === 'open' && accountOpenOrderCount === 0, `spot:${pair}:${bottomTab}`);
  const [pickedPrice, setPickedPrice] = useState<PickedPrice | null>(null);
  const openOrdersRef = useRef<OpenOrdersHandle>(null);
  const pairListRef = useRef<PairListHandle>(null);
  const [marketPanelWidth, setMarketPanelWidth] = useState(258);
  // Desktop below 1366px (1280×720 laptops, 1366px at 110–125 % zoom): the
  // four columns left the plot 126–316px wide and pushed the toolbar's gear
  // under the chart, so the market list starts folded there and the «Рынки»
  // key brings it back (2026-10-13 audit). Phones and tablets (≤1024px) have
  // their own stacked layout and keep it open.
  const [marketPanelCollapsed, setMarketPanelCollapsed] = useState(() => startsWithMarketListFolded());
  // Zooming or resizing across that edge folds or unfolds the list the same
  // way; a toggle by hand stays until the next crossing.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const narrow = window.matchMedia(NARROW_DESKTOP_QUERY);
    const onChange = (event: MediaQueryListEvent) => setMarketPanelCollapsed(event.matches);
    narrow.addEventListener('change', onChange);
    return () => narrow.removeEventListener('change', onChange);
  }, []);
  const [orderBookCollapsed, setOrderBookCollapsed] = useState(false);
  const [ordersHeight, setOrdersHeight] = useState(172);
  const bookPairRef = useRef(pair);
  const bookGenerationRef = useRef(0);
  const bookRequestRef = useRef(0);
  const bookWsVersionRef = useRef(0);
  const bookPendingRef = useRef<{ generation: number; request: number; abort: () => void } | null>(null);
  /** The pair the ladder on screen belongs to, so a remount can tell a real
   *  market change from a re-render and keep last-good in the second case. */
  const bookShownPairRef = useRef<string | null>(null);
  bookPairRef.current = pair;
  const marketResizeStart = useRef({ x: 0, width: 258 });
  // Deep-linked from the nav's Trading hover dropdown (?market=cfd) — see
  // Nav.tsx's TradeMenu. TradePage stays mounted across a /trade <-> /trade?market=cfd
  // navigation (same route, React Router doesn't remount it), so the
  // useState initializer alone only ever fires once; without this effect,
  // switching "CFD" -> "Спот" from the nav updates the URL but leaves
  // marketType — and the whole page — stuck on whatever it started as.
  const requestedMarketType: MarketType = !isolated && searchParams.get('market') === 'cfd' ? 'cfd' : 'spot';
  const privateListings = useTrainingQueue(!isolated && requestedMarketType === 'spot')?.queue;
  const [marketType, setMarketType] = useState<MarketType>(requestedMarketType);
  useEffect(() => {
    setMarketType(requestedMarketType);
    setMobileTab(null);
    setMobilePane('chart');
  }, [requestedMarketType]);
  // A phone opens on Trade where there is something to trade (owner,
  // 2026-10-04). The chart stays first for CFD, for a listing still counting
  // down, and for a display-only test market whose ticket only refuses.
  const prelisting = testPair && testMarket.asset?.state.phase !== 'live';
  const displayOnly = isolated || isLaunchedModelPair(pair) || (testPair && testMarket.asset?.isTradable === false);
  const mobileTab = mobileTabChoice ?? (marketType === 'cfd' || prelisting || displayOnly ? 'chart' : 'trade');
  // A sideways swipe on the ticket or the account tab moves to the neighbouring tab (2026-11-04); the chart keeps its own gestures.
  const terminalSwipeRef = useRef<HTMLDivElement>(null);
  // Landing here is the signal that spot is this user's current trading
  // mode — see lib/tradingMode.
  useEffect(() => rememberTradingMode('spot'), []);
  // ?symbol= alongside ?market=cfd, so a CFD row on the homepage or in the
  // market overview opens the instrument it names rather than always
  // landing on gold. Validated against the instruments the backend
  // actually lists (below) — an unknown symbol falls back rather than
  // selecting an instrument that does not exist.
  const [cfdSymbol, setCfdSymbol] = useState(searchParams.get('symbol')?.toUpperCase() || 'XAUUSD');
  const { tickers: cfdTickers, configured: cfdConfigured, loadError: cfdLoadError, reload: reloadCfd } = useCfdTickers(marketType === 'cfd');
  // Same reason as marketType above: this page is not remounted when only
  // the query string changes, so a second CFD deep-link would otherwise
  // leave the previously selected instrument active.
  useEffect(() => {
    const requested = searchParams.get('symbol')?.toUpperCase();
    setCfdSymbol(requested || 'XAUUSD');
  }, [searchParams]);
  const selectedCfdSymbol = resolveCfdSymbol(cfdSymbol, cfdTickers);
  const cfdTicker = cfdTickers.find((t) => t.symbol === selectedCfdSymbol);
  // Practice entries on the chart: the fill price only (the practice has no liquidation engine, so no liquidation line).
  const cfdPositionLines = useCfdPracticePositionLines(marketType === 'cfd');
  const selectCfdSymbol = (next: string) => {
    setCfdSymbol(next);
    setSearchParams(current => {
      const params = new URLSearchParams(current);
      params.set('market', 'cfd');
      params.set('symbol', next);
      return params;
    }, { replace: true });
  };

  /**
   * «Спот» from a contract the shared snapshot did not list arrives as
   * `?from=PAIR`: the pair on screen stays until the Spot snapshot and the
   * listings catalogue answer, then the pair is selected, or the market list
   * opens with a note. A perpetual-only contract never becomes an invented
   * Spot pair. See lib/terminalMarketSwitch.
   */
  const switchedFromFutures = isolated ? null : switchedFrom(searchParams.get('from'));
  const [switchNote, setSwitchNote] = useState<string | null>(null);
  useEffect(() => { setSwitchNote(null); }, [pair]);
  useEffect(() => {
    if (!switchedFromFutures || searchParams.get('market') === 'cfd') return;
    const listed = { has: (candidate: string) => venueSnapshot.tickers.has(candidate) || isTestMarketPair(candidate) || (managedCatalogue.loaded && isManagedListingPair(candidate)) };
    const verdict = resolveSwitchedPair(switchedFromFutures, listed, venueSnapshot.tickers.size > 0 && managedCatalogue.loaded);
    if (verdict === 'wait') return;
    if (verdict === 'select') { selectSpotPair(switchedFromFutures); return; }
    setSearchParams(current => { const params = new URLSearchParams(current); params.delete('from'); return params; }, { replace: true });
    setSwitchNote(switchedFromFutures);
    openPairSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [switchedFromFutures, venueSnapshot.tickers, managedCatalogue.loaded]);

  // The visible order book mirrors Kraken's real depth for a live, populated
  // look — actual order matching always happens on our own internal book
  // (see OrderForm), this is display only.
  const refreshBook = useCallback(() => {
    if (isolated || bookPairRef.current !== pair || marketType !== 'spot' || isBrowserInactive()) return;
    const generation = bookGenerationRef.current;
    // A slow fallback must finish instead of being invalidated by every 2s
    // poll. A new pair/generation can still start immediately while its old
    // request settles; that old promise may not unlock the newer request.
    if (bookPendingRef.current?.generation === generation) return;
    const request = ++bookRequestRef.current;
    const controller = new AbortController();
    let timedOut = false;
    // Same twelve-second public-read deadline as PriceChart. A hung display
    // request must release its lock so the next normal poll can recover.
    const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 12_000);
    const pending = { generation, request, abort: () => { clearTimeout(timeout); controller.abort(); } };
    bookPendingRef.current = pending;
    const wsVersion = bookWsVersionRef.current;
    readSpotPublicBook(pair, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (bookPairRef.current === pair && generation === bookGenerationRef.current && request === bookRequestRef.current && wsVersion === bookWsVersionRef.current) {
          setBook({ pair, bids: res.bids, asks: res.asks, asOf: res.asOf });
          setBookFeed({ pair, healthy: res.status !== 'unavailable' });
        }
      })
      .catch(() => {
        if (controller.signal.aborted && !timedOut) return;
        if (bookPairRef.current === pair && generation === bookGenerationRef.current && request === bookRequestRef.current && wsVersion === bookWsVersionRef.current) {
          // Keep the last confirmed ladder and observation time visible.
          setBookFeed({ pair, healthy: false });
        }
      })
      .finally(() => {
        clearTimeout(timeout);
        if (bookPendingRef.current === pending) bookPendingRef.current = null;
      });
  }, [pair, marketType, isolated]);

  // Local VTA depth follows the canonical 10s tick; venue snapshots stay at 60s.
  const bookLive = !isolated && modelReadable && (!testPair || testMarket.asset?.state.phase === 'live');
  useEffect(() => {
    bookGenerationRef.current += 1;
    if (bookShownPairRef.current !== pair) {
      setBook({ pair, bids: [], asks: [], asOf: null });setPickedPrice(null);bookShownPairRef.current=pair;
    }
    if (marketType !== 'spot' || !bookLive || pairResolving) return;
    refreshBook();
    const timer=browserSetInterval(()=>{if(!isBrowserInactive())refreshBook();},testPair ? 10_000 : 60_000);
    const stopRequest=()=>{bookGenerationRef.current++;const pending=bookPendingRef.current;bookPendingRef.current=null;pending?.abort();};
    const visible=()=>{if(isBrowserInactive())stopRequest();else refreshBook();};
    addBrowserActivityListener(visible);
    return()=>{stopRequest();browserClearInterval(timer);removeBrowserActivityListener(visible);};
  }, [pair,marketType,refreshBook,bookLive,testPair,pairResolving]);

  function handleOrderPlaced() {
    setAccountOpenOrderCount(null);
    refreshBook();
    setOrdersRefreshKey((k) => k + 1);
  }

  function handleMarketResizeStart(event: React.PointerEvent<HTMLDivElement>) {
    marketResizeStart.current = { x: event.clientX, width: marketPanelWidth };
    event.currentTarget.setPointerCapture(event.pointerId);

    function move(moveEvent: PointerEvent) {
      const nextWidth = marketResizeStart.current.width + moveEvent.clientX - marketResizeStart.current.x;
      setMarketPanelWidth(Math.min(340, Math.max(240, nextWidth)));
    }

    function stop() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    }

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  function resizeOrders(delta: number) {
    setOrdersHeight(height => Math.min(360, Math.max(136, height + delta)));
  }

  function startOrdersResize(event: React.PointerEvent<HTMLDivElement>) {
    const startY = event.clientY;
    const startHeight = ordersHeight;
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => setOrdersHeight(Math.min(360, Math.max(136, startHeight + startY - e.clientY)));
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }

  const selectMobileTab = useCallback((next: 'chart' | 'trade' | 'account') => {
    if (!window.matchMedia('(max-width: 900px)').matches) return;
    setMobileTab(next);
    if (next === 'account') accountPanel.reveal();
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }, [accountPanel]);
  useSwipeTabs(terminalSwipeRef, MOBILE_TAB_ORDER, mobileTab, selectMobileTab, SWIPE_SKIP_CHART);

  const selectSpotPair = useCallback((nextPair: string, options?: { upcoming?: boolean }) => {
    if (isolated) { navigate('/trade?pair=' + encodeURIComponent(nextPair)); return; }
    setPair(nextPair);
    setSearchParams(current => {
      const params = new URLSearchParams(current);
      params.delete('market');
      params.delete('symbol');
      params.delete('from');
      params.set('pair', nextPair);
      return params;
    }, { replace: true });
    if (window.matchMedia('(max-width: 900px)').matches) {
      setMobilePane('chart');
      // A listing still counting down has no ticket to fill: its chart tab
      // carries the countdown (owner, 2026-11-04).
      setMobileTab(options?.upcoming || isLaunchedModelPair(nextPair) ? 'chart' : 'trade');
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    }
  }, [setSearchParams, isolated, navigate]);

  function openPairSearch() {
    setMarketPanelCollapsed(false);
    if (window.matchMedia('(max-width: 900px)').matches) {
      setMobileTab('chart');
      setMobilePane('markets');
    }
    requestAnimationFrame(() => pairListRef.current?.focusSearch());
  }

  const mobileTabs = (
    <div className="terminal-mobile-tabs" ref={mobileTabsRef} role="tablist" aria-label={t('nav.trade')}>
      {/* «Ордера» / «Позиции», not «Открытые ордера»: the third tab's label
          wrapped onto two lines at 390px and under (three equal columns). */}
      {([['chart', 'futures.chart'], ['trade', 'nav.trade'], ['account', marketType === 'cfd' ? 'futures.positions' : 'trade.mobileTabOrders']] as const).map(([id, label]) => (
        <button type="button" role="tab" key={id} id={`mobile-trade-${id}`}
          aria-selected={mobileTab === id} tabIndex={mobileTab === id ? 0 : -1}
          onKeyDown={event => {
            const tabs = ['chart', 'trade', 'account'] as const;
            const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
            if (!offset && event.key !== 'Home' && event.key !== 'End') return;
            event.preventDefault();
            const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (tabs.indexOf(id) + offset + 3) % 3];
            selectMobileTab(next);
            mobileTabsRef.current?.querySelector<HTMLButtonElement>(`#mobile-trade-${next}`)?.focus();
          }}
          onClick={() => selectMobileTab(id)}>
          {/* Phone (owner, 2026-11-19: Spot and CFD in the Futures phone style): the three workspaces are an icon
              switch in the instrument row. The words stay in the button for a screen reader; the sheet hides them. */}
          {id === 'chart' ? <CandlestickChart size={18} aria-hidden="true" /> : id === 'trade' ? <ReceiptText size={18} aria-hidden="true" /> : <ClipboardList size={18} aria-hidden="true" />}
          <b className="terminal-mobile-tab-label">{t(label)}</b>{id === 'account' && marketType !== 'cfd' && !!openOrderCount && <span>{openOrderCount}</span>}
        </button>
      ))}
    </div>
  );
  // CFD uses the same shell, with three columns and deliberately no order book.
  if (marketType === 'cfd') {
    return (
      <div className="trade-terminal cfd-terminal market-reference terminal-studio vx-terminal" data-premium-terminal-preview>
        <Nav active="/trade" onTickerSelect={setPair} staticTicker tickerFitToWidth />
        <ConnectionBanner key={`cfd:${selectedCfdSymbol}`} connected={!cfdLoadError && cfdTicker?.price != null} />
        <div className="terminal" ref={terminalSwipeRef} data-mobile-tab={mobileTab} data-mobile-pane={mobilePane} data-mobile-market="cfd">
          <CfdTickerBar symbol={selectedCfdSymbol} ticker={cfdTicker} />
          {mobileTabs}
          <div className="terminal-mobile-chart-tabs" role="group" aria-label={t('futures.chart')}>
            <button type="button" aria-pressed={mobilePane === 'chart'} onClick={() => setMobilePane('chart')}>{t('futures.chart')}</button>
            <button type="button" aria-pressed={mobilePane === 'markets'} onClick={() => setMobilePane('markets')}>{t('nav.markets')}</button>
          </div>
          <main className="cfd-workspace">
            <aside className="cfd-instruments-area" aria-label={t('trade.cfdInstrument')}>
              <CfdInstrumentList symbol={selectedCfdSymbol} onChange={selectCfdSymbol}
                tickers={cfdTickers} configured={cfdConfigured} loadError={cfdLoadError} onRetry={reloadCfd} />
            </aside>
            <section className="cfd-chart-area" aria-label={selectedCfdSymbol}>
              {/* Chart Workspace 2.0 (2026-10-15): the Spot/Futures chart with the CFD display source (lib/cfdCandles). */}
              <PriceChart pair={selectedCfdSymbol} market="cfd" chrome="terminal" drawingTools compactTools chartSettings
                onSelectPair={selectCfdSymbol} priceFormatter={cfdChartPriceFormatter(selectedCfdSymbol)} pairFormatter={cfdChartPriceFormatter}
                positionLines={cfdPositionLines} />
            </section>
            <section className="cfd-form-area" aria-label={t('trade.market')}>
              <CfdOrderForm symbol={selectedCfdSymbol} ticker={cfdTicker} configured={cfdConfigured} onPlaced={handleOrderPlaced} />
            </section>
          </main>
          <div className="cfd-bottom-panel" data-mobile-account-panel>
            {/* Phone, «Позиции» screen: its own title row with the way back. */}
            <div className="terminal-mobile-orders-bar">
              <button type="button" aria-label={t('nav.trade')} onClick={() => selectMobileTab('trade')}><ArrowLeft size={22} aria-hidden="true" /></button>
              <strong>{t('futures.positions')}</strong>
            </div>
            <CfdPositionsPanel refreshKey={ordersRefreshKey} tickers={cfdTickers} />
          </div>
        </div>
      </div>
    );
  }

  // Demo Spot (Issue #592): off unless both the build and the server switch it on.
  // 'spot' (an account trading its ordinary Balance) keeps the ordinary panels.
  const demoPair = !isolated && demoMode !== 'off' && isDemoSpotPair(pair);
  const demoLedger = demoPair && (demoMode === 'trader' || demoMode === 'silent') ? demoMode : null;
  const spotOrderForm = <OrderForm key={pair} pair={pair} onPlaced={handleOrderPlaced} pickedPrice={pickedPrice} refreshKey={ordersRefreshKey} demo={demoPair ? demoMode : 'off'}
    sideRequest={sideRequest}
    awaitingPair={!testPair && !venueSnapshot.tickers.has(pair.toUpperCase()) && (!managedCatalogue.loaded || managedCatalogue.error)}
    isolated={isolated} trainingPrice={training?.price} trainingStats={training?.snapshot?.stats}
    presentationOnly={training ? training.live : testMarket.asset?.state.phase === 'live' && testMarket.asset.provenance?.origin === 'ORIGINAL_GENERATIVE'} />;
  return (
    <div className="trade-terminal spot-terminal market-reference terminal-studio vx-terminal" data-premium-terminal-preview>
      <Nav active="/trade" onTickerSelect={selectSpotPair} staticTicker tickerFitToWidth terminalSwitch={<TerminalMarketSwitch current="spot" pair={pair} />} />
      {/* Each terminal reports its actual public feed, not an unused venue socket. */}
      <ConnectionBanner key={pair} connected={isolated || (testPair ? testMarket.loaded && !testMarket.error && !!testMarket.asset : bookFeed.pair === pair && bookFeed.healthy)} />

      <div className="terminal" ref={terminalSwipeRef} data-mobile-tab={mobileTab} data-mobile-pane={mobilePane} data-mobile-market="spot">
        <TickerBar key={pair} pair={pair} training={training?.slot.training} trainingPrice={training?.price} trainingStats={training?.snapshot?.stats} spotPrecision onSelectPair={openPairSearch} />
        {mobileTabs}
        <div className="terminal-mobile-chart-tabs" role="group" aria-label={t('futures.chart')}>
          <button type="button" aria-pressed={mobilePane === 'chart'} onClick={() => setMobilePane('chart')}>{t('futures.chart')}</button>
          <button type="button" aria-pressed={mobilePane === 'book'} onClick={() => { setOrderBookCollapsed(false); setMobilePane('book'); }}>{t('trade.orderBook')}</button>
          <button type="button" aria-pressed={mobilePane === 'markets'} onClick={() => { setMarketPanelCollapsed(false); setMobilePane('markets'); }}>{t('nav.markets')}</button>
        </div>
        {(marketPanelCollapsed || orderBookCollapsed) && <div className="terminal-panel-restores" aria-label="Панели терминала">
          {marketPanelCollapsed && <button onClick={() => setMarketPanelCollapsed(false)} aria-label="Открыть рынки"><PanelLeftOpen size={16} />Рынки</button>}
          {orderBookCollapsed && <button onClick={() => setOrderBookCollapsed(false)} aria-label="Открыть стакан"><PanelRightOpen size={16} />Стакан</button>}
        </div>}

        {/* Left to right: search/pair list, chart, order book, order-entry
            form — the reference had the form under the chart and the pair
            list on the far right; this is the requested reorder, done via
            grid-column placement in TradeTerminal.css, not by moving
            anything with absolute positioning or transforms. */}
        <div
          className={`main-grid${marketPanelCollapsed ? ' market-panel-collapsed' : ''}${orderBookCollapsed ? ' orderbook-collapsed' : ''}`}
          style={{ '--market-panel-width': `${marketPanelWidth}px` } as React.CSSProperties}
        >
          <div className="left-panel">
            {switchNote && <p className="terminal-switch-note" role="status">{t('terminal.noSpotPair', { pair: switchNote })}</p>}
            <PairListSidebar
              ref={pairListRef}
              pair={pair}
              training={training?.queue ?? privateListings}
              onChange={selectSpotPair}
              onCollapse={() => setMarketPanelCollapsed(true)}
              onResizeStart={handleMarketResizeStart}
              onResizeBy={(delta) => setMarketPanelWidth(width => Math.min(340, Math.max(240, width + delta)))}
              marketWidth={marketPanelWidth}
            />
          </div>

          <div className="chart-area" data-test-market={isolated || testPair || undefined}>
            {training ? training.content : testPair
              ? <TestMarketChart pair={pair} asset={testMarket.asset} loaded={testMarket.loaded} clockOffsetMs={testMarket.clockOffsetMs} error={testMarket.error} />
              : pairResolving
                ? <div className="chart-resolving" style={{ width: "100%", height: "100%" }} aria-busy="true" data-pair-resolving />
                : <PriceChart pair={pair} onSelectPair={selectSpotPair} chrome="terminal" drawingTools market="spot" compactTools chartSettings />}
          </div>

          <div className="orderbook-area" data-sampled-book="true">
            <SampledDataNote asOf={book.pair === pair ? book.asOf : null} />
            <NrxBookTabs enabled={!isolated && isEdgeMarketPair(pair)} pair={pair} live={bookLive}>
                <OrderBookPanel
              bids={displayBook.bids}
              asks={displayBook.asks}
              referenceLastPrice={training ? training.price : modelPair ? (modelReadable ? testMarket.asset?.state.lastPrice ?? null : null) : undefined}
              pair={pair}
              spotPrecision
              onPickPrice={(value) => setPickedPrice((prev) => ({ value, pair, seq: (prev?.seq ?? 0) + 1 }))}
              onCollapse={() => setOrderBookCollapsed(true)}
            />
            </NrxBookTabs>
          </div>

          <div className="order-form-area">
            {spotOrderForm}
          </div>
        </div>

        <div className="bottom-panel" data-mobile-account-panel data-account-compact={accountPanel.compact} style={{ '--orders-height': `${ordersHeight}px` } as React.CSSProperties}>
          <div className="orders-resize-handle" role="separator" tabIndex={0} aria-label="Высота панели ордеров" aria-orientation="horizontal" aria-valuemin={136} aria-valuemax={360} aria-valuenow={ordersHeight} onPointerDown={startOrdersResize} onKeyDown={event => {
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); resizeOrders(event.key === 'ArrowUp' ? 24 : -24); }
          }} />
          {/* Phone, «Ордера» screen: its own title row with the way back to the ticket. */}
          <div className="terminal-mobile-orders-bar">
            <button type="button" aria-label={t('nav.trade')} onClick={() => selectMobileTab('trade')}><ArrowLeft size={22} aria-hidden="true" /></button>
            <strong>{t('trade.mobileTabOrders')}</strong>
          </div>
          <div className="terminal-account-header">
          <div className="bottom-tabs" role="tablist" aria-label="Ордера и активы">
            {BOTTOM_TABS.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                id={`spot-tab-${tab.id}`}
                /* A phone names the open-orders tab «Ордера», as the Futures phone tab row does (the sheet draws it). */
                data-mobile-label={tab.id === 'open' ? t('trade.mobileTabOrders') : undefined}
                aria-selected={bottomTab === tab.id}
                aria-controls="spot-bottom-content"
                className={`bottom-tab ${bottomTab === tab.id ? 'active' : ''}`}
                onClick={() => { setBottomTab(tab.id); accountPanel.reveal(); }}
              >
                {t(tab.labelKey)}
                {tab.id === 'open' && <span className="badge">{isolated ? 0 : openOrderCount ?? '—'}</span>}
              </button>
            ))}

            {!isolated && bottomTab === 'open' && openOrderCount !== null && openOrderCount > 0 && (
              <div className="bottom-actions">
                <button className="bottom-action-btn" onClick={() => openOrdersRef.current?.cancelAll()}>
                  {t('trade.cancelAll')}
                </button>
              </div>
            )}
          </div>
          {/* Phone: the list glyph at the end of the tab row opens the «Ордера» screen. */}
          <button type="button" className="terminal-mobile-orders-open" aria-label={t('trade.mobileTabOrders')} title={t('trade.mobileTabOrders')}
            onClick={() => { selectMobileTab('account'); accountPanel.reveal(); }}><ClipboardList size={18} aria-hidden="true" /></button>
          {accountPanel.canCompact && <AccountPanelToggle compact={accountPanel.compact} onToggle={accountPanel.toggle} controls="spot-bottom-content" />}
          </div>

          <div className="bottom-content" id="spot-bottom-content" role="tabpanel" aria-labelledby={`spot-tab-${bottomTab}`} hidden={accountPanel.compact}>
            {isolated ? (
              bottomTab === 'assets' ? <div className="empty-state">{t('trade.noAssets')}</div>
                : <SpotOrdersView orders={[]} history={bottomTab === 'orderHistory'} loading={false}
                    error={null} locale={localeOf(lang)} t={t} onRetry={() => {}} />
            ) : <>
              {/* Keep the reader mounted: a real incoming order or failed poll
                  must restore this panel without waiting for a tab click. */}
              <div className="account-tab-content" hidden={bottomTab !== 'open'}>
                {demoLedger
                  ? <DemoSpotOrders key={demoLedger} ref={openOrdersRef} mode={demoLedger} pair={pair} refreshKey={ordersRefreshKey} onCount={setOpenOrderCount} onAccountCount={setAccountOpenOrderCount} />
                  : <OpenOrdersPanel ref={openOrdersRef} pair={pair} refreshKey={ordersRefreshKey} onCount={setOpenOrderCount} onAccountCount={setAccountOpenOrderCount} />}
              </div>
              {bottomTab === 'orderHistory' && (pair === 'VTA/USDT' ? <VtaSpotPanels history refreshKey={ordersRefreshKey} /> : demoLedger ? <DemoSpotOrders key={demoLedger} history mode={demoLedger} pair={pair} refreshKey={ordersRefreshKey} /> : <OrderHistoryPanel pair={pair} refreshKey={ordersRefreshKey} />)}
              {bottomTab === 'assets' && (pair === 'VTA/USDT' ? <VtaSpotPanels refreshKey={ordersRefreshKey} /> : demoLedger ? <DemoSpotAssets key={demoLedger} mode={demoLedger} refreshKey={ordersRefreshKey} /> : <AssetsPanel compact refreshKey={ordersRefreshKey} />)}
            </>}
          </div>
        </div>
        {/* Phone, chart screen: «Купить» and «Продать» under the chart open the ticket on that side. They submit nothing. */}
        <div className="terminal-mobile-quick" role="group" aria-label={t('nav.trade')}>
          {(['BUY', 'SELL'] as const).map(next => <button type="button" key={next} className={next === 'BUY' ? 'buy' : 'sell'} data-quick-side={next}
            onClick={() => { setSideRequest(previous => ({ side: next, seq: (previous?.seq ?? 0) + 1 })); selectMobileTab('trade'); }}>{t(next === 'BUY' ? 'trade.buy' : 'trade.sell')}</button>)}
        </div>
      </div>
    </div>
  );
}
