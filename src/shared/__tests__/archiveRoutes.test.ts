import express from 'express';
import request from 'supertest';
import { testMarketsRouter } from '../../api/routes/testMarkets';
import { parseTestMarkets } from '../../../frontend/src/lib/testMarkets';
import { CATALOGUE_ARCHIVE_VERSION } from '../catalogueArchive';

test('VTA moves out of discovery while direct history and the owner terminal still resolve it', async () => {
  const app = express();
  app.use(testMarketsRouter(() => Date.UTC(2026, 8, 28, 18), { LISTING_CATALOGUE_ARCHIVE: CATALOGUE_ARCHIVE_VERSION }));
  const catalogue = (await request(app).get('/market/test-assets').expect(200)).body;
  expect(catalogue.assets.map((x: { symbol: string }) => x.symbol)).not.toContain('VTA');
  const snapshot = parseTestMarkets(catalogue);
  expect(snapshot?.assets.find(row => row.pair === 'VTA/USDT')).toMatchObject({ archived: true, isTradable: false });
  expect((await request(app).get('/market/test-assets/VTA-USDT').expect(200)).body.pair).toBe('VTA/USDT');
  expect((await request(app).get('/market/test-assets/VTA-USDT/candles?interval=1h&limit=2').expect(200)).body.candles).toHaveLength(2);
});
