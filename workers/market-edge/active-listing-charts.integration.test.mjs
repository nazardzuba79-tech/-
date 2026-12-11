import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// Exercise a stalled response body even when the binding ignores cancellation.
test('a stalled authority read releases its slot and a late revision cannot replace the fresh one', async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./src/listingsStore.ts', import.meta.url))],
    bundle: true, platform: 'node', format: 'cjs', write: false });
  const module = { exports: {} };
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports);
  const { publishedListings } = module.exports;
  const config = JSON.parse(readFileSync(root + 'config/test-markets/nryia-20261115.draft.json'));
  const row = { id: 'nryia-fixture', version: 3, publishedAt: config.listingAt, config };
  let finish, calls = 0;
  const env = { LISTINGS: { idFromName: name => name, get: () => ({ fetch: async () => {
    calls++;
    if (calls === 1) return { ok: true, json: () => new Promise(resolve => { finish = resolve; }) };
    return Response.json({ revision: 'fresh', listings: [row] });
  } }) } };
  assert.deepEqual(await Promise.all([publishedListings(env), publishedListings(env)]), [null, null]);
  assert.equal(calls, 1);
  assert.equal((await publishedListings(env)).revision, 'fresh');
  finish({ revision: 'late', listings: [] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await publishedListings(env)).revision, 'fresh');
  assert.equal(calls, 2);
  assert.equal((await publishedListings(env)).listings[0].config.symbol, 'NRYIA');
  // An expired cache with no authority binding cannot continue authorizing this pair.
  assert.deepEqual((await publishedListings({}, Date.now() + 60_000)).listings, []);
});

test('a failed display RPC or missing binding returns a visible 503 without an inline reconstruction', async () => {
  const bundle = await build({ entryPoints: [fileURLToPath(new URL('./src/worker.ts', import.meta.url))],
    bundle: true, platform: 'node', format: 'cjs', write: false });
  const module = { exports: {} };
  new Function('module', 'exports', bundle.outputFiles[0].text)(module, module.exports);
  const config = JSON.parse(readFileSync(root + 'config/test-markets/nryia-20261115.draft.json'));
  const env = { LISTINGS: { idFromName: name => name, get: () => ({ fetch: async () => Response.json({
    revision: 'test', listings: [{ id: 'nryia-fixture', version: 3, publishedAt: config.listingAt, config }],
  }) }) } };
  const request = new Request('https://market.local/market/test-assets/NRYIA-USDT/candles?interval=4h');
  for (const display of [undefined, { idFromName: name => name, get: () => ({ fetch: () => Promise.reject(Error('disconnected')) }) }]) {
    const response = await module.exports.default.fetch(request, { ...env, LISTING_DISPLAY: display });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).error, 'listings_unavailable');
  }
});

// Recorded launch coordinates. Only this isolated authority issues leases.
const at = Date.parse('2026-12-11T12:17:09Z');
const root = fileURLToPath(new URL('../../', import.meta.url));
const cases = [
  ['aith', '2026-10-13T15:00:00Z', 3],
  ['nryia-20261115', '2026-11-20T13:00:00Z', 3],
  ['eclv-20261103', '2026-11-06T13:00:00Z', 1],
  ['aelri-20261125', '2026-11-30T13:00:00Z', 3],
];

// Closed 5m bars returned by the existing public simulation feed before this change.
const recorded = {
  AITH: [169.67692, 170.5682, 169.14724, 169.76845, 15.0726],
  NRYIA: [143.0194148933, 143.1927810885, 141.0262010083, 142.9209022816, 30.5084],
  ECLV: [0.897240084, 0.8996696854, 0.8634855314, 0.8724308267, 6448.2985],
  AELRI: [148.5452101998, 148.7114761472, 146.5959816573, 148.6410626288, 33.9398],
};

