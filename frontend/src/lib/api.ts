import { createProfileReferral } from './profileReferral';
import { browserFetch as fetch } from './browserActivity';
import { createReadCoalescer } from './readCoalescer';
import type { SyntheticCopyTradingResponse } from './syntheticCopyTrading';
import { fetchNrxPublic, isEdgeMarketPair } from './nrxMarket';
import type { CardApplicationSnapshot, CardProduct } from '../pages/crypto-card-final/cardApplicationState';

const TOKEN_KEY = 'exchange_token';

// On the docker-compose/VPS setup, Caddy serves frontend and backend under
// the SAME domain, so a relative '/api/v1' path works. On platforms like
// Render, the frontend and backend end up on different subdomains — set
// VITE_API_URL (at build time) to the backend's full URL + /api/v1 in that
// case. Falls back to the relative path when unset, so nothing changes for
// the single-domain deployment.
export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export interface WalletConversionQuote {
  quoteId: string; fromAsset: string; toAsset: string; fromAmount: string; toAmount: string;
  fromPriceUsd: string; toPriceUsd: string; fee: '0'; source: 'kraken'; pricing: 'bid-ask'; fetchedAt: number; expiresAt: number;
}
export interface WalletConversionReceipt extends WalletConversionQuote { status: 'APPLIED'; operationId: string; createdAt: string }

export interface VtaSaleReceipt { id: string; price: string; quantity: string; proceeds: string }
export interface VtaDemoSnapshot {
  account: { id: string; scope: 'SIMULATION_SPOT'; cashPolicy: 'SHARED_DEMO_BALANCE'; active: boolean };
  asOf: number;
  valuationSource: 'VOLTORA_SIMULATION';
  totalValueUsd: string | null;
  balances: { asset: string; available: string; locked: string; priceUsd: string | null; valueUsd: string | null }[];
  sales: (VtaSaleReceipt & { createdAt: string })[];
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
  notifySessionChange();
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
  notifySessionChange();
}

/**
 * Session-change notification.
 *
 * Shared, module-level caches of AUTHENTICATED data outlive the components
 * that read them — a logout is a client-side route change, not a reload,
 * so nothing unmounts the module. Anything holding account data therefore
 * has to be told when the session changes, so it can drop what it holds
 * before the next user can see it.
 *
 * This only broadcasts; it does not touch the token, the request path or
 * any header. Listeners must not throw — one bad listener may not stop the
 * others from clearing their state.
 */
type SessionListener = () => void;
const sessionListeners = new Set<SessionListener>();
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key === TOKEN_KEY || event.key === null) notifySessionChange();
});

