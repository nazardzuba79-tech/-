import type { CatalogueArchiveEntry } from '../../../../src/shared/catalogueArchive';
import { browserFetch as fetch } from '../../lib/browserActivity';
import { API_BASE, getToken } from '../../lib/api';
import type { ListingProgram } from './listingMovementModel';
import type { HistoricalGrowthDataKind, HistoricalGrowthIntrabar, HistoricalGrowthSource } from './historicalGrowthModel';
import type { OriginalRegimeConfig } from '../../../../src/shared/originalSimulationRegimes';

/** Admin → Listings calls (Render, ADMIN only; Render forwards to the Cloudflare store). */

export interface ListingConfig {
  schemaVersion: 1;
  symbol: string;
  name: string;
  logo: string | null;
  initialPrice: string;
  listingAt: string;
  displayTimeZone: string;
  ownerAllocation: string;
  seedMode: 'auto' | 'manual';
  seed: string;
  tradable: boolean;
  /** Candle character, assigned by the store at creation (by creation order) and never changed. Absent on older listings. */
  simulationProfile?: 'CALM_TREND' | 'IMPULSE_TREND' | 'PULLBACK_TREND' | 'COMPRESSION_BREAKOUT';
  wickModel?: 'NATURAL_V1';
  history20Regime?: {version:2; id:string; sha256?:string};
  originalRegime?: OriginalRegimeConfig;
  simulationProgram?: ListingProgram;
  /** History20 private test (owner and allowlisted testers, SIMUSDT, never public); fixed once started. */
  privateTest?: PrivateTestSettings;
}

export interface RegimeOption {id:string; title:string; pair:string; start:string; endExclusive:string; sourceFrame:string; rows:number; sha256:string}
export interface RegimePreview {id:string; sha256:string; interval:string; phase:string; candles:ListingPreview['candles']}
export interface OriginalPreview { id: string; version: string; interval: string; seed: string; candles: ListingPreview['candles'] }

export interface PrivateTestSettings { settlement: 'SIMUSDT'; funding: { base: string; quote: string } }

/** What the form sends. The server fills schemaVersion and an automatic seed; the store assigns the profile. */
export type ListingForm = Omit<ListingConfig, 'schemaVersion' | 'seed' | 'simulationProfile'> & { seed?: string };

/**
 * The pre-listing timer of a published listing (server state, never part of
 * the configuration): `staged` = not public yet, `running` = countdown shown,
 * `paused` = date shown without a countdown. It always counts to the listing
 * time; starting it later never moves that time.
 */
export type ListingCountdownState = 'staged' | 'running' | 'paused';
export type ListingCountdownAction = 'start' | 'pause' | 'stop';
export interface ListingCountdown { state: ListingCountdownState; updatedAt: number; updatedBy: string; startedAt?: number }
export const LISTING_COUNTDOWN_STATES: readonly ListingCountdownState[] = ['staged', 'running', 'paused'];

export interface AdminListing {
  id: string;
  symbol: string;
  draft: ListingConfig;
  draftRevision: number;
  draftUpdatedAt: string;
  draftUpdatedBy: string;
  activeVersion: number | null;
  active: ListingConfig | null;
  versions: { version: number; publishedAt: string; publishedBy: string }[];
  /** Null (or absent) until the listing has a timer: published before it existed, or never staged. */
  countdown?: ListingCountdown | null;
  archivedAt?: string | null;
}

