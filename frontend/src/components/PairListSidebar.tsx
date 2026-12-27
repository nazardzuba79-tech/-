import { trainingPairLabel } from '../lib/trainingListingLabel';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { hasStarted, readTrainingSnapshot, type TrainingQueue, type TrainingSlot } from '../pages/markets-bolt/trainingSession';
import { useMarketTickers } from '../lib/useMarketData';
import { useLanguage } from '../lib/i18n';
import { QUOTE_PRIORITY, filterAndSortPairs, TickerRow } from '../lib/pairList';
import { useFavorites } from '../lib/useFavorites';
import { parseChangePercentOrNull } from '../lib/priceChange';
import { formatSpotBookNumber } from '../lib/spotOrderBook';
import { CryptoIcon } from './CryptoIcon';
import { ChevronDown, ChevronUp, GripVertical, PanelLeftClose, Star } from 'lucide-react';
import './SpotMarketControls.css';
import { MarketColumnSort, nextMarketColumnSort } from '../lib/marketColumnSort';
import { useTestMarkets } from '../lib/testMarketStore';
import { listingTimeLeft, matchesTestAssetSearch, testMarketPresentation, type TestAsset } from '../lib/testMarkets';
import { orderListings } from '../lib/listingsOrder';
import { ListingReminder } from './ListingReminder';

type ListingRowStats = { lastPrice: number; changePercent: number };

function useStartedListingStats(queue: TrainingQueue | undefined) {
  const [stats, setStats] = useState<Map<string, ListingRowStats>>(new Map());
  const slotsKey = JSON.stringify(queue?.slots.filter(s => hasStarted(s, queue.serverTime)).map(s => [s.id, s.pair]) ?? []);
  useEffect(() => {
    const slots = JSON.parse(slotsKey) as [string, string][];
    if (!slots.length) return;
    let stopped = false;
    let timer: number | undefined;
    const controller = new AbortController();
    const refresh = async () => {
      const next = new Map<string, ListingRowStats>();
      if (!document.hidden) {
        for (let i = 0; i < slots.length && !stopped; i += 4) {
          await Promise.all(slots.slice(i, i + 4).map(async ([id, pair]) => {
            try {
              const snapshot = await readTrainingSnapshot(id, pair, controller.signal);
              next.set(id, snapshot.stats);
            } catch { /* Leave unavailable rows without a price. */ }
          }));
        }
        if (!stopped) setStats(next);
      }
      if (!stopped) timer = window.setTimeout(() => void refresh(), 30_000);
    };
    void refresh();
    return () => { stopped = true; window.clearTimeout(timer); controller.abort(); };
  }, [slotsKey]);
  return stats;
}

