import type { MarketTicker } from './api';
import { aithReadClock, isAith, validAithLease, type ListingReadLease } from '../../../src/shared/aithPublication';
import type { ORIGINAL_PROVENANCE } from '../../../src/shared/originalSimulationRegimes';

/**
 * TEST MARKETS — the pure half (no network, no React).
 *
 * VTA/NRX share deterministic market presentation in Markets, Search,
 * Favorites and the terminal. VTA retains its private sale restrictions;
 * listed NRX uses normal Spot account operations. The server owns the
 * simulation and the clock (src/services/testMarkets); this file only
 * reads what it serves and formats it. The network half is
 * lib/testMarketStore.
 */

export const TEST_ASSET_NOT_TRADABLE_MESSAGE = 'VOLTORA is a test asset and is not available for trading.';
export const TEST_ASSET_STATUS_LABEL = 'TEST · NOT TRADABLE';

/** Known before the first response, so a deep link or a starred pair is
 *  recognised as a test market without waiting on the network. */
/** Removed market: retain financial history elsewhere, never display or route new trading. */
export const isRetiredMarketPair = (value: string) => {
  const normalized = value.trim().toUpperCase().replace(/[_-]/g, '/');
  return normalized.split('/').some(symbol => symbol.trim() === 'NRX')
    || ['NRXUSDT', 'NRXSIMUSDT'].includes(normalized.replace(/\s/g, ''));
};

export const TEST_MARKET_PAIRS: readonly string[] = ['VTA/USDT'];

export interface TestMarketState {
  phase: 'pre-listing' | 'live';
  lastPrice: number | null;
  openPrice24h: number | null;
  change24hPercent: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  quoteVolume24h: number | null;
  serverTime: number;
}

export interface TestAsset {
  archived?: true;
  pair: string;
  symbol: string;
  name: string;
  quote: string;
  isTestAsset: true;
  isTradable: boolean;
  status: string;
  listingArmed: boolean;
  listingAt: string;
  initialPrice: number;
  state: TestMarketState;
  /** Managed listings only (Admin → Listings). */
  managed?: boolean;
  logo?: string | null;
  displayTimeZone?: string;
  /** The public pre-listing timer: `paused` shows the date without a countdown; the server keeps the market frozen. */
  countdown?: 'running' | 'paused';
  version?: number;
  readLease?: ListingReadLease;
  leaseDeadline?: number;
  /** History20 private test market (owner and allowlisted testers only), from the authenticated API. */
  privateTest?: true;
  /** What the terminal shows beside a private market: a model, settled in SIMUSDT, never withdrawable. */
  provenanceLabel?: string;
  /** Machine-readable classification; independent of presentation and execution permission. */
  provenance?: typeof ORIGINAL_PROVENANCE;
}

export interface TestMarketsSnapshot {
  serverTime: number;
  assets: TestAsset[];
  archivedPairs?: string[];
}

/** Presentation only: the server owns execution permission and market phase.
 * No market-wide notice («Учебный рынок · Торговля пока недоступна» and the like):
 * owner, 2026-10-22, «забороняю такі надписи … інтерфейс має бути чистий». Only the
 * listing's own schedule is shown. */
export function testMarketPresentation(asset: TestAsset, now: number) {
  // A paused timer arrives unarmed (the market stays frozen) but keeps its date on the page.
  const paused = asset.managed === true && asset.countdown === 'paused' && asset.state.phase === 'pre-listing';
  const scheduled = (asset.listingArmed || paused) && Number.isFinite(Date.parse(asset.listingAt));
  return {
    scheduleKey: !scheduled ? 'listing.dateUnconfirmed' as const
      : paused ? 'listing.countdownPaused' as const
      : asset.state.phase === 'pre-listing' && Date.parse(asset.listingAt) <= now
        ? 'listing.awaitingStart' as const : null,
    showDate: scheduled,
    showCountdown: scheduled && !paused && asset.state.phase === 'pre-listing' && Date.parse(asset.listingAt) > now,
  };
}

/**
 * Managed listings (Admin → Listings) are not in code: the public catalogue on
 * the market edge names them. Parsing that catalogue registers each pair here,
 * with its logo and whether it trades on Spot after listing.
 */
const MANAGED_PAIR_PATTERN = /^[A-Z][A-Z0-9]{1,9}\/USDT$/;
const managedListings = new Map<string, { symbol: string; logo: string | null; tradable: boolean; version?: number; leaseDeadline?: number }>();

