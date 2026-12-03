# Data notes for the trend + delta study (checked 2026-12-03)

All files live in git-ignored `research/csi/tradingview/exports/big/`. Times are UTC, `ms` = bar open time in epoch milliseconds.
Check script: `analysis/trend_delta/check_data.js` (read-only). OI fetch script: `analysis/trend_delta/fetch_metrics_eth_sol.js`.

## Perp klines, Binance USDT-M (ms,open,high,low,close,volume,taker_buy_volume; delta = 2*taker_buy_volume - volume)

| file | first bar | last bar | rows | gaps |
|---|---|---|---|---|
| btcusdt_binance_perp_15m_20261130.csv.gz | 2019-09-08 17:45 | 2026-11-30 23:45 | 253,465 | 0 |
| btcusdt_binance_perp_1h_20261130.csv.gz | 2019-09-08 17:00 | 2026-11-30 23:00 | 63,367 | 0 |
| ethusdt_binance_perp_15m_20261130.csv.gz | 2019-11-27 07:45 | 2026-11-30 23:45 | 245,825 | 0 |
| ethusdt_binance_perp_1h_20261130.csv.gz | 2019-11-27 07:00 | 2026-11-30 23:00 | 61,457 | 0 |
| solusdt_binance_perp_15m_20261130.csv.gz | 2020-09-14 07:00 | 2026-11-30 23:45 | 217,796 | 0 |
| solusdt_binance_perp_1h_20261130.csv.gz | 2020-09-14 07:00 | 2026-11-30 23:00 | 54,449 | 0 |

All sorted, no duplicates, no missing timestamps, no non-numeric values.
Zero-volume bars (exchange maintenance, bars present but empty): BTC 15m 21 bars on 5 days (2019-09-08/09 listing, 2021-03-02, 2022-05-01, 2022-05-28), BTC 1h 3; ETH 15m 16, ETH 1h 1; SOL 15m 6, SOL 1h 0. Delta is 0 there; treat as no-signal bars.

## Open interest, Binance data.binance.vision daily "metrics" files (ms,open_interest,open_interest_value), 5-minute grid

| file | first | last | rows | gaps (count / missing 5m bars) | largest gap |
|---|---|---|---|---|---|
| btcusdt_perp_metrics_5m_vision.csv (existing) | 2020-09-01 00:00 | 2026-12-01 23:55 | 656,870 | 156 / 634 (0.10%) | 2024-02-16 13:30 -> 2024-02-17 00:00 (10.4h) |
| ethusdt_perp_metrics_5m_vision.csv (new) | 2021-12-01 00:00 | 2026-11-30 23:55 | 525,748 | 10 / 140 (0.03%) | same 2024-02-16 hole (10.4h) |
| solusdt_perp_metrics_5m_vision.csv (new) | 2021-12-01 00:00 | 2026-11-30 23:55 | 525,731 | 14 / 157 (0.03%) | same 2024-02-16 hole (10.4h) |

- ETH and SOL: every day from 2020-01-01 was requested; the archive has no ETH/SOL metrics files before 2021-12-01, and no day is missing from 2021-12-01 to 2026-11-30. So **ETH/SOL OI covers only 5 years (2021-12 .. 2026-11)**, while their klines start 2019-11 / 2020-09. OI rules confirmed on ETH/SOL can only be tested on that shorter window.
- BTC OI has more small gaps in 2021 (largest 5.3h on 2021-02-19/20, 4.3h and 3.1h on 2021-06-22, 2.5h on 2021-04-27). BTC file runs one day past 2026-11-30; cut at 2026-11-30 23:55 to align with klines.
- **Rows with open_interest = 0 are bad prints, not real values**: BTC 481 rows on 24 days, ETH 215 on 22 days, SOL 201 on 23 days (common dates: 2022-03-07/08, 2023-06-06, 2023-08-09, 2023-11-11). Treat them as missing (do not compute OI change across them), otherwise they create fake -100% / +inf OI moves.
- For 15m/1h use, aggregate by taking the last valid 5m OI value inside the bar (or at the bar close); mark the bar's OI change as missing if either endpoint is missing or zero.

## Funding (ms,rate), every 8h
btc 7,917 rows from 2019-09-10 08:00, eth 7,683 from 2019-11-27 08:00, sol 6,884 from 2020-09-13 16:00; all end with the 2026-12-01 00:00 UTC funding print (settles the last 8h of 2026-11-30). Not gap-checked in detail.