test('four mature managed listings load all Spot chart periods through display objects', async () => {
  const compiled = await build({ stdin: { contents: `
    export {default, ListingDisplayDO} from './workers/market-edge/src/worker';
    export class FixtureRegistry {
      constructor(ctx, env) { this.env = env; }
      fetch(req) {
        if (new URL(req.url).pathname !== '/published') throw Error('unexpected registry operation');
        return Response.json(this.env.SNAPSHOT);
      }
    }
  `, resolveDir: root }, bundle: true, format: 'esm', write: false, platform: 'browser' });
  const tf = await build({ entryPoints: [root+'frontend/src/lib/chartTimeframes.ts'], bundle: true, format: 'cjs', write: false });
  const mod = { exports: {} };
  new Function('module', 'exports', tf.outputFiles[0].text)(mod, mod.exports);
  const { CHART_TIMEFRAMES, timeframePlan, aggregateCandles } = mod.exports;
  const listings = cases.map(([file, listingAt, version]) => {
    const config = file.startsWith('eclv')
      ? JSON.parse(readFileSync(root+'scripts/qa/fixtures/ai-preserved-models-20261101.json')).find(row => row.symbol === 'ECLV')
      : JSON.parse(readFileSync(root+'config/test-markets/'+file+'.draft.json'));
    config.listingAt = listingAt;
    return { id: config.symbol === 'ECLV' ? 'eclv-7a4cc6fe' : config.symbol.toLowerCase()+'-fixture', version, publishedAt: listingAt, config,
      ...(config.symbol === 'AITH' ? { readLease: { protocol:'aith-prelisting-v1', generation:version, issuedAt:at, expiresAt:at+45000 } } : {}) };
  });
  const mf = new Miniflare({ ...convertV4MiniflareOptions({ workers: [{
    name:'chart-review', modules:true, compatibilityDate:'2026-09-01',
    script:'Date.now=()=>'+at+';\n'+compiled.outputFiles[0].text,
    bindings:{ SNAPSHOT:{revision:'fixture',listings} },
    durableObjects:{ LISTINGS:{className:'FixtureRegistry',useSQLite:true}, LISTING_DISPLAY:{className:'ListingDisplayDO',useSQLite:true} },
    outboundService:()=>{ throw Error('unexpected external request'); },
  }] }), telemetry:{enabled:false} });
  try {
    const get = path => mf.dispatchFetch('https://market.local'+path);
    const catalogueResponse = await get('/market/listings');
    assert.equal(catalogueResponse.status,200,await catalogueResponse.clone().text().then(s=>s.slice(0,800)));
    const catalogue = await catalogueResponse.json();
    assert.equal(catalogue.assets.length,4);
    const results = {};
    for (const { config, version } of listings) {
      const slug = config.symbol+'-USDT', pair = config.symbol+'/USDT';
      const fetchPath = '/market/test-assets/'+slug+'/candles?listingVersion='+version;
      const detail = await (await get('/market/test-assets/'+slug)).json();
      const book = await (await get('/market/display/spot-book/'+slug+'?listingVersion='+version)).json();
      const ticker = await (await get('/market/ticker/'+slug+'?listingVersion='+version)).json();
      for (const response of [detail,book,ticker]) {
        assert.equal(response.version,version);
        assert.equal(response.source,'simulation');
      }
      assert.equal(detail.isTradable,false);
      assert.equal(Number(ticker.ticker.lastPrice),detail.state.lastPrice);
      assert.equal((await get('/market/display/spot-book/'+slug+'?listingVersion=0')).status,409);
      const series = {};
      for (const period of CHART_TIMEFRAMES) {
        const plan = timeframePlan('test-market',period);
        const base = plan.kind === 'native' ? period : plan.base;
        if (!series[base]) {
          const res = await get(fetchPath+'&interval='+base+'&limit=1000');
          assert.equal(res.status,200,slug+' '+base);
          const payload = await res.json();
          assert.equal(payload.source,'simulation');
          assert.equal(payload.pair,pair);
          assert.equal(payload.version,version);
          series[base] = payload.candles;
        }
        const bars = plan.kind === 'native' ? series[base] : aggregateCandles(series[base], base, period, at/1000, {historyStart:Date.parse(config.listingAt)/1000}).candles;
        assert.ok(bars.length,slug+' '+period);
        for (const [i,b] of bars.entries()) {
          assert.ok(b.time<=at/1000 && (i===0 || bars[i-1].time<b.time));
          assert.ok(b.low>0 && b.low<=Math.min(b.open,b.close) && b.high>=Math.max(b.open,b.close) && b.volume>=0);
        }
      }
      const sample = series['5m'].find(bar => bar.time === 1796895300);
      assert.ok(sample, config.symbol);
      assert.deepEqual([sample.open, sample.high, sample.low, sample.close, sample.volume], recorded[config.symbol]);
      results[config.symbol]=series;
    }
    assert.equal((await get('/market/test-assets/AITH-USDT/candles?listingVersion=2')).status,409);
    assert.equal((await get('/market/test-assets/NRYIA-USDT/candles?interval=bogus')).status,400);
    if(process.env.QA_CHART_SNAPSHOT) writeFileSync(process.env.QA_CHART_SNAPSHOT,JSON.stringify({at,catalogue,results}));
  } finally {
    await mf.dispose();
  }
});