export type ListingPreviewHorizon = 'first24h' | 'growth' | 'afterGrowth' | 'history' | 'window';
export interface ListingPreview {
  listingId: string;
  draftRevision: number;
  previewAt: number;
  serverTime: number;
  asset: { pair: string; name: string; listingAt: string; initialPrice: number; logo: string | null; displayTimeZone: string;
    state: { phase: 'pre-listing' | 'live'; lastPrice: number | null; change24hPercent: number | null; high24h: number | null; low24h: number | null; quoteVolume24h: number | null } };
  candles: { time: number; open: number; high: number; low: number; close: number; volume: number }[];
  book: { available: boolean; bids: { price: string; quantity: string }[]; asks: { price: string; quantity: string }[] };
  trades: { id: string; price: string; quantity: string; side: 'BUY' | 'SELL'; time: number }[];
  scenarioSummary?: {
    horizon: ListingPreviewHorizon; interval: string; from: number; to: number; initialPrice: string; first24hPrice: string; maxPrice: string; observedHigh: number; observedLow?: number; candleLimit: number;
    /** Present for a historical growth window (admin preview only). */
    historicalGrowth?: { scenarioId: string; unit: string; alpha: number; targetPeakGrowthPercent: string; windowDays: number; fromDay: number; toDay: number; clock: 'REAL_TIME'; dataKind: HistoricalGrowthDataKind; rights: string;
      intrabar: HistoricalGrowthIntrabar; provider: HistoricalGrowthSource['provider']; metric: HistoricalGrowthSource['metric'] };
  };
}

export class ListingApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null, readonly draftRevision: number | null = null) { super(message); }
}

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const revision = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0;
const instant = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
function configShape(value: unknown): boolean {
  if (!object(value) || value.schemaVersion !== 1 || !instant(value.listingAt)
    || !['symbol', 'name', 'initialPrice', 'displayTimeZone', 'ownerAllocation', 'seed'].every(key => typeof value[key] === 'string')
    || !['auto', 'manual'].includes(String(value.seedMode)) || typeof value.tradable !== 'boolean'
    || !(value.logo === null || typeof value.logo === 'string')) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: String(value.displayTimeZone) }); return true; }
  catch { return false; }
}