export function registerManagedListings(assets: readonly TestAsset[]): void {
  for (const asset of assets) {
    const previous = managedListings.get(asset.pair);
    if (isLaunchedModelPair(asset.pair) && previous?.version !== undefined && asset.version !== undefined &&
        (asset.version < previous.version || (asset.version === previous.version && isAith(asset.pair) &&
          (asset.leaseDeadline ?? 0) < (previous.leaseDeadline ?? 0)))) continue;
    if (asset.managed) managedListings.set(asset.pair, { symbol: asset.symbol, logo: asset.logo ?? null, tradable: asset.isTradable, version: asset.version, leaseDeadline: asset.leaseDeadline });
  }
}

/**
 * History20 private test markets (owner and allowlisted testers only): a
 * reserved ticker quoted in SIMUSDT, served by the authenticated API
 * (/private-test/markets) and never by the public edge. The pair shape alone
 * keeps it off every public and venue route, before or without discovery;
 * the registry below only says which ones this session may open.
 */
export const PRIVATE_TEST_PAIR_PATTERN = /^VHX\d{2}\/SIMUSDT$/;
const privateTestMarkets = new Map<string, { symbol: string; logo: string | null }>();

export function isPrivateTestPair(pair: string | null | undefined): boolean {
  return typeof pair === 'string' && PRIVATE_TEST_PAIR_PATTERN.test(pair.toUpperCase());
}

/** Replaces what this session may open (the authenticated list is the whole truth). */
export function registerPrivateTestMarkets(assets: readonly TestAsset[]): void {
  privateTestMarkets.clear();
  for (const asset of assets) if (asset.privateTest) privateTestMarkets.set(asset.pair, { symbol: asset.symbol, logo: asset.logo ?? null });
}

export function isKnownPrivateTestMarket(pair: string | null | undefined): boolean {
  return typeof pair === 'string' && privateTestMarkets.has(pair.toUpperCase());
}

/** Launched display-only listings keep their identity during catalogue outages and cold navigation. */
export const isLaunchedModelPair = (pair: unknown): boolean =>
  typeof pair === 'string' && /^(AITH|ECLV|NRYIA|AELRI)\/USDT$/i.test(pair);

export function isManagedListingPair(pair: string | null | undefined): boolean {
  return isLaunchedModelPair(pair) || (typeof pair === 'string' && managedListings.has(pair.toUpperCase()));
}

/** A managed listing that trades on ordinary Spot once listed (the server enforces the time). */
export function isManagedTradablePair(pair: string | null | undefined): boolean {
  // A private market this session was served is open to it; the server re-checks every order.
  return !isAith(pair) && typeof pair === 'string' && (managedListings.get(pair.toUpperCase())?.tradable === true || isKnownPrivateTestMarket(pair));
}

export function managedListingVersion(pair: string): number | undefined {
  const listing = managedListings.get(pair.toUpperCase());
  return listing && (!isAith(pair) || aithReadClock() < (listing.leaseDeadline ?? 0)) ? listing.version : undefined;
}

/** The logo a published listing carries, by ticker. Never a registry lookup by ticker. */
export function managedListingLogo(symbol: string): string | null | undefined {
  for (const listing of managedListings.values()) if (listing.symbol === symbol.toUpperCase()) return listing.logo;
  for (const listing of privateTestMarkets.values()) if (listing.symbol === symbol.toUpperCase()) return listing.logo;
  return undefined;
}

export function isTestMarketPair(pair: string | null | undefined): boolean {
  return typeof pair === 'string' && (TEST_MARKET_PAIRS.includes(pair.toUpperCase()) || isManagedListingPair(pair) || isKnownPrivateTestMarket(pair));
}

const finiteOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * Accepts only the shape the server serves; anything else is `null`, never a guess.
 * `private` reads the authenticated private-test list: only reserved SIMUSDT
 * pairs with their provenance. A public source never yields one.
 */
