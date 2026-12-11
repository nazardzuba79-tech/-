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
  test.each([409,401,403])('HTTP %i is returned without retry', async status => {
    const get = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null,{status}));
    await expect(fetchNrxPublic(path)).rejects.toThrow('market_http_'+status);
    expect(get).toHaveBeenCalledTimes(1);
  });
  test('a persistent failure ends after two GETs', async () => {
    const get = jest.spyOn(globalThis,'fetch').mockImplementation(async () => new Response(null,{status:503}));
    await expect(fetchNrxPublic(path)).rejects.toThrow('market_http_503');
    expect(get).toHaveBeenCalledTimes(2);
  });
});
