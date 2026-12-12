import type { PublishedListing } from '../../../src/services/listings/listingConfig';
import existingWorker from './index.js';
import { nrxPublicResponse } from '../../../src/services/testMarkets/nrxPublic';
import { managedListingResponse, PUBLIC_CATALOGUE_PATH, listingForPath, publicListingSlugForPath } from '../../../src/services/listings/listingPublic';
import { authorizeListingsAdmin, listingsStub, publishedListings, ManagedListingsDO, type ListingsEnv } from './listingsStore';

export { ManagedListingsDO };

// A separate read-only object per market keeps historical tick reconstruction
// away from both the request Worker's CPU budget and the admin/scheduling object.
export class ListingDisplayDO {
  constructor(_state: unknown, private readonly env: ListingsEnv) {}

  async fetch(request: Request): Promise<Response> {
    // Only the outer Worker can address this binding. Use its exact authority
    // snapshot, and check the lease again when this request leaves the queue.
    const { listings, revision, method, archivedSymbols } = await request.json() as {
      listings: PublishedListing[]; revision: string; method: 'GET' | 'HEAD'; archivedSymbols?: string[];
    };
    return managedListingResponse(new Request(request.url, { method }), listings, Date.now(), revision,
      this.env.LISTING_CATALOGUE_ARCHIVE, archivedSymbols) ?? unavailable();
  }
}

const unavailable = () => new Response(JSON.stringify({ error: 'listings_unavailable' }), {
  status: 503, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
});

/**
 * Order matters:
 * 1. Retired NRX — 410, zero IO; no venue fallback.
 * 2. /internal/listings/* — backend-only admin store API (Bearer secret, no browser Origin).
 * 3. Published managed listings — the public catalogue and each listed pair.
 * 4. Everything else — the existing public display edge.
 */
export default {
  async fetch(request: Request, env: ListingsEnv = {}): Promise<Response> {
    if (new URL(request.url).pathname === '/market/simulations/status' && ['GET', 'HEAD'].includes(request.method)) {
      return new Response(request.method === 'HEAD' ? null : JSON.stringify({
        source: 'simulation',
        boundedDemoProgram: 'capped-growth-range-v1',
      }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' } });
    }
    const nrx = nrxPublicResponse(request);
    if (nrx) return nrx;
    const url = new URL(request.url);
    if (url.pathname === '/internal/listings' || url.pathname.startsWith('/internal/listings/')) {
      const denied = await authorizeListingsAdmin(request, env);
      if (denied) return denied;
      const stub = listingsStub(env);
      return stub ? stub.fetch(request) : unavailable();
    }
    const isCatalogue = url.pathname === PUBLIC_CATALOGUE_PATH;
    const isLaunchedPath = /(?:^|\/)(?:AITH|ECLV|NRYIA|AELRI)-USDT(?:\/|$)/i.test(url.pathname);
    // Only the catalogue and paths shaped like a pair route cost a store read (cached per isolate).
    if (isCatalogue || /^\/(market|orderbook)\//.test(url.pathname)) {
      const published = await publishedListings(env);
      if (!published) {
        if (isCatalogue || isLaunchedPath) return unavailable();
      } else {
        const slug = publicListingSlugForPath(url.pathname);
        if (slug && published.archivedSymbols?.some(symbol => slug === `${symbol}-USDT`)) {
          const preflight = request.method === 'OPTIONS';
          return new Response(preflight || request.method === 'HEAD' ? null : JSON.stringify({ error: 'market_retired' }), {
            status: preflight ? 204 : 410,
            headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS' },
          });
        }
        const listing = listingForPath(url.pathname, published.listings);
        if (!isCatalogue && !listing) return isLaunchedPath ? unavailable() : existingWorker.fetch(request);
        if (env.LISTING_DISPLAY && (request.method === 'GET' || request.method === 'HEAD')) {
          const market = listing?.config.symbol ?? 'catalogue';
          const object = env.LISTING_DISPLAY.get(env.LISTING_DISPLAY.idFromName(market));
          const protectedRead = isLaunchedPath || isCatalogue;
          const displayRequest = new Request(request.url, {
            method: 'POST',
            signal: protectedRead ? AbortSignal.timeout(4500) : undefined,
            body: JSON.stringify({ method: request.method, listings: listing ? [listing] : published.listings, revision: published.revision, archivedSymbols: isCatalogue ? published.archivedSymbols : undefined }),
          });
          if (!protectedRead) return object.fetch(displayRequest);
          try {
            return await object.fetch(displayRequest);
          } catch (error) {
            // A failed display RPC must remain a visible, recoverable read failure.
            console.warn('listing_display_unavailable', market, published.revision, error instanceof Error ? error.name : 'transport');
            return unavailable();
          }
        }
        // Reconstructing these mature charts inline previously exhausted the public Worker's CPU budget.
        if (isLaunchedPath && !env.LISTING_DISPLAY) return unavailable();
        const response = managedListingResponse(request, published.listings, Date.now(), published.revision, env.LISTING_CATALOGUE_ARCHIVE, published.archivedSymbols);
        if (response) return response;
      }
      if (isLaunchedPath) return unavailable();
    }
    return existingWorker.fetch(request);
  },
};