export function parseTestMarkets(payload: unknown, source: 'public' | 'private' = 'public'): TestMarketsSnapshot | null {
  const body = payload as { serverTime?: unknown; assets?: unknown; archivedAssets?: unknown; archivedSymbols?: unknown } | null;
  if (!body || typeof body.serverTime !== 'number' || !Array.isArray(body.assets)) return null;
  const assets: TestAsset[] = [];
  const archived = source === 'public' && Array.isArray(body.archivedAssets) ? body.archivedAssets : [];
  const archivedRows = new Set(archived);
  for (const raw of [...body.assets, ...archived]) {
    const managed = raw?.managed === true;
    if (!raw || typeof raw.pair !== 'string' || raw.isTestAsset !== true) continue;
    const privateRow = isPrivateTestPair(raw.pair) || /SIMUSDT/i.test(raw.pair);
    if (privateRow !== (source === 'private')) continue;
    if (source === 'private') {
      const provenance = raw.provenance;
      if (!isPrivateTestPair(raw.pair) || provenance?.mode !== 'HISTORY20_PRIVATE_TEST' || provenance?.withdrawable !== false || provenance?.settlement !== 'SIMUSDT') continue;
      const listingAt = typeof raw.listingAt === 'string' ? Date.parse(raw.listingAt) : NaN;
      const state = raw.state ?? {};
      if (!Number.isFinite(listingAt) || (state.phase !== 'pre-listing' && state.phase !== 'live')) continue;
      assets.push({
        pair: raw.pair.toUpperCase(), symbol: String(raw.symbol ?? raw.pair.split('/')[0]), name: String(raw.name ?? raw.symbol),
        quote: 'SIMUSDT', isTestAsset: true,
        // Served only to an admitted participant; the server still decides every order.
        isTradable: true, status: typeof raw.status === 'string' ? raw.status : TEST_ASSET_STATUS_LABEL,
        listingArmed: typeof raw.listingArmed === 'boolean' ? raw.listingArmed : true, listingAt: raw.listingAt,
        initialPrice: finiteOrNull(raw.initialPrice) ?? 0,
        state: {
          phase: state.phase, lastPrice: finiteOrNull(state.lastPrice), openPrice24h: finiteOrNull(state.openPrice24h),
          change24hPercent: finiteOrNull(state.change24hPercent), high24h: finiteOrNull(state.high24h), low24h: finiteOrNull(state.low24h),
          volume24h: finiteOrNull(state.volume24h), quoteVolume24h: finiteOrNull(state.quoteVolume24h),
          serverTime: finiteOrNull(state.serverTime) ?? body.serverTime,
        },
        privateTest: true, version: raw.version,
        logo: typeof raw.logo === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(raw.logo) ? raw.logo : null,
        displayTimeZone: typeof raw.displayTimeZone === 'string' ? raw.displayTimeZone : 'UTC',
        provenanceLabel: typeof provenance.label === 'string' ? provenance.label : 'SIMUSDT',
      });
      continue;
    }
    if (isAith(raw.pair) && (!managed || raw.isTradable !== false || !validAithLease(raw.readLease, raw.version, body.serverTime))) continue;
    if (managed) {
      // A published listing: any well-formed USDT pair that is not a built-in test asset.
      if (isRetiredMarketPair(raw.pair)) continue;
      if (!MANAGED_PAIR_PATTERN.test(raw.pair.toUpperCase()) || TEST_MARKET_PAIRS.includes(raw.pair.toUpperCase()) || typeof raw.isTradable !== 'boolean') continue;
    } else if (!isTestMarketPair(raw.pair) || raw.isTradable !== (raw.pair.toUpperCase() === 'NRX/USDT')) continue;
    const listingAt = typeof raw.listingAt === 'string' ? Date.parse(raw.listingAt) : NaN;
    const state = raw.state ?? {};
    if (!Number.isFinite(listingAt) || (state.phase !== 'pre-listing' && state.phase !== 'live')) continue;
    assets.push({
      pair: raw.pair.toUpperCase(),
      symbol: String(raw.symbol ?? raw.pair.split('/')[0]),
      name: String(raw.name ?? raw.symbol),
      quote: String(raw.quote ?? raw.pair.split('/')[1]),
      isTestAsset: true,
      ...(archivedRows.has(raw) ? { archived: true as const } : {}),
      isTradable: raw.isTradable,
      status: typeof raw.status === 'string' ? raw.status : TEST_ASSET_STATUS_LABEL,
      listingArmed: typeof raw.listingArmed === 'boolean' ? raw.listingArmed : true,
      listingAt: raw.listingAt,
      initialPrice: finiteOrNull(raw.initialPrice) ?? 0,
      state: {
        phase: state.phase,
        lastPrice: finiteOrNull(state.lastPrice),
        openPrice24h: finiteOrNull(state.openPrice24h),
        change24hPercent: finiteOrNull(state.change24hPercent),
        high24h: finiteOrNull(state.high24h),
        low24h: finiteOrNull(state.low24h),
        volume24h: finiteOrNull(state.volume24h),
        quoteVolume24h: finiteOrNull(state.quoteVolume24h),
        serverTime: finiteOrNull(state.serverTime) ?? body.serverTime,
      },
      ...(managed ? {
        managed: true,
        ...(raw.provenance?.origin === 'ORIGINAL_GENERATIVE' && raw.isTradable === false &&
          raw.provenance.mode === 'DEMO_MODEL' && raw.provenance.historicalDataUsed === false &&
          raw.provenance.priceAndVolume === 'SIMULATED' && raw.provenance.withdrawable === false &&
          typeof raw.provenance.model === 'string'
          ? { provenance: { ...raw.provenance } } : {}),
        ...(raw.provenance?.origin !== 'ORIGINAL_GENERATIVE' && raw.isTradable === false && raw.provenance?.mode === 'DEMO_MODEL' && raw.provenance?.withdrawable === false
          ? { provenanceLabel: 'DEMO · SIMULATED · NO REAL TRADING' } : {}),
        version: raw.version,
        ...(isAith(raw.pair) ? { readLease: raw.readLease } : {}),
        logo: typeof raw.logo === 'string' && /^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(raw.logo) ? raw.logo : null,
        displayTimeZone: typeof raw.displayTimeZone === 'string' ? raw.displayTimeZone : 'UTC',
        countdown: raw.countdown === 'paused' ? 'paused' as const : 'running' as const,
      } : {}),
    });
  }
  const archivedPairs = source === 'public' && Array.isArray(body.archivedSymbols)
    ? body.archivedSymbols.filter((symbol: unknown): symbol is string => typeof symbol === 'string' && /^[A-Z0-9]{2,10}$/.test(symbol))
      .map((symbol: string) => `${symbol}/USDT`)
    : [];
  return { serverTime: body.serverTime, assets, ...(archivedPairs.length ? { archivedPairs } : {}) };
}

