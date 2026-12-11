# Recurring Spot listing read failure, 11 December 2026

## Reproduction and scope

In a local browser serving the frontend source used for the #747 Pages release, reject GET /market/listings with 503 and allow the public AITH detail and candles reads. Open /trade?pair=AITH%2FUSDT cold. The listing failure and blank header below persist across catalogue polls. Repeat on the candidate using the same response rule. The chart renders and the header displays the selected listing snapshot. The browser uses a local fixture session, forwards the four public listing GETs to the production edge and blocks financial writes.

| #747 with catalogue unavailable | Candidate with catalogue unavailable |
| --- | --- |
| ![AITH listing error](before.png) | ![AITH model candles](after.png) |

A separate single injected 503 recovered on the old bundle on its next normal refresh. The persistent catalogue failure matters even when individual listing requests are healthy. The exact HTTP response to the owner's original failed browser request was unavailable during this investigation.

## Production observations

- Pages deployment `32eeb0f6-5984-418c-84bb-b5bb4938559d` identifies source `2d596115c5ac92857af9d5a8eaa613307e574550`. It was built from the #747 release projection.
- Worker `voltex-market-edge` served version `a3db2388-1b41-40f6-b11e-0fc4466021cb` at 100%. LISTING_DISPLAY was bound to ListingDisplayDO.
- The public catalogue returned revision 21. AITH, NRYIA and AELRI reported version 3 and ECLV reported version 1. Public responses carried Cache-Control: no-store. A stale AITH version 2 candle GET returned 409 with current version 3 (ray a686849f4852bf25-WAW). A concurrent current detail GET returned 200 (a686849f4b0ebc36-WAW).
- The 125-second Worker/DO tail contained 409 successful events with HTTP 200 and no exceptions. The three-hour sampled Worker analytics query recorded 73 successes and one client disconnect. This sample did not reproduce Cloudflare 1102. Older #747 resource-exhaustion receipts concern an earlier interval. A separate read of retained Workers Observability events returned HTTP 403 with the available read credential. The historical request-level trace for the incident is unavailable. A query from the #747 Worker rollout at 11:42 UTC through 18:42 UTC returned 3,706 successful invocations, eight client disconnects and two script exceptions at 18:33 UTC. It returned no resource-exhaustion events. These aggregates do not identify the URLs of the exceptions.
- A signed-in Chrome tab showed the production AITH 4h chart. The book's centre and market information showed 175.43 and 175.41 during observation. These components previously used different inputs and polling intervals. It is possible for the difference to be larger. No diagnosis depends on assuming that the screenshot values were simultaneous market trades.

## Changes and verification

- Known launched model pairs resolve by their own detail endpoint on cold navigation. Chart and book GETs carry the selected configuration version. The Worker rejects version conflicts. A missing launched asset cannot fall through to the external market feed. Displayed reference prices use the listing snapshot. Spread still uses both book sides.
- The authority read has a four-second deadline through body consumption. Concurrent requests share the in-flight operation. The deadline releases the slot and late completion cannot replace a newer successful read. AITH's existing read lease still applies. Display RPC exceptions return a non-cacheable 503. A missing display binding also returns 503 for the four mature listings, avoiding inline reconstruction on the public Worker. Browser listing GETs have a six-second deadline per attempt and at most one retry for temporary transport or 5xx failures. A wake failure can re-enter the full session/read barrier at most twice. Authentication and version conflicts do not enter the transport retry.
- The [production period matrix](production-matrix.json) gives the number of OHLCV bars for all four assets at all 13 UI periods. Derived periods use the UI's bucket implementation. Local Miniflare tests cover listing identity, generation conflicts, preserved reference bars and recovery from an unresponsive authority. Chrome and Edge use the actual chart controls with public model data through the review proxy. A second pass pointed both browsers at the candidate Worker and ListingDisplayDO in Miniflare with isolated launch fixtures. All 104 pair/period selections rendered with the selected symbol and timeframe and a candle chart.
- ECLV's preserved scenario has a 72-hour end target equal to its upper bound of 1.01472. The post-growth range and asymmetric wick formula keep highs near the bound. In three successive captured 4h bars the highs were 1.0147162593, 1.0147165232 and 1.0147154305, with lows of 0.8596384844, 0.8587583285 and 0.8494765695. This is a property of the published model.
- Private History20 forks start AITH, ECLV and AELRI at their last completed simulation minute. NRYIA resumes its existing private database. A 32-day private replay per asset preserved the prior anchor and used archived source episodes, relative volume and zero stress-phase minutes. The 15m, 1h, 4h and 1d review charts are held locally because the source pack's redistribution rights are unverified. The public serving path does not import the private exporter.

- In both browsers the reviewed page displayed identical last prices in the header, book centre and market information for all four assets. A separate AELRI detail outage cleared the reference and raised the visible error. The next normal refresh recovered all three prices when the endpoint became available, with zero write requests.
- An expired authority cache cannot supply ECLV, AELRI or NRYIA through a binding outage. A late response cannot change a subsequent revision. The order admission and trigger-price paths refuse all four public model aliases, including on a cold registry. The regression also checks that these prices never come from the venue fallback.

All browser fault injection was local. The release under review has not been merged or deployed.
