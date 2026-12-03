# Footprint (cluster) dataset: format

Folder `research/csi/tradingview/exports/big/clusters/` is git-ignored (`exports/.gitignore` has `big/`).
Builders: `research/csi/tradingview/analysis/clusters/` (`build_fp15.js`, `fetch_oi_funding.js`, `make_manifest.js`, `validate_atas.js`; reader `fp_lib.js`).

## Source

- Trades: Bybit public archive `https://public.bybit.com/trading/<SYM>/<SYM><YYYY-MM-DD>.csv.gz`, USDT linear perpetuals
  BTCUSDT and ETHUSDT, one file per UTC day, every trade. Columns: `timestamp` (Unix seconds, fractional), `symbol`,
  `side` (taker side: `Buy` = aggressive buy, `Sell` = aggressive sell), `size` (coins), `price`, `tickDirection`,
  `trdMatchID`, `grossValue`, `homeNotional`, `foreignNotional`, `RPI` (1 = retail-price-improvement trade).
- Period: 2026-02-18 .. 2026-12-02 inclusive (288 UTC days), same for both coins. The start is the latest date at which
  BTC+ETH archives fit the 40 GB download cap (BTC+ETH since 2024-01-01 would be 136.7 GB; `analysis/clusters/survey_sizes.json`).
- Open interest: Bybit v5 `/v5/market/open-interest` (`intervalTime=15min`). Funding: `/v5/market/funding/history`.

## fp15/<COIN>/<YYYY-MM-DD>.json.gz

gzip of a JSON array of 15-minute bars of that UTC day, oldest first (normally 96). One bar:

| key | meaning |
|---|---|
| `t` | bar OPEN time, Unix ms, UTC; bars on UTC 15-minute boundaries [t, t+15m) |
| `o`,`h`,`l`,`c` | first / highest / lowest / last trade price (exact, not rounded) |
| `v` | volume, coins (BTC or ETH) |
| `bv` | taker-buy volume (trades with side Buy) = ATAS "ask" volume |
| `sv` | taker-sell volume (side Sell) = ATAS "bid" volume |
| `d` | delta = `bv - sv` |
| `n` | number of trades (= ATAS "ticks") |
| `nb` | number of taker-buy trades |
| `rv` | volume of RPI trades (included in all other fields; 0 in all files checked) |
| `rd` | delta of RPI trades |
| `L` | price levels, ascending: `[price, sellVol, buyVol]` or `[price, sellVol, buyVol, sellAtPrice, buyAtPrice]` |

Levels:
- Step: BTC 1 USD, ETH 0.1 USD.
- Rule: `level = CEIL(price / step) * step`, so level `p` holds trades with price in `(p - step, p]`.
  This is the ATAS rule: ATAS rounds prices UP to its price step (validated, see below). Any coarser ATAS step that is a
  multiple of the stored step is rebuilt exactly with `ceil(p / bigStep) * bigStep`.
- `sellVol` / `buyVol` = taker-sell (ATAS bid) / taker-buy (ATAS ask) volume in that level.
- Optional 4th and 5th numbers = the part of `sellVol` / `buyVol` traded exactly AT price `p` (absent when both are 0).
  They allow exact floor-rule levels `[q, q + step)`: floor level `p - step` gets `sellVol - sellAtPrice` (and buy likewise),
  floor level `p` gets `sellAtPrice` / `buyAtPrice`. `fp_lib.levelsAtStep(bar, step, 'floor', storedStep)` does it.
- Checks per day (in the meta file): sum of all level volumes equals the sum of bar volumes exactly (integer micro-units),
  trade count of the bars equals the parsed trades, no bad lines, all trades inside the UTC day, timestamps non-decreasing.
- Volumes are summed as integers in 1e-6 coin units, written as coins (up to 6 decimals; in practice 3 for BTC, 2 for ETH).

## fp15/<COIN>/<YYYY-MM-DD>.meta.json

Per day: source URL, `rawBytes`, `rawSha256` (of the downloaded .csv.gz), CSV header, trades, bars, check results, `ok`,
`levelStepUsd`, `levelRule`, `builderVersion` (2), output size. The raw .csv.gz is deleted after the day passes the checks.

## manifest.json

All days of both coins: date, raw size, raw sha256, trades, bars, ok; totals; days missing; and for days also downloaded by
the first (v1) pass whether the sha256 is the same (archive unchanged between the two downloads).

## 1-hour bars

Not stored. Builders make them from 15m with `fp_lib.toHour()`: hour [H, H+1h) UTC from its four 15m bars (only complete
hours): `o` of the first, `c` of the last, `h` max, `l` min, volumes/trade counts summed, levels merged by price (summed).

## oi_15m_<COIN>.csv

`ms,open_interest,single_open_interest`: ms = Unix ms UTC of the Bybit 15-minute OI point (Bybit `timestamp`),
`open_interest` = Bybit `openInterest` (coins), `single_open_interest` = Bybit `singleOpenInterest` (exactly half of
`openInterest` in every row checked). 2026-02-18 00:00 .. 2026-12-03 00:00, 27 649 rows each, no gaps.
How a point relates to a bar is the builder's choice; the safe use is the OI point at time `t + 15m` (bar close) for bar `t`
only after that bar has closed.

## funding_<COIN>.csv

`ms,rate`: Bybit `fundingRateTimestamp` (Unix ms UTC, every 8 h: 00:00, 08:00, 16:00) and `fundingRate` (fraction per
interval; long pays short when positive). 2026-02-18 00:00 .. 2026-12-03 00:00, 865 rows each.

## Validation against ATAS (BTC)

`research/csi/tradingview/analysis/clusters/validation_atas_vs_bybit.json`: 45 BTCUSDT 15m bars (43 with levels) read from
ATAS X (tab "CSI Кластери", BTCUSDT@Bybit, data source "Bybit Only Market Data") between 2026-08-16 and 2026-12-02.
ATAS bar times = bar open time in UTC; ATAS bid = taker sell, ask = taker buy; ATAS ticks = trade count; ATAS shows prices
and levels at 10 USD with the CEIL rule (OHLC and levels). ETH was not compared with ATAS (no ETH chart was read).