export function onSessionChange(listener: SessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

function notifySessionChange() {
  for (const listener of Array.from(sessionListeners)) {
    try {
      listener();
    } catch {
      // A listener that fails must not prevent the rest from clearing.
    }
  }
}

/** The normalized spot ticker every VOLTEX surface renders. Shape is
 *  unchanged from what /market/external/tickers always returned; it is
 *  named here so the gateway store and the components share one type. */
export interface MarketTicker {
  pair: string;
  lastPrice: string;
  bidPrice: string;
  askPrice: string;
  high24h: string;
  low24h: string;
  volume24h: string;
  quoteVolume24h: string;
  /** Already a percentage value (e.g. "2.10" = +2.10%) — see
   *  lib/priceChange.ts. Never re-multiply by 100. */
  changePercent24h: string;
}

export interface GlobalMarketSnapshot {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominancePercent: number | null;
  ethDominancePercent: number | null;
  marketCapChangePercent24h: number | null;
}

/** A gateway section: real data with provenance, or an explicit absence
 *  carrying no value fields at all. */
export type GatewaySection<T> =
  | ({ available: true; value: T } & { source: string; fetchedAt: number; stale: boolean })
  | { available: false; reason: string; detail?: string };

export interface MarketSnapshotResponse {
  tickers: GatewaySection<MarketTicker[]>;
  overview: GatewaySection<GlobalMarketSnapshot>;
  sentiment: GatewaySection<{ value: number; classification: string; updatedAt: number }>;
}

// ── Analytics ──────────────────────────────────────────────────────

export interface AnalyticsMarketOverview {
  totalMarketCapUsd: number;
  totalVolume24hUsd: number;
  btcDominancePercent: number | null;
  ethDominancePercent: number | null;
  marketCapChangePercent24h: number | null;
}

export interface AnalyticsSentiment {
  value: number;
  classification: string;
  updatedAt: number;
}

/** One VOLTEX contract. Every field is independently nullable — a missing
 *  figure is `null` and renders as a dash, never as 0. */
export interface AnalyticsContract {
  symbol: string;
  markPrice: string | null;
  indexPrice: string | null;
  openInterestBase: string | null;
  openInterestUsd: string | null;
  fundingRate: string | null;
  fundingAppliedAt: number | null;
}

export interface AnalyticsDerivatives {
  /** Always 'venue'. This is VOLTEX's own book, never market-wide. */
  scope: 'venue';
  intervalHours: number;
  nextSettlementAt: number;
  contracts: AnalyticsContract[];
}

/** An external derivatives venue. Never VOLTEX. */
export type DerivativesVenue = 'binance' | 'okx';

/** Which venues actually produced a multi-venue figure. The UI's source
 *  label is derived from THIS, so it can never keep naming a venue that
 *  was down when the number was assembled. */
export interface VenueAttribution {
  venue: DerivativesVenue;
  contract: string;
  fetchedAt: number;
  stale: boolean;
}

export type MultiVenueSection<T> = GatewaySection<T> & { venues?: VenueAttribution[] };

export interface VenueOpenInterest {
  venue: DerivativesVenue;
  contract: string;
  baseAsset: string;
  openInterestBase: number | null;
  openInterestUsd: number | null;
  fetchedAt: number;
  stale: boolean;
}

/** Tracked venues, NOT the whole market — see the venue list. */
export interface AnalyticsTrackedOpenInterest {
  baseAsset: string;
  totalOpenInterestUsd: number | null;
  venues: VenueOpenInterest[];
}

export interface VenueFunding {
  venue: DerivativesVenue;
  contract: string;
  /** A fraction. A real 0 is flat funding; `null` is unreported. */
  fundingRate: number | null;
  nextFundingTime: number | null;
  intervalHours: number | null;
  fetchedAt: number;
  stale: boolean;
}

export interface AnalyticsFundingComparison {
  baseAsset: string;
  venues: VenueFunding[];
}

export interface VenueBasis {
  venue: DerivativesVenue;
  contract: string;
  markPrice: number | null;
  indexPrice: number | null;
  /** (mark - index) / index, as a percentage. */
  basisPercent: number | null;
  fetchedAt: number;
  stale: boolean;
}

export interface AnalyticsBasisComparison {
  baseAsset: string;
  venues: VenueBasis[];
}

/** Three DIFFERENT measures. Never merged into one ratio. */
export type LongShortRatioKind = 'global_account' | 'top_account' | 'top_position';

export interface LongShortRatio {
  venue: DerivativesVenue;
  contract: string;
  kind: LongShortRatioKind;
  longAccount: number | null;
  shortAccount: number | null;
  longShortRatio: number | null;
  period: string;
  observedAt: number | null;
  fetchedAt: number;
  stale: boolean;
}

/** Tracked-venue derivatives statistics for one base asset — the two
 *  figures the Futures header shows as market reference data. */
/** One armed futures protective trigger, exactly as the server holds it. */
export interface FuturesProtectionTrigger {
  id: string;
  kind: 'TAKE_PROFIT' | 'STOP_LOSS';
  triggerPrice: string;
  /** PENDING | TRIGGERING | EXECUTED | CANCELLED | FAILED. */
  status: string;
  /** Why the last attempt failed, when it did. Protection is not dropped on
   *  a failure — a FAILED trigger is retried while the position is open. */
  lastError: string | null;
  attempts: number;
  /** Compare-and-swap token. Bumped by every mutation, so two versions of
   *  the same trigger are distinguishable even though the id does not move. */
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface FuturesPositionProtection {
  positionId: string;
  takeProfit: FuturesProtectionTrigger | null;
  stopLoss: FuturesProtectionTrigger | null;
}

export interface FuturesMarketStats {
  baseAsset: string;
  /** Summed over the venues that publish a comparable quote turnover.
   *  `null` means none did — never zero turnover. */
  turnover24hUsd: number | null;
  turnoverVenues: DerivativesVenue[];
  /** Summed BASE units, only across venues reporting base units. */
  openInterestBase: number | null;
  openInterestUsd: number | null;
  /** Contributors per metric: they genuinely differ, and a base figure
   *  must be credited to the venues that supplied base units. */
  openInterestBaseVenues: DerivativesVenue[];
  openInterestUsdVenues: DerivativesVenue[];
}

export interface AnalyticsPositioning {
  baseAsset: string;
  ratios: LongShortRatio[];
}

export interface AnalyticsVolatilityWindow {
  window: '24h' | '7d' | '30d';
  /** Annualized realized volatility in percent; null when the window had
   *  too few real observations. Never 0 as a stand-in. */
  annualizedPercent: number | null;
  samples: number;
}

export interface AnalyticsRealizedVolatility {
  baseAsset: string;
  pair: string;
  interval: string;
  method: 'log_return_stddev_annualized';
  windows: AnalyticsVolatilityWindow[];
}

export interface AnalyticsCorrelationPair {
  a: string;
  b: string;
  correlation: number;
  samples: number;
}

export interface AnalyticsCorrelations {
  assets: string[];
  interval: string;
  lookbackHours: number;
  pairs: AnalyticsCorrelationPair[];
  method: 'pearson_log_returns';
}

export interface AnalyticsSectorPerformance {
  category: string;
  changePercent24h: number;
  /** Constituents that actually reported a return. */
  constituents: number;
  weighting: 'market_cap' | 'equal';
}

export interface AnalyticsSectorRotation {
  window: '24h';
  sectors: AnalyticsSectorPerformance[];
  universe: number;
}

export interface LiquidationEvent {
  id: string;
  symbol: string;
  baseAsset: string;
  side: 'LONG' | 'SHORT';
  price: number;
  quantity: number;
  notionalUsd: number;
  tradeTime: number;
}

export interface LiquidationBucket {
  fromPrice: number;
  toPrice: number;
  longNotionalUsd: number;
  shortNotionalUsd: number;
  eventCount: number;
}

export interface LiquidationWindow {
  hours: number;
  from: number;
  to: number;
  coverageStartAt: number | null;
  coverageComplete: boolean;
  eventCount: number;
  longNotionalUsd: number;
  shortNotionalUsd: number;
  totalNotionalUsd: number;
  largestEvent: LiquidationEvent | null;
  buckets: LiquidationBucket[];
  recent: LiquidationEvent[];
}

export interface LiquidationsValue {
  baseAsset: string;
  connected: boolean;
  streamStartedAt: number | null;
  lastMessageAt: number | null;
  windows: LiquidationWindow[];
}

export interface ImpliedVolatilityValue {
  baseAsset: string;
  current: number;
  open24h: number | null;
  high24h: number | null;
  low24h: number | null;
  change24hPercent: number | null;
  resolutionSeconds: number;
  points: number;
}

export interface FuturesCurvePoint {
  instrument: string;
  expiryAt: number;
  markPrice: number;
  referencePrice: number;
  basisPercent: number;
  annualizedBasisPercent: number;
  openInterest: number | null;
  openInterestUnit: 'USD' | 'BASE';
}

export interface FuturesTermStructureValue {
  baseAsset: string;
  referencePrice: number;
  points: FuturesCurvePoint[];
}

export interface AnalyticsSnapshot {
  generatedAt: number;
  /** Contracts VOLTEX actually lists; native metrics must match this list. */
  contracts: string[];
  /** Base assets the external/derived modules cover. */
  trackedAssets: string[];
  selectedAsset: string | null;
  sections: {
    marketOverview: GatewaySection<AnalyticsMarketOverview>;
    sentiment: GatewaySection<AnalyticsSentiment>;
    /** VOLTEX's own book. Never mixed with the external sections below. */
    derivatives: GatewaySection<AnalyticsDerivatives>;
    externalOpenInterest: MultiVenueSection<AnalyticsTrackedOpenInterest>;
    externalFunding: MultiVenueSection<AnalyticsFundingComparison>;
    perpetualBasis: MultiVenueSection<AnalyticsBasisComparison>;
    longShortPositioning: GatewaySection<AnalyticsPositioning>;
    realizedVolatility: GatewaySection<AnalyticsRealizedVolatility>;
    cryptoCorrelations: GatewaySection<AnalyticsCorrelations>;
    sectorRotation: GatewaySection<AnalyticsSectorRotation>;
    liquidations: GatewaySection<LiquidationsValue>;
    impliedVolatility: GatewaySection<ImpliedVolatilityValue>;
    futuresTermStructure: GatewaySection<FuturesTermStructureValue>;
  };
  /** Designed modules with no legitimate source yet. Each carries a
   *  reason and NO value-carrying fields. */
  unsupported: Record<string, { available: false; reason: string; detail?: string }>;
}

/** Market-WIDE reference figures (CoinGecko). Every field is nullable and
 *  nothing is coerced: `null` means the provider did not report it and
 *  renders as a dash, while a genuine `0` arrives as `0`.
 *
 *  These are NOT VOLTEX execution prices — a tradable asset's terminal
 *  price comes from the Kraken reference path the trading surfaces use.
 *  The two are never mixed. */
export interface AssetMarketSnapshot {
  priceUsd: number | null;
  changePercent24h: number | null;
  changePercent7d?: number | null;
  changePercent30d?: number | null;
  marketCapUsd: number | null;
  volume24hUsd: number | null;
  circulatingSupply: number | null;
}

export interface CanonicalAsset {
  id: string;
  symbol: string;
  name: string;
  logoUrl: string | null;
  providers: { coingecko?: string; kraken?: string };
  /** The REAL executable VOLTEX pairs for this asset. Empty means the
   *  asset is catalogue-only — there is no market to route a trade to. */
  tradingPairs: string[];
  tradable: boolean;
  metadataSource: string;
  rank: number | null;
  ambiguous: boolean;
  collidingIds: string[];
  /** `null` for a venue-only listing the catalogue does not cover. */
  market: AssetMarketSnapshot | null;
}

export type AssetSortKey = 'rank' | 'marketCap' | 'volume24h' | 'price' | 'change24h' | 'change7d' | 'change30d' | 'symbol' | 'name';

export type AssetCatalogueResponse = GatewaySection<{
  assets: CanonicalAsset[];
  /** Rows passing the filter, before pagination. */
  matched: number;
  /** The whole catalogue regardless of filter, so a filtered view can say
   *  "12 of 517" instead of implying the catalogue shrank. */
  catalogueTotal: number;
  tradableCount: number;
  collisions: string[];
  metadataComplete: boolean;
  limit: number;
  offset: number;
}>;

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** The parsed error body. Routes that fail in a way the UI must react to
     *  (email verification pending, a wrong OTP, a resend cooldown) return a
     *  machine-readable `code` alongside the message; branching on that is
     *  reliable, branching on message text is not. */
    public body: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

// RequireAuth (App.tsx) only checks whether a token is PRESENT in
// localStorage, not whether it's still valid — that's a cheap, synchronous
// check made before any network round-trip. So an expired/stale token
// (session timeout, or the token was issued against a server that's since
// restarted) leaves the SPA rendering as "logged in" while every API call
// underneath silently 401s — confusing, since nothing on screen explains
// why buttons stop doing anything. Only applies when a token was actually
// attached to THIS request: a wrong-password 401 on /auth/login has no
// token to invalidate and must surface as a normal form error instead.
function handleUnauthorized(status: number, hadToken: boolean) {
  if (status === 401 && hadToken) {
    clearToken();
    window.location.href = '/';
  }
}

// Validation failures come back as Zod's error.flatten() shape
// ({formErrors, fieldErrors}), not a plain string — a bare `.toString()`
// on that object collapses to the useless "[object Object]". Pull the
// actual issue text out instead; a plain string error still passes through.
function extractErrorMessage(body: any, status: number): string {
  const err = body?.error;
  if (typeof err === 'string' && err) return err;
  if (err && typeof err === 'object') {
    const messages: string[] = [
      ...(Array.isArray(err.formErrors) ? err.formErrors : []),
      ...(err.fieldErrors && typeof err.fieldErrors === 'object'
        ? Object.values(err.fieldErrors).flatMap((v) => (Array.isArray(v) ? (v as string[]) : []))
        : []),
    ];
    if (messages.length > 0) return messages.join('; ');
  }
  return `Request failed (${status})`;
}

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (getToken() !== token) throw new DOMException('Session changed', 'AbortError');
  if (!res.ok) {
    if (getToken() === token) handleUnauthorized(res.status, !!token);
    const body = await res.json().catch(() => ({}));
    throw new ApiError(extractErrorMessage(body, res.status), res.status, body);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// A bounded VTA request never retries a write. Timeout leaves its saved intent
// unresolved; read-only lookup or an explicit same-key retry resolves it.
async function vtaRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try { return await request<T>(path, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

// Like request(), but for multipart/form-data (file uploads) — the browser
// sets the Content-Type boundary itself, so it must NOT be set manually.
export interface SpotOrderRecord {
  id: string;
  pair: string;
  side: 'BUY' | 'SELL';
  type: string;
  price: string | null;
  triggerPrice: string | null;
  ocoGroupId: string | null;
  originalQuantity: string;
  remainingQuantity: string;
  status: string;
  createdAt: string;
}
const readSpotOrders = createReadCoalescer<SpotOrderRecord[]>(1500);
// This promise window holds authenticated order data. A URL alone is not an
// account identity: logout/login can switch users without reloading this module.
// Clear immediately on session notifications AND guard direct token changes.
let spotOrdersSessionToken: string | null | undefined;
onSessionChange(() => {
  readSpotOrders.clear();
  spotOrdersSessionToken = undefined;
});

async function requestForm<T>(path: string, formData: FormData): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: formData,
  });
  if (!res.ok) {
    if (getToken() === token) handleUnauthorized(res.status, !!token);
    const body = await res.json().catch(() => ({}));
    throw new ApiError(extractErrorMessage(body, res.status), res.status, body);
  }
  return res.json();
}

// Fetches an authenticated binary resource (KYC document image) and hands
// back an object URL the caller must revoke when done with it, plus its
// content type (object URLs don't carry a file extension to sniff).
async function requestBlobUrl(path: string): Promise<{ url: string; contentType: string }> {
  const token = getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!res.ok) {
    if (getToken() === token) handleUnauthorized(res.status, !!token);
    throw new ApiError(`Request failed (${res.status})`, res.status);
  }
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), contentType: blob.type };
}

