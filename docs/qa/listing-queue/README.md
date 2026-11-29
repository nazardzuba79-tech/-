# Listing Queue 20

All 20 slots start unassigned with execution off. On 2026-11-29 the [public catalogue](https://market.voltextech.net/market/listings) returned AELRI/USDT with listingAt 2026-11-30T13:00:00.000Z, consistent with [#711](https://github.com/nazardzuba79-tech/-/issues/711). The draft file has the earlier November 27 date. AELRI provides the calendar reference only. The first slot is December 20, 2026 and the last is January 4, 2028 at 13:00 UTC. [All twenty dates in UTC and Kyiv](schedule.csv).

## Administrator workflow

Open **Очередь листингов** on the existing Listings page. Assign reviewed registry IDs, inspect the dates, approve the calendar and then enable automatic starts. Both operations require the existing admin authorization. The separate release switch defaults off. Assignments and date changes pause the queue and invalidate approval. Preview is read-only. A recalculation from the last actual start requires explicit confirmation. Pause leaves previously opened markets running.

The existing listings Durable Object commits its alarm, state revision and audit together under separate queue keys. It retains the actor, time, slot, market, changes and reason. A read of an empty store returns the proposed calendar without importing it. No SQL migration is needed.

## Real-market admission

The managed-market publisher generates model markets. A venue feed establishes prices but cannot certify that VOLTEX opened a reviewed market. This candidate integrates through a private service binding, VERIFIED_MARKETS. A production admitting authority, approved assets and evidence are outstanding dependencies. No production binding or release switch is configured here. [Evidence required per asset](ASSET_REVIEW.md).

- GET /reviews/{market} returns immutable review and market IDs, pair, reviewer, server time, expiry and current readiness with references for all ten evidence checks. Ineligible candidates have no assigned market.
- POST /activations carries the slot key, reviewed pair and admission window. The authority must atomically enforce uniqueness, idempotency, readiness and the time window at the actual opening. The queue records the actual timestamp only from a matching receipt.
- GET /activations/{slot} reconciles uncertain outcomes. An ACTIVE receipt confirms the actual start. A definitive NOT_STARTED receipt must certify that the entire expired intent window is closed. Anything else keeps the queue paused.
- Normal on-time starts have 480 hours between confirmed openings. A dispatch more than 60 seconds late pauses immediately. Even a small late confirmed opening stops the next scheduled admission if the interval would be shorter than 480 hours. The operator can preview and approve the adjusted calendar.

## Acceptance and rollback

| Cases | Executable evidence |
| --- | --- |
| Q01–Q15, Q17–Q19, Q22–Q24 | listing-queue.test.mjs runs controlled-clock scheduling against transactional SQLite and an isolated market authority. Q09 runs all twenty starts. |
| Q09, Q21, Q23, Q24 | listings.integration.test.mjs exercises an actual workerd alarm, a private fixture service, restart, public records and binary rollback on the same persisted SQLite store. |
| Q16 | adminListings.test.ts exercises the real HTTP role guard, request validation and actor attribution. |
| Q20–Q22 | qa-admin-listings.cjs exercises the authenticated fixture UI at 1440 and 390 px, date preview, confirmation, blocked readiness and persistence alongside the existing listings workflow. |

The existing Admin Listings PR workflow runs Jest, Worker tests, frontend build and Chromium. For the additional binary rollback run, extract src and workers/market-edge/src from f8df954cec7875e7528ba3bd916d7ba942bbaffa into a temporary directory. Bundle the extracted worker.ts with the installed Worker esbuild (ESM, browser, target es2022, external cloudflare:*, nodePaths pointing at the installed project dependencies). Set QA_PRE_QUEUE_WORKER to that bundle and run npm run test:listings --prefix workers/market-edge. The same SQLite directory is reopened by both binaries. See [acceptance criteria](ACCEPTANCE.md), [desktop](listing-queue-1440.png), [mobile](listing-queue-390.png) and [mobile slots](listing-queue-mobile-slots.png).

For a future rollback, pause execution, reconcile any outstanding intent, switch off the release gate and restore the previous artifacts. Retain the queue records and audit. The previous binary reads the original listing data alongside the additional keys. Restoring code does not reverse a confirmed opening.
