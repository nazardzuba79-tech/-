# Spot charts and upcoming listings

These screenshots show the candidate frontend in Chromium with an isolated owner session. The chart inputs came from the candidate Worker running in workerd at the December 11 review timestamp. The sidebar used the existing 20-slot queue fixture. The mobile viewport was emulated at 390 px.

| AITH/USDT · 4h | NRYIA/USDT · 4h |
| --- | --- |
| ![AITH four-hour candles](AITH-1440.png) | ![NRYIA four-hour candles](NRYIA-1440.png) |
| ECLV/USDT · 4h | AELRI/USDT · 4h |
| ![ECLV four-hour candles](ECLV-1440.png) | ![AELRI four-hour candles](AELRI-1440.png) |

| Desktop sidebar | Mobile sidebar | NRYIA/USDT · mobile |
| --- | --- | --- |
| ![Desktop upcoming listings](sidebar-1440.png) | ![Mobile upcoming listings](sidebar-390.png) | ![Mobile NRYIA candles](NRYIA-390.png) |

## Findings

* Read-only requests to the published market endpoint reproduced HTTP 503 with Cloudflare error 1102, including AITH 4h. Read-only Worker analytics recorded 38 requests with the exceededResources status across the service in the three-hour review window. Cloudflare uses 1102 for a CPU or memory limit. [Cloudflare error reference](https://developers.cloudflare.com/workers/observability/errors/) The public request Worker was rebuilding candles from deterministic ticks and computing listing summaries synchronously. A failed critical read also activates the terminal's existing synchronization guard. Public display computation now runs in a separate Durable Object per managed market, with a separate catalogue object. The publication registry still supplies the snapshot and version. The display object checks AITH's lease using the time at dispatch.
* NRYIA's published bounded scenario has a maximum of 148.81 and a terminal range centered near 142.86 (96% of the cap). Recurring downward excursions explain the lower wicks. This is an existing simulated series. New offline bot episodes instead use source-minute OHLCV from the verified History20 rotation. The exporter stops at the end of the observed source window.
* All 20 upcoming slots retain the original asset logos and links. The compact sidebar uses the ticker and the English label `New Listing`. The dedicated listing and admin screens retain the scheduling details.

## Verification

* Local Worker and desktop Chromium covered 1m, 3m, 5m, 15m, 30m, 1h, 2h, 4h, 6h, 12h, 1d, 1w and 1M for each of AITH, NRYIA, ECLV and AELRI. The desktop browser loaded candles in all 52 combinations. A stale AITH version returned 409.
* 3,011 overlapping closed bars from the pre-change public endpoint matched the candidate on timestamp, OHLC and volume (598 AITH, 619 NRYIA, 897 ECLV, 897 AELRI). The Worker regression test also pins one recorded 5m bar per pair.
* Independent aggregation of the private, digest-verified source minutes matched all 669,695 exported time buckets across 20 episodes and six intervals. Price comparisons were exact. Relative volume comparisons allowed floating-point summation error. Missing packs and production mode failed closed.
* The Worker suite runs with `npm run test:listings` in `workers/market-edge`. Private replay instructions are in [History20 regimes](../../HISTORY20_REGIMES.md).

The public checks observed the pre-change service. A production response-time or quota result for the candidate requires a separately approved release.
