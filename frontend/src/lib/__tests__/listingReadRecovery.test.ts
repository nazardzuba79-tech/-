import { fetchNrxPublic } from '../nrxMarket';
import { isTestMarketPair } from '../testMarkets';

const path = '/market/test-assets/ECLV-USDT';

describe('launched listing authority', () => {
  afterEach(() => jest.restoreAllMocks());
  test.each(['ECLV','NRYIA','AELRI','AITH'])('%s does not fall through to a venue before discovery', symbol => {
    expect(isTestMarketPair(symbol+'/USDT')).toBe(true);
  });
  test('a temporary outage retries the same public GET once', async () => {
    const get = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, {status:503}))
      .mockResolvedValueOnce(Response.json({version: 3}));
    await expect(fetchNrxPublic(path)).resolves.toEqual({version:3});
    expect(get).toHaveBeenCalledTimes(2);
    for (const [url, init] of get.mock.calls) {
      expect(url).toBe('https://market.voltextech.net'+path);
      expect(init?.credentials).toBe('omit');
      expect(init?.cache).toBe('no-store');
    }
  });
  const direct = '/market/test-assets/NRYIA-USDT';
  const row = { pair: 'NRYIA/USDT', managed: true, source: 'simulation', isTradable: false, version: 3, state: { serverTime: 100 } };
  test('NRYIA can recover from a display outage using its matching server snapshot', async () => {
    const get = jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, {status:503}))
      .mockResolvedValueOnce(Response.json({ serverTime: 100, assets: [row] }));
    await expect(fetchNrxPublic(direct)).resolves.toEqual(row);
    expect(get.mock.calls.map(([url]) => url)).toEqual([
      'https://market.voltextech.net' + direct, 'https://market.voltextech.net/market/listings',
    ]);
  });
  test.each([
    { assets: [] }, { archivedSymbols: ['NRYIA'] }, { serverTime: 101 },
    { assets: [{ ...row, isTradable: true }] }, { assets: [{ ...row, source: 'venue' }] },
  ])('rejects an inconsistent fallback %j', async mismatch => {
    jest.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, {status:503}))
      .mockResolvedValueOnce(Response.json({ serverTime: 100, assets: [row], ...mismatch }));
    await expect(fetchNrxPublic(direct)).rejects.toThrow('listing_snapshot_identity');
  });
  test('NRYIA candles retry only the identical candle request', async () => {
    const candles = direct + '/candles?interval=4h';
    const get = jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null,{status:503}));
    await expect(fetchNrxPublic(candles)).rejects.toThrow('market_http_503');
    expect(get.mock.calls.map(([url]) => url)).toEqual(Array(2).fill('https://market.voltextech.net' + candles));
  });
  test.each([409,401,403,410])('HTTP %i is returned without retry', async status => {
    const get = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null,{status}));
    await expect(fetchNrxPublic(direct)).rejects.toThrow('market_http_'+status);
    expect(get).toHaveBeenCalledTimes(1);
  });
  test('a persistent failure ends after two GETs', async () => {
    const get = jest.spyOn(globalThis,'fetch').mockImplementation(async () => new Response(null,{status:503}));
    await expect(fetchNrxPublic(path)).rejects.toThrow('market_http_503');
    expect(get).toHaveBeenCalledTimes(2);
  });
});
