import { trainingQueueStoreFromEnvironment } from '../trainingQueueStore';
import type { ListingStore } from '../store';

const live = { queue: jest.fn() } as unknown as ListingStore;
const liveKey = 'fixture-live-store-'.repeat(3);
const privateKey = 'fixture-training-store-'.repeat(3);
const origin = 'https://voltex-private-training-729.nazardzuba79.workers.dev';
const env = { NODE_ENV: 'production', LISTINGS_STORE_URL: 'https://market.voltextech.net', LISTINGS_STORE_TOKEN: liveKey };

test('missing, short, shared or reader credentials cannot select the live store', () => {
  for (const token of [undefined, '', 'invalid', liveKey, 'reader-'.repeat(8)]) {
    const store = trainingQueueStoreFromEnvironment(live, { ...env, LISTING_QUEUE_TRAINING: 'isolated',
      LISTING_TRAINING_STORE_TOKEN: token, LISTING_TRAINING_READER_TOKEN: 'reader-'.repeat(8) });
    expect(store.queue).toBeUndefined();
  }
});

test('existing isolated and loopback installations still address their calendar', () => {
  expect(trainingQueueStoreFromEnvironment(live, { ...env, LISTINGS_STORE_URL: origin, LISTING_QUEUE_TRAINING: 'isolated' })).toBe(live);
  expect(trainingQueueStoreFromEnvironment(live, { NODE_ENV: 'test', LISTINGS_STORE_URL:'http://127.0.0.1:8787', LISTING_QUEUE_TRAINING: 'isolated' })).toBe(live);
});

test('integrated queue sends only a server-to-server request to the approved origin', async () => {
  const transport = jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify({revision: 2})));
  try {
    const queue = trainingQueueStoreFromEnvironment(live, { ...env, LISTING_TRAINING_STORE_TOKEN: privateKey });
    await expect(queue.queue!('admin')).resolves.toEqual({ revision: 2 });
    expect(transport).toHaveBeenCalledWith(origin + '/internal/listings/queue', expect.objectContaining({
      method: 'GET', redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer ' + privateKey }),
    }));
    expect(live.queue).not.toHaveBeenCalled();
  } finally { transport.mockRestore(); }
});
