import { API_BASE } from './api';
import type { ChartCandleLoader } from './chartTrading';
import type { Candle } from './indicators';
import { fetchPrivateTestMarketJson, fetchTestMarketJson } from './testMarketStore';
import { isLaunchedModelPair, isPrivateTestPair, managedListingVersion, testMarketSlug } from './testMarkets';


/**
 * The chart's candle source for a test pair: the server's simulation,
 * nothing else. Kept apart from lib/testMarketStore so that only the
 * terminal, which draws the chart, depends on the chart's types.
 */

const validCandle = (c: any): c is Candle =>
  c && [c.time, c.open, c.high, c.low, c.close, c.volume].every((v) => typeof v === 'number' && Number.isFinite(v))
  && c.open > 0 && c.low > 0 && c.low <= Math.min(c.open, c.close) && c.high >= Math.max(c.open, c.close);

export const testMarketCandleLoader: ChartCandleLoader = async (pair, interval, limit, signal) => {
  // A History20 private test market: the authenticated private API, server clock only.
  if (isPrivateTestPair(pair)) {
    const body = await fetchPrivateTestMarketJson(`${API_BASE}/private-test/markets/${testMarketSlug(pair)}/candles?interval=${encodeURIComponent(interval)}&limit=${limit}`, signal) as { candles?: unknown };
    if (!Array.isArray(body?.candles)) throw new Error('test_market_candles_shape');
    return { candles: body.candles.filter(validCandle) };
  }
  const version = managedListingVersion(pair);
  if (isLaunchedModelPair(pair) && version === undefined) throw new Error('listing_authority_unavailable');
  const body = await fetchTestMarketJson(
    `${API_BASE}/market/test-assets/${testMarketSlug(pair)}/candles?interval=${encodeURIComponent(interval)}&limit=${limit}${isLaunchedModelPair(pair) ? `&listingVersion=${version}` : ''}`,
    signal,
  ) as { candles?: unknown; source?: string; pair?: string; interval?: string; version?: number };
  if (isLaunchedModelPair(pair) && (body?.pair !== pair || body.interval !== interval || body.source !== 'simulation' ||
      (body.version !== undefined && body.version !== version) || managedListingVersion(pair) !== version)) throw new Error('listing_version_changed');
  if (!Array.isArray(body?.candles)) throw new Error('test_market_candles_shape');
  if (isLaunchedModelPair(pair) && body.candles.some((c, i, bars) => !validCandle(c) || c.volume < 0 ||
      !Number.isSafeInteger(c.time) || (i > 0 && c.time <= bars[i - 1].time))) throw new Error('test_market_candles_shape');
  return { candles: body.candles.filter(validCandle) };
};