function StartedTrainingRow({ slot, active, stats }: { slot: TrainingSlot; active: boolean; stats: ListingRowStats | undefined }) {
  const change = stats ? Number(stats.changePercent.toFixed(2)) : null;
  const price = stats ? formatSpotBookNumber(stats.lastPrice) : '—';
  const changeText = change === null ? '—' : `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
  return (
    <div className={`pair-row private-listing-row started-training-row${active ? ' active' : ''}`} role="group" aria-label={trainingPairLabel(slot.pair)} data-pair={slot.pair}>
      <Link className="private-listing-link" style={{ gridTemplateColumns: '20px minmax(0, 1fr) auto auto' }} to={'/trade?listing=' + slot.id} aria-label={slot.training.name + ' ' + trainingPairLabel(slot.pair)} aria-current={active ? 'page' : undefined}>
        <img src={slot.training.logo} alt="" width="20" height="20" />
        <span className="p-name"><b className="p-base">{slot.market}</b></span>
        <span className="p-price" title={price}>{price}</span>
        <span className={`p-change${change === null ? '' : change >= 0 ? ' up' : ' down'}`}>{changeText}</span>
      </Link>
    </div>
  );
}

// Per-coin logos now come from the Market Data Gateway's asset registry,
// resolved inside CryptoIcon itself (tier 1 of its fallback chain) via the
// batched /market/assets/icons endpoint.
//
// This replaces a hook that downloaded the ENTIRE 500-coin CoinGecko
// rankings payload — including a 168-point 7-day sparkline per coin — to
// build a symbol->image map and throw the rest away. The registry endpoint
// returns only id/name/logo for the symbols actually on screen, in one
// request, keyed by canonical id rather than by ticker.

const listingDate = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

type SortField = 'volume' | 'price' | 'change' | 'symbol';
type ColumnField = 'price' | 'change';

/** The sort states used by the column controls. `volume` descending is the
 * default: "which markets are actually being traded right now" is the
 * first thing a trader wants from a pair list, and it sorts on the feed's
 * real 24h quote turnover (see filterAndSortPairs' note on the field). */
const SORT_MODES: { id: string; field: SortField; dir: 1 | -1 }[] = [
  { id: 'volume_desc', field: 'volume', dir: -1 },
  { id: 'volume_asc', field: 'volume', dir: 1 },
  { id: 'change_desc', field: 'change', dir: -1 },
  { id: 'change_asc', field: 'change', dir: 1 },
  { id: 'price_desc', field: 'price', dir: -1 },
  { id: 'price_asc', field: 'price', dir: 1 },
  { id: 'symbol_asc', field: 'symbol', dir: 1 },
  { id: 'symbol_desc', field: 'symbol', dir: -1 },
];

const REFERENCE_QUOTE_FILTERS = ['USDT', 'USD', 'USDC', 'EUR'];

export interface PairListHandle {
  focusSearch: () => void;
}

// How often the row-ranking snapshot below is allowed to refresh. Long
// enough that the list doesn't visibly reorder while someone's looking at
// it, short enough that ranking still tracks real volume shifts over time.
const SORT_SNAPSHOT_INTERVAL_MS = 20000;

/**
 * The reference's `.pairs-section`: header/collapse, search, live-backed
 * USDT/USD/USDC/EUR tabs, four real sorting controls, resizable width and
 * rows with favourite, current icon, pair, price and signed-change data.
 *
 * All the existing behaviour is kept: the 4s ticker poll, favourites in
 * localStorage, and the shared filter/sort helper in lib/pairList.
 */
export const PairListSidebar = forwardRef<
  PairListHandle,
  {
    pair: string;
    training?: TrainingQueue;
    /** `upcoming`: a listing still counting down — the phone opens its countdown, not the ticket. */
    onChange: (pair: string, options?: { upcoming?: boolean }) => void;
    onCollapse?: () => void;
    onResizeStart?: (event: React.PointerEvent<HTMLDivElement>) => void;
    onResizeBy?: (delta: number) => void;
    marketWidth?: number;
  }
>(
  function PairListSidebar({ pair, training, onChange, onCollapse, onResizeStart, onResizeBy, marketWidth }, ref) {
    const { t } = useLanguage();
    const [tickers, setTickers] = useState<TickerRow[]>([]);
    const [loadError, setLoadError] = useState(false);
    const [search, setSearch] = useState('');
    // Real 24h turnover, descending, until the trader picks otherwise.
    const [columnSort, setColumnSort] = useState<MarketColumnSort<ColumnField>>(null);
    const [newestFirst, setNewestFirst] = useState(false);
    // «Скоро»: only the listings still counting down (owner, 2026-11-04 —
    // the phone rail had no way to see or sort what is about to trade).
    const [upcomingOnly, setUpcomingOnly] = useState(false);
    const sortId = columnSort ? `${columnSort.field}_${columnSort.dir === -1 ? 'desc' : 'asc'}` : 'volume_desc';
    const sortMode = SORT_MODES.find((m) => m.id === sortId) ?? SORT_MODES[0];
    const { field: sortField, dir: sortDir } = sortMode;
    const [quoteFilter, setQuoteFilter] = useState<string | null>('USDT');
    const [favoritesOnly, setFavoritesOnly] = useState(false);
    // Shared with Markets, the futures pair list and the homepage table —
    // starring here shows up there immediately (see lib/useFavorites).
    const { favorites, toggle: toggleFavoritePair } = useFavorites();
    const searchRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    // The row ORDER is driven by this snapshot of each pair's volume, not
    // the live figure straight off every 4s poll. Real quoteVolume24h is a
    // rolling window times the live price, so it never sits still — sorting
    // by its live value re-ranks two close-volume pairs on almost every
    // single poll, which is what read as the whole panel jumping. Freezing
    // the ranking between snapshots (and only re-snapshotting every 20s)
    // keeps rows in place while their price/% cells keep updating live.
    const sortSnapshotRef = useRef<Map<string, number>>(new Map());
    const lastSnapshotAtRef = useRef(0);
    // True once the ticker feed has returned a non-empty list at least
    // once — see loadTickers below.
    const hasLoadedTickersRef = useRef(false);

    useImperativeHandle(ref, () => ({ focusSearch: () => searchRef.current?.focus() }), []);

    // The shared market-data store replaces this panel's own 4s poll and
    // its hand-rolled in-flight guard/sequence tracking: the store already
    // runs one timer and one in-flight request for the whole tab, and
    // late-arriving responses cannot land out of order because there is
    // only ever one. Cadence and behaviour are otherwise unchanged.
    const { tickers: tickerMap, loading, error, refresh } = useMarketTickers(4000);
    // Reuses the same shared test-market store that useMarketTickers already
    // subscribes to, so this adds no second network poll. Listing timestamps
    // are used only when the trader explicitly asks for «Новые».
    const { assets: listedAssets, clockOffsetMs } = useTestMarkets();
    const now = Date.now() + (clockOffsetMs ?? 0);
    const trainingSlots = training?.slots ?? [];
    const trainingRowStats = useStartedListingStats(training);
    // Listings that have not opened yet are not tickers, so the feed never
    // lists them; they come from the same listings store as the dates.
    const upcoming = useMemo(() => listedAssets.filter(asset => asset.state?.phase === 'pre-listing' && !(asset as { privateTest?: boolean }).privateTest), [listedAssets]);
    const listingAtByPair = useMemo(() => new Map(listedAssets.flatMap(asset => {
      const at = Date.parse(asset.listingAt);
      return Number.isFinite(at) ? [[asset.pair, at] as const] : [];
    })), [listedAssets]);

    useEffect(() => {
      // The store keeps the last known good snapshot across a failed poll,
      // so an empty map here means either "still loading" or "the feed has
      // never returned anything" — the same distinction this panel already
      // drew, now driven by the store's own loaded/error state rather than
      // a local ref.
      if (tickerMap.size > 0) {
        hasLoadedTickersRef.current = true;
        setTickers(Array.from(tickerMap.values()));
        const now = Date.now();
        if (sortSnapshotRef.current.size === 0 || now - lastSnapshotAtRef.current >= SORT_SNAPSHOT_INTERVAL_MS) {
          const snapshot = new Map<string, number>();
          for (const tk of tickerMap.values()) snapshot.set(tk.pair, parseFloat(tk.quoteVolume24h || '0'));
          sortSnapshotRef.current = snapshot;
          lastSnapshotAtRef.current = now;
        }
        setLoadError(false);
        return;
      }
      // Empty and not loading: surface retry only if a real list has never
      // been shown, exactly as before — a transient empty poll must not
      // wipe a list the user is already reading.
      if (!loading && !hasLoadedTickersRef.current) setLoadError(true);
    }, [tickerMap, loading]);

    useEffect(() => {
      if (error && !hasLoadedTickersRef.current) setLoadError(true);
    }, [error]);

    function loadTickers() {
      setLoadError(false);
      refresh();
    }

    useEffect(() => {
      function focusSearch(event: KeyboardEvent) {
        const target = event.target as HTMLElement | null;
        if (event.key !== '/' || target?.matches('input, textarea, select, [contenteditable="true"]')) return;
        event.preventDefault();
        searchRef.current?.focus();
      }
      window.addEventListener('keydown', focusSearch);
      return () => window.removeEventListener('keydown', focusSearch);
    }, []);

    const quoteChips = useMemo(() => {
      const present = new Set(tickers.map((tk) => tk.pair.split('/')[1]));
      return QUOTE_PRIORITY.filter((q) => REFERENCE_QUOTE_FILTERS.includes(q) && present.has(q));
    }, [tickers]);

    // Clicking a column header that isn't already active switches to it
    // descending ("biggest first", the more useful default reading for
    // price and % change alike); clicking the active one flips direction.
    // Every header drives the same single sortId, so the visible arrow and
    // the stable snapshot order can never disagree.
    function toggleSort(field: ColumnField) {
      setUpcomingOnly(false);
      setNewestFirst(false);
      setColumnSort(current => nextMarketColumnSort(current, field));
      if (listRef.current) listRef.current.scrollTop = 0;
    }

    function toggleFavorite(p: string, e: React.MouseEvent) {
      e.stopPropagation();
      toggleFavoritePair(p);
    }

    // Only quoteVolume24h is swapped for the frozen figure — lastPrice and
    // changePercent24h (the only two fields a row actually displays) stay
    // live, so prices keep ticking in place without moving rows around.
    const tickersForSort = useMemo(() => {
      const snapshot = sortSnapshotRef.current;
      if (snapshot.size === 0) return tickers;
      return tickers.map((tk) => {
        const frozenVolume = snapshot.get(tk.pair);
        return frozenVolume === undefined ? tk : { ...tk, quoteVolume24h: String(frozenVolume) };
      });
    }, [tickers]);

    const filtered = filterAndSortPairs(tickersForSort, {
      nameByPair: new Map(listedAssets.map(asset => [asset.pair, asset.name])),
      search,
      quoteFilter,
      favoritesOnly,
      favorites,
      categoryFilter: null,
      sortField,
      sortDir,
      stableSort: true,
    });
    if (newestFirst) {
      filtered.sort((a, b) => {
        const atA = listingAtByPair.get(a.pair), atB = listingAtByPair.get(b.pair);
        const hasA = atA !== undefined, hasB = atB !== undefined;
        if (hasA && hasB) return atB! - atA! || a.pair.localeCompare(b.pair);
        if (hasA !== hasB) return hasA ? -1 : 1;
        return 0;
      });
    }
    // Keep the quote/search/favorites universe intact; default merely promotes
    // its existing BTC row. A column sort never changes the selected market.
    if (!columnSort && !newestFirst) {
      const btc = filtered.findIndex(tk => tk.pair === `BTC/${quoteFilter ?? 'USDT'}`);
      if (btc > 0) filtered.unshift(...filtered.splice(btc, 1));
    }
    // filterAndSortPairs ignores quoteFilter once a search is typed (a real
    // coin quoted outside the active tab must still be findable); the tab
    // row mirrors that here so it never shows "USDT" highlighted while the
    // results on screen actually span every quote asset.
    const isSearching = search.trim().length > 0;
    // Soon has one count across all quotes. Keep the previous quote only for the return trip.
    const effectiveQuoteFilter = isSearching || upcomingOnly ? null : quoteFilter;
    // Upcoming rows lead the list under «Скоро», «Новые» and any search; the
    // default volume ranking stays a list of markets that actually trade.
    const upcomingRows = (upcomingOnly || newestFirst || isSearching)
      ? orderListings(upcoming.filter(asset => matchesTestAssetSearch(asset, search)
          && (!favoritesOnly || favorites.has(asset.pair))
          && (!effectiveQuoteFilter || asset.pair.split('/')[1] === effectiveQuoteFilter)), 'soon')
      : [];
    // A pair that is still counting down is never also a traded row, in any order.
    const upcomingPairs = new Set(upcoming.map(asset => asset.pair));
    const liveRows = upcomingOnly ? [] : filtered.filter(tk => !upcomingPairs.has(tk.pair));
    const scheduledCount = upcoming.length + trainingSlots.filter(slot => slot.startedAt === null).length;
    // Training rows have no sortable market quote. Keep them discoverable by name.
    // Preserve the actual SIMUSDT pair and open its read-only chart, never a Spot ticket.
    const privateRows = favoritesOnly || (effectiveQuoteFilter && effectiveQuoteFilter !== 'USDT' && effectiveQuoteFilter !== 'SIMUSDT')
      ? [] : trainingSlots.filter(slot => (!upcomingOnly || slot.startedAt === null)
        && matchesTestAssetSearch({ pair: trainingPairLabel(slot.pair), symbol: slot.market, name: slot.training.name }, search));
    const marketRows = !privateRows.length || (columnSort && !isSearching) ? liveRows : columnSort ? [...liveRows, ...privateRows] : [
      ...liveRows.filter(row => listingAtByPair.has(row.pair)), ...privateRows,
      ...liveRows.filter(row => !listingAtByPair.has(row.pair)),
    ];
    const presentationShowsCountdown = (asset: TestAsset) => testMarketPresentation(asset, now).showCountdown;
    const listingCells = (asset: TestAsset): { date: string; title: string; eta: string } => {
      const presentation = testMarketPresentation(asset, now);
      const at = Date.parse(asset.listingAt);
      let date = '—', title = t(presentation.scheduleKey ?? 'listing.scheduledAt');
      if (presentation.showDate && Number.isFinite(at)) {
        const zone = asset.managed ? asset.displayTimeZone ?? 'UTC' : 'UTC';
        try {
          date = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(new Date(at)).replace(',', '');
          title = `${t('listing.scheduledAt')}: ${new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone, timeZoneName: 'short' }).format(new Date(at))}`;
        } catch { date = '—'; }
      }
      let eta = t('listings.sortSoon');
      if (presentation.showCountdown) eta = listingTimeLeft(at, now, t) ?? `1 ${t('listings.unitMinute')}`;
      return { date, title, eta };
    };

    return (
      <div className="pairs-section">
        <div className="pairs-header">
          <span>{t('nav.markets')}</span>
          {onCollapse && (
            <button type="button" onClick={onCollapse} title="Свернуть рынки" aria-label="Свернуть рынки">
              <PanelLeftClose size={16} />
            </button>
          )}
        </div>

        <div className="pairs-search">
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('trade.searchPairPlaceholder')}
            aria-label={t('trade.searchPairPlaceholder')}
          />
          <kbd>/</kbd>
        </div>

        <div className="pairs-tabs">
          <button
            className={`pairs-tab ${favoritesOnly ? 'active' : ''}`}
            aria-pressed={favoritesOnly}
            onClick={() => { setFavoritesOnly((v) => !v); setUpcomingOnly(false); }}
          >
            <Star size={12} fill={favoritesOnly ? 'currentColor' : 'none'} /> {t('trade.favorites')}
          </button>
          {quoteChips.map((q) => (
            <button
              key={q}
              className={`pairs-tab ${!favoritesOnly && !upcomingOnly && effectiveQuoteFilter === q ? 'active' : ''}`}
              aria-pressed={!favoritesOnly && !upcomingOnly && effectiveQuoteFilter === q}
              onClick={() => {
                setFavoritesOnly(false);
                setUpcomingOnly(false);
                setQuoteFilter(q);
                if (listRef.current) listRef.current.scrollTop = 0;
              }}
            >
              {q}
            </button>
          ))}
          {scheduledCount > 0 && (
            <button
              type="button"
              className={`pairs-tab pairs-tab-soon ${upcomingOnly ? 'active' : ''}`}
              aria-pressed={upcomingOnly}
              data-pairs-tab="soon"
              onClick={() => { setUpcomingOnly((v) => !v); setColumnSort(null); setFavoritesOnly(false); if (listRef.current) listRef.current.scrollTop = 0; }}
            >
              {t('listings.sortSoon')} <span className="pairs-tab-count">{scheduledCount}</span>
            </button>
          )}
        </div>

        <div className="pairs-sort">
          <button type="button" className="pairs-newest-sort" data-sort-field="new" aria-pressed={newestFirst}
            onClick={() => { setNewestFirst(current => !current); setColumnSort(null); if (listRef.current) listRef.current.scrollTop = 0; }}>
            {t('markets.new')} {newestFirst && <ChevronDown size={11} />}
          </button>
          <button type="button" data-sort-field="price" data-sort-dir={sortField === 'price' ? sortDir : undefined} aria-pressed={sortField === 'price'} onClick={() => toggleSort('price')}>
            {t('trade.price')} <SortArrow active={sortField === 'price'} dir={sortDir} />
          </button>
          <button type="button" data-sort-field="change" data-sort-dir={sortField === 'change' ? sortDir : undefined} aria-pressed={sortField === 'change'} onClick={() => toggleSort('change')}>
            {t('markets.change24h')} <SortArrow active={sortField === 'change'} dir={sortDir} />
          </button>
        </div>

        <div className="pairs-list" ref={listRef}>
          {upcomingRows.map((asset) => {
            const cells = listingCells(asset);
            const quote = asset.pair.split('/')[1];
            return (
              <div key={asset.pair} data-pair={asset.pair} data-phase="pre-listing" role="group" aria-label={asset.pair}
                className={`pair-row pair-row-upcoming ${asset.pair === pair ? 'active' : ''}`}>
                <button type="button" className={`p-star${favorites.has(asset.pair) ? ' on' : ''}`} onClick={(e) => toggleFavorite(asset.pair, e)}
                  title={t('trade.favorites')} aria-label={`${t('trade.favorites')}: ${asset.pair}`} aria-pressed={favorites.has(asset.pair)}>
                  <Star size={12} fill={favorites.has(asset.pair) ? 'currentColor' : 'none'} />
                </button>
                <button type="button" className="pair-select" aria-label={`${asset.name} ${asset.pair}`} aria-pressed={asset.pair === pair} onClick={() => onChange(asset.pair, { upcoming: true })}>
                  <span className="p-icon"><CryptoIcon symbol={asset.symbol} size={20} /></span>
                  <span className="p-name">
                    <b className="p-base">{asset.symbol}</b>
                    {(!effectiveQuoteFilter || quote !== effectiveQuoteFilter) && <span className="p-quote">/{quote}</span>}
                  </span>
                  <span className="p-price p-listing-at" data-compact title={cells.title}>{cells.date}</span>
                  <span className="p-change p-listing-eta" data-compact={cells.eta.length > 7 || undefined} data-listing-eta>{cells.eta}</span>
                </button>
                {presentationShowsCountdown(asset) && <ListingReminder pair={asset.pair} name={asset.name} openAt={Date.parse(asset.listingAt)} compact />}
              </div>
            );
          })}
          {marketRows.map((tk) => {
            if ('training' in tk) {
              if (training && hasStarted(tk, training.serverTime)) {
                return <StartedTrainingRow key={tk.id} slot={tk} active={tk.pair === pair} stats={trainingRowStats.get(tk.id)} />;
              }
              return (
                <div className={`pair-row private-listing-row${pair === tk.pair ? ' active' : ''}`} key={tk.id} role="group" aria-label={trainingPairLabel(tk.pair)} data-pair={tk.pair}>
                  <Link className="private-listing-link" to={'/trade?listing=' + tk.id}
                    title={listingDate.format(tk.at)} aria-label={tk.training.name + ' ' + trainingPairLabel(tk.pair) + ' ' + listingDate.format(tk.at)}>
                    <img src={tk.training.logo} alt="" width="20" height="20" />
                    <b>{tk.market}</b>
                    <small className="private-listing-badge" lang="en">New Listing</small>
                  </Link>
                </div>
              );
            }
            // Rounded before the direction is picked from it, not after: a
            // change of -0.001% otherwise printed as a red, downward
            // "▼ -0.00%" — an arrow and a sign pointing at nothing.
            // A catalogue row without a last trade can carry provider zero
            // sentinels. Keep the instrument, but do not present it as free
            // or claim flat performance without a valid last-trade price.
            const lastPrice = typeof tk.lastPrice === 'string' && tk.lastPrice.trim() !== '' ? Number(tk.lastPrice) : NaN;
            const hasPrice = Number.isFinite(lastPrice) && lastPrice > 0;
            const rawChange = hasPrice ? parseChangePercentOrNull(tk.changePercent24h, tk.pair) : null;
            const change = rawChange === null ? null : Number(rawChange.toFixed(2));
            const up = change !== null && change >= 0;
            const priceText = hasPrice ? formatSpotBookNumber(lastPrice) : '—';
            const changeText = change === null ? '—' : `${up ? '+' : ''}${change.toFixed(2)}%`;
            return (
              <div
                key={tk.pair}
                data-pair={tk.pair}
                role="group"
                aria-label={tk.pair}
                className={`pair-row ${tk.pair === pair ? 'active' : ''}`}
              >
                {/* Compact five-cell row: star | logo | pair | price | 24h.
                    Seven-day performance belongs on the full Markets page;
                    keeping it out of this narrow rail preserves readable
                    tickers and logos at the default 258px width. */}
                <button
                  type="button"
                  className={`p-star${favorites.has(tk.pair) ? ' on' : ''}`}
                  onClick={(e) => toggleFavorite(tk.pair, e)}
                  title={t('trade.favorites')}
                  aria-label={`${t('trade.favorites')}: ${tk.pair}`}
                  aria-pressed={favorites.has(tk.pair)}
                >
                  <Star size={12} fill={favorites.has(tk.pair) ? 'currentColor' : 'none'} />
                </button>
                <button type="button" className="pair-select" aria-label={tk.pair} aria-pressed={tk.pair === pair} onClick={() => onChange(tk.pair)}>
                <span className="p-icon">
                  <CryptoIcon symbol={tk.pair.split('/')[0]} size={20} />
                </span>
                <span className="p-name">
                  <b className="p-base">{tk.pair.split('/')[0]}</b>
                  {(!effectiveQuoteFilter || tk.pair.split('/')[1] !== effectiveQuoteFilter) && <span className="p-quote">/{tk.pair.split('/')[1]}</span>}
                </span>
                <span className="p-price" data-compact={priceText.length > 10 || undefined} title={priceText}>{priceText}</span>
                <span className={`p-change${change === null ? '' : up ? ' up' : ' down'}`} data-compact={changeText.length > 7 || undefined}>
                  {changeText}
                </span>
                </button>
              </div>
            );
          })}

          {tickers.length === 0 && loadError && (
            <button className="pair-row" onClick={loadTickers}>
              <span className="p-name">{t('trade.loadPairsError')}</span>
            </button>
          )}
          {tickers.length > 0 && marketRows.length === 0 && upcomingRows.length === 0 && <div className="empty-state">{t('trade.nothingFound')}</div>}
        </div>

        {(onResizeStart || onResizeBy) && (
          <div className="pairs-resize-handle" onPointerDown={onResizeStart}
            role={onResizeBy ? 'separator' : undefined} tabIndex={onResizeBy ? 0 : undefined}
            aria-hidden={onResizeBy ? undefined : true} aria-label={onResizeBy ? t('nav.markets') : undefined}
            aria-orientation={onResizeBy ? 'vertical' : undefined}
            aria-valuemin={onResizeBy ? 240 : undefined} aria-valuemax={onResizeBy ? 340 : undefined} aria-valuenow={onResizeBy ? marketWidth : undefined}
            onKeyDown={event => { if (onResizeBy && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { event.preventDefault(); onResizeBy(event.key === 'ArrowLeft' ? -10 : 10); } }}>
            <GripVertical size={14} />
          </div>
        )}
      </div>
    );
  }
);

// Faint on an inactive column (still hints it's clickable), solid and
// pointing the live direction on the active one — the same small-arrow
// language the reference's own column headers use.
function SortArrow({ active, dir }: { active: boolean; dir: 1 | -1 }) {
  if (!active) return <span className="pch-arrow idle" aria-hidden>⇅</span>;
  return dir === -1 ? <ChevronDown size={11} /> : <ChevronUp size={11} />;
}
