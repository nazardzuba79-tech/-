import { CloudflareListingStore, type ListingStore } from './store';

// The already scheduled #729 namespace. Only its queue interface is passed to the listing routes.
const trainingOrigin = 'https://voltex-private-training-729.nazardzuba79.workers.dev';
type QueueStore = Pick<ListingStore, 'queue'>;

export function trainingQueueStoreFromEnvironment(listings: ListingStore, env = process.env): QueueStore {
  if (env.LISTING_TRAINING_STORE_TOKEN !== undefined) {
    const token = env.LISTING_TRAINING_STORE_TOKEN.trim();
    // An incomplete configuration must never read or create a second calendar.
    if (token.length < 32 || token === env.LISTINGS_STORE_TOKEN?.trim() ||
        token === env.LISTING_TRAINING_READER_TOKEN?.trim()) return {};
    const store = new CloudflareListingStore(trainingOrigin, token);
    return { queue: store.queue.bind(store) };
  }

  // Preserve the standalone #729 deployment and explicitly isolated local fixtures.
  if (env.LISTING_QUEUE_TRAINING === 'isolated' && env.LISTINGS_STORE_URL) {
    try {
      const url = new URL(env.LISTINGS_STORE_URL);
      if (url.origin === trainingOrigin || (env.NODE_ENV !== 'production' &&
          ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return listings;
    } catch { /* The listing store reports invalid configuration independently. */ }
  }
  return {};
}