export type TestMarketTicker = MarketTicker & { isTestAsset: true };

/**
 * The asset as a row of the shared ticker map, so the terminal rail lists
 * it with no change of its own. Before the listing every figure is an
 * empty string, which the rail already renders as a dash and sorts last —
 * never a zero price or a flat change.
 */
export function testAssetTicker(asset: TestAsset): TestMarketTicker {
  const live = asset.state.phase === 'live' && asset.state.lastPrice !== null;
  const text = (value: number | null) => (live && value !== null ? String(value) : '');
  const last = text(asset.state.lastPrice);
  return {
    pair: asset.pair,
    lastPrice: last,
    bidPrice: last,
    askPrice: last,
    high24h: text(asset.state.high24h),
    low24h: text(asset.state.low24h),
    volume24h: text(asset.state.volume24h),
    quoteVolume24h: text(asset.state.quoteVolume24h),
    changePercent24h: text(asset.state.change24hPercent),
    isTestAsset: true,
  };
}

/**
 * The venue tickers plus the test rows. Only added once the venue snapshot
 * has rows: a feed that is down must still read as down, not as a list
 * holding one simulated market.
 */
export function withTestMarketTickers<T extends MarketTicker>(tickers: Map<string, T>, assets: readonly TestAsset[]): Map<string, T | TestMarketTicker> {
  if (tickers.size === 0) return tickers;
  if (assets.length === 0 && ![...tickers.keys()].some(isRetiredMarketPair)) return tickers;
  const merged = new Map<string, T | TestMarketTicker>([...tickers].filter(([pair]) => !isRetiredMarketPair(pair)));
  for (const asset of assets) if (!isRetiredMarketPair(asset.pair)) merged.set(asset.pair, testAssetTicker(asset));
  return merged;
}

export function withoutTestMarkets<T extends { pair: string }>(rows: readonly T[]): T[] {
  return rows.filter((row) => !isRetiredMarketPair(row.pair) && !isTestMarketPair(row.pair));
}

export function matchesTestAssetSearch(asset: Pick<TestAsset, 'pair' | 'symbol' | 'name'>, query: string): boolean {
  if (isRetiredMarketPair(asset.pair)) return false;
  const q = query.trim().toLowerCase().replace(/[\s/_-]/g, '');
  if (!q) return true;
  return [asset.pair, asset.symbol, asset.name].some((field) => field.toLowerCase().replace(/[\s/_-]/g, '').includes(q));
}

// ── Formatting ──────────────────────────────────────────────────────────

/** "+55,134.60%": grouped, always signed, two decimals — a four- or
 *  five-digit move must stay readable in a 90px column. */
export function formatTestPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const rounded = Number(value.toFixed(2));
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

/**
 * Two decimals from 10 USDT, four from 1, six below 1 (0.010000). Below 0.01
 * a price keeps at least four significant digits, down to the listing price
 * step (1e-10): a managed listing may start at 1e-8, which six fixed
 * decimals printed as 0.000000.
 */