async function call<T>(path: string, init: { method?: string; body?: unknown; ifMatch?: number; signal?: AbortSignal } = {}): Promise<T> {
  const token = getToken();
  if (!token) throw new ListingApiError('Сессия администратора недоступна', 401, null);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init.method ?? 'GET', cache: 'no-store', signal: init.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000),
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.ifMatch !== undefined ? { 'If-Match': String(init.ifMatch) } : {}) },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  } catch {
    throw new ListingApiError('Нет связи с сервером. Повторите попытку.', 0, 'NETWORK');
  }
  const body = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) {
    const code = typeof body?.error === 'string' ? body.error : null;
    const message = typeof body?.message === 'string' ? body.message : `Ошибка запроса (${response.status})`;
    throw new ListingApiError(message, response.status, code, typeof body?.draftRevision === 'number' ? body.draftRevision : null);
  }
  // A 2xx without a recognizable receipt is an UNKNOWN outcome, not success.
  // Keep the caller's form/confirmation (and the same publish key) for recovery.
  const countdownShape = (value: unknown) => value === null || value === undefined
    || (object(value) && LISTING_COUNTDOWN_STATES.includes(value.state as ListingCountdownState) && typeof value.updatedAt === 'number');
  let valid = object(body);
  if (valid && path === '/admin/listings/queue') {
    valid = (body!.revision === 0 || revision(body!.revision)) && typeof body!.enabled === 'boolean' &&
      typeof body!.approved === 'boolean' && Array.isArray(body!.slots) && body!.slots.length === 20 &&
      body!.slots.every((s,i) => object(s) && s.id === 'LQ-' + String(i + 1).padStart(2,'0') &&
        object(s.training) && typeof s.training.name==='string' && typeof s.training.logo==='string' && Number.isSafeInteger(s.at) && typeof s.status === 'string' && (s.startedAt === null || Number.isSafeInteger(s.startedAt)));
  } else if(valid && path.startsWith('/admin/listings/queue/') && path.includes('/candles?')) {
    valid = body!.source==='SYNTHETIC_BOT_TRAINING' && body!.tradable===false && Array.isArray(body!.candles);
  } else if (valid && path.endsWith('/publish')) {
    valid = typeof body!.id === 'string' && path === `/admin/listings/${encodeURIComponent(body!.id)}/publish`
      && revision(body!.version) && typeof body!.replayed === 'boolean' && instant(body!.publishedAt) && countdownShape(body!.countdown);
  } else if (valid && path.endsWith('/archive')) {
    valid = typeof body!.id === 'string' && path === `/admin/listings/${encodeURIComponent(body!.id)}/archive`
      && typeof body!.symbol === 'string' && instant(body!.archivedAt) && typeof body!.catalogueRevision === 'string';
  } else if (valid && path.endsWith('/delete')) {
    valid = body!.deleted === true && typeof body!.id === 'string'
      && path === `/admin/listings/${encodeURIComponent(body!.id)}/delete`
      && typeof body!.symbol === 'string' && typeof body!.catalogueRevision === 'string';
  } else if (valid && path.endsWith('/countdown')) {
    valid = typeof body!.id === 'string' && path === `/admin/listings/${encodeURIComponent(body!.id)}/countdown`
      && object(body!.countdown) && countdownShape(body!.countdown) && typeof body!.changed === 'boolean';
  } else if (valid && path.endsWith('/reschedule')) {
    valid = typeof body!.id === 'string' && path === `/admin/listings/${encodeURIComponent(body!.id)}/reschedule`
      && revision(body!.draftRevision) && (body!.activeVersion === null || revision(body!.activeVersion))
      && instant(body!.listingAt) && instant(body!.previousListingAt) && typeof body!.replayed === 'boolean'
      && typeof body!.operationKey === 'string' && countdownShape(body!.countdown);
  } else if (valid && (init.method === 'POST' || init.method === 'PUT')) {
    valid = typeof body!.id === 'string' && revision(body!.draftRevision) && configShape(body!.draft)
      && (init.method === 'POST' || path === `/admin/listings/${encodeURIComponent(body!.id)}/draft`);
  } else if (valid && path === '/admin/listings') {
    valid = Array.isArray(body!.listings) && body!.listings.every(item => object(item) && typeof item.id === 'string'
      && revision(item.draftRevision) && configShape(item.draft)
      && (item.activeVersion === null ? item.active === null : revision(item.activeVersion) && configShape(item.active))
      && (item.archivedAt == null || instant(item.archivedAt))
      && countdownShape(item.countdown)
      && Array.isArray(item.versions) && item.versions.every(version => object(version) && revision(version.version)
        && instant(version.publishedAt) && typeof version.publishedBy === 'string'));
  } else if (valid && path.startsWith('/admin/listings/regimes/')) {
    valid = typeof body!.id==='string' && typeof body!.sha256==='string' && Array.isArray(body!.candles);
  } else if (valid && path.includes('/preview?')) {
    valid = typeof body!.listingId === 'string' && revision(body!.draftRevision) && object(body!.asset)
      && object(body!.asset.state) && Array.isArray(body!.candles) && object(body!.book) && Array.isArray(body!.trades);
  }
  if (!valid) throw new ListingApiError('Нет подтверждения от сервера. Проверьте результат операции.', 0, 'UNKNOWN_RESPONSE');
  return body as T;
}

