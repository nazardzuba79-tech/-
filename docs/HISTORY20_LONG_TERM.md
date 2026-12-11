# Private History20 long-term replay

Run on a private training machine with Node 24. Install the root and `workers/market-edge` dependencies with `npm ci` in each directory. Mount the verified [History20 v2 pack](HISTORY20_REGIMES.md). The CLI writes one local SQLite file per asset. Bot consumers read closed minutes or UTC rollups from that file in SIMUSDT. The simulator has no order endpoint, balance, exchange binding, timer on the server, or public feed.

## New stress asset

```sh
node scripts/history20/replay-cli.cjs init TRAIN.sqlite TRAIN seed-42 2026-12-11T11:43Z 1 6 9620
node scripts/history20/replay-cli.cjs follow TRAIN.sqlite /private/history20-v2
```

The last three arguments are the initial model price, duration in whole days (5–7) and total modeled price increase in percent (7285–12756). The stress phase follows a seeded log-price trend with corrections and deterministic wicks. Its final close is the initial price multiplied by `1 + percent/100`. Its source tag is `MODEL_STRESS_V1`, and its volume is null. This input tests bots under extreme prices. It makes no claim about achievable returns or executed trades.

At the next minute the engine switches to the first historical source. It selects the least-used eligible episode, prefers a different source pair on ties and breaks further ties by a hash of the seed, episode ordinal and regime ID. It excludes the immediately preceding regime. A new episode opens at the preceding close. One scale factor applies to all four prices throughout that episode, preserving archived gaps, wicks and moves. Volume retains its multiple of the source window's mean. Subsequent prices and final returns follow the observed records, with no ceiling or return target.

## Resume the existing NRYIA fork

```sh
node scripts/history20/replay-cli.cjs import-nryia NRYIA.sqlite seed-42 NRYIA-anchor.json NRYIA-private-training.json /private/history20-v2
node scripts/history20/replay-cli.cjs follow NRYIA.sqlite /private/history20-v2
```

Provide the saved simulation snapshot and the completed private export from PR #748. The importer verifies the anchor digest, historical record and every field of its 10,080 candles against the pinned R01 pack. It copies those closed minutes once and switches directly to another historical episode. The snapshot pair remains in the provenance record. The private asset uses SIMUSDT. Initialization refuses to replace an existing file.

## Clock, checkpoints and bot reads

`follow` catches up to the latest completed wall-clock minute at startup and wakes once per minute. Keep this process running on the training machine. For accelerated tests, use an explicit exclusive virtual-clock end. Repeating a request for an already closed range is idempotent. There is no end-of-scenario branch at day 90, 180 or 365.

```sh
node scripts/history20/replay-cli.cjs advance TRAIN.sqlite /private/history20-v2 2027-12-11T11:43Z
node scripts/history20/replay-cli.cjs status TRAIN.sqlite
node scripts/history20/replay-cli.cjs chart TRAIN.sqlite 4h 2026-12-11T11:43Z 2027-12-11T11:43Z
node scripts/history20/replay-cli.cjs stop TRAIN.sqlite
```

The cursor is the next minute after the latest persisted candle. The episode table pins the source pair, dates, digest, provider, rights, model start, scale and length. Together these persist the source offset. SQLite commits the episode and up to 500 minutes in the same write transaction. Retries and concurrent writers read their starting cursor under that lock. All timeframe requests use those same saved minutes and the Spot UTC bucket conventions, including Monday weeks and calendar months. Chart output is NDJSON: the first line identifies the model and episodes, followed by OHLCV bars with covered times, contributing episode IDs and a partial-bucket flag. An aggregate containing stress minutes has unknown volume.

`stop` is persistent. `remove FILE` retires the asset and stops further generation while retaining its private history. For physical deletion, retire the asset, wait for its local processes to exit and remove the private database. A new run on a new file is independent. A crash or process restart alone leaves a running asset eligible to resume. Production mode rejects replay commands.

## Acceptance and screenshots

Run the tests with the original archives mounted. The fixture suite exercises restart, boundaries, immutable writes, ranges and aggregation with an independent fixture. The private tests additionally compare historical open, high, low, close and relative volume directly to the pinned binaries throughout the 365-day run and verify the original NRYIA fork.

```sh
HISTORY20_PRIVATE_REGIME_DIR=/private/history20-v2 \
NRYIA_SNAPSHOT=/private/NRYIA-anchor.json NRYIA_FORK=/private/NRYIA-private-training.json \
node --test scripts/history20/{long-term-replay,nryia-continuation}.test.cjs
```

For the review captures, the model starts at 1 SIMUSDT, seed `rotation-2026`, with 6 stress days and +9620% modeled growth. At 90, 180 and 365 days it has 129,600 / 259,200 / 525,600 closed minutes, covering 6 / 10 / 20 historical episodes respectively. A separate test advances past day 365. A fourth chart shows the NRYIA fork at 90 days. All dates after the anchor are virtual training dates.

With a local Playwright installation, set `QA_PLAYWRIGHT_MODULE` to its module path and optionally `QA_BROWSER_CHANNEL=chrome`. Run the following on the training machine for each horizon.

```sh
node scripts/history20/replay-screenshot.cjs TRAIN.sqlite 365 training-365.png
```

The four original PNGs are in the [encrypted owner review archive](qa/history20-long-term/screenshots.tar.gpg). The pack is marked `HISTORICAL_RIGHTS_UNVERIFIED`. Only encrypted review images enter the public repository. The owner receives the key separately with the local PNGs. Decrypt in the private review directory.

```sh
gpg --batch --pinentry-mode loopback --passphrase-file owner-review.key --output screenshots.tar --decrypt screenshots.tar.gpg
tar -xf screenshots.tar
```