function testPriceDecimals(abs: number): number {
  if (abs >= 10) return 2;
  if (abs >= 1) return 4;
  if (!(abs > 0)) return 6;
  return Math.min(10, Math.max(6, 3 - Math.floor(Math.log10(abs))));
}

export function formatTestPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return '—';
  const decimals = testPriceDecimals(value);
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** Chart axis and crosshair: the same magnitude rule, no dash (the axis always has a value). */
export function formatTestAxisPrice(value: number): string {
  if (!Number.isFinite(value)) return '';
  const decimals = testPriceDecimals(Math.abs(value));
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** A signed price move, at the decimals of the price it moved from. Zero is "0.000000", never a dash. */
export function formatTestPriceChange(change: number | null, reference: number | null): string {
  if (change === null || reference === null || !Number.isFinite(change) || !Number.isFinite(reference) || reference <= 0) return '—';
  const decimals = testPriceDecimals(reference);
  const rounded = Number(change.toFixed(decimals));
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return `${sign}${Math.abs(rounded).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

/** Percent change of `price` against the listing price: the asset's whole run. */
export function sinceListingPercent(asset: Pick<TestAsset, 'initialPrice' | 'state'>): number | null {
  const last = asset.state.lastPrice;
  if (asset.state.phase !== 'live' || last === null || !(asset.initialPrice > 0)) return null;
  return (last / asset.initialPrice - 1) * 100;
}

/** 12,345,678 → "12.35M"; the volume column's compact form. */
export function formatTestCompact(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const [div, suffix] = abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : abs >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${(value / div).toLocaleString('en-US', { minimumFractionDigits: suffix ? 2 : 0, maximumFractionDigits: 2 })}${suffix}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "27 Sep 2026 · 16:00 UTC" — always UTC, whatever the viewer's zone. */
export function formatListingTime(listingAt: string | number): string {
  const date = new Date(listingAt);
  if (!Number.isFinite(date.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()} · ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

/** Show the same opening instant in UTC and Moscow time, including a date change. */
export function formatListingMoment(listingAt: string | number, locale: string): string {
  const date = new Date(listingAt);
  if (!Number.isFinite(date.getTime())) return '—';
  let language: string;
  try { language = Intl.getCanonicalLocales(locale)[0] ?? 'ru-RU'; }
  catch { language = 'ru-RU'; }
  const day = (timeZone: string) => new Intl.DateTimeFormat(language, {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
  const time = (timeZone: string) => new Intl.DateTimeFormat(language, {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
  const utcDay = day('UTC');
  const moscowDay = day('Europe/Moscow');
  const moscowDate = moscowDay === utcDay ? '' : moscowDay + ' — ';
  return utcDay + ' — ' + time('UTC') + ' UTC / ' + moscowDate + time('Europe/Moscow') + ' МСК';
}

export interface CountdownParts { days: number; hours: number; minutes: number; seconds: number; done: boolean }

export function countdownParts(msLeft: number): CountdownParts {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
    done: msLeft <= 0,
  };
}

export function listingTimeLeft(at: number, now: number, unit: (key: 'listings.unitDay' | 'listings.unitHour' | 'listings.unitMinute') => string): string | null {
  if (!Number.isFinite(at) || at <= now) return null;
  const { days, hours, minutes } = countdownParts(at - now);
  if (days > 0) return `${days} ${unit('listings.unitDay')} ${hours} ${unit('listings.unitHour')}`;
  if (hours > 0) return `${hours} ${unit('listings.unitHour')} ${minutes} ${unit('listings.unitMinute')}`;
  return `${Math.max(1, minutes)} ${unit('listings.unitMinute')}`;
}

/**
 * Appends the dev-only preview clock. The caller decides whether preview is
 * allowed at all (a build flag); the server honours it only outside
 * production with its own explicit flag, so this can never move the real
 * market's clock.
 */
export const SIMULATION_PREVIEW_PARAM = 'simulationPreviewTime';

export function withSimulationPreview(url: string, previewTime: string | null): string {
  if (!previewTime) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${SIMULATION_PREVIEW_PARAM}=${encodeURIComponent(previewTime)}`;
}

export function testMarketSlug(pair: string): string {
  return pair.toUpperCase().replace('/', '-');
}

/** Public schedule labels are independent of the zone used to enter the listing. */
export function managedListingTime(value: string, _timeZone: string, locale = 'ru-RU'): string {
  return formatListingMoment(value, locale);
}