export interface ListingQueueSlot {
  id:string; at:number; market:string; pair:string; training:{name:string;ticker:string;logo:string;regime:string;title:string;initialPrice:string;hours:number;seed:string};
  status: string; startedAt: number | null; reason: string | null;
}
export interface ListingQueueView {
  revision: number; approved: boolean; enabled: boolean; reason: string | null; slots: ListingQueueSlot[];
}
export const adminListingsApi = {
  queue: (signal?: AbortSignal) => call<ListingQueueView>('/admin/listings/queue', { signal }),
  trainingChart: (slot:string,interval:string,signal:AbortSignal,view: 'preview' | 'session' = 'preview') => call<{slot:string;interval:string;candles:ListingPreview['candles']}>(`/admin/listings/queue/${encodeURIComponent(slot)}/candles?interval=${encodeURIComponent(interval)}&view=${view}`, {signal}),
  queueAction: (body: {action:string; revision:number; slot?:string; at?:number; market?:string}) =>
    call<ListingQueueView>('/admin/listings/queue', { method:'POST', body }),
  reschedule: (listing: Pick<AdminListing, 'id' | 'draftRevision' | 'activeVersion'>, days: 1 | 2 | 3, operationKey: string) =>
    call<{ id: string; draftRevision: number; activeVersion: number | null; listingAt: string; previousListingAt: string; replayed: boolean; operationKey: string }>(
      `/admin/listings/${encodeURIComponent(listing.id)}/reschedule`, { method: 'POST', body: { days, operationKey, draftRevision: listing.draftRevision, activeVersion: listing.activeVersion } }),
  regimePreview: (id:string, interval:string, phase:string, price:string, draft:string | null, signal:AbortSignal) => {
    const query = new URLSearchParams({interval,phase,price:price || '1'});
    if (draft) query.set('draft',draft);
    return call<RegimePreview>('/admin/listings/regimes/'+encodeURIComponent(id)+'?'+query,{signal});
  },
  originalPreview: (id: string, interval: string, price: string, seed: string, draft: string | null, signal: AbortSignal) => {
    const query = new URLSearchParams({ interval, price: price || '1', seed: seed || 'original-preview-v1' });
    if (draft) query.set('draft', draft);
    return call<OriginalPreview>('/admin/listings/original-regimes/' + encodeURIComponent(id) + '?' + query, { signal });
  },
  list: (signal?: AbortSignal) => call<{ revision: string; serverTime: number; listings: AdminListing[]; catalogueArchive?: CatalogueArchiveEntry[]; history20Regimes?: RegimeOption[] }>('/admin/listings', { signal }),
  create: (config: ListingForm) => call<{ id: string; draftRevision: number; draft: ListingConfig }>('/admin/listings', { method: 'POST', body: { config } }),
  saveDraft: (id: string, config: ListingForm, draftRevision: number) =>
    call<{ id: string; draftRevision: number; draft: ListingConfig }>(`/admin/listings/${encodeURIComponent(id)}/draft`, { method: 'PUT', body: { config }, ifMatch: draftRevision }),
  preview: (id: string, at: string | null, interval = '5m', horizon?: ListingPreviewHorizon, fromDay?: number) =>
    call<ListingPreview>(`/admin/listings/${encodeURIComponent(id)}/preview?${new URLSearchParams({ interval, ...(at ? { at } : {}), ...(horizon ? { horizon } : {}), ...(horizon === 'window' && fromDay !== undefined ? { fromDay: String(fromDay) } : {}) })}`),
  /** `countdown: 'staged'` publishes without starting the public timer; the admin starts it later with «Запустить таймер». */
  publish: (id: string, draftRevision: number, publishKey: string, countdown?: 'staged' | 'running') =>
    call<{ id: string; version: number; replayed: boolean; publishedAt: string; countdown?: ListingCountdown | null }>(
      `/admin/listings/${encodeURIComponent(id)}/publish`, { method: 'POST', body: { draftRevision, publishKey, ...(countdown ? { countdown } : {}) } }),
  archiveListing: (listing: Pick<AdminListing, 'id' | 'symbol' | 'draftRevision' | 'activeVersion'>) =>
    call<{ id: string; symbol: string; archivedAt: string; catalogueRevision: string }>(`/admin/listings/${encodeURIComponent(listing.id)}/archive`, {
      method: 'POST', body: { symbol: listing.symbol, draftRevision: listing.draftRevision, activeVersion: listing.activeVersion },
    }),
  deleteListing: (listing: Pick<AdminListing, 'id' | 'symbol' | 'draftRevision' | 'activeVersion'>) =>
    call<{ id: string; symbol: string; deleted: true; catalogueRevision: string }>(`/admin/listings/${encodeURIComponent(listing.id)}/delete`, {
      method: 'POST', body: { symbol: listing.symbol, draftRevision: listing.draftRevision,
        activeVersion: listing.activeVersion, confirmation: `УДАЛИТЬ ${listing.symbol}` },
    }),
  countdown: (id: string, action: ListingCountdownAction) =>
    call<{ id: string; countdown: ListingCountdown; changed: boolean }>(`/admin/listings/${encodeURIComponent(id)}/countdown`, { method: 'POST', body: { action } }),
};

/** One key per opened publish confirmation: a double click or a retry after a lost answer is the same publish. */
export function newPublishKey(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export { LISTING_TIME_ZONES, utcOffsetLabel, utcToZonedWallTime, zonedWallTimeToUtc, zoneOffsetMs, shiftListingDate } from './adminListingsTime';
