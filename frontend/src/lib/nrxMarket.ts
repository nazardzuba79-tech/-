import { browserFetch as fetch, browserFallbackFetch, trackBrowserRead } from './browserActivity';
import { MARKET_EDGE_BASE } from './marketEdge';
import { isManagedListingPair } from './testMarkets';

export const NRX_EDGE_BASE = MARKET_EDGE_BASE;
export const isNrxPair = (pair: string) => pair.toUpperCase() === 'NRX/USDT';
/** Served entirely by the market edge (no Render or venue fallback): NRX and every published managed listing. */
export const isEdgeMarketPair = (pair: string) => isNrxPair(pair) || isManagedListingPair(pair);

/** True when a test-market URL is served by the market edge: NRX, the listings catalogue, or a published managed listing. */
export function isEdgeMarketUrl(url: string): boolean {
  if (url.toUpperCase().includes('NRX') || url.startsWith(`${NRX_EDGE_BASE}/`)) return true;
  const slug = /\/([A-Z0-9]+)-USDT(?:[/?]|$)/i.exec(url);
  return slug !== null && isManagedListingPair(`${slug[1].toUpperCase()}/USDT`);
}

export function nrxListingTime(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  const time = (timeZone: string) => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(date);
  return `${new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(date)} · ${time('UTC')} UTC / ${time('Europe/Moscow')} МСК`;
}

/** No Render/venue fallback, including development and edge outages. */
export function nrxPublicUrl(input: string): string {
  const url = new URL(input, NRX_EDGE_BASE);
  url.pathname = url.pathname.replace(/^\/api\/v1(?=\/)/, '');
  return `${NRX_EDGE_BASE}${url.pathname}${url.search}`;
}

async function readListing<T>(url: string, signal?: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    const deadline = AbortSignal.timeout(6000);
    const readSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
    try {
      // If the per-pair display is temporarily unavailable, use the same Worker's
      // independently served catalogue for the one retry. Never substitute candles.
      const retrySnapshot = attempt === 1 && url === NRX_EDGE_BASE + '/market/test-assets/NRYIA-USDT';
      const response = await browserFallbackFetch(retrySnapshot ? NRX_EDGE_BASE + '/market/listings' : url, {
        signal: readSignal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' },
      });
      if (response.ok && retrySnapshot) {
        const catalogue = await response.json();
        const row = catalogue?.assets?.find((asset: { pair?: string }) => asset?.pair === 'NRYIA/USDT');
        if (!Number.isFinite(catalogue?.serverTime) || !row?.managed || row.isTradable !== false || row.source !== 'simulation' ||
            row.state?.serverTime !== catalogue.serverTime || catalogue.archivedSymbols?.includes('NRYIA'))
          throw new Error('listing_snapshot_identity');
        return row;
      }
      if (response.ok) return await response.json();
      if (attempt === 1 || ![500, 502, 503, 504].includes(response.status))
        throw new Error(`market_http_${response.status}`);
      await response.body?.cancel();
    } catch (error) {
      if (signal?.aborted || attempt === 1 || (!(error instanceof TypeError) && !deadline.aborted)) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 350));
  }
}

export async function fetchNrxPublic<T>(path: string, signal?: AbortSignal): Promise<T> {
  const url = new URL(nrxPublicUrl(path));
  if (url.pathname === '/market/listings' || /\/(AITH|ECLV|NRYIA|AELRI)-USDT(?:\/|$)/.test(url.pathname)) {
    // Track the logical GET through recovery so an intermediate 503 does not permanently fail the wake barrier.
    return trackBrowserRead(readListing<T>(url.href, signal), true, 'GET ' + url.pathname);
  }
  const response = await fetch(nrxPublicUrl(path), { signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`market_http_${response.status}`);
  return response.json();
}
