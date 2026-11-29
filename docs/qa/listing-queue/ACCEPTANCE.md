# Isolated bot training acceptance

| Check | Executable evidence |
|---|---|
| Exactly 20 distinct configurations, logo images, seeds, G01–G20, 480h UTC calendar and private quote | listing-queue.test.mjs reads the actual catalogue and PNG bytes |
| Approval, environment gate, pause, early/late/duplicate and concurrent delivery, restart, atomic journal, revision conflicts and no catch-up | listing-queue.test.mjs, transaction-backed SQLite and virtual clock |
| Automatic start without a manual dispatch and invisibility in the public catalogue | listings.integration.test.mjs, real workerd alarm, zero outbound |
| Previous binary reopens persisted listing records and published versions | Q21 in listings.integration.test.mjs with QA_PRE_QUEUE_WORKER pointing to the built pre-queue Worker |
| 20 replayed episodes × 6 timeframes, all closed candles, exact highs/lows/opens/closes, summed volume, deterministic independent runs and frozen episode ends | listing-queue.test.mjs and replay-manifest.json |
| Admin/guest/user boundaries, synthetic preview vs session, strict interval and slot allowlists | adminListings.test.ts |
| 120 private chart views, local logos, desktop/mobile, reschedule and reload | scripts/qa-admin-listings.cjs on Chromium, Express and workerd |

From the repository root, use npm run test:listings --prefix workers/market-edge, the adminListings, listingSchedule and originalRegimes Jest suites, both TypeScript builds, and the existing Admin Listings Chromium workflow. The offline replay requires no credentials or external data.