export interface CfdPosition {
  id: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  size: string;
  entryPrice: string;
  leverage: number;
  initialMargin: string;
  liquidationPrice: string;
  status: string;
  realizedPnl: string;
  openedAt: string;
  closedAt: string | null;
}

/** What /auth/register answers with, and what a login rejected for an
 *  unverified address carries in its error body. */
/** A real ledger balance, valued by the same endpoint that totals it. */
interface RealBalance {
  asset: string;
  available: string;
  locked: string;
  priceUsd: number | null;
  valueUsd: number | null;
}

export type KycReviewStage =
  | 'NOT_STARTED' | 'UNDER_REVIEW' | 'DOCUMENT_REQUIRED' | 'SELFIE_REQUIRED' | 'DOCUMENT_AND_SELFIE_REQUIRED'
  | 'MATERIALS_RECEIVED' | 'RE_REVIEW' | 'APPROVED' | 'REJECTED';
export type KycMaterialKind = 'DOCUMENT' | 'SELFIE' | 'DOCUMENT_AND_SELFIE';
export type KycDocumentReason = 'BLURRY' | 'UNREADABLE' | 'CROPPED' | 'LOW_LIGHT' | 'OTHER';

/** What the user sees about an open request: the ask and the reason, nothing internal. */
export interface KycMaterialRequestView {
  id: string;
  kind: KycMaterialKind;
  documentReason: KycDocumentReason | null;
  documentReasonText: string | null;
  selfieComment: string | null;
  documentRequested: boolean;
  selfieRequested: boolean;
  documentReceived: boolean;
  selfieReceived: boolean;
  createdAt: string;
}

/** The admin's view of one request, newest first in a submission's history. */
export interface AdminKycMaterialRequest {
  id: string;
  kind: KycMaterialKind;
  status: 'OPEN' | 'RECEIVED' | 'CLOSED';
  documentReason: KycDocumentReason | null;
  documentReasonText: string | null;
  selfieComment: string | null;
  requestedBy: string;
  createdAt: string;
  document: { receivedAt: string | null; messageId: string | null; mimeType: string | null; sizeBytes: number | null } | null;
  selfie: {
    receivedAt: string | null; messageId: string | null; mimeType: string | null; sizeBytes: number | null;
    consentAt: string | null; consentVersion: string | null;
  } | null;
  acknowledgedAt: string | null;
  closedAt: string | null;
  closedOutcome: 'APPROVED' | 'REJECTED' | 'SUPERSEDED' | null;
}

const profileReferral = createProfileReferral(getToken);
onSessionChange(profileReferral.clear);

export function getCardReferralCode() {
  return profileReferral.read(api.getMe, api.getReferralMe);
}

export const api = {
  // Read-only modeled strategy history on the normal backend. The legacy
  // internal simulation controls remain separate and cannot reset these ledgers.
  getNazarCopyTrading: () => request<SyntheticCopyTradingResponse>('/copy-trading/nazar'),
  getKseniaCopyTrading: () => request<import('./kseniaCopyTrading').KseniaResponse>('/copy-trading/ksenia'),
  getCopyStrategyIdentities: () => request<{ identities: (import('./kseniaCopyTrading').PublicStrategyIdentity | null)[] }>('/copy-trading/identities'),
  /** Creates the account and returns a real session token straight away —
   *  the same token shape /auth/login issues. There is no intermediate
   *  verification step and no second call to make. */
  register: (email: string, password: string, ref?: string) =>
    request<{ token: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, ref }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string } | { requires2fa: true; pendingToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  /** Ends this session on the server as well; the caller clears the token. */
  logout: () => request<{ status: 'ok' }>('/auth/logout', { method: 'POST' }),

  loginWith2FA: (pendingToken: string, code: string) =>
    request<{ token: string }>('/auth/login/2fa', {
      method: 'POST',
      body: JSON.stringify({ pendingToken, code }),
    }),

  getOrderBook: (pair: string) =>
    request<{
      pair: string;
      bids: { price: string; quantity: string; orders: number }[];
      asks: { price: string; quantity: string; orders: number }[];
      timestamp: number;
    }>(`/orderbook/${pair}`),

  placeOrder: (params: {
    pair: string;
    side: 'BUY' | 'SELL';
    type: 'LIMIT' | 'MARKET' | 'STOP_LIMIT' | 'STOP_MARKET' | 'TAKE_PROFIT_LIMIT' | 'TAKE_PROFIT_MARKET';
    price?: string;
    triggerPrice?: string;
    quantity: string;
    /** With Demo Spot on: a retry after a lost response returns the same order. */
    requestId?: string;
  }) => request('/orders', { method: 'POST', body: JSON.stringify(params) }),

  placeOcoOrder: (params: {
    pair: string;
    side: 'BUY' | 'SELL';
    quantity: string;
    takeProfitPrice: string;
    stopTriggerPrice: string;
    stopLimitPrice: string;
    requestId?: string;
  }) =>
    request<{ ocoGroupId: string; takeProfitOrderId: string; stopOrderId: string }>('/orders/oco', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  cancelOrder: (orderId: string) => request(`/orders/${orderId}`, { method: 'DELETE' }),

  // Moves a still-pending SL/TP order's trigger (and execution) price —
  // powers dragging its line on the chart.
  updateOrderTrigger: (orderId: string, params: { triggerPrice?: string; price?: string }) =>
    request<{ id: string; triggerPrice: string; price: string | null }>(`/orders/${orderId}/trigger`, {
      method: 'PATCH',
      body: JSON.stringify(params),
    }),

  // Demo trading — admin-only sandbox, its own order book/balances,
  // completely separate from the real ones above.
  getDemoBalances: () => request<{ asset: string; available: string; locked: string }[]>('/demo/balances'),
  getVtaDemo: () => vtaRequest<VtaDemoSnapshot>('/demo/vta'),
  getVtaSale: (requestId: string) => vtaRequest<{ receipt: VtaSaleReceipt | null }>(`/demo/vta/sales/${encodeURIComponent(requestId)}`),
  sellVtaDemo: (requestId: string, quantity: string) => vtaRequest<VtaSaleReceipt>('/demo/vta/sell', {
    method: 'POST', body: JSON.stringify({ requestId, quantity }),
  }),

  getDemoOrderBook: (pair: string) =>
    request<{
      pair: string;
      bids: { price: string; quantity: string; orders: number }[];
      asks: { price: string; quantity: string; orders: number }[];
      timestamp: number;
    }>(`/demo/orderbook/${pair}`),

  placeDemoOrder: (params: { pair: string; side: 'BUY' | 'SELL'; type: 'LIMIT' | 'MARKET'; price?: string; quantity: string }) =>
    request('/demo/orders', { method: 'POST', body: JSON.stringify(params) }),

  getDemoOpenOrders: () =>
    request<
      {
        id: string;
        pair: string;
        side: 'BUY' | 'SELL';
        type: 'LIMIT' | 'MARKET';
        price: string | null;
        originalQuantity: string;
        remainingQuantity: string;
        status: string;
        createdAt: string;
      }[]
    >('/demo/orders/open'),

  // Demo Spot (Issue #592): with the server's DEMO_SPOT_ENABLED an
  // admin-credited account trades the demo ledger too (see lib/demoSpot).
  getDemoSpotAccess: () => request<{ enabled: boolean; admitted: boolean; ledger?: 'spot' | 'demo' | 'none' }>('/demo/spot/access'),

  /** `requestId` makes a retry after a lost response return the same order. */
  placeDemoSpotOrder: (params: { pair: string; side: 'BUY' | 'SELL'; type: 'LIMIT' | 'MARKET'; price?: string; quantity: string; requestId: string }) =>
    request('/demo/orders', { method: 'POST', body: JSON.stringify(params) }),

  getDemoOrderHistory: () =>
    request<
      {
        id: string;
        pair: string;
        side: 'BUY' | 'SELL';
        type: 'LIMIT' | 'MARKET';
        price: string | null;
        originalQuantity: string;
        remainingQuantity: string;
        status: string;
        createdAt: string;
      }[]
    >('/demo/orders/history'),

  cancelDemoOrder: (orderId: string) => request(`/demo/orders/${orderId}`, { method: 'DELETE' }),

  getDemoTrades: (pair: string) =>
    request<{ id: string; pair: string; price: string; quantity: string; side: 'BUY' | 'SELL'; executedAt: string }[]>(
      `/demo/trades/${pair}`
    ),

  // Wallet page's profit chart — the client already computes total
  // portfolio value (spot + futures), this just persists/reads it back.
  /**
   * Everything the Wallet page needs about what the account is worth: the
   * spendable ledger, valued once, server-side.
   *
   * An asset the account holds but nobody could price is LEFT OUT of the
   * totals and named in `unpricedAssets`, never summed as zero — so
   * `valuationComplete: false` means every total here is a floor, and an
   * interface showing the total has to say so.
   */
  getWalletOverview: (signal?: AbortSignal) =>
    request<{
      real: {
        spot: RealBalance[];
        futures: RealBalance[];
        spotValueUsd: number;
        futuresValueUsd: number;
        totalValueUsd: number;
      };
      valuationComplete: boolean;
      unpricedAssets: string[];
      btcPriceUsd: number | null;
    }>('/wallet/overview', { signal }),

  /** 7D/30D/90D/1Y/all-time, all measured off one canonical daily series. */
  getWalletPerformance: (signal?: AbortSignal) =>
    request<{
      periods: Record<
        '7d' | '30d' | '90d' | '1y' | 'all',
        {
          period: string;
          available: boolean;
          startDate: string | null;
          endDate: string | null;
          startEquity: number | null;
          endEquity: number | null;
          absolutePnl: number | null;
          percent: number | null;
          points: { date: string; equity: number }[];
        }
      >;
      ageDays: number;
      startedOn: string | null;
    }>('/wallet/performance', { signal }),

  recordPortfolioSnapshot: (totalValueUsd: string) =>
    request<{ recorded: boolean }>('/wallet/portfolio-snapshot', {
      method: 'POST',
      body: JSON.stringify({ totalValueUsd }),
    }),

  getPortfolioHistory: (range: '7d' | '30d' | '90d') =>
    request<{ points: { date: string; totalValueUsd: string }[] }>(`/wallet/portfolio-history?range=${range}`),

  demoTopUp: (userId: string, asset: string, amount: string, note?: string) =>
    request<{ asset: string; available: string; locked: string }>(`/admin/users/${userId}/demo-topup`, {
      method: 'POST',
      body: JSON.stringify({ asset, amount, note }),
    }),

  getCandles: (pair: string, interval: string, limit = 200) =>
    request<{
      pair: string;
      interval: string;
      candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
    }>(`/candles/${pair}?interval=${interval}&limit=${limit}`),

  getBalances: () => request<{ asset: string; available: string; locked: string }[]>('/balances'),

  getProducts: () =>
    request<{ id: string; name: string; description: string; priceAmount: string; priceAsset: string }[]>(
      '/products'
    ),

  purchaseProduct: (productId: string) =>
    request<{ id: string; status: string; amount: string; asset: string }>('/purchases', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    }),

  getMyPurchases: () =>
    request<{ id: string; productName: string; amount: string; asset: string; status: string; createdAt: string }[]>(
      '/purchases/me'
    ),

  getDepositChains: () =>
    request<{ chain: string; nativeAsset: string; tokens: string[] }[]>('/deposit-chains'),

  getDepositAddress: (chain: string) =>
    request<{ chain: string; address: string; supportedAssets: string[]; note: string }>(
      `/deposit-address/${chain}`
    ),

  getWalletActivity: () => request<{ id: string; kind: 'adjustment' | 'conversion'; asset: string; amount: string; toAsset?: string; toAmount?: string; ledger?: 'spot' | 'demo' | 'cross'; createdAt: string }[]>('/wallet/activity'),
  getConversionAvailability: () => request<{ convertible: boolean; ledger: 'spot' | 'demo' | 'cross' }>('/wallet/conversion/availability'),
  getConversionAssets: () => request<{ asset: string; kind: 'fiat' | 'crypto'; scale: number; available: string }[]>('/wallet/conversion/assets'),
  quoteConversion: (params: { fromAsset: string; toAsset: string; amount: string }) => request<WalletConversionQuote>('/wallet/conversion/quote', { method: 'POST', body: JSON.stringify(params) }),
  confirmConversion: (quoteId: string) => request<WalletConversionReceipt>('/wallet/conversion/confirm', { method: 'POST', body: JSON.stringify({ quoteId }) }),
  getConversionReceipt: (quoteId: string) => request<WalletConversionReceipt | null>(`/wallet/conversion/receipt/${encodeURIComponent(quoteId)}`),

  getMyDeposits: () =>
    request<
      {
        id: string;
        asset: string;
        chain: string;
        txHash: string;
        amount: string;
        confirmations: number;
        status: string;
        createdAt: string;
      }[]
    >('/deposits/me'),

  getMyWithdrawals: () =>
    request<
      {
        id: string;
        asset: string;
        network: string;
        toAddress: string;
        amount: string;
        status: string;
        rejectionReason: string | null;
        createdAt: string;
      }[]
    >('/withdrawals/me'),

  requestWithdrawal: (params: { asset: string; network: string; toAddress: string; amount: string }) =>
    request<{ id: string; asset: string; network: string; toAddress: string; amount: string; status: string; balanceHeld: boolean }>(
      '/withdrawals',
      { method: 'POST', body: JSON.stringify(params) }
    ),
  
  /** Nonpayable Cross-account review notice; not a Withdrawal and cannot be approved. */
  requestWithdrawalReview: (params: { asset: string; network: string; toAddress: string; amount: string }) =>
    request<{ id: string; status: 'REVIEW_ONLY'; balanceHeld: false; payable: false; duplicate: boolean }>(
      '/withdrawals/review-request',
      { method: 'POST', body: JSON.stringify(params) }
    ),

  getAdminWithdrawalReviews: (signal?: AbortSignal) =>
    request<{ items: Array<{ id: string; userId: string | null; userEmail: string; asset: string; network: string; amount: string; toAddress: string; createdAt: string; status: 'REVIEW_ONLY'; payable: false; balanceHeld: false }> }>(
      '/admin/withdrawals/review-requests', { signal }
    ),

  /** What the caller can withdraw, per asset, exactly as the server checks it.
   * TRADING = the Cross trading account; SPOT = the spot ledger, with
   * `futures` naming what would have to be transferred first. */
  getWithdrawalOptions: () =>
    request<{
      source: 'TRADING' | 'SPOT';
      assets: { asset: string; available: string }[];
      reviewAssets?: { asset: string; available: string }[];
      futures: { asset: string; available: string }[];
    }>('/withdrawals/options'),

  // Read-only mirror of Kraken market data — coin list, price, order book.
  getExternalSymbols: () =>
    request<{ source: string; symbols: { pair: string; baseAsset: string; quoteAsset: string }[] }>(
      '/market/external/symbols'
    ),

  // Top-200-by-market-cap coins from CoinGecko: rank, category tags, and
  // each coin's own real market-wide price/24h change/volume/market cap/7d
  // sparkline (not our own Kraken-mirrored turnover) — layered on top of
  // the real Kraken pair list above, never a source of tradable pairs by
  // itself. Powers the category filters, the rank badge, and the Wallet
  // page's full coin browser (which lists every one of these regardless
  // of whether the account holds any).
  // Market-WIDE headline figures (total 24h volume / market cap across
  // every exchange, plus the published Crypto Fear & Greed Index) — see
  // the backend's /market/global route. Deliberately separate from
  // getExternalTickers below, which is this exchange's own pair data.
  // Either half can be null independently when its upstream source is
  // rate-limited; callers render "—" for whichever is missing rather than
  // substituting a locally-derived stand-in.
  // The featured strategy leader's photo for the Copy Trading marketplace
  // — public, one field, no parameters (see the backend route's comment).
  getFeaturedTraderAvatar: () =>
    request<{ avatarUrl: string | null }>('/market/featured-trader'),

  getGlobalMarket: () =>
    request<{
      source: string;
      global: {
        totalVolume24hUsd: number;
        totalMarketCapUsd: number;
        btcDominancePercent: number | null;
        ethDominancePercent: number | null;
        marketCapChangePercent24h: number | null;
      } | null;
      fearGreed: { value: number; classification: string; updatedAt: number } | null;
    }>('/market/global'),

  getExternalRankings: () =>
    request<{
      source: string;
      rankings: {
        symbol: string;
        rank: number;
        name: string;
        image: string;
        categories: string[];
        price: number;
        changePercent24h: number | null;
        changePercent7d: number | null;
        changePercent30d: number | null;
        volume24h: number;
        marketCap: number | null;
        sparkline: number[];
      }[];
    }>('/market/external/rankings'),

  // Read-only — see referral.ts's doc comment on the backend. The actual
  // reward payout happens inside DepositService, never here.
  getReferralMe: () => profileReferral.observe(() =>
    request<{
      referralCode: string;
      rewardPercent: number;
      referredCount: number;
      rewardsByAsset: { asset: string; amount: string }[];
      recentRewards: { id: string; asset: string; amount: string; createdAt: string }[];
    }>('/referral/me')),

  // Live cross-exchange spread comparison (Binance/OKX/Kraken) — see
  // ArbitrageService's doc comment on the backend for what this is and
  // isn't (a real-time monitor, never an auto-trading/fund-moving bot).
  getArbitrageOpportunities: () =>
    request<{
      opportunities: {
        pair: string;
        buyExchange: string;
        buyPrice: number;
        sellExchange: string;
        sellPrice: number;
        spreadPercent: number;
        netSpreadPercent: number;
      }[];
    }>('/arbitrage/opportunities'),

  getExternalTickers: () =>
    request<{ source: string; tickers: MarketTicker[] }>('/market/external/tickers'),

  // ── Market Data Gateway ────────────────────────────────────────────
  //
  // The endpoints above are unchanged and still work; these are the
  // gateway-backed ones every market surface should read from. The
  // difference that matters: each section arrives as either
  // `{available: true, value, source, fetchedAt, stale}` or
  // `{available: false, reason}` with NO value-carrying fields — so a
  // provider outage cannot be mistaken for a zero, and a stale-served
  // value is visibly stale instead of looking live.
  //
  // Do not call getMarketSnapshot from a component directly: go through
  // lib/marketDataStore, which shares ONE poll and ONE in-flight request
  // across every consumer in the tab.
  getMarketSnapshot: () => request<MarketSnapshotResponse>('/market/snapshot'),

  /** The Analytics page's single dataset. Available to any signed-in
   *  user: it carries ordinary exchange market information and no
   *  operational detail. Provider circuit state lives behind
   *  /analytics/diagnostics and /market/status, both admin-only. */
  getAnalyticsOverview: (asset?: string) =>
    request<AnalyticsSnapshot>(`/analytics/overview${asset ? `?asset=${encodeURIComponent(asset)}` : ''}`),

  /** Tracked-venue derivatives stats for the Futures header. Deliberately
   *  its own small endpoint rather than the whole Analytics snapshot. */
  getFuturesMarketStats: (baseAsset: string) =>
    request<GatewaySection<FuturesMarketStats>>(`/market/derivatives/${encodeURIComponent(baseAsset)}`),

  /** Canonical asset catalogue. `tradable` narrows it to assets with a
   *  real executable VOLTEX pair — the catalogue is reference metadata and
   *  is deliberately much larger than the tradable set. */
  getAssetCatalogue: (
    params: {
      tradable?: boolean;
      search?: string;
      sort?: AssetSortKey;
      dir?: 'asc' | 'desc';
      limit?: number;
      offset?: number;
    } = {}
  ) => {
    const query = new URLSearchParams();
    if (params.tradable) query.set('tradable', 'true');
    if (params.search) query.set('search', params.search);
    if (params.sort) query.set('sort', params.sort);
    if (params.dir) query.set('dir', params.dir);
    if (params.limit !== undefined) query.set('limit', String(params.limit));
    if (params.offset !== undefined) query.set('offset', String(params.offset));
    const suffix = query.toString() ? `?${query}` : '';
    return request<AssetCatalogueResponse>(`/market/assets${suffix}`);
  },

  /** Batched icon/display metadata. One request for every symbol on
   *  screen — never one request per row. */
  getAssetIcons: (symbols: string[]) =>
    request<{ assets: Record<string, { id: string; name: string; logoUrl: string | null }> }>(
      `/market/assets/icons?symbols=${encodeURIComponent(symbols.join(','))}`
    ),

  getCfdTickers: () =>
    request<{
      source: string;
      configured: boolean;
      tickers: import('../components/CfdInstrumentList').CfdTickerRow[];
    }>('/cfd/tickers'),

  getCfdConfig: () =>
    request<{
      symbols: string[];
      minLeverage: number;
      maxLeverage: number;
      newAccountMaxLeverage: number;
      newAccountPeriodDays: number;
      highLeverageWarningThreshold: number;
      leverageTiers: { notionalCap: number; maxLeverage: number; maintenanceMarginRate: number; maintenanceAmount: number }[];
    }>('/cfd/config'),

  openCfdPosition: (params: { symbol: string; side: 'BUY' | 'SELL'; quantity: string; leverage: number }) =>
    request<{ position: CfdPosition }>('/cfd/positions', { method: 'POST', body: JSON.stringify(params) }),

  getCfdPositions: () =>
    request<(CfdPosition & { markPrice: string | null; unrealizedPnl: string | null; roe: string | null })[]>('/cfd/positions'),

  getCfdPositionHistory: () => request<CfdPosition[]>('/cfd/positions/history'),

  closeCfdPosition: (positionId: string) => request<{ position: CfdPosition }>(`/cfd/positions/${positionId}/close`, { method: 'POST' }),

  getExternalTicker: (pair: string) =>
    (isEdgeMarketPair(pair) ? fetchNrxPublic : request)<{
      source: string;
      ticker: {
        pair: string;
        lastPrice: string;
        bidPrice: string;
        askPrice: string;
        high24h: string;
        low24h: string;
        volume24h: string;
        quoteVolume24h: string;
        changePercent24h: string;
      };
    }>(`/market/external/tickers/${pairToSlug(pair)}`),

  getExternalOrderBook: (pair: string, limit = 100) =>
    (isEdgeMarketPair(pair) ? fetchNrxPublic : request)<{
      pair: string;
      bids: { price: string; quantity: string }[];
      asks: { price: string; quantity: string }[];
      timestamp: number;
    }>(`/market/external/orderbook/${pairToSlug(pair)}?limit=${limit}`),

  getExternalCandles: (pair: string, interval: string, limit = 300) =>
    (isEdgeMarketPair(pair) ? fetchNrxPublic : request)<{
      pair: string;
      interval: string;
      candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
    }>(`/market/external/candles/${pairToSlug(pair)}?interval=${interval}&limit=${limit}`),

  getExternalTrades: (pair: string, limit = 60) =>
    (isEdgeMarketPair(pair) ? fetchNrxPublic : request)<{
      pair: string;
      trades: { id: string; price: string; quantity: string; side: 'BUY' | 'SELL'; time: number }[];
    }>(`/market/external/trades/${pairToSlug(pair)}?limit=${limit}`),

  // Account
  getMe: () => profileReferral.observe(() =>
    request<{
      referralCode?: string;
      id: string;
      email: string;
      displayName: string | null;
      phone: string | null;
      country: string | null;
      avatarUrl: string | null;
      isAdmin: boolean;
      kycStatus: 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
      twoFactorEnabled: boolean;
      createdAt: string;
    }>('/me')),

  getSyntheticCopyTrading: () => request<SyntheticCopyTradingResponse>('/copy-trading/synthetic'),

  advanceSyntheticCopyTrading: (days: 1 | 7 | 30 | 90) =>
    request<SyntheticCopyTradingResponse>('/admin/copy-trading/synthetic/advance', {
      method: 'POST',
      body: JSON.stringify({ days }),
    }),

  resetSyntheticCopyTrading: () =>
    request<SyntheticCopyTradingResponse>('/admin/copy-trading/synthetic/reset', { method: 'POST' }),

  setSyntheticCopyTradingMode: (mode: 'REAL_TIME' | 'FAST_FORWARD') =>
    request<SyntheticCopyTradingResponse>('/admin/copy-trading/synthetic/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  // Profile photo, as a self-contained data URL. The caller downscales
  // before sending (see resizeImageToDataUrl) — the server caps the
  // decoded size and re-checks that the bytes really are the image type
  // they claim to be, so an oversized or bogus payload is rejected there
  // regardless of what the client did.
  updateAvatar: (image: string) =>
    request<{ avatarUrl: string | null }>('/me/avatar', { method: 'PUT', body: JSON.stringify({ image }) }),

  deleteAvatar: () => request<{ avatarUrl: string | null }>('/me/avatar', { method: 'DELETE' }),

  updateProfile: (data: { displayName?: string; phone?: string; country?: string }) =>
    request<{ displayName: string | null; phone: string | null; country: string | null }>('/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ status: string }>('/me/password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getSecurityLog: () =>
    request<
      { id: string; action: string; createdAt: string; metadata: { ip?: string | null; userAgent?: string | null } }[]
    >('/account/security-log'),

  // Real devices/browsers with a live session — see the backend's Session
  // model. `current` marks the one this very request is authenticated
  // with, so the frontend can label "This device" and guard the sign-out
  // button.
  getSessions: () =>
    request<
      { id: string; ip: string | null; userAgent: string | null; createdAt: string; lastSeenAt: string; current: boolean; remembered?: boolean }[]
    >('/me/sessions'),

  revokeSession: (id: string) => request<void>(`/me/sessions/${id}`, { method: 'DELETE' }),

  getReserves: () =>
    request<
      {
        chain: string;
        asset: string;
        treasuryAddress: string;
        internalLiabilities: string;
        onChainBalance: string | null;
        coverageRatio: number | null;
        error?: string;
      }[]
    >('/reserves'),

  setup2FA: () =>
    request<{ secret: string; otpauthUrl: string; qrCodeDataUrl: string }>('/account/2fa/setup', { method: 'POST' }),

  verify2FA: (code: string) =>
    request<{ status: string; backupCodes: string[] }>('/account/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  disable2FA: (code: string) =>
    request<{ status: string }>('/account/2fa/disable', { method: 'POST', body: JSON.stringify({ code }) }),

  /**
   * The chart and the open-orders panel both poll this every 4 s; identical
   * reads started within 1.5 s share one request (see lib/readCoalescer).
   * `fresh` is for reads that must see the server's current state — after a
   * cancel, a placement or a trigger drag — and never shares.
   */
  getMyOrders: (status?: string, options?: { fresh?: boolean }) => {
    const token = getToken();
    if (spotOrdersSessionToken !== token) {
      readSpotOrders.clear();
      spotOrdersSessionToken = token;
    }
    const path = `/orders/me${status ? `?status=${status}` : ''}`;
    return readSpotOrders(path, () => request<SpotOrderRecord[]>(path), options?.fresh).then(orders => {
      // A request may settle after a logout or account switch. Never deliver
      // a previous account's order list, even if JSON parsing finished late.
      if (getToken() !== token) throw new DOMException('Session changed', 'AbortError');
      return orders;
    });
  },

  getMyTrades: (pair?: string) =>
    request<
      { id: string; pair: string; side: 'BUY' | 'SELL'; price: string; quantity: string; executedAt: string }[]
    >(`/trades/me${pair ? `?pair=${encodeURIComponent(pair)}` : ''}`),

  // KYC verification. The document itself is uploaded by lib/kycEdge.ts to
  // the Cloudflare KYC edge, never to this API.
  getMyKyc: () =>
    request<{
      kycStatus: 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
      /** The finer stage of the latest submission; kycStatus stays PENDING while materials are requested. */
      reviewStage?: KycReviewStage;
      /** The admin's open request for a new document photo and/or a selfie, if any. */
      materialRequest?: KycMaterialRequestView | null;
      latestSubmission: {
        id: string;
        country: string;
        fullName: string;
        documentType: string;
        status: string;
        rejectionReason: string | null;
        createdAt: string;
      } | null;
    }>('/kyc/me'),

  // Admin: every client with their latest KYC submission (if any)
  getAllClients: (signal?: AbortSignal) =>
    request<
      {
        id: string;
        email: string;
        isAdmin: boolean;
        kycStatus: 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
        createdAt: string;
        latestKyc: {
          id: string;
          country: string;
          fullName: string;
          dateOfBirth: string;
          documentType: string;
          status: string;
          rejectionReason: string | null;
          createdAt: string;
          // Paged admin reads only (/admin/clients/page); absent from the legacy list.
          reviewStage?: KycReviewStage;
          activeMaterialRequestId?: string | null;
          materialRequests?: AdminKycMaterialRequest[];
        } | null;
      }[]
    >('/admin/clients', { signal }),

  getKycDocument: (submissionId: string) => requestBlobUrl(`/kyc/${submissionId}/document`),

  // Admin: manual deposit crediting — replaces asking the client for a tx
  // hash. See src/api/routes/adminDeposits.ts.
  getAdminDeposits: () =>
    request<
      {
        id: string;
        userId: string | null;
        userEmail: string | null;
        asset: string;
        chain: string;
        txHash: string;
        amount: string;
        confirmations: number;
        status: string;
        createdAt: string;
      }[]
    >('/admin/deposits'),

  // Compact helper for the Users page. Returns only one recent deposit
  // badge row per user from the rolling last 24h — not full deposit history.
  getAdminRecentDepositsByUser: (signal?: AbortSignal) =>
    request<
      {
        userId: string;
        amount: string;
        asset: string;
        createdAt: string;
      }[]
    >('/admin/deposits/recent-by-user', { signal }),

  getAdminIncomingDeposits: () =>
    request<{ chain: string; txHash: string; asset: string; amount: string; confirmations: number; timestamp: string | null }[]>(
      '/admin/deposits/incoming'
    ),

  getAdminIncomingDepositFeed: () =>
    request<{ transfers: { chain: string; txHash: string; asset: string; amount: string; confirmations: number; timestamp: string | null; status: string }[];
      failedChains: string[]; configuredChains: string[] }>('/admin/deposits/incoming?includeStatus=true'),

  creditDepositManually: (params: { userId: string; chain: string; txHash: string; asset: string }) =>
    request<{ status: string; amount: string; confirmations: number; minDepositUsd?: number }>(
      '/admin/deposits/manual-credit',
      { method: 'POST', body: JSON.stringify(params) }
    ),

  // Marks an incoming transfer as not one of ours (e.g. old unrelated
  // activity on a reused treasury address) — permanently hides it from
  // getAdminIncomingDeposits. See adminDeposits.ts.
  ignoreIncomingDeposit: (params: { chain: string; txHash: string }) =>
    request<{ status: string }>('/admin/deposits/ignore', { method: 'POST', body: JSON.stringify(params) }),

  // Admin: manual withdrawal fulfillment — the reverse of the above. See
  // src/api/routes/adminWithdrawals.ts.
  getAdminWithdrawals: () =>
    request<
      {
        id: string;
        userId: string;
        userEmail: string;
        asset: string;
        network: string;
        toAddress: string;
        amount: string;
        status: string;
        txHash: string | null;
        rejectionReason: string | null;
        balanceHeld: boolean;
        createdAt: string;
      }[]
    >('/admin/withdrawals'),

  approveWithdrawal: (id: string) =>
    request<{ id: string; status: string }>(`/admin/withdrawals/${id}/approve`, { method: 'POST' }),

  markWithdrawalSent: (id: string, txHash: string) =>
    request<{ id: string; status: string }>(`/admin/withdrawals/${id}/mark-sent`, {
      method: 'POST',
      body: JSON.stringify({ txHash }),
    }),

  rejectWithdrawal: (id: string, reason?: string) =>
    request<{ id: string; status: string }>(`/admin/withdrawals/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Admin: where new KYC documents are emailed (by the KYC edge, not this API).
  getKycDelivery: () => request<{ mode: 'EDGE_EMAIL'; configured: boolean; recipient: string | null }>('/kyc/admin/delivery'),

  reviewKyc: (submissionId: string, approve: boolean, reason?: string) =>
    request<{ status: string }>(`/kyc/${submissionId}/review`, {
      method: 'POST',
      body: JSON.stringify({ approve, reason }),
    }),

  // Admin: ask for a new document photo and/or a selfie without rejecting.
  // `clientRequestId` makes a repeated click (or a retry) the same request.
  requestKycMaterials: (submissionId: string, body: {
    clientRequestId: string;
    kind: KycMaterialKind;
    documentReason?: KycDocumentReason;
    documentReasonText?: string;
    selfieComment?: string;
  }) =>
    request<{ materialRequest: AdminKycMaterialRequest; reviewStage: KycReviewStage }>(`/kyc/${encodeURIComponent(submissionId)}/material-requests`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Admin: the received materials were opened — «Материалы получены» → «Повторная проверка».
  acknowledgeKycMaterials: (materialRequestId: string) =>
    request<{ acknowledged: boolean }>(`/kyc/material-requests/${encodeURIComponent(materialRequestId)}/acknowledge`, { method: 'POST' }),

  // Backend-authoritative eligibility and persisted card requests, not issuance.
  getCardApplication: () => request<CardApplicationSnapshot>('/card/application/me'),

  submitCardApplication: (product: CardProduct) =>
    request<CardApplicationSnapshot>('/card/application', {
      method: 'POST', body: JSON.stringify({ product }),
    }),

  // API keys for connecting a trading bot/script
  getApiKeys: () =>
    request<
      { id: string; label: string; apiKey: string; canTrade: boolean; lastUsedAt: string | null; createdAt: string }[]
    >('/api-keys'),

  createApiKey: (label: string, canTrade: boolean) =>
    request<{ id: string; label: string; apiKey: string; apiSecret: string; canTrade: boolean; createdAt: string }>(
      '/api-keys',
      { method: 'POST', body: JSON.stringify({ label, canTrade }) }
    ),

  revokeApiKey: (id: string) => request<void>(`/api-keys/${id}`, { method: 'DELETE' }),

  // Perpetual futures — fully separate wallet/orders/positions from spot
  // (see the backend's FuturesBalance/FuturesOrder schema comments).
  getFuturesUniverse: () =>
    request<import('./futuresDiscovery').FuturesUniverse>('/market/universe?type=linear_perpetual'),

  getFuturesConfig: () =>
    request<{
      symbols: string[];
      minLeverage: number;
      maxLeverage: number;
      fundingIntervalHours: number;
      /** VOLTEX's fixed funding per 8h settlement, by side: a signed fraction
       *  of position value (+ credited, − debited). Absent on an older backend. */
      fundingCashflow?: { version: string; long: string; short: string };
      highLeverageWarningThreshold: number;
      leverageTiers: { notionalCap: number | null; maxLeverage: number; maintenanceMarginRate: number; maintenanceAmount: number }[];
    }>('/futures/config'),

  placeFuturesOrder: (params: {
    symbol: string;
    side: 'BUY' | 'SELL';
    type: 'LIMIT' | 'MARKET';
    price?: string;
    quantity: string;
    leverage: number;
    marginType: 'ISOLATED' | 'CROSS';
    reduceOnly?: boolean;
  }) => request('/futures/orders', { method: 'POST', body: JSON.stringify(params) }),

  cancelFuturesOrder: (orderId: string) => request(`/futures/orders/${orderId}`, { method: 'DELETE' }),

  getMyFuturesOrders: (status?: string, signal?: AbortSignal) =>
    request<
      {
        id: string;
        symbol: string;
        side: 'BUY' | 'SELL';
        type: string;
        price: string | null;
        originalQuantity: string;
        remainingQuantity: string;
        status: string;
        reduceOnly: boolean;
        leverage: number;
        marginType: 'ISOLATED' | 'CROSS';
        createdAt: string;
      }[]
    >(`/futures/orders/me${status ? `?status=${status}` : ''}`, { signal }),

  getFuturesPositions: (signal?: AbortSignal) =>
    request<
      {
        id: string;
        symbol: string;
        side: 'LONG' | 'SHORT';
        size: string;
        entryPrice: string;
        leverage: number;
        marginType: 'ISOLATED' | 'CROSS';
        initialMargin: string;
        /** `null` when no liquidation price is reachable with the account's
         *  current collateral — a Cross position fully hedged by another, or
         *  one whose whole balance backs it. The real endpoint always sends
         *  a figure; the type allows the absence so a consumer renders a
         *  dash for it rather than an empty cell. */
        liquidationPrice: string | null;
        markPrice: string | null;
        unrealizedPnl: string | null;
        /** Already banked on this position — partial closes and anything
         *  else settled into it. A SEPARATE figure from `unrealizedPnl`:
         *  the two are never summed, because the size that produced this
         *  is no longer part of the size that produces that. Includes the
         *  funding already settled on the position, once. */
        realizedPnl: string;
        /** The funding part of `realizedPnl` (+ received, − paid). Absent on an older backend. */
        fundingNet?: string;
        roe: string | null;
        openedAt: string;
        /** Real, server-held TP/SL for this position. `null` on a side is
         *  the server saying nothing is armed there — it is never a local
         *  echo of something typed into the editor. Travels with the
         *  position so no second endpoint has to be polled per row. */
        protection: {
          takeProfit: FuturesProtectionTrigger | null;
          stopLoss: FuturesProtectionTrigger | null;
        };
      }[]
    >('/futures/positions', { signal }),

  getFuturesPositionHistory: (signal?: AbortSignal) =>
    request<
      {
        id: string;
        symbol: string;
        side: 'LONG' | 'SHORT';
        leverage: number;
        marginType: 'ISOLATED' | 'CROSS';
        entryPrice: string;
        /** The trade's net result: price P&L of every close plus all the funding it settled. */
        realizedPnl: string;
        /** The funding part of `realizedPnl` (+ received, − paid). Absent on an older backend. */
        fundingNet?: string;
        status: string;
        openedAt: string;
        closedAt: string | null;
      }[]
    >('/futures/positions/history', { signal }),

  closeFuturesPosition: (positionId: string) => request(`/futures/positions/${positionId}/close`, { method: 'POST' }),

  // Take Profit / Stop Loss on an OPEN futures position. Futures-only: these
  // are the futures protection routes, driven by the futures MARK price
  // server-side. Nothing here touches the spot conditional-order surface
  // (`/orders/me?status=PENDING_TRIGGER`, `updateOrderTrigger`, spot OCO).
  getFuturesPositionProtection: (positionId: string) =>
    request<FuturesPositionProtection>(`/futures/positions/${positionId}/protection`),

  /** PUT replaces BOTH sides: `null` removes that side. */
  setFuturesPositionProtection: (positionId: string, body: { takeProfit: string | null; stopLoss: string | null }) =>
    request<FuturesPositionProtection>(`/futures/positions/${positionId}/protection`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  clearFuturesPositionProtection: (positionId: string) =>
    request(`/futures/positions/${positionId}/protection`, { method: 'DELETE' }),

  getFuturesBalances: (signal?: AbortSignal) => request<{ asset: string; available: string; locked: string }[]>('/futures/balances', { signal }),

  transferFuturesFunds: (asset: string, amount: string, direction: 'TO_FUTURES' | 'TO_SPOT') =>
    request<{ status: string }>('/futures/transfer', { method: 'POST', body: JSON.stringify({ asset, amount, direction }) }),

  getFuturesMarkPrice: (symbol: string) =>
    request<{ symbol: string; markPrice: string; indexPrice: string }>(`/futures/mark-price/${pairToSlug(symbol)}`),

  /** Open interest on a contract, from this exchange's own position book —
   *  the only authoritative source for it. `openInterestValue` is null when
   *  there is no mark price to value the size with. */
  getFuturesOpenInterest: (symbol: string) =>
    request<{ symbol: string; openInterest: string; openInterestValue: string | null }>(
      `/futures/open-interest/${pairToSlug(symbol)}`
    ),

  getFuturesFundingRate: (symbol: string, limit = 10) =>
    request<{
      symbol: string;
      history: { rate: string; markPrice: string; indexPrice: string; appliedAt: string }[];
    }>(`/futures/funding-rate/${pairToSlug(symbol)}?limit=${limit}`),

  getFuturesOrderBook: (symbol: string) =>
    request<{
      pair: string;
      bids: { price: string; quantity: string; orders: number }[];
      asks: { price: string; quantity: string; orders: number }[];
      timestamp: number;
    }>(`/futures/orderbook/${pairToSlug(symbol)}`),

  // --- Admin panel (/admin) — every call below is re-checked for role on
  // the server on every request (see requireAdmin middleware); nothing
  // here is trusted client-side. ---

  getAdminOverview: () => request<{
    totalUsers: number; pendingKyc: number; pendingWithdrawals: number; creditedDepositsToday: number;
    unmatchedIncoming: null; unmatchedIncomingReason: 'live_provider_feed'; dayStart: string; asOf: string;
  }>('/admin/overview'),

  getAdminWallets: () =>
    request<
      {
        chain: string;
        nativeAsset: string | null;
        nativeDepositsSupported: boolean;
        defaultAddress: string | null;
        tokens: string[];
        address: string | null;
        isOverridden: boolean;
        envConfigured: boolean;
        updatedByAdminId: string | null;
        updatedAt: string | null;
      }[]
    >('/admin/wallets'),

  setAdminWalletAddress: (chain: string, address: string) =>
    request<{ chain: string; address: string }>(`/admin/wallets/${chain}`, {
      method: 'PUT',
      body: JSON.stringify({ address }),
    }),

  resetAdminWallet: (chain: string) => request<{ ok: boolean }>(`/admin/wallets/${chain}`, { method: 'DELETE' }),

  getAdminUsers: (search?: string) =>
    request<
      {
        id: string;
        email: string;
        password: string | null;
        role: 'USER' | 'ADMIN';
        isAdmin: boolean;
        kycStatus: 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
        createdAt: string;
        registrationIp: string | null;
        lastLoginAt: string | null;
        isBlocked: boolean;
        blockedAt: string | null;
        blockedReason: string | null;
        balances: { asset: string; available: string; locked: string }[];
      }[]
    >(`/admin/users${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getAdminUserDetail: (id: string) =>
    request<{
      id: string;
      email: string;
      role: 'USER' | 'ADMIN';
      isAdmin: boolean;
      kycStatus: 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED';
      createdAt: string;
      registrationIp: string | null;
      lastLoginAt: string | null;
      isBlocked: boolean;
      blockedAt: string | null;
      blockedReason: string | null;
      balances: { asset: string; available: string; locked: string }[];
      demoBalances: { asset: string; available: string; locked: string }[];
      deposits: {
        id: string;
        asset: string;
        chain: string;
        txHash: string;
        amount: string;
        confirmations: number;
        status: string;
        createdAt: string;
      }[];
      withdrawals: {
        id: string;
        asset: string;
        network: string;
        toAddress: string;
        amount: string;
        status: string;
        txHash: string | null;
        rejectionReason: string | null;
        createdAt: string;
      }[];
      orders: {
        id: string;
        pair: string;
        side: string;
        type: string;
        price: string | null;
        originalQuantity: string;
        remainingQuantity: string;
        status: string;
        createdAt: string;
      }[];
      purchases: { id: string; productName: string; amount: string; asset: string; status: string; createdAt: string }[];
      kycSubmissions: {
        id: string;
        country: string;
        fullName: string;
        dateOfBirth: string;
        documentType: string;
        status: string;
        rejectionReason: string | null;
        reviewedBy: string | null;
        reviewedAt: string | null;
        createdAt: string;
      }[];
    }>(`/admin/users/${id}`),

  adjustUserBalance: (userId: string, asset: string, amount: string, reason: string) =>
    request<{ asset: string; available: string; locked: string }>(`/admin/users/${userId}/adjust-balance`, {
      method: 'POST',
      body: JSON.stringify({ asset, amount, reason }),
    }),

  blockUser: (userId: string, reason: string) =>
    request<{ ok: boolean }>(`/admin/users/${userId}/block`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  unblockUser: (userId: string) => request<{ ok: boolean }>(`/admin/users/${userId}/unblock`, { method: 'POST' }),

  deleteUser: (userId: string) => request<{ ok: boolean }>(`/admin/users/${userId}`, { method: 'DELETE' }),

  getAdminAuditLog: (params?: { action?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.userId) qs.set('userId', params.userId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<
      {
        id: string;
        userId: string | null;
        userEmail: string | null;
        action: string;
        metadata: Record<string, unknown>;
        performedByAdminEmail: string | null;
        createdAt: string;
      }[]
    >(`/admin/audit-log${suffix}`);
  },

};

function pairToSlug(pair: string): string {
  return pair.replace('/', '-');
}

export { ApiError };
